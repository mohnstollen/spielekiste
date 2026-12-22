#!/usr/bin/env python3
"""Spielekiste-Abgleich: kleiner Dienst für Familien-Bestenlisten und das Rätsel des Tages.

Nur Python-Standardbibliothek (ab 3.8), Daten in SQLite. Gedacht für einen Raspberry Pi hinter HTTPS
(Tailscale oder Reverse Proxy, siehe server/README.md).

Schnittstelle (JSON):
  GET  /api/ping                      → {"ok": true, ...}           ohne Familiencode
  POST /api/sync   Kopf X-Familiencode → {"cursor", "events", "more"}
       Rumpf: {"device": "...", "since": 0, "events": [ ... ]}
Ein Ereignis ist ein Bestenlisten-Eintrag ("kind": "score") oder ein Ergebnis des Rätsels des Tages
("kind": "daily"). Doppelte Ereignisse (gleiche "uid") werden ignoriert.
"""
import argparse
import hashlib
import json
import os
import re
import sqlite3
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = 1
MAX_BODY = 1_000_000          # Bytes je Anfrage
MAX_EVENTS = 2000             # Ereignisse je Anfrage
PAGE = 3000                   # Ereignisse je Antwort
DAILY_DAYS = 120              # Tagesergebnisse so lange aufheben
FAIL_LIMIT, FAIL_WINDOW = 10, 600   # höchstens 10 falsche Codes je IP in 10 Minuten

ID_RE = re.compile(r'^[a-z0-9-]{1,30}$')
DAY_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')


def family_key(code):
    return hashlib.sha256(code.strip().encode('utf-8')).hexdigest()[:24]


def load_codes(path):
    """Familiencodes: eine Zeile je Code, # leitet Kommentare ein. Mindestens 8 Zeichen."""
    codes = set()
    with open(path, encoding='utf-8') as f:
        for line in f:
            line = line.split('#', 1)[0].strip()
            if len(line) >= 8:
                codes.add(family_key(line))
    return codes


class Store:
    def __init__(self, path):
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.lock = threading.Lock()
        with self.lock:
            self.db.executescript('''
              PRAGMA journal_mode = WAL;
              CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                family TEXT NOT NULL, uid TEXT NOT NULL, device TEXT, kind TEXT NOT NULL,
                player TEXT NOT NULL, game TEXT NOT NULL, variant TEXT, day TEXT,
                value REAL, failed INTEGER DEFAULT 0, detail TEXT, date INTEGER, received INTEGER,
                UNIQUE (family, uid));
              CREATE INDEX IF NOT EXISTS events_family ON events (family, id);''')
            self.db.commit()

    def add(self, family, device, events):
        now = int(time.time() * 1000)
        rows = [(family, e['uid'], device, e['kind'], e['player'], e['game'], e.get('variant'), e.get('day'),
                 e.get('value'), 1 if e.get('failed') else 0, e.get('detail', ''), e.get('date'), now) for e in events]
        with self.lock:
            cur = self.db.executemany('''INSERT OR IGNORE INTO events
              (family, uid, device, kind, player, game, variant, day, value, failed, detail, date, received)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)''', rows)
            self.db.commit()
            return cur.rowcount

    def since(self, family, cursor):
        with self.lock:
            rows = self.db.execute('''SELECT id, uid, kind, player, game, variant, day, value, failed, detail, date
              FROM events WHERE family = ? AND id > ? ORDER BY id LIMIT ?''', (family, cursor, PAGE + 1)).fetchall()
        more = len(rows) > PAGE
        rows = rows[:PAGE]
        events = [{'uid': r[1], 'kind': r[2], 'player': r[3], 'game': r[4], 'variant': r[5], 'day': r[6],
                   'value': r[7], 'failed': bool(r[8]), 'detail': r[9], 'date': r[10]} for r in rows]
        return (rows[-1][0] if rows else cursor), events, more

    def prune(self):
        limit = time.strftime('%Y-%m-%d', time.localtime(time.time() - DAILY_DAYS * 86400))
        with self.lock:
            self.db.execute("DELETE FROM events WHERE kind = 'daily' AND day < ?", (limit,))
            self.db.commit()


def clean_event(e):
    """Prüft ein Ereignis aus der App; liefert ein bereinigtes dict oder None."""
    if not isinstance(e, dict):
        return None
    uid, kind, player, game = e.get('uid'), e.get('kind'), e.get('player'), e.get('game')
    if not (isinstance(uid, str) and 1 <= len(uid) <= 64 and kind in ('score', 'daily')):
        return None
    if not (isinstance(player, str) and 1 <= len(player.strip()) <= 40 and isinstance(game, str) and ID_RE.match(game)):
        return None
    variant = e.get('variant')
    if variant is not None and not (isinstance(variant, str) and ID_RE.match(variant)):
        return None
    value = e.get('value')
    if value is not None and not (isinstance(value, (int, float)) and not isinstance(value, bool) and abs(value) < 1e12):
        return None
    if kind == 'score' and value is None:
        return None
    day = e.get('day')
    if kind == 'daily' and not (isinstance(day, str) and DAY_RE.match(day)):
        return None
    date = e.get('date')
    if not isinstance(date, int) or isinstance(date, bool):
        date = None
    detail = e.get('detail') if isinstance(e.get('detail'), str) else ''
    return {'uid': uid, 'kind': kind, 'player': player.strip(), 'game': game, 'variant': variant,
            'day': day if kind == 'daily' else None, 'value': value, 'failed': bool(e.get('failed')),
            'detail': detail[:120], 'date': date}


