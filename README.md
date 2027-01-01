# Balance

A private, local-first fitness app for the iPhone: food, training, body weight and progress photos. The interface is in German. It is a web app (PWA) installed from Safari with **Add to Home Screen** (Teilen → Zum Home-Bildschirm). Every record stays in IndexedDB on the phone; the only copy elsewhere is a backup file you export. It costs €0 to build and run, needs no Mac and no Apple developer account, and works offline after the first load.

**Live at <https://r4k2o.github.io/fittrack/>.** New visitors see the [website](#website) with the steps for their device; on the iPhone that is Safari, **Share → Add to Home Screen**, and starting the app from its icon.

**Status: version 2.8.** The app is called Balance; the repository and its address keep the name `fittrack`, because the data on the phone belongs to the address. Version 2.0 cut the app down to its essentials: each tab does one job with as few taps as possible, and the app decides weight and reps for the next workout by itself. Version 2.1 builds plans around two hard sets per exercise with long rests (see [Training model](#training-model)), lets you put a plan together yourself, gives every exercise a 3D picture, and adds dark mode, an icon-only tab bar and macros you can set one by one. Version 2.3 shows every exercise in motion, puts the assistant one tap away on top of any page, starts with a new onboarding, and turns the Weekly Summary into a look back that simply carries the plan on. Version 2.4 comes with a website that presents the app and helps to install it, and sets page titles in Outfit. Version 2.5 shows the exercises with a lifelike athlete on detailed machines in a gym. Version 2.6 suggests warm-up sets and remembers how you set them, lets you correct a finished workout, shows the history of every exercise, repeats yesterday's meal with one tap, says roughly when a goal weight is reached, and ends the Weekly Summary with a backup. Version 2.7 adds shop products to the food database and photos to recipes. Version 2.8 answers what to eat and buy: a catalogue of quick vegetarian dishes, a loose choice for the coming days, a shopping list, and ideas for every empty meal (see Kitchen below). The Apple Health import and the calendar sync are gone, and so are pantry, receipts, households and the day-by-day meal plan; the last version with those is commit `3c9cc7e`.

## What it does

| Area | What is built |
| --- | --- |
| Install and safety | Installs from Safari; works offline (the service worker caches the app, the barcode decoder and the exercise library); asks for persistent storage; a red dot on the Account tab once the last backup is 7 days old |
| Onboarding | One question per page with a sensible answer already set, a progress bar and a way back: goal, sex, year of birth, height, weight, everyday activity, training days, place, minutes and experience. The training part can be skipped. The last page shows the calorie target and the first workout, one exercise in motion and the others a tap on their picture away; nothing is saved before "App starten". "Ich habe ein Backup" restores one instead. |
| Today | Two cards and nothing else, for any day: swipe ahead and the planned workout is already there. The calendar opens from the date, with planned workouts in violet and finished ones in green; a tap on the training card shows its exercises. Training: name, minutes and number of exercises, a small Gym/Zuhause switch and a round play button; "Ruhetag" with the next session and any missed one to catch up; or the finished workout. Nutrition: calories left and the three macros against the target |
| Look | Built on Apple's design principles: iOS text styles at the default size (body 17 pt, secondary text 15 pt, nothing under 12 pt), large titles, grouped lists, and soft mesh-gradient cards (violet training, blue rest day, green done, coral nutrition) with white type. Light, dark or like the iPhone, chosen under Account. The tab bar shows symbols only, on a floating bar modelled on Liquid Glass: nearly clear, slightly blurred, no rim, with a lens that slides to the active tab. A web app cannot bend the light behind it the way iOS does, so it is a likeness |
| Targets | Mifflin-St Jeor (or Katch-McArdle with a body-fat reading) × activity factor, shifted for the goal; protein, fat, carbohydrate as the remainder. Calories and each macro can be set on their own, by button or by typing: new calories go to the carbohydrate, a new macro is balanced by the others. "Zurücksetzen" returns to the calculated values. No deficit target under 18 |
| Targets from your data | After 14 days with at least 12 logged, expenditure = average intake − trend weight change × 7,700 kcal per kg ÷ days. When it differs from the maintenance in use by more than 5%, new targets are proposed on the Essen tab; you accept or ignore them |
| Food diary | Four meals, week strip and a large month calendar in the middle of the screen, day totals against the target valid that day, calories and protein of each meal next to its name, swipe a row to copy or delete (both undoable), a dish from a photo as one line that unfolds into its ingredients, each still to be changed, with ¼, ½ or ¾ of it eaten if need be ([`src/lib/dish.ts`](src/lib/dish.ts)), copy a meal to another day; an empty meal offers the last one of the past seven days ("Wie gestern") and logs it with one tap; save a meal to log it again from Rezepte or the search |
| Food database | Two parts, both offline. About 810 everyday foods and dishes (values per 100 g, Austrian names such as Topfen, Paradeiser or Semmel, usual portions like 1 slice or 1 EL), one entry per food instead of ten versions of it. And 6,000 products from the shops in Austria and Germany, picked from Open Food Facts by how often they are scanned, cleaned and named in German; the search knows the chain that sells a brand, so "Hofer Skyr" finds Milsani. The user's own table can replace the everyday foods; a Bundeslebensmittelschlüssel imported in earlier versions gives way to the new list, and what was eaten or cooked with stays |
| Adding food | One search field on top finds everything: own foods, saved meals, recipes, everyday foods and products, best first. The order comes from how well the name means what was typed ("Milch" is milk before Milchreis), how popular a food is and how often and how lately you ate it; a food without a brand comes before one maker's version unless you type the brand. Unfinished words, other words for the same food (Penne, Karfiol, Hendl) and typos are understood, and near copies are not listed twice over. The online search at Open Food Facts starts by itself when fewer than three foods match, otherwise by button. Below the field four other ways in, Scannen, Foto, Sprechen and Quick-Add, and two lists, Zuletzt and Rezepte (with saved meals). Tapping a food opens its amount; the meal is chosen there, with a suggestion already set. Nothing is written yet: what is picked by search, barcode, Quick-Add or saved meal collects in a card at the foot of the page, where it can be changed or taken out, and one tap logs everything. The scanner stays open for the next pack. A basket left unfinished is kept and shown on the Essen tab (Foto and Sprechen have their own list to confirm and log directly) |
| Barcodes | Camera with a framing box (ZXing in WebAssembly, bundled so it works offline), torch where supported, still photo and typed code as fallbacks. The camera stays open for five minutes between scans, so iOS asks for permission once per app start; it offers Home Screen apps no lasting permission. Your own foods first, then Open Food Facts, and without a network the products in the app; a product nobody knows can be added from its label and is found by its barcode from then on |
| Assistant | The round button above the tab bar listens at once: no extra page, the edge of the screen glows while it hears you, and the answer appears over the page you are on. It logs food and body weight, moves, adds, shortens and removes workouts, swaps exercises, and answers questions about your day and your plan; every change has its own "Rückgängig". Moves hold for one week unless you ask for a lasting change. It listens again only after asking something back. Typing works too. It uses the speech recognition of the browser; where that is refused, as in some versions of iOS for Home Screen apps, it records and lets the AI provider write the words down |
| Speaking | One button in a Siri-like gradient: tap it and talk. Level bars move with your voice and the words appear as they are heard; when you stop, the text is read at once into foods and grams, matched to your own foods first. Nothing is logged before you confirm. Where speech recognition is refused, the recording goes to your AI provider to be written down; without either, a text field takes its place |
| Recipes | Ingredients by search or by scanning their barcode, each with its grams; the number of portions divides the dish, and the values per portion follow every change. A photo of the dish, if you add one, shows in the list and above the portion. Time, steps, how long it keeps and which meals it suits are optional; with them it is suggested like the dishes of the catalogue. A product nobody knows can be added from its label without leaving the recipe. Logged by portion or by grams |
| Kitchen | "Küche" on the Essen tab, for eating without a timetable. **Auswahl**: the app proposes two to five main dishes and a breakfast, each to swap or leave out; they are chosen for the coming days, never for a certain day, so eating out changes nothing. **Katalog**: 58 vegetarian dishes, many with plant-based mince, chicken or sausage, most on the table in 20 minutes; filters for quick, meal prep, meal, air fryer and favourites; your own recipes stand next to them, and any dish can be changed and put back. **Einkaufen**: what the chosen dishes need, added up and sorted by aisle, with room for your own lines; oil and the like are folded away as probably at home. "Gekocht" on a dish counts the portions left and how long they keep, in the fridge or frozen; logging a portion takes one away, deleting the entry puts it back ([`src/lib/menu.ts`](src/lib/menu.ts)) |
| Meal ideas | Every empty meal of today shows up to three dishes: cooked ones first, then chosen ones, then quick ones from the catalogue that were not eaten lately. The portion (¾ to 1½) follows the calories and protein the day still holds, shared between the meals to come. "+" logs it, a tap shows the recipe. The meal due now is open, later ones are folded into one line |
| AI recipes | "KI-Idee" in the catalogue: a wish ("Nudeln mit Tofu, 15 Minuten") and a line about your kitchen go to your own AI provider; the dish that comes back is matched to your foods, which supply the values, and opens in the recipe editor before it is saved |
| Photo logging | Tapping Foto opens the iPhone's own choice of camera or library. Below the photo is a description, which may stay empty: "veganes Faschiertes, 1 EL Olivenöl, 200 g Reis" beats what the photo seems to show, amounts included. A note for every photo ("Faschiertes ist bei mir immer vegan") is kept and sent along. Needs your own key for Gemini, OpenRouter or Mistral, stored only on the phone. The photo is downscaled to about 1,024 px; the model names the dish and goes through main part, sides, sauces, dressing and toppings one by one, each with its size, its grams and a confidence, and adds what a photo hides, such as the oil in the pan, marked as assumed. Each ingredient is matched to your food list, which supplies the calories ([`src/lib/foodMatch.ts`](src/lib/foodMatch.ts)). The result is one dish with its total: ingredients that are assumed, unsure, or fit your list only roughly are shown at once with the reason, the others are folded away. A food your list does not have can be taken over with the model's values, as an own food. A sentence such as "das ist Tofu, kein Huhn" has the photo read again and can be kept for every photo. Nothing is logged until you confirm. How exact this is: [AI functions](#ai-functions) |
| Training plan | A few questions (days, minutes, experience, equipment, body regions to leave out, injuries, goal, up to two priority muscles) give a split, weekdays 48 hours apart and a prescription per exercise: two sets each, one exercise per session with three at most, 3 minutes of rest on compounds and 2 on isolation, no more than seven exercises. Exercises go to the muscle that gains most per minute, aiming at 8, 10 or 12 sets per muscle and week by experience, assisting muscles counted half. The model and its sources: [Training model](#training-model) |
| Your own plan | "Selbst zusammenstellen" on the page for a new plan: tap the training days, tap the exercises for each, take it over. Days are named after what is in them (Push, Beine, Ganzkörper B) unless you name them; the draft is kept if you leave, and the plan in use stays until then. The Weekly Summary and the assistant never rebuild such a plan by themselves |
| Exercise pictures | Every one of the 181 exercises has a small 3D picture with the working muscles in red, in the library, the plans, the training card and the workout. In the workout, on the training card and in the library a tap sets it in motion: an athlete in a gym does one clean repetition after the other, the main muscles glowing strongly and the helping ones a little, drawn live on the phone, turned with a finger and held with a tap, with three short hints on how to do it. A card on top of Übungen and the last page of the onboarding say so by showing it |
| Plan editor | One "Trainingsplan" button on the Training tab opens the current plan, its editor, a new plan and the exercise library. Rename, reorder and schedule days; swap an exercise (same movement first); change sets, reps, reserve and rest; pair supersets; undo. Optional "Ask AI": the plan explained, or a request ("a week in a hotel") turned into new answers that the rule engine builds and checks |
| Home workouts | One tap turns a session into its home version: each exercise becomes the best bodyweight or band exercise of the same movement for the same muscle (ranked like the plan generator, flagged joints avoided, no duplicates), sets and rest stay, the rep range rises (compounds 8–15, isolation 12–20). Switched per day on the training card. The workout keeps the plan's prescription for each swapped exercise |
| Workouts | Start the plan's day, a routine or an empty workout. Weight and reps are already filled in, worked out from the workouts before; tick to log. The rest timer starts on the tick; the screen stays awake; "+ Satz" adds a set and a swipe to the left removes one, with undo. "Neu anordnen" in the menu of an exercise lists all of them to be dragged into place. Any exercise can be swapped, the first one and one with ticked sets included; undo brings them back |
| Warm-up sets | Suggested in front of the hard sets, none to three depending on the exercise, its number of sets and whether the muscle is already warm; their weights follow the working weight. A tap on the number in front of a set opens a small choice between "Normaler Satz" and "Aufwärmsatz". What you change is kept for that exercise and used in every later workout, until "Aufwärmsätze neu vorschlagen". Warm-up sets start a one-minute rest and count neither for progression nor for records or statistics |
| Correcting workouts | The pencil in the summary of a finished workout, recent or old: change weight, reps or kind of a set, remove one, or add one that was never ticked. Records, statistics and the next target follow; undo |
| Exercise history | A tap on an exercise in the workout, the summary, the library or the strength card: the best set so far, a line through the estimated one-rep max (or reps, seconds, or help on the assisted pull-up machine) and the last twelve workouts with their sets |
| Progression | After every workout the next targets are set: one more rep where you improved, more weight once the first set reaches the top of the range, the same again after a weak day, 10% less after three workouts without progress or four weeks off. The summary shows the next target per exercise |
| Cardio | Type, duration (the only required field), date, distance with pace or speed, effort 1–10, heart rate, calories from the watch or MET × weight × hours. Weekly minutes by intensity against the WHO's 150; burned calories can be added to the food budget (off by default) |
| Progress | One page, four statistics: body weight (the mean of the last seven days against the seven before, from four readings a week on, held against the goal's band; eight weekly means over the daily readings; "+" to log; and with a goal weight how far it is and roughly when it is reached, from the smoothed trend of the last four weeks); a 16-week training calendar; strength gain, an index over all lifts in percent with the change per muscle and per exercise one tap away; and calories, the average of the last seven full days against the week before, how many of them were within 10% of the target, and one bar a day for two weeks against the target line. Progress photos open from the top right |
| Weekly review | "Weekly Summary" on top of Fortschritt with one play button, bright on Sunday and Monday, green once done. First the week: sessions, then one to three sentences and a line to carry on with (written by the AI provider from the figures of the week, or by the app itself without a key), the mean weight against the week before (a calorie change is suggested only after two weeks in a row off the band, on a target at least two weeks old), food, muscles that came up short, cardio, this week's progress photos to add on the spot, and how it felt on 1–5. Arrows lead back to earlier weeks |
| Weekly planning | The second step of the Weekly Summary: the plan carries on as it is, one tap and done. With less time, "Weniger Zeit?" lets you take days out and cap a session at 30 or 45 minutes, for that one week: the most important exercises stay, and the plan itself does not change |
| Progress photos | Capture guide; live camera with a 35% ghost of the last photo of the pose and a 10-second countdown (or a picture from the library); 1,600 px JPEG plus thumbnail filed by ISO week, pose and that day's weight; a retake replaces the week's shot unless starred; side-by-side and slider comparison with "first against latest" and "four weeks apart". Never sent anywhere |
| Weekly food | The third step of the Weekly Summary, easily skipped: what is still cooked or chosen, and a proposal for the next days |
| Backup | Last step of the Weekly Summary, one tap with the file already prepared, or under Account. One `.zip` (manifest + one JSON file per store, photos optional) through the iOS share sheet; restore validates every row with Zod, previews adds/updates/removals per store, then Merge (newer `updatedAt` wins) or Replace, in one transaction. The API key never goes into a backup. CSV export of diary, sets, cardio and metrics |
| Device check | Under Account: installed mode, persistent storage, wake lock, a barcode with its Open Food Facts lookup, and a backup saved and read back. Run it before entering real data and after each iOS update |
| Language | German throughout: dates and numbers in de-DE, German exercise names (the English name stays searchable), German messages from imports and backups. Plans and workouts named by the earlier English version are renamed once on start |

## Run it locally

Node 22 LTS (Vite 8 needs 20.19+ or 22.12+).

```bash
npm install
npm run dev        # http://localhost:5173/fittrack/
npm test           # 414 tests: schema, maths, dishes, menu, shopping list, plan generator, own plans, progression, warm-up sets, exercise history, goal weight, strength index, weekly planning, exercise movements, the athlete's grip and stance, speech, imports, backup, AI parsing, meal photos, website
npm run build      # type-check, then dist/ with sw.js
npm run preview    # serve dist/ at http://localhost:4173/fittrack/
```

`npm install` reports a few moderate audit advisories in build tooling under vite-plugin-pwa; none of that code ships in the app. Do not run `npm audit fix --force`, which would downgrade the plugin.

Opened from the phone, the dev server's `http://192.168…` address is not a secure context: the live camera, installation and offline mode only work on the deployed HTTPS address.

## Deploy and install on the iPhone

Deployment is automatic. Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): it installs, runs the tests, builds, and force-pushes `dist/` (with `.nojekyll`) to the `gh-pages` branch, which GitHub Pages serves at <https://r4k2o.github.io/fittrack/>. The installed app looks for a new version each time it starts, loads the changed files in the background, eight at a time (`src/sw/`), and starts again by itself once all of them are there. If that takes more than a moment, a notice at the top says how far it is. Closing the app before then only pauses it.

1. On the iPhone, open <https://r4k2o.github.io/fittrack/> in Safari, tap the three bars to the left of the address, then **Share → Add to Home Screen** (on iOS 26 and later, leave "Open as Web App" on).
2. Open the app from its icon and do the onboarding there: the installed app has its own storage, separate from Safari's.
3. Switch on airplane mode, reopen the app, then run **Account → Gerätetest**.

`base` in `vite.config.ts` must equal the repository name. The database belongs to the address: a new repository name or host means an empty app, so export a backup before moving. GitHub Pages on the free plan needs a public repository; Cloudflare Pages accepts a private one (set `base: '/'` there).

## Website

`start/index.html` presents the app and helps to install it; `start/impressum/` and `start/datenschutz/` are its legal pages. It is built and deployed together with the app.

- **Who sees it:** someone who opens the address in a browser and has not set the app up (`src/main.tsx`). The installed app, and everyone already set up, go straight in. `?app` skips the website.
- **What it shares with the app:** the colours and the title font (`src/tokens.css`), the progression rules behind the bench press example, and the athlete who shows the exercises. Its screenshots come from the preview build; after a change to the app's look, run `node scripts/build-site-images.mjs` (needs Playwright with Chromium).
- **Before publishing:** name, place and e-mail for the legal pages go into `src/site/operator.json`. While they are missing, the pages show a gap in square brackets. When the app starts sending data anywhere new, update `start/datenschutz/index.html`.
- **Offline:** the service worker leaves the website out and keeps only the legal pages, which the app links under **Account → Info**.

## Security

There is no server, no account and no secret in the code. Every built page carries a Content-Security-Policy (`vite.config.ts`): only the app's own scripts run, and it can reach only Open Food Facts and the three AI providers. A new service needs its host added there. Whoever can push to `main` can change the app for everyone, so protect the GitHub account with two-factor authentication.

Updates keep the data as long as the address stays the same and `SCHEMA_VERSION` in `src/db.ts` goes up with every change to the stores.

## AI functions

Optional, and the one part that cannot be both free and guaranteed: meal photos, the assistant and the sentences in the Weekly Summary. Under **Account → KI-Funktionen**, pick a provider, paste a key and run **Verbindung testen**:

| Provider | Free allowance | Catch |
| --- | --- | --- |
| Gemini (default, `gemini-flash-lite-latest`) | About 15 requests a minute and 500 a day, no card (October 2026 readings) | Google publishes no fixed numbers. Its terms ask for the paid tier for apps used in the EEA: about US$0.001 a photo, prepaid from US$5 |
| OpenRouter | 50 a day on free models (1,000 after buying US$10 of credit once) | The free vision models change; set one in the model field |
| Mistral (`mistral-small-latest`) | Free Experiment plan with phone verification | Requests may be used for training; limits not published |

Create the key without a payment method attached. It is stored only on the phone, never in the repository or a backup. What is sent: meal photos with what you write about them and your note for every photo; what you say or type to the assistant with the figures it needs to answer (targets, today's food, body weight, the workouts of this week and next); a voice recording only where the phone's own speech recognition is refused; and the figures of the week for the summary. Progress photos never are. On a free tier treat all of it as readable by the provider. In a 2025 study, models were off by about 40% or more on portion weight, so the app takes calories from your food list, and shows a gram stepper per item.

**How exact the photos are.** Measured in January 2027 with `gemini-flash-lite-latest` on weighed plates from Google's Nutrition5k (US cafeteria, photographed from above). Your plates, angles and light will differ, so read it as a comparison, not as a promise:

| Error in the calories of a plate | Median | Mean |
| --- | --- | --- |
| The question the app asked before, 60 plates | 24% | 31% |
| The question now, the same 60 plates | 18% | 26% |
| Without a description, 25 of these plates | 17% | 24% |
| With the weight of the two main ingredients written down, the same 25 plates | 9% | 12% |

What was missing before was mostly hidden fat: the old question found about a third of it. What is left is mostly the weight of the food, which is why a written amount helps most, while naming foods without an amount changed little on these plates. Nearly every ingredient was found in the food list. Longer thinking did not help, nor did sending the food list along. Larger Gemini models seemed to judge weights better in a few tries with the old question, but the free tier allows only 20 requests a day with them, they took 13 to 31 seconds instead of 3, and they have not been measured with the new one.

## Training model

The plan generator, the progression and the strength index are plain, tested functions (`src/lib/planner.ts`, `progression.ts`, `strength.ts`). What they do, which study each rule rests on, and where a number is the app's own choice, is written down in [docs/trainingsmodell.md](docs/trainingsmodell.md) (German).

## Data from the pantry

Versions 1.3 to 1.5 kept the pantry in a second IndexedDB database, `fittrack-kitchen`. Version 2.0 no longer uses it but deletes nothing: the rows stay on the phone and in the `kitchen/` folder of every backup.

## Food data

Everyday foods live in `src/data/baseFoods.ts`, one line each; many values are rounded from the Bundeslebensmittelschlüssel 4.0. Raise `BASE_FOODS_VERSION` after a change and the app takes the new list over on its next start.

Dishes live in `src/data/dishes.ts`, with their ingredients by the names of the everyday foods, and `src/data/shop.ts` says in which aisle each ingredient is and how it is sold; the tests find a name that does not match. A dish becomes a row in the user's recipes only when it is logged, cooked, liked or changed.

The choice, the cooked portions and the shopping list are rows in the settings table, and the new fields of a recipe are optional, so the database version is still 1: version 2.7 opens the same data and passes over what it does not know.

Products live in `src/data/products.txt` and are loaded when a search first needs them. They never go into the user's database until one is logged, so backups stay small. To build the file again from a current export:

```bash
curl -O https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.gz
```

```bash
gunzip -c en.openfoodfacts.org.products.csv.gz | node scripts/build-products.mjs --cut > de.tsv
```

```bash
node scripts/build-products.mjs de.tsv
```

The script keeps products sold in Austria or Germany that people scan, drops what nobody logs (spices, baby milk, supplements), checks that calories fit the macros, brings brands to one spelling and leaves one entry per product. `scripts/product-names-de.json` holds names written by hand for products whose entry has none in German.

Another table can be imported under **Account → Lebensmittel**, such as USDA FoodData Central (English, public domain). The importer reads CSV (semicolon, comma or tab; decimal commas are fine) or JSON, guesses the columns from English and German headers and common nutrient codes, shows the guess with a preview, and lets you change any column. It needs a name, energy (kcal or kJ), protein, carbohydrate and fat per 100 g; fibre, sugar, saturated fat and salt (or sodium) are used when present. The imported list is part of the backup.

## Exercise library

`src/data/exercises.json` (version 2) holds 181 lifts from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain) plus additions, including band and bodyweight lifts so that every equipment choice fills every slot. Each is tagged with its movement slot, normalised equipment and the joints it loads; a few assisting muscles are corrected where the source's list would distort the weekly-set count. To regenerate it:

```bash
curl -L -o /tmp/exercises.json https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json
npm run exercises -- /tmp/exercises.json
```

How each exercise is done stands in `src/figure/poses.js`: where hips, hands and feet are at both ends of the movement, and what stands around them. The app draws that in real time with WebGL2 (`src/figure/view.ts`), and the hints next to it are in `src/lib/cues.ts`. The small pictures come from the same renderer (needs Playwright with Chromium):

```bash
node scripts/build-exercise-icons.mjs
```

The athlete is made from the base mesh of [MakeHuman](https://github.com/makehumancommunity/makehuman), which is CC0: the script shapes him, dresses him, paints skin, relief and muscles, and writes `src/figure/assets/` (about 510 kB). It only has to run again when he is to look different:

```bash
git clone --depth 1 https://github.com/makehumancommunity/makehuman /tmp/makehuman
node scripts/build-body.mjs /tmp/makehuman/makehuman/data
```

Bump `LIBRARY_VERSION` in `scripts/build-exercises.mjs` when the output changes; installed apps re-seed on their next launch and keep any load step you changed.

## Design

One system for the whole app, with its tokens in `src/index.css` and its parts in `src/ui/kit.tsx`. Screens use these parts instead of styling their own.

- **Surfaces:** white cards, plus one gradient card in the colour of its topic: food coral, training violet, body and rest blue, done green. One corner radius for cards, one for what sits inside them; buttons and choices are pills.
- **Colour:** what you press is black (white in the dark theme). Green only ever means done or on target. Topic colours mark topics, never buttons.
- **Type:** Outfit for page titles (every `h1`) and the wordmark, the iPhone's own system font for the rest, in ten fixed sizes from 12 to 48 px; no other sizes on screens. Fields use 17 px, so iOS does not zoom.
- **Icons:** one set of plain lines whose stroke follows the size; a tinted tile only for the few big entry points.
- **Choosing:** a segmented control or black chips, a round check mark in lists. Week strips on Essen and Training work alike: a filled day has something on it, the outline is the selected day.
- **Structure:** large titles that hand over to a compact bar, one search field, sheets that close on a drag down, glass only for floating chrome.

Charts follow one set of rules: a legend for two or more series, hairline grids, a crosshair, values in text colours, status with an icon and a word, and no dual axes. Tap targets are at least 44 points, and every animation honours "Reduce Motion".

## Code layout

| Path | Holds |
| --- | --- |
| `src/db.ts` | The 18 IndexedDB stores (Dexie), row types and id/timestamp helpers |
| `src/lib/` | Rules as plain, tested functions: nutrition targets, trends, macros, the plan generator (`planner.ts`), volume (`volume.ts`), progression (`progression.ts`) and strength index (`strength.ts`), names for plans by hand (`ownplan.ts`), recipes, cardio METs, progress and weekly review maths, AI request building and reply parsing, backup format, CSV, food search and import, barcode checks |
| `src/store/` | Database operations: diary, foods, recipes and saved meals, metrics, profile and targets, plans, plans by hand (`ownplan.ts`), training, cardio, progress queries, photos, backup, settings, library seeding |
| `src/adapters/` | The outside world: Open Food Facts, the barcode decoder, the camera, the vision provider, the share sheet |
| `src/screens/` | The interface, one folder per tab; `train/plan/` holds the questionnaire, preview and editor; `progress/` one card per statistic, the weekly summary and photos; `shared/` pieces several tabs use |
| `src/figure/` | The 3D figure, shared by the app, the website and the picture script: one movement per exercise (`poses.js`), how the body follows it (`figure.js`, `skeleton.ts`), machines and weights (`gear.js`), the gym around them (`gym.ts`), and the WebGL drawing (`view.ts`, `shaders.ts`) with the athlete's files (`assets/`) |
| `src/sw/` | The service worker: keeps the app on the phone and loads new versions |
| `src/ui/` | Building blocks (`kit.tsx`), icons, light and dark (`theme.ts`), motion helpers and the Undo toast |

Data rules: ids are UUIDs (library exercises and imported foods use stable ids so references survive a restore); every row carries `createdAt` and `updatedAt`; days are local `YYYY-MM-DD` strings and timestamps UTC; a diary entry stores its own macro snapshot; targets are never overwritten but superseded by a row with a new `effectiveFrom`; `metrics` is unique on type, date and source.

Safari rule: no `uniqueKeys()`, `eachUniqueKey()` or `nextunique` cursors. Several Safari versions (measured by others on iPadOS 18.5) cannot open them while an index is empty ("Unable to open cursor"), so they only fail for new users; the test setup refuses them for that reason. Read the rows and drop duplicates in code, as `daysWithEntries` does. A page that fails anyway shows `src/screens/Trouble.tsx`, which first loads the app again by itself where that helps (`src/lib/recovery.ts`).

## Gates

The plan's stop-or-go checks. The code side is in place and tested; what remains needs your phone and your data:

| Phase | Gate | Where it stands |
| --- | --- | --- |
| 1 · Daily logging | 14 days of your own logging; a repeated meal in few taps; a scanned product logged in about 5 seconds; a backup restores | Copying entries and backup restore pass in automated tests; the timings and the 14 days are yours to measure |
| 2 · Plans and recipes | Generated plans pass the volume, spacing and time tests for every combination of answers; two weeks trained from one | The generator test covers all 4,725 combinations (plus priority muscles) and passes; the two weeks are yours |
| 3 · Photo logging | 20 meals weighed to know the error; confirming a photo is quicker than searching, or the feature is dropped | Measured on 60 weighed plates of a public data set ([AI functions](#ai-functions)); your own 20 meals are yours to weigh |
| 4 · Trends | The expenditure estimate appears after 14 logged days | The maths pass in automated tests; the 14 days are yours |

## Credits

Product data, including `src/data/products.txt`, from [Open Food Facts](https://world.openfoodfacts.org), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Many values of the everyday foods from the [Bundeslebensmittelschlüssel](https://blsdb.de) 4.0, Max Rubner-Institut, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), rounded. Exercise library seeded from free-exercise-db (Unlicense). The athlete is based on the MakeHuman base mesh (CC0). Barcode decoding with ZXing compiled to WebAssembly. MET values from the Compendium of Physical Activities.

## Disclaimer

Balance is a personal logbook, not a medical device. Its calorie, macro and training figures are estimates from published formulas and do not replace advice from a doctor, dietitian or physiotherapist. Do not rely on them if you are under 18, pregnant or breastfeeding, or have a medical condition or a history of disordered eating. Stop any exercise that causes pain. Food values from photos, barcodes and food tables can be wrong, so check them before logging.
