import Phaser from 'phaser';
import './styles.css';
import { GAME_WIDTH, GAME_HEIGHT } from './constants.js';
import { SCENES } from './scenes/index.js';
import { installTouchControls } from './ui/touch.js';
import { installAudioControls } from './ui/audioControls.js';
import { installAudioUnlock } from './audio/context.js';
import { ContactShadows } from './fx/contactShadows.js';
import { WalkCycles } from './fx/walkCycles.js';

// A phone makes no sound until the player touches the screen, and the permission
// only lasts as long as the gesture itself — by the time Phaser has processed a
// tap and reached the game's own playSound, it has expired. This listens for the
// gesture directly, before the game is even built.
installAudioUnlock();

export const gameConfig = {
    type: Phaser.AUTO,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    parent: 'game-container',
    physics: { default: 'arcade', arcade: { debug: false } },
    // Phaser installs a scene plugin into every scene it boots, which is how the
    // shadows and the walk cycles reach all 38 of them without a line in any of
    // them. See src/fx/contactShadows.js and src/fx/walkCycles.js.
    plugins: {
        scene: [
            { key: 'ContactShadows', plugin: ContactShadows, mapping: 'contactShadows' },
            { key: 'WalkCycles', plugin: WalkCycles, mapping: 'walkCycles' }
        ]
    },
    scene: SCENES,
    pixelArt: true
};

export const game = new Phaser.Game(gameConfig);

// Phones: scale the 800x600 frame down to the screen, and put a D-pad and an
// action button on it. Both feed the game synthetic arrow and SPACE events, so
// the scenes never learn the difference.
installTouchControls(game);

// Sound: a mute button and a volume slider in the corner, on screen in every
// scene. Everything the game plays goes through one gain node, so this turns the
// whole lot down without any scene knowing about it.
installAudioControls();

// Developer tools: the chapter-select overlay (press `) and the window.gotoScene
// console helper. Vite substitutes `false` for import.meta.env.DEV in a
// production build and drops this branch along with the dynamic import, so
// src/dev never reaches the bundle Vercel serves.
if (import.meta.env.DEV) {
    import('./dev/devtools.js').then(({ installDevTools }) => installDevTools(game));
}
