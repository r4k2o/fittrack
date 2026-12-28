// Where a food stands in the supermarket, what it is called on the list and how it is sold.
// One food of the built-in list per line, under its aisle:
//   Name | name on the shopping list (empty: the same) | how it is sold, "Dose=240"
// "Stück", "Kopf" and the like are counted (3 Stück), packages are given next to the grams.

/** In the order one walks past them; "Vorrat" is what most kitchens have anyway. */
export const AISLES = ['Obst & Gemüse', 'Brot', 'Kühlregal', 'Fleischersatz & Tofu', 'Nudeln, Reis & Müsli', 'Dosen & Gläser', 'Tiefkühl', 'Sonstiges', 'Vorrat'] as const
export type Aisle = (typeof AISLES)[number]

export const SHOP_TEXT = `
# Obst & Gemüse
Apfel||Stück=180
Banane||Stück=120
Heidelbeeren||Tasse=125
Zitrone||Stück=80
Limette||Stück=50
Avocado||Stück=150
Karotte|Karotten|Stück=80
Gurke||Stück=300
Tomate|Tomaten|Stück=100
Kirschtomaten||Packung=250
Paprika rot|Paprika|Stück=160
Zwiebel|Zwiebeln|Stück=80
Rote Zwiebel|Rote Zwiebeln|Stück=80
Knoblauch||Zehe=4
Ingwer||Stück=30
Lauch||Stange=150
Frühlingszwiebel|Frühlingszwiebeln|Bund=100
Brokkoli||Stück=400
Zucchini||Stück=200
Spinat|Babyspinat|Packung=125
Eisbergsalat||Kopf=400
Kopfsalat|Grüner Salat|Kopf=250
Gemischter Salat|Salatmischung|Packung=150
Rucola||Packung=100
Champignons||Packung=250
Süßkartoffel|Süßkartoffeln|Stück=300
Kartoffeln|Erdäpfel|
Pak Choi||Stück=150
Sojasprossen||Packung=200
Petersilie||Bund=30
Schnittlauch||Bund=25
Basilikum (frisch)|Basilikum|Topf=30
# Brot
Vollkornbrot||
Semmel|Semmeln|Stück=50
Fladenbrot||Stück=200
Burger-Brötchen||Stück=60
Wrap (Weizentortilla)|Wraps|Stück=60
Naan||Stück=130
# Kühlregal
Skyr||Becher=450
Magerquark|Magertopfen|Becher=250
Hüttenkäse||Becher=200
Joghurt (3,5 %)|Naturjoghurt|Becher=250
Joghurt griechisch (2 %)|Griechischer Joghurt (2 %)|Becher=200
Griechischer Joghurt (0 %)||Becher=500
Sauerrahm (15 %)|Sauerrahm|Becher=250
Kochsahne (15 %)|Kochobers (15 %)|Becher=200
Frischkäse light||Packung=175
Milch (1,5 %)|Milch|Packung=1000
Ei|Eier|Stück=60
Eigelb|Eier (nur Dotter)|Stück=18
Butter||Packung=250
Feta||Packung=200
Halloumi||Packung=200
Mozzarella light||Kugel=125
Parmesan|Parmesan oder vegetarischer Hartkäse|Stück=200
Reibekäse||Packung=200
Cheddar|Cheddar in Scheiben|Packung=150
Bergkäse||
Tsatsiki||Becher=250
Hummus||Becher=200
Caesar-Dressing||Flasche=250
Gnocchi||Packung=500
Spätzle (gekocht)|Spätzle (Kühlregal)|Packung=500
Tortelloni (frisch)|Tortelloni|Packung=250
Schupfnudeln||Packung=500
Flammkuchenteig||Rolle=260
Béchamelsauce||Packung=300
# Fleischersatz & Tofu
Veganes Hack|Veganes Faschiertes|Packung=180
Vegane Hühnerstreifen||Packung=180
Veganes Kebap|Veganes Kebap oder Gyros|Packung=180
Veganes Schnitzel|Vegane Schnitzel|Packung=180
Vegane Bratwurst|Vegane Bratwürstel|Packung=200
Veganes Burger-Patty|Vegane Burger-Patties|Packung=220
Veganer Speck|Vegane Speckwürfel|Packung=125
Veganer Schinken|Veganer Schinken in Scheiben|Packung=100
Vegane Cevapcici||Packung=200
Vegane Fleischlaberl||Packung=180
Falafel||Packung=200
Tofu natur|Tofu|Packung=200
Räuchertofu||Packung=200
# Nudeln, Reis & Müsli
Nudeln (trocken)|Nudeln|Packung=500
Spaghetti (trocken)|Spaghetti|Packung=500
Linsennudeln (trocken)|Linsennudeln|Packung=250
Mie-Nudeln (trocken)|Mie-Nudeln|Packung=250
Lasagneblätter||Packung=250
Reis (trocken)|Reis|Packung=1000
Couscous (trocken)|Couscous|Packung=500
Rote Linsen (trocken)|Rote Linsen|Packung=500
Haferflocken||Packung=500
Granola||Packung=375
Chiasamen||Packung=200
# Dosen & Gläser
Gehackte Tomaten (Dose)|Gehackte Tomaten|Dose=400
Passierte Tomaten||Packung=500
Tomatenmark||Tube=200
Kidneybohnen (Dose)|Kidneybohnen|Dose=250
Schwarze Bohnen (Dose)|Schwarze Bohnen|Dose=250
Kichererbsen (Dose)|Kichererbsen|Dose=240
Mais (Dose)|Mais|Dose=285
Sauerkraut||Packung=500
Gewürzgurken|Essiggurkerl|Glas=360
Kokosmilch||Dose=400
Currypaste||Glas=120
Salsa (Tomate)|Salsa|Glas=300
Ajvar||Glas=350
Pesto||Glas=190
Apfelmus||Glas=360
Teriyaki-Sauce||Flasche=250
# Tiefkühl
Beerenmischung (TK)|Beerenmischung|Packung=300
Blattspinat (TK)|Blattspinat|Packung=450
Erbsen (TK)|Erbsen|Packung=450
Wokgemüse (TK)|Wokgemüse|Packung=600
Edamame||Packung=400
Pommes frites (Backofen)|Pommes|Packung=750
Vegane Nuggets||Packung=200
Vegane Fischstäbchen||Packung=250
# Sonstiges
Walnüsse||Packung=100
Kürbiskerne||Packung=100
Sesam||Packung=100
Zartbitterschokolade||Tafel=100
Whey-Protein (Pulver)|Proteinpulver|
# Vorrat
Rapsöl||
Olivenöl||
Sesamöl||
Sojasoße|Sojasauce|
Honig||
Senf||
Ketchup||
Erdnussbutter||
Weizenmehl|Mehl|
Maisstärke||
Zucker||
`
