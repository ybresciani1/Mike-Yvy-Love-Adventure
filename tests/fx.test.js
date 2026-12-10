import { describe, it, expect } from 'vitest';
import { collectGenerated, readSrc, sceneFiles } from './helpers.js';
import {
    GROUNDED_TEXTURES,
    SHADOW_TEXTURE,
    walkAnimKey,
    walkFrameKeys,
    WALK_SUFFIXES
} from '../src/fx/keys.js';

const matchAll = (text, re) => [...text.matchAll(re)].map((m) => m[1]);

const { textures, anims } = collectGenerated();
const byKey = new Map(textures.map((t) => [t.key, t]));

describe('contact shadows', () => {
    it('has the blob it parks under people', () => {
        expect(byKey.has(SHADOW_TEXTURE)).toBe(true);
    });

    // The plugin matches on texture key, so a name that is almost right fails
    // silently — that character simply never casts a shadow again.
    it('names only textures that exist', () => {
        for (const key of GROUNDED_TEXTURES) expect(byKey.has(key), key).toBe(true);
    });

    it('leaves the seated poses out, since the blob would land on the chair', () => {
        for (const key of GROUNDED_TEXTURES) expect(key.endsWith('_sit')).toBe(false);
    });
});

describe('walk cycles', () => {
    const walkers = anims.map((a) => a.key.replace(/^walk:/, ''));

    // Every costume either of them wears, so there is no chapter where the
    // player stops moving his feet because the scene changed his shirt.
    it('animates Mike and Yvy in everything they wear, and the animals that move', () => {
        expect(walkers.sort()).toEqual([
            // The household on 54th Street. Lychee is deliberately absent:
            // she is drawn curled up, and a cat that walks sitting down is
            // worse than one that sits still.
            'beyonce', 'bojji',
            'mike', 'mike_casual', 'mike_casual_long', 'mike_dino', 'mike_hike',
            'mike_long', 'mike_suit', 'mike_suit_long', 'mike_tank',
            'peaches', 'penny', 'riot', 'snow',
            'yvy', 'yvy_black', 'yvy_dino', 'yvy_dress', 'yvy_flower',
            'yvy_hike', 'yvy_red'
        ]);
    });

    it('covers every outfit the scenes put on the player', () => {
        const worn = new Set(
            sceneFiles().flatMap((f) =>
                matchAll(readSrc(`src/scenes/${f}`), /player\.setTexture\('([a-z0-9_]+)'\)/g)
            )
        );
        for (const key of worn) {
            if (key.endsWith('_sit') || /_\d$/.test(key)) continue; // seated, and dance poses
            expect(walkers, key).toContain(key);
        }
    });

    it('draws both stride frames for everyone who walks', () => {
        for (const key of walkers) {
            for (const suffix of WALK_SUFFIXES) {
                expect(byKey.has(key + suffix), key + suffix).toBe(true);
            }
        }
    });

    // A frame a different size from the one beside it would make the character
    // jump a pixel on every step.
    it('keeps every stride frame the size of the standing one', () => {
        for (const key of walkers) {
            const { width, height } = byKey.get(key);
            for (const suffix of WALK_SUFFIXES) {
                expect(byKey.get(key + suffix), key + suffix).toMatchObject({ width, height });
            }
        }
    });

    it('steps off each foot in turn, through the standing frame', () => {
        for (const key of walkers) {
            const anim = anims.find((a) => a.key === walkAnimKey(key));
            expect(anim.frames.map((f) => f.key)).toEqual(walkFrameKeys(key));
            expect(anim.repeat).toBe(-1);
        }
    });

    it('registers each cycle once, however often the texture pass runs', () => {
        const keys = anims.map((a) => a.key);
        expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
    });
});
