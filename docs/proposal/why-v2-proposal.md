# Why? version 2: implementation proposal

This document is the brief for the agent that will build version 2 of **Why?**, an interactive 3D encyclopedia. It records what the owner decided in a design interview on 2026-12-03. Read it together with:

- `CONTEXT.md` (repository root): the vocabulary. Use these terms, and only these, in code, file names, comments and commit messages.
- `docs/adr/0001` to `0003`: the three decisions that are hard to reverse, with the alternatives that were rejected.

Wording in this document: **must** marks an owner decision. **Suggested** marks a design worked out to satisfy those decisions; you may change a suggested design if you find a better one, as long as every "must" still holds. Section 11 lists design details the owner approved after the interview.

## 1. What version 1 is

Version 1 lives in this repository. It is a Slovak-language site called "Prečo?" built with Three.js as plain ES modules, with no build step and no `package.json`. It has 27 complete topics out of a planned 250, one translation (English), and three render styles (toon picture book, matte illustrated textbook, cinematic PBR). All graphics are procedural. `CLAUDE.md` and `kit/README.md` describe it fully.

The owner likes it as a skeleton and wants a much broader product.

## 2. What version 2 is

| | Version 1 | Version 2 |
|---|---|---|
| Source language | Slovak, texts inside scene code | English, texts in content files addressed by stable keys (ADR 0001) |
| Translations | one, keyed by Slovak sentence | any number, LLM-produced, no human review |
| Narration | browser voice only | recordings with browser voice as fallback |
| "More detail" | shows extra labels, expands cards | Deep dive: substantial reading for every level |
| Levels | same object rendered three ways | three different stories, scenes and asset sets |
| Level 3 | accurate and dark | written for adults: mechanism, history, relevance, simulations |
| Assets | one file per subject, branching on level | one directory per level (ADR 0002) |
| Catalogue | 4 areas, 25 categories, 250 topics | 25 categories, topics revised for a worldwide audience |
| Learning features | none | quiz, glossary, sources, search, related topics, accessibility |
| Code base | this repository | new repository, built from scratch (ADR 0003) |

**Must not change:** static files only, no build step, no server, no accounts. The site runs directly from source on any static host. Node scripts in `tools/` may generate and check files, and what they generate is committed.

## 3. Audience and levels

| Level | Audience | Character |
|---|---|---|
| 1 | Ages 3–6, pre-readers, with a parent | Playful picture book. Explains by analogy and motion, almost no labels, everything narrated. Its deep dive is the Parent guide. |
| 2 | Ages 7–15 | Illustrated textbook. Steps are written for ages 8–11; the deep dive carries lower-secondary school material for ages 13–15. |
| 3 | Ages 16 and up | For adults without compromise. Realistic, quantitative, and interesting to someone who already knows the school answer. |

The three levels of a topic **must** differ fundamentally: a different storyboard, different scenes, different assets. Level 3 is not level 2 with more numbers. Example for "Why does our heart beat?": level 1 a child's chest and a squeezed ball; level 2 the four chambers and the two circuits; level 3 electrophysiology, pressure–volume work and what fails in a heart attack.

Version 1's visual language for the three levels (see "Vizuálny jazyk" in `CLAUDE.md`) is a good starting point for the look of each level.

### Level 3 requirements

Every level 3 **must** contain:

1. the mechanism with numbers and at least one relationship or model;
2. the history of the discovery, including the mistakes that came before it;
3. practical relevance (medicine, engineering, money, risk);
4. at least one Simulation (section 4.3).

Where the topic allows: real data and imagery (measurements, microscopy, probe images). Open questions and current research belong in the level 3 deep dive.

## 4. Features

### 4.1 Topic page

A topic page shows one level at a time. A level consists of:

- **Steps**: title, short text, one state of the 3D scene, optional Labels. Step counts as in version 1: level 1 about 5–6, level 2 about 6–7, level 3 about 7–9. Entering a step must set the complete scene state, because a reader can land on any step from a link.
- **Deep dive** (4.2), **Quiz** (4.4), **Sources** (4.6), **Related topics** (4.7).
- **Narration** controls (4.8), language switch, level switch.

Labels in the scene keep their own on/off switch. They are no longer tied to the deep dive.

