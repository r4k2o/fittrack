// What the words in a food name mean, so that "Penne gekocht" finds "Teigwaren eifrei,
// gekocht" and never "Gekochte Zwiebelwurst": everyday, Austrian and table words for the
// same food are brought to one form, and words for how something is prepared are kept
// apart from the words for what it is. Used by the search and by the photo matching.

/** Lowercase, no accents, ß → ss: "Käse" matches "kase" and "kaese" matches loosely. */
export function normalizeTerm(term: string): string {
  return term
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
}

/** Kinds of pasta: a food table lists none of them, only "Teigwaren" (or "Nudeln"). */
const PASTA =
  'penne|spaghetti|spagetti|spaghettini|fusilli|farfalle|rigatoni|tagliatelle|linguine|linguini|makkaroni|maccheroni|macaroni|pappardelle|fettuccine|orecchiette|conchiglie|conchiglioni|spirelli|tortiglioni|cavatappi|bucatini|capellini|girandole|mafaldine|casarecce|fleckerl|bandnudeln?|spiralnudeln?|hornchennudeln?|hartweizennudeln?|pasta|teigwaren'

/**
 * Words for the same food, in normalised spelling. They are replaced in what is searched
 * and in the food names alike, so the right side only has to be the same for both.
 */
const SAME: readonly (readonly [RegExp, string])[] = [
  // "Karotten-/Möhrenpüree" is a purée, "Frucht-Joghurt" a yoghurt: one word each
  [/[a-z]+-(?=[^a-z0-9]|$)/g, ''],
  [/\bnuss[- ]nou?gat[- ]creme\b/g, 'nutella'],
  [/([a-z])-(?=[a-z])/g, '$1'],
  [/\bcocacola\b/g, 'cola'],
  // two words for one, before the single words
  [/\bsaure sahne\b/g, 'sauerrahm'],
  [/\bgriechische[rn]? joghurt\b/g, 'sahnejoghurt'],
  [/\b(gruner? salat|blattsalat|hauptelsalat)\b/g, 'kopfsalat'],
  [/\bnudelsalat\b/g, 'salat aus nudeln'],
  [/\btortilla ?wraps?\b|\bwrapfladen\b/g, 'tortilla'],
  [/\b(vollkornreis|naturreis|brauner reis)\b/g, 'reis unpoliert'],
  [/\b(gruner|weisser) (tee|wein)\b/g, '$1$2'],
  [/\braucher(lachs|forelle|makrele|aal|tofu)/g, '$1 gerauchert'],
  [/\bberliner\/pfannkuchen\/krapfen\b|\bfaschingskrapfen\b/g, 'krapfen'],
  [/\b(porridge|haferbrei|oatmeal)\b/g, 'haferflocken porridge'],
  [/\bfisolen?\b/g, 'grune bohnen'],
  [/\bbohnen? grun\b/g, 'grune bohnen'],
  [/\bhuhnerei(er)?\b/g, 'ei'],
  [/\beier\b/g, 'ei'],
  // spelling
  [/soss?e(n?)\b/g, 'sauce$1'],
  [/brokkoli/g, 'broccoli'],
  [/\b(natur)?(jogurt|yoghurt|yogurt)/g, '$1joghurt'],
  [/schmarren/g, 'schmarrn'],
  [/bologneser?( ?sauce)?\b/g, 'bolognese$1'],
  [/bolognesesauce/g, 'bolognese sauce'],
  // pasta, also inside words: Vollkornteigwaren, Eierteigwaren
  [new RegExp(`\\b(?:${PASTA})\\b`, 'g'), 'nudeln'],
  [/(teigwaren|pasta)\b/g, 'nudeln'],
  // meat and fish
  [/\b(hahnchen|huhnchen|huhner|huhn|hendl|poulet|chicken)/g, 'huhn'],
  [/\b(truthahn|puten?)/g, 'pute'],
  [/\brind(er|s)/g, 'rind'],
  [/\bschwein[es]/g, 'schwein'],
  [/\bkalbs/g, 'kalb'],
  // "Hähnchen Brustfilet" and "Hähnchenbrustfilet"
  [/\b(huhn|pute|rind|schwein|kalb|lamm)(?!kase)(?=[a-z]{4})/g, '$1 '],
  [/\b(huhn|rind|schwein) fett\b/g, '$1 schmalz'],
  // a cut of meat, not nuts
  [/\b(rind|schwein|kalb|lamm|schaf|hirsch|reh) (kugel\/)?nuss\b/g, '$1 keulenteil'],
  [/faschierte[nsr]?/g, 'hackfleisch'],
  [/\b(shrimps?|prawns?|gambas?|scampi|krabben?|granat)\b/g, 'garnele'],
  [/\b(schinkenwurstchen|frankfurter wurst(chen|el)?|wiener wurst(chen|el)?|frankfurter)\b/g, 'wiener wurstchen'],
  // vegetables and potatoes
  [/paradeiser/g, 'tomaten'],
  [/erdapfel/g, 'kartoffel'],
  [/karfiol/g, 'blumenkohl'],
  [/melanzani/g, 'aubergine'],
  [/kukuruz|zuckermais/g, 'mais'],
  [/\b(mohren?|mohrruben?|gelbe ruben?)/g, 'karotten'],
  [/\b(vogerlsalat|nusslisalat)/g, 'feldsalat'],
  [/\b(blaukraut|rotkraut)/g, 'rotkohl'],
  [/\bweisskraut/g, 'weisskohl'],
  [/\bkrautsalat/g, 'weisskohlsalat'],
  [/\beierschwammerln?/g, 'pfifferlinge'],
  [/\bkren\b/g, 'meerrettich'],
  [/\bbataten?\b/g, 'susskartoffel'],
  [/\b(gemusepaprika|paprikaschoten?)\b/g, 'paprika'],
  [/(kartoffel)(puree|brei|stampf)/g, '$1puree'],
  [/\bpommes( frites)?\b/g, 'pommes'],
  // dairy
  [/\b(topfen|speisequark)/g, 'quark'],
  [/\bmager(topfen|quark)\b/g, 'quark magerstufe'],
  [/\b(schlagobers|schlagrahm|obers)\b/g, 'schlagsahne'],
  [/\b(huttenkase|cottage cheese)\b/g, 'kornigerfrischkase'],
  [/\bkorniger frischkase\b/g, 'kornigerfrischkase'],
  [/\b(feta|gouda|mozzarella|parmesan|cheddar|emmentaler|camembert)kase\b/g, '$1'],
  // fruit
  [/marillen?/g, 'aprikosen'],
  [/\b(zwetschgen?|zwetschken?)/g, 'pflaumen'],
  [/\bribiseln?/g, 'johannisbeeren'],
  [/\bblaubeeren?/g, 'heidelbeeren'],
  [/\b(weintrauben?|trauben?)\b/g, 'weintrauben'],
  // bread and sweets
  // an ordinary roll is a wheat roll
  [/\b(weizenbrotchen|(weizen)?semmeln?|weckerl|schrippen?|wecken)\b/g, 'brotchen'],
  [/\b(laugenbrezeln?|brezeln?|brezen?|brezn)\b/g, 'laugenbrezel'],
  [/\b(palatschinken?|pfannkuchen|pancakes?|crepes?)\b/g, 'eierkuchen'],
  [/\btoast(brote?|scheiben?|s)?\b/g, 'toastbrot'],
  [/\b(platzchen|cookies?)\b/g, 'kekse'],
  [/\bspeiseeis\b/g, 'eis'],
  [/klosse?\b/g, 'knodel'],
  [/\b(konfiture|fruchtaufstrich)\b/g, 'marmelade'],
  // drinks
  [/\bcolagetrank\b/g, 'cola'],
]

