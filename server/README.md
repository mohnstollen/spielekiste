# Spielekiste-Abgleich auf dem Raspberry Pi

Ein kleiner Dienst, über den die Spielekiste-Geräte der Familie **Bestenlisten** und das **Rätsel des Tages** teilen.
Ein einziges Python-Skript, nur Standardbibliothek (Python ab 3.8), Daten in einer SQLite-Datei.
Er braucht kaum Rechenleistung und verträgt sich mit anderen Skripten auf dem Raspi (Webcam, E-Ink …).

So funktioniert es:
- In der App unter **Profile & Einstellungen → Familien-Abgleich** Adresse und Familiencode eintragen.
- Ergebnisse werden zuerst auf dem Gerät gesammelt und automatisch übertragen, sobald der Raspi erreichbar ist
  (beim Start, beim Zurückkehren in die App, alle 5 Minuten). Offline geht nichts verloren.
- Gleichnamige Profile auf verschiedenen Geräten gelten als dieselbe Person – also auf allen Geräten gleich schreiben.
- Gespeichert werden nur Name, Spiel, Wert, Datum und eine kurze Beschreibung (z. B. „7 von 15 richtig“).

## 1. Dienst installieren

```bash
sudo mkdir -p /opt/spielekiste-sync
sudo cp spielekiste_sync.py /opt/spielekiste-sync/
sudo cp familiencodes.example.txt /opt/spielekiste-sync/familiencodes.txt
sudo nano /opt/spielekiste-sync/familiencodes.txt      # eigenen Familiencode eintragen (mind. 8 Zeichen)
sudo chown -R $USER: /opt/spielekiste-sync
```

Kurz von Hand testen (Strg+C beendet):

```bash
python3 /opt/spielekiste-sync/spielekiste_sync.py
curl http://127.0.0.1:8787/api/ping
```

Als Dienst einrichten – in der Datei `BENUTZER` durch deinen Raspi-Benutzer ersetzen (`whoami` zeigt ihn):

```bash
sudo cp spielekiste-sync.service /etc/systemd/system/
sudo nano /etc/systemd/system/spielekiste-sync.service
sudo systemctl daemon-reload
sudo systemctl enable --now spielekiste-sync
systemctl status spielekiste-sync
```

Der Dienst lauscht nur auf `127.0.0.1:8787`, ist also von außen nicht direkt erreichbar. Falls Port 8787 schon belegt ist
(`ss -ltnp | grep 8787`), in der Service-Datei `--port` ergänzen.

## 2. HTTPS – nötig, weil die App über HTTPS läuft

Browser erlauben einer HTTPS-Seite (GitHub Pages) nur Verbindungen zu HTTPS-Diensten. Zwei Wege:

### Variante A: Tailscale (am einfachsten, keine Portfreigabe nötig)

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
```

Dann eine der beiden Möglichkeiten:

- **Nur für Geräte im eigenen Tailnet** (alle Handys brauchen die Tailscale-App):
  `sudo tailscale serve --bg 8787`
- **Öffentlich erreichbar** (Handys brauchen keine Tailscale-App; geschützt durch den Familiencode
  und eine Sperre nach 10 Fehlversuchen): `sudo tailscale funnel --bg 8787`

Die Ausgabe nennt die Adresse, z. B. `https://raspi.tailnet-name.ts.net`. Beim ersten Mal verlangt Tailscale ggf., HTTPS
bzw. Funnel in der Admin-Oberfläche freizuschalten – einfach dem Link in der Ausgabe folgen.
(Die genaue Befehlsform kann je nach Tailscale-Version abweichen, siehe `tailscale serve --help`.)

### Variante B: Eigener Domainname mit Caddy

Voraussetzung: ein Name, der auf euren Anschluss zeigt (z. B. DynDNS), und Portfreigabe 80/443 auf den Raspi.

```bash
sudo apt install caddy
```

`/etc/caddy/Caddyfile`:

```
spiele.example.de {
    reverse_proxy 127.0.0.1:8787
}
```

```bash
sudo systemctl reload caddy
```

Caddy holt das Zertifikat automatisch. In der Service-Datei dann `--trust-proxy` ergänzen, damit die Sperre nach
Fehlversuchen die echte Adresse sieht. Ein schon vorhandener Reverse Proxy (nginx o. Ä.) geht genauso.

## 3. In der App verbinden

Auf jedem Gerät: **Profile & Einstellungen → Familien-Abgleich**, Adresse (z. B. `https://raspi.tailnet-name.ts.net`)
und Familiencode eintragen, **Verbinden**. Vorhandene Bestenlisten-Einträge des Geräts werden dabei einmal übertragen.
In der Bestenliste gibt es dann den Umschalter **📱 Dieses Gerät / 👨‍👩‍👧 Familie**, beim Rätsel des Tages erscheinen die
Ergebnisse der Familie mit 👨‍👩‍👧.

## Betrieb

- Protokoll ansehen: `journalctl -u spielekiste-sync -f`
- Sicherung: Datei `/opt/spielekiste-sync/spielekiste.db` kopieren
  (am sichersten mit `sqlite3 spielekiste.db ".backup sicherung.db"`).
- Update: neue `spielekiste_sync.py` kopieren, `sudo systemctl restart spielekiste-sync`.
- Familiencode ändern: Datei anpassen, Dienst neu starten, Geräte neu verbinden. Mehrere Familien = mehrere Zeilen;
  jede Familie sieht nur ihre eigenen Daten.
- Tagesergebnisse werden nach 120 Tagen gelöscht, Bestenlisten-Einträge bleiben.
