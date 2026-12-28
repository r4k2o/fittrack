// Builds src/data/products.txt, the packaged products the app knows without a network:
// the ones scanned most in Austria and Germany at Open Food Facts, with one entry for each
// product, a clean German name and plausible values.
//
//   node scripts/build-products.mjs products.tsv [--report]
//
// products.tsv is the CSV export of Open Food Facts, reduced to Austrian and German
// products and the columns below (the whole export is 1.6 GB compressed):
//
//   curl -s https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.gz \
//     | gunzip | node scripts/build-products.mjs --cut > products.tsv
//
// Data © Open Food Facts contributors, Open Database License (ODbL) 1.0.

import { createReadStream, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const COLUMNS = ['code', 'product_name', 'quantity', 'brands', 'categories_tags', 'stores', 'countries_tags', 'serving_size', 'popularity_tags', 'energy-kcal_100g', 'fat_100g', 'saturated-fat_100g', 'carbohydrates_100g', 'sugars_100g', 'fiber_100g', 'proteins_100g', 'salt_100g']
/** How many products the app gets. */
const MAX = 6000

async function* lines(stream) {
  yield* createInterface({ input: stream, crlfDelay: Infinity })
}

if (process.argv.includes('--cut')) {
  let at = null
  for await (const line of lines(process.stdin)) {
    const cells = line.split('\t')
    if (!at) {
      at = COLUMNS.map((c) => cells.indexOf(c))
      const country = cells.indexOf('countries_tags')
      at.country = country
      console.log(COLUMNS.join('\t'))
    } else if (/en:(austria|germany)/.test(cells[at.country] ?? '')) console.log(at.map((i) => cells[i] ?? '').join('\t'))
  }
  process.exit(0)
}

// ---- how popular --------------------------------------------------------------------------

const TOP = { 10: 1, 50: 0.95, 100: 0.9, 500: 0.8, 1000: 0.7, 5000: 0.5, 10000: 0.35, 50000: 0.15, 100000: 0.05 }
const YEAR = { 2026: 1, 2025: 1, 2024: 0.95, 2023: 0.9, 2022: 0.8, 2021: 0.7, 2020: 0.6, 2019: 0.55 }
/** 0 to 1, from "top-500-at-scans-2025"; Austria counts more than Germany. */
function popularity(tags) {
  const best = { at: 0, de: 0 }
  for (const [, n, c, y] of tags.matchAll(/top-(\d+)-(at|de)-scans-(\d+)/g)) best[c] = Math.max(best[c], (TOP[n] ?? 0) * (YEAR[y] ?? 0.5))
  return Math.min(1, Math.max(best.at, best.de * 0.75) + 0.1 * Math.min(best.at, best.de))
}

// ---- which kind of food -------------------------------------------------------------------

/** Not eaten by the portion, or not something to log: spices, tea leaves, gum, baby food … */
const DROP = /en:(spices|herbs-and-spices|spice-blends|salts|chewing-gums|teas|tea-bags|herbal-teas|baby-foods|baby-milks|food-additives|baking-powders|cooking-helpers|coffees|ground-coffees|coffee-beans|pet-food|dehydrated-broths|dehydrated-soups|vinegars|yeasts|sweeteners-substitutes|non-food-products|sugar-substitutes|open-beauty-facts|gelatins|infant-formulas|throat-lozenges|tobacco)(,|$)/
/** Supplements only as protein. */
const SUPPLEMENT = /en:(dietary-supplements|vitamins|creatine|minerals)(,|$)/
const PROTEIN = /protein|whey|casein|eiwei[ßs]/i

/**
 * German words for a category, only searched: "Käse" finds "Bergbaron". The most exact come
 * first and two are enough; one with "!" says it all.
 */
const KINDS = [
  ['!skyrs', 'Skyr', 'Joghurt'],
  ['greek-style-yogurts', 'Griechischer Joghurt'],
  ['yogurts|non-dairy-yogurts|soy-milk-yogurts', 'Joghurt'],
  ['quarks|lean-quark', 'Topfen', 'Quark'],
  ['cottage-cheeses', 'Hüttenkäse', 'Körniger Frischkäse'],
  ['cream-cheeses', 'Frischkäse'],
  ['mozzarella', 'Mozzarella', 'Käse'],
  ['feta|greek-cheeses', 'Feta', 'Käse'],
  ['gouda', 'Gouda', 'Käse'],
  ['emmentaler', 'Emmentaler', 'Käse'],
  ['grated-cheese', 'Reibekäse'],
  ['cheeses|cheese-spreads|cheese-substitutes|[^,]*käse[^,]*', 'Käse'],
  ['butters', 'Butter'],
  ['!margarines|de:streichfette', 'Margarine'],
  ['whipped-creams|creams', 'Schlagobers', 'Sahne'],
  ['sour-creams', 'Sauerrahm'],
  ['buttermilks', 'Buttermilch'],
  ['kefir', 'Kefir'],
  ['puddings', 'Pudding'],
  ['rice-puddings', 'Milchreis'],
  ['ice-creams-and-sorbets|ice-creams|ice-cream-bars|ice-cream-tubs', 'Eis'],
  ['oat-based-drinks', 'Haferdrink', 'Hafermilch'],
  ['soy-based-drinks', 'Sojadrink', 'Sojamilch'],
  ['almond-based-drinks', 'Mandeldrink', 'Mandelmilch'],
  ['coconut-milks-and-creams', 'Kokosmilch'],
  ['protein-shakes', 'Proteindrink'],
  ['flavoured-milks|dairy-drinks', 'Milchgetränk'],
  ['milks', 'Milch'],
  ['protein-powders', 'Proteinpulver'],
  ['protein-bars', 'Proteinriegel', 'Riegel'],
  ['cereal-bars|chocolate-cereal-bars|energy-bars|nut-bars', 'Müsliriegel', 'Riegel'],
  ['candy-chocolate-bars', 'Schokoriegel'],
  ['dark-chocolates', 'Zartbitterschokolade'],
  ['white-chocolates', 'Weiße Schokolade'],
  ['milk-chocolates', 'Milchschokolade'],
  ['chocolates|chocolate-bars|chocolate-candies|filled-chocolates', 'Schokolade'],
  ['cocoa-and-hazelnuts-spreads|hazelnut-spreads|chocolate-spreads', 'Schokocreme', 'Nuss-Nougat-Creme'],
  ['!peanut-butters', 'Erdnussbutter', 'Erdnussmus'],
  ['rolled-oats|rolled-flakes', 'Haferflocken'],
  ['porridge', 'Porridge'],
  ['mueslis', 'Müsli'],
  ['corn-flakes', 'Cornflakes'],
  ['breakfast-cereals', 'Frühstücksflocken', 'Cerealien'],
  ['stuffed-wafers|wafers', 'Waffeln', 'Schnitten'],
  ['biscuits', 'Kekse'],
  ['puffed-rice-cakes', 'Reiswaffeln'],
  ['cakes|pastries|sweet-pastries-and-pies', 'Kuchen', 'Gebäck'],
  ['!corn-chips', 'Tortilla-Chips', 'Nachos'],
  ['crisps|potato-crisps', 'Chips'],
  ['popcorn', 'Popcorn'],
  ['crackers-appetizers|salty-snacks', 'Knabbergebäck'],
  ['gummi-candies', 'Fruchtgummi', 'Gummibärchen'],
  ['candies|confectioneries', 'Süßigkeiten'],
  ['toasts|sliced-breads', 'Toast'],
  ['crispbreads', 'Knäckebrot'],
  ['hamburger-buns', 'Burger Buns'],
  ['bread-rolls', 'Semmel', 'Brötchen'],
  ['wheat-flatbreads|flatbreads', 'Wraps'],
  ['breads', 'Brot'],
  ['potato-gnocchi|gnocchi', 'Gnocchi'],
  ['stuffed-pastas|tortellini', 'Tortellini'],
  ['instant-noodles|instant-noodle-soups', 'Asia-Nudeln'],
  ['pastas|dry-pastas|cereal-pastas|noodles', 'Nudeln'],
  ['pasta-dishes', 'Nudelgericht'],
  ['rices', 'Reis'],
  ['pizzas', 'Pizza'],
  ['meat-analogues|meat-alternatives', 'vegan', 'Fleischersatz'],
  ['xx:tofu|tofu|plain-tofu', 'Tofu'],
  ['salami', 'Salami', 'Wurst'],
  ['hams|white-hams|cured-hams|poultry-hams', 'Schinken'],
  ['sausages|prepared-meats|cured-sausages', 'Wurst', 'Aufschnitt'],
  ['tunas', 'Thunfisch', 'Fisch'],
  ['salmons', 'Lachs', 'Fisch'],
  ['herring', 'Hering', 'Fisch'],
  ['fishes|seafood', 'Fisch'],
  ['chickens|chicken-and-its-products', 'Huhn', 'Hähnchen'],
  ['!hummus', 'Hummus'],
  ['!pestos', 'Pesto'],
  ['!ketchup|tomato-ketchup', 'Ketchup'],
  ['!mayonnaises', 'Mayonnaise'],
  ['!mustards', 'Senf'],
  ['salad-dressings', 'Dressing'],
  ['tomato-sauces|pasta-sauces', 'Tomatensauce', 'Nudelsauce'],
  ['sauces', 'Sauce'],
  ['jams|marmalades|fruit-jams', 'Marmelade'],
  ['honeys', 'Honig'],
  ['syrups', 'Sirup'],
  ['olive-oils', 'Olivenöl'],
  ['vegetable-oils', 'Öl'],
  ['applesauces|apple-compotes', 'Apfelmus'],
  ['almonds', 'Mandeln', 'Nüsse'],
  ['cashew-nuts', 'Cashewkerne', 'Nüsse'],
  ['pistachios', 'Pistazien', 'Nüsse'],
  ['walnuts', 'Walnüsse', 'Nüsse'],
  ['peanuts', 'Erdnüsse', 'Nüsse'],
  ['nuts', 'Nüsse'],
  ['dates', 'Datteln'],
  ['dried-fruits', 'Trockenfrüchte'],
  ['olives', 'Oliven'],
  ['pickled-cucumbers', 'Essiggurken'],
  ['lentils', 'Linsen'],
  ['chickpeas', 'Kichererbsen'],
  ['common-beans', 'Bohnen'],
  ['canned-tomatoes|strained-tomatoes', 'Tomaten'],
  ['orange-juices', 'Orangensaft', 'Saft'],
  ['apple-juices', 'Apfelsaft', 'Saft'],
  ['smoothies', 'Smoothie'],
  ['juices-and-nectars|fruit-juices|fruit-nectars', 'Saft'],
  ['iced-teas', 'Eistee'],
  ['energy-drinks', 'Energydrink'],
  ['colas', 'Cola'],
  ['coffee-drinks|latte-macchiato', 'Kaffeegetränk', 'Eiskaffee'],
  ['non-alcoholic-beers', 'Alkoholfreies Bier'],
  ['beers', 'Bier'],
  ['waters', 'Mineralwasser'],
  ['sodas|fruit-sodas|lemonades|soft-drinks', 'Limonade'],
  ['sandwiches', 'Sandwich'],
  ['prepared-salads', 'Salat'],
  ['soups', 'Suppe'],
  ['fries|frozen-fried-potatoes', 'Pommes'],
  ['eggs', 'Eier'],
  ['flours', 'Mehl'],
].map(([tags, ...words]) => ({ only: tags[0] === '!', test: new RegExp(`(^|,)(en:|de:)?(${tags.replace('!', '')})(,|$)`, 'i'), words }))

/** The chain that sells a brand of its own. */
const CHAINS = {
  Lidl: 'Milbona,Vemondo,Alesto,Combino,Chef Select,Dulano,Snack Day,Fin Carré,J. D. Gross,Crownfield,Golden Sun,Freeway,Solevita,Kania,Freshona,Baresa,Italiamo,Deluxe,Grafschafter,Alpengut,Sondey,McEnnedy,Tastino,Maribel,Belbake,Gelatelli,Nixe,Vita d’Or,Primadonna,Metzgerfrisch,Ocean Sea,Saskia,Bellarom,Vitasia,Mister Choc,Eridanous,Favorina,Bio Organic,Sol & Mar,Trattoria Alfredo,El Tequito,Goldland,Envia,Schwarzwaldhof,Mcennedy,Culinea,Freihofer,Harvest Basket,Cien,Pilos,Next Level,Tower Gate,Dolciando,Confiserie Firenze,Choco Softies,Bon Gelati,Confifrutta',
  Hofer: 'Milfina,Milsani,My Vay,Zurück zum Ursprung,Goldähren,Happy Harvest,Snack Fun,Cucina,Cucina Nobile,Natur aktiv,Bio Natura,Bio+,Moser Roth,Choceur,Be Light,Lyttos,Nature’s Gold,Trader Joe’s,Rio d’Oro,Bon-Ri,Asia Green Garden,Almare,Almare Seafood,Farmer,Farmer Naturals,New Lifestyle,Wonnemeyer,Wonnemeyer Feinkost,Fair Hof,Gut Bio,Knusperone,Speisezeit,Quellbrunn,Hofburger,Sweet Valley,King’s Crown,Grandessa,Golden Bridge,Golden Seafood,Gourmet Finest Cuisine,Le Gusto,Mucci,Sun Snacks,Clarkys,Biscotto,Primana,All Seasons,Aldi Sports,Bellasan,American,Finest Bakery,Hofer Marktplatz,Back Family,Meine Käsetheke,Wiesentaler,The Snack & Nut Company,Güldenhof,Kornmühle,Landfreude,Delikato,Monarc,BBQ,Knusperli,Backbox,Die Grillerei,Wintertraum,Flying Power',
  Spar: 'S-Budget,Spar Natur*pur,Spar Premium,Spar Veggie,Spar Vital,Spar Free From,Despar,Spar Feine Küche,Tann,Spar Enjoy,Spar',
  Billa: 'Clever,Ja! Natürlich,Billa Bio,Billa,Billa immer gut,Hofstädter,Vegavita,Chef Menü,Da komm ich her!',
  Penny: 'Penny,Echt Bio,San Fabio,Ich bin Österreich,Food for Future,Wegenstein',
  dm: 'dmBio,Sportness,dm',
  Rewe: 'Rewe Bio,Rewe Beste Wahl,Rewe,Rewe Feine Welt,Ja!',
  Edeka: 'Edeka,Edeka Bio,Edeka Herzstücke,Gut & Günstig',
  Kaufland: 'K-Classic,K-Bio,K-Favourites,K-take it veggie,K-Free',
  Rossmann: 'enerBiO',
  Bipa: 'Bi Good',
  Müller: 'Bio Primo',
}
const COMPANY = /^(aldi( süd| nord| suisse| bio)?|hofer|lidl|lidl stiftung.*|penny|netto.*|kaufland|rewe group|migros|coop|unilever|nestl[eé]|mondel[eē]z.*|mars|ferrero.*|danone.*|pepsico|upfield|flora food group|savencia|coca-cola company|coca-cola services.*|storck|lidl.*|dm-drogerie markt|dm drogerie markt|spar österreich.*|de-vau-ge|molkerei gropper|tropextrakt|multinorm|ponnath|frieslandcampina|bio|budget|natur|bella|billa ag|weetabix|general mills|bolton.*|dr\. august oetker.*|arla|orkla|intersnack|lorenz snack.*|kraft.*|andros|eckes.*|hochland.*|gutes land|upfield.*)$/i
/** Spellings of one brand. */
const SAME_BRAND = {
  spar: 'Spar', 's budget': 'S-Budget', sbudget: 'S-Budget', 's-budget': 'S-Budget', 'spar s-budget': 'S-Budget', 'spar natur pur': 'Spar Natur*pur', 'natur pur': 'Spar Natur*pur', 'natur*pur': 'Spar Natur*pur', 'spar bio': 'Spar Natur*pur',
  'spar veggie': 'Spar Veggie', 'spar vital': 'Spar Vital', 'spar premium': 'Spar Premium', 'spar freefrom': 'Spar Free From', 'spar free from': 'Spar Free From', eurospar: 'Spar', interspar: 'Spar',
  dmbio: 'dmBio', 'dm bio': 'dmBio', 'dmbio (dm)': 'dmBio', dm: 'dm', 'ja natürlich': 'Ja! Natürlich', 'ja! natürlich': 'Ja! Natürlich', 'ja! natürlich.': 'Ja! Natürlich', 'ja natürlich!': 'Ja! Natürlich', 'ja!': 'Ja!', ja: 'Ja!',
  nöm: 'NÖM', 'nöm ag': 'NÖM', alpro: 'Alpro', 'red bull': 'Red Bull', redbull: 'Red Bull', 'coca cola': 'Coca-Cola', 'coca-cola': 'Coca-Cola', coke: 'Coca-Cola', clever: 'Clever', 'billa bio': 'Billa Bio', billa: 'Billa',
  iglo: 'Iglo', wasa: 'Wasa', frosta: 'Frosta', innocent: 'Innocent', 'zurück zum ursprung': 'Zurück zum Ursprung', 'gut&günstig': 'Gut & Günstig', 'gut & günstig': 'Gut & Günstig', 'gut und günstig': 'Gut & Günstig', 'edeka gut & günstig': 'Gut & Günstig',
  rewe: 'Rewe', 'rewe bio': 'Rewe Bio', 'rewe beste wahl': 'Rewe Beste Wahl', edeka: 'Edeka', 'edeka bio': 'Edeka Bio', 'k classic': 'K-Classic', 'k-classic': 'K-Classic', 'alnatura gmbh': 'Alnatura', milfina: 'Milfina', efko: 'Efko',
  'ölz der meisterbäcker': 'Ölz', 'ölz meisterbäcker': 'Ölz', olz: 'Ölz', 'oat-ly!': 'Oatly', 'oatly!': 'Oatly', 'hohes c': 'Hohes C', 'mein veggie tag': 'Mein Veggie Tag', 'm&m\'s': 'M&M’s', hipp: 'HiPP', 'k-bio organic': 'K-Bio', 'lindt & sprüngli': 'Lindt', 'monster energy company': 'Monster', 'monster energy': 'Monster', biobio: 'BioBio', 'ener bio': 'enerBiO', enerbio: 'enerBiO', 'vita d\'or': 'Vita d’Or', milsani: 'Milsani',
  'pom-bär': 'Pom-Bär', 'j.d. gross': 'J. D. Gross', 'j.d: gross': 'J. D. Gross', 'jd gross': 'J. D. Gross', 'j. d. gross': 'J. D. Gross', 'vemondo bio': 'Vemondo', 'bio natura (hofer)': 'Bio Natura', 'bio natura': 'Bio Natura', 'kellogg\'s': 'Kellogg’s', 'kelly\'s': 'Kelly’s', 'schärdinger': 'Schärdinger', 'tirol milch': 'Tirol Milch', 'gourmet': 'Gourmet', 'bio+': 'Bio+', raffaello: 'Ferrero', 'ferrero rocher': 'Ferrero', toffifee: 'Storck', merci: 'Merci', aldi: 'Hofer', 'aldi suisse': 'Hofer', 'aldi süd': 'Hofer', 'aldi nord': 'Hofer', 'aldi nord rama': 'Rama', 'aldi obst bio': 'Hofer', 'choceur hofer': 'Choceur', 'kellogg europe trading ltd': 'Pringles', 'coca cola services sa/nv': 'Coca-Cola', 'cola cola': 'Coca-Cola', 'coca cola company': 'Coca-Cola', 'mondelēz': 'Mondelez', tirolmilch: 'Tirol Milch', snackfun: 'Snack Fun', budget: 'S-Budget', 'spar sbudget': 'S-Budget', 'spar - sbudget': 'S-Budget', 'spar - s-budget': 'S-Budget', 'mein berger schinken': 'Berger', 'cola': 'Coca-Cola', 'gutes vom bäcker': 'Hofer', 'knabber nossi': 'Knabbernossi', 'suchard express': 'Suchard', veganz: 'Veganz', 'flying goose brand': 'Flying Goose', lüstenauer: 'Lustenauer', myvay: 'My Vay', 'my vay': 'My Vay', naturpur: 'Spar Natur*pur', 'spar naturpur': 'Spar Natur*pur', yfood: 'Yfood', 'flora plant': 'Flora', 'flora food group': 'Flora', gönergy: 'Gönrgy', gräfschafter: 'Grafschafter', gräfschaftter: 'Grafschafter', 'mars incorporated': 'Mars', 'lantmännen cerealia oy': 'Finn Crisp', 'spar österreich': 'Spar', 'danone belux nv': 'Alpro', 'king s crown': 'King’s Crown', 'kings crown': 'King’s Crown', 'nature s gold': 'Nature’s Gold', 'trader joes': 'Trader Joe’s',
}

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[’`´]/g, "'")
/** One spelling to look a brand up by: "SPAR Natur*pur" → spar natur pur. */
const brandKey = (b) => plain(b).replace(/\(.*?\)/g, '').replace(/[^a-z0-9&+]+/g, ' ').trim()
const BRAND = new Map(Object.entries(SAME_BRAND).map(([k, v]) => [brandKey(k), v]))
const chainOf = new Map(Object.entries(CHAINS).flatMap(([chain, list]) => list.split(',').map((b) => [brandKey(b), chain])))

function brandOf(field) {
  const all = field.split(',').map((b) => b.trim().replace(/\s+/g, ' ')).filter(Boolean)
  const named = all.map((b) => BRAND.get(brandKey(b)) ?? b.replace(/\s*\(.*?\)/g, '').replace(/,?\s+(gmbh|ag|kg|ltd|inc\.?|s\.?p\.?a\.?|nv|oy|co\.?|se|incorporated)(\s.*)?$/i, ''))
  // the brand on the pack, not the company behind it
  let brand = named.find((b) => !COMPANY.test(b)) ?? named[0] ?? ''
  // "Spar, Spar Natur*pur": the exact one
  if (chainOf.has(brandKey(brand))) brand = named.find((b) => b !== brand && b.startsWith(`${brand} `)) ?? brand
  if (brand.length > 3 && brand === brand.toUpperCase() && !/[\d.&]/.test(brand)) brand = brand.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m) => m.toUpperCase())
  if (brand === brand.toLowerCase() && !/^(dm|yfood|efko)/.test(brand)) brand = brand.replace(/(^|\s)(\p{L})/gu, (m) => m.toUpperCase())
  const chain = chainOf.get(brandKey(brand)) ?? all.map((b) => ({ lidl: 'Lidl', hofer: 'Hofer', aldi: 'Hofer', spar: 'Spar', billa: 'Billa', penny: 'Penny' })[b.toLowerCase()]).find(Boolean)
  return { brand: brand.replace(/'/g, '’'), chain: chain && !plain(brand).includes(plain(chain)) ? chain : '' }
}

// ---- names --------------------------------------------------------------------------------

/** Words of other languages; a name with one and without a German word is no name for here. */
const FOREIGN = new Set(
  `au aux avec sans et du des les le la un une pour lait chocolat noix huile pâte pates pâtes farine jambon fromage sucre eau pain poulet thon riz légumes citron fraise framboise amande amandes noisette noisettes blé miel oeufs œufs cacahuète cacahuètes biscuits tartiner lentilles pois haricots tomates pommes-de-terre saumon crevettes beurre crème sel moutarde confiture boisson nature entier entières complet complète raisins croustillant croustillants fondant noire gourmand saveur goût café thé jus lot bio-logique tranches fines moelleux céréales avoine cerneaux maïs vinaigre olives sauvage maison grillées grillés pur-jus sirop érable
  con sin leche queso aceite atún arroz galletas harina azúcar agua pan jamón pollo tomate-frito mantequilla zumo naranja chocolate-negro almendras avellanas cacahuete aceitunas garbanzos lentejas integral integrale naturale olio di acqua farina latte-intero uova tonno riso cioccolato biscotti fette biscottate ceci fagioli pomodori pelati pomodoro polpa funghi formaggio burro miele nocciole mandorle senza vergine della dei gli frollini crudo cotto
  mleko czekolada masło ser chleb woda sok mąka cukier jajka orzechy ryż miód mléko čokoláda sýr chléb máslo mouka cukr voda med rýže čokolada mlijeko sir kruh ulje brašno šećer keksi csokoládé tej sajt kenyér vaj liszt cukor víz melk kaas brood boter suiker bloem rijst pindakaas hagelslag volkoren volle halfvolle magere koekjes smaak met van het zonder mælk ost brød mjölk smör bröd naturel ciocolată lapte brânză pâine apă süt peynir çikolata ekmek ile`
    .split(/\s+/),
)
/** English that stands on hardly any pack here: such a name was translated by somebody. */
const ENGLISH = new Set(
  `with and for the of from wheat wholegrain wholemeal whole flour oats spread walnut walnuts almonds dried dates raisins chickpeas beans lentils peas water mineral juice sunflower seeds seed pumpkin cocoa slices sliced smoked ham sausage sausages tuna salmon eggs egg bread breads rolls soup vegetable vegetables mushrooms mushroom tomatoes tomato onions onion pickled gherkins cucumber cucumbers olives oil vinegar mustard honey sugar salt syrup yogurt yoghurt semi-skimmed skimmed low-fat unsalted peanuts cashews hazelnuts hazelnut pistachios pistachio organic plain red green black corn potato potatoes rice powder soy soya unsweetened flavor flavour flavored flavoured crispbread rye spelt jam strawberry strawberries raspberry blueberry cherry apple pear peach apricot lemon chicken beef pork turkey fish milk butter-cookies dark roasted salted natural fruit fruits grain oat oatmeal biscuits biscuit grated cooked fresh virgin sparkling still puffed crushed pasta-sauce noodles filled coconut almond lentil sea carrot carrots spinach pepper peppers garlic basil sesame white`
    .split(/\s+/),
)
/** Brands seen often, to find "Barilla" in "EDEKA Barilla". Filled by a first look at the data. */
const known = new Map()
function mainBrand(brand) {
  const own = brandKey(brand).split(' ')
  if (own.length < 2 || chainOf.has(brandKey(brand))) return brand
  const n = known.get(brandKey(brand))?.count ?? 0
  // the maker before the shop: "EDEKA Barilla" is Barilla
  const shop = (k) => Object.hasOwn(CHAINS, k.name) || chainOf.has(brandKey(k.name))
  let best = null
  for (let i = 0; i < own.length; i++)
    for (let j = i + 1; j <= own.length; j++) {
      const k = known.get(own.slice(i, j).join(' '))
      if (!k || j - i === own.length || COMPANY.test(k.name) || NO_BRAND.test(k.name) || /^b[uü]rger$/i.test(k.name) || k.count < 12 || k.count < n * 4) continue
      if (!best || (shop(best) && !shop(k)) || (shop(best) === shop(k) && k.count > best.count)) best = k
    }
  return best?.name ?? brand
}

/** Hand-written names for well-known products whose entry has a foreign or empty one. */
const NAMES = JSON.parse(readFileSync(join(HERE, 'product-names-de.json'), 'utf8'))

const words = (s) => s.toLowerCase().split(/[^\p{L}\p{N}'-]+/u).filter(Boolean)
// German words: from the built-in foods, plus the ones packs use
const GERMAN = new Set(
  words(readFileSync(join(HERE, '../src/data/baseFoods.ts'), 'utf8').split('BASE_FOODS_TEXT')[1].replace(/[\d|=;.]+/g, ' ')).concat(
    `mit ohne und aus vom zum zur der die das im in für auf nach natur classic mild fein feine feiner feines zart zarte knusprig knusprige bio vegan vegane veganer veganes frisch frische frischer frisches milch käse nuss nüsse schoko erdbeer himbeer heidelbeer kirsch vanille zitrone apfel birne pfirsich marille banane kakao hafer dinkel weizen roggen mais reis soja kokos mandel haselnuss erdnuss cashew walnuss kürbis linsen bohnen erbsen kichererbsen tomate tomaten paprika zwiebel gemüse kräuter schinken wurst speck huhn hühner hähnchen puten rind schwein lachs thunfisch hering forelle garnelen scheiben scheibe streifen würfel stücke filet filets brot brötchen semmel toast weckerl knäcke zwieback mehl grieß flocken müsli riegel kekse schnitten waffeln kuchen torte pudding joghurt jogurt topfen quark rahm obers sahne butter sauerrahm eis eier nudeln suppe sauce soße salat aufstrich creme mus saft schorle limo tee kaffee wasser bier wein honig sirup zucker salz senf essig öl gewürzt geräuchert geröstet gesalzen ungesalzen getrocknet gehackt passiert gekocht gebraten leicht fettarm fettarme mager haltbare haltbar laktosefrei glutenfrei zuckerfrei zartbitter vollmilch edelbitter alpenmilch weiße dunkle rote grüne schwarze gelbe kleine große original geschmack`.split(' '),
  ),
)
for (const w of [...GERMAN]) if (ENGLISH.has(w) || w.length < 3) GERMAN.delete(w)
for (const w of ['in', 'im']) GERMAN.add(w)
/** Single words that are a built-in food by themselves. */
const BASE = new Set(readFileSync(join(HERE, '../src/data/baseFoods.ts'), 'utf8').split('\n').filter((l) => l.split('|').length > 5).flatMap((l) => [l.split('|')[0], ...(l.split('|')[9] ?? '').split(',')]).map((n) => n.trim().toLowerCase()).filter((n) => n && !n.includes(' ')))
const NO_BRAND = /^(süßes|wurst|apfel|banane|skyr|bio|vegan|veggie|no name|käse|milch|extra wurst|eier|brot|free|unbekannt|ohne|keine|kuchen|salat|obst|gemüse|fleisch|tofu|honig)$/i
const isGerman = (w) => GERMAN.has(w) || /[äöüß]/.test(w) || /(milch|käse|kase|brot|schokolade|riegel|saft|nudeln|wurst|schinken|flocken|kerne|creme|aufstrich|suppe|salat|sauce|joghurt|jogurt|butter|mus|mehl|gebäck|keks|kekse|tomaten|bohnen|linsen|drink|chips|stangen|scheiben|filet|filets|würstchen|geschmack|getränk|limonade|schnitte|schnitten|waffeln|semmel|laibchen|knödel|strudel|marmelade|konfitüre|pudding|topfen|quark|rahm|obers|müsli|kuchen|bier|wasser)$/.test(w)

const SIZE = /\b(ca\.?\s*)?\d+\s*[x×*]\s*\d+([.,]\d+)?\s*(g|gr|gramm|kg|ml|cl|l|liter)?\b\.?|\b\d+([.,]\d+)?\s*(g|gr|gramm|gram|kg|ml|cl|l|liter|er pack|er|stk|stück|pack)\b\.?/giu
const JUNK = /€|\bEUR\b|\d{7}|pfand|\p{Extended_Pictographic}|barcode|not readable|sold in|test|aktion|gratis|english|speaking|\?\?|http|unknown|unbekannt|produkt|quot|\( ?\p{Ll}\)|[ãõőűčšžřěůąęłńśźżćđğışțăâîíóúñå]/iu

function cleanName(raw, brands) {
  let n = raw.replace(/&quot;|"+/g, '').replace(/&amp;/g, '&').replace(/&#39;|[`´‘]/g, '’').replace(/'/g, '’').replace(/\s+/g, ' ').replace(SIZE, ' ')
  // the brand has its own place
  for (const b of [...brands].sort((a, c) => c.length - a.length)) {
    if (b.length < 3) continue
    const esc = b.replace(/'/g, '’').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const cut = n.replace(new RegExp(`(^|[\\s,(-])${esc}(?=$|[\\s,.:)®™-])`, 'giu'), '$1').trim()
    if (/\p{L}{3}/u.test(cut)) n = cut
  }
  n = n.replace(/\s-(packung|pack|flasche|dose|becher|glas)\b|\s(packung|pack|flasche)$/gi, ' ').replace(/[®™©]|\(\s*\)/g, '').replace(/\s+([,.:;)])/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,.:;|/&*+–-]+|[\s,.:;|/&*+–-]+$/g, '')
  const letters = n.replace(/[^\p{L}]/gu, '')
  // SHOUTING, also word by word: "SKYR Natur"
  if (letters.length > 3 && letters === letters.toUpperCase()) n = n.toLowerCase().replace(/(^|[\s\-/("])(\p{L})/gu, (m) => m.toUpperCase())
  else n = n.replace(/\b\p{Lu}{5,}\b/gu, (w) => w[0] + w.slice(1).toLowerCase())
  n = n.replace(/(^|\s)(\p{Lu})- (?=\p{L})/gu, '$1$2-')
  n = n.replace(/\b(Mit|Und|In|Im|Aus|Ohne|Vom|Zum|Der|Die|Das|Auf|Nach|Für|À|La|Al|Di|Alla)\b/gu, (w, _x, at) => (at ? w.toLowerCase() : w))
  return n ? n[0].toUpperCase() + n.slice(1) : ''
}

const MAKER = /^(ferrero|storck|mondelez|coca-cola|flora|pepsico|nestlé|unilever|mars|lorenz|dr\. oetker|kellogg’s|müller|nöm|danone)$/i
/** Words that tell one product of a brand from another no better than its brand does. */
const SAYS_NOTHING = /^(original|classic|klassik|klassisch|natur|bio|mit|in|und|der|die|das|aus|fein|qualitat|premium|neu|taste|geschmack|dose|flasche|packung|liter|coke|sugar|100|österreich|österreichisch|typ|the|echt|extra)/

/** A name such as "Original" or "Marzipan" needs the brand to say what it is. */
function withBrand(name, brand, saysKind) {
  const ws = words(name)
  // "Nutella" needs no Ferrero, and nobody says Coca-Cola Fanta
  if (MAKER.test(brand) && ws.some((w) => w.length > 3 && !SAYS_NOTHING.test(w))) return name
  if (!brand || saysKind || ws.length > 4 || plain(name).includes(plain(brand).split(' ')[0])) return name
  return `${brand} ${name}`
}

/** What some foods can have at all, in kcal: data typed in wrongly falls out. */
const RANGE = [
  [/^(?!.*(chips|snack|auflauf|sauce|salat|soße)).*(lasagneblätter|lasagne blätter|nudeln|spaghetti|penne|fusilli|spirelli|farfalle)/i, 60, 400],
  [/^(bio[- ]?)?(h-? ?|heu|berg)?(voll|leicht)?milch\b/i, 30, 75],
  [/^(bio[- ]?)?(zitronen?|äpfel|apfel|bananen?|karotten?|tomaten?|gurken?|paprika|orangen?)$/i, 8, 110],
  [/reis\b(?!.*(waffel|drink|milch))/i, 60, 420],
  [/mineralwasser/i, 0, 5],
  [/(raps|oliven|sonnenblumen|kürbiskern|lein|kokos)öl\b(?!.*(in|mit|thunfisch))/i, 780, 905],
  [/honig$/i, 280, 345],
  [/^(bio[- ]?)?(tee)?butter$/i, 700, 770],
]
const plausible = (name, kcal) => RANGE.every(([re, min, max]) => !re.test(name) || (kcal >= min && kcal <= max))

// ---- values -------------------------------------------------------------------------------

const num = (s) => {
  const n = Number(s)
  return s !== '' && Number.isFinite(n) ? n : undefined
}

function values(r, cats) {
  const v = { kcal: num(r['energy-kcal_100g']), p: num(r.proteins_100g), c: num(r.carbohydrates_100g), f: num(r.fat_100g), fi: num(r.fiber_100g), su: num(r.sugars_100g), sa: num(r['saturated-fat_100g']), salt: num(r.salt_100g) }
  if (v.kcal == null || v.p == null || v.c == null || v.f == null) return null
  if (v.kcal > 905 || v.p + v.c + v.f > 103 || [v.p, v.c, v.f].some((x) => x < 0 || x > 100)) return null
  if (v.su > v.c + 0.6) v.su = undefined
  if (v.sa > v.f + 0.6) v.sa = undefined
  if (v.fi > 60) v.fi = undefined
  const sum = 4 * v.p + 4 * v.c + 9 * v.f + 2 * (v.fi ?? 0)
  const diff = v.kcal - sum
  const tolerance = Math.max(12, sum * 0.12)
  // sugar alcohols have less than 4 kcal/g, alcohol has energy of its own
  const lighter = /protein|sugar-free|bars|candies|sweet|ice-cream|chocolate|syrups/.test(cats) ? Math.max(tolerance, v.c * 2.6) : tolerance
  if (diff < -lighter || (diff > tolerance && !/beer|wine|alcohol|liqueur|spirits/.test(cats))) return null
  return v
}

/** "1 Riegel (45 g)", "30 g", "1 slice (25 g)" → a portion with its name; else what one takes at once. */
function portion(text, name, cats, package_) {
  const bar = /bars(,|$)/.test(cats)
  const drink = !bar && /en:(beverages|milks|plant-based-beverages)(,|$)/.test(cats)
  const m = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(g|gr|gram|gramm|ml|cl)\b/gi)].at(-1)
  let g = m ? Number(m[1].replace(',', '.')) * (/^cl$/i.test(m[2]) ? 10 : 1) : 0
  if (!(g >= 3 && g <= 600) || g === 100) g = 0
  const whole = package_ ? parseInt(package_, 10) : 0
  const single = bar ? whole <= 100 : /yogurts|puddings|desserts|sandwiches|shakes/.test(cats) ? whole <= 250 : drink && whole <= 500
  if ((!g && whole && single) || (g && g === whole)) {
    if (!single && whole > 250) return ''
    return `1 ${bar ? 'Riegel' : /yogurts|puddings|desserts|skyrs|quarks/.test(cats) ? 'Becher' : 'Packung'}=${whole}`
  }
  if (!g) return ''
  const slices = /toast|brot(?!aufstrich)|knäcke|sandwich|scheiben/i.test(name) && !/scheibletten/i.test(name) && g >= 5 && g <= 90
  const what = slices || /slice|scheibe|tranche/i.test(text) ? 'Scheibe' : bar || /\bbar\b|riegel|barre/i.test(text) ? 'Riegel' : /waffeln|wraps?\b|tortillas?\b|semmel|brötchen|buns/i.test(name) && g < 100 ? 'Stück' : /piece|st[üu]ck|stk|cookie|keks|unit/i.test(text) ? 'Stück' : /becher|\bpot\b/i.test(text) ? 'Becher' : drink ? (g > 300 ? 'Flasche' : 'Glas') : 'Portion'
  return `1 ${what}=${Math.round(g * 10) / 10}`
}

function pack(text) {
  const multi = /(\d+)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramm|ml|cl|l|liter)\b/i.exec(text)
  const one = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gram|gramm|ml|cl|l|liter|litre)\b/i.exec(text)
  const m = multi ? [null, multi[2], multi[3]] : one
  if (!m) return null
  const unit = m[2].toLowerCase()
  const n = Number(m[1].replace(',', '.')) * (unit === 'kg' || /^l/.test(unit) ? 1000 : unit === 'cl' ? 10 : 1)
  if (!(n >= 5 && n <= 5000)) return null
  return `${Math.round(n)}${/l/.test(unit) ? 'ml' : 'g'}`
}

