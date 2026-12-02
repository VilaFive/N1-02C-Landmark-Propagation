export {};
// Coordinates are original pixels: 0 <= x < width, 0 <= y < height.
// Invalid human seed coordinates => QC error; never clamp/drop/reclassify human labels.
// Finite predicted points outside this rectangle => lost/null/unknown for that point only.
// Malformed structure, identity, buffers, permission or sequence => reject the entire input.
// Outside seed points remain null with reason seed-outside, not a new tracker failure.
// Root HumanSeed/generation must match; correction/reseed invalidates dependent drafts.
