# Why?

An interactive 3D encyclopedia for children, teenagers and adults. Every topic answers one question ("Why do day and night alternate?") three times, at three levels that are three different stories with their own scenes:

| Level | For | What it is |
|---|---|---|
| 1 · Picture book | ages 3–6, with an adult | a living picture book: characters with faces, two or three sentences read aloud, a Parent guide |
| 2 · Explorer | ages 7–15 | an illustrated textbook: clean models on a stand, Labels, things to try |
| 3 · In depth | 16 and up | a cinematic exhibit that is physically right: real imagery, numbers, derivations, history, sources |

This repository is version 2, written from scratch in English. It holds the foundation (core, tools, three languages), two Complete topics, `day-and-night` and `rain`, and the catalogue of 25 categories whose other 99 topics are announced as "coming soon".

The product brief is `docs/proposal/why-v2-proposal.md`; the three decisions that are hard to reverse are in `docs/adr/`; the vocabulary of the project is `CONTEXT.md`; conventions for people and agents who write code here are in `CLAUDE.md`.

## Run it

```bash
node tools/serve.mjs          # http://localhost:8123
```

That is everything. The site is static files: no build step, no `package.json`, no server code, no accounts, and **no request to any other host at run time**. Three.js and the fonts are in the repository. Any static server will do; `file://` will not (ES modules need http). Node 22 or newer is needed only for the tools.

- `index.html` is the catalogue. `index.html?lang=sk&level=2`
- `topic.html?t=day-and-night` is a topic. Useful parameters: `level=1|2|3`, `step=<step-id>` (or a number such as `step=3`, or `step=quiz&q=2`), `lang=en|sk|de`, `deep=1` (Deep dive of the step open), `view=article` (the article open), `fx=low` (the path for weak devices), `shot=1` (no transitions and no loading veil, for screenshots).

The language comes from the address, then from the reader's earlier choice, then from the browser. Level, language, narration settings and quiz stars are remembered in one `localStorage` key, `why:v2`; nothing leaves the device.

## What a Complete topic contains

For each of the three levels: Steps (title, text, scene, alt text), Labels in the scene, a Deep dive per step and an article (at level 1 the Parent guide), SVG figures, a Quiz, Narration; at levels 2 and 3 Simulations (controls that change the scene); Glossary terms, Sources with citations, Related topics. The full list is section 8 of the proposal, and `node tools/check.mjs` enforces what can be checked statically.

`day-and-night` in numbers: 6 + 7 + 8 steps, 3 + 5 + 5 quiz questions, 8 figures, 25 Glossary terms, six Simulations (turn the Earth; the 24-hour dial; the world map of time zones; latitude and date; the sinking Sun and the three twilights; a Foucault pendulum at any latitude).

`rain` ("Where does rain come from?") in numbers: 6 + 7 + 9 steps, 3 + 5 + 5 quiz questions, 9 figures, 23 Glossary terms, 50 Sources, eight Simulations (fill the cloud until it rains; evaporation by temperature; rain, snow or hail by the temperature at the ground and the kind of cloud; mountains, wind and the rain shadow; a sealed jar of air cooled to its dew point; lifted air and the height of the cloud base; the size, shape and fall speed of a drop; rain gauge and radar by rain rate).

## Layout

```
index.html, topic.html     the two pages
catalogue.js               25 categories and their topics
core/                      renderer and Level API, the two pages, content loader, narration, quiz, reader, search, figures
styles/                    the render style of each level (toon with outlines; matte; PBR with bloom)
assets/shared|l1|l2|l3/    Assets: procedural models, one implementation per level
topics/<id>/               topic.js (structure), l1.js l2.js l3.js (scenes), figures/, sources.json, media/ (level 3 only)
content/<lang>/            every reader-facing text, by key; English is the source
audio/                     Recordings of the Narration (none yet: the Browser voice reads)
fonts/, vendor/            vendored OFL fonts and Three.js 0.187.0, with their licences and origins
tools/                     serve, shots, figure-shots, check, i18n, search
```

