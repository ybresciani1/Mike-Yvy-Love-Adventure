import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../constants.js';
import { ACTS, NODES, SPINE, branchesOf, node as nodeById } from '../chapters.js';
import { counts, isUnlocked, resumeNode, stateOf } from '../progress.js';
import { playSound } from '../audio/sfx.js';
import { playBlueTheme, stopMusic } from '../audio/music.js';
import { actionLabel, promptFontSize } from '../ui/touch.js';

const SERIF = 'Georgia, "Times New Roman", serif';

// One banner per act: what is behind the glass, and what colour the glass is.
const ACT_LOOK = {
    1: { name: 'Under a Red-Eye Sky', ink: '#eaf1ff', tint: 0x8ea8d8 },
    2: { name: 'Three Thousand Miles', ink: '#ffeede', tint: 0xe0896a },
    3: { name: 'Homecoming', ink: '#fff3dc', tint: 0xe8b86a }
};

// The art on each side quest's card, drawn from sprites the game already has.
const BRANCH_ART = {
    '2-2A': { sky: [0x241a2e, 0x3d2a44], items: [['wolf_statue', 0.5, 0.62, 1], ['leaded_window', 0.22, 0.5, 0.5], ['wolf_statue', 0.8, 0.62, 0.8]] },
    '2-2B': { sky: [0x8fc4e8, 0x4f8a34], items: [['giant_chair', 0.52, 0.56, 0.75], ['flower_heads_a', 0.2, 0.8, 1.2], ['flower_heads_b', 0.8, 0.82, 1.2]] },
    '2-2C': { sky: [0xa8d0ea, 0x6a8a52], items: [['torrey_pine', 0.34, 0.52, 0.7], ['sandstone_bluff', 0.74, 0.74, 0.55]] },
    '2-2D': { sky: [0x3a3f72, 0x1f2b57], items: [['sd_skyline', 0.5, 0.52, 0.6], ['plush_bunny', 0.3, 0.8, 1.3], ['plush_bunny', 0.68, 0.82, 1.1]] },
    '2-3A': { sky: [0x1d2140, 0x3a2a52], items: [['yvy_dino', 0.36, 0.6, 0.9], ['pinball_table', 0.7, 0.66, 0.9]] }
};

const BANNER = { x: 400, w: 700, h: 118, top: 150, gap: 134 };
// Nine chapters have to fit between the pinned banner and the footer band.
const ROW = { w: 340, h: 36, top: 204, gap: 39, x: 190, stagger: 26 };
const BRANCH_CARD = { w: 158, h: 214 };

/**
 * The chapter map, in three screens.
 *
 * The acts are panes of glass stacked in a case. Open one and it rises to the
 * top while that act's chapters cascade down the screen beneath it. Where a
 * chapter has side quests hanging off it, a slim gate sits under it, and that
 * opens a chooser of its own: the branches as cards, each playable in any
 * order, at any time, none of them in the way of the story.
 *
 * The running order lives in `src/chapters.js` and the states in
 * `src/progress.js`; this scene only draws them.
 */
export class MapScene extends Phaser.Scene {
    constructor() { super('MapScene'); }

    create() {
        this.cameras.main.setBackgroundColor('#0b0f1c');
        this.mode = 'acts';
        this.actCursor = 0;
        this.rowCursor = 0;
        this.branchCursor = 0;
        this.rows = [];
        this.branchCards = [];

        this.buildBackdrop();
        this.banners = ACTS.map((act, i) => this.buildBanner(act, i));
        this.rowLayer = this.add.container(0, 0).setVisible(false);
        this.branchLayer = this.add.container(0, 0).setVisible(false).setDepth(30);
        this.buildChrome();

        const resume = resumeNode();
        this.actCursor = Math.max(0, ACTS.findIndex(a => a.act === resume.act));

        this.cursors = this.input.keyboard.createCursorKeys();
        this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
        this.escKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

        this.paintActs();
        stopMusic();
        playBlueTheme();
    }

    // --- glass and scenery -----------------------------------------------------------

