# Fittrack

A private, local-first fitness app for the iPhone: food, training, body weight and progress photos. The interface is in German. It is a web app (PWA) installed from Safari with **Add to Home Screen** (Teilen → Zum Home-Bildschirm). Every record stays in IndexedDB on the phone; the only copy elsewhere is a backup file you export. It costs €0 to build and run, needs no Mac and no Apple developer account, and works offline after the first load.

**Live at <https://r4k2o.github.io/fittrack/>.** Open it in Safari on the iPhone, tap **Share → Add to Home Screen**, and start the app from its icon.

**Status: version 2.0 cuts the app down to its essentials.** Each tab does one job with as few taps as possible, training plans come from a rebuilt model of current hypertrophy research, and the app decides weight and reps for the next workout by itself (see [Training model](#training-model)). Pantry, receipts, shopping list, households and cooking are gone; the last version with them is commit `3c9cc7e`.

## What it does

| Area | What is built |
| --- | --- |
| Install and safety | Installs from Safari; works offline (the service worker caches the app, the barcode decoder and the exercise library); asks for persistent storage; backup reminder on Today once the last backup is 7 days old |
| Onboarding | Seven screens: install and welcome (disclaimer, 18-or-older tick), about you, goal and activity, targets, training questions (skippable), plan preview, optional extras |
| Today | Two cards and nothing else, for any day: swipe ahead and the planned workout is already there. Training: name, minutes and number of exercises, a small Gym/Zuhause switch and a round play button; "Ruhetag" with the next session and any missed one to catch up; or the finished workout. Nutrition: calories left and the three macros against the target |
| Look | Built on Apple's design principles: iOS text styles at the default size (body 17 pt, secondary text 15 pt, nothing under 12 pt), large titles, grouped lists with coloured icon tiles as in Settings, and soft mesh-gradient cards (violet training, blue rest day, green done, coral nutrition) with white type, light and dark |
| Targets | Mifflin-St Jeor (or Katch-McArdle with a body-fat reading) × activity factor, shifted for the goal; protein, fat, carbohydrate as the remainder. "Why these numbers" shows the working with sources; every value has a slider, and values set by hand survive recalculation. Warnings below the resting estimate and below 3 g/kg of carbohydrate; no deficit target under 18 |
| Targets from your data | After 14 days with at least 12 logged, expenditure = average intake − trend weight change × 7,700 kcal per kg ÷ days. When it differs from the maintenance in use by more than 5%, new targets are proposed on the Essen tab; you accept or ignore them |
| Food diary | Four meals, week strip and a large month calendar in the middle of the screen, day totals against the target valid that day, swipe a row to copy or delete (both undoable), copy a meal to another day, save a meal to log it again in one tap |
| Food database | About 330 common foods ship with the app (typical values per 100 g, Austrian names such as Topfen, Paradeiser or Semmel, usual portions like 1 slice or 1 EL), put in on first start and found by typo-tolerant offline search. A list imported by hand (BLS, USDA) replaces it and is never overwritten. Packaged and branded products come from the online search at Open Food Facts: it starts by itself when fewer than three local foods match, otherwise by button; a tapped product is saved on the phone and works offline from then on |
| Adding food | Four ways in, each with its own colour: Scannen, Foto, Sprechen and Quick-Add. Below them saved and earlier meals in one tap; recent, frequent, your foods and recipes; one tap on **+** logs a food's usual portion; typo-tolerant offline search (MiniSearch), then Open Food Facts |
| Barcodes | Camera with a framing box (ZXing in WebAssembly, bundled so it works offline), torch where supported, still photo and typed code as fallbacks. The camera stays open for five minutes between scans, so iOS asks for permission once per app start; it offers Home Screen apps no lasting permission. Local foods first, then Open Food Facts; a product nobody knows can be added from its label and is found by its barcode from then on |
| Speaking | One button in a Siri-like gradient: tap it and talk. Level bars move with your voice and the words appear as they are heard; when you stop, the text is read at once into foods and grams, matched to your own foods first. Nothing is logged before you confirm. Without speech recognition in the browser a text field takes its place |
| Recipes | Ingredients with raw weights; the cooked weight gives per-100 g values for the finished dish; servings divide it; logged by serving or by grams |
| Photo logging | Tapping Foto opens the iPhone's own choice of camera or library; the meal is chosen after the analysis. Your own key for Gemini, OpenRouter or Mistral, stored only on the phone. The photo is downscaled to about 1,024 px; the model lists foods with grams and a confidence; each is matched to your food list, which supplies the calories. A confirmation screen with gram steppers marks low-confidence items "prüfen"; nothing is logged until you confirm. Connection test, daily limit, and how far your grams were from the model's |
| Training plan | A few questions (days, minutes, experience, equipment, body regions to leave out, injuries, goal, up to two priority muscles, supersets allowed or not) give a split, weekdays 48 hours apart and a prescription per exercise. Sets are handed out one at a time to the muscle that gains most per minute: 10, 12 or 16 per muscle and week by experience, assisting muscles counted half, at most 10 per muscle in one session. The model and its sources: [Training model](#training-model) |
| Plan editor | One "Trainingsplan" button on the Training tab opens the current plan, its editor, a new plan and the exercise library. Rename, reorder and schedule days; swap an exercise (same movement first); change sets, reps, reserve and rest; pair supersets; undo. Optional "Ask AI": the plan explained, or a request ("a week in a hotel") turned into new answers that the rule engine builds and checks |
| Home workouts | One tap turns a session into its home version: each exercise becomes the best bodyweight or band exercise of the same movement for the same muscle (ranked like the plan generator, flagged joints avoided, no duplicates), sets and rest stay, the rep range rises (compounds 8–15, isolation 12–20). Switched per day on the training card. The workout keeps the plan's prescription for each swapped exercise |
| Workouts | Start the plan's day, a routine or an empty workout. Weight and reps are already filled in, worked out from the workouts before; tick to log. The rest timer starts on the tick; the screen stays awake; "+" adds a set and the bin removes one |
| Progression | After every workout the next targets are set: one more rep where you improved, more weight once the first set reaches the top of the range, the same again after a weak day, 10% less after three workouts without progress or four weeks off. The summary shows the next target per exercise |
| Cardio | Type, duration (the only required field), date, distance with pace or speed, effort 1–10, heart rate, calories from the watch or MET × weight × hours. Weekly minutes by intensity against the WHO's 150; burned calories can be added to the food budget (off by default) |
| Apple Health | A Shortcut writes plain lines (steps, weight, body fat, workouts); the import previews new, updated and unchanged values, writes them in one transaction, and the latest import can be undone. The same file twice adds nothing. On a computer, the same screen streams Apple's full export.zip down to that format for a one-time backfill |
| Progress | One page, four statistics: trend weight (rate against the goal's band, 12 weeks of readings, "+" to log); a 16-week training calendar; strength gain, an index over all lifts in percent with the change per muscle one tap away; and calories, one bar a day for two weeks against the target line, marked when within 10%. Progress photos open from the top right |
| Weekly review | "Weekly Summary" on top of Fortschritt with one play button, bright on Sunday and Monday, green once done. One flow: first the week (sessions, weight change against the band, food, muscles that came up short, steps, cardio, at most one calorie suggestion, how it felt on 1–5), then planning the next one. Arrows lead back to earlier weeks |
| Weekly planning | The second step of the Weekly Summary: tap the days you have time and give each 20 to 90 minutes (presets for little, normal and a lot of time; at most six days). The generator builds that week's plan from your plan's answers: the split follows the number of days (one day is a full-body session), each session fits its own day's time, and your current lifts stay wherever they fit so progression carries on. A live preview shows the sessions and what did not fit. Planned on Sunday, it takes over on Monday (Today already shows the next session from it); planned during a week, from today. The plan stays in force until you plan again; undo restores the previous one |
| Progress photos | Capture guide; live camera with a 35% ghost of the last photo of the pose and a 10-second countdown (system camera as fallback); 1,600 px JPEG plus thumbnail filed by ISO week, pose and that day's weight; a retake replaces the week's shot unless starred; side-by-side and slider comparison with "first against latest" and "four weeks apart". Never sent anywhere |
| Backup | One `.zip` (manifest + one JSON file per store, photos optional) through the iOS share sheet; restore validates every row with Zod, previews adds/updates/removals per store, then Merge (newer `updatedAt` wins) or Replace, in one transaction. The API key never goes into a backup. CSV export of diary, sets, cardio and metrics |
| Device check | Under More: installed mode, persistent storage, wake lock, a barcode with its Open Food Facts lookup, and a backup saved and read back. Run it before entering real data and after each iOS update |
| Language | German throughout: dates and numbers in de-DE, German exercise names (the English name stays searchable), German messages from imports and backups. Plans and workouts named by the earlier English version are renamed once on start |

## Run it locally

Node 22 LTS (Vite 8 needs 20.19+ or 22.12+).

```bash
npm install
npm run dev        # http://localhost:5173/fittrack/
npm test           # 211 tests: schema, maths, plan generator, progression, strength index, weekly planning, imports, backup, AI parsing
npm run build      # type-check, then dist/ with sw.js
npm run preview    # serve dist/ at http://localhost:4173/fittrack/
```

`npm install` reports a few moderate audit advisories in build tooling under vite-plugin-pwa; none of that code ships in the app. Do not run `npm audit fix --force`, which would downgrade the plugin.

Opened from the phone, the dev server's `http://192.168…` address is not a secure context: the live camera, installation and offline mode only work on the deployed HTTPS address.

## Deploy and install on the iPhone

Deployment is automatic. Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): it installs, runs the tests, builds, and force-pushes `dist/` (with `.nojekyll`) to the `gh-pages` branch, which GitHub Pages serves at <https://r4k2o.github.io/fittrack/>. The installed app picks up a new version the next time it starts.

1. On the iPhone, open <https://r4k2o.github.io/fittrack/> in Safari, tap **Share → Add to Home Screen** (on iOS 26 and later, leave "Open as Web App" on).
2. Open the app from its icon and do the onboarding there: the installed app has its own storage, separate from Safari's.
3. Switch on airplane mode, reopen the app, then run **Mehr → Gerätetest**.

`base` in `vite.config.ts` must equal the repository name. The database belongs to the address: a new repository name or host means an empty app, so export a backup before moving. GitHub Pages on the free plan needs a public repository; Cloudflare Pages accepts a private one (set `base: '/'` there).

## Apple Health import

HealthKit is closed to web apps, so Health data arrives as a file. Build the Shortcut once:

1. In Shortcuts (Kurzbefehle), add **Find Health Samples** (Health-Beispiele suchen): type Steps, start date in the last 14 days, **Group by Day** (Nach Tag gruppieren; daily totals, avoids counting iPhone and Watch twice).
2. Add **Repeat with Each** (Mit jedem wiederholen); inside, **Get Details of Health Sample** (Details von Health-Beispiel abrufen) gives the date and value, and a **Text** action writes one line such as `steps;2026-11-16;8432`. Format dates as ISO 8601.
3. Repeat for Weight and Body Fat Percentage, and optionally Workouts.
4. Combine the text and **Save File** (Datei sichern) under a fixed name in iCloud Drive, overwriting the previous file.
5. In the app, **Mehr → Apple Health → Datei wählen**. Compare the first import's step totals with the Health app.

```text
steps;2026-11-16;8432
weight;2026-11-16T07:02;80.4
bodyfat;2026-11-16;0.182
workout;2026-11-16T18:00;2026-11-16T18:45;Running;420;8.1
```

The parser accepts `;`, `,` or tabs, ISO or day-first dates, decimal commas, units after numbers, kg or lb, and body fat as a fraction or a percentage. It keeps the first weight and the latest body-fat reading of a day and the largest per-source step total. Strength workouts are left out (log those in Train). Sleep lines from older Shortcuts are ignored.

For your whole history, export everything from the Health app (your picture → **Export All Health Data**), open **Mehr → Apple Health** on a computer and pick the export.zip: it is read in the browser, never uploaded, and reduced to the line format for the phone to import.

## Photo logging

Optional, and the one feature that cannot be both free and guaranteed. Under **Mehr → KI-Funktionen**, pick a provider, paste a key and run **Verbindung testen**:

| Provider | Free allowance | Catch |
| --- | --- | --- |
| Gemini (default, `gemini-flash-lite-latest`) | About 15 requests a minute and 500 a day, no card (October 2026 readings) | Google publishes no fixed numbers. Its terms ask for the paid tier for apps used in the EEA: about US$0.001 a photo, prepaid from US$5 |
| OpenRouter | 50 a day on free models (1,000 after buying US$10 of credit once) | The free vision models change; set one in the model field |
| Mistral (`mistral-small-latest`) | Free Experiment plan with phone verification | Requests may be used for training; limits not published |

Create the key without a payment method attached. It is stored only on the phone, never in the repository or a backup. Only meal photos are sent; on a free tier treat them as readable by the provider. In a 2025 study, models were off by about 40% or more on portion weight, so the app takes calories from your food list, shows a gram stepper per item, and tracks how far your confirmed grams are from the model's guesses.

## Training model

The plan generator, the progression and the strength index are plain, tested functions (`src/lib/planner.ts`, `progression.ts`, `strength.ts`). What they do, which study each rule rests on, and where a number is the app's own choice, is written down in [docs/trainingsmodell.md](docs/trainingsmodell.md) (German).

## Data from the pantry

Versions 1.3 to 1.5 kept the pantry in a second IndexedDB database, `fittrack-kitchen`. Version 2.0 no longer uses it but deletes nothing: the rows stay on the phone and in the `kitchen/` folder of every backup.

## Food list

Search covers everything you scan or add. For generic foods, import a food table once under **Mehr → Lebensmittel**:

- **BLS 4.0**, Germany's national food table (7,140 foods, free from [blsdb.de](https://blsdb.de)). Open the download in Numbers or Excel, export as CSV, and pick the file in the app. Read its licence before publishing the converted file anywhere.
- **USDA FoodData Central** (English, public domain) works the same way.

The importer reads CSV (semicolon, comma or tab; decimal commas are fine) or JSON, guesses the columns from English and German headers and common nutrient codes, shows the guess with a preview, and lets you change any column. It needs a name, energy (kcal or kJ), protein, carbohydrate and fat per 100 g; fibre, sugar, saturated fat and salt (or sodium) are used when present. The imported list is part of the backup.

## Exercise library

`src/data/exercises.json` (version 2) holds 181 lifts from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain) plus additions, including band and bodyweight lifts so that every equipment choice fills every slot. Each is tagged with its movement slot, normalised equipment and the joints it loads; a few assisting muscles are corrected where the source's list would distort the weekly-set count. To regenerate it:

```bash
curl -L -o /tmp/exercises.json https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json
npm run exercises -- /tmp/exercises.json
```

Bump `LIBRARY_VERSION` in `scripts/build-exercises.mjs` when the output changes; installed apps re-seed on their next launch and keep any load step you changed.

## Design

The interface follows the conventions of a current iOS app, built with plain CSS and Tailwind tokens in `src/index.css`: light and dark themes following the system; a volt-green brand with a tone per area (food orange, training violet, body cyan); glass only for floating chrome; large titles that hand over to a compact bar; one hero number per screen; inset grouped lists; sheets that close on a drag down. Charts follow one set of rules: a legend for two or more series, hairline grids, a crosshair, values in text colours, status with an icon and a word, and no dual axes. Tap targets are at least 44 points, fields use 17 px text so iOS does not zoom, and every animation honours "Reduce Motion".

## Code layout

| Path | Holds |
| --- | --- |
| `src/db.ts` | The 18 IndexedDB stores (Dexie), row types and id/timestamp helpers |
| `src/lib/` | Rules as plain, tested functions: nutrition targets, trends, macros, the plan generator (`planner.ts`), volume (`volume.ts`), progression (`progression.ts`) and strength index (`strength.ts`), recipes, cardio METs, Health parsing (`health.ts`) and the Apple export reducer, progress and weekly review maths, AI request building and reply parsing, backup format, CSV, food search and import, barcode checks |
| `src/store/` | Database operations: diary, foods, recipes and saved meals, metrics, profile and targets, plans, training, cardio, Health import with undo, progress queries, photos, backup, settings, library seeding |
| `src/adapters/` | The outside world: Open Food Facts, the barcode decoder, the camera, the vision provider, the share sheet |
| `src/screens/` | The interface, one folder per tab; `train/plan/` holds the questionnaire, preview and editor; `progress/` one card per statistic, the weekly summary and photos; `shared/` pieces several tabs use |
| `src/ui/` | Building blocks (`kit.tsx`), icons, motion helpers and the Undo toast |

Data rules: ids are UUIDs (library exercises and imported foods use stable ids so references survive a restore); every row carries `createdAt` and `updatedAt`; days are local `YYYY-MM-DD` strings and timestamps UTC; a diary entry stores its own macro snapshot; targets are never overwritten but superseded by a row with a new `effectiveFrom`; `metrics` is unique on type, date and source.

## Gates

The plan's stop-or-go checks. The code side is in place and tested; what remains needs your phone and your data:

| Phase | Gate | Where it stands |
| --- | --- | --- |
| 1 · Daily logging | 14 days of your own logging; a repeated meal in 3 taps or fewer; a scanned product logged in about 5 seconds; a backup restores | One-tap repeat and backup restore pass in automated tests; the timings and the 14 days are yours to measure |
| 2 · Plans and recipes | Generated plans pass the volume, spacing and time tests for every combination of answers; two weeks trained from one | The generator test covers all 7,875 combinations (plus priority muscles) and passes; the two weeks are yours |
| 3 · Photo logging | 20 meals weighed to know the error; confirming a photo is quicker than searching, or the feature is dropped | The accuracy figure under Mehr → KI-Funktionen fills in as you confirm meals |
| 4 · Health and trends | An import matches the Health app and a second import adds nothing; the expenditure estimate appears after 14 logged days | Re-import and undo pass in automated tests; compare the first import with the Health app yourself |

## Credits

Product data from [Open Food Facts](https://world.openfoodfacts.org), available under the Open Database License. Exercise library seeded from free-exercise-db (Unlicense). Barcode decoding with ZXing compiled to WebAssembly. MET values from the Compendium of Physical Activities.

## Disclaimer

Fittrack is a personal logbook, not a medical device. Its calorie, macro and training figures are estimates from published formulas and do not replace advice from a doctor, dietitian or physiotherapist. Do not rely on them if you are under 18, pregnant or breastfeeding, or have a medical condition or a history of disordered eating. Stop any exercise that causes pain. Food values from photos, barcodes and food tables can be wrong, so check them before logging.
