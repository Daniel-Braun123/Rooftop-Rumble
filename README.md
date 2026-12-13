# Rooftop Rumble

Vier Freerunner balancieren zwischen Risiko und Rettung. E hält Gegner oder Kanten fest, F stößt oder wirft. Ziel ist, als Letzter oben zu bleiben. Drei Rundensiege gewinnen die Partie. Ein Sturz bedeutet Zuschauen bis zur nächsten Runde. Wer den Wurf verzögert oder den Sprung gut platziert, entkommt auch in letzter Sekunde.

Auf Kran 17 startet die Crew in den vier inneren Ecken. Mitte besetzen oder über das Sprungtuch ausweichen? Eine Lüftung hebt Spieler im Osten an. Ab Sekunde 10 kündigen Risse und Warntöne den ersten Einsturz an. Bei 12, 19, 26, 33, 44 und 52 Sekunden fallen je vier Platten. Auf der letzten Platte bleiben maximal acht Sekunden für die Entscheidung. Höhenangst und Schadenfreude sollen sich die Waage halten.

Ziel dieser Fassung sind private Desktop-Partien mit zwei bis vier Personen und eine schnelle Trainingsrunde mit Bots. Andere Karten, öffentliche Spielersuche, Touch, Gamepad, Power-ups und Helikopter folgen frühestens nach dem Vierertest.

## Start und Einladung

Für den Onlinebetrieb beschreibt `render.yaml` einen einzelnen kostenlosen Node-Web-Service in Frankfurt. Im Browser die öffentliche HTTPS-Adresse des Dienstes öffnen, **Raum erstellen** wählen und den Einladungslink teilen. Spielserver und WebSocket-Verbindung laufen auf derselben Domain. Räume bestehen im Arbeitsspeicher der laufenden Instanz.

Unter Windows öffnet ein Doppelklick auf **Spielen.cmd** das Hauptmenü. Wenn der Server bereits läuft, öffnet sich nur der Browser. Beim ersten Start ohne vorbereitete Dateien installiert der Starter die npm-Abhängigkeiten und erstellt die Webversion. Alternativ im Spielordner mit Node.js 22.20 oder neuer starten.

```powershell
npm ci
npm run build
npm start
```

