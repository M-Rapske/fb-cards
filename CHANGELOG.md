# Changelog / Änderungen

## 2.6.0

**English**

- Collapse to save space: tap a title to fold a section, a single box or repeater, or the whole card down to its header
- In the “Connections” card every access point can be folded
- Each browser remembers what is folded, so phone and wall tablet can differ. Where useful, collapsed sections show how many entries they contain
- Collapsed cards no longer load history, except the “Overview” card
- The Wi-Fi switches in the “Control” card now have their own section

**Deutsch**

- Einklappen spart Platz: Ein Tipp auf den Titel klappt einen Abschnitt, eine einzelne Box, einen Repeater oder die ganze Karte bis auf die Kopfzeile ein
- In der Karte „Verbindungen“ lässt sich jeder Zugangspunkt einklappen
- Jeder Browser merkt sich seinen Stand, Handy und Wandtablet können also verschieden sein. Eingeklappte Abschnitte zeigen die Anzahl ihrer Einträge, wo es sinnvoll ist
- Eingeklappte Karten laden keinen Verlauf mehr, ausgenommen „Überblick“
- Die WLAN-Schalter in der Karte „Steuerung“ haben jetzt einen eigenen Abschnitt

## 2.5.5

**English**

- Security: some values were inserted into the cards without escaping, so manipulated data could have run code in the browser. Affected were the Wi-Fi standard in the Wi-Fi details, the Wi-Fi channel from the mesh data and the options `tariff_down`, `tariff_up` and `short_drop`. All of them are now secured. Updating is recommended.
- Entity IDs are escaped as well, invalid numbers in the options are ignored
- Charts without data are hidden, the “Traffic” card shows a message instead of empty axes

**Deutsch**

- Sicherheit: Einige Werte gelangten ungeschützt in die Karten, sodass manipulierte Daten Code im Browser hätten ausführen können. Betroffen waren der WLAN-Standard in den WLAN-Details, der Funkkanal aus den Mesh-Daten und die Optionen `tariff_down`, `tariff_up` und `short_drop`. Alle sind jetzt abgesichert. Das Update ist empfohlen.
- Auch Entitäts-IDs werden abgesichert, ungültige Zahlen in den Optionen werden ignoriert
- Diagramme ohne Daten werden ausgeblendet, die Karte „Datenverkehr“ zeigt statt leerer Achsen einen Hinweis

## 2.5.4

**English**

- Revised guide in English and German, now with an overview of features and requirements
- No changes to the cards themselves

**Deutsch**

- Überarbeitete Anleitung auf Deutsch und Englisch, jetzt mit Übersicht zu Funktionen und Voraussetzungen
- Keine Änderungen an den Karten selbst

## 2.5.3

**English**

- A switch that is on now shows its state in your language instead of always "An"
- Installation guide: FB Cards can be found directly in the HACS search

**Deutsch**

- Eingeschaltete Schalter zeigen ihren Zustand jetzt in der eingestellten Sprache statt immer „An“
- Installationsanleitung: FB Cards lässt sich direkt über die HACS-Suche finden

## 2.5.2

**English**

- Repository and file are now called `fb-cards`. In HACS, remove the old custom repository and add `https://github.com/M-Rapske/fb-cards`. Dashboards keep working, the card types are unchanged.

**Deutsch**

- Repository und Datei heißen jetzt `fb-cards`. Entferne in HACS das alte benutzerdefinierte Repository und füge `https://github.com/M-Rapske/fb-cards` hinzu. Dashboards laufen weiter, die Kartentypen sind unverändert.

## 2.5.1

**English**

- New name: FB Cards – Cards for FRITZ!Box Tools (previously FRITZ!Box Karten)
- Card types, file name and repository stay the same, dashboards keep working

**Deutsch**

- Neuer Name: FB Cards – Cards for FRITZ!Box Tools (bisher FRITZ!Box Karten)
- Kartentypen, Dateiname und Repository bleiben gleich, Dashboards laufen weiter

## 2.5.0

**English**

- Interface in English, German, Dutch, French, Italian, Spanish and Polish, following your Home Assistant profile
- Dates, times and numbers follow the profile language and time format
- README, dashboard and issue form in English and German

**Deutsch**

- Oberfläche auf Deutsch, Englisch, Niederländisch, Französisch, Italienisch, Spanisch und Polnisch, passend zum Home-Assistant-Profil
- Datum, Uhrzeit und Zahlen folgen Sprache und Zeitformat des Profils
- README, Dashboard und Fehlerformular auf Englisch und Deutsch

## 2.4.0

- Steuerung: Passwort des Gäste-WLANs ändern oder zufällig erzeugen
- Steuerung: Nummer über die FRITZ!Box anrufen
- Steuerung: WLAN-Details mit Funkstandard, BSSID und MAC-Filter, Zielgerät bei Portfreigaben
- Gerätefenster: Aufwecken-Taste direkt einschalten
- Mesh-Daten, sobald Home Assistant sie anbietet: Funkband, Kanal, LAN-Anschluss, Anbindung der Repeater und Warnung bei schwacher Anbindung

## 2.3.0

- IP-Adressen: Offline-Geräte ohne gemeldete IP belegen weiter ihre letzte bekannte Adresse
- IP-Adressen: feste IPs direkt in der Karte eintragen, einzeln oder als Liste
- IP-Adressen: DHCP-Bereich ohne Bearbeitungsmodus ändern
- IP-Adressen: Hinweis auf Geräte, zu denen die FRITZ!Box keine IP meldet
- Offline-Geräte zeigen den letzten bekannten Zugangspunkt

## 2.2.0

- Neue Karte „IP-Adressen“ mit Belegungsplan, DHCP-Bereich, festen und freien Adressen
- „Verbindungen“ zeigt einen Baum mit ausgeschriebenen Gerätenamen und Gerätesymbolen statt des Radars

## 2.1.0

Erste öffentliche Version mit zehn Karten: Überblick, Internet, Datenverkehr, Leitung, Verbindungen, Analyse, Aktivität, Geräteverwaltung, Steuerung sowie Box und Repeater.
