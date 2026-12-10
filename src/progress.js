import { NODES, SPINE, mainBefore, node, nodeOfScene } from './chapters.js';

/**
 * Which chapters have been played, kept between visits.
 *
 * Three states, the ones the map draws: a node is `completed` once its last
 * scene has run, `unlocked` when the game will let you start it, and `locked`
 * until then. Nothing ever goes back: finishing a side quest cannot lock
 * another, and walking on down the spine cannot lock a side quest you skipped,
 * which is what makes the branches non-missable.
 *
 * No Phaser here either — the map scene reads it, and so do the tests.
 */

const KEY = 'mikeyvy.progress';
const completed = new Set();

function load() {
    try {
        const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (Array.isArray(saved)) saved.forEach((id) => { if (node(id)) completed.add(id); });
    } catch {
        // A private window, or storage turned off: start from the beginning.
    }
}

function save() {
    try {
        localStorage.setItem(KEY, JSON.stringify([...completed]));
    } catch {
        // The run still works; it just will not be there tomorrow.
    }
}

load();

export function isCompleted(id) {
    return completed.has(id);
}

/**
 * A main node needs the one before it; the first is always open. A side quest
 * needs the main node it hangs off, and once that is done it stays open for
 * good, however far down the spine the player has gone since.
 */
export function isUnlocked(id) {
    const n = node(id);
    if (!n) return false;
    if (n.type === 'side') return completed.has(n.parent);
    const before = mainBefore(id);
    return !before || completed.has(before.id);
}

export function stateOf(id) {
    if (isCompleted(id)) return 'completed';
    return isUnlocked(id) ? 'unlocked' : 'locked';
}

export function completeNode(id) {
    if (!node(id)) return;
    completed.add(id);
    save();
}

/** Where the spine resumes: the first main node not yet finished. */
export function nextMainNode() {
    return SPINE.find((n) => !completed.has(n.id)) ?? null;
}

/** What the map opens on: the next main node, or the last one if the story is done. */
export function resumeNode() {
    return nextMainNode() ?? SPINE[SPINE.length - 1];
}

/** Side quests that are open and not yet played, for the map's counter. */
export function openSideQuests() {
    return NODES.filter((n) => n.type === 'side' && isUnlocked(n.id) && !isCompleted(n.id));
}

export function counts() {
    const done = (type) => NODES.filter((n) => n.type === type && completed.has(n.id)).length;
    const all = (type) => NODES.filter((n) => n.type === type).length;
    return { mainDone: done('main'), mainTotal: all('main'), sideDone: done('side'), sideTotal: all('side') };
}

/** Marks the node a scene belongs to as played. Used by the transition helper. */
export function completeSceneNode(sceneKey) {
    const found = nodeOfScene(sceneKey);
    if (found) completeNode(found.node.id);
    return found ? found.node : null;
}

export function resetProgress() {
    completed.clear();
    save();
}