Scene code contains no reader-facing prose, only content keys. A scene file of level *n* may import only from `assets/l<n>/`, `assets/shared/`, `core/` and `three` (ADR 0002: the levels share no look and no scene).

## Tools

| Command | What it does |
|---|---|
| `node tools/serve.mjs [port]` | static server |
| `node tools/shots.mjs <topic-id>` | a screenshot of every step of every level, and a check that the console stayed clean, no request failed and none went to another host. Options: `--levels=1,3 --steps=spin,clock --lang=en,sk,de --mobile --size=1600x900 --quiz --article --deep --live --wait=800 --out=dir` |
| `node tools/shots.mjs index [--sections --query=sun]` | the catalogue page in its three themes; `--sections` also scrolls through levels, categories, footer and a search |
| `node tools/figure-shots.mjs <topic-id>` | every figure of the Deep dive, clipped; `--mobile`, `--lang=…`, `--long` (labels 40 % longer: the room a translation needs) |
| `node tools/check.mjs` | content and structure of the whole site; exit code 1 on any error. `--lang=sk`, `--topic=<id>`, `--quiet`, `--verbose` |
| `node tools/i18n.mjs …` | the translation workflow, see below |
| `node tools/search.mjs` | rebuilds `content/<lang>/search.json` |
| `node tools/cards.mjs` | renders the pictures of the three level cards of the catalogue into `core/cards/` |

The screenshot tools drive the Chrome or Edge installed on the machine over the DevTools protocol (set `BROWSER` to another executable if needed), start their own server on a free port and stop it again. Pictures go to `shots/<target>/<lang>/<size>/`, which is not committed. **Screenshots are there to be looked at**; a clean console only proves that nothing crashed.

There are no unit tests. A change is verified by `check`, by screenshots someone has looked at (desktop and phone, every language that the change touches), and, for anything that moves, by opening the page without `shot=1` (`--live`).

## Translations

English (`content/en/`) is the Source language. A Translation is a directory with the same files; at run time each file is merged over the English one key by key. `lang.json` alone is not merged: it holds the language's own locale, fonts, voices, speaking rates, pronunciation rules for the Browser voice, and typography.

```bash
node tools/i18n.mjs status                                   # per file: translated, missing, stale, safeguard
node tools/i18n.mjs export sk topics/day-and-night.json --out=job.json      # missing and stale keys (--all: every key)
node tools/i18n.mjs import sk topics/day-and-night.json result.json         # { "entries": [{ "key", "text" }] }
```

`export` gives the translator each key with its English text and a line of context (who reads it, where it appears) and a brief. `import` refuses, one by one, texts whose placeholders, plural forms, markup ids or line breaks differ from the English, and remembers in `content/<lang>/.i18n.json` which English text each key was translated from. When the English changes later, the key is **stale** until it is translated again.

### The safeguard

Nobody proofreads a translation by reading it, so every translated file goes through a back-translation before it is published:

```bash
node tools/i18n.mjs back sk topics/day-and-night.json --out=back-job.json   # the translation only, no English
#   … an independent translator who has never seen the English turns it back into English → back-result.json
node tools/i18n.mjs compare sk topics/day-and-night.json back-result.json --out=compare.json
#   … a reviewer reads original and back-translation side by side → findings.json
node tools/i18n.mjs record sk topics/day-and-night.json findings.json --apply
```

`findings.json` is `{ "findings": [{ "key", "problem", "fix" }] }`, an empty list when nothing was found; `fix` is the complete corrected text of the key. `record` writes `content/<lang>/<file>.safeguard.json` next to the translation: date, method, the findings with their fixes, and a fingerprint of every text that was covered. Its status is `passed` only when every fix is in the translation; a text edited afterwards makes the record **outdated** for that key. For the file of a Complete topic, a missing, open or outdated record is an error in `check`.

How it was done for Slovak and German (2026-12-03): three translators per language worked from an agreed vocabulary (terms, names of the levels, form of address per level, number formats); six fresh instances that had never seen the English translated everything back and listed what struck them as native readers; six reviewers compared all 695 pairs per language and examined those remarks. Result: 14 corrections in Slovak, 15 in German, and three corrections of the English itself, all recorded in the safeguard files.

