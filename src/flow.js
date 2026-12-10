import { sceneAfter } from './chapters.js';
import { completeSceneNode } from './progress.js';
import { stopMusic } from './audio/music.js';

/**
 * How a chapter ends.
 *
 * Scenes used to name the scene that came after them, which put the running
 * order in 37 different files and made a side quest impossible: whatever came
 * next was whatever that one scene said. Now every scene ends the same way —
 * `advance(this)` — and the chapter graph decides whether another scene of the
 * same chapter follows or the player goes back to the map to choose.
 */
export function advance(scene) {
    const here = scene.scene.key;
    const next = sceneAfter(here);
    stopMusic();
    if (next) {
        scene.scene.start(next);
        return next;
    }
    completeSceneNode(here);
    scene.scene.start('MapScene');
    return 'MapScene';
}
