# Kerberos.io

Bringt die Kameras, die [Kerberos.io Agent](https://kerberos.io/) überwacht (freie
Videoüberwachung, ein Agent pro Kamera), in Gladys: ihr Bild, die Bewegung, die sie aufnehmen, ob
die Kamera online ist, die letzte Aufnahme und wie viele gespeichert sind. Eine neue
Bewegungsaufnahme startet Szenen, mit dem Bild des Augenblicks, das dir eine Szene schicken kann.
Szenen können auch einen Clip aufnehmen und, wenn du es erlaubst, die Bewegungsaufnahmen einer Kamera
aus- und wieder einschalten.

Getestet mit einem echten Kerberos.io Agent in Docker (v3.16.1) und einer simulierten Netzwerkkamera,
noch nicht in einer laufenden Installation: Rückmeldungen willkommen auf
[GitHub](https://github.com/guim31/gladys-kerberos/issues) oder im Gladys-Forum.

## Was du brauchst

- Gladys 5.1 oder neuer.
- Einen oder mehrere Kerberos.io Agents (Docker, Raspberry Pi, Linux), von Gladys über ihren
  Web-Port erreichbar. Kein Kerberos-Hub-Konto: Alles läuft über die lokale API jedes Agenten.
- Die Anmeldedaten der Agenten: `AGENT_USERNAME` und `AGENT_PASSWORD`, standardmäßig `root` /
  `root`.
- Einen **Bewegungsbereich**, in jedem Agenten gezeichnet (Settings → Conditions → Region Of
  Interest): Ohne ihn erkennt Kerberos keine Bewegung und nimmt nichts auf.

## Installation

1. Öffne in Gladys **Integrationen**, suche **Kerberos.io** und installiere es.
2. Fülle im Tab **Konfiguration** aus:
   - **Adressen der Agenten**: die Adresse jedes Agenten, durch Kommas getrennt, z. B.
     `192.168.1.20:8080, 192.168.1.20:8081`. Ohne Port wird 80 verwendet; füge `https://` hinter
     einem Reverse-Proxy hinzu. Jede Adresse wird ein Gladys-Gerät: Wenn du sie später änderst, entsteht ein neues Gerät.
   - **Benutzername** und **Passwort**: für alle Agenten gleich (`root` und ein leeres Passwort
     stehen für die Kerberos-Standardwerte).
   - **Bewegungsprüfung**: wie oft jeder Agent gelesen wird (5, 10 oder 30 Sekunden, standardmäßig
     5).
   - **Bildaktualisierung**: wie oft das Bild jeder Kamera an Gladys gesendet wird (30 Sekunden bis
     15 Minuten, standardmäßig 1 Minute, oder nur bei Bewegung). Eine neue Aufnahme sendet auch
     sofort eines.
   - **Bewegungsdauer**: wie lange die Funktion **Bewegung** nach einer neuen Aufnahme auf 1 bleibt
     (30 Sekunden bis 5 Minuten, standardmäßig 1 Minute).
   - **Ausschalten der Aufnahmen erlauben**: standardmäßig aus. Eingeschaltet wird die Funktion
     **Aufnahme bei Bewegung** zum Schalter, und die Szenenaktion und die Widget-Schaltfläche
     funktionieren. Klicke für eine schon hinzugefügte Kamera im Tab **Entdecken** auf
     **Aktualisieren**.
   - **Sprache der Namen**: die Sprache der Funktionsnamen beim Hinzufügen einer Kamera.
3. Speichere und öffne dann den Tab **Entdecken**: ein Gerät pro Agent, benannt wie in Kerberos.
   Füge die gewünschten hinzu.
4. **Agenten prüfen** zeigt, was die Integration liest: Version, Kamera online, Aufnahmen, für jeden
   Agenten. Die Meldung ist rot, wenn einer davon scheitert.

## Die Gladys-Geräte

Jeder Kerberos-Agent wird eine Gladys-Kamera mit:

| Funktion                  | Was es ist                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| **Bild**                  | Das Kamerabild, im gewählten Takt und sofort bei Bewegung gesendet.                      |
| **Bewegung**              | 1, wenn der Agent eine neue Bewegungsaufnahme startet, nach der Dauer wieder 0.          |
| **Letzte Aufnahme**       | Datum und Uhrzeit der letzten Aufnahme.                                                  |
| **Aufnahmen**             | Wie viele Aufnahmen der Agent aufbewahrt.                                                |
| **Aufnahme bei Bewegung** | 1, wenn der Agent bei Bewegung aufnimmt. Nur lesbar, außer in der Konfiguration erlaubt. |

Kerberos listet eine Aufnahme, sobald sie beginnt (unter einer Sekunde nach dem ersten bewegten Bild,
an einem echten Agenten beobachtet): Die Integration liest diese Liste und wertet jede neue Aufnahme
als Bewegung. Ein auf Wunsch aufgenommener Clip (Szenenaktion, Widget) ist keine Bewegung. Im Modus
**Daueraufnahme** ist jede Aufnahme ein Zeitabschnitt: **Bewegung** bleibt dann auf 0.

Ob der Agent antwortet und ein Bild seiner Kamera hat, zeigt das Abzeichen des Geräts: **lokal**,
wenn alles gut ist, mit einem orangen Punkt, wenn der Agent antwortet, die Kamera aber nichts mehr
sendet, **nicht erreichbar**, wenn der Agent nicht antwortet.

## Dashboard-Widget

**Kerberos-Kamera** zeigt das Bild einer Kamera, ob sie online ist, Bewegung, die letzte Aufnahme
und ob sie bei Bewegung aufnimmt, und zwei Schaltflächen: **Clip aufnehmen** und **Neues Bild**. Mit
**Ausschalten der Aufnahmen erlauben** schaltet eine dritte Schaltfläche die Bewegungsaufnahmen aus
(nach einer Bestätigung) oder wieder ein. **Schaltflächen anzeigen** blendet sie aus.

## Szenen

### Auslöser

- **Kerberos: Bewegung erkannt**: Ein Agent startet eine neue Bewegungsaufnahme. Filter: die Kamera
  (leer = alle). Variablen: der Kameraname und die Uhrzeit der Aufnahme. Das Bild des Augenblicks
  wird zuerst an Gladys gesendet.
- **Kerberos: Kamera offline**: Seit 30 Sekunden hat ein Agent kein Bild von seiner Kamera, oder der
  Agent selbst antwortet nicht mehr. Einmal pro Ausfall.

### Aktionen

- **Kerberos: Clip aufnehmen**: startet sofort eine Aufnahme auf einer Kamera (mit der im Agenten
  eingestellten Länge). Das zählt nicht als Bewegung.
- **Kerberos: Bewegungsaufnahmen an oder aus**: schaltet die Bewegungsaufnahmen einer Kamera, oder
  aller in Gladys hinzugefügten, wenn die Kamera leer bleibt, ein oder aus. Braucht **Ausschalten der
  Aufnahmen erlauben**. Ausgabe: wie viele Kameras geändert wurden. Der Agent startet seine Erfassung
  für einige Sekunden neu.

Die Kernaktion **Kamerabild senden** sendet das letzte Bild einer Kamera: direkt nach **Kerberos:
Bewegung erkannt** ist es das Bild dieses Augenblicks.

### Szenenideen

- **Einbruch**: **Kerberos: Bewegung erkannt** auf der Kamera „Garten“, wenn niemand zu Hause ist →
  **Kamerabild senden** dieser Kamera an dein Handy.
- **Tür geöffnet**: Ein Öffnungssensor öffnet sich → **Kerberos: Clip aufnehmen** auf der
  Eingangskamera.
- **Privatsphäre zu Hause**: Wenn jemand heimkommt, **Kerberos: Bewegungsaufnahmen an oder aus**,
  Ausschalten, auf den Innenkameras; Einschalten, wenn alle gehen.
- **Kamera verloren**: **Kerberos: Kamera offline** → eine Nachricht mit dem Kameranamen senden.

## Fehlerbehebung

- **„Kein Kerberos-Agent antwortet“**: Öffne `http://<adresse>` in einem Browser: Die Anmeldeseite
  des Agenten sollte erscheinen. Prüfe den von Docker veröffentlichten Port und dass keine Firewall
  Gladys blockiert.
- **„Der Kerberos-Agent lehnt Benutzername oder Passwort ab“**: Das sind `AGENT_USERNAME` und
  `AGENT_PASSWORD` des Agenten (standardmäßig `root` / `root`), für alle Agenten gleich.
- **Bewegung bleibt auf 0**: Zeichne einen Bewegungsbereich im Agenten und prüfe, dass er bei
  Bewegung aufnimmt (nicht dauerhaft). Bei jeder Bewegung erscheint eine neue Aufnahme im Dashboard
  des Agenten.
- **„Der Agent hat seine Einstellung behalten“**: Die Aufnahme ist durch `AGENT_CAPTURE_RECORDING` in
  der Umgebung des Agenten festgelegt (Docker Compose): Entferne die Variable, um sie von Gladys aus
  zu steuern.
- **Kein Bild in Gladys**: Gladys lehnt ein Bild über 150 KB ab; verringere die Basisbreite des
  Agenten (seine Kameraeinstellungen, standardmäßig 640 Pixel).
- **Mehr Details**: die Protokolle der Integration (Integrationen → Kerberos.io → Protokolle); setze
  `LOG_LEVEL` auf `debug`, um jede Anfrage zu sehen.

## Grenzen

- Kein Live-Video: Gladys zeigt Bilder, im gewählten Takt gesendet (Gladys behält höchstens 12 Bilder
  pro Minute und Kamera). Den Livestream siehst du in Kerberos.
- Die Bewegung wird alle paar Sekunden aus den Aufnahmen gelesen: Bei ausgeschalteten Aufnahmen wird
  keine Bewegung gesehen; eine Bewegung während einer laufenden Aufnahme verlängert sie und löst
  nichts Neues aus.
- Eine Anmeldung für alle Agenten. Kerberos Hub, Factory, ONVIF (PTZ, Ein- und Ausgänge) und die
  Aufnahmen selbst werden nicht abgedeckt.
- Das Ausschalten der Aufnahmen schreibt die ganze Konfiguration des Agenten zurück, wie es seine
  eigene Weboberfläche tut.
- Getestet mit Kerberos.io Agent v3.16.1 in Docker und einer simulierten Kamera, ohne echte
  Installation: Rückmeldungen willkommen.

Diese Integration ist nicht mit Kerberos.io verbunden.
