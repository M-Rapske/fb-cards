<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/dark_logo.png">
    <img src="images/logo.png" alt="FB Cards" width="420">
  </picture>
</p>

<p align="center">
  <a href="https://hacs.xyz"><img src="https://img.shields.io/badge/HACS-Default-41BDF5.svg" alt="HACS"></a>
  <a href="https://github.com/M-Rapske/fb-cards/releases"><img src="https://img.shields.io/github/v/release/M-Rapske/fb-cards" alt="Release"></a>
  <a href="https://github.com/M-Rapske/fb-cards/actions/workflows/validate.yml"><img src="https://github.com/M-Rapske/fb-cards/actions/workflows/validate.yml/badge.svg" alt="Validate"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="MIT"></a>
</p>

**Deutsch** · [English](https://github.com/M-Rapske/fb-cards/blob/main/README.md)

# FB Cards

Elf Dashboard-Karten für die Home-Assistant-Integration [FRITZ!Box Tools](https://www.home-assistant.io/integrations/fritz/). Sie zeigen, welches Gerät wo verbunden ist, finden schlechte Verbindungen und helfen beim Aufräumen.

> Privates Projekt, nicht mit der FRITZ! GmbH (früher AVM) verbunden. FRITZ!, FRITZ!Box und FRITZ!OS sind Marken ihres Inhabers.

![Überblick](images/de/ueberblick.png)

![Verbindungen](images/de/verbindungen.png)

![IP-Adressen](images/de/ip-adressen.png)

<p align="center"><img src="images/de/geraete.png" alt="Geräteverwaltung" width="340"> <img src="images/de/verlauf.png" alt="Verbindungsverlauf eines Geräts" width="340"></p>

Alle Bilder zeigen erfundene Beispieldaten.

## Installation über HACS

[![In HACS öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=M-Rapske&repository=fb-cards&category=plugin)

1. **HACS** öffnen und nach **FB Cards** suchen.
2. Den Eintrag öffnen und **Herunterladen** wählen.
3. Die Seite neu laden.

Noch nicht in der Suche? Lade die HACS-Daten neu oder füge `https://github.com/M-Rapske/fb-cards` unter **HACS → ⋮ → Benutzerdefinierte Repositories** mit Typ **Dashboard** hinzu.

Falls HACS die Ressource nicht selbst einträgt, füge sie unter **Einstellungen → Dashboards → ⋮ → Ressourcen** als **JavaScript-Modul** hinzu:

```text
/hacsfiles/fb-cards/fb-cards.js
```

### Ohne HACS

`dist/fb-cards.js` nach `/config/www/` kopieren und `/local/fb-cards.js` als **JavaScript-Modul** eintragen. Wer später zu HACS wechselt, entfernt diesen Eintrag, sonst kann die alte Version aktiv bleiben.

## Voraussetzungen

- Home Assistant 2025.1 oder neuer
- Integration **FRITZ!Box Tools** mit eingeschalteter Netzwerkgeräte-Verfolgung
- Für Zugangspunkte: Mesh-Informationen der FRITZ!Box, also die alte Erkennungsmethode in den Optionen der Integration ausgeschaltet lassen
- Für Signalstärke und Leitungswerte: die zugehörigen Sensoren einschalten. Das geht gesammelt in der Karte „Geräteverwaltung“ unter „Aufräumen“.

## Funktionen

- **Überblick:** Zustand des ganzen Netzes und Auffälligkeiten
- **Internet, Datenverkehr und Leitung:** Status, Durchsatz, Tagesvolumen, Tarifabgleich, Störabstand und Neuverbindungen
- **Verbindungen:** welches Gerät wo verbunden ist, nach Zugangspunkt oder Netzwerk
- **Analyse und Aktivität:** schlechte Verbindungen mit Ursachen und Tipps, Online-Verlauf und neue Geräte
- **Geräte und IP-Adressen:** Hersteller, unklare Geräte, Aufräumen, feste, dynamische und freie Adressen
- **Steuerung und System:** WLAN, Gastzugang mit QR-Code, Internetzugang, Ports, Rufumleitungen, Firmware und Neustart
- Alle Entitäten werden automatisch erkannt
- Visueller Editor
- Deutsch, Englisch, Niederländisch, Französisch, Italienisch, Spanisch und Polnisch, passend zur Sprache deines Home-Assistant-Profils. Andere Sprachen sehen Englisch.

## Konfiguration

### Fertiges Dashboard

Den Inhalt von [`dashboards/fritzbox-dashboard.de.yaml`](dashboards/fritzbox-dashboard.de.yaml) in den Raw-Konfigurationseditor eines leeren Dashboards einfügen.

### Karten

| Typ | Inhalt | Optionen |
| --- | --- | --- |
| `custom:fritz-overview-card` | Zustand des ganzen Netzes, Auffälligkeiten | `signal_ok`, `signal_weak`, `short_drop`, `ignore`, `vendor_lookup` |
| `custom:fritz-internet-card` | Status, Durchsatz, IP-Adressen, Neu verbinden | `hide_ip` |
| `custom:fritz-traffic-card` | Verlauf, Tagesvolumen, Hochrechnung | `hours` |
| `custom:fritz-line-card` | Tarifabgleich, Störabstand, Dämpfung, Neuverbindungen | `tariff_down`, `tariff_up` |
| `custom:fritz-connections-card` | Verbindungsbaum nach Zugangspunkt oder Netzwerk | `group_by`, `signal_ok`, `signal_weak`, `vendor_lookup` |
| `custom:fritz-analysis-card` | Diagnose mit Ursachen und Tipps | `hours`, `signal_ok`, `signal_weak`, `short_drop`, `ignore`, `vendor_lookup` |
| `custom:fritz-activity-card` | Online-Verlauf, neue Geräte, Ereignisse | `ignore`, `vendor_lookup` |
| `custom:fritz-devices-card` | Hersteller, unklare Geräte, Aufräumen | `vendor_lookup` |
| `custom:fritz-ip-card` | Belegungsplan mit festen, dynamischen und freien Adressen, DHCP-Bereich | `dhcp_start`, `dhcp_end`, `reserved`, `vendor_lookup` |
| `custom:fritz-control-card` | WLAN mit Details, Gäste-QR-Code und -Passwort, Internetzugang, Ports, Rufumleitungen, Nummer anrufen | `sections` |
| `custom:fritz-system-card` | Firmware, Temperatur, Neustart | – |

**Platz sparen:** Ein Tipp auf einen Titel klappt den Abschnitt oder die ganze Karte ein. In „Verbindungen“ geht das auch mit jedem Zugangspunkt. Der Browser merkt sich den Stand, jedes Gerät hat also seinen eigenen.

Alle Optionen sind freiwillig und im visuellen Editor einstellbar. Jede Karte kennt außerdem `title` und `box` (Geräte-ID, falls mehrere FRITZ!Boxen eingerichtet sind).

| Option | Bedeutung | Vorgabe |
| --- | --- | --- |
| `signal_ok` | Signal gilt ab diesem Wert als gut (dBm) | `-67` |
| `signal_weak` | Signal gilt unter diesem Wert als schwach (dBm) | `-75` |
| `short_drop` | Offline-Zeiten unter so vielen Minuten zählen als Aussetzer | `30` |
| `ignore` | Liste von `device_tracker`-Entitäten, die nicht ausgewertet werden | – |
| `hours` | Zeitraum beim Öffnen: `"1"`, `"6"`, `"24"`, `"168"` (Datenverkehr) oder `"24"`, `"72"`, `"168"` (Analyse) | `"6"` / `"24"` |
| `group_by` | `ap` (Zugangspunkt) oder `net` (Netzwerk) | `ap` |
| `tariff_down`, `tariff_up` | Gebuchte Geschwindigkeit in Mbit/s | – |
| `hide_ip` | Öffentliche IP-Adresse erst nach Antippen zeigen | `false` |
| `sections` | Auswahl aus `wifi`, `guest`, `access`, `ports`, `calls`, `dial` | alle |
| `dhcp_start`, `dhcp_end` | DHCP-Bereich, letzte Zahl der IP-Adresse | in der Karte einstellbar, sonst `20`, `200` |
| `reserved` | Weitere belegte Adressen, z. B. `"6": Netzwerk-Switch` | – |
| `vendor_lookup` | Herstellerliste aus dem Internet laden | `true` |

```yaml
type: custom:fritz-line-card
tariff_down: 250
tariff_up: 40
```

## Gut zu wissen

### Datenschutz

Die Karten laufen im Browser und lesen ausschließlich Daten aus Home Assistant. Eine Ausnahme gibt es: Zur Herstellererkennung lädt der Browser einmalig die öffentliche Liste [`oui-data`](https://github.com/silverwind/oui-data) (rund 4 MB, BSD-Lizenz) von `cdn.jsdelivr.net` und erneut, wenn ein unbekanntes MAC-Präfix auftaucht. MAC-Adressen werden nicht übertragen, die Zuordnung geschieht lokal.

- Abschalten: `vendor_lookup: false` bei jeder Karte setzen, die Hersteller nutzt. Das sind Überblick, Verbindungen, Analyse, Aktivität, Geräteverwaltung und IP-Adressen.
- Ohne Internet: die Liste als `/config/www/oui.json` ablegen, sie hat Vorrang.

### Was die Karten speichern

Letzte bekannte IP-Adresse und Zugangspunkt je Gerät, eingetragene feste IPs und der DHCP-Bereich liegen im Benutzerprofil von Home Assistant (`frontend.user_data`) und gelten damit je Benutzer. Die Markierungen „Bekannt“ und „Feste IP“ sind Labels in Home Assistant.

### Was die Karten verändern

Schalten, Neustart, Umbenennen, Deaktivieren und Löschen passieren nur auf Tippen. Ausschalten, Neustart, Anrufe, Passwortänderung und Sammelaktionen brauchen eine zweite Bestätigung. Aufräumen und Umbenennen erfordern Administratorrechte.

Solange die FRITZ!Box ein Gerät in ihrer Liste führt, bleibt es auch für die Integration vorhanden. Endgültig entfernt wird es in der FRITZ!Box unter **Heimnetz → Netzwerk**.

### Grenzen

- Den DHCP-Bereich und in der FRITZ!Box fest zugewiesene Adressen liefert die Integration nicht. Beides lässt sich in der Karte „IP-Adressen“ eintragen, feste IPs auch als Liste.
- Offline-Geräte meldet die FRITZ!Box teils ohne IP. War ein Gerät einmal online, merkt sich die Karte seine letzte Adresse. „Frei“ bedeutet, dass Home Assistant kein Gerät mit dieser Adresse kennt.
- Der Belegungsplan zeigt Netze mit 254 Adressen (Subnetzmaske 255.255.255.0).
- Funkband, Kanal, LAN-Anschluss und die Anbindung der Repeater erscheinen nur, wenn die Integration die Aktion `fritz.get_mesh_info` anbietet (in der Entwicklungsversion von Home Assistant 2027.1 enthalten). Ohne Administratorrechte muss sie in den Optionen der Integration freigegeben sein.
- Portfreigaben liefert die Integration nur für das Gerät, auf dem Home Assistant läuft.
- Wechsel des Zugangspunkts werden stichprobenartig aus dem Verlauf gelesen. Zeiten sind ungefähr, sehr kurze Wechsel können fehlen.
- Der Verlauf reicht nur so weit zurück wie der Recorder von Home Assistant, normalerweise 10 Tage.
- Die Grenzwerte für Signal, Störabstand und Dämpfung sind Richtwerte.

## Vorschau ohne Home Assistant

`demo/index.html` zeigt alle Karten mit erfundenen Daten direkt im Browser.

## Übersetzungen

Alle Texte stehen in der Tabelle `MSG` in `dist/fb-cards.js`. Deutsch ist das Original, Englisch wird mitgepflegt. Die übrigen Sprachen wurden mit KI-Hilfe übersetzt. Verbesserungen sind willkommen.

## Lizenz

[MIT](LICENSE)
