# CLAUDE.md

Guidance for working in this repository. **Why?** is an interactive 3D encyclopedia for children, teenagers and adults: Three.js as plain ES modules, static files only, no build step, no `package.json`, no server code, no third-party requests at run time. English is the source language; every reader-facing text lives in `content/<lang>/` and is addressed by a stable key.

Use the vocabulary of `CONTEXT.md` (Level, Category, Topic, Step, Label, Simulation, Deep dive, Parent guide, Quiz, Glossary, Sources, Narration, Recording, Browser voice, Asset, Source language, Translation, Complete topic, Related topics) in code, file names, comments and commit messages. `docs/proposal/why-v2-proposal.md` is the product brief; `docs/adr/` holds the three decisions that are hard to reverse. All code, comments and identifiers are in English.

## Commands

```bash
node tools/serve.mjs [port]                 # static server, http://localhost:8123 (file:// does not work: ES modules)
node tools/shots.mjs <topic-id>             # screenshots of every step of every level into shots/ + console check
node tools/shots.mjs <topic-id> --levels=3 --steps=daylight,proof --lang=en,sk,de --mobile --size=1600x900 --quiz --article --deep --live --wait=800 --out=dir
node tools/shots.mjs index --levels=1,2,3 [--sections --query=sun]   # the catalogue page in its three themes; --sections scrolls through it
node tools/figure-shots.mjs <topic-id> [--lang=en,sk] [--only=top-view] [--mobile] [--long]   # every Deep dive figure, clipped
node tools/check.mjs [--lang=sk] [--topic=<id>] [--quiet]   # content and structure checks; must pass before a topic is called complete
node tools/i18n.mjs status | export | import | back | compare | record   # translation workflow and safeguard (README, "Translations")
node tools/search.mjs                       # rebuilds content/<lang>/search.json; run it after any change of titles, steps or terms
node tools/cards.mjs                        # pictures of the three level cards of the catalogue (core/cards/); run it after the look of a level changes
```

There are no unit tests and no linter. Verification = `check` passes + screenshots that somebody has **looked at** + a clean console. Screenshots land in `shots/<target>/<lang>/<size>/` (not committed). `shots.mjs` drives the Chrome or Edge installed on the machine over the DevTools protocol (no dependencies), starts its own server on a free port, and exits non-zero on any console error or warning, failed request or request to another host. A page reports that it is ready with `document.documentElement.dataset.ready = '1'`. `shot=1` in the address disables transitions and the loading veil, so changes to transitions and loading must also be checked with `--live`.

Address of one step: `topic.html?t=day-and-night&level=2&step=spin&lang=sk` (`step=3` = the third step, `step=quiz&q=2` = second quiz question, `view=article` opens the article, `deep=1` opens the per-step Deep dive, `fx=low` forces the weak-device path). Browser storage: one key, `why:v2` (`core/prefs.js`).

## Layout

```
index.html, topic.html        the two pages; both only load a module from core/
catalogue.js                  25 categories and their topics (id, emoji, accent, complete)
core/                         stage.js (renderer, camera, level API), topic-page.js + ui.css, catalogue-page.js + catalogue.css,
                              content.js (loader, placeholders, plurals, fonts, typography), narration.js, quiz.js, reader.js (article,
                              glossary pop-over, sources, related topics), search.js, figures.js, markup.js, places.js, prefs.js,
                              fingerprint.js, dom.js
styles/l1.js l2.js l3.js      render style of each level: palette, material factory, environments, tone mapping, render()
styles/environment.js         sky dome, lights, fog and shadows shared by the styles
assets/shared/                look-neutral helpers: util.js, shapes.js, landmass.js
assets/l1/ l2/ l3/            Assets, one implementation per level (ADR 0002)
topics/<id>/topic.js          language-neutral data: category, accent, related, glossary ids, figure ids, step order, quiz answers
topics/<id>/l1.js l2.js l3.js scene builder of each level (may be split into parts: l2-model.js …), loaded when the level is shown
topics/<id>/figures/<fig>.js  SVG figures of the Deep dive
topics/<id>/sources.json      references;  topics/<id>/media/ + credits.json  third-party files of level 3
content/languages.json        the languages offered
content/<lang>/               lang.json, ui.json, catalogue.json, glossary.json, topics/<id>.json, search.json (generated);
                              translations also .i18n.json (which English text each key was translated from) and *.safeguard.json
audio/<lang>/<id>/            Recordings + manifest.json;  audio/index.json lists which exist
fonts/ + fonts.json           vendored OFL fonts;  vendor/three/  vendored Three.js 0.187.0;  vendor/credits.json
tools/                        serve, shots, figure-shots, check, i18n, search (+ lib/)
```

