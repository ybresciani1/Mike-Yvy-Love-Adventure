# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A Phaser 3 browser game — a linear, story-driven pixel-art RPG about Mike & Yvy. Vite builds it to a static bundle in `dist/`, which is what Vercel serves (`vercel.json` pins the framework preset, build command, and output directory).

The game was originally a single 2,400-line `index.html`; it now lives in ES modules under `src/`. `index.html` is only the page shell — the DOM overlay markup plus the module entry point.

## Commands

```bash
nvm use          # Node 24.15.0, pinned in .nvmrc (Vite 8 needs Node 20+)
npm install
npm run dev      # Vite dev server on :5173
npm run build    # production bundle to dist/
npm run preview  # serve the built bundle
npm test         # vitest, single run
npm run test:watch
```

Run one test file or one test:

```bash
npx vitest run tests/dialogue.test.js
npx vitest run -t "types the line out"
```

## Developer tools

`src/dev/devtools.js` — a chapter select for jumping straight to a scene without replaying the story, in two shapes:

- **A dropdown on the title screen**, top right, labelled `DEV`. Visible, so the chapters are there to browse without knowing the key. It shows only while `TitleScene` is the running scene — tracked on the game's `poststep` event rather than scene lifecycle events, whose ordering around `status` is easy to get subtly wrong.
- **An overlay on `` ` ``**, anywhere in the game. Arrow keys / PageUp / PageDown to move, ENTER or a click to jump, `` ` `` or ESC to close. It opens on whichever chapter is playing.

The title screen starts the game on any pointerdown or SPACE, so the dropdown stops its own keystrokes from bubbling to the window listener Phaser uses — otherwise SPACE to open the dropdown would also start the game, and the arrow keys picking an option would leak through. The overlay has the same problem more broadly and solves it by switching each running scene's `KeyboardPlugin` off while it is open; stopping the event is not enough on its own, since that only wins if the listener happens to run before Phaser's. Note `resetKeys` and `enabled` live on the scene's `KeyboardPlugin` — `game.input.keyboard` is the game-level `KeyboardManager` and has neither.

The same jump is on the console, along with `window.game` and a `listScenes()` helper:

```js
gotoScene('ThanksgivingScene')
gotoScene('ClubScene', { keepState: true })
```

Use these rather than `game.scene.start(key)`. On the global SceneManager `start()` runs the target **alongside** whatever is already active, and two live scenes share one keyboard and one DOM dialogue box — the older scene's overlap handlers keep firing dialogue over the new scene (marine lines from `BarScene` appearing in the restaurant, say). `gotoScene` stops every running scene first, and also does the tidying a normal transition would: `stopMusic()`, hiding every DOM overlay a scene can leave showing, and `resetGameState()` so the chapter plays from its own beginning (pass `{ keepState: true }` to keep the current flags). Normal play never hits the overlap problem, because `this.scene.start()` inside a scene stops the caller.

**None of this ships**, the visible dropdown included. `main.js` imports the module dynamically from inside an `import.meta.env.DEV` branch, which Vite replaces with `false` for `npm run build` — the branch and its import are dropped, and the production bundle comes out byte-identical to one built without `src/dev` at all. Both the dropdown and the overlay build their own DOM with `createElement` rather than markup in `index.html`, so the page shell the public downloads has no trace of them either. Keep both properties: never import `src/dev/` from anything that ships, and don't move any of this markup into `index.html`. `tests/devtools.test.js` guards them.

Because a jump skips the scene that would normally have run first, two things are worth knowing. `generateTextures` only runs in `TitleScene.preload` and `AirportScene.preload`, so jumping works only once one of those has booted — which the title screen always does. And a chapter that expects story flags from earlier will see them reset; that is the intent, but `{ keepState: true }` is there when it isn't.

## Architecture

