import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../constants.js';
import { ACTS, NODES, SPINE, branchesOf } from '../chapters.js';
import { counts, isCompleted, isUnlocked, resumeNode, stateOf } from '../progress.js';
import { playSound } from '../audio/sfx.js';
import { playBlueTheme, stopMusic } from '../audio/music.js';
import { actionLabel, promptFontSize } from '../ui/touch.js';

// The spine runs left to right and the camera follows it; side quests hang
// underneath the chapter that unlocks them.
const COLUMN = 168;
const LEFT = 150;
const SPINE_Y = 232;
// Four branches have to fit between the spine and the footer band at y=512.
const BRANCH_TOP = 314;
const BRANCH_GAP = 56;

const COLORS = {
    locked: { fill: 0x1d2331, line: 0x39425a, text: '#6d778f' },
    main: { fill: 0x2a3550, line: 0xe1c699, text: '#f3ead9' },
    side: { fill: 0x2e2744, line: 0xc8a6ec, text: '#efe4fb' },
    done: { fill: 0x24402f, line: 0x7fd3a6, text: '#dff3e7' }
};

/**
 * The chapter map: one required spine of main chapters with optional side
 * quests branching off it, and the place the game comes back to after every
 * chapter so the player can choose what to play next.
 *
 * Nothing here knows the story order — that lives in `src/chapters.js` — and
 * nothing re-locks: a side quest stays open however far down the spine the
 * player has gone, so a branch can be picked up any time.
 */
export class MapScene extends Phaser.Scene {
    constructor() { super('MapScene'); }

    create() {
        this.cameras.main.setBackgroundColor('#0e1220');
        this.columns = SPINE.map((main, i) => ({
            main,
            branches: branchesOf(main.id),
            x: LEFT + i * COLUMN
        }));
        this.cards = new Map();

        const worldWidth = LEFT + this.columns.length * COLUMN;
        this.cameras.main.setBounds(0, 0, Math.max(worldWidth, GAME_WIDTH), GAME_HEIGHT);

        this.buildBackdrop(worldWidth);
        this.buildActBands();
        this.buildTrack();
        this.columns.forEach((column, i) => {
            this.cards.set(column.main.id, this.buildCard(column.main, column.x, SPINE_Y));
            column.branches.forEach((side, row) => {
                const y = BRANCH_TOP + row * BRANCH_GAP;
                this.drawElbow(column.x, y);
                this.cards.set(side.id, this.buildCard(side, column.x + 26, y));
            });
            if (i < this.columns.length - 1) this.drawSpineArrow(column.x);
        });

        this.buildChrome();

        // Open where the story is: the next unplayed chapter on the spine.
        const resume = resumeNode();
        this.cursor = { col: Math.max(0, this.columns.findIndex(c => c.main.id === resume.id)), row: 0 };

        this.cursors = this.input.keyboard.createCursorKeys();
        this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
        this.cameras.main.scrollX = this.targetScroll();
        this.paint();

        stopMusic();
        playBlueTheme();
    }

    // --- the drawing ---------------------------------------------------------------

    buildBackdrop(worldWidth) {
        this.add.rectangle(worldWidth / 2, 300, worldWidth, GAME_HEIGHT, 0x0e1220);
        for (let i = 0; i < 90; i++) {
            const x = (i * 151) % worldWidth;
            const y = (i * 83) % 200;
            this.add.circle(x, y, i % 7 === 0 ? 2 : 1, 0xffffff, 0.35);
        }
    }

    /** A band and a title behind each act, so the spine reads in three parts. */
    buildActBands() {
        ACTS.forEach(({ act, title }) => {
            const cols = this.columns.filter(c => c.main.act === act);
            if (!cols.length) return;
            const from = cols[0].x - COLUMN / 2;
            const to = cols[cols.length - 1].x + COLUMN / 2;
            this.add.rectangle((from + to) / 2, 300, to - from, GAME_HEIGHT, act % 2 ? 0x141a2c : 0x121728);
            this.add.rectangle(from, 300, 2, GAME_HEIGHT, 0x273049);
            // Clear of the header band, which is fixed across the top.
            this.add.text(from + 16, 86, `ACT ${act}`, {
                fontSize: '13px', color: '#e1c699', fontStyle: 'bold'
            });
            this.add.text(from + 16, 104, title, { fontSize: '11px', color: '#7b86a3' });
        });
    }

