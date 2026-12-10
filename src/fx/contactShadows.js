import Phaser from 'phaser';
import { GROUNDED_TEXTURES, SHADOW_TEXTURE } from './keys.js';

/**
 * Contact shadows: the soft blob that puts a character on the floor.
 *
 * Every figure in the game is drawn with one light source from the upper left,
 * but nothing was casting anything — so people and animals read as stickers laid
 * on the floor rather than standing on it. This drops a `contact_shadow` under
 * each of them and keeps it there.
 *
 * It is a **scene plugin**, registered once in `main.js` and installed by Phaser
 * into all 38 scenes, so no scene has to know it exists. That matters: shadows
 * are the kind of thing that is only convincing when nothing is missing one, and
 * a per-scene opt-in would have gone stale the first time a scene was added.
 *
 * The work happens off two scene events:
 *
 * - `addedtoscene` catches every candidate, whenever it appears. Hooking
 *   `create` instead would have missed the people a scene brings on later from a
 *   tween or a timer, which is most of the crowds.
 * - `update` does the following. Position, scale, visibility and alpha all track
 *   the owner each frame, so a shadow fades out with the figure above it and
 *   shrinks with one that is scaled down into the distance.
 */

/** How wide the blob is next to the figure above it, and how squashed. */
const WIDTH_RATIO = 0.6;
const SQUASH = 0.34;
/** Darkest the blob gets, before the owner's own alpha is applied. */
const BASE_ALPHA = 0.42;
/** Pixels the blob tucks up under the feet, so it reads as contact. */
const LIFT = 2;

export class ContactShadows extends Phaser.Plugins.ScenePlugin {
    constructor(scene, pluginManager, pluginKey) {
        super(scene, pluginManager, pluginKey);
        /** @type {{owner: object, shadow: object, placed: boolean}[]} */
        this.pairs = [];
        /** Candidates seen this frame, paired up on the next update. */
        this.pending = [];
    }

    boot() {
        const events = this.systems.events;
        events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.consider, this);
        events.on(Phaser.Scenes.Events.UPDATE, this.step, this);
        events.on(Phaser.Scenes.Events.SHUTDOWN, this.reset, this);
        events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    }

    /**
     * Note a new game object if it is someone who should be casting a shadow.
     *
     * The pairing itself waits for the next update rather than happening here.
     * A scene sets depths as it builds, and a shadow created mid-`create` would
     * be reading a depth its owner has not been given yet.
     */
    consider(gameObject) {
        // Children of a container are positioned relative to it, so getBottomCenter
        // would put the shadow somewhere else entirely. Nothing in the game needs it.
        if (gameObject.parentContainer) return;
        const key = gameObject.texture && gameObject.texture.key;
        if (GROUNDED_TEXTURES.has(key)) this.pending.push(gameObject);
    }

    step() {
        this.pair();
        this.follow();
    }

    /** Give every candidate seen since the last frame a shadow of its own. */
    pair() {
        if (!this.pending.length) return;
        const waiting = this.pending;
        this.pending = [];
        // Only TitleScene and AirportScene run generateTextures; a scene reached
        // before either has no shadow art to place.
        if (!this.scene.textures.exists(SHADOW_TEXTURE)) return;
        for (const owner of waiting) {
            if (!owner.scene) continue; // destroyed before we got to it
            const shadow = this.scene.add.image(owner.x, owner.y, SHADOW_TEXTURE);
            const pair = { owner, shadow, placed: false };
            owner.once(Phaser.GameObjects.Events.DESTROY, () => {
                shadow.destroy();
                const i = this.pairs.indexOf(pair);
                if (i !== -1) this.pairs.splice(i, 1);
            });
            this.pairs.push(pair);
        }
    }

    /** Keep every shadow under, and below, the figure it belongs to. */
    follow() {
        for (let i = this.pairs.length - 1; i >= 0; i--) {
            const pair = this.pairs[i];
            const { owner, shadow } = pair;
            if (!owner.scene || !shadow.scene) {
                this.pairs.splice(i, 1);
                continue;
            }
            shadow.setVisible(owner.visible);
            if (!owner.visible) continue;
            const feet = owner.getBottomCenter();
            const width = Math.abs(owner.displayWidth) * WIDTH_RATIO;
            shadow.setPosition(feet.x, feet.y - LIFT);
            shadow.setDisplaySize(width, width * SQUASH);
            shadow.setAlpha(BASE_ALPHA * owner.alpha);
            if (!pair.placed || shadow.depth !== owner.depth) this.placeBelow(pair);
        }
    }

    /**
     * Put the shadow immediately behind its owner.
     *
     * Matching the owner's depth is not enough on its own: the shadow is created
     * second, and Phaser breaks a tie on depth by display-list order, so it would
     * draw over the feet. Moving it to the owner's index settles the tie the
     * other way — and does it without dropping below the owner's depth, which is
     * what would bury the shadow under a floor drawn at the same depth.
     */
    placeBelow(pair) {
        const list = this.scene.children;
        pair.shadow.setDepth(pair.owner.depth);
        list.remove(pair.shadow);
        list.addAt(pair.shadow, Math.max(0, list.getIndex(pair.owner)));
        pair.placed = true;
    }

    /** The scene destroys its own game objects; this just drops the bookkeeping. */
    reset() {
        this.pairs.length = 0;
        this.pending.length = 0;
    }

    destroy() {
        this.reset();
        super.destroy();
    }
}
