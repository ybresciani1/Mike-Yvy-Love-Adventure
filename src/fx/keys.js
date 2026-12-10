/**
 * The names the texture pass and the effects have to agree on.
 *
 * `src/textures/generateTextures.js` draws the art; `src/fx/contactShadows.js`
 * and `src/fx/walkCycles.js` look it up again at runtime. A key spelled two
 * ways in those two places fails quietly — the shadow or the walk simply never
 * appears — so both ends read the spelling from here.
 *
 * Deliberately free of any Phaser import: the texture generator must stay
 * testable without a canvas (see the Tests section of CLAUDE.md), and it
 * imports this.
 */

/**
 * Who gets a shadow: people and animals that stand on the ground.
 *
 * An explicit list rather than a guess at the art. Texture size won't separate a
 * person from a floor tile — both are 32x32 — and a wrong guess puts a shadow in
 * the middle of a wall. Seated figures (`*_sit`) are left out on purpose: they
 * are drawn inside the seat, so the blob would land on the cushion.
 *
 * Missing a name here costs that one figure its shadow and nothing else, which
 * is why the list is safe to extend as the cast grows. `tests/fx.test.js` checks
 * every name is really a texture, so a typo can't hide in it.
 */
export const GROUNDED_TEXTURES = new Set([
    // Mike, through every outfit and haircut.
    'mike', 'mike_long', 'mike_suit', 'mike_suit_long', 'mike_casual',
    'mike_casual_long', 'mike_tank', 'mike_dino', 'mike_hike',
    // Yvy, the same.
    'yvy', 'yvy_dress', 'yvy_black', 'yvy_red', 'yvy_flower', 'yvy_dino',
    'yvy_hike',
    // Aiden.
    'aiden', 'aiden_older',
    // Family.
    'yvy_dad', 'yvy_stepmom', 'yvy_mom', 'mike_mom', 'mike_dad',
    'jocelyn', 'alex', 'kevin',
    // Everyone else the story walks past.
    'marine', 'marine_dance_1', 'marine_dance_2', 'marine_dance_3',
    'bartender', 'tsa', 'civilian', 'civilian_f', 'host', 'server', 'drunk',
    'doctor', 'cop', 'airline_agent', 'dj_1', 'dj_2', 'cyclist', 'idol_singer',
    'buff_red', 'buff_red_punch', 'buff_green', 'buff_green_punch',
    // And the household on 54th Street.
    'generic_dog', 'penny', 'bojji', 'peaches', 'lychee', 'riot', 'beyonce', 'snow'
]);

/** The blob `contactShadows` parks under each of them. */
export const SHADOW_TEXTURE = 'contact_shadow';

/** The animation key for a character's walk, given the standing texture. */
export const walkAnimKey = (texture) => `walk:${texture}`;

/**
 * The two extra frames a walker needs, as suffixes on the standing key.
 *
 * `_walk_a` is mid-stride on the left foot and `_walk_b` on the right. The
 * standing frame plays between them, which is the step-together-step gait a
 * front-facing figure reads as walking — and it means two drawings per outfit
 * rather than four.
 */
export const WALK_SUFFIXES = ['_walk_a', '_walk_b'];

/** The frame order Phaser plays, for a character's standing texture key. */
export const walkFrameKeys = (texture) => [
    texture,
    texture + WALK_SUFFIXES[0],
    texture,
    texture + WALK_SUFFIXES[1]
];

/** How many strides a second. Slow enough to read at 32x32, fast enough to keep up. */
export const WALK_FRAME_RATE = 8;