```
index.html               page shell: DOM overlay markup + <script type="module" src="/src/main.js">
src/main.js              Phaser config, boots the game
src/dev/devtools.js      chapter select + console helpers; dev builds only
src/constants.js         GAME_WIDTH/HEIGHT, TILE_SIZE, COLORS
src/state.js             gameState story flags + resetGameState
src/chapters.js          the chapter graph: the main spine and the side quests
src/progress.js          which nodes are locked, unlocked or completed; kept in localStorage
src/flow.js              advance(scene) — how every chapter ends
src/assets.js            the portraits, and the one remaining remote PNG (the turkey)
src/audio/context.js     lazily created AudioContext
src/audio/sfx.js         playSound
src/audio/music.js       play*Theme, stopMusic, fadeOutMusic
src/ui/dialogue.js       showDialogue, isDialogueOpen, portraitFor
src/ui/touch.js          phone controls: the on-screen pad, and fitting the frame to the screen
src/ui/audioControls.js  the speaker in the corner: mute and volume, in every scene
src/entities/Player.js   the movable character
src/entities/solids.js   addSolid — furniture the player walks around rather than over
src/fx/keys.js           names the texture pass and the effects share; imports no Phaser
src/fx/contactShadows.js scene plugin: a soft shadow under every character
src/fx/walkCycles.js     scene plugin: plays a walk animation while a character moves
src/textures/            generateTextures — all ~96 sprites, drawn in code
src/scenes/              MapScene (the hub) + 38 story scenes + index.js (the registry)
```

### Hybrid DOM + canvas UI
The dialogue box, `PRESS SPACE` interaction hint, airport scrolling banner, wardrobe modal, and restaurant menu are **HTML elements in `index.html`**, not Phaser objects. Scenes drive them with `document.getElementById(...).style.display`. Consequences:
- `isDialogueOpen()` from `ui/dialogue.js` is the global input gate — `Player.update` returns early while it's true, and `showDialogue` refuses to open a second box.
- `showDialogue(text, callback)` types text out character-by-character and waits for SPACE. It picks the portrait by **prefix-matching the dialogue text** (`portraitFor`) — new lines that should show a portrait must start with a recognized prefix (`"Mike:"`, `"Yvy:"`, `"Aiden:"`, plus a few narration variants) or be added to `PORTRAIT_PREFIXES`.
- Multi-line conversations are nested `showDialogue(..., () => showDialogue(...))` callbacks; longer sequences use a `sequence` array plus a recursive `nextStep` (see `MovieScene.startMovie`).
- Modals lock the player with `this.player.isLocked = true` and wire `onclick` handlers imperatively each time they open.
- Adding an element id to the game code means adding it to `index.html`; `tests/sceneFlow.test.js` enforces that.

### Phones

`src/ui/touch.js`, installed from `main.js`, is the whole of the mobile
support. It never touches Phaser or a scene:

- **The controls are a keyboard.** The D-pad and the `A`/`B` buttons dispatch
  synthetic `ArrowLeft`/`Space`/`KeyF` events at `document`, so every
  `cursors.left.isDown` and `JustDown(this.spaceKey)` in the 39 scenes, and the
  SPACE listener that dismisses a line, keeps working with no per-scene wiring.
  Phaser's `KeyboardManager` listens on `window` and reads only the legacy
  `event.keyCode`, which several browsers drop from the `KeyboardEvent` init
  dictionary — `sendKey` redefines it on the event when the constructor ignored
  it. Dispatching at `document` reaches both listeners, since `window` is the
  next step in that event's path.
- **The frame scales as one piece.** The game stays 800x600 and the container —
  canvas and every DOM overlay together — is scaled by a CSS transform, with
  `--game-scale` and `--game-shift` set from JS. Resizing the canvas instead
  would leave the dialogue box, the banner and the modals laid out for a size
  the canvas no longer is. Phaser derives its own pointer scaling from the
  canvas bounding rect, which a CSS transform is part of, so taps still land
  where they look — but the rect is cached, so `fit()` calls `scale.refresh()`.
  The scale is capped at 1, which is what keeps the desktop exactly as it was.
- **Touch mode is a decision, not a build.** `(pointer: coarse)` settles it
  before the title screen draws; a touchscreen laptop reports a mouse and only
  gets the controls once someone touches the glass. `isTouchMode()` is why the
  title screen can name the controls the player actually has.

`B` is `F`, the only key besides SPACE the game asks for: `ClubScene` and `NovaScene`
read `fKey.isDown` to keep Mike dancing, so the button is *held* rather than tapped —
which is why both buttons go through the same `hold()` as the pad. It is hidden
everywhere else rather than sitting there doing nothing: the club and NOVA
each put it up with `showDanceButton(true)` and take it down on their own `shutdown`, which
covers every exit the scene has. Hiding it releases the key, so a thumb still on
the button when the scene ends cannot leave `F` stuck down. `tests/touch.test.js`
scans the scenes to check the two dancing scenes are the only ones that show it and that it is
always paired with the shutdown that hides it again.

