/**
 * The chapter graph: a hub-and-spoke node map.
 *
 * One required spine of main nodes, with side quests hanging off named parents.
 * Every scene in the game belongs to exactly one node, and the node — not the
 * scene — is what the player picks on the map and what gets marked complete.
 *
 * A node holds a list of scenes because some chapters are several scenes end to
 * end: a flight that plays into the bar it lands at, or a night out in three
 * rooms. Those play back to back without returning to the map, which is what
 * keeps a travel cutscene from becoming a map stop of its own.
 *
 * This file imports no Phaser: the map scene, the transition helper and the
 * tests all read it, and the tests cannot boot a canvas.
 */

export const NODES = [
    // --- Act 1: the first trip -------------------------------------------------
    {
        id: '1-1', act: 1, type: 'main', title: 'DCA Airport',
        blurb: 'Boarding pass, the checkpoint, gate 12B.',
        scenes: ['AirportScene']
    },
    {
        id: '1-2', act: 1, type: 'main', title: 'Hotel Bar',
        blurb: 'DC to San Diego, and a marine with a squad to feed.',
        scenes: ['FlightScene', 'BarScene']
    },
    {
        id: '1-3', act: 1, type: 'main', title: 'The Club',
        blurb: 'They meet. "Yvy? That sounds like Eevee."',
        scenes: ['ClubScene']
    },
    {
        id: '1-4', act: 1, type: 'main', title: 'Late-Night Pizza',
        blurb: 'Pizza at 1am, and a brawl on the pavement.',
        scenes: ['PizzaScene']
    },
    {
        id: '1-5', act: 1, type: 'main', title: 'The Morning After',
        blurb: 'Her call, and picking something to wear.',
        scenes: ['MorningScene']
    },
    {
        id: '1-6', act: 1, type: 'main', title: 'The Conference',
        blurb: 'Three demos, and the text he could not wait to send.',
        scenes: ['ConferenceScene']
    },
    {
        id: '1-7', act: 1, type: 'main', title: 'Dinner Out',
        blurb: 'Across town, and the first real date.',
        scenes: ['UberScene', 'RestaurantScene']
    },
    {
        id: '1-8', act: 1, type: 'main', title: 'The Movie',
        blurb: 'Jalapeños in the popcorn, and she falls asleep.',
        scenes: ['MovieScene']
    },
    {
        id: '1-9', act: 1, type: 'main', title: 'The Fancy Hotel',
        blurb: 'The end of the trip. "The best day."',
        scenes: ['DriveToHotelScene', 'FancyHotelScene']
    },

    // --- Act 2: distance, and the visits --------------------------------------
    {
        id: '2-1', act: 2, type: 'main', title: 'Long Distance',
        blurb: 'Three thousand miles, his day beside hers.',
        scenes: ['ReturnFlightScene', 'LongDistanceScene']
    },
    {
        id: '2-2', act: 2, type: 'main', title: 'Downtown',
        blurb: 'Back out west, the donut wall, somebody’s dog.',
        scenes: ['VisitFlightScene', 'DowntownScene']
    },
    {
        id: '2-2A', act: 2, type: 'side', parent: '2-2', title: 'Raised by Wolves',
        blurb: 'A liquor store that isn’t one, and a wall that turns.',
        scenes: ['RaisedByWolvesScene', 'WolvesBarScene']
    },
    {
        id: '2-2B', act: 2, type: 'side', parent: '2-2', title: 'The Flower Fields',
        blurb: 'Rows of ranunculus, then his first Peruvian food.',
        scenes: ['FlowerFieldsScene', 'CafeSecretScene']
    },
    {
        id: '2-2C', act: 2, type: 'side', parent: '2-2', title: 'Torrey Pines',
        blurb: 'Up the hill, along the mesa, down to the rocks.',
        scenes: ['TorreyPinesScene']
    },
    {
        id: '2-2D', act: 2, type: 'side', parent: '2-2', title: 'Mister A’s & NOVA',
        blurb: 'Twelve floors up, then a charity night full of rabbits.',
        scenes: ['MisterAsScene', 'NovaScene']
    },
    {
        id: '2-3', act: 2, type: 'main', title: '54th Street',
        blurb: 'His headset, her living room, and Penny.',
        scenes: ['FiftyFourthScene']
    },
    {
        id: '2-3A', act: 2, type: 'side', parent: '2-3', title: 'Costume Night',
        blurb: 'Two inflatable dinosaurs loose on Fifth Avenue.',
        scenes: ['CostumeNightScene', 'FifthRoseScene', 'CoinOpWalkScene', 'CoinOpScene']
    },

    // --- Act 3: building a life ------------------------------------------------
    {
        id: '3-1', act: 3, type: 'main', title: 'Travelling',
        blurb: 'Three thousand miles, over and over.',
        scenes: ['TravelScene']
    },
    {
        id: '3-2', act: 3, type: 'main', title: 'The House',
        blurb: 'Her family, and every animal in it.',
        scenes: ['HouseScene']
    },
    {
        id: '3-3', act: 3, type: 'main', title: 'Surgery',
        blurb: 'Aiden’s operation, and the waiting room.',
        scenes: ['SurgeryScene']
    },
    {
        id: '3-4', act: 3, type: 'main', title: 'The Burial',
        blurb: 'Penny, and the backyard.',
        scenes: ['BurialScene']
    },
    {
        id: '3-5', act: 3, type: 'main', title: 'New Year’s',
        blurb: 'Official, on New Year’s Day.',
        scenes: ['NewYearsScene']
    },
    {
        id: '3-6', act: 3, type: 'main', title: 'The Apartment',
        blurb: 'Their first place, half of it still in cartons.',
        scenes: ['ApartmentScene']
    },
    {
        id: '3-7', act: 3, type: 'main', title: 'Thanksgiving',
        blurb: 'Both families at one table.',
        scenes: ['ThanksgivingScene']
    },
    {
        id: '3-8', act: 3, type: 'main', title: 'Home',
        blurb: 'The house, the courtyard, the animals.',
        scenes: ['HomeScene']
    },
    {
        id: '3-9', act: 3, type: 'main', title: 'The Present',
        blurb: 'The sunset, and every photograph they took.',
        scenes: ['PresentScene']
    }
];