const canonical = (normalized: string): string => SAME.reduce((s, [re, to]) => s.replace(re, to), normalized)

/** How something was prepared, without its ending: "gekochte", "gekochtes" → gekocht. */
const COOKED = /^(gekocht|gebraten|gegrillt|gebacken|gedunstet|gedampft|gegart|geschmort|frittiert|pochiert|gerostet|getoastet|blanchiert|angebraten)(e[nrsm]?)?$/
const UNCOOKED = /^(roh|trocken|getrocknet|trockenprodukt|instantpulver|pulver|reif|ungekocht)(e[nrsm]?)?$/
/** Says nothing about which food it is; "eifrei" is what a food table calls ordinary pasta. */
const ASIDE = /^(eifrei|frisch|natur|gemischt|warm|kalt|klein|gross|geschnitten|gewurfelt|gehackt|gerieben|zubereitet|selbstgemacht|hausgemacht|gewurzt|mild|einfach)(e[nrsm]?)?$/
const COLOUR = /^(weiss|rot|grun|gelb|schwarz|braun|hell|dunk(?:e?l)|griechisch)(e[nrsm]?)?$/
const FILLER = new Set('und oder an am als vom zum zur der die das den dem ein eine einer einem einen nach art ca etwa mind fett tr salz pfanne ofen'.split(' '))
/** From here on a name tells what comes with it ("Reis mit Pilzsauce") or what it is made from. */
const WITH = /^(mit|in|im|auf|fur)$/
const FROM = /^(aus|von)$/
/** What comes with it, and a change to the food by itself. */
const FILLED = /^(gefullt|gebunden|uberzogen|gestreckt|uberbacken)$/