class Handler(BaseHTTPRequestHandler):
    server_version = 'SpielekisteSync/%d' % VERSION
    store = None
    codes = set()
    origin = '*'
    trust_proxy = False
    fails = {}
    fails_lock = threading.Lock()

    def log_message(self, fmt, *args):     # knapp loggen (landet im systemd-Journal)
        sys.stderr.write('%s %s\n' % (self.client_ip(), fmt % args))

    def client_ip(self):
        ip = self.client_address[0]
        if self.trust_proxy and ip in ('127.0.0.1', '::1'):
            fwd = self.headers.get('X-Forwarded-For')
            if fwd:
                ip = fwd.split(',')[0].strip()
        return ip

    def cors(self):
        self.send_header('Access-Control-Allow-Origin', self.origin)
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Familiencode')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Max-Age', '86400')
        self.send_header('Vary', 'Origin')

    def reply(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.cors()
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_GET(self):
        if self.path.split('?')[0] == '/api/ping':
            return self.reply(200, {'ok': True, 'name': 'spielekiste-sync', 'version': VERSION})
        self.reply(404, {'error': 'unbekannt'})

    def blocked(self, ip):
        now = time.time()
        with self.fails_lock:
            recent = [t for t in self.fails.get(ip, []) if now - t < FAIL_WINDOW]
            self.fails[ip] = recent
            return len(recent) >= FAIL_LIMIT

    def failed(self, ip):
        with self.fails_lock:
            self.fails.setdefault(ip, []).append(time.time())

    def do_POST(self):
        if self.path.split('?')[0] != '/api/sync':
            return self.reply(404, {'error': 'unbekannt'})
        ip = self.client_ip()
        if self.blocked(ip):
            return self.reply(429, {'error': 'zu viele Versuche – bitte später erneut'})
        code = self.headers.get('X-Familiencode', '')
        family = family_key(code) if code else None
        if family not in self.codes:
            self.failed(ip)
            return self.reply(403, {'error': 'Familiencode unbekannt'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            length = -1
        if length < 0 or length > MAX_BODY:
            return self.reply(413, {'error': 'zu groß'})
        try:
            data = json.loads(self.rfile.read(length) or b'{}')
            if not isinstance(data, dict):
                raise ValueError
        except ValueError:
            return self.reply(400, {'error': 'ungültige Daten'})
        events = data.get('events') or []
        if not isinstance(events, list) or len(events) > MAX_EVENTS:
            return self.reply(400, {'error': 'zu viele oder ungültige Ereignisse'})
        clean = [c for c in (clean_event(e) for e in events) if c]
        device = str(data.get('device', ''))[:40]
        added = self.store.add(family, device, clean) if clean else 0
        since = data.get('since', 0)
        since = since if isinstance(since, int) and not isinstance(since, bool) and since >= 0 else 0
        cursor, out, more = self.store.since(family, since)
        self.reply(200, {'cursor': cursor, 'events': out, 'more': more, 'accepted': len(clean), 'added': added,
                         'rejected': len(events) - len(clean)})


def main():
    ap = argparse.ArgumentParser(description='Spielekiste-Abgleich (Familien-Bestenlisten)')
    ap.add_argument('--host', default='127.0.0.1', help='Adresse (Standard 127.0.0.1 – nur über HTTPS-Proxy erreichbar)')
    ap.add_argument('--port', type=int, default=8787)
    ap.add_argument('--db', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spielekiste.db'))
    ap.add_argument('--codes', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'familiencodes.txt'))
    ap.add_argument('--origin', default='*', help='erlaubter Ursprung der App, z. B. https://name.github.io (Standard *)')
    ap.add_argument('--trust-proxy', action='store_true', help='X-Forwarded-For vom lokalen Proxy übernehmen')
    a = ap.parse_args()

    if not os.path.exists(a.codes):
        sys.exit('Datei mit Familiencodes fehlt: %s (eine Zeile je Code, mindestens 8 Zeichen)' % a.codes)
    Handler.codes = load_codes(a.codes)
    if not Handler.codes:
        sys.exit('Keine gültigen Familiencodes in %s (mindestens 8 Zeichen je Code)' % a.codes)
    Handler.store = Store(a.db)
    Handler.store.prune()
    Handler.origin = a.origin
    Handler.trust_proxy = a.trust_proxy
    srv = ThreadingHTTPServer((a.host, a.port), Handler)
    sys.stderr.write('Spielekiste-Abgleich läuft auf http://%s:%d (%d Familiencode(s), Datenbank %s)\n'
                     % (a.host, a.port, len(Handler.codes), a.db))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
