# Ideen für später

Nicht umgesetzt. Hier festgehalten, damit sie bei der Planung nicht verloren gehen.

## Automatische Nachbestellung über Lieferdienste

**Voraussetzung.** Der Vorrat, der mit Version 2.0 entfernt wurde (zuletzt enthalten in Commit `3c9cc7e`).

**Idee.** Die App kennt den Vorrat und den Verbrauch. Daraus sagt sie voraus, wann ein
Lebensmittel leer sein wird, und bereitet eine Nachbestellung bei einem verknüpften
Anbieter vor: zum Beispiel Gurkerl in Wien für Lebensmittel, oder More Nutrition für
Proteinpulver und Supplements, wenn die Produkte im Vorrat von dort stammen.

**Ablauf.**

1. Der Nutzer verknüpft sein Konto beim Anbieter in der App.
2. Die App schlägt vor: „Nudeln reichen noch etwa 3 Tage. Bei Gurkerl nachbestellen?“
3. Der Nutzer bestätigt. Vorerst immer manuell; ob und wie vollständig autonome
   Bestellungen in Österreich zulässig sind, wird vorher rechtlich geprüft.

**Monetarisierung.** Umsatzbeteiligung pro vermittelter Bestellung (zum Beispiel 0,5–1 %,
je nach Vertrag). Die App bleibt für Nutzer kostenlos, Bestellungen kosten nicht mehr.

**Offene Punkte.**

- Partnerverträge und Schnittstellen (keine öffentliche Bestell-API bekannt).
- Zuordnung der Vorratsprodukte zu Artikeln des Anbieters, am besten über die EAN.
- Zahlungsfreigabe, Widerrufsrecht (FAGG), Budgetgrenzen, einfache Kündigung.
- DSGVO: ausdrückliche Einwilligung, Ernährungs- und Kaufdaten sind sensibel.
- Nachweis der Zusätzlichkeit für den Partner (Attribution: wäre ohnehin bestellt worden?).