The topic `rain` went the same way on 2026-12-04 (473 keys of the topic file, 69 new keys of the Glossary, the topic's line in the catalogue and the reworded `catalogue.growing`): three translators, three back-translators and three reviewers per language. Result: 20 corrections in the Slovak topic file and 3 in the Glossary, 24 and 2 in German, and twelve corrections of the English (eight found by the translators before the import, four by the reviewers). `record` replaces the whole record of a file, so the findings of 2026-12-03 for `ui.json`, `catalogue.json` and `glossary.json` were carried over into the new records, marked with their date.

### Adding a language

1. An entry in `content/languages.json` and a directory `content/<code>/` with `lang.json` (copy another language's and adapt: locale, voices, fonts and subsets that cover the script, pronunciation, typography).
2. Translate `ui.json`, `catalogue.json`, `glossary.json` and the topic files with `export` / `import`.
3. Run the safeguard for each file, then `node tools/search.mjs` and `node tools/check.mjs`.
4. Take screenshots in that language (steps, figures, catalogue; desktop and phone) and look for clipped Labels, wrapped buttons and missing glyphs.

No code changes. If the language needs a script that the vendored fonts lack, add a font to `fonts/` and `fonts/fonts.json` first.

## Adding a topic

`topics/<id>/` (topic.js, three scene files, figures, sources.json), `content/en/topics/<id>.json`, an entry in `catalogue.js` and titles in `content/en/catalogue.json`. Build the three levels as three different storyboards; reuse Assets of the same level, never across levels. When everything of section 8 of the proposal is there and `node tools/check.mjs --topic=<id>` passes, set `complete: true` in `catalogue.js`, translate, run the safeguard, rebuild the search index. `CLAUDE.md` describes the Level API, the Asset conventions and the pitfalls.

## Third-party files

Everything that was not written for this project is listed with origin, author, licence and retrieval date:

- `vendor/credits.json`: Three.js 0.187.0 (MIT), the module build and the add-ons in use, copied unchanged from the npm package.
- `fonts/fonts.json`: Baloo 2, Nunito, Inter, Source Serif 4 and Fraunces (SIL Open Font License 1.1), variable fonts copied unchanged from the `@fontsource-variable` npm packages; subsets latin, latin-ext and, for Inter and Source Serif 4, greek.
- `topics/day-and-night/media/credits.json`: NASA imagery in the public domain, used at level 3 only: Blue Marble Next Generation (day), Black Marble 2016 (night lights), Blue Marble clouds, and a Moon map; resized and re-encoded, 2.7 MB in all. The reader's Sources view shows the credit lines.
- `topics/rain/media/credits.json`: the same NASA Earth maps (day in 2k and 4k, night lights in 2k, clouds), copied unchanged from `day-and-night` because a topic reads media only from its own directory; 2.1 MB.

Levels 1 and 2 are entirely procedural.

## Accessibility and devices

Keyboard: everything is reachable, steps change with the arrow keys, `Esc` closes what is open; focus is kept or moved to the new heading; step changes are announced in a live region; every step and every figure has an alt text; text and control colours were checked against WCAG AA contrast. "Reduce motion" removes interface transitions and calms scene animation. On weak devices (measured frame time, or `fx=low`) level 3 drops bloom and the 4K textures. Without WebGL the catalogue shows a static picture in place of the live scene, and a topic page shows a plain message with the way back instead of staying blank (a topic cannot be read without its scene yet).

Narration uses a Recording when one exists for exactly the text shown, and otherwise the browser's own speech synthesis in the language of the page, preferring a voice installed on the device.

## Status

Done: foundation, two Complete topics at three levels (`day-and-night`, the pilot, and `rain`), English, Slovak and German with the safeguard, the catalogue page with search. Known gaps and rough edges are listed in the hand-over report of the build; the next phases of the proposal are Recordings, a Glossary page, and the remaining topics.