### 4.2 Deep dive

Replaces version 1's "Detailnejšie". It **must** teach substantially more than the steps and give the reader real text to read. It has two parts:

- **Per step:** 2–4 paragraphs that expand the step's short text.
- **Per level:** an article on the topic, readable without the 3D scene: how we found out, connections to other topics, common misconceptions, things to try.

Deep dive content does not have to be reflected in the animation.

At level 1 the deep dive is the **Parent guide**: how to explain the topic to a small child, an experiment to do at home, and answers to the follow-up "why" questions children ask.

Illustrations: diagrams as SVG authored in code, with their texts taken from content keys so they translate like everything else, and stills from the topic's own 3D scenes. Photographs only at level 3 and only under a free licence.

### 4.3 Simulation

A step in which the reader changes a quantity (heart rate, Sun angle, engine thrust) with a control and the scene responds. Required at least once per topic at level 3; welcome at levels 1 and 2 where it helps. Controls must work with keyboard and touch.

### 4.4 Quiz

At the end of each level. Never graded; the result is stored only in the browser.

- **Level 1:** 2–3 questions, narrated, answered by tapping an object in the scene or a picture. Must also be answerable by keyboard.
- **Level 2:** 4–5 multiple-choice questions, each followed by a short explanation.
- **Level 3:** 5 questions, including one numeric estimate and one "what would happen if".

### 4.5 Glossary

One portal-wide glossary per language. Texts link to terms; a term page lists the topics that use it. Suggested: each term has a level 2 and a level 3 definition; level 1 texts do not link to the glossary, the Parent guide uses level 2 definitions.

### 4.6 Sources

Each topic lists its references and further reading; level 3 cites them where a specific claim rests on them. Sources are a reader-facing feature. They are not a gate: the owner chose not to enforce a source for every number and not to run a separate fact-verification pass.

### 4.7 Search and related topics

Search on the catalogue page over topic titles, short answers, step titles and glossary terms, in the current language, insensitive to diacritics and case. Suggested: a search index generated per language by a tool; matching runs in the browser.

Every topic names its related topics.

### 4.8 Narration

Two sources for the same text, tried in this order:

1. a **Recording**: a stored audio file, either a human voice or a voice generated ahead of time. Both go into the same slot.
2. the **Browser voice** (Web Speech API), as in version 1.

Recordings exist for step texts and for level 1 quiz questions. The deep dive is read by the browser voice on request.

A recording belongs to one exact text. When the text changes, the recording **must** be treated as stale: the page falls back to the browser voice and the check tool reports it.

Recordings are optional for a complete topic.

Keep from version 1: reading sentence by sentence with the current sentence highlighted, a per-language pronunciation list for units and symbols, an optional `say` override per text, a slower rate at lower levels.

### 4.9 Languages

- English is the source language. Slovak becomes an ordinary translation.
- Any number of translations. Adding a language **must** require no change to scene code or core code: only a language entry and content files.
- Translations are produced by an LLM. No human reviews them.
- Scope now: European languages, including those written in Greek and Cyrillic script. Prepare for Asian scripts. Right-to-left layout is out of scope.
- The portal's name is translated (Why? / Prečo? / Warum?). Topic identifiers, URLs and storage keys are English and identical in all languages; the language is a URL parameter.

Preparing for Asian scripts means, concretely: fonts chosen per language, never assume words are separated by spaces, split sentences with `Intl.Segmenter` and not with punctuation rules, never size a label by character count, never bake text into a texture without going through the content keys and the language's font.

The only safeguard on translation quality, and it **must** exist, is automatic (section 7): a back-translation comparison plus mechanical checks plus screenshots in every language.

### 4.10 Accessibility

- Every control reachable and operable by keyboard, with visible focus.
- The narrated text is always visible while it is spoken (this is the caption).
- Text contrast at WCAG AA in all three level themes, including labels over the scene.
- Screen readers: the step text is announced on step change; each step has a one-sentence text alternative describing what the scene shows.
- "Reduce motion" is honoured (version 1 scales all animation amplitudes by one factor; keep that idea).

## 5. Catalogue

### 5.1 Structure

