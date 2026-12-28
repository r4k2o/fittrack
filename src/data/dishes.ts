// The dishes that come with the app: vegetarian, most of them quick, many with plant-based
// mince, strips or sausages in place of meat, and with what any supermarket has. The values
// follow from the ingredients, which are foods of the built-in list (baseFoods.ts), raw
// unless their name says otherwise. A dish becomes a recipe of the user's own once it is
// logged, cooked, liked or changed.
//
// `meals` says when a dish suits: B breakfast, L lunch, D dinner, S snack. `keeps` is how
// many days portions stay good in the fridge (0: eat it fresh), kept to the careful side;
// rice dishes get three days at most.

export type DishKind = 'Nudeln' | 'Reis' | 'Erdäpfel' | 'Brot & Wraps' | 'Bowl & Salat' | 'Eier' | 'Süß' | 'Snack'

export interface DishSource {
  name: string
  /** Stands in for a photo until the user takes one; without it, the picture of its kind. */
  pic?: string
  meals: string
  /** Minutes from start to table. */
  min: number
  serves: number
  keeps: number
  freezes?: boolean
  kind: DishKind
  /** The appliance that does the work, where it is not simply the stove. */
  tool?: 'Airfryer' | 'Reiskocher' | 'Mikrowelle' | 'Ofen' | 'Wasserkocher'
  /** "Food grams; food grams", by the names in the built-in list. */
  items: string
  /** What nobody weighs. */
  spice?: string
  steps: string[]
  /** Burgers and the like: eaten whole, not by the quarter. */
  whole?: boolean
  /** Another dish that shares the work, and how. */
  pairs?: [name: string, tip: string]
}

export const KIND_PIC: Record<DishKind, string> = { Nudeln: '🍝', Reis: '🍛', Erdäpfel: '🥔', 'Brot & Wraps': '🌯', 'Bowl & Salat': '🥗', Eier: '🍳', Süß: '🥣', Snack: '🍎' }