/** Endings that make the same food plural: Tomate, Tomaten → tomat. */
export function stem(word: string): string {
  if (word.length <= 4) return word
  if (/[^ihsu]s$/.test(word)) return word.slice(0, -1)
  return word.replace(/(en|n|e)$/, '')
}

/**
 * Where a word stands: the food itself, a remark after a comma, in brackets, what it is made
 * from, what comes with it, or either of the last two within brackets.
 */
export type Zone = 'head' | 'remark' | 'brackets' | 'from' | 'with' | 'inner'

export interface FoodWord {
  /** Stem of the shared form: "Penne" → nudel. */
  word: string
  zone: Zone
  /** Words joined by a slash are names of the same thing and share a number. */
  group: number
  /** A colour: good to have, but it does not decide what the food is. */
  soft?: boolean
}

export interface FoodName {
  /** What it is, in order. */
  food: FoodWord[]
  cooked: string[]
  uncooked: string[]
  /** Stems as written, to prefer "Spaghetti" for "Spaghetti" over other pasta. */
  written: Set<string>
}

/** Splits a name or a query into what the food is and how it is prepared. */
export function readName(text: string): FoodName {
  const plain = normalizeTerm(text)
  const out: FoodName = { food: [], cooked: [], uncooked: [], written: new Set(plain.replace(/([a-z])-(?=[a-z])/g, '$1').split(/[^a-z0-9]+/).filter((w) => w.length > 1).map(stem)) }
  let zone = 'head' as Zone
  let outside = 'head' as Zone
  let group = 0
  let without = false
  for (const token of canonical(plain).match(/[a-z0-9]+|[(),/]/g) ?? []) {
    // "ohne Fett", "ohne Haut": what is not in it
    if (/[(),]/.test(token)) without = false
    if (token === 'ohne') without = true
    if (without && !WITH.test(token)) continue
    without = false
    const joins = WITH.test(token) || FROM.test(token)
    if (token === '(') {
      outside = zone
      zone = 'brackets'
    } else if (token === ')') zone = outside
    else if (token === ',') {
      if (zone === 'head') zone = 'remark'
    } else if (token === '/') group -= 1
    else if (joins) zone = zone === 'brackets' || zone === 'inner' ? 'inner' : WITH.test(token) ? 'with' : 'from'
    else {
      group += 1
      if (FILLED.test(token) && zone !== 'brackets' && zone !== 'inner') zone = 'with'
      const cooked = COOKED.exec(token)
      const uncooked = UNCOOKED.exec(token)
      const own = zone === 'head' || zone === 'remark' || zone === 'brackets'
      // "von gekochten Kartoffeln" is about the potatoes; "mit Schale gekocht" about the food
      if (cooked) {
        if (own || !cooked[2]) out.cooked.push(cooked[1])
      } else if (uncooked) {
        if (own || !uncooked[2]) out.uncooked.push(uncooked[1])
      } else if (!FILLER.has(token) && !ASIDE.test(token) && !/^\d+$/.test(token) && token.length > 1) {
        const colour = COLOUR.exec(token)?.[1]
        out.food.push({ word: colour ?? stem(token), zone, group, ...(colour ? { soft: true } : {}) })
      }
    }
  }
  return out
}

/** A search text in the shared form, one entry per typed word; a word can become two. */
export const sharedForm = (text: string): string => canonical(normalizeTerm(text))

/** Whether a typed word only says how something is prepared. */
export const isPreparation = (word: string): boolean => {
  const w = normalizeTerm(word)
  return COOKED.test(w) || UNCOOKED.test(w) || ASIDE.test(w) || FILLER.has(w) || WITH.test(w) || FROM.test(w) || w === 'ohne'
}
