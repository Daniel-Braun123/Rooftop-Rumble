# Rooftop Rumble

Vier Freerunner balancieren zwischen Risiko und Rettung. E hält Gegner oder Kanten fest, F stößt oder wirft. Ziel ist, als Letzter oben zu bleiben. Drei Rundensiege gewinnen die Partie. Ein Sturz bedeutet Zuschauen bis zur nächsten Runde. Wer den Wurf verzögert oder den Sprung gut platziert, entkommt auch in letzter Sekunde.

Auf Kran 17 startet die Crew in den vier inneren Ecken. Mitte besetzen oder über das Sprungtuch ausweichen? Eine Lüftung hebt Spieler im Osten an. Risse und Warntöne kündigen den ersten Einsturz ab Sekunde 13 an. Nach vier Abbrüchen gibt es eine Atempause, dann bleibt nur die Mittelplatte. Höhenangst und Schadenfreude sollen sich die Waage halten.

Ziel dieser Fassung sind private Desktop-Partien mit zwei bis vier Personen und eine schnelle Trainingsrunde mit Bots. Andere Karten, öffentliche Spielersuche, Touch, Gamepad, Power-ups und Helikopter folgen frühestens nach dem Vierertest.

## Start und Einladung

Unter Windows öffnet ein Doppelklick auf **Spielen.cmd** das Hauptmenü. Wenn der Server bereits läuft, öffnet sich nur der Browser. Beim ersten Start ohne vorbereitete Dateien installiert der Starter die npm-Abhängigkeiten und erstellt die Webversion. Alternativ im Spielordner mit Node.js 22.20 oder neuer starten.

```powershell
npm ci
npm run build
npm start
```

Im Browser [localhost:5188](http://localhost:5188) öffnen. Für eine sofortige Partie **Mit Bots trainieren** wählen. Für die Freundesgruppe **Raum erstellen** wählen, Namen und Outfit festlegen und in der Lobby **Link kopieren** drücken. Die anderen öffnen den Link auf ihren Rechnern im gleichen Netzwerk. Sie können auch die im Terminal angegebene LAN-Adresse öffnen und den sechsstelligen Raumcode eingeben. Lokale Adressen sind nur im eigenen Netz erreichbar. Firewall und Gast-WLAN können Zugriffe zwischen Geräten verhindern.

Alle drücken **Bereit**, danach wählt die Raumleitung **Partie starten**. Bereits belegte Outfits werden durch eine freie Farbe ersetzt. Wer später beitritt, schaut bis zur nächsten Runde zu. Ein Neuladen desselben Tabs stellt die Sitzung für bis zu 15 Sekunden wieder her, wenn der Server erreichbar ist. Die Raumleitung geht bei einem Abbruch an die nächste verbundene Person. Drei Punkte beenden das Match. Die Raumleitung wählt **Revanche**. Alle müssen sich erneut bereit melden.

## Steuerung

| Taste | Aktion |
| --- | --- |
| W A S D | Laufen und die Blickrichtung bestimmen |
| Leertaste | Springen, an einer Kante hochziehen oder sich im Zeitfenster von 0,25 bis 0,55 Sekunden einmalig befreien |
| E halten | Greifen, einen Freund an der Kante sichern oder sich beim Fallen festhalten |
| F | Schubsen oder nach 0,6 Sekunden im Griff werfen |
| Esc | Dialog schließen oder das Verlassen des Raumes bestätigen |

Am Rand E halten und die Leertaste drücken, bevor die zwei Sekunden Haltezeit ablaufen. Wer eine hängende Person packt, muss 0,7 Sekunden rückwärts laufen. Die eigene Figur rutscht dabei in Richtung Abgrund. Einstellungen und Ton bleiben lokal gespeichert. Ein Menü pausiert die Online-Runde nicht.

## Technik und Prüfungen

- Der Node-Server in `server.ts` verwaltet die Räume im Arbeitsspeicher. Er validiert Eingaben, rechnet mit 60 Schritten pro Sekunde und verschickt 20 Zustände pro Sekunde über WebSockets. Die Clients glätten bestätigte Positionen. Bei hoher Netzlaufzeit ist die Verzögerung spürbar.
- `src/game/arena.ts` enthält Bewegung, Griffzustände, Sturz, Bots, Zeitplan und Wertung. Einfache zylindrische Kontakte und Höhenprüfungen erlauben kontrollierte Würfe. Das sichtbare Taumeln nutzt gefederte Armbewegungen und prozedurale Posen. Eine vollständige Gelenksimulation ist offen.
- `src/game/scene.ts` baut die 25 Platten, dynamische Schatten, Sprungtuch und Lüfter in Three.js auf. `src/entities/runner.ts` animiert die vier Figuren. `src/main.ts` verbindet Tastatur, Lobby, Anzeige, kurze synthetische Geräusche und Netzwerk.
- Die vier lokal ausgelieferten Grafiken unter `public` sind KI-generierte Spielgrafiken einschließlich der Figurenstudie aus dem PRD. Die Darstellung der Stadt ist eine Hintergrundgrafik. Die Spielwelt davor ist dreidimensional.
- Für lokale Entwicklung `npm run dev` anstelle von `npm start` ausführen. Der Port ist über PORT einstellbar. `npm test` prüft die Simulation, `npm run build` die Typen und das Webpaket. `npm run test:browser` benötigt einen Build, Chrome und Port 5188. Laufende Server vorher auf den zu prüfenden Stand bringen. Screenshots stehen nach den Tests in `artifacts`.
- Die Browserprüfungen decken echte Eingaben, einen Pixeltest, Training, Wiederverbinden, gleichzeitige Teilnahme, Wertung und Revanche ab. Vier unabhängige Sitzungen auf einem Rechner ersetzen keinen Test an vier physischen Rechnern. Der Server ist für ein vertrautes lokales Netz vorgesehen. Es gibt kein öffentliches Hosting, keine Nutzerkonten und keine dauerhafte Speicherung.

## Verwendete Arbeitsgrundlagen

Die Spielregeln und die erste Karte stammen aus dem PRD im übergeordneten Designordner. Die folgenden Referenzen des lokalen Skills threejs-gameplay-systems wurden herangezogen.

| Referenz | Gelesen |
| --- | --- |
| references/gameplay-workflows.md | Ja |
| references/game-design-level-design.md | Ja |
| references/physics-engine-selection.md | Ja |
| references/game-feel.md | Ja |
| references/checklists/new-game-definition-of-done.md | Ja |
| references/checklists/game-design-level-design.md | Ja |
| references/checklists/game-feel.md | Ja |
| threejs-audio-generator | Nein, lokal nicht vorhanden. Kurze Geräuschimpulse dienen als Platzhalter. |