export const ACTS = [
    { act: 1, title: 'The first trip' },
    { act: 2, title: 'Distance, and the visits' },
    { act: 3, title: 'Building a life' }
];

/** The required path, in order. */
export const SPINE = NODES.filter((n) => n.type === 'main');

const BY_ID = new Map(NODES.map((n) => [n.id, n]));

export function node(id) {
    return BY_ID.get(id) ?? null;
}

/** The node a scene belongs to, and where in that node's run it sits. */
export function nodeOfScene(sceneKey) {
    for (const n of NODES) {
        const index = n.scenes.indexOf(sceneKey);
        if (index !== -1) return { node: n, index };
    }
    return null;
}

/** The scene that follows this one inside its own node, if any. */
export function sceneAfter(sceneKey) {
    const found = nodeOfScene(sceneKey);
    if (!found) return null;
    return found.node.scenes[found.index + 1] ?? null;
}

/** The side quests that hang off a main node, in map order. */
export function branchesOf(id) {
    return NODES.filter((n) => n.type === 'side' && n.parent === id);
}

/** The next main node along the spine, or null at the end of the story. */
export function mainAfter(id) {
    const at = SPINE.findIndex((n) => n.id === id);
    return at === -1 ? null : SPINE[at + 1] ?? null;
}

/** The main node before this one, which is what unlocks it. */
export function mainBefore(id) {
    const at = SPINE.findIndex((n) => n.id === id);
    return at > 0 ? SPINE[at - 1] : null;
}