// ---- put together -------------------------------------------------------------------------

// a first look: which brands there are
{
  let head = null
  for await (const line of lines(createReadStream(process.argv[2]))) {
    const cells = line.split('\t')
    if (!head) {
      head = { brands: cells.indexOf('brands'), tags: cells.indexOf('popularity_tags') }
      continue
    }
    if (popularity(cells[head.tags] ?? '') < 0.25) continue
    const { brand } = brandOf(cells[head.brands] ?? '')
    if (!brand) continue
    const k = known.get(brandKey(brand))
    if (k) k.count++
    else known.set(brandKey(brand), { name: brand, count: 1 })
  }
}

/** The last digit checks the others; a code typed in wrongly is found by no scanner. */
function validCode(code) {
  let sum = 0
  for (let i = code.length - 2, w = 3; i >= 0; i--, w = 4 - w) sum += Number(code[i]) * w
  return (10 - (sum % 10)) % 10 === Number(code.at(-1))
}

const rows = []
const dropped = []
let header = null
for await (const line of lines(createReadStream(process.argv[2]))) {
  const cells = line.split('\t')
  if (!header) {
    header = cells
    continue
  }
  const r = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']))
  if (!/^\d{8}$|^\d{12,13}$/.test(r.code) || !validCode(r.code)) continue
  const rank = popularity(r.popularity_tags)
  if (rank < 0.25 && !NAMES[r.code]) continue
  const cats = r.categories_tags
  if (NAMES[r.code] === '') continue
  if (DROP.test(cats) || (SUPPLEMENT.test(cats) && !PROTEIN.test(cats + r.product_name))) continue
  const v = values(r, cats)
  if (!v) continue
  const { brand: written, chain } = brandOf(r.brands)
  let brand = mainBrand(written)
  if (/nutella/i.test(r.brands + r.product_name) && /ferrero|nutella/i.test(brand)) brand = 'Nutella'
  // "Wurst" and "Apfel" are no brands, and a sentence is none
  if (!brand || NO_BRAND.test(brand) || /\d{3}/.test(brand) || brand.length > 30 || brand.split(' ').length > 4) continue
  const brands = r.brands.split(',').map((b) => b.trim()).concat(brand.replace(/’/g, "'"), written.replace(/’/g, "'"))
  let name = NAMES[r.code] ?? cleanName(r.product_name, brands)
  if (JUNK.test(name) || !/\p{L}{2}/u.test(name) || name.length > 70 || /[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(name)) continue
  const ws = words(name)
  if (!NAMES[r.code] && !ws.some(isGerman)) {
    const flavours = /bars|protein|energy-drinks|ice-cream|chewing/.test(cats)
    const foreign = ws.some((w) => FOREIGN.has(w))
    if (foreign || (!flavours && ws.some((w) => ENGLISH.has(w)))) {
      dropped.push([rank, r.code, name, brand, r.quantity, cats.split(',').at(-1), Math.round(v.kcal)])
      continue
    }
  }
  if (!plausible(name, v.kcal)) continue
  // on the pack it says "100% Apfel" under a picture of juice
  const juice = /en:(juices-and-nectars|fruit-juices|fruit-nectars)(,|$)/.test(cats) && !/saft|nektar|juice|smoothie|drink|schorle|direkt/i.test(name)
  if (juice) name += ' (Saft)'
  const have = plain(name)
  const kinds = []
  let saysKind = false
  let groups = 0
  for (const k of KINDS) {
    if (!k.test.test(cats)) continue
    for (const w of k.words) {
      if (have.includes(plain(w).replace(/(en|e|n)$/, ''))) saysKind = true
      else if (!kinds.includes(w)) kinds.push(w)
    }
    if (k.only || ++groups === 2) break
  }
  // "Leinöl" and "Staubzucker" speak for themselves
  if (!kinds.length && ws.some((w) => BASE.has(w))) saysKind = true
  const package_ = pack(r.quantity)
  rows.push({ code: r.code, name: withBrand(name, brand, saysKind), brand, chain, kinds, rank, v, portion: portion(r.serving_size, name, cats, package_), pack: package_, cats })
}

// one entry per product: the same name of the same brand, whatever the size
const stem = (w) => plain(w).replace(/(en|e|n|s|er|es)$/, '')
const signature = (r) => {
  const brand = new Set(words(r.brand).map(stem))
  return [...new Set(words(r.name).flatMap((w) => w.split('-')).map(stem).filter((w) => w.length > 1 && !SAYS_NOTHING.test(w) && !brand.has(w)))].sort()
}
const alike = (a, b, by) => Math.abs(a.v.kcal - b.v.kcal) <= by && ['p', 'c', 'f'].every((k) => Math.abs(a.v[k] - b.v[k]) <= 0.4 + by / 20)
rows.sort((a, b) => b.rank - a.rank || a.name.length - b.name.length)
const seen = new Map()
const perKind = new Map()
const out = []
for (const r of rows) {
  const sig = signature(r)
  const s = sig.join(' ')
  const own = seen.get(brandKey(r.brand)) ?? []
  // the same words, or fewer words and the same values: "Coca-Cola", "Coca-Cola Original Taste"
  const twin = own.some((t) => {
    const same = t.sig.length === sig.length && sig.every((w) => t.sig.includes(w))
    const within = sig.every((w) => t.sig.includes(w)) || t.sig.every((w) => sig.includes(w))
    return t.name.toLowerCase() === r.name.toLowerCase() || (same && alike(t, r, Math.max(15, t.v.kcal * 0.12))) || (within && alike(t, r, Math.max(3, t.v.kcal * 0.012)))
  })
  if (twin) continue
  // butter is butter: of plain foods the few best-known brands are enough
  const n = s ? (perKind.get(s) ?? 0) : 0
  if (n >= 5) continue
  // a brand's own flood of variants
  const line = `${plain(r.brand)}|${r.cats.split(',').at(-1)}`
  const m = perKind.get(line) ?? 0
  if (m >= 14) continue
  if (/en:waters/.test(r.cats) && r.v.kcal < 2 && (perKind.get('water') ?? 0) >= 25) continue
  if (/en:waters/.test(r.cats) && r.v.kcal < 2) perKind.set('water', (perKind.get('water') ?? 0) + 1)
  perKind.set(s, n + 1)
  perKind.set(line, m + 1)
  seen.set(brandKey(r.brand), [...own, { ...r, sig }])
  out.push(r)
}

const one = (n) => (n == null ? '' : String(Math.round(n * 10) / 10))
const clean = (s) => s.replace(/[|\n]/g, ' ').trim()
const text = out
  .slice(0, MAX)
  .map((r) => [r.code, clean(r.name), clean(r.brand), Math.round(r.v.kcal), one(r.v.p), one(r.v.c), one(r.v.f), one(r.v.fi), one(r.v.su), one(r.v.sa), one(r.v.salt), r.portion ?? '', r.pack ?? '', [r.chain, ...r.kinds].filter(Boolean).join(','), Math.round(r.rank * 100)].join('|').replace(/\|+$/, ''))
writeFileSync(join(HERE, '../src/data/products.txt'), `${text.join('\n')}\n`)
console.log(`${rows.length} suitable, ${out.length} different, ${text.length} written`)
if (process.argv.includes('--report')) {
  dropped.sort((a, b) => b[0] - a[0])
  writeFileSync('dropped.txt', dropped.map((d) => [d[0].toFixed(2), ...d.slice(1)].join(' | ')).join('\n'))
}