    buildTrack() {
        const first = this.columns[0].x;
        const last = this.columns[this.columns.length - 1].x;
        this.add.rectangle((first + last) / 2, SPINE_Y, last - first, 4, 0x3b4668);
    }

    drawSpineArrow(x) {
        const mid = x + COLUMN / 2;
        this.add.triangle(mid, SPINE_Y, 0, -5, 0, 5, 8, 0, 0xe1c699, 0.9).setOrigin(0.5);
    }

    drawElbow(x, y) {
        this.add.rectangle(x - 48, (SPINE_Y + y) / 2 + 14, 2, y - SPINE_Y - 20, 0x6a5aa0);
        this.add.rectangle(x - 36, y, 26, 2, 0x6a5aa0);
    }

    buildCard(n, x, y) {
        const side = n.type === 'side';
        const w = side ? 150 : 170;
        const h = side ? 44 : 52;
        const box = this.add.rectangle(x, y, w, h, COLORS.locked.fill)
            .setStrokeStyle(2, COLORS.locked.line)
            .setInteractive({ useHandCursor: true });
        const id = this.add.text(x - w / 2 + 10, y - h / 2 + 7, n.id, {
            fontSize: '11px', color: '#8b97b5', fontStyle: 'bold'
        });
        const title = this.add.text(x - w / 2 + 10, y - h / 2 + 22, n.title, {
            fontSize: side ? '12px' : '13px', color: COLORS.locked.text, fontStyle: 'bold'
        });
        const mark = this.add.text(x + w / 2 - 20, y - h / 2 + 7, '', { fontSize: '13px', color: '#7fd3a6' });

        box.on('pointerdown', () => this.point(n.id));
        return { node: n, box, id, title, mark, w, h };
    }

    buildChrome() {
        this.add.rectangle(400, 24, GAME_WIDTH, 48, 0x070a14, 0.92).setScrollFactor(0).setDepth(20);
        this.add.text(20, 10, 'Their story', {
            fontSize: '16px', color: '#f3ead9', fontStyle: 'bold'
        }).setScrollFactor(0).setDepth(21);
        this.tally = this.add.text(20, 29, '', { fontSize: '11px', color: '#8b97b5' })
            .setScrollFactor(0).setDepth(21);

        this.add.rectangle(400, 556, GAME_WIDTH, 88, 0x070a14, 0.92).setScrollFactor(0).setDepth(20);
        this.pickTitle = this.add.text(20, 522, '', { fontSize: '15px', color: '#f3ead9', fontStyle: 'bold' })
            .setScrollFactor(0).setDepth(21);
        this.pickBlurb = this.add.text(20, 543, '', { fontSize: '12px', color: '#aab4cd' })
            .setScrollFactor(0).setDepth(21);
        this.pickHint = this.add.text(20, 566, '', {
            fontSize: promptFontSize('12px'), color: '#e1c699'
        }).setScrollFactor(0).setDepth(21);
        this.add.text(GAME_WIDTH - 20, 566, 'Arrow keys to move', {
            fontSize: promptFontSize('11px'), color: '#6d778f'
        }).setOrigin(1, 0).setScrollFactor(0).setDepth(21);
    }

    // --- state on the map -----------------------------------------------------------