**Import rule (checked by `tools/check.mjs`):** a scene file `topics/<id>/l<n>*.js` and an Asset in `assets/l<n>/` may import only from `assets/l<n>/` of the same level, from `assets/shared/`, from `core/` and from `three`. Never across levels, never from `styles/`.

## The three levels

The levels of a topic are three different stories with different scenes and Assets, never one scene restyled.

| | Level 1, ages 3–6 | Level 2, ages 7–15 | Level 3, 16 and up |
|---|---|---|---|
| Character | living picture book | illustrated textbook | cinematic, physically right |
| Style | `MeshToonMaterial`, three soft tones, violet shadows, coloured outlines of constant pixel width (added after the build), fov 38 | matte `MeshStandardMaterial`, soft light, no outlines, fov 36 | PBR with procedural grain, environment map, bloom, ACES, grade and vignette (skipped when `L.stage.lowFx`), fov 34 |
| Environments (`L.env(name)`) | `day`, `dusk`, `night`, `space` | `lab` (light studio), `dim` (dark studio lit by the exhibit's lamp), `day` | `space`, `hall` (dark exhibition hall), `dusk`, `day` (clear afternoon with haze, for landscapes measured in kilometres), `overcast` (grey light under rain cloud) |
| Scene | characters with faces (`assets/l1/face.js`), analogy and motion, almost no Labels | a clean model on a white stand, didactic colours, many Labels | real imagery and numbers, Labels with a second line |
| Interface | Baloo 2, cream, big round buttons | Nunito, white, calm | Inter, dark glass |
| Texts | two or three short sentences, spoken to a child | about four sentences for ages 8–11 | a dense paragraph with numbers and mechanism |
| Deep dive | Parent guide | lower-secondary material | derivations, history, open questions, citations |
| Quiz | 2–3 `tap` questions answered in the picture | 4–5 `choice` questions | 5 questions incl. one `estimate` and one "what if" |

Level 1 and 2 graphics are procedural. Photographs and other third-party media are allowed only at level 3, only public domain or CC0, at most about 5 MB per topic, each file recorded in `topics/<id>/media/credits.json`. `L.media(file)` reads only from the topic's own `media/`, so a topic that shows the photographic Earth carries its own copies of the maps and its own `credits.json` (`earthMedia(L, { moon: false, sharpNight: false })` in `assets/l3/earth.js` leaves out the Moon map and the 4k night map; `rain` does that).

## Scene files

```js
export default function build(L) {            // may be async
  …build everything once…
  return {
    steps: [{ id: 'spin', cam: { pos: [x, y, z], look: [x, y, z], narrow: { pos, look } }, enter() { … } }, …],
    quiz: { '<question-id>': { cam, enter(), targets: { '<target-id>': { anchor, r } }, onAnswer(id, right) } },   // level 1 tap questions
    quizScene: { cam, enter() },                // what the scene shows during the other quiz questions and the summary
  };
}
```

- The order of steps is data in `topic.js`; the scene supplies each step's camera and state by `id`.
- **`enter()` must set the complete state of the scene.** A reader can land on any step from a link or jump from any other step. Write one `state({ … })` function with defaults for everything and call it from every step.
- No reader-facing prose in scene code: only keys. `L.label(anchor, 'key')` reads `levels.<n>.labels.<key>`, `L.t('key', params)` reads `levels.<n>.strings.<key>`; control and readout specs name string keys. Every key used must exist in `content/en/topics/<id>.json`.
- Several places in one level: `placeSwitcher(L)` from `core/places.js` (`places.add(name, group)`, `places.show(name, fn)`); changing place is a cut.
- `cam.narrow` overrides the camera on portrait and narrow screens, where the scene sits above the text. The camera is centred in the part of the screen the panel leaves free and pulled back by `stage.fit` when that part is small; still, frame generously.
- Units, positions and scale are stated in the header comment of every Asset file.

### Level API (`L`, created in `core/stage.js`)

| | |
|---|---|
| `L.level`, `L.scene`, `L.camera`, `L.controls`, `L.renderer`, `L.stage`, `L.THREE` | basics. `L.stage.lowFx` = weak device, `L.stage.shot` = screenshot mode, `L.stage.portrait` |
| `L.time`, `L.motion` | seconds since the level started; multiply every animation amplitude by `L.motion` (0.3 under "reduce motion") |
| `L.instant` | true while a step is entered without animation (first load, cuts, screenshots): tweens then jump to their end |
| `L.talking`, `L.talk` | the Narration is speaking; momentary loudness 0…1 (level 1 mouths) |
| `L.pointer` | pointer over the scene in −1…1, or null |
| `L.mat(name, opts)` | material by meaning; the level's style decides the look. Names: see `PAL` in `styles/l<n>.js`. opts: `color, map, opacity, emissive, emissiveIntensity, side` (+ `outline: false`, `edge` at level 1; `rough, metal` at 2 and 3; `rep, bump, power` at 3). `glow` is unlit |
| `L.anim(obj, (t, dt) => …)` | permanent animation of an Asset; runs only while `obj` is visible |
| `L.loop((t, dt) => …)`, `L.after(sec, fn)` | for the current step only; `t` counts from entering the step |
| `L.tween(target, { prop: value }, { dur, ease, delay, onUpdate, onDone })`, `L.ramp(fn, dur, ease)`, `L.move(obj, pos, dur)` | eases: `linear, inOut, out, in, back` |
| `L.show(obj)`, `L.hide(obj)`, `L.toggle(obj, on)`, `L.only(all, …shown)` | appear and disappear by growing; idempotent |
| `L.cut(fn)` | fade out, run `fn` in instant mode, fade in |
| `L.goCam(cam, dur)` | the page calls it for each step; call it yourself for camera moves inside a step |
| `L.label(anchor, key, { dx, dy, occluder: { obj, r }, params })` | a Label; `anchor` = Object3D, Vector3, `[x, y, z]` or a function returning a Vector3. Returns `{ show(params?), hide(), set(params) }`. All Labels hide on every step change: show the ones a step needs in `enter()`. A line break in the text makes a smaller second line |
| `L.hotspot(anchor, { r, name, onPick })` | a tap target over the scene (a real button). The quiz creates them from `targets` |
| `L.control(spec)` | Simulation control in the panel; create it in `enter()`. `{ id, kind: 'range', label, min, max, step, value, show: (v) => text, onInput: (v) => … }`, `{ kind: 'choice', label, value, options: [{ value, label }] }`, `{ kind: 'button' | 'toggle', label, icon }`. Returns `{ value, set(v) }` |
| `L.readout({ label })` → `{ set(text) }`, `L.widget(element)` | a labelled value and a custom element (for example an SVG chart) in the panel |
| `L.t(key, params)`, `L.num(x, digits)`, `L.clock(hours)`, `L.dayName(dayOfYear)`, `L.media(file)` | string by key; number, time of day ("14:30") and date ("21 June") in the language's format; URL of a file in the topic's `media/` |
| `L.env(name, { …overrides, dur })`, `L.envSet(values)`, `L.envState`, `L.sunFrom(x, y, z, dur)`, `L.sunDir`, `L.shadowCenter`, `L.shadowSize`, `L.lights` | sky, light, fog, shadows (`styles/environment.js`). `duskSky(elevation)` gives the values of a real sky for a Sun height in degrees |

### Assets

- Signature `thing(L, opts)` → `THREE.Group` with a name. One file may hold several related Assets.
- Materials only through `L.mat(name, { … })`; shades through `tone(colour, { l: -.07 })`. A `ShaderMaterial` of your own only for light phenomena and special surfaces (sky, glow, a planet's day and night).
- Share geometry through `cached(key, make)` and the primitives of `assets/shared/shapes.js` (`ball, rbox, rcyl, capsule, lathe, mesh, group, anchor`). **Never transform a cached geometry; clone it first.**
- Anchors for Labels and cameras as properties (`.top`, `.at = { name: Object3D }`) on the moving parts.
- State through idempotent methods, where sensible with a 0…1 parameter (`.setLit(on)`, `.open(k)`), so that `enter()` can set any step at once.
- An Asset animates itself with `L.anim`; expose live parameters as properties (`.speed`, `.angle`).
- Level 3 must be right (sizes, ratios, physics); level 1 may exaggerate a shape, never a fact.

What exists (the header comment of each file gives units, origin and options):

| | Files and what they export |
|---|---|
| `assets/l1/` | `face.js` (`face`), `home.js` (`island, flowers, bush, tree, house, child, cloud, stars`), `sky-friends.js` (`sun, moon, earth, dayNightBadge`), `water-friends.js` (`drop` with a face and a bow, `cloudFriend` that fills and darkens, `twinkles, droplets, rainfall`), `seaside.js` (`seaside`: sea, beach, hill, stream and river on one island; `posies, bendyArrow`) |
| `assets/l2/` | `tellurion.js`, `tellurion-marks.js`, `worldmap.js`, `garden.js`, `garden-sun.js` (day and night); `weather.js` (`cloud, vapour, rain, flowArrow, airStream, magnifier, softShadow`), `water-cycle.js` (`landBlock`: a cut block of country from the sea to the land behind the mountains, with soil, rock and groundwater on the cut face; `cottage, lighthouse, sailboat, drawWell`, and `SIZE, coastX, ridgeX`), `sky-column.js` (`airColumn` with a height staff, `thermal, dropletView, cutCloud` with `RAIN_CLOUD` and `THUNDER_CLOUD`, `precipitation, hailRide, hailSection`) |
| `assets/l3/` | `earth.js` (`earthMedia, earth, moon, tide`), `sky.js`, `solar.js`, `lines.js`, `ground.js`, `ground-sky.js`, `ground-pendulum.js`; `weather-clouds.js` (volumetric clouds: a signed distance field baked on the CPU into a `Data3DTexture` and ray-marched; `cumulusField, cumulonimbusField, layerField, cloud`), `weather-land.js` (`landscape` from `plainsHeight` / `ridgeHeight`, `heightScale, flowArrow, curve, meadow, textSprite`), `weather-radar.js` (`rainGauge, rainStreaks, radarScan` and the Marshall–Palmer functions `mpSlope, dbzOf, shareAbove, dbzColour`), `micro-physics.js` (functions only: `saturationPressure, saturationPressureIce, vapourDensity, vapourPressure, dewPoint, sealedAir, terminalVelocity, shapeCoefficients, shapeRadius` …; the formulas and their sources are in its header), `drop.js` (`water()` and `wet()` materials, `thinFilm, fallingDrop, airflow, droplets, breakup`), `micro-air.js` (`vapour, aerosol, iceCrystal, motes`), `micro-bench.js` (`scaleBar, vessel, benchFloor, bokeh`) |

### Things learned the hard way

- Lathe profiles run bottom to top, or the normals point inwards.
- At level 1 an `InstancedMesh` instance that should be invisible needs scale exactly 0; outlines have a minimum width in pixels.
- `material.clone()` loses the outline at level 1; ask `L.mat` for a different material instead. Materials are cached and shared: never mutate one to change a single object (swap two meshes instead, as the house windows do).
- With a `map`, levels 1 and 2 ignore `color` for the fill, but pass the base colour anyway: the outline is derived from it.
- Something transparent in front of a face needs `depthWrite: false`.
- Glowing lines at level 3 bloom: keep their brightness near 1.
- Periodic events inside a step are measured from the step's entry (`L.loop`), not from `L.time`.
- `parent.add(child)` returns the parent. `-(x) ** 2` is a syntax error.
- Text never goes into a texture or a canvas except through content keys and the language's font (`fontReady`, `fontFamily` in `core/content.js`).
- Longitude and latitude on a sphere: `latLon(lat, lon, r)` in `assets/shared/util.js` (longitude 0 at +X, east towards −Z, matching an equirectangular texture on `THREE.SphereGeometry`).
- Numerals and units drawn into a canvas (`textSprite`, `scaleBar`) need the level's font first: `await fontReady('l3', 600)` in the builder, or the first frame shows a fallback font.
- `L.stage.portrait` is also true in a wide window whose free part (between panel and Simulation dock) is taller than wide, for example at 1280 × 800 with a docked Simulation; choose the framing from the free part, not from the window (`topics/rain/l2-view.js`).
- Clear water at level 3 is `water()` / `wet()` of `assets/l3/drop.js` (transmission is expensive: keep such objects few; `wet(L, mesh, pair)` swaps in a cheap stand-in while `L.stage.lowFx` is true). Volumetric clouds are baked once per shape; bake in the builder, never in `enter()`.
- A scene whose things differ in size by orders of magnitude (cloud droplet 20 µm, raindrop 2 mm) shows a scale bar (`scaleBar`) and says in the step text when sizes or times are not to scale.
- `check` cannot follow a content key that is computed at run time (`f.text(x, y, 'row' + i)`): it warns, and the keys must be looked at by hand.

## The two pages

**Topic page** (`core/topic-page.js`, `core/ui.css`). The scene fills the window; the text panel sits on the left. The layouts are chosen by media queries that must stay in step between the CSS and the script:
- *wide* (`WIDE`: at least 1180 × 560, landscape): at levels 2 and 3 the Simulation controls leave the panel and dock as a card on the right (`aside.sim-dock`, `--dock-w`), so they never hide below the text; the camera is centred in what panel and dock leave free (`stage.onFree`). Between 1180 and 1339 px the step buttons between the two cards are compact and "Next" shows only its arrow (`body.sim-docked`).
- *small window on its side* (721–1040 px wide, landscape, taller than 500 px): the same side-by-side layout with a narrower panel, level tabs as numbers and compact step buttons.
- *stacked* (`STACKED`: at most 720 px wide, or portrait): the scene on top, the panel below it, the step bar at the bottom edge. The panel scrolls; a fade at its lower edge (`.more-below`) says there is more.
- *short landscape* (a phone on its side, `max-height: 500px`): panel beside the scene, everything smaller. The block at the end of `ui.css` undoes the stacked rules; `STACKED` in the script excludes this case in the same way.

Theme colours are CSS variables set per level on `body[data-level]`; besides the obvious ones: `--line` (edges of form controls, 3:1 against the panel), `--term` (glossary underline), `--star-edge`, `--focus` and `--focus-halo` (the two-tone focus ring). Things the page offers other modules: `page.keepFocus(was, heading)` (focus survives re-rendering, otherwise it goes to the heading), `page.announce(text)` (the polite live region), `page.atQuestion(i)` (the quiz question in the address, `q=N`). DOM order is reading order: skip link, bar, settings, panel, stage, dock, step bar.

**Catalogue page** (`index.html`, `core/catalogue-page.js`, `core/catalogue.css`). The page opens with the 25 categories from `catalogue.js` and their topics (no topic is open or featured on load); the level cards follow below. With `hero=1` in the address a hero is put on top that shows the first step of the first Complete topic at the chosen level, drawn live by a `Stage` (built only when visible, resting while scrolled away, a static panel without WebGL): `tools/cards.mjs` takes the level-card pictures from it; search over `content/<lang>/search.json` (`core/search.js`: diacritics-insensitive, topics, step titles and Glossary terms). A topic that is not complete shows "coming soon" and is not a link. The line under "Categories" (`catalogue.growing` in `ui.json`) takes `{n}`, the number of Complete topics counted from `catalogue.js`, as a plural; nothing in the texts needs editing when a topic is completed.

## Content

`content/en/` is the source. A translation directory has the same files; at run time each is merged over the English file key by key, so a missing key shows English (and `check` reports it). `lang.json` is the exception: it stands alone in every language and nothing is inherited from English.

- `lang.json`: `name`, `locale` (number and date format), `voices` (BCP 47 prefixes for the Browser voice), `fonts` (family per role: `l1`, `l2`, `l3`, `reading`, `brand`), `subsets` (of `fonts/fonts.json`), `narration.rate` per level, `pronunciation` (regular expression → spoken words), `typography.keepWithNext` (short words that must not end a line, e.g. Slovak one-letter prepositions; the core binds them to the next word when texts are loaded, so translators do not type those no-break spaces).
- `ui.json`: interface texts, `ui('quiz.next')`. `catalogue.json`: category names and blurbs, topic titles. `glossary.json`: `terms.<id> = { term, l2, l3 }`.
- `topics/<id>.json`: `title`, `short`, `levels.<n>.steps.<step-id> = { title, text, alt, deep, say? }`, `levels.<n>.labels`, `levels.<n>.strings`, `levels.<n>.article = { title, lead, body }`, `levels.<n>.quiz.<question-id>`, `figures.<figure-id> = { caption, alt, …texts }`.
- Placeholders and plurals: `"{city} · {time}"`, `"{n, plural, one {# hour} few {…} other {# hours}}"` (`format()` in `core/content.js`, `Intl.PluralRules`). Numbers through `num()`. Never build a sentence by concatenation.
- Long texts (Deep dive, article) use the small markup of `core/markup.js`: blank line = new block, `## Heading`, `### Sub-heading`, `- item`, `1. item`, `> call-out`, `= formula`, `| a | b |` table, `**strong**`, `*emphasis*`, `[[term-id|shown text]]`, `{{fig:figure-id}}` on its own line, `[^source-id]`.
- Which quiz answer is right is in `topic.js`, never in a content file.
- Sentences are split with `Intl.Segmenter`; never assume words are separated by spaces, never size anything by character count.
- Typography lives in the texts: a no-break space (U+00A0) between a number and its unit and inside dates and eras ("29.\u00a0Juni", "pred\u00a0n.\u00a0l."), a word joiner (U+2060) after the hyphen of "16-krát" / "366-mal" so that the number stays with its word. Labels additionally keep "number unit" and "° N" together (`bindUnits` in `core/stage.js`). The vendored font subsets have no glyph for U+2011, superscripts, subscripts, ≈ or →: those fall back to a system font (`check` warns).
- After editing an English text, the translations of that key are *stale* until they are imported again; after editing any translated text its safeguard record is *outdated* until the safeguard is run again for it. `node tools/i18n.mjs status` shows both, `check` fails on them for a Complete topic.

### Translations and the safeguard

`node tools/i18n.mjs`: `export <lang> <file>` writes a job (key, context, English) for the translator; `import` validates each text (placeholders, plural categories of the language, markup ids, line breaks) and records the English fingerprint in `.i18n.json`; `back` writes a job **without English** for an independent back-translator; `compare` pairs the original with the back-translation; `record … --apply` writes the corrections and the record `content/<lang>/<file>.safeguard.json` (`status: passed` only when every finding is fixed; it stores a fingerprint of every translated text, so later edits show as outdated). The back-translator must be a fresh instance that has not seen the English and is told not to look for it; the comparison reviewer sees both. A missing or outdated record of a topic file is an error in `check`. Details and the exact file formats: README, "Translations".

### Figures

`topics/<id>/figures/<figure-id>.js` exports `default function draw(f)` and returns SVG markup with a `viewBox`. `f.text(x, y, 'key', { anchor, size, weight, fill, width, valign, halo })` draws a text from `figures.<figure-id>.<key>` (wrapped by measuring in the real font), `f.t(key, params)` returns the string, `f.measure(key, opts)` its size, `f.svg(w, h, body)` wraps the result, `f.id(name)` gives a document-unique id (gradients, clips), `f.line`, `f.arrow(x1, y1, x2, y2, opts)`, `f.arcArrow(cx, cy, r, a0, a1, opts)`, `f.head(x, y, angle)`, `f.arc(cx, cy, r, a0, a1)`, `f.sector(cx, cy, r, a0, a1, r0)`, `f.polar(cx, cy, r, a)`, `f.num()`; texts take `rotate` and `opacity`. A figure is narrow on a phone (the panel is about 350 px wide): keep text at 13 px or more in a 440 px wide drawing, and look at `node tools/figure-shots.mjs <topic> --mobile` and `--long` (labels 40 % longer, the room translations need). Colours are the theme's CSS variables in `f.c`: `ink, muted, line, paper, sun, day, night, earth, land, accent, warm, cool, good`; a figure appears in a light theme (levels 1 and 2) and in a dark one (level 3), so never hard-code ink or paper.

### Narration and Recordings

`core/narration.js`: a Recording whose stored fingerprint equals the fingerprint of the exact text shown is played; otherwise the Browser voice reads sentence by sentence. A voice installed on the device is preferred: an online voice (`localService === false`) sends the text to its maker, so it is used only when the device has no voice of the language or the reader picks it in the settings. Slots: `l<level>-<step-id>` (text = `spokenStepText()` in `core/fingerprint.js`), `l1-quiz-<question-id>` and `…-right` / `…-wrong`. `audio/<lang>/<topic-id>/manifest.json` = `{ recordings: { '<slot>': { file, fingerprint, voice: 'human' | 'generated', sentences?: [start times] } } }`, and `audio/index.json` lists the topics that have a manifest per language (so that a missing manifest is never requested). A Recording made from an older text is stale: the page falls back to the Browser voice and `check` reports it.

## Adding things

- **A language:** an entry in `content/languages.json`, a directory `content/<code>/` with `lang.json` and translated files (`node tools/i18n.mjs`), then the translation safeguard, `node tools/search.mjs` and screenshots in that language (steps, figures, catalogue; desktop and phone). Agree a vocabulary first (terms of the Glossary, names of the levels, form of address per level, number format) and give it to every translator. No code changes.
- **A topic:** `topics/<id>/` (topic.js, three scene files, figures, sources), `content/en/topics/<id>.json`, an entry in `catalogue.js` and `content/en/catalogue.json`; when it is a Complete topic (proposal, section 8) set `complete: true` and give it an `accent`. The two Complete topics, `day-and-night` and `rain`, are the models: read one of them at the level you are building before you start.
- After a change in `core/`, `styles/` or `assets/shared/`, or in an Asset that another topic uses, take screenshots of all levels of every Complete topic again; after a change of any text, run `node tools/search.mjs` and `node tools/check.mjs`.
