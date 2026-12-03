# Version 2 is built from scratch in a new repository

Version 2 changes the source language, where texts live, how assets are organised and how the three levels relate to each other, all at once. The owner decided to build it from zero in a new repository and to create the topics again one by one, using version 1 only as inspiration, rather than migrate this repository in place or port its core.

## Considered options

- **Migrate in place, phase by phase.** Keeps 27 working topics online throughout, but every topic would have to be rewritten anyway (English texts, keys, per-level stories and assets).
- **New repository, port the version 1 core** (stage, camera, level helpers, three render styles, shape primitives; about 1,300 lines). Recommended during the design discussion because the core holds hard-won lessons, and declined by the owner in favour of a clean start.

## Consequences

- Nothing is copied from version 1 by default. Its core, its `kit/README.md` (especially the lessons section at the end) and its 27 topics are reading material: they show what worked, they are not a base to extend.
- The 27 existing topics are not carried over; each is rebuilt when its turn comes.