    buildBackdrop() {
        this.add.rectangle(400, 300, GAME_WIDTH, GAME_HEIGHT, 0x0b0f1c);
        [[0x16203c, 170], [0x1d1a30, 430]].forEach(([color, y]) => {
            this.add.ellipse(400, y, 1100, 420, color, 0.55);
        });
        for (let i = 0; i < 70; i++) {
            this.add.circle((i * 149) % GAME_WIDTH, (i * 97) % GAME_HEIGHT, i % 9 === 0 ? 2 : 1, 0xffffff, 0.22);
        }
    }

    /** A rounded pane: dark glass, a lit rim, a sheen along the top edge. */
    glass(container, x, y, w, h, tint, alpha = 0.12) {
        const radius = { tl: 10, tr: h / 2, bl: 10, br: h / 2 };
        const g = this.add.graphics();
        g.fillStyle(0x0d1322, 0.82);
        g.fillRoundedRect(x - w / 2, y - h / 2, w, h, radius);
        g.fillStyle(tint, alpha);
        g.fillRoundedRect(x - w / 2, y - h / 2, w, h, radius);
        g.lineStyle(1.5, tint, 0.7);
        g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, radius);
        g.fillStyle(0xffffff, 0.10);
        g.fillRoundedRect(x - w / 2 + 6, y - h / 2 + 5, w - 12, 10, 5);
        container.add(g);
        return g;
    }

    /** The view inside a banner, clipped to its window. */
    scenicFor(container, act, x, y, w, h) {
        const inset = this.add.container(0, 0);
        const left = x - w / 2;
        const top = y - h / 2;
        const put = (obj) => { inset.add(obj); return obj; };

        if (act === 1) {
            put(this.add.rectangle(x, y, w, h, 0x101a38));
            put(this.add.rectangle(x, top + h * 0.3, w, h * 0.6, 0x1b2a55, 0.8));
            for (let i = 0; i < 40; i++) {
                put(this.add.circle(left + (i * 83) % w, top + (i * 47) % h, i % 7 === 0 ? 2 : 1, 0xffffff, 0.5));
            }
            put(this.add.circle(left + w * 0.78, top + 30, 26, 0x2f4a86, 0.9));
            put(this.add.circle(left + w * 0.74, top + 24, 20, 0x3c5c9e, 0.7));
            put(this.add.image(left + w * 0.5, top + h * 0.62, 'cloud').setScale(1.4).setAlpha(0.22));
            put(this.add.image(left + w * 0.33, top + h * 0.42, 'airliner').setScale(0.8));
        } else if (act === 2) {
            put(this.add.rectangle(x, y, w, h, 0x2a1b2c));
            put(this.add.rectangle(x, top + h * 0.25, w, h * 0.5, 0x6b3550, 0.55));
            put(this.add.circle(left + w * 0.84, top + 34, 22, 0xd8604a, 0.85));
            put(this.add.circle(left + w * 0.84, top + 34, 32, 0xd8604a, 0.22));
            put(this.add.image(left + w * 0.52, top + h * 0.72, 'night_skyline').setScale(1.1).setAlpha(0.9));
            put(this.add.rectangle(x, top + h - 14, w, 28, 0x16101f, 0.7));
        } else {
            put(this.add.rectangle(x, y, w, h, 0x3a2a18));
            put(this.add.rectangle(x, top + h * 0.3, w, h * 0.6, 0xc27a3a, 0.45));
            put(this.add.circle(left + w * 0.2, top + h * 0.52, 34, 0xffd27a, 0.5));
            put(this.add.circle(left + w * 0.2, top + h * 0.52, 20, 0xfff0c4, 0.78));
            put(this.add.image(left + w * 0.62, top + h * 0.66, 'sd_skyline').setScale(1.05).setAlpha(0.75));
            put(this.add.image(left + w * 0.88, top + h * 0.54, 'palm_tree').setScale(0.42).setAlpha(0.9));
            put(this.add.rectangle(x, top + h - 12, w, 24, 0x2a1d10, 0.7));
        }

        const mask = this.add.graphics().setVisible(false);
        mask.fillStyle(0xffffff);
        mask.fillRoundedRect(left, top, w, h, { tl: 6, tr: h / 2 - 6, bl: 6, br: h / 2 - 6 });
        inset.setMask(mask.createGeometryMask());
        container.add(inset);
        return inset;
    }

    buildBanner(act, index) {
        const look = ACT_LOOK[act.act];
        const y = BANNER.top + index * BANNER.gap;
        const container = this.add.container(0, 0);

        this.glass(container, BANNER.x, y, BANNER.w + 26, BANNER.h + 22, look.tint, 0.10);
        this.scenicFor(container, act.act, BANNER.x + 10, y, BANNER.w - 10, BANNER.h - 14);

        const left = BANNER.x - BANNER.w / 2;
        for (let i = 0; i < 7; i++) {
            container.add(this.add.rectangle(left + 8 + i * 7, y - BANNER.h / 2 - 2, 4, 3, 0xffffff, 0.3));
        }
        container.add(this.add.text(left + 8, y - BANNER.h / 2 + 6, `ACT ${act.act}`, {
            fontSize: '9px', color: '#ffffff', fontStyle: 'bold'
        }).setAlpha(0.55));

        const cap = this.add.text(left + 30, y - 8, look.name.charAt(0), {
            fontFamily: SERIF, fontSize: '52px', color: look.ink
        }).setOrigin(0, 0.5).setShadow(0, 2, '#000000', 8);
        const rest = this.add.text(cap.x + cap.width - 6, y + 4, look.name.slice(1), {
            fontFamily: SERIF, fontSize: '27px', color: look.ink
        }).setOrigin(0, 0.5).setShadow(0, 2, '#000000', 8);
        const sub = this.add.text(left + 32, y + 30, act.title, { fontSize: '11px', color: '#d7e0f2' })
            .setAlpha(0.8);
        const tally = this.add.text(BANNER.x + BANNER.w / 2 - 96, y - 24, '', {
            fontSize: '10px', color: '#e1c699'
        }).setOrigin(1, 0.5);
        const chevron = this.add.text(BANNER.x + BANNER.w / 2 - 46, y + 4, '⌄', {
            fontSize: '34px', color: look.ink
        }).setOrigin(0.5);
        container.add([cap, rest, sub, tally, chevron]);

        const ring = this.add.graphics();
        ring.lineStyle(2, 0xffffff, 0.85);
        ring.strokeRoundedRect(
            BANNER.x - (BANNER.w + 30) / 2, y - (BANNER.h + 26) / 2, BANNER.w + 30, BANNER.h + 26,
            { tl: 12, tr: (BANNER.h + 26) / 2, bl: 12, br: (BANNER.h + 26) / 2 }
        );
        container.add(ring);

        const hit = this.add.rectangle(BANNER.x, y, BANNER.w + 26, BANNER.h + 22, 0xffffff, 0.001)
            .setInteractive({ useHandCursor: true });
        hit.on('pointerdown', () => {
            if (this.mode !== 'acts') return;
            this.actCursor = index;
            this.paintActs();
            this.openAct();
        });
        container.add(hit);

        return { act, index, container, chevron, ring, tally, homeY: y };
    }

    buildChrome() {
        this.add.rectangle(400, 26, GAME_WIDTH, 52, 0x070a14, 0.9).setDepth(40);
        this.add.text(28, 12, 'Their Story', {
            fontFamily: SERIF, fontSize: '20px', color: '#f3ead9'
        }).setDepth(41);
        this.progressPill = this.add.text(GAME_WIDTH - 28, 22, '', {
            fontSize: '12px', color: '#e1c699', backgroundColor: '#1a2133', padding: { x: 10, y: 4 }
        }).setOrigin(1, 0.5).setDepth(41);
        this.back = this.add.text(150, 22, '‹  Back', { fontSize: '12px', color: '#9fb0d0' })
            .setOrigin(0, 0.5).setDepth(41).setVisible(false)
            .setInteractive({ useHandCursor: true });
        this.back.on('pointerdown', () => this.goBack());

        this.add.rectangle(400, 574, GAME_WIDTH, 52, 0x070a14, 0.9).setDepth(40);
        this.footTitle = this.add.text(28, 556, '', {
            fontSize: '13px', color: '#f3ead9', fontStyle: 'bold'
        }).setDepth(41);
        this.footBlurb = this.add.text(28, 576, '', { fontSize: '11px', color: '#9fb0d0' }).setDepth(41);
        this.footHint = this.add.text(GAME_WIDTH - 28, 566, '', {
            fontSize: promptFontSize('12px'), color: '#e1c699'
        }).setOrigin(1, 0.5).setDepth(41);
    }

    // --- screen one: the acts ----------------------------------------------------------

    paintActs() {
        this.mode = 'acts';
        this.back.setVisible(false);
        this.rowLayer.setVisible(false);
        this.branchLayer.setVisible(false);

        this.banners.forEach((banner, i) => {
            const nodes = NODES.filter(n => n.act === banner.act.act);
            const done = nodes.filter(n => stateOf(n.id) === 'completed').length;
            const open = nodes.some(n => stateOf(n.id) !== 'locked');
            banner.container.setVisible(true).setAlpha(open ? 1 : 0.4);
            banner.container.y = 0;
            banner.tally.setText(open ? `${done} / ${nodes.length} played` : 'Locked');
            banner.chevron.setText('⌄').setAlpha(open ? 0.9 : 0.3);
            banner.ring.setVisible(i === this.actCursor);
        });

        const act = ACTS[this.actCursor];
        const nodes = NODES.filter(n => n.act === act.act);
        const open = nodes.some(n => stateOf(n.id) !== 'locked');
        this.footTitle.setText(`Act ${act.act} — ${act.title}`);
        this.footBlurb.setText(open
            ? `${nodes.filter(n => n.type === 'main').length} chapters · ${nodes.filter(n => n.type === 'side').length} side quests`
            : 'Play the act before this one to open it.');
        this.footHint.setText(open ? `Open (${actionLabel()})` : 'Locked')
            .setColor(open ? '#e1c699' : '#7c879e');
        this.updatePill();
    }

    updatePill() {
        const c = counts();
        this.progressPill.setText(`Chapter ${c.mainDone} / ${c.mainTotal}  ·  Side ${c.sideDone} / ${c.sideTotal}`);
    }

    // --- screen two: one act, dropped open ---------------------------------------------

    openAct() {
        const act = ACTS[this.actCursor];
        const chapters = SPINE.filter(n => n.act === act.act);
        if (!chapters.some(n => stateOf(n.id) !== 'locked')) {
            playSound('whoosh');
            this.cameras.main.shake(130, 0.004);
            return;
        }
        playSound('select');
        this.mode = 'act';
        this.rowCursor = Math.max(0, chapters.findIndex(n => stateOf(n.id) !== 'completed'));
        this.back.setVisible(true).setText('‹  All acts');

        this.banners.forEach((banner, i) => {
            banner.ring.setVisible(false);
            if (i === this.actCursor) {
                banner.chevron.setText('⌃');
                this.tweens.add({
                    targets: banner.container, y: 112 - banner.homeY, duration: 260, ease: 'Sine.easeOut'
                });
            } else {
                this.tweens.add({
                    targets: banner.container, alpha: 0, duration: 180,
                    onComplete: () => banner.container.setVisible(false)
                });
            }
        });

        this.buildRows(chapters);
        this.rowLayer.setVisible(true).setAlpha(0);
        this.tweens.add({ targets: this.rowLayer, alpha: 1, duration: 260, delay: 120 });
        this.paintRows();
    }

    buildRows(chapters) {
        this.rowLayer.removeAll(true);
        this.rows = chapters.map((n, i) => {
            const y = ROW.top + i * ROW.gap;
            const x = ROW.x + i * ROW.stagger;
            const card = this.add.container(x, y).setAngle(-2);
            const g = this.add.graphics();
            const num = this.add.text(-ROW.w / 2 + 14, -2, n.id, {
                fontFamily: SERIF, fontSize: '18px', color: '#ffffff'
            }).setOrigin(0, 0.5);
            const kind = this.add.text(-ROW.w / 2 + 16 + num.width + 6, 0, 'story', {
                fontSize: '9px', color: '#cbd4e8'
            }).setOrigin(0, 0.5).setAlpha(0.75);
            const title = this.add.text(-ROW.w / 2 + 104, 0, n.title, {
                fontSize: '13px', color: '#f6f1e6', fontStyle: 'bold'
            }).setOrigin(0, 0.5);
            const mark = this.add.text(ROW.w / 2 - 14, 0, '', { fontSize: '14px' }).setOrigin(1, 0.5);
            card.add([g, num, kind, title, mark]);

            const hit = this.add.rectangle(0, 0, ROW.w, ROW.h + 8, 0xffffff, 0.001)
                .setInteractive({ useHandCursor: true });
            hit.on('pointerdown', () => {
                const again = this.rowCursor === i;
                this.rowCursor = i;
                this.paintRows();
                if (again || isUnlocked(n.id)) this.enterNode(n);
            });
            card.add(hit);
            this.rowLayer.add(card);

            // A gate under any chapter that has branches, in the way the
            // reference does it: the spine never waits for them.
            const branches = branchesOf(n.id);
            let gate = null;
            if (branches.length) {
                // Beside the chapter, not beneath it: the next chapter's card
                // sits only 40px below, and a gate under one would be buried.
                gate = this.add.container(x + ROW.w / 2 + 96, y);
                const gg = this.add.graphics();
                gg.lineStyle(1.5, 0xc8a6ec, 0.9);
                gg.lineBetween(-96, 0, -70, 0);
                gg.fillStyle(0x2a2140, 0.95);
                gg.fillRoundedRect(-68, -11, 150, 22, 11);
                gg.lineStyle(1.5, 0xc8a6ec, 0.9);
                gg.strokeRoundedRect(-68, -11, 150, 22, 11);
                const label = this.add.text(-58, 0, `${branches.length} side quests  »`, {
                    fontSize: '11px', color: '#efe4fb'
                }).setOrigin(0, 0.5);
                gate.add([gg, label]);
                const ghit = this.add.rectangle(7, 0, 150, 24, 0xffffff, 0.001)
                    .setInteractive({ useHandCursor: true });
                ghit.on('pointerdown', () => this.openBranches(n));
                gate.add(ghit);
                this.rowLayer.add(gate);
            }

            return { node: n, card, g, title, num, mark, gate, branches };
        });
    }

    paintRows() {
        this.rows.forEach((row, i) => {
            const state = stateOf(row.node.id);
            const chosen = i === this.rowCursor;
            const look = state === 'locked'
                ? { fill: 0x161b2a, line: 0x39425a, ink: '#73809c' }
                : state === 'completed'
                    ? { fill: 0x1d3328, line: 0x7fd3a6, ink: '#dff3e7' }
                    : { fill: 0x1b2540, line: 0xe1c699, ink: '#f6f1e6' };

            row.g.clear();
            row.g.fillStyle(0x000000, 0.35);
            row.g.fillRoundedRect(-ROW.w / 2 + 3, -ROW.h / 2 + 4, ROW.w, ROW.h, 9);
            row.g.fillStyle(look.fill, 0.96);
            row.g.fillRoundedRect(-ROW.w / 2, -ROW.h / 2, ROW.w, ROW.h, 9);
            row.g.lineStyle(chosen ? 2.5 : 1.5, look.line, chosen ? 1 : 0.7);
            row.g.strokeRoundedRect(-ROW.w / 2, -ROW.h / 2, ROW.w, ROW.h, 9);
            row.g.fillStyle(look.line, 0.85);
            row.g.fillRect(-ROW.w / 2 + 5, -ROW.h / 2 + 7, 3, ROW.h - 14);

            row.title.setColor(look.ink);
            row.num.setColor(state === 'locked' ? '#73809c' : '#ffffff');
            row.mark.setText(state === 'completed' ? '✓' : state === 'locked' ? '✕' : '▶');
            row.mark.setColor(state === 'completed' ? '#7fd3a6' : state === 'locked' ? '#55607a' : '#e1c699');
            row.card.setScale(chosen ? 1.04 : 1);

            if (row.gate) {
                const open = row.branches.some(b => stateOf(b.id) !== 'locked');
                const left = row.branches.filter(b => stateOf(b.id) !== 'completed').length;
                row.gate.setAlpha(open ? 1 : 0.35);
                row.gate.list[1].setText(open
                    ? `${left ? `${left} side quests` : 'side quests'}  »`
                    : 'side quests locked');
            }
        });

        const picked = this.rows[this.rowCursor].node;
        const state = stateOf(picked.id);
        this.footTitle.setText(`${picked.id}  ${picked.title}`);
        this.footBlurb.setText(picked.blurb);
        this.footHint.setText(state === 'locked'
            ? 'Locked — play the chapter before it'
            : `${state === 'completed' ? 'Play again' : 'Play'} (${actionLabel()})`)
            .setColor(state === 'locked' ? '#7c879e' : '#e1c699');
        this.updatePill();
    }

    // --- screen three: choose a branch ---------------------------------------------------

    openBranches(parent) {
        const branches = branchesOf(parent.id);
        if (!branches.length) return;
        if (!branches.some(b => stateOf(b.id) !== 'locked')) {
            playSound('whoosh');
            this.cameras.main.shake(130, 0.004);
            return;
        }
        playSound('select');
        this.mode = 'branches';
        this.branchParent = parent;
        this.branchCursor = Math.max(0, branches.findIndex(b => stateOf(b.id) !== 'completed'));
        this.back.setText('‹  Back to the chapters').setVisible(true);
        this.rowLayer.setVisible(false);
        this.banners.forEach(b => b.container.setVisible(false));

        this.buildBranchCards(parent, branches);
        this.branchLayer.setVisible(true).setAlpha(0);
        this.tweens.add({ targets: this.branchLayer, alpha: 1, duration: 220 });
        this.paintBranches();
    }

    buildBranchCards(parent, branches) {
        this.branchLayer.removeAll(true);
        this.branchLayer.add(this.add.rectangle(400, 300, GAME_WIDTH, GAME_HEIGHT, 0x070b16, 0.92));

        const head = this.add.text(400, 86, 'Choose a side quest', {
            fontFamily: SERIF, fontSize: '26px', color: '#f4e3bd'
        }).setOrigin(0.5).setShadow(0, 2, '#000000', 8);
        const sub = this.add.text(400, 112, `off ${parent.id}  ${parent.title}`, {
            fontSize: '12px', color: '#9fb0d0'
        }).setOrigin(0.5);
        const rule = this.add.graphics();
        rule.lineStyle(1, 0xe1c699, 0.5);
        rule.lineBetween(250, 128, 550, 128);
        this.branchLayer.add([head, sub, rule]);

        const spread = Math.min(branches.length, 4);
        const stepX = spread > 1 ? 540 / (spread - 1) : 0;
        this.branchCards = branches.map((b, i) => {
            const x = spread > 1 ? 130 + i * stepX : 400;
            const y = 300 + (i % 2 ? 26 : -14);
            // Three layers, in this order: the pane, the art in its window,
            // then the lettering — the art went under the pane otherwise.
            const g = this.add.graphics().setPosition(x, y); // drawn in card-local coordinates
            this.branchLayer.add(g);
            const card = this.add.container(x, y);

            const art = this.add.container(0, 0);
            const look = BRANCH_ART[b.id] ?? { sky: [0x1b2540, 0x121a2e], items: [] };
            art.add(this.add.rectangle(x, y + 10, BRANCH_CARD.w - 16, 80, look.sky[0]));
            art.add(this.add.rectangle(x, y + 32, BRANCH_CARD.w - 16, 36, look.sky[1], 0.9));
            look.items.forEach(([key, fx, fy, scale]) => {
                art.add(this.add.image(
                    x - (BRANCH_CARD.w - 16) / 2 + (BRANCH_CARD.w - 16) * fx,
                    y - 30 + 80 * fy, key
                ).setScale(scale));
            });
            const mask = this.add.graphics().setVisible(false);
            mask.fillStyle(0xffffff);
            mask.fillRoundedRect(x - (BRANCH_CARD.w - 16) / 2, y - 30, BRANCH_CARD.w - 16, 80, 4);
            art.setMask(mask.createGeometryMask());
            this.branchLayer.add(art);

            const num = this.add.text(-BRANCH_CARD.w / 2 + 10, -BRANCH_CARD.h / 2 + 14,
                String(i + 1).padStart(2, '0'), {
                    fontFamily: SERIF, fontSize: '26px', color: '#dfe7f6'
                }).setOrigin(0, 0.5).setAlpha(0.9);
            const title = this.add.text(0, -BRANCH_CARD.h / 2 + 44, b.title, {
                fontSize: '13px', color: '#f4e3bd', fontStyle: 'bold', align: 'center',
                wordWrap: { width: BRANCH_CARD.w - 24 }
            }).setOrigin(0.5, 0);
            const blurb = this.add.text(0, 56, b.blurb, {
                fontSize: '10px', color: '#dce4f4', align: 'center',
                wordWrap: { width: BRANCH_CARD.w - 26 }
            }).setOrigin(0.5, 0);
            const ribbon = this.add.container(BRANCH_CARD.w / 2 - 26, -BRANCH_CARD.h / 2 + 4);
            const rg = this.add.graphics();
            rg.fillStyle(0xe8c25a, 0.96);
            rg.fillRoundedRect(-24, -10, 48, 20, 10);
            ribbon.add([rg, this.add.text(0, 0, 'New', {
                fontSize: '11px', color: '#3a2a10', fontStyle: 'bold'
            }).setOrigin(0.5)]);
            const mark = this.add.text(0, BRANCH_CARD.h / 2 - 14, '', {
                fontSize: '11px', color: '#9fb0d0'
            }).setOrigin(0.5);
            card.add([num, title, blurb, ribbon, mark]);

            const hit = this.add.rectangle(0, 0, BRANCH_CARD.w, BRANCH_CARD.h, 0xffffff, 0.001)
                .setInteractive({ useHandCursor: true });
            hit.on('pointerdown', () => {
                const again = this.branchCursor === i;
                this.branchCursor = i;
                this.paintBranches();
                if (again || isUnlocked(b.id)) this.enterNode(b);
            });
            card.add(hit);

            this.branchLayer.add(card);
            return { node: b, card, g, ribbon, mark, title };
        });

        const note = this.add.text(400, 524,
            'Each one is optional, and none of them closes. Play them in any order, any time.', {
                fontSize: '11px', color: '#9fb0d0'
            }).setOrigin(0.5);
        this.branchLayer.add(note);
    }

    paintBranches() {
        this.branchCards.forEach((entry, i) => {
            const state = stateOf(entry.node.id);
            const chosen = i === this.branchCursor;
            const line = state === 'locked' ? 0x39425a : state === 'completed' ? 0x7fd3a6 : 0xc8a6ec;

            entry.g.clear();
            entry.g.fillStyle(0x0d1322, 0.94);
            entry.g.fillRoundedRect(-BRANCH_CARD.w / 2, -BRANCH_CARD.h / 2, BRANCH_CARD.w, BRANCH_CARD.h, 6);
            entry.g.lineStyle(chosen ? 2.5 : 1.5, line, chosen ? 1 : 0.65);
            entry.g.strokeRoundedRect(-BRANCH_CARD.w / 2, -BRANCH_CARD.h / 2, BRANCH_CARD.w, BRANCH_CARD.h, 6);
            entry.g.fillStyle(line, 0.25);
            entry.g.fillRect(-BRANCH_CARD.w / 2 + 6, -BRANCH_CARD.h / 2 + 30, BRANCH_CARD.w - 12, 2);

            entry.ribbon.setVisible(state === 'unlocked');
            entry.mark.setText(state === 'completed' ? '✓  played' : state === 'locked' ? '✕  locked' : '')
                .setColor(state === 'completed' ? '#7fd3a6' : '#73809c');
            entry.card.setAlpha(state === 'locked' ? 0.55 : 1);
            entry.card.setScale(chosen ? 1.05 : 1);
        });

        const picked = this.branchCards[this.branchCursor].node;
        const state = stateOf(picked.id);
        this.footTitle.setText(`${picked.id}  ${picked.title}`);
        this.footBlurb.setText(picked.blurb);
        this.footHint.setText(state === 'locked'
            ? `Locked — play ${picked.parent} first`
            : `${state === 'completed' ? 'Play again' : 'Play'} (${actionLabel()})`)
            .setColor(state === 'locked' ? '#7c879e' : '#e1c699');
        this.updatePill();
    }

    // --- moving about ---------------------------------------------------------------

    enterNode(n) {
        if (!isUnlocked(n.id)) {
            playSound('whoosh');
            this.cameras.main.shake(140, 0.004);
            return;
        }
        playSound('select');
        this.cameras.main.fadeOut(350, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            stopMusic();
            this.scene.start(n.scenes[0]);
        });
    }

    goBack() {
        if (this.mode === 'branches') {
            playSound('step');
            this.branchLayer.setVisible(false);
            this.mode = 'act';
            this.back.setText('‹  All acts');
            this.rowLayer.setVisible(true);
            this.banners[this.actCursor].container.setVisible(true).setAlpha(1);
            this.paintRows();
            return;
        }
        if (this.mode === 'act') {
            playSound('step');
            this.rowLayer.setVisible(false);
            this.banners.forEach(banner => {
                this.tweens.killTweensOf(banner.container);
                banner.container.setVisible(true).setAlpha(1);
                banner.container.y = 0;
                banner.chevron.setText('⌄');
            });
            this.paintActs();
        }
    }

    update() {
        const { left, right, up, down } = this.cursors;
        const pressed = (key) => Phaser.Input.Keyboard.JustDown(key);

        if (this.mode === 'acts') {
            if (pressed(up)) { this.actCursor = Math.max(0, this.actCursor - 1); playSound('step'); this.paintActs(); }
            else if (pressed(down)) { this.actCursor = Math.min(ACTS.length - 1, this.actCursor + 1); playSound('step'); this.paintActs(); }
            else if (pressed(this.spaceKey) || pressed(right)) this.openAct();
            return;
        }

        if (this.mode === 'act') {
            if (pressed(up)) { this.rowCursor = Math.max(0, this.rowCursor - 1); playSound('step'); this.paintRows(); }
            else if (pressed(down)) { this.rowCursor = Math.min(this.rows.length - 1, this.rowCursor + 1); playSound('step'); this.paintRows(); }
            else if (pressed(right)) {
                const row = this.rows[this.rowCursor];
                if (row.branches.length) this.openBranches(row.node);
            } else if (pressed(this.spaceKey)) this.enterNode(this.rows[this.rowCursor].node);
            else if (pressed(left) || pressed(this.escKey)) this.goBack();
            return;
        }

        if (pressed(left)) {
            if (this.branchCursor === 0) this.goBack();
            else { this.branchCursor -= 1; playSound('step'); this.paintBranches(); }
        } else if (pressed(right)) {
            this.branchCursor = Math.min(this.branchCards.length - 1, this.branchCursor + 1);
            playSound('step');
            this.paintBranches();
        } else if (pressed(this.spaceKey)) this.enterNode(this.branchCards[this.branchCursor].node);
        else if (pressed(this.escKey) || pressed(up)) this.goBack();
    }
}