Two tiers: Category → Topic. The four areas of version 1 are dropped; 25 categories are browsable on their own and search covers the rest.

Categories, in order: Space and sky · Planet Earth · Water · Weather and climate · Plants and fungi · Animals near us · Animals of the world · Insects and small creatures · Prehistory and the evolution of life · The human body · Senses and the brain · Health and self-care · Food · Feelings and relationships · Safety · Energy and electricity · Forces and motion · Light, sound and matter · Transport · Machines and things at home · Computers and the digital world · How things are made and who makes them · Time, numbers and money · People, society and history · Protecting nature.

### 5.2 Topic list revision (approved)

The 250 topics in `topics.js` are the starting list. Every topic gets an English title and an English kebab-case identifier. The list was reviewed for ties to Slovakia and Central Europe:

**Replace (1 topic)**

| Version 1 | Problem | Version 2 |
|---|---|---|
| `rimania-a-slovania` Who were the Romans and the Slavs? | Slovak national history | How did people live in ancient Rome? |

**Same slot, rewritten as a world topic (11 topics)**

| Version 1 | Problem | Version 2 |
|---|---|---|
| `stat` What is a state, a flag and an anthem? (🇸🇰) | Slovak flag and symbols | What is a country, and why does it have a flag and an anthem? Neutral icon, examples from several continents |
| `volby` Who decides in the municipality and the state? | Slovak administrative structure | Who decides, and how do elections work? |
| `cislo-112` When to call 112? | 112 is the EU number | When should I call the emergency number? (regional fact, see 5.3) |
| `poziar` What to do in a fire? | answer names 150 and 112 | same topic, emergency number as a regional fact |
| `stahovave-vtaky` Where do swallows and storks fly? | European species and routes | Why do birds migrate? Examples from every flyway (Arctic tern, bar-tailed godwit, stork) |
| `lesne-zvierata` Who lives in the forest? | Central European forest | Who lives in a forest? Temperate, boreal and tropical forest compared |
| `rybnik` Who lives in a pond and a stream? | Central European species | same question, species from several continents |
| `sviatky` Why do we celebrate holidays? | Christian and Slovak calendar | Why do people celebrate festivals? Festivals around the world |
| `narodny-park` What is a national park? | would default to the Tatras | same question with Yellowstone, Serengeti, Galápagos |
| `kurenie` How is a house heated? | cold-climate view | How do we keep a home warm or cool? |
| `stavba-domu` How is a house built? | brick, plaster, insulation | same question; levels 2 and 3 compare masonry, timber frame and concrete |

**Keep the topic, write it region-neutral (10 topics)**

| Version 1 | What to watch |
|---|---|
| `rocne-obdobia`, `zvierata-v-zime`, `jesenne-listy`, `farmar` | Seasons are opposite in the southern hemisphere and absent in the tropics. Never tie a season to a month. |
| `prechod-cez-cestu` | Which way to look first depends on the side of the road people drive on. |
| `zasuvka` | Mains voltage and frequency differ (230 V / 50 Hz, 120 V / 60 Hz). |
| `peniaze`, `banka` | No single currency; neutral icon instead of the euro. |
| `casove-pasma` | Example cities from several continents. |
| `hrady` | Castles outside Europe as well (Japan, India, the Middle East). |

Everything else in the list is already universal. The category "Zvieratá okolo nás" becomes "Animals near us" (pets, farm, garden, town) rather than "animals of our country".

### 5.3 Regional facts

Some facts depend on the reader's country, not on their language: emergency numbers, the side of the road, mains voltage, currency, units. Suggested rule: write the text so it is true everywhere ("call your country's emergency number") and put the variants in a small table in the deep dive. No per-country variants of a topic. Units are metric (SI) everywhere.

## 6. Architecture (suggested)

### 6.1 Stack

Three.js loaded as ES modules through an import map, no bundler, as in version 1. Suggested: serve Three.js and all fonts from the site itself, with no third-party requests, no cookies and no analytics. The audience includes small children and EU readers, and a self-contained site also works behind school filters.

### 6.2 Repository layout