**Prompts drawn on the canvas name their key through two helpers**, since a
phone has neither a SPACE bar nor the pixels to read 16px at a 0.46 scale:
`actionLabel()` gives "Space" or "A", and `promptFontSize(base)` scales a
prompt up on touch while keeping prompts in proportion to each other. Fifteen
scenes print such a prompt — `ClubScene`, `PizzaScene`, `MorningScene`,
`MovieScene`, `ThanksgivingScene`, `CoinOpScene`, `FifthRoseScene`, `MisterAsScene`, `NovaScene`, `RaisedByWolvesScene`,
`WolvesBarScene`, `FlowerFieldsScene`, `CafeSecretScene`, `TorreyPinesScene`, `FiftyFourthScene` — and all of
them go through the helpers; the club and NOVA add "Hold B" for the dance key on top.
`tests/touch.test.js` fails any scene that spells a key name into a prompt
without importing `ui/touch.js`, which is what would put "(Space)" back in front
of a player who has no such key.

The controls live in `index.html` like the rest of the overlay, but *outside*
`#game-container`, so they stay thumb-sized however far the game is scaled
down. In portrait they take a strip below the game (`fit()` shifts the game up
by half of it); in landscape there is no height to spare, so they sit over the
letterbox at either side.

### Lighting and motion, without touching a scene

Two things every scene wants and none of them should have to ask for: people
standing on the floor rather than hovering over it, and feet that move when the
character does. Both are **Phaser scene plugins**, registered once in the game
config in `main.js`, which Phaser then installs into all 38 scenes.

That is the shape to copy for anything of this kind. A per-scene opt-in goes
stale the first time a scene is added, and an effect that is missing from one
scene in ten is worse than not having it.

- `src/fx/contactShadows.js` parks a `contact_shadow` under every figure in
  `GROUNDED_TEXTURES` and keeps it there — position, scale, visibility and alpha
  all follow the owner, so a shadow fades out with a figure that fades and
  shrinks with one scaled into the distance.
- `src/fx/walkCycles.js` plays a character's walk whenever the sprite is
  somewhere else than it was last frame. Driving it off movement rather than
  off input is what makes it work for the arrow keys, the phone D-pad and the
  tweens the cutscenes walk people around with, all at once.

Both hook `addedtoscene` rather than `create`, so they catch the people a scene
brings on later from a tween or a timer — which is most of the crowds.

Two details worth keeping:

- **A shadow is put *below* its owner in the display list, not below its
  depth.** Matching the depth alone is not enough, because the shadow is created
  second and Phaser breaks a depth tie on list order; dropping the depth instead
  would bury the shadow under a floor drawn at the same depth.
- **The walk plugin re-reads the base texture whenever it is not the one
  playing.** That is what lets `ClubScene` swap in a dance pose mid-chapter: the
  pose becomes the base, has no cycle of its own, and is left alone until it
  changes back.

The names both ends need — texture keys, animation keys, frame suffixes — live
in `src/fx/keys.js`, which imports no Phaser, because `generateTextures` imports
it and has to stay testable without a canvas.

The third piece is not Phaser at all: `#scene-vignette` in `index.html` is a CSS
corner falloff laid over the canvas, below `#ui-layer` so it never touches the
dialogue box and inside `#game-container` so it scales with the frame on a
phone. It darkens and nothing else — a warm key light in the corner to match the
one the sprites are shaded for did nothing over a bright room and read as a
smudge over a night scene.

### Walk cycles

A walker is drawn three times — standing, mid-stride on the left foot, mid-stride
on the right — and Phaser plays stand → left → stand → right. That
step-together-step is what a front-facing figure reads as walking, and it needs
only two extra drawings per outfit.

In `generateTextures` the three frames come out of one description. `stride` is
0, -1 or +1; the limb helpers are the only things that read it; and
`walkCycle(key, draw)` runs `draw` three times, once per pose, registering the
animation at the end of the pass. So **to give a new outfit a walk, wrap its
drawing in `walkCycle` and change nothing else** — provided its limbs go through
one of the helpers.

