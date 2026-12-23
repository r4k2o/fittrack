# Trainingsmodell

Wie die App Pläne baut (`src/lib/planner.ts`), Gewichte steigert (`src/lib/progression.ts`) und
Fortschritt misst (`src/lib/strength.ts`), und worauf das beruht. Stand: Dezember 2026.

**Zur Quellenlage.** Die Studien wurden über Suchergebnisse und Zusammenfassungen (Abstracts)
ausgewertet, nicht im Volltext. Zahlen, die das Modell daraus ableitet, sind als Regel der App
gekennzeichnet. Wo die Forschung nichts Eindeutiges sagt, steht das dabei.

## 1. Der Plan

| Regel der App | Beleg |
| --- | --- |
| Ziel sind 10 Sätze pro Muskel und Woche für Einsteiger und in der Diät, 12 mit etwas und 16 mit viel Erfahrung; Waden und Bauch 6, ein Schwerpunkt-Muskel 4 mehr. Direkt nie über 20 | Das ACSM nennt etwa 10 Sätze pro Muskel und Woche als Richtwert, aus 137 Übersichtsarbeiten mit über 30.000 Personen ([ACSM 2026](https://acsm.org/resistance-training-guidelines-update-2026/), [Kurzfassung](https://acsm.org/science-spotlight-acsm-releases-new-position-stand-on-resistance-training/)) |
| Sätze werden einzeln vergeben, jeder dorthin, wo er pro Minute am meisten bringt. Ein mitarbeitender Muskel zählt halb | Mehr Volumen bringt mehr Wachstum, aber mit abnehmendem Ertrag; halb gezählte Hilfssätze erklären die Daten am besten ([Pelland et al. 2025](https://colab.ws/articles/10.1007/s40279-025-02344-w), [Preprint](https://sportrxiv.org/index.php/server/preprint/view/460)) |
| Höchstens 10 Sätze pro Muskel in einer Einheit | Ab etwa 11 gewichteten Sätzen pro Einheit ist kein weiterer Zuwachs mehr sicher zu erkennen ([Remmert et al. 2026](https://link.springer.com/article/10.1007/s40279-026-02590-6)) |
| Jeder große Muskel mindestens zweimal pro Woche, sobald es zwei Trainingstage gibt | Empfehlung des ACSM (oben). Bei gleichem Wochenvolumen hängt Wachstum kaum von der Häufigkeit ab, Kraft schon (Pelland et al.) |
| 6–10 Wiederholungen bei der ersten schweren Übung, 8–12 bei weiteren Grundübungen, 10–15 oder 12–20 bei Isolation. Kraftziel: eine Übung mit 3–6 zuerst | Muskeln wachsen über einen weiten Bereich von Lasten ähnlich, Maximalkraft braucht schwere ([Currier et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10579494/)) |
| Grundübungen mit 2, Isolation mit 1 Wiederholung in Reserve | Näher am Versagen wächst der Muskel etwas besser, die Kraft nicht ([Robinson et al. 2024](https://pubmed.ncbi.nlm.nih.gov/38393985/)); 1–2 in Reserve bringen etwa so viel wie Versagen bei weniger Ermüdung ([Refalo et al. 2024](https://tandfonline.com/doi/full/10.1080/02640414.2024.2321021)) |
| Pausen: 2 Minuten bei Grundübungen, 75 Sekunden bei Isolation, 3 Minuten bei schweren Kraftsätzen | Über 60 Sekunden ein kleiner Vorteil, über 90 Sekunden kein nennenswerter mehr ([Singer et al. 2024](https://www.frontiersin.org/articles/10.3389/fspor.2024.1429789/full)) |
| Supersätze nur bei Einheiten bis 45 Minuten und nur für Muskeln, die sich nicht stören | Gleiches Wachstum in deutlich weniger Zeit ([Zhang et al. 2025](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12011898/), [Burke et al.](https://rgu-repository.worktribe.com/output/2934908/less-time-same-gains-comparison-of-superset-vs-traditional-set-training-on-muscular-adaptations)) |
| Freie Gewichte und Maschinen gleichwertig; Einsteiger beginnen mit geführten oder Kurzhantel-Übungen | Kein Unterschied beim Muskelaufbau ([Haugen et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10426227/)). Der Einstieg mit geführten Übungen ist eine Entscheidung der App: leichter zu lernen, leichter zu steigern |
| Zwei Übungen pro Muskel wechseln sich über die Woche ab und bleiben dann | Etwas Abwechslung hilft, zufälliges Wechseln nicht ([Kassiano et al. 2022](https://pubmed.ncbi.nlm.nih.gov/35438660/)) |
| Grundübungen zuerst | Für das Wachstum ist die Reihenfolge egal, Kraft steigt am meisten bei dem, was zuerst kommt ([Nunes et al. 2020](https://pubmed.ncbi.nlm.nih.gov/32077380/)) |
| Trizeps bevorzugt über Kopf, Beinbeuger bevorzugt sitzend | Trizepsstrecken über Kopf: 1,4- bis 1,5-mal so viel Wachstum ([Maeo et al. 2022](https://pubmed.ncbi.nlm.nih.gov/35819335/)). Sitzende Beinbeuger und stehendes Wadenheben beruhen auf allgemeinem Wissen und wurden für dieses Dokument nicht nachgeprüft. Für andere Muskeln ist der Vorteil langer Muskellängen uneinheitlich |

**Zeit.** Ein Satz einer Grundübung zählt 3 Minuten (schwer 4), ein Isolationssatz 2, dazu 5 Minuten
Aufwärmen. Daraus ergeben sich etwa 3, 4, 5, 6, 7 und 8 Übungen für 20, 30, 45, 60, 75 und 90 Minuten.

## 2. Die Steigerung

Nach jedem Training rechnet die App die Vorgabe für das nächste Mal aus. Abhaken genügt.

1. **Erst Wiederholungen, dann Gewicht.** Beides baut ähnlich viel Muskel auf
   ([Plotkin et al. 2022](https://peerj.com/articles/14142)); kleine Schritte bei den Wiederholungen
   gehen immer, auch wenn die nächste Hantel 2 kg schwerer ist.
2. **Besser als letztes Mal:** eine Wiederholung mehr in jedem Satz. **Gleich gut:** eine mehr im
   schwächsten Satz. **Schlechter:** die Vorgabe bleibt.
3. **Gewicht rauf**, sobald der erste Satz das obere Ende des Bereichs erreicht und die anderen
   höchstens zwei Wiederholungen darunter liegen. Um wie viel, liest die App aus der gezeigten Leistung
   (geschätztes Einermaximum nach Epley), höchstens 10 % auf einmal.
4. **Großer Sprung zur nächsten Hantel:** Die Wiederholungen steigen über den Bereich hinaus, bis das
   schwerere Gewicht passt.
5. **Drei Trainings ohne Fortschritt oder vier Wochen Pause:** 10 % leichter und neuer Anlauf.

Dass sich die Last nach der eigenen Leistung richtet und nicht nach festen Prozenten, war für Kraft in
einer [Netzwerk-Metaanalyse von 2025](https://pubmed.ncbi.nlm.nih.gov/40791980/) überlegen. Die genauen
Schwellen (zwei Wiederholungen, drei Trainings, 10 %) sind Regeln der App.

Bewusst nicht enthalten:

- **Geplante Deload-Wochen.** Eine Woche ganz ohne Training half dem Wachstum nicht und kostete etwas
  Kraft ([Coleman et al. 2024](https://peerj.com/articles/16777)).
- **Automatisch mehr Sätze.** 30 oder 60 % mehr Volumen brachten nicht mehr Muskel als gleich viel
  ([J Appl Physiol 2025](https://pubmed.ncbi.nlm.nih.gov/39665246/)).
- **Reserve abfragen.** Menschen unterschätzen ihre Reserve im Schnitt um etwa eine Wiederholung
  ([Halperin et al. 2021](https://pubmed.ncbi.nlm.nih.gov/34542869/)). Die App rechnet mit dem, was
  gemacht wurde.

## 3. Der Kraftzuwachs

Muskelmasse lässt sich aus Trainingsdaten nicht messen, Kraft schon. Über Monate im gleichen
Wiederholungsbereich ist sie das beste verfügbare Zeichen für Muskelaufbau. Am Anfang läuft sie dem
Muskel voraus, weil die Bewegung erst gelernt wird. Der Index ist eine eigene Konstruktion der App:

1. Aus jedem Training zählt pro Übung der beste Satz: `Last × (1 + Wiederholungen ÷ 30)`. Bei
   Körpergewichtsübungen gehört das eigene Gewicht zur Last, mit einem festen Wert, damit eine Diät
   nicht wie Kraftverlust aussieht. Haltezeiten, Bänder ohne Gewicht und die Klimmzugmaschine mit
   Unterstützung zählen nicht.
2. Jede Übung wird nur mit sich selbst verglichen. Ausgangswert ist das bessere der ersten zwei
   Trainings: Das passende Gewicht zu finden, ist kein Kraftzuwachs.
3. Pro Woche wird die mittlere Veränderung aller aktuellen Übungen (letzte 4 Wochen trainiert) an den
   Index angehängt. Neue Übungen steigen auf dem aktuellen Stand ein, alte fallen ohne Sprung heraus.
   Ein Planwechsel verschiebt die Kurve also nicht.
4. Mehr als 25 % pro Woche und Übung werden abgeschnitten, damit ein Tippfehler nichts verfälscht.
5. Unter 1 % Veränderung in 4 Wochen heißt „gleich geblieben“. In der Diät ist das ein gutes Ergebnis.