    paint() {
        NODES.forEach(n => {
            const card = this.cards.get(n.id);
            if (!card) return;
            const state = stateOf(n.id);
            const palette = state === 'completed'
                ? COLORS.done
                : state === 'locked'
                    ? COLORS.locked
                    : (n.type === 'side' ? COLORS.side : COLORS.main);
            card.box.setFillStyle(palette.fill);
            card.box.setStrokeStyle(2, palette.line);
            card.title.setColor(palette.text);
            card.mark.setText(state === 'completed' ? '✓' : state === 'locked' ? '✕' : '');
            card.mark.setColor(state === 'completed' ? '#7fd3a6' : '#4c5878');
        });

        const picked = this.picked();
        if (this.ring) this.ring.destroy();
        const card = this.cards.get(picked.id);
        this.ring = this.add.rectangle(card.box.x, card.box.y, card.w + 12, card.h + 12)
            .setStrokeStyle(2, 0xffffff, 0.9);
        this.tweens.add({ targets: this.ring, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });

        const state = stateOf(picked.id);
        this.pickTitle.setText(`${picked.id}  ${picked.title}`);
        this.pickBlurb.setText(picked.blurb);
        if (state === 'locked') {
            const needs = picked.type === 'side' ? picked.parent : 'the chapter before it';
            this.pickHint.setText(`Locked — play ${needs} first`).setColor('#8b97b5');
        } else {
            this.pickHint.setText(`${state === 'completed' ? 'Play again' : 'Play'} (${actionLabel()})`)
                .setColor('#e1c699');
        }

        const c = counts();
        const done = c.mainDone === c.mainTotal;
        this.tally.setText(done
            ? `Story complete · side quests ${c.sideDone}/${c.sideTotal}`
            : `Chapter ${c.mainDone}/${c.mainTotal} · side quests ${c.sideDone}/${c.sideTotal}`);
    }

    picked() {
        const column = this.columns[this.cursor.col];
        return this.cursor.row === 0 ? column.main : column.branches[this.cursor.row - 1];
    }

    targetScroll() {
        const x = this.columns[this.cursor.col].x;
        const max = Math.max(0, this.cameras.main.getBounds().width - GAME_WIDTH);
        return Phaser.Math.Clamp(x - GAME_WIDTH / 2, 0, max);
    }

    move(dx, dy) {
        if (dx) {
            this.cursor.col = Phaser.Math.Clamp(this.cursor.col + dx, 0, this.columns.length - 1);
            this.cursor.row = Math.min(this.cursor.row, this.columns[this.cursor.col].branches.length);
        }
        if (dy) {
            this.cursor.row = Phaser.Math.Clamp(
                this.cursor.row + dy, 0, this.columns[this.cursor.col].branches.length
            );
        }
        playSound('step');
        this.paint();
    }

    /** A tap or click: select it, and play it if it is open. */
    point(id) {
        const col = this.columns.findIndex(c => c.main.id === id || c.branches.some(b => b.id === id));
        if (col === -1) return;
        const column = this.columns[col];
        const row = column.main.id === id ? 0 : column.branches.findIndex(b => b.id === id) + 1;
        const sameCard = this.cursor.col === col && this.cursor.row === row;
        this.cursor = { col, row };
        this.paint();
        if (sameCard || isUnlocked(id)) this.enter();
    }

    enter() {
        const picked = this.picked();
        if (!isUnlocked(picked.id)) {
            playSound('whoosh');
            this.cameras.main.shake(140, 0.004);
            return;
        }
        playSound('select');
        this.cameras.main.fadeOut(350, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            stopMusic();
            this.scene.start(picked.scenes[0]);
        });
    }

    update() {
        const { left, right, up, down } = this.cursors;
        if (Phaser.Input.Keyboard.JustDown(left)) this.move(-1, 0);
        else if (Phaser.Input.Keyboard.JustDown(right)) this.move(1, 0);
        else if (Phaser.Input.Keyboard.JustDown(up)) this.move(0, -1);
        else if (Phaser.Input.Keyboard.JustDown(down)) this.move(0, 1);
        else if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) this.enter();

        const target = this.targetScroll();
        this.cameras.main.scrollX += (target - this.cameras.main.scrollX) * 0.18;
    }
}
