# English is the source language and texts are addressed by stable keys

Version 1 was written in Slovak, kept its texts inside the scene code and translated them through dictionaries keyed by the whole Slovak sentence. Version 2 is written in English first, keeps every reader-facing text outside the scene code in per-language content files, and addresses each text by a stable key. The portal is meant for readers worldwide and for an unlimited number of translations, and with sentence keys every typo fix in the source would invalidate that sentence in every language.

## Considered options

- **Keep the sentence as the key.** Needs no key naming and reads naturally in code, but a source edit orphans all translations and recordings of that sentence, and the source language can never be just one language among others.
- **Keep Slovak as the source.** Rejected because LLM translation and outside contributors work best from English.

## Consequences

- Scene code contains no prose. A missing key is an error that a check must catch; in the browser a missing translation shows the English text.
- Translations and recordings store a fingerprint of the source text they were made from, so a later source edit marks them stale instead of silently leaving them wrong.