export const DISHES: readonly DishSource[] = [
  // ---- Frühstück ------------------------------------------------------------------------
  {
    name: 'Overnight Oats mit Beeren', pic: '🍓', meals: 'BS', min: 5, serves: 2, keeps: 3, kind: 'Süß',
    items: 'Haferflocken 120; Skyr 300; Milch (1,5 %) 240; Chiasamen 20; Beerenmischung (TK) 200; Honig 20',
    spice: 'Zimt oder Vanille',
    steps: ['Haferflocken, Skyr, Milch, Chiasamen und Honig in zwei Gläsern verrühren.', 'Beeren gefroren daraufgeben, zudecken und über Nacht in den Kühlschrank stellen.', 'In der Früh umrühren und kalt essen.'],
  },
  {
    name: 'Topfencreme mit Banane und Nüssen', pic: '🍌', meals: 'BS', min: 5, serves: 1, keeps: 0, kind: 'Süß',
    items: 'Magerquark 250; Milch (1,5 %) 50; Banane 120; Walnüsse 20; Honig 10',
    spice: 'Zimt',
    steps: ['Topfen mit Milch, Honig und Zimt glatt rühren.', 'Banane in Scheiben schneiden, mit den Nüssen daraufgeben.'],
  },
  {
    name: 'Protein-Porridge mit Apfel', pic: '🍎', meals: 'B', min: 8, serves: 1, keeps: 0, kind: 'Süß', tool: 'Mikrowelle',
    items: 'Haferflocken 60; Milch (1,5 %) 250; Magerquark 125; Apfel 120; Honig 10',
    spice: 'Zimt, eine Prise Salz',
    steps: ['Haferflocken mit Milch und Salz in einer großen Schüssel 2–3 Minuten in der Mikrowelle erhitzen, einmal umrühren.', 'Apfel klein schneiden oder reiben.', 'Topfen unter den heißen Brei rühren, Apfel, Honig und Zimt darauf.'],
  },
  {
    name: 'Eierspeis auf Vollkornbrot', pic: '🍳', meals: 'BD', min: 10, serves: 1, keeps: 0, kind: 'Eier',
    items: 'Ei 180; Vollkornbrot 100; Kirschtomaten 100; Butter 8; Schnittlauch 5',
    spice: 'Salz, Pfeffer',
    steps: ['Eier mit Salz und Pfeffer verquirlen.', 'Butter in der Pfanne schmelzen, Eier bei kleiner Hitze unter Rühren stocken lassen.', 'Auf das Brot geben, Tomaten und Schnittlauch dazu.'],
  },
  {
    name: 'Avocado-Brot mit Ei', pic: '🥑', meals: 'BS', min: 10, serves: 1, keeps: 0, kind: 'Eier', tool: 'Wasserkocher',
    items: 'Vollkornbrot 100; Avocado 70; Ei 120; Hüttenkäse 50; Zitrone 10',
    spice: 'Salz, Pfeffer, Chiliflocken',
    steps: ['Wasser im Wasserkocher aufkochen, in einen kleinen Topf geben und die Eier 7 Minuten kochen.', 'Brot toasten, Avocado mit Zitronensaft und Salz daraufdrücken.', 'Hüttenkäse und halbierte Eier darauf, mit Chiliflocken bestreuen.'],
  },
  {
    name: 'Bananen-Pancakes mit Topfen', pic: '🥞', meals: 'B', min: 15, serves: 1, keeps: 0, kind: 'Süß',
    items: 'Ei 120; Haferflocken 50; Banane 120; Magerquark 100; Rapsöl 5; Heidelbeeren 50',
    spice: '1 TL Backpulver, Zimt',
    steps: ['Eier, Haferflocken, Banane, die Hälfte vom Topfen, Backpulver und Zimt pürieren.', 'Im Öl kleine Pancakes backen, pro Seite etwa 2 Minuten.', 'Mit dem restlichen Topfen und den Heidelbeeren essen.'],
  },
  {
    name: 'Frühstücks-Wrap mit Ei und Speck', meals: 'BL', min: 10, serves: 1, keeps: 0, kind: 'Brot & Wraps', whole: true,
    items: 'Wrap (Weizentortilla) 60; Ei 120; Veganer Speck 40; Reibekäse 20; Spinat 30; Rapsöl 3',
    spice: 'Salz, Pfeffer',
    steps: ['Veganen Speck im Öl knusprig braten.', 'Verquirlte Eier dazugeben und stocken lassen.', 'Mit Spinat und Käse in den Wrap rollen und kurz von beiden Seiten anbraten.'],
  },
  {
    name: 'Joghurt mit Granola und Heidelbeeren', pic: '🫐', meals: 'BS', min: 2, serves: 1, keeps: 0, kind: 'Süß',
    items: 'Griechischer Joghurt (0 %) 250; Granola 45; Heidelbeeren 100; Honig 5',
    steps: ['Joghurt in eine Schüssel geben, Granola, Beeren und Honig darauf.'],
  },
  {
    name: 'Baked Oats mit Schoko', pic: '🍫', meals: 'BS', min: 35, serves: 4, keeps: 4, freezes: true, kind: 'Süß', tool: 'Ofen',
    items: 'Haferflocken 240; Ei 120; Banane 240; Magerquark 250; Milch (1,5 %) 200; Zartbitterschokolade 40',
    spice: '1 Päckchen Backpulver, Zimt, eine Prise Salz',
    steps: ['Ofen auf 180 °C Heißluft vorheizen.', 'Bananen zerdrücken, mit allem außer der Schokolade verrühren.', 'In eine kleine Auflaufform geben, gehackte Schokolade darauf und 25 Minuten backen.', 'In vier Stücke schneiden. Schmeckt kalt oder kurz in der Mikrowelle gewärmt.'],
  },

  // ---- mit Fleischersatz ------------------------------------------------------------------
  {
    name: 'Spaghetti Bolognese', meals: 'LD', min: 25, serves: 4, keeps: 4, freezes: true, kind: 'Nudeln',
    items: 'Spaghetti (trocken) 320; Veganes Hack 360; Passierte Tomaten 500; Zwiebel 80; Karotte 160; Knoblauch 8; Tomatenmark 30; Olivenöl 15; Parmesan 40',
    spice: 'Oregano, Basilikum, Salz, Pfeffer',
    steps: ['Zwiebel, Knoblauch und Karotten fein schneiden und im Öl anbraten.', 'Veganes Faschiertes dazu und krümelig braten, Tomatenmark kurz mitrösten.', 'Passierte Tomaten und Gewürze dazu, 10 Minuten köcheln lassen.', 'Inzwischen die Spaghetti kochen. Mit Käse servieren.'],
    pairs: ['Burrito-Bowl mit Faschiertem', 'Brat gleich die doppelte Menge Faschiertes an: Die Hälfte ohne Tomaten wegstellen, damit ist die Bowl am nächsten Tag in 10 Minuten fertig.'],
  },
  {
    name: 'Burrito-Bowl mit Faschiertem', pic: '🥙', meals: 'LD', min: 20, serves: 2, keeps: 3, kind: 'Reis', tool: 'Reiskocher',
    items: 'Reis (trocken) 140; Veganes Hack 200; Schwarze Bohnen (Dose) 250; Mais (Dose) 100; Salsa (Tomate) 100; Avocado 75; Sauerrahm (15 %) 50; Limette 25; Rapsöl 5',
    spice: 'Kreuzkümmel, Paprikapulver, Chili, Salz',
    steps: ['Reis im Reiskocher kochen.', 'Veganes Faschiertes im Öl anbraten und kräftig würzen.', 'Bohnen und Mais abtropfen lassen und kurz mitwärmen.', 'Alles auf dem Reis anrichten, Salsa, Avocado, Sauerrahm und Limettensaft darauf.'],
    pairs: ['Chili sin Carne', 'Reis, Bohnen, Mais und Faschiertes brauchst du für beide.'],
  },
  {
    name: 'Chili sin Carne', pic: '🌶️', meals: 'LD', min: 35, serves: 4, keeps: 3, freezes: true, kind: 'Reis', tool: 'Reiskocher',
    items: 'Veganes Hack 360; Kidneybohnen (Dose) 500; Gehackte Tomaten (Dose) 800; Mais (Dose) 200; Paprika rot 320; Zwiebel 160; Knoblauch 8; Tomatenmark 30; Rapsöl 15; Reis (trocken) 240',
    spice: 'Chili, Kreuzkümmel, Paprikapulver, Salz, ein Stück Schokolade',
    steps: ['Zwiebel, Knoblauch und Paprika würfeln und im Öl anbraten.', 'Veganes Faschiertes mitbraten, Tomatenmark und Gewürze dazu.', 'Tomaten, abgetropfte Bohnen und Mais dazu, 20 Minuten köcheln lassen.', 'Inzwischen den Reis im Reiskocher kochen. Reste rasch abkühlen lassen.'],
    pairs: ['Quesadillas mit Bohnen und Käse', 'Ein Rest Chili ist die beste Füllung für Quesadillas.'],
  },
  {
    name: 'Fleischlaberl mit Erdäpfelpüree', pic: '🥔', meals: 'LD', min: 30, serves: 2, keeps: 3, kind: 'Erdäpfel',
    items: 'Vegane Fleischlaberl 300; Kartoffeln 600; Milch (1,5 %) 100; Butter 20; Erbsen (TK) 200; Rapsöl 5',
    spice: 'Salz, Muskatnuss',
    steps: ['Erdäpfel schälen, würfeln und in Salzwasser 15 Minuten weich kochen.', 'Fleischlaberl im Öl oder im Airfryer braten, Erbsen kurz kochen.', 'Erdäpfel mit heißer Milch, Butter, Salz und Muskat zerstampfen.'],
  },
  {
    name: 'Burger mit Pommes', pic: '🍔', meals: 'LD', min: 20, serves: 1, keeps: 0, kind: 'Brot & Wraps', tool: 'Airfryer', whole: true,
    items: 'Burger-Brötchen 60; Veganes Burger-Patty 110; Cheddar 25; Eisbergsalat 30; Tomate 50; Gewürzgurken 30; Ketchup 20; Pommes frites (Backofen) 150',
    spice: 'Salz, Pfeffer, Röstzwiebeln',
    steps: ['Pommes im Airfryer bei 200 °C 15 Minuten knusprig machen, einmal schütteln.', 'Patty in der Pfanne braten, am Schluss den Käse darauf schmelzen lassen.', 'Brötchen kurz anrösten und mit Ketchup, Salat, Tomate, Gurkerl und Patty belegen.'],
  },
  {
    name: 'Kebap im Fladenbrot', pic: '🥙', meals: 'LD', min: 12, serves: 1, keeps: 0, kind: 'Brot & Wraps', tool: 'Airfryer', whole: true,
    items: 'Fladenbrot 110; Veganes Kebap 130; Eisbergsalat 50; Tomate 80; Rote Zwiebel 30; Tsatsiki 60; Rapsöl 3',
    spice: 'Chiliflocken, Oregano',
    steps: ['Veganes Kebap mit dem Öl im Airfryer bei 200 °C 8 Minuten rösten oder scharf anbraten.', 'Fladenbrot die letzten 2 Minuten mitwärmen und aufschneiden.', 'Mit Tsatsiki, Salat, Tomate, Zwiebel und Kebap füllen.'],
    pairs: ['Gyros mit Reis und Tsatsiki', 'Eine Packung veganes Kebap und ein Becher Tsatsiki reichen für beide.'],
  },
  {
    name: 'Gyros mit Reis und Tsatsiki', pic: '🍚', meals: 'LD', min: 20, serves: 2, keeps: 3, kind: 'Reis', tool: 'Reiskocher',
    items: 'Veganes Kebap 300; Reis (trocken) 140; Gurke 200; Tomate 200; Rote Zwiebel 60; Tsatsiki 150; Rapsöl 10',
    spice: 'Oregano, Paprikapulver, Salz, Zitronensaft',
    steps: ['Reis im Reiskocher kochen.', 'Veganes Gyros im Öl scharf anbraten, Zwiebel mitrösten, mit Oregano und Paprika würzen.', 'Gurke und Tomaten würfeln und salzen.', 'Mit Reis und Tsatsiki anrichten.'],
  },
  {
    name: 'Schnitzel mit Petersilerdäpfeln', pic: '🍋', meals: 'LD', min: 25, serves: 1, keeps: 0, kind: 'Erdäpfel', tool: 'Airfryer',
    items: 'Veganes Schnitzel 180; Kartoffeln 300; Gurke 150; Joghurt (3,5 %) 60; Butter 10; Petersilie 5; Zitrone 20',
    spice: 'Salz, Pfeffer, Dille',
    steps: ['Erdäpfel in Salzwasser 15–20 Minuten kochen.', 'Schnitzel im Airfryer bei 190 °C 10–12 Minuten knusprig machen, einmal wenden.', 'Gurke hobeln und mit Joghurt, Salz und Dille mischen.', 'Erdäpfel in Butter und Petersilie schwenken, mit Zitrone servieren.'],
  },
  {
    name: 'Kokos-Curry mit Hühnerstreifen', meals: 'LD', min: 25, serves: 4, keeps: 3, freezes: true, kind: 'Reis', tool: 'Reiskocher',
    items: 'Vegane Hühnerstreifen 360; Kokosmilch 400; Currypaste 60; Brokkoli 400; Paprika rot 320; Reis (trocken) 260; Rapsöl 10; Sojasoße 30',
    spice: 'Limettensaft, Salz',
    steps: ['Reis im Reiskocher kochen.', 'Vegane Hühnerstreifen im Öl anbraten und herausnehmen.', 'Currypaste kurz anrösten, Kokosmilch dazu, Brokkoli und Paprika darin 8 Minuten garen.', 'Hühnerstreifen zurück in die Sauce, mit Sojasauce und Limette abschmecken.'],
  },
  {
    name: 'Butter Chicken', meals: 'LD', min: 30, serves: 4, keeps: 3, freezes: true, kind: 'Reis', tool: 'Reiskocher',
    items: 'Vegane Hühnerstreifen 400; Passierte Tomaten 500; Kochsahne (15 %) 200; Joghurt (3,5 %) 100; Zwiebel 160; Knoblauch 12; Ingwer 15; Butter 20; Reis (trocken) 260',
    spice: 'Garam Masala, Kurkuma, Paprikapulver, Salz',
    steps: ['Reis im Reiskocher kochen.', 'Zwiebel, Knoblauch und Ingwer fein schneiden und in der Butter weich braten, Gewürze kurz mitrösten.', 'Passierte Tomaten dazu und 10 Minuten köcheln, dann Kochsahne und Joghurt einrühren.', 'Vegane Hühnerstreifen in der Sauce 5 Minuten ziehen lassen.'],
  },
  {
    name: 'Caesar-Wrap mit Nuggets', meals: 'LD', min: 15, serves: 1, keeps: 0, kind: 'Brot & Wraps', tool: 'Airfryer', whole: true,
    items: 'Wrap (Weizentortilla) 120; Vegane Nuggets 120; Kopfsalat 60; Tomate 60; Caesar-Dressing 25; Parmesan 10',
    spice: 'Pfeffer',
    steps: ['Nuggets im Airfryer bei 200 °C 10 Minuten knusprig machen.', 'Salat und Tomate schneiden, mit Dressing und Käse mischen.', 'Mit den Nuggets in zwei Wraps rollen.'],
  },
  {
    name: 'Naan-Pizza', pic: '🍕', meals: 'LD', min: 12, serves: 1, keeps: 0, kind: 'Brot & Wraps', tool: 'Airfryer', whole: true,
    items: 'Naan 130; Passierte Tomaten 80; Mozzarella light 125; Champignons 60; Veganer Schinken 40',
    spice: 'Oregano, Salz, Basilikum',
    steps: ['Naan mit passierten Tomaten bestreichen und würzen.', 'Mit Schinken, Champignons und Mozzarella belegen.', 'Im Airfryer bei 190 °C 6–8 Minuten backen, im Ofen bei 220 °C etwa 10.'],
  },
  {
    name: 'Carbonara mit Speck', pic: '🥓', meals: 'LD', min: 15, serves: 1, keeps: 0, kind: 'Nudeln',
    items: 'Spaghetti (trocken) 90; Ei 60; Eigelb 18; Parmesan 25; Veganer Speck 60; Olivenöl 5',
    spice: 'Viel schwarzer Pfeffer, Salz',
    steps: ['Spaghetti kochen, eine Tasse Kochwasser aufheben.', 'Veganen Speck im Öl knusprig braten.', 'Ei, Eigelb, Käse und Pfeffer verrühren.', 'Pfanne vom Herd nehmen, Nudeln, Eimischung und etwas Kochwasser zügig unterrühren, bis es cremig ist.'],
  },
  {
    name: 'Schinkenfleckerl', pic: '🧀', meals: 'LD', min: 45, serves: 4, keeps: 3, freezes: true, kind: 'Nudeln', tool: 'Ofen',
    items: 'Nudeln (trocken) 320; Veganer Schinken 250; Ei 180; Sauerrahm (15 %) 250; Reibekäse 120; Zwiebel 80; Butter 10',
    spice: 'Salz, Pfeffer, Muskatnuss, Petersilie',
    steps: ['Fleckerl knapp bissfest kochen, Ofen auf 180 °C Heißluft vorheizen.', 'Zwiebel in Butter anschwitzen, Schinken würfeln und kurz mitbraten.', 'Mit Nudeln, Eiern, Sauerrahm und der Hälfte vom Käse mischen und würzen.', 'In eine Form geben, restlichen Käse darauf und 25 Minuten backen.'],
  },
  {
    name: 'Lasagne mit Faschiertem', pic: '🍅', meals: 'LD', min: 60, serves: 4, keeps: 4, freezes: true, kind: 'Nudeln', tool: 'Ofen',
    items: 'Veganes Hack 360; Lasagneblätter 180; Passierte Tomaten 700; Béchamelsauce 300; Reibekäse 120; Zwiebel 80; Karotte 160; Olivenöl 10',
    spice: 'Oregano, Salz, Pfeffer',
    steps: ['Zwiebel und Karotten fein schneiden, im Öl anbraten, veganes Faschiertes mitbraten.', 'Passierte Tomaten und Gewürze dazu, 10 Minuten köcheln.', 'Sauce, Lasagneblätter und Béchamel in eine Form schichten, Käse darauf.', '35 Minuten bei 180 °C Heißluft backen. Davon bist du nur 20 Minuten beschäftigt.'],
  },
  {
    name: 'Cevapcici mit Ajvar-Reis', pic: '🫑', meals: 'LD', min: 25, serves: 2, keeps: 3, kind: 'Reis', tool: 'Reiskocher',
    items: 'Vegane Cevapcici 250; Reis (trocken) 140; Paprika rot 160; Erbsen (TK) 150; Zwiebel 80; Ajvar 80; Joghurt (3,5 %) 80; Rapsöl 5',
    spice: 'Paprikapulver, Salz',
    steps: ['Reis mit gewürfeltem Paprika, Erbsen und der Hälfte vom Ajvar im Reiskocher kochen.', 'Cevapcici in der Pfanne oder im Airfryer bei 190 °C 10 Minuten braten.', 'Mit Zwiebelringen, Joghurt und dem restlichen Ajvar servieren.'],
  },
  {
    name: 'Bratwürstel mit Ofenerdäpfeln', pic: '🌭', meals: 'LD', min: 30, serves: 1, keeps: 0, kind: 'Erdäpfel', tool: 'Airfryer',
    items: 'Vegane Bratwurst 150; Kartoffeln 300; Sauerkraut 150; Senf 15; Rapsöl 5',
    spice: 'Salz, Paprikapulver, Kümmel',
    steps: ['Erdäpfel in Spalten schneiden, mit Öl, Salz und Paprika mischen und im Airfryer bei 200 °C 20 Minuten garen.', 'Würstel die letzten 8 Minuten dazulegen.', 'Sauerkraut mit Kümmel wärmen, mit Senf servieren.'],
  },
  {
    name: 'Erdäpfelgulasch mit Würstel', pic: '🍲', meals: 'LD', min: 40, serves: 4, keeps: 4, kind: 'Erdäpfel',
    items: 'Kartoffeln 1000; Zwiebel 300; Vegane Bratwurst 375; Paprika rot 160; Tomatenmark 30; Rapsöl 10; Sauerrahm (15 %) 80; Semmel 200',
    spice: 'Paprikapulver edelsüß, Majoran, Kümmel, Suppenwürze, ein Schuss Essig',
    steps: ['Zwiebeln in Ringe schneiden und im Öl goldbraun rösten.', 'Tomatenmark und Paprikapulver einrühren, sofort mit Essig und 700 ml Suppe ablöschen.', 'Erdäpfel und Paprika würfeln und 20 Minuten weich kochen.', 'Würstel in Scheiben schneiden, anbraten und dazugeben. Mit Sauerrahm und Semmel essen.'],
  },
  {
    name: 'Cremige Nudeln mit Hühnerstreifen', pic: '🥦', meals: 'LD', min: 18, serves: 2, keeps: 3, kind: 'Nudeln',
    items: 'Nudeln (trocken) 160; Vegane Hühnerstreifen 200; Frischkäse light 120; Brokkoli 300; Milch (1,5 %) 100; Knoblauch 4; Rapsöl 5; Parmesan 15',
    spice: 'Salz, Pfeffer, Zitronensaft',
    steps: ['Nudeln kochen, den Brokkoli die letzten 4 Minuten mitkochen.', 'Vegane Hühnerstreifen mit Knoblauch im Öl anbraten.', 'Frischkäse und Milch einrühren, Nudeln und Brokkoli dazu, mit Käse und Zitrone abschmecken.'],
  },
  {
    name: 'Flammkuchen mit Speck', pic: '🫓', meals: 'LD', min: 20, serves: 2, keeps: 0, kind: 'Brot & Wraps', tool: 'Ofen', whole: true,
    items: 'Flammkuchenteig 260; Sauerrahm (15 %) 150; Veganer Speck 100; Rote Zwiebel 80; Lauch 80; Reibekäse 50',
    spice: 'Salz, Pfeffer, Muskatnuss',
    steps: ['Ofen auf 220 °C vorheizen.', 'Teig ausrollen, mit gewürztem Sauerrahm bestreichen.', 'Zwiebel und Lauch in dünne Ringe schneiden, mit Speck und Käse darauf verteilen.', '12 Minuten backen, bis der Rand braun ist.'],
  },

  // ---- Tofu, Hülsenfrüchte, Käse, Ei ----------------------------------------------------------
  {
    name: 'Knuspertofu mit Reis und Brokkoli', pic: '🥦', meals: 'LD', min: 25, serves: 2, keeps: 3, kind: 'Reis', tool: 'Airfryer',
    items: 'Tofu natur 400; Maisstärke 20; Sojasoße 45; Honig 15; Reis (trocken) 140; Brokkoli 400; Rapsöl 10; Sesam 10',
    spice: 'Knoblauchpulver, Chili',
    steps: ['Reis im Reiskocher kochen. Mit einem Dämpfeinsatz gart der Brokkoli gleich darüber, sonst 5 Minuten in Salzwasser.', 'Tofu ausdrücken und würfeln, mit 1 EL Sojasauce, Öl und Stärke mischen.', 'Im Airfryer bei 200 °C 15 Minuten knusprig machen, einmal schütteln.', 'Restliche Sojasauce mit Honig und Chili erwärmen, über den Tofu geben, Sesam darauf.'],
  },
  {
    name: 'Teriyaki-Nudeln mit Tofu', pic: '🥡', meals: 'LD', min: 15, serves: 2, keeps: 3, kind: 'Nudeln',
    items: 'Mie-Nudeln (trocken) 150; Räuchertofu 250; Wokgemüse (TK) 400; Teriyaki-Sauce 70; Sojasoße 20; Sesamöl 10',
    spice: 'Ingwer, Chili',
    steps: ['Räuchertofu würfeln und im Sesamöl anbraten.', 'Gefrorenes Wokgemüse dazu und 5 Minuten scharf braten.', 'Nudeln mit kochendem Wasser übergießen, 4 Minuten ziehen lassen und abgießen.', 'Mit Teriyaki- und Sojasauce in der Pfanne schwenken.'],
  },
  {
    name: 'Erdnuss-Nudeln', pic: '🥜', meals: 'LD', min: 15, serves: 2, keeps: 3, kind: 'Nudeln',
    items: 'Mie-Nudeln (trocken) 150; Erdnussbutter 50; Sojasoße 45; Räuchertofu 200; Gurke 150; Karotte 160; Limette 50; Honig 10',
    spice: 'Chili, Ingwer',
    steps: ['Nudeln mit kochendem Wasser übergießen, 4 Minuten ziehen lassen, eine halbe Tasse Wasser aufheben.', 'Erdnussbutter, Sojasauce, Limettensaft, Honig und etwas Nudelwasser glatt rühren.', 'Tofu, Gurke und Karotten in Streifen schneiden, alles mischen. Schmeckt warm und kalt.'],
  },
  {
    name: 'Gebratener Reis mit Ei', pic: '🍳', meals: 'LD', min: 15, serves: 1, keeps: 0, kind: 'Reis',
    items: 'Reis (trocken) 70; Ei 120; Räuchertofu 80; Erbsen (TK) 100; Karotte 80; Frühlingszwiebel 30; Sojasoße 25; Sesamöl 8',
    spice: 'Chili, Pfeffer',
    steps: ['Am besten mit gekochtem Reis vom Vortag (gut 200 g), sonst frisch kochen und ausdampfen lassen.', 'Tofu und Karotte klein würfeln und im Öl anbraten, Erbsen dazu.', 'Reis dazu und scharf braten, an den Rand schieben und die Eier daneben stocken lassen.', 'Alles mischen, mit Sojasauce und Frühlingszwiebel fertig machen.'],
  },
  {
    name: 'Schnelle Ramen mit Ei', pic: '🍜', meals: 'LD', min: 12, serves: 1, keeps: 0, kind: 'Nudeln', tool: 'Wasserkocher',
    items: 'Mie-Nudeln (trocken) 75; Ei 120; Räuchertofu 100; Pak Choi 100; Sojasprossen 50; Sojasoße 25; Sesamöl 5; Frühlingszwiebel 15',
    spice: 'Suppenwürze, Ingwer, Chiliöl',
    steps: ['Eier 7 Minuten kochen.', '500 ml Wasser im Wasserkocher aufkochen, mit Suppenwürze, Sojasauce und Ingwer in einen Topf geben.', 'Nudeln und Pak Choi 3–4 Minuten darin garen.', 'In eine Schüssel geben, Tofu, Sprossen, halbierte Eier und Frühlingszwiebel darauf, mit Sesamöl beträufeln.'],
  },
  {
    name: 'Rote-Linsen-Dal', pic: '🍲', meals: 'LD', min: 30, serves: 4, keeps: 3, freezes: true, kind: 'Reis', tool: 'Reiskocher',
    items: 'Rote Linsen (trocken) 320; Kokosmilch 200; Gehackte Tomaten (Dose) 400; Blattspinat (TK) 300; Zwiebel 160; Knoblauch 8; Ingwer 15; Rapsöl 10; Reis (trocken) 200; Joghurt (3,5 %) 200',
    spice: 'Currypulver, Kurkuma, Kreuzkümmel, Salz',
    steps: ['Reis im Reiskocher kochen.', 'Zwiebel, Knoblauch und Ingwer im Öl anbraten, Gewürze mitrösten.', 'Linsen, Tomaten, Kokosmilch und 600 ml Wasser dazu, 15 Minuten köcheln.', 'Spinat einrühren, bis er heiß ist. Mit Joghurt servieren.'],
  },
  {
    name: 'Linsennudeln mit Pesto und Mozzarella', pic: '🌿', meals: 'LD', min: 12, serves: 1, keeps: 0, kind: 'Nudeln',
    items: 'Linsennudeln (trocken) 90; Pesto 25; Mozzarella light 60; Kirschtomaten 150; Rucola 20',
    spice: 'Salz, Pfeffer',
    steps: ['Linsennudeln kochen, sie sind meist nach 7–8 Minuten fertig.', 'Tomaten halbieren, Mozzarella würfeln.', 'Alles mit dem Pesto mischen, Rucola darauf.'],
  },
  {
    name: 'Tortelloni in Tomatensauce', meals: 'LD', min: 10, serves: 1, keeps: 0, kind: 'Nudeln',
    items: 'Tortelloni (frisch) 200; Passierte Tomaten 150; Hüttenkäse 100; Blattspinat (TK) 75; Olivenöl 5',
    spice: 'Knoblauch, Basilikum, Salz',
    steps: ['Spinat mit Knoblauch im Öl auftauen, passierte Tomaten dazu und würzen.', 'Tortelloni 3 Minuten kochen und in der Sauce schwenken.', 'Hüttenkäse darauf verteilen.'],
  },
  {
    name: 'Spinat-Feta-Nudeln', pic: '🥬', meals: 'LD', min: 15, serves: 1, keeps: 0, kind: 'Nudeln',
    items: 'Nudeln (trocken) 90; Blattspinat (TK) 150; Feta 75; Kirschtomaten 100; Knoblauch 4; Olivenöl 5',
    spice: 'Muskatnuss, Pfeffer',
    steps: ['Nudeln kochen.', 'Knoblauch im Öl anbraten, Spinat darin auftauen, Tomaten dazu.', 'Feta zerbröseln, mit etwas Nudelwasser cremig rühren und die Nudeln darin schwenken.'],
  },
  {
    name: 'Gnocchi-Pfanne mit Halloumi', pic: '🥘', meals: 'LD', min: 15, serves: 1, keeps: 0, kind: 'Erdäpfel',
    items: 'Gnocchi 220; Halloumi 80; Zucchini 200; Kirschtomaten 150; Olivenöl 5',
    spice: 'Rosmarin, Pfeffer',
    steps: ['Halloumi würfeln und ohne Öl goldbraun braten, herausnehmen.', 'Gnocchi direkt aus der Packung im Öl knusprig braten, Zucchini dazu.', 'Tomaten kurz mitbraten, Halloumi darüber.'],
  },
  {
    name: 'Ofengemüse mit Feta', pic: '🍠', meals: 'LD', min: 40, serves: 2, keeps: 3, kind: 'Bowl & Salat', tool: 'Ofen',
    items: 'Süßkartoffel 400; Paprika rot 320; Zucchini 200; Kichererbsen (Dose) 240; Feta 200; Olivenöl 10; Tsatsiki 100',
    spice: 'Oregano, Paprikapulver, Salz',
    steps: ['Ofen auf 200 °C Heißluft vorheizen.', 'Gemüse in Stücke schneiden, mit Kichererbsen, Öl und Gewürzen auf ein Blech geben.', 'Feta in die Mitte legen und 30 Minuten backen. Du bist nur 10 Minuten beschäftigt.', 'Feta zerdrücken und untermischen, Tsatsiki dazu.'],
  },
  {
    name: 'Falafel-Bowl mit Hummus', pic: '🧆', meals: 'LD', min: 15, serves: 1, keeps: 0, kind: 'Bowl & Salat', tool: 'Airfryer',
    items: 'Falafel 140; Couscous (trocken) 50; Gurke 100; Tomate 100; Hummus 50; Joghurt (3,5 %) 80',
    spice: 'Zitronensaft, Salz, Petersilie',
    steps: ['Falafel im Airfryer bei 190 °C 10 Minuten knusprig machen.', 'Couscous mit 100 ml kochendem Wasser übergießen, 5 Minuten zugedeckt quellen lassen.', 'Gurke und Tomate würfeln, mit Zitrone und Salz mischen.', 'Alles mit Hummus und Joghurt anrichten.'],
  },
  {
    name: 'Halloumi-Wrap', pic: '🌯', meals: 'LD', min: 12, serves: 1, keeps: 0, kind: 'Brot & Wraps', whole: true,
    items: 'Wrap (Weizentortilla) 120; Halloumi 80; Paprika rot 80; Rucola 20; Tsatsiki 60',
    spice: 'Pfeffer, Zitronensaft',
    steps: ['Halloumi in Scheiben ohne Öl goldbraun braten.', 'Wraps kurz in der Pfanne wärmen, mit Tsatsiki bestreichen.', 'Paprika in Streifen, Rucola und Halloumi darauf, einrollen.'],
    pairs: ['Gnocchi-Pfanne mit Halloumi', 'Eine Packung Halloumi reicht für beide.'],
  },
  {
    name: 'Quesadillas mit Bohnen und Käse', pic: '🌮', meals: 'LD', min: 12, serves: 1, keeps: 0, kind: 'Brot & Wraps', whole: true,
    items: 'Wrap (Weizentortilla) 120; Kidneybohnen (Dose) 125; Reibekäse 50; Mais (Dose) 40; Salsa (Tomate) 60; Joghurt griechisch (2 %) 60',
    spice: 'Kreuzkümmel, Chili, Salz',
    steps: ['Bohnen grob zerdrücken, mit Mais, der Hälfte der Salsa und den Gewürzen mischen.', 'Auf einen Wrap streichen, Käse darüber und den zweiten Wrap darauflegen.', 'In der Pfanne pro Seite 3 Minuten braten, in Stücke schneiden, mit Joghurt und Salsa essen.'],
  },
  {
    name: 'Käsespätzle mit Salat', pic: '🧀', meals: 'LD', min: 15, serves: 1, keeps: 0, kind: 'Eier',
    items: 'Spätzle (gekocht) 250; Bergkäse 60; Zwiebel 80; Butter 8; Gemischter Salat 100',
    spice: 'Salz, Pfeffer, Schnittlauch, Essig für den Salat',
    steps: ['Zwiebel in Ringe schneiden und in der Butter langsam braun rösten, herausnehmen.', 'Spätzle aus dem Kühlregal in der Pfanne heiß machen, Käse in Schichten unterheben.', 'Zwiebel darauf, mit Salat servieren.'],
  },
  {
    name: 'Eiernockerl mit Salat', pic: '🥚', meals: 'LD', min: 10, serves: 1, keeps: 0, kind: 'Eier',
    items: 'Spätzle (gekocht) 220; Ei 180; Butter 8; Kopfsalat 100; Schnittlauch 5',
    spice: 'Salz, Pfeffer, Essig',
    steps: ['Spätzle oder Nockerl aus dem Kühlregal in der Butter anbraten.', 'Verquirlte Eier darübergießen und stocken lassen.', 'Mit Schnittlauch und grünem Salat essen.'],
  },
  {
    name: 'Shakshuka', pic: '🍅', meals: 'BLD', min: 25, serves: 2, keeps: 0, kind: 'Eier',
    items: 'Gehackte Tomaten (Dose) 400; Ei 240; Paprika rot 160; Zwiebel 80; Feta 80; Fladenbrot 200; Olivenöl 8',
    spice: 'Kreuzkümmel, Paprikapulver, Chili, Salz',
    steps: ['Zwiebel und Paprika im Öl weich braten, Gewürze dazu.', 'Tomaten dazu und 8 Minuten einkochen.', 'Vier Mulden machen, Eier hineinschlagen und zugedeckt 6 Minuten stocken lassen.', 'Feta darüberbröseln, mit Fladenbrot essen.'],
  },
  {
    name: 'Ofenkartoffel mit Hüttenkäse', pic: '🥔', meals: 'LD', min: 12, serves: 1, keeps: 0, kind: 'Erdäpfel', tool: 'Mikrowelle',
    items: 'Kartoffeln 400; Hüttenkäse 200; Butter 5; Schnittlauch 5; Gemischter Salat 80; Kürbiskerne 10',
    spice: 'Salz, Pfeffer',
    steps: ['Große Erdäpfel mit der Gabel einstechen und in der Mikrowelle 8–10 Minuten garen, einmal wenden.', 'Aufschneiden, Butter und Salz hinein.', 'Mit Hüttenkäse, Schnittlauch und Kernen füllen, Salat dazu.'],
  },
  {
    name: 'Kichererbsensalat mit Feta', meals: 'LDS', min: 10, serves: 2, keeps: 2, kind: 'Bowl & Salat',
    items: 'Kichererbsen (Dose) 240; Feta 150; Gurke 200; Tomate 200; Rote Zwiebel 40; Olivenöl 10; Zitrone 40; Vollkornbrot 100',
    spice: 'Oregano, Salz, Pfeffer',
    steps: ['Kichererbsen abspülen, Gemüse würfeln.', 'Mit Olivenöl, Zitronensaft und Gewürzen mischen, Feta darüber.', 'Brot dazu. Zum Mitnehmen ideal.'],
  },
  {
    name: 'Kaiserschmarrn mit Topfen', pic: '🥞', meals: 'BLD', min: 20, serves: 1, keeps: 0, kind: 'Süß',
    items: 'Ei 180; Weizenmehl 60; Magerquark 125; Milch (1,5 %) 80; Butter 10; Apfelmus 120',
    spice: 'Vanille, eine Prise Salz, etwas Staubzucker',
    steps: ['Eier trennen, Eiklar mit Salz steif schlagen.', 'Dotter, Topfen, Milch, Mehl und Vanille glatt rühren, Schnee unterheben.', 'In der Butter zugedeckt goldbraun backen, wenden und in Stücke reißen.', 'Mit Apfelmus essen.'],
  },
  {
    name: 'Couscous-Salat zum Mitnehmen', meals: 'LD', min: 15, serves: 2, keeps: 3, kind: 'Bowl & Salat', tool: 'Wasserkocher',
    items: 'Couscous (trocken) 120; Räuchertofu 200; Gurke 150; Paprika rot 160; Kirschtomaten 150; Olivenöl 10; Zitrone 40; Ajvar 40',
    spice: 'Petersilie, Kreuzkümmel, Salz',
    steps: ['Couscous mit 240 ml kochendem Wasser übergießen und 5 Minuten quellen lassen.', 'Tofu und Gemüse klein würfeln.', 'Alles mit Ajvar, Öl, Zitrone und Gewürzen mischen.'],
  },

  // ---- Snacks ------------------------------------------------------------------------------
  {
    name: 'Topfen mit Beeren', pic: '🍓', meals: 'SB', min: 3, serves: 1, keeps: 0, kind: 'Snack',
    items: 'Magerquark 250; Beerenmischung (TK) 125; Honig 10',
    steps: ['Beeren kurz in der Mikrowelle auftauen.', 'Mit dem Topfen und Honig verrühren.'],
  },
  {
    name: 'Brot mit Hüttenkäse und Tomate', pic: '🍞', meals: 'SB', min: 3, serves: 1, keeps: 0, kind: 'Snack', whole: true,
    items: 'Vollkornbrot 50; Hüttenkäse 100; Tomate 80',
    spice: 'Salz, Pfeffer, Kresse',
    steps: ['Brot mit Hüttenkäse bestreichen, Tomate darauf und würzen.'],
  },
  {
    name: 'Edamame mit Salz', pic: '🫛', meals: 'S', min: 5, serves: 1, keeps: 0, kind: 'Snack', tool: 'Mikrowelle',
    items: 'Edamame 150',
    spice: 'Grobes Salz, Chili',
    steps: ['Gefrorene Edamame mit einem Schluck Wasser zugedeckt 3–4 Minuten in der Mikrowelle garen.', 'Abgießen und salzen.'],
  },
  {
    name: 'Protein-Shake mit Banane', pic: '🥤', meals: 'SB', min: 2, serves: 1, keeps: 0, kind: 'Snack',
    items: 'Whey-Protein (Pulver) 30; Milch (1,5 %) 300; Banane 120',
    steps: ['Alles mixen. Ohne Mixer: Shake schütteln und die Banane dazu essen.'],
  },
  {
    name: 'Apfel mit Erdnussbutter', pic: '🍏', meals: 'S', min: 2, serves: 1, keeps: 0, kind: 'Snack',
    items: 'Apfel 180; Erdnussbutter 25',
    steps: ['Apfel in Spalten schneiden und in die Erdnussbutter tunken.'],
  },
  {
    name: 'Hummus mit Gemüsesticks', pic: '🥕', meals: 'S', min: 5, serves: 1, keeps: 0, kind: 'Snack',
    items: 'Hummus 75; Karotte 160; Gurke 150',
    steps: ['Gemüse in Stifte schneiden und in den Hummus tunken.'],
  },
  {
    name: 'Nuggets mit Joghurt-Dip', pic: '🍗', meals: 'S', min: 12, serves: 1, keeps: 0, kind: 'Snack', tool: 'Airfryer',
    items: 'Vegane Nuggets 100; Joghurt griechisch (2 %) 100; Gurke 100',
    spice: 'Paprikapulver, Knoblauchpulver, Salz',
    steps: ['Nuggets im Airfryer bei 200 °C 10 Minuten knusprig machen.', 'Joghurt würzen, mit Gurke dazu.'],
  },
  {
    name: 'Energy Balls', pic: '⚡', meals: 'S', min: 15, serves: 5, keeps: 7, freezes: true, kind: 'Snack', whole: true,
    items: 'Haferflocken 100; Erdnussbutter 80; Honig 40; Whey-Protein (Pulver) 60; Zartbitterschokolade 30; Milch (1,5 %) 40',
    spice: 'Eine Prise Salz',
    steps: ['Schokolade hacken, alles verkneten. Ist die Masse zu trocken, einen Schluck Milch dazu.', 'Zu 10 Kugeln rollen und kühl stellen. Eine Portion sind zwei Kugeln.'],
  },
]
