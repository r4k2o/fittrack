# Trainingsmodell

Wie die App Pläne baut (`src/lib/planner.ts`), Gewichte steigert (`src/lib/progression.ts`),
Aufwärmsätze vorschlägt (`src/lib/warmup.ts`) und Fortschritt misst (`src/lib/strength.ts`), und worauf das
beruht. Stand: Dezember 2026.

**Zur Quellenlage.** Die Studien wurden über Suchergebnisse und Zusammenfassungen (Abstracts)
ausgewertet, nicht im Volltext. Zahlen, die das Modell daraus ableitet, sind als Regel der App
gekennzeichnet. Wo die Forschung nichts Eindeutiges sagt, steht das dabei.

## 1. Der Plan

Der Leitgedanke: wenige Sätze, hart und ausgeruht. **2 Sätze pro Übung, 2 bis 3 Minuten Pause, höchstens
7 Übungen.**

| Regel der App | Beleg |
| --- | --- |
| 2 Sätze pro Übung. Höchstens eine Übung pro Einheit bekommt einen dritten, nie eine schwere Beinübung; beim Kraftziel ist es die erste schwere Übung | 2–3 und 4–6 Sätze pro Übung unterscheiden sich beim Muskelaufbau nicht signifikant (Effekt 0,34 gegen 0,44, p = 0,29; 1 Satz: 0,24) ([Krieger 2010](https://pubmed.ncbi.nlm.nih.gov/20300012/)), bei der Kraft ist der Unterschied ähnlich klein ([Ralston et al. 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5684266)) |
| Pausen: 3 Minuten bei Grundübungen, 2 bei Isolation, nie weniger | 3 Minuten brachten mehr Kraft und mehr Wachstum am Oberschenkel als 1 Minute ([Schoenfeld et al. 2016](https://pubmed.ncbi.nlm.nih.gov/26605807/)). Bankdrücken braucht 3–5 Minuten, damit die Wiederholungen stabil bleiben, Isolation 2 ([Senna et al. 2016](https://www.bisp-surf.de/Record/PU201603001186)). Kniebeugen schaffen mit 5 Minuten am meisten ([Rahimi 2005](https://jssm.org/jssm-04-361.xml-Fulltext)). Mit 3–5 Minuten fällt die Leistung erst ab Satz 3, mit 1 Minute schon ab Satz 2 ([Senna et al. 2011](https://pubmed.ncbi.nlm.nih.gov/21993029/)) |
| Höchstens 7 Übungen pro Einheit | Keine Studie dazu gefunden. Das ist eine praktische Grenze: Was danach käme, macht man müde |
| Ziel sind 8 Sätze pro Muskel und Woche für Einsteiger und in der Diät, 10 mit etwas und 12 mit viel Erfahrung; Waden und Bauch 4, ein Schwerpunkt-Muskel 4 mehr. Direkt nie über 20 | Das ACSM nennt etwa 10 Sätze pro Muskel und Woche als Richtwert ([ACSM 2026](https://acsm.org/resistance-training-guidelines-update-2026/), [Kurzfassung](https://acsm.org/science-spotlight-acsm-releases-new-position-stand-on-resistance-training/)). Der Zuwachs ist bei den ersten Sätzen am größten ([Pelland et al. 2025](https://colab.ws/articles/10.1007/s40279-025-02344-w)) |
| Unter 4 Sätzen pro Muskel und Woche kommt ein Hinweis | Etwa 4 Sätze gelten als kleinste wirksame Menge ([Iversen et al. 2021](https://pubmed.ncbi.nlm.nih.gov/34125411/), [Pelland et al. 2025](https://www.fisiologiadelejercicio.com/wp-content/uploads/2025/12/The-Resistance-Training-Dose-Response.pdf)) |
| Übungen werden einzeln vergeben, jede dorthin, wo sie pro Minute am meisten bringt. Ein mitarbeitender Muskel zählt halb | Mehr Volumen bringt mehr Wachstum, aber mit abnehmendem Ertrag; halb gezählte Hilfssätze erklären die Daten am besten (Pelland et al., [Preprint](https://sportrxiv.org/index.php/server/preprint/view/460)) |
| Jeder große Muskel mindestens zweimal pro Woche, sobald die Tage es zulassen | Empfehlung des ACSM (oben). Pro Einheit ist beim Muskelaufbau ab etwa 11 gewichteten Sätzen, bei der Kraft ab etwa 2 direkten kein weiterer Zuwachs sicher zu erkennen ([Remmert et al. 2026](https://link.springer.com/article/10.1007/s40279-026-02590-6)) |
| 6–10 Wiederholungen bei der ersten schweren Übung, 8–12 bei weiteren Grundübungen, 10–15 oder 12–20 bei Isolation. Kraftziel: eine Übung mit 3–6 zuerst | Muskeln wachsen über einen weiten Bereich von Lasten ähnlich, Maximalkraft braucht schwere ([Currier et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10579494/)) |
| Jeder Satz endet mit 1 Wiederholung in Reserve | Näher am Versagen wächst der Muskel etwas besser, die Kraft nicht ([Robinson et al. 2024](https://pubmed.ncbi.nlm.nih.gov/38393985/)); 1–2 in Reserve bringen etwa so viel wie Versagen bei weniger Ermüdung ([Refalo et al. 2024](https://tandfonline.com/doi/full/10.1080/02640414.2024.2321021)). Bei nur 2 Sätzen zählt die Anstrengung umso mehr |
| Keine automatischen Supersätze. Von Hand lassen sie sich im Plan verbinden | Sie sparen Zeit bei gleichem Wachstum ([Zhang et al. 2025](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12011898/)), kürzen aber genau die Pause, auf der dieses Modell aufbaut. Eine Entscheidung der App |
| Freie Gewichte und Maschinen gleichwertig; Einsteiger beginnen mit geführten oder Kurzhantel-Übungen | Kein Unterschied beim Muskelaufbau ([Haugen et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10426227/)). Der Einstieg mit geführten Übungen ist eine Entscheidung der App: leichter zu lernen, leichter zu steigern |
| Zwei Übungen pro Muskel wechseln sich über die Woche ab und bleiben dann | Etwas Abwechslung hilft, zufälliges Wechseln nicht ([Kassiano et al. 2022](https://pubmed.ncbi.nlm.nih.gov/35438660/)) |
| Grundübungen zuerst | Für das Wachstum ist die Reihenfolge egal, Kraft steigt am meisten bei dem, was zuerst kommt ([Nunes et al. 2020](https://pubmed.ncbi.nlm.nih.gov/32077380/)) |
| Trizeps bevorzugt über Kopf, Beinbeuger bevorzugt sitzend | Trizepsstrecken über Kopf: 1,4- bis 1,5-mal so viel Wachstum ([Maeo et al. 2022](https://pubmed.ncbi.nlm.nih.gov/35819335/)). Sitzende Beinbeuger und stehendes Wadenheben beruhen auf allgemeinem Wissen und wurden für dieses Dokument nicht nachgeprüft. Für andere Muskeln ist der Vorteil langer Muskellängen uneinheitlich |

**Was dagegen spricht.** Wenige Sätze sind ein Tausch, kein Geschenk. In einer Studie mit 1, 3 und 5 Sätzen
pro Übung wuchs der Muskel mit mehr Sätzen mehr, die Kraft stieg überall gleich
([Schoenfeld et al. 2019](https://pubmed.ncbi.nlm.nih.gov/30153194/)). Eine ältere Studie mit 3, 6 und 12
Sätzen pro Muskel und Woche fand nach 10 Wochen ähnliche Zuwächse
([Ostrowski et al. 1997](https://sponet.de/sponet/Record/4000764?lng=en)). Das Modell verzichtet also
vielleicht auf das letzte Stück Wachstum und bekommt dafür Einheiten, die man wirklich durchhält. Auch bei den
Pausen ist die Lage nicht eindeutig: Eine Metaanalyse sah über 90 Sekunden keinen nennenswerten Vorteil mehr
([Singer et al. 2024](https://www.frontiersin.org/articles/10.3389/fspor.2024.1429789/full)), ihre
Teilnehmenden waren aber überwiegend untrainiert
([Biolayne](https://biolayne.com/reps/issue-28/which-between-set-rest-interval-is-best-for-muscle-growth/)).

**Zeit.** Ein Satz zählt 1 Minute plus seine Pause, dazu kommen 5 Minuten Aufwärmen, in die auch
die Aufwärmsätze fallen. Daraus ergeben sich etwa 3 Übungen in 30 Minuten, 5 bis 6 in 45 und 7 in 60.

**Eigener Plan.** Wer den Plan selbst zusammenstellt, bekommt für jede Übung dieselben Vorgaben (2 Sätze,
Bereich, Pause) und kann alles ändern. Die App baut einen eigenen Plan nie von selbst um.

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
5. **Zu schwer**, wenn der Schnitt der Sätze mehr als 1,5 Wiederholungen unter dem Bereich liegt: Das Gewicht
   geht so weit herunter, dass der Bereich wieder passt. Eine Wiederholung zu wenig nach einer Steigerung ist
   normal, dann bleibt das Gewicht.
6. **Drei Trainings ohne Fortschritt oder vier Wochen Pause:** 10 % leichter und neuer Anlauf. Als Fortschritt
   zählt ein besserer Schnitt oder ein besserer einzelner Satz, denn bei 2 Sätzen ist der Schnitt allein grob.

Dass sich die Last nach der eigenen Leistung richtet und nicht nach festen Prozenten, war für Kraft in
einer [Netzwerk-Metaanalyse von 2025](https://pubmed.ncbi.nlm.nih.gov/40791980/) überlegen. Die genauen
Schwellen (zwei Wiederholungen, 1,5 unter dem Bereich, drei Trainings, 10 %) sind Regeln der App.

Bewusst nicht enthalten:

- **Geplante Deload-Wochen.** Eine Woche ganz ohne Training half dem Wachstum nicht und kostete etwas
  Kraft ([Coleman et al. 2024](https://peerj.com/articles/16777)).
- **Automatisch mehr Sätze.** 30 oder 60 % mehr Volumen brachten nicht mehr Muskel als gleich viel
  ([J Appl Physiol 2025](https://pubmed.ncbi.nlm.nih.gov/39665246/)).
- **Reserve abfragen.** Menschen unterschätzen ihre Reserve im Schnitt um etwa eine Wiederholung
  ([Halperin et al. 2021](https://pubmed.ncbi.nlm.nih.gov/34542869/)). Die App rechnet mit dem, was
  gemacht wurde.

## 3. Die Aufwärmsätze

Vor den normalen Sätzen schlägt die App Aufwärmsätze vor, mit der Übung selbst und immer schwerer:

| Aufwärmsätze | Gewicht × Wiederholungen |
| --- | --- |
| 1 | 70 % × 6 |
| 2 | 50 % × 8, 80 % × 4 |
| 3 | 40 % × 8, 60 % × 5, 80 % × 3 |

1. **Je schwerer die Übung, desto mehr.** Kniebeuge und Heben mit der Stange: 3. Drücken und Rudern mit der
   Stange: 2, bei höchstens 5 Wiederholungen 3. Beinübungen an Maschinen oder mit Kurzhanteln: 2. Alle anderen
   Übungen: 1.
2. **Nie mehr Aufwärmsätze als normale Sätze.** Bei 2 Sätzen Kniebeuge sind es also 2.
3. **Der Muskel ist schon warm**, weil eine Übung davor ihn trainiert hat, auch nur helfend: einer weniger, mit
   der Stange aber mindestens 1.
4. **Gerundet wird nach unten** auf einen Schritt, den es gibt, mit der Langhantel nie unter 20 kg. Stufen, für
   die ein leichtes Gewicht keinen Platz lässt, fallen weg.
5. **Keine Aufwärmsätze** gibt es bei Haltezeiten, Bändern und Übungen nur mit dem Körpergewicht. Mit
   Zusatzgewicht kommt ein Satz ohne davor. An der Klimmzugmaschine heißt leichter mehr Unterstützung.
6. **Was du änderst, gilt ab dann** bei jedem Training mit der Übung und wandert mit dem Arbeitsgewicht mit.
   Auch die Zahl der normalen Sätze bleibt, wenn du die Art eines Satzes geändert hast, solange der Plan
   dieselbe Zahl vorgibt.

Aufwärmsätze zählen weder für die Steigerung noch für Rekorde, Volumen und Kraftzuwachs.

Belegt ist die Richtung, nicht die genaue Zahl. Bei 40 trainierten Männern gelang das Bankdrücken nach einem
Aufwärmen in Stufen von 40 auf 80 % am besten; bei der Kniebeuge half vor allem der schwere Satz mit 80 %, wenige
Wiederholungen mit leichtem Gewicht reichten nicht
([Ribeiro et al. 2020](https://pubmed.ncbi.nlm.nih.gov/32971729/)). Wer wenig Zeit hat, kann sich auf das
Aufwärmen mit der Übung selbst beschränken ([Iversen et al. 2021](https://pubmed.ncbi.nlm.nih.gov/34125411/)).
Dagegen steht eine kleine Studie mit 13 Teilnehmenden: 20 Minuten Radfahren vor den Aufwärmsätzen brachten an der
Beinpresse etwas mehr ([Abad et al. 2011](https://pubmed.ncbi.nlm.nih.gov/21544000/)). Eine Übersichtsarbeit dazu,
wie viele Aufwärmsätze nötig sind, fand sich nicht. Zahl, Prozente, die Grenze durch die normalen
Sätze und die Pause von 1 Minute sind deshalb Regeln der App.

## 4. Der Kraftzuwachs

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