```
index.html                    catalogue: categories, search, language and level switch
topic.html                    the single page that shows any topic
catalogue.js                  categories and topics: id, emoji, accent colour, status
core/                         stage and camera, level API, page UI, content loader,
                              narration, quiz, deep-dive renderer, glossary, search
styles/l1.js l2.js l3.js      render style of each level (palette, materials, post-processing)
assets/shared/                look-neutral building blocks: shape primitives, effects, helpers
assets/l1/  assets/l2/  assets/l3/     assets, one implementation per level
topics/<id>/
  topic.js                    language-neutral data: category, accent, related topics,
                              step order, quiz answer keys, figure list
  l1.js  l2.js  l3.js         scene builder of each level, loaded only when shown
  sources.json                references (language-neutral)
  figures/                    SVG diagrams for the deep dive
  media/                      level 3 third-party files + credits.json
content/<lang>/
  lang.json                   name, fonts, number format, pronunciation list
  ui.json                     interface texts, including the portal name
  catalogue.json              category names, topic titles, short answers
  glossary.json
  topics/<id>.json            every text of one topic
audio/<lang>/<id>/            recordings + manifest.json
tools/                        serve, screenshots, checks, i18n, audio, search index
```

A level's scene file may import only from its own `assets/l<n>/`, from `assets/shared/` and from `core/`. This rule is what keeps the levels independent; a check enforces it.

### 6.3 Content files

All reader-facing text lives in `content/<lang>/`. Scene code contains keys, never prose. Steps and quiz questions have named identifiers, not numbers, so that reordering does not break translations, recordings or links.

```json
{
  "title": "Why do day and night alternate?",
  "short": "The Earth spins, and the Sun only ever lights half of it.",
  "levels": {
    "2": {
      "steps": {
        "spin": {
          "title": "The Earth spins",
          "text": "…",
          "alt": "A globe turning slowly, one half lit by the Sun.",
          "deep": "… [[axis|axis]] … {{fig:terminator}} …"
        }
      },
      "labels": { "terminator": "Line between day and night" },
      "strings": { "hours": "{n, plural, one {# hour} other {# hours}}" },
      "article": "…",
      "quiz": { "noon": { "q": "…", "options": ["…", "…", "…"], "explain": "…" } }
    }
  }
}
```

- Long texts use a small fixed markup rendered by the core without a library: paragraphs, headings, emphasis, lists, `[[term-id|shown text]]` for a glossary link, `{{fig:id}}` for a figure, `[^source-id]` for a citation. The shown text of a glossary link is separate from the term id because inflected languages need a different word form.
- Texts assembled at run time take named placeholders and plural forms via `Intl.PluralRules` (Slovak has three plural forms, so "{n} hours" by concatenation is wrong). Numbers are formatted per language.
- Which quiz option is correct lives in `topics/<id>/topic.js`, not in the translated file, so a translation cannot change the answer.
- At run time a missing translation shows the English text. In the check tool a missing key is an error.

### 6.4 Scenes and assets

Suggested shape, close to version 1: each level file exports a builder that receives the level API, builds the scene once and returns its steps as `{ id, cam, enter() }`; texts are joined in by `id`. Version 1's conventions for assets are worth keeping within each level: materials by semantic name so the level's style decides the look, state through idempotent methods taking 0…1, anchors for labels on the moving parts, assets animate themselves.

Level 3 third-party material (models, photographic textures, images): only CC0 or public domain. Every file is listed in `media/credits.json` with origin URL, author, licence and retrieval date, and credited under Sources. Suggested budget: at most 5 MB of such files per topic, loaded only when level 3 is opened, with a simpler fallback on weak devices.

### 6.5 Recordings

Suggested: `audio/<lang>/<topic-id>/l<level>-<step-id>.mp3`, and a `manifest.json` that stores for each file a fingerprint of the exact text it speaks, whether the voice is human or generated, and optional sentence start times for highlighting. A fingerprint that no longer matches the content file means stale.

### 6.6 Addresses and storage

`topic.html?t=day-and-night&level=2&step=spin&lang=sk`. Keep version 1's `shot=1` parameter (no transitions, no loading veil) for screenshots. Browser storage under one key, for example `why:v2`: last level, language, narration settings, visited topics, quiz results.

## 7. Tools and checks

Version 1 has no tests; verification is screenshots plus a clean console. Keep that and add content checks. Suggested tools:

- `serve`: static server.
- `shots <topic>`: screenshots of every step of every level, per language, desktop and mobile; fails on any console error. Screenshots must be looked at, not only produced.
- `check`: one command that fails on: a content key used in code but missing in English; keys missing or stale in a translation; placeholders, glossary ids, figure ids or citation ids that differ between a translation and English; a scene importing across level directories; a stale recording; a level 3 media file without credits; a level 3 that has no simulation step.
- `i18n`: lists what a language still needs, with the context a translator needs (level, audience, where the text appears); imports finished translations and stores the fingerprint of the English text each was made from.
- `search`: builds the search index of a language.

**Translation safeguard (must).** For every translated topic: a second LLM instance that has not seen the English text translates the result back to English; the two English texts are compared for meaning; differences are fixed and the outcome is recorded next to the translation. Then the mechanical checks above and screenshots in that language, looking for overflowing labels and missing glyphs.

**Translator brief (suggested).** Level 1 is spoken to a small child: short sentences, informal address, words a five-year-old knows. Level 2 is school language. Level 3 is adult non-fiction. The brief travels with every translation job, because register is what LLM translation gets wrong first.

## 8. Complete topic

A topic is complete, and may be marked so in the catalogue, when:

1. all three levels exist, each with its own storyboard, scenes and assets;
2. every level has steps, a deep dive (per step and article), and a quiz;
3. level 3 meets the requirements of section 3;
4. its glossary terms, sources and related topics are filled in;
5. it exists in English and in every language the portal offers, and each translation passed the translation safeguard;
6. `check` passes, and screenshots of all steps in all languages were reviewed with a clean console.

Recordings are not required.

## 9. Phases

1. **Foundation.** New repository. Core: stage, camera, level API, the three render styles, topic page, content loader with keys and plurals, language switch, browser-voice narration. Exit: an empty placeholder topic renders at all three levels in two languages.
2. **Pilot topic in English: "Why do day and night alternate?"** (version 1: `den-a-noc`). All three levels with new, level-specific storyboards and assets, deep dive, quiz, simulation at level 3, glossary terms, sources. Build the deep-dive renderer, quiz, glossary and recording playback as the pilot needs them. Exit: the pilot is complete in English by section 8.
3. **Translations of the pilot.** Two languages, the i18n tool, the translation safeguard, fonts per language. Exit: the pilot is complete in three languages, and adding a fourth needs no code change.
4. **Catalogue.** Revised topic list in English, catalogue page, search, related topics, glossary page, accessibility pass.
5. **Topics one by one.** Each topic goes through section 8 before the next starts. Order: the owner decides; the 26 other version 1 topics are natural early candidates because their scripts exist.

Do not start phase 5 before the pilot is complete in three languages. The point of the pilot is to find out what a complete topic really costs.

## 10. Using version 1

Version 2 is built from scratch (ADR 0003). Nothing is copied by default. Read, for what worked:

- `kit/README.md`, especially the last section "Skúsenosti z prvých tém" (lessons from the first topics);
- `kit/kit.js` and `kit/styles/` for the stage, automatic camera fit, outlines, shadows and the low-end device fallback;
- `src/den-a-noc.js` and `i18n/en/den-a-noc.js` for the pilot: the version 1 script and its existing English text;
- `i18n/en/*.js`: English text already exists for all 27 version 1 topics and is usable raw material for English source text.

## 11. Details approved after the interview

Approved by the owner on 2026-12-03, after the interview:

1. The pilot's two translation languages are Slovak and German (German because its long words stress the layout).
2. Fonts and Three.js are served from the site itself; no analytics.
3. One `topic.html` for all topics. This is weak for search engines; generating a static page per topic and language could be added later.
4. Glossary definitions exist at levels 2 and 3 only.
5. Units are metric everywhere; regional facts are handled by neutral wording (section 5.3).
6. The topic list revision in section 5.2.
7. The 5 MB budget for level 3 third-party files.

## 12. Out of scope

Accounts, a server, progress badges, learning goals at the start of a level, a teacher mode with worksheets, offline installation, right-to-left languages, human review of content or translations, a "report a mistake" channel, a source for every number, a separate fact-verification pass.
