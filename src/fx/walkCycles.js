import Phaser from 'phaser';
import { walkAnimKey } from './keys.js';

/**
 * Walk cycles: Mike and Yvy move their feet when they move.
 *
 * `generateTextures` draws the frames and registers one animation per outfit.
 * This is what decides when to play them — and it decides it from the only
 * thing that is always true, which is whether the sprite is somewhere else than
 * it was last frame. That covers walking under the arrow keys, walking under
 * the D-pad, and the tweens the cutscenes walk people around with, without any
 * of them knowing an animation exists.
 *
 * Like the contact shadows it is a scene plugin registered once in `main.js`,
 * so all 38 scenes get it for nothing. See `src/fx/contactShadows.js` for why
 * that is the shape this sort of thing takes here.
 */

/** Movement below this in a frame is a nudge, not a step. */
const MOVE_EPSILON = 0.08;

export class WalkCycles extends Phaser.Plugins.ScenePlugin {
    constructor(scene, pluginManager, pluginKey) {
        super(scene, pluginManager, pluginKey);
        /** @type {{sprite: object, base: string, anim: string, x: number, y: number}[]} */
        this.tracked = [];
    }

    boot() {
        const events = this.systems.events;
        events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.consider, this);
        events.on(Phaser.Scenes.Events.UPDATE, this.step, this);
        events.on(Phaser.Scenes.Events.SHUTDOWN, this.reset, this);
        events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    }

    /** Start watching anything that was added wearing an outfit we can animate. */
    consider(gameObject) {
        // Images have no animation state; only a Sprite can play one.
        if (!gameObject.anims || !gameObject.texture) return;
        const base = gameObject.texture.key;
        if (!this.scene.anims.exists(walkAnimKey(base))) return;
        this.tracked.push({
            sprite: gameObject,
            base,
            anim: walkAnimKey(base),
            x: gameObject.x,
            y: gameObject.y
        });
        gameObject.once(Phaser.GameObjects.Events.DESTROY, () => this.drop(gameObject));
    }

    drop(gameObject) {
        const i = this.tracked.findIndex((e) => e.sprite === gameObject);
        if (i !== -1) this.tracked.splice(i, 1);
    }

    step() {
        for (let i = this.tracked.length - 1; i >= 0; i--) {
            const entry = this.tracked[i];
            const { sprite } = entry;
            if (!sprite.scene) {
                this.tracked.splice(i, 1);
                continue;
            }
            const playing =
                sprite.anims.isPlaying &&
                sprite.anims.currentAnim &&
                sprite.anims.currentAnim.key === entry.anim;

            // While we are not driving the sprite, whatever the scene has put on
            // it is what it will walk in next. That is what lets a scene swap in
            // a dance pose or a costume mid-chapter: the pose becomes the base,
            // has no cycle of its own, and is left alone until it changes back.
            if (!playing) {
                entry.base = sprite.texture.key;
                entry.anim = walkAnimKey(entry.base);
            }

            const moved =
                Math.abs(sprite.x - entry.x) + Math.abs(sprite.y - entry.y) > MOVE_EPSILON;
            entry.x = sprite.x;
            entry.y = sprite.y;

            if (moved && this.scene.anims.exists(entry.anim)) {
                sprite.anims.play(entry.anim, true);
            } else if (playing) {
                // Stop on the standing frame rather than wherever the cycle got
                // to, so nobody is left frozen mid-step.
                sprite.anims.stop();
                sprite.setTexture(entry.base);
            }
        }
    }

    reset() {
        this.tracked.length = 0;
    }

    destroy() {
        this.reset();
        super.destroy();
    }
}
