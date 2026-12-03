# Assets are implemented separately for each level

In version 1 one asset function served all three levels and branched on the level inside, so a heart had the same skeleton, anchors and methods everywhere and only its rendering differed. In version 2 every level has its own asset directory and its own implementations, and only look-neutral building blocks (shape primitives, effects, helpers) are shared. The owner wants the three levels to differ fundamentally in story and graphics and wants to edit one level by hand without risk to the other two.

## Considered options

- **One asset with level branches (version 1).** Less code and one place to fix a shape, but it pulls the levels toward the same object seen three ways, which is exactly what version 2 moves away from.

## Consequences

- A fix to a shape is made up to three times. This is accepted.
- A level's scene may import only from its own level directory and from the shared directory; a check enforces this, otherwise the separation erodes.
- Level 3 alone may use third-party models, photographic textures and real imagery, and only under a free licence (CC0 or public domain) with recorded credits. Levels 1 and 2 stay procedural.