Auf dem Gastgeber-Rechner [localhost:5188](http://localhost:5188) öffnen und **Raum erstellen** wählen. Nach der Namenswahl zeigt die Lobby den **Einladungslink für deine Freunde**. **Link kopieren** drücken und den Link an die Freunde schicken. Sie öffnen ihn auf ihren eigenen Rechnern im selben WLAN, wählen einen Namen und treten direkt dem Raum bei. Der Spielserver läuft während der Partie auf dem Gastgeber-Rechner. Für das Training allein gibt es **Mit Bots trainieren**.

Alternativ öffnen Gäste die beim Serverstart angezeigte WLAN-Adresse und geben unter **Raum beitreten** den sechsstelligen Code ein. Falls der Host spielen kann, die WLAN-Adresse auf den anderen Geräten aber nicht lädt, müssen das WLAN direkte Verbindungen zwischen seinen Geräten und die Host-Firewall eingehende TCP-Verbindungen zum Spielport (standardmäßig 5188) erlauben.

Alle drücken **Bereit**, danach wählt die Raumleitung **Partie starten**. Bereits belegte Outfits werden durch eine freie Farbe ersetzt. Wer später beitritt, schaut bis zur nächsten Runde zu. Ein Neuladen desselben Tabs stellt die Sitzung für bis zu 15 Sekunden wieder her, wenn der Server erreichbar ist. Die Raumleitung geht bei einem Abbruch an die nächste verbundene Person. Drei Punkte beenden das Match. Die Raumleitung wählt **Revanche**. Alle müssen sich erneut bereit melden.

## Steuerung

| Taste | Aktion |
| --- | --- |
| W A S D | Laufen und die Blickrichtung bestimmen |
| Leertaste | Springen, an einer Kante hochziehen oder sich im Zeitfenster von 0,25 bis 0,55 Sekunden einmalig befreien |
| E halten | Greifen, einen Freund an der Kante sichern oder sich beim Fallen festhalten |
| F | Schubsen. Ein zweiter Treffer gegen dieselbe Figur innerhalb von 1,48 Sekunden stößt sie weiter weg. |
| E halten und F drücken | Ab 0,6 Sekunden werfen. Ab 1,04 Sekunden gelingt ein Kraftwurf. Nach 1,5 Sekunden löst sich der Griff. |
| F im Sprung | Auf den Boden stampfen und nahe Gegner wegstoßen. Wer rechtzeitig springt, bleibt verschont. |
| Umschalt im Stand | Für 0,29 Sekunden einen Griff oder Schubser abwehren und den Angreifer zurückstoßen |
| Umschalt mit Richtung | Kurz ausweichen und durch die anderen Figuren hindurchschlüpfen |
| Esc | Dialog schließen oder das Verlassen des Raumes bestätigen |

Am Rand E halten und die Leertaste drücken, bevor die zwei Sekunden Haltezeit ablaufen. Wer eine hängende Person packt, muss 0,7 Sekunden rückwärts laufen. Die eigene Figur rutscht dabei in Richtung Abgrund. Über dem Helm erscheinen die eigene Tastenbelegung und das Befreiungs- oder Wurffenster. Der unterbrochene Ring im Sprung schätzt die Landestelle anhand der aktuellen Geschwindigkeit. Einstellungen und Ton bleiben lokal gespeichert. Ein Menü pausiert die Online-Runde nicht.

Schubst ihr euch gleichzeitig, prallt ihr beide zurück. Beim Wurf bestimmt die letzte Laufrichtung, wohin der Gegner fliegt. Wer in der Flugbahn steht, kann mitgerissen werden. Parade und Ausweichen teilen sich eine Abklingzeit von 1,8 Sekunden. Der Aufprall ist nach 2,3 Sekunden wieder bereit. Beide Anzeigen stehen rechts unten.

## Vier Rundenvarianten

Kran 17 wechselt nach jeder Runde die Regeln und die Reihenfolge der Einstürze. Nach der vierten Variante beginnt die Folge von vorn. In der Trainingspartie kannst du nach dem Ausscheiden direkt die nächste Runde starten.

| Variante | Was sich ändert |
| --- | --- |
| Abriss | Zuerst brechen die vier Ecken weg. In der Mitte bleibt Platz für Nahkämpfe. |
| Druckwelle | Orange Ringe laufen von der Mitte zum Rand. Spring über die Welle, weiche aus oder nutze die Parade. |
| Glatteis | Bremsen und Richtungswechsel brauchen länger. Plane den Auslauf vor der Kante ein. |
| Mondflug | Geringere Schwerkraft verlängert die Sprünge. Gegen Ende bleiben einzelne Inseln um die Mitte. |

## Gameplay und Gestaltung

Das [PRD](Rooftop-Rumble-PRD.md) beschreibt eine Stuntcrew, deren Kleidung, Haltung und Landungen vier Personen in der festen Kamera unterscheidbar machen. Der erste Spielstand hatte bereits den gemeinsamen 60-Hz-Spielkern, die Rettung an der Kante und sechs Einsturzwellen. Die vier Modelle teilten sich fast dieselbe Körperform. Beim Absprung entschied ein einzelner Simulationsschritt über die Eingabe, und das Befreiungsfenster war nur am unteren Bildrand beschriftet.

| Referenz | Umsetzung auf Kran 17 |
| --- | --- |
| [Gang Beasts – Boneloaf / Double Fine](https://www.doublefine.com/games/gang-beasts) | Die Körperhaltung erzählt den Nahkampf. Beim Festhalten drehen sich die Schultern ein, beim Wurf folgt der Oberkörper, beim Treffer verlieren Arme und Beine ihre Laufhaltung. Alle vier Outfits haben dieselbe spielmechanische Reichweite. |
| [Overgrowth – David Rosens GDC-Vortrag](https://media.gdcvault.com/GDC2014/Presentations/Rosen_David_Animation_Bootcamp_An.pdf) | Laufschritt und Armbewegung folgen dem Tempo. Beim Abbremsen verlagert sich das Gewicht. Die Fallgeschwindigkeit bestimmt, wie tief Hüfte und Knie bei der Landung einfedern. |
| [Fall Guys – Hex-A-Gone](https://www.gamespot.com/articles/fall-guys-beginners-guide-how-to-win-every-round/1100-6480981/) | Offene Wege müssen erkennbar bleiben, während der Boden verschwindet. Ruhende Betonplatten tragen matte Aufdrucke. Gefährdete Platten bekommen zwei Sekunden vorher Risse und kräftige Schraffuren. Nach dem Bruch markieren Randstreifen die neue Absturzkante. |
| [Celeste – Erläuterung der Entwickler zu Sprungtoleranzen](https://www.gamespot.com/articles/celeste-dev-explains-how-they-made-their-game-feel/1100-6474775/) | Nach dem letzten Bodenkontakt bleiben 90 ms für den Absprung. Eine bis zu 120 ms vor der Landung gedrückte Sprungtaste wird gespeichert. Ein knapp früher Wurf wartet ebenfalls bis zur Freigabe bei 0,6 s. |

## Technik und Prüfungen

- Der Node-Server in `server.ts` verwaltet die Räume im Arbeitsspeicher. Er validiert Eingaben, rechnet mit 60 Schritten pro Sekunde und verschickt 20 Zustände pro Sekunde über WebSockets. Die Clients glätten bestätigte Positionen. Bei hoher Netzlaufzeit ist die Verzögerung spürbar.
- `src/game/arena.ts` berechnet Bewegung, Treffer, Griffe, Stürze, Bots und Wertung. `src/game/rounds.ts` liefert Server und Browser dieselben Dachpläne, Gefahren und Regeln.
- `src/entities/ragdoll.ts` simuliert bei Treffern und Stürzen 15 Körperpunkte mit 120 Schritten pro Sekunde. Gelenkgrenzen und Bodenkontakte auf den verbliebenen Platten bestimmen die Pose. Nach der Erholung übernimmt wieder die Laufanimation. Der Server entscheidet über Treffer und Abstürze anhand der Figur als Ganzes. Einzelne Gliedmaßen werden lokal simuliert und können auf zwei Bildschirmen unterschiedlich liegen.
- `src/game/scene.ts` führt Kamera, Figuren und Effekte zusammen. `src/game/roof.ts` baut die 25 Platten mit Unterzügen, Betonkern, Baustellenaufzug, Sprungtuch und Lüfter. `src/entities/crew.ts` modelliert die Outfits, `src/entities/runner.ts` animiert sie. `src/main.ts` verbindet Tastatur, Lobby, Anzeige, synthetische Geräusche und Netzwerk.
- Die vier lokal ausgelieferten Grafiken unter `public` sind KI-generierte Spielgrafiken einschließlich der Figurenstudie aus dem PRD. Die Darstellung der Stadt ist eine Hintergrundgrafik. Die Spielwelt davor ist dreidimensional.
- Für lokale Entwicklung `npm run dev` anstelle von `npm start` ausführen. Der Port ist über PORT einstellbar. `npm test` prüft die Simulation, `npm run build` die Typen und das Webpaket. `npm run test:browser` benötigt einen Build, Chrome und Port 5188. Laufende Server vorher auf den zu prüfenden Stand bringen. Screenshots stehen nach den Tests in `artifacts`.
- Die Browserprüfungen decken echte Eingaben, einen Pixeltest, Ausweichen, Parade, Aufprall, Wurf, Training mit Neustart, Druckwellen, Wiederverbinden, gleichzeitige Teilnahme, Wertung und Revanche ab. Vier unabhängige Sitzungen auf einem Rechner ersetzen keinen Test an vier physischen Rechnern. Räume und Punkte bestehen bis zum Ende der Sitzung oder bis der Server neu startet.

Im lokalen Grafiktest am 10.12.2026 lief das Bot-Training in Chrome 158 auf einer Intel Iris Xe mit Direct3D 11. Bei 1920 × 1080 Pixeln, Pixeldichte 1, aktiven Schatten und Kantenglättung wurden in 20 aufeinanderfolgenden Messsekunden 58 bis 60 Browserframes pro Sekunde gezählt. Der Median lag bei 60. Der im PRD vorgesehene Spielspaßtest mit zwei unabhängigen Vierergruppen steht aus.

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
