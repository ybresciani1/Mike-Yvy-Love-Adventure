// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NODES, SPINE, branchesOf } from '../src/chapters.js';

// The rules the map draws: what is open, what is finished, and the promise that
// nothing ever closes again.
let progress;

beforeEach(async () => {
    localStorage.clear();
    vi.resetModules();
    progress = await import('../src/progress.js');
});

const first = SPINE[0];
const second = SPINE[1];

describe('what is unlocked', () => {
    it('opens the story on the first chapter and nothing else on the spine', () => {
        expect(progress.isUnlocked(first.id)).toBe(true);
        expect(progress.isUnlocked(second.id)).toBe(false);
        expect(progress.resumeNode().id).toBe(first.id);
    });

    it('opens the next chapter once the one before it is played', () => {
        progress.completeNode(first.id);
        expect(progress.isCompleted(first.id)).toBe(true);
        expect(progress.isUnlocked(second.id)).toBe(true);
        expect(progress.resumeNode().id).toBe(second.id);
    });

    it('keeps a side quest shut until its own chapter is played', () => {
        const side = NODES.find((n) => n.type === 'side');
        expect(progress.isUnlocked(side.id)).toBe(false);
        progress.completeNode(side.parent);
        expect(progress.isUnlocked(side.id)).toBe(true);
    });
});

describe('nothing becomes unreachable', () => {
    it('leaves every side quest open once its chapter is played, however far the story runs on', () => {
        const parent = NODES.find((n) => n.type === 'side').parent;
        const upTo = SPINE.findIndex((n) => n.id === parent);
        SPINE.slice(0, upTo + 1).forEach((n) => progress.completeNode(n.id));
        const branches = branchesOf(parent);
        expect(branches.length).toBeGreaterThan(0);

        // Play the rest of the story without touching the branches.
        SPINE.slice(upTo + 1).forEach((n) => progress.completeNode(n.id));
        for (const side of branches) {
            expect(progress.stateOf(side.id), side.id).toBe('unlocked');
        }
        expect(progress.openSideQuests().map((n) => n.id)).toEqual(
            NODES.filter((n) => n.type === 'side').map((n) => n.id)
        );
    });

    it('does not re-lock a side quest that has been played', () => {
        const side = NODES.find((n) => n.type === 'side');
        progress.completeNode(side.parent);
        progress.completeNode(side.id);
        SPINE.forEach((n) => progress.completeNode(n.id));
        expect(progress.stateOf(side.id)).toBe('completed');
    });
});

describe('between visits', () => {
    it('remembers what has been played', async () => {
        progress.completeNode(first.id);
        vi.resetModules();
        const again = await import('../src/progress.js');
        expect(again.isCompleted(first.id)).toBe(true);
        expect(again.resumeNode().id).toBe(second.id);
    });

    it('counts the two tracks apart', () => {
        progress.completeNode(first.id);
        const c = progress.counts();
        expect(c.mainDone).toBe(1);
        expect(c.mainTotal).toBe(SPINE.length);
        expect(c.sideDone).toBe(0);
        expect(c.sideTotal).toBe(NODES.filter((n) => n.type === 'side').length);
    });
});

describe('a scene finishing', () => {
    it('marks the node its scene belongs to, not the scene', () => {
        const node = NODES.find((n) => n.scenes.length > 1);
        progress.completeSceneNode(node.scenes[node.scenes.length - 1]);
        expect(progress.isCompleted(node.id)).toBe(true);
    });
});