There are five of those, between them covering every way the cast is built:
`drawLegs` (trousers and shoes), `drawHeeledLegs` (Yvy's dresses),
`drawBareLegs` (shorts and trainers), `drawLeggings` (leggings and high-tops),
plus `drawTorso`, `drawYvyArms` and `drawCuffedArms` for the arm swing. They
exist because each was four lines copied into every outfit that needed them,
and four lines copied nine times is four lines that cannot learn to move. At
stride 0 every one of them draws precisely what it drew before, so the standing
frames are unchanged.

All sixteen costumes walk: Mike's six outfits, `mike_tank`, `mike_hike`, Yvy's
four dresses, `yvy_flower`, `yvy_hike`, and both dinosaur suits. The dinosaurs
stride two pixels rather than one — the suit is half again everyone else's
size, and one pixel vanishes at that bulk. The seated poses (`*_sit`) are left
out: they go through `drawSeatedLegs`, which does not read `stride`.

`tests/fx.test.js` checks that every outfit the scenes put on the player has a
cycle, so a new costume cannot quietly stop his feet.

### Procedural textures
`generateTextures(scene)` draws all ~96 sprites pixel-by-pixel with a Phaser `Graphics` object and `generateTexture(key, w, h)`. It is only called in `TitleScene.preload` and `AirportScene.preload` — Phaser's TextureManager is game-global, so every later scene reuses those keys. **New art belongs in `generateTextures`, not in a per-scene preload.** The exceptions are the remote PNGs in `assets.js`, loaded by individual scene `preload()` methods.

There is one of those left, and it is the argument for keeping it that way:
`turkey` is fetched from `i.ibb.co`, and when that host is slow or down,
`ThanksgivingScene` is **black** until the loader gives up — twenty to thirty
seconds of nothing, not a missing sprite. A drawn texture cannot fail.

The household on 54th Street used to be seven more of them. `penny`, `bojji`,
`peaches`, `lychee`, `riot`, `beyonce` and `snow` are now drawn, which lost
four problems at once: the photos were upscaled and blurry next to pixel art,
three of them had the opaque grey rectangle a background remover leaves behind,
Lychee carried a stock watermark, and six scenes went black whenever `i.ibb.co`
did — Penny alone was preloaded by `BurialScene`, `DowntownScene`,
`FiftyFourthScene`, `HomeScene`, `HouseScene` and `PresentScene`.

Drawing an animal is not drawing a person, and the thing that decides whether
it reads is **which way it faces**. A quadruped in profile is a barrel and four
legs, and points none of what you recognise — eyes, ears, muzzle — at the
player; the first attempt gave a deer, a corgi with a bag, and a radiator. The
dogs and the cat face front like every other character in the game, and are
built out of the features in that order: ears first, then the mask or stripes,
then the muzzle. Bojji's snout drops *below* the skull rather than sitting as a
dark patch inside it, which is the single pixel-level change that turned him
from a bear into a dog. The hens are the exception and stay in profile, because
a chicken is a silhouette — crest, beak, wattle, tail — and front-on it is a
feathered ball.

One Phaser detail that bit repeatedly: `g.beginPath()` / `g.fill()` diagonals
are **antialiased**, which at 20 pixels across turns a triangular ear into a
grey smear, and in the dog's case into an antler. Everything curved or angled
in these sprites is stacked `fillRect` rows.

Penny is the hardest of the seven and took several passes, all of which are
worth knowing about because the next black dog will hit the same three walls.
Her ears go **on top of the skull and flush with its sides**, drawn after it so
their last rows overlap the crown — Lychee's shape exactly, a dark rim round a
lighter inner, just taller. Set beside the head rather than on it, they read as
a pair of raised arms however carefully they taper and however small the gap at
the temple. Her head has to be **black all the way down with the tan cut back
into it** — pips, a ring round each eye, the cheeks, the muzzle — because
laying a tan lower half under a black upper one gives two stacked bars rather
than a face. And on a black dog every feature has to be drawn in something
*lighter* than the ground: a dark nose on a dark muzzle is invisible, so hers
sits on the cream blaze.

Six of the seven walk (`walkCycle`, per "Walk cycles" above). Lychee does not:
she is drawn sitting, and a cat that walks sitting down is worse than one that
sits still.

### Gotchas that build and test clean

Scene files pack several statements onto one line. Appending a `//` comment to
the end of such a line comments out the rest of the chain — most often the
`this.physics.add.existing(zone, true)` that gives an interaction zone its
body. It parses, it builds, `npm test` passes, and the zone silently never
fires. Put the comment on its own line above.

Dialogue fired from a **timer** must survive a busy box. `showDialogue` returns
`false` and discards its callback if a box is already open, which kills the
rest of the chain — see `PizzaScene.saySoon`, which retries. A swallowed
keypress is harmless because the player presses again; a scheduled line has no
second chance.

Phaser tint multiplies, so it can only darken. A sprite that needs to be
lighter than its texture needs a new texture (`sidewalk_slab` exists because
`pavement` doubles as the road at night).

### Audio
No audio files. `playSound(type)` builds one-shot oscillators for SFX. Each `play*Theme()` holds a melody array and schedules notes via a recursive `playNote(idx)` with `setTimeout`, pushing nodes onto the module-level `currentMusicNodes`; `stopMusic()` / `fadeOutMusic(duration)` tear that list down. **Scenes must call `stopMusic()` before starting a scene with a different theme**, otherwise themes overlap — this is done inline at transition points, not automatically. The AudioContext is created lazily on first sound, since browsers suspend one created before a user gesture.

**One gain node carries the lot.** `masterGain()` in `audio/context.js` sits between
every oscillator and the speakers, and `src/ui/audioControls.js` drives it from a
mute button and a volume slider in `index.html` — outside `#game-container`, like the
phone controls, so it stays readable however far the frame is scaled down, and
DOM rather than Phaser, so it is on screen in every scene with no per-scene
wiring. The setting is kept in `localStorage` (wrapped in try/catch: a private
window can refuse). Both controls hand focus straight back, and a key pressed
while they still have it is let through to the game — otherwise SPACE would
press the button again instead of advancing a line, and the arrow keys would
move the slider instead of the player.

**A phone makes no sound until it is touched, and the permission lasts only as
long as the gesture.** `playSound`'s own `resume()` is not enough on its own:
by the time Phaser has processed a tap and reached game code, a frame has
passed and the gesture is over — which is why the game was silent on mobile.
`installAudioUnlock()` in `audio/context.js`, called from `main.js`, listens for
the gesture itself (capture phase, so the D-pad's `preventDefault` cannot get in
front of it), resumes the context and pushes a silent sample through it, which
is what iOS counts as unlocked. The listeners stay attached for the life of the
page rather than coming down after the first success: a phone suspends the
context again for a call or an app switch, and a game that had stopped
listening would be silent from then on.

Music started during that silence is lost — the melodies schedule each note
against a clock that is not running, and the drones get an envelope that has
already elapsed — so `music.js` remembers the theme that is meant to be playing
and starts it over when the audio comes up (`startTheme`, plus the
`onAudioUnlock` hook). `stopMusic()`/`fadeOutMusic()` clear that memory, so a
scene that deliberately went quiet is not resurrected.

One thing none of this can fix: on an iPhone, the hardware silent switch mutes
Web Audio outright. A player with the ringer switched off hears nothing no
matter what the page does.

### State
Two game-global mechanisms:
- `gameState` (`src/state.js`) — story flags (`hasTicket`, `securityCleared`, `clubProgress`, …). Scenes read and advance it; `resetGameState()` restores the initial values in place.
- `game.registry` — holds `playerOutfit`, set by the wardrobe modal in `MorningScene`. Every later scene recreates the player with `this.game.registry.get('playerOutfit') || 'mike_suit'`.

### Scene pattern
Scenes are near-uniform:
1. `create()` sets a camera background color, starts a theme, and builds the world from `add.rectangle`/`add.image`/`add.sprite` primitives.
2. Interactables are invisible trigger zones — `this.add.rectangle(x, y, w, h, 0xffff00, 0)` then `this.physics.add.existing(zone, true)`.
3. Interaction is `this.physics.add.overlap(this.player, zone, () => { if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) { ... } })`, usually guarded on a `gameState` flag it then advances.
4. `update()` calls `this.player.update(this.cursors)`, repositions "held item" sprites next to the player, and toggles the `interaction-hint` element from `this.physics.overlap(this.player, [...zones])`.

`AirportScene` is the most complete example. Cutscene-only scenes (`FlightScene`, `UberScene`, `DriveToHotelScene`) skip the player entirely and tween straight into the next `scene.start`.

**Solid furniture changes what an interaction zone has to cover.** Zones are
drawn centred on the thing they belong to, which works while the player can
stand on it. `addSolid(scene, x, y, w, h)` from `entities/solids.js` gives a
piece of furniture an invisible static body — the scene resets `this.solids` in
`create()` and `collideWithSolids` covers the lot with one collider — and from
then on the player is stopped *alongside* it, so the zone has to reach past the
body to find him there, without running into a neighbouring zone, since two
zones that overlap share one keypress. The numbers are worked out in the
comments at each site.

`AirportScene` does its check-in counters, the X-ray and the gate benches this
way. The benches also seat the player *inside* the body they just gained, so
`sitDown` stands the collider down and `standUp` puts it back. `BarScene` does
its tables and drinkers, plus one band across the top six rows — those are wall
tiles rather than floor, and the counter alone did not keep him out of them
because it only spans the middle of the room, leaving either end of it as a way
up behind the bar. People who already have a physics sprite (the airport's
officers, the marine, his squad once they are on their stools) are made
`setImmovable(true)` with a collider of their own instead of getting a block.

### Scene flow: a node map, not a chain

The story is a **hub-and-spoke node graph** in `src/chapters.js`: one required
spine of 21 main nodes, with 5 side quests hanging off the main node that
unlocks each. A node owns one *or more* scenes, which is how a travel cutscene
stops being a stop of its own — the flight and the bar it lands at are one
node, and so are the four rooms of the dinosaur night.

`MapScene` is the hub, and it reads the graph and nothing else. It is three
screens, after the way Love and Deepspace lays a season out:

1. **The acts** — three panes of glass stacked like cards in a case, each with
   its own scene behind the window, a drop cap, and a chevron.
2. **One act, dropped open** — the chosen banner rises and pins to the top
   while that act's chapters cascade down the screen, numbered, staggered, and
   tinted by state. A chapter with branches carries a gate beside it.
3. **Choose a side quest** — the branches as portrait cards with their own art,
   a *New* ribbon on the unplayed ones, and the line that matters under them:
   each is optional, none of them closes.

Every chapter ends by returning to screen two.

Three rules hold the shape:

- **Every scene ends with `advance(this)`** from `src/flow.js`. It asks the
  graph whether another scene of the same node follows; if not it marks the
  node played and goes back to the map. No scene names another scene — that is
  what made a side quest impossible before, since whatever came next was
  whatever one file said.
- **Non-destructive branching.** Taking a branch never advances the spine, and
  the spine never consumes a branch: `progress.js` derives the resume point
  from the furthest completed *main* node.
- **State persistence, and nothing re-locks.** `src/progress.js` keeps
  `locked` / `unlocked` / `completed` per node in `localStorage`. A side quest
  stays open however far the story has run on, so none of it is missable.

`tests/sceneFlow.test.js` checks the graph covers every registered scene
exactly once, that the registry is in map order, and that no scene has gone
back to naming its successor. `tests/progress.test.js` checks the unlock rules,
including that finishing the whole spine leaves every branch open.

The chapter select in `src/dev/devtools.js` still jumps straight to a *scene*,
which skips the map and the graph — that is what it is for.

## Tests

Vitest, with `node` as the default environment. The two DOM-facing suites opt into jsdom with a `// @vitest-environment jsdom` docblock at the top of the file.

**No test imports Phaser** — it needs a real canvas, which jsdom does not provide. So:
- Logic that must be testable (dialogue, state, audio, texture generation) lives in modules that don't import Phaser.
- `tests/helpers.js` fakes the two external APIs: a Proxy stands in for Phaser's `Graphics` to record `generateTexture` calls, and `createFakeAudioContext` stands in for WebAudio.
- `tests/sceneFlow.test.js` checks wiring (scene registry, transition targets, texture keys used by scenes, element ids in `index.html`) by **scanning source text** rather than importing it.

`npm run build` is the check that every module actually resolves and parses — run it after moving code between modules.
