// Everything the basin contains, in one place: creature stats and lore, weapons,
// supplies and the places of the Ashfall Basin. The game reads the numbers,
// the field guide reads the words. Tune balance here.

export type EnemyKind = 'hound' | 'husk' | 'tick' | 'kite' | 'spitter' | 'bloater' | 'raider' | 'lamprey' | 'shade' | 'brute';
export type WeaponId = 'pipe' | 'rifle' | 'carbine';
export type AmmoType = 'rifle' | 'carbine';
export type PickupKind = 'rifleAmmo' | 'carbineAmmo' | 'med' | 'beans' | 'jerky' | 'water' | 'iodine' | 'radshield' | 'scrap' | 'carbine';

/** Field guide order: roughly the order you meet them in. */
export const ENEMY_ORDER: EnemyKind[] = ['hound', 'husk', 'tick', 'kite', 'spitter', 'bloater', 'raider', 'lamprey', 'shade', 'brute'];

export interface EnemyStats {
  hp: number;
  /** chase speed (m/s) */
  run: number;
  /** idle wander speed */
  walk: number;
  dmg: number;
  range: number;
  /** seconds between attacks */
  cd: number;
  /** telegraph before a melee hit lands */
  windup: number;
  /** notices you inside this radius */
  aggro: number;
  /** body radius against walls */
  radius: number;
  /** bullet hit radius */
  hitR: number;
  /** height of the head, for markers */
  height: number;
  /** how much of the population budget it uses */
  weight: number;
}

export interface CodexStats {
  threat: number;
  speed: number;
  tough: number;
  dmg: number;
  reach: string;
}

export interface EnemyDef {
  name: string;
  epithet: string;
  /** "taken by ..." on the death screen */
  cause: string;
  stats: EnemyStats;
  /** one roll on death, cumulative chances */
  drops: [PickupKind, number][];
  habitat: string;
  lore: string;
  hunts: string;
  survive: string;
  codex: CodexStats;
  /** Tower Nine's first comment when you meet one */
  radio: string;
  /** how big it is, for the field guide camera */
  size: number;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  hound: {
    name: 'ROT HOUND',
    epithet: 'Pack hunter',
    cause: 'A ROT HOUND',
    stats: { hp: 40, run: 6.3, walk: 1.8, dmg: 7, range: 1.3, cd: 0.9, windup: 0.24, aggro: 14, radius: 0.45, hitR: 0.6, height: 1.4, weight: 1 },
    drops: [['rifleAmmo', 0.2], ['jerky', 0.1], ['scrap', 0.3]],
    habitat: 'The open basin, in loose packs of two to four.',
    lore: 'Somebody\'s dogs, once. The ash took their fur and most of their skin and left the appetite. Rot hounds run in loose packs and talk to each other in clicks you can feel in your teeth.',
    hunts: 'Fast and fragile. They rush in, bite, then circle while they wait to bite again. One alone is a nuisance. Four at once will strip you.',
    survive: 'You will not outrun them in the open. Put a wall at your back, let them come, and shoot the one that commits. One rifle round puts a hound down, two pipe swings do the same.',
    codex: { threat: 2, speed: 4, tough: 1, dmg: 2, reach: 'BITE · 1m' },
    radio: 'Rot hounds. Fast, but they fold to one clean round.',
    size: 1.4,
  },
  husk: {
    name: 'HUSK',
    epithet: 'The walking dead weight',
    cause: 'A HUSK',
    stats: { hp: 95, run: 3.3, walk: 1.0, dmg: 14, range: 1.6, cd: 1.4, windup: 0.4, aggro: 11, radius: 0.5, hitR: 0.65, height: 2.2, weight: 1 },
    drops: [['rifleAmmo', 0.22], ['beans', 0.1], ['med', 0.05], ['scrap', 0.3]],
    habitat: 'Everywhere people used to be: ruins, wrecks, the shoulders of Route 9.',
    lore: 'Prospectors, convoy drivers, anyone who stayed outside the night the ash fell. The green crust on their backs is still growing. Husks do not hurry, and they do not stop.',
    hunts: 'Walks straight at you and soaks up rounds on the way. The swing is slow and it hurts.',
    survive: 'Keep moving and it never lands a hit. Two rifle rounds, or four swings of the pipe. Do not let three of them pin you inside a ruin.',
    codex: { threat: 2, speed: 2, tough: 3, dmg: 3, reach: 'SWING · 1.5m' },
    radio: 'Husks. Slow. Do not let them corner you.',
    size: 2.1,
  },
  tick: {
    name: 'CINDER TICK',
    epithet: 'The ground that bites',
    cause: 'A CLUTCH OF CINDER TICKS',
    stats: { hp: 14, run: 7.4, walk: 1.4, dmg: 4, range: 0.9, cd: 0.7, windup: 0.12, aggro: 10, radius: 0.25, hitR: 0.45, height: 0.6, weight: 0.4 },
    drops: [['scrap', 0.15], ['rifleAmmo', 0.05]],
    habitat: 'Clutches of four to six under warm ash, near fires and burnt wrecks.',
    lore: 'Beetle-sized things with embers in their bellies. They bury themselves in warm ash and wait for something with a pulse. The glow on their backs is the only warning they give.',
    hunts: 'Skitters in zigzags, then leaps the last few meters onto you. One bite is nothing. Six of them at once is something.',
    survive: 'Anything kills them: one round, one swing. Step back as they jump and swing as they land. Do not spray carbine rounds at a clutch, the pipe is cheaper.',
    codex: { threat: 2, speed: 5, tough: 1, dmg: 1, reach: 'LEAP · 4m' },
    radio: 'That clicking is cinder ticks. Small and stupid. Stomp them, do not shoot them.',
    size: 0.5,
  },
  kite: {
    name: 'CARRION KITE',
    epithet: 'What circles the dead',
    cause: 'A CARRION KITE',
    stats: { hp: 24, run: 8, walk: 3, dmg: 6, range: 1.2, cd: 2.2, windup: 0.4, aggro: 15, radius: 0.4, hitR: 0.75, height: 3.6, weight: 0.5 },
    drops: [['jerky', 0.15], ['scrap', 0.1]],
    habitat: 'Flocks of two to four above bones, the Old Ribs and fresh kills.',
    lore: 'Skin stretched over hollow bones, wings like wet sails. Kites follow the hounds the way crows used to follow the plough. If they are circling you, they have already decided.',
    hunts: 'Circles overhead out of reach, then folds its wings and dives through you. It pulls up and climbs right after the strike.',
    survive: 'When the dive mark flashes, step sideways. Shoot where the kite is on screen, not at its shadow. It is easiest to hit at the bottom of a dive, and one hit brings it down.',
    codex: { threat: 2, speed: 4, tough: 1, dmg: 1, reach: 'DIVE' },
    radio: 'Kites overhead. Watch for the dive and sidestep.',
    size: 1.6,
  },
  spitter: {
    name: 'GLOW SPITTER',
    epithet: 'Lake artillery',
    cause: 'A GLOW SPITTER',
    stats: { hp: 55, run: 3.8, walk: 1.2, dmg: 8, range: 16, cd: 2.8, windup: 0.75, aggro: 18, radius: 0.55, hitR: 0.75, height: 1.3, weight: 1 },
    drops: [['iodine', 0.25], ['water', 0.1], ['rifleAmmo', 0.15]],
    habitat: 'The shores of the green lakes, rarely far from the water.',
    lore: 'Something amphibious crawled out of the green lakes and learned to drink them. It stores the glow in a sac under its jaw and coughs it back up with horrible aim.',
    hunts: 'Keeps its distance and lobs glowing globs that burst into hot puddles. If you rush it, it backs away and keeps spitting.',
    survive: 'When the throat lights up, change direction: it aims where you are heading. Zigzag in close or out-range it with the rifle. Never stand in a green puddle.',
    codex: { threat: 3, speed: 2, tough: 2, dmg: 2, reach: 'LOB · 16m · RAD' },
    radio: 'Spitter by the water. When its throat glows, move. Stay out of the puddles.',
    size: 1.4,
  },
  bloater: {
    name: 'GASBAG',
    epithet: 'Walking pressure',
    cause: 'A GASBAG',
    stats: { hp: 70, run: 2.5, walk: 0.8, dmg: 34, range: 2.4, cd: 9, windup: 1.1, aggro: 12, radius: 0.7, hitR: 0.95, height: 2.0, weight: 1 },
    drops: [['scrap', 0.4], ['radshield', 0.12]],
    habitat: 'Low ground near the lakes and the toxic barrels.',
    lore: 'A husk that drank from the lake and kept drinking. The gas inside has been fermenting for years. It is mostly gas now, and it wants to share.',
    hunts: 'Waddles up to you, swells, hisses, and bursts. The blast hurts, burns RAD into you and leaves a cloud behind.',
    survive: 'Shoot it from a distance. It bursts when it dies, and the blast hits everything near it, its friends included. If you hear the hiss, run.',
    codex: { threat: 3, speed: 1, tough: 2, dmg: 5, reach: 'BLAST · 3.8m' },
    radio: 'Gasbag. Pop it from range and let it take its friends with it.',
    size: 2.0,
  },
  raider: {
    name: 'SCAV RAIDER',
    epithet: 'People, technically',
    cause: 'A SCAV RAIDER',
    stats: { hp: 70, run: 5.0, walk: 1.6, dmg: 6, range: 18, cd: 2.3, windup: 0.55, aggro: 22, radius: 0.4, hitR: 0.6, height: 1.9, weight: 1 },
    drops: [['carbineAmmo', 0.65], ['beans', 0.12], ['water', 0.08], ['rifleAmmo', 0.1]],
    habitat: 'Gangs of two or three around Last Stop Fuel, the Fallen Jet and Salt Hollow.',
    lore: 'Scavengers who decided the basin owes them. They wear filter masks, carry carbines patched together from three other carbines, and shoot anyone who might be carrying water.',
    hunts: 'Keeps its distance, strafes, and fires three-round bursts. A red sight line shows you exactly who it is aiming at.',
    survive: 'When the red line touches you, step sideways: their rounds are slow enough to dodge. Raiders hate being rushed. They carry carbines and carbine rounds, so that is where yours come from.',
    codex: { threat: 3, speed: 3, tough: 2, dmg: 3, reach: 'BURST · 18m' },
    radio: 'Raiders. Red line means they are aiming. Sidestep, then hit back. They carry carbine rounds.',
    size: 1.9,
  },
  lamprey: {
    name: 'DUNE LAMPREY',
    epithet: 'The sand swims',
    cause: 'A DUNE LAMPREY',
    stats: { hp: 80, run: 6.8, walk: 2.2, dmg: 18, range: 2.2, cd: 1.3, windup: 0.5, aggro: 16, radius: 0.6, hitR: 0.85, height: 2.6, weight: 1 },
    drops: [['med', 0.2], ['rifleAmmo', 0.3], ['scrap', 0.3]],
    habitat: 'Open sand away from the road. It cannot burrow through asphalt or water.',
    lore: 'A ring of teeth on the end of a muscle as long as a bus. Lampreys swim through loose sand the way eels swim through mud, and they feel footsteps from a long way off.',
    hunts: 'A ripple in the sand closes in, the ground cracks, and the mouth comes up under you. It stays up for a few breaths, then dives and comes round again.',
    survive: 'Underground it cannot be hurt. When the ground cracks, move. Shoot it while it is up. If one is hunting you, get onto Route 9: it cannot follow you onto asphalt.',
    codex: { threat: 4, speed: 4, tough: 3, dmg: 4, reach: 'ERUPTS · 2m' },
    radio: 'Something is moving under the sand. Lamprey. Get on the road, it cannot dig through asphalt.',
    size: 2.6,
  },
  shade: {
    name: 'DUST SHADE',
    epithet: 'The storm\'s shape',
    cause: 'A DUST SHADE',
    stats: { hp: 60, run: 9.2, walk: 2.4, dmg: 16, range: 1.5, cd: 1.0, windup: 0.18, aggro: 13, radius: 0.4, hitR: 0.65, height: 2.3, weight: 1 },
    drops: [['radshield', 0.3], ['carbineAmmo', 0.2], ['med', 0.15]],
    habitat: 'Anywhere the dust is thick. More of them as the storm wall closes in.',
    lore: 'Nobody has seen one clearly. They are tall and thin, and they wear the dust like a coat. Operators on the old band called them the listeners, because they always arrive right after you speak.',
    hunts: 'Stalks you almost invisible, circling. Then it rushes in, slashes, and melts back into the dust.',
    survive: 'Watch for footprints appearing with nobody making them, and for two pale eyes. Listen for the whisper just before it strikes. Every hit strips its cover away for a moment.',
    codex: { threat: 4, speed: 4, tough: 2, dmg: 3, reach: 'SLASH · 1.5m' },
    radio: 'Footprints with nobody in them. That is a shade. Listen for the whisper.',
    size: 2.3,
  },
  brute: {
    name: 'WRECK BRUTE',
    epithet: 'A car door with a grudge',
    cause: 'A WRECK BRUTE',
    stats: { hp: 340, run: 2.9, walk: 1.2, dmg: 26, range: 2.4, cd: 2.2, windup: 0.6, aggro: 16, radius: 0.9, hitR: 1.1, height: 3.0, weight: 1.6 },
    drops: [['med', 1]],
    habitat: 'Salt Hollow, and wherever the storm drives it.',
    lore: 'Something enormous that started out as a person. It has strapped a car door and road plates across its chest, and they work. It remembers being hurt, and it charges whatever hurt it.',
    hunts: 'Lumbers closer, roars, and charges in a straight line. Up close it hammers the ground with both fists.',
    survive: 'Rounds glance off the armour on its front. When it roars, step aside and let it run past, or into a wall, which stuns it. Then put rounds in its back.',
    codex: { threat: 5, speed: 2, tough: 5, dmg: 5, reach: 'CHARGE · 14m' },
    radio: 'Wreck brute. Its front is armoured. Make it charge into something and shoot it in the back.',
    size: 3.0,
  },
};

// -------------------------------------------------------------------- weapons

export interface WeaponDef {
  id: WeaponId;
  slot: number;
  name: string;
  kind: string;
  ammo: AmmoType | null;
  /** seconds between shots or swings */
  fireCd: number;
  dmg: [number, number];
  spread: number;
  /** extra spread per shot while the trigger is held */
  bloom: number;
  speed: number;
  /** extra enemies a round passes through after a kill */
  pierce: number;
  /** enemies inside this radius hear the shot */
  noise: number;
  shake: number;
  lore: string;
  use: string;
  find: string;
  bars: { damage: number; rate: number; reach: number; noise: number };
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pipe: {
    id: 'pipe',
    slot: 1,
    name: 'PIPE',
    kind: 'Melee · rebar pipe',
    ammo: null,
    fireCd: 0.48,
    dmg: [28, 34],
    spread: 0,
    bloom: 0,
    speed: 0,
    pierce: 0,
    noise: 8,
    shake: 0,
    lore: 'Forty centimetres of galvanised pipe with a rebar core and tape for a grip. It has been with you longer than the rifle. It never jams and it never runs dry.',
    use: 'Short reach and a wide arc that knocks things back. Kills ticks and kites in one swing. Quiet enough that it does not call the whole basin down on you.',
    find: 'You start with it. You never lose it.',
    bars: { damage: 2, rate: 3, reach: 1, noise: 1 },
  },
  rifle: {
    id: 'rifle',
    slot: 2,
    name: 'SCRAP RIFLE',
    kind: 'Bolt-action rifle',
    ammo: 'rifle',
    fireCd: 0.36,
    dmg: [42, 50],
    spread: 0.03,
    bloom: 0,
    speed: 55,
    pierce: 1,
    noise: 26,
    shake: 0.35,
    lore: 'A hunting rifle rebuilt from a fence post, a truck spring and somebody\'s grandfather\'s barrel. It kicks like a mule and it is loud enough to wake the dead, which out here is a real problem.',
    use: 'Slow, accurate and hard-hitting. A round that kills its target keeps going into the next one. Uses rifle rounds.',
    find: 'You start with it. Rifle rounds turn up in ruins, at the relays and on kills.',
    bars: { damage: 4, rate: 2, reach: 5, noise: 5 },
  },
  carbine: {
    id: 'carbine',
    slot: 3,
    name: 'RATTLE CARBINE',
    kind: 'Semi-automatic carbine',
    ammo: 'carbine',
    fireCd: 0.1,
    dmg: [16, 21],
    spread: 0.05,
    bloom: 0.012,
    speed: 50,
    pierce: 0,
    noise: 30,
    shake: 0.16,
    lore: 'Raider-built from three dead carbines and a tin of bolts. It rattles when you run and it rattles when you shoot, which is how it got the name. It fires as fast as you can pull the trigger and eats rounds at the same pace.',
    use: 'Fast fire, light hits, and the spread opens up the longer you hold the trigger. Uses carbine rounds, not rifle rounds.',
    find: 'A weapons locker at the Fallen Jet, or off the body of a scav raider. Carbine rounds come from raiders and their caches.',
    bars: { damage: 2, rate: 5, reach: 4, noise: 5 },
  },
};

export const WEAPON_ORDER: WeaponId[] = ['pipe', 'rifle', 'carbine'];

// ------------------------------------------------------------------- supplies

export interface PickupDef {
  name: string;
  effect: string;
  lore: string;
  find: string;
  /** color for floating text and labels */
  col: [number, number, number];
}

export const PICKUPS: Record<PickupKind, PickupDef> = {
  rifleAmmo: {
    name: 'RIFLE ROUNDS',
    effect: '+8 to 12 rifle rounds (carry 60)',
    lore: 'Hand-loaded, mismatched brass in an olive tin. Every round has someone\'s initials scratched on the base.',
    find: 'Ruins, the relays and kills. The most common thing in the basin besides sand.',
    col: [0.95, 0.78, 0.45],
  },
  carbineAmmo: {
    name: 'CARBINE ROUNDS',
    effect: '+20 to 30 carbine rounds (carry 150)',
    lore: 'Loose short rounds in a raider\'s tin, rattling like teeth. Useless in the rifle.',
    find: 'Scav raiders, their caches, and the occasional dead shade.',
    col: [0.45, 0.9, 0.95],
  },
  med: {
    name: 'MEDKIT',
    effect: '+45 HP',
    lore: 'A white box with a red cross. Somebody packed it before the ash, and somebody else died before they could open it.',
    find: 'Rare. Ruins, lampreys, and whatever the brutes have been hoarding.',
    col: [1.0, 0.45, 0.4],
  },
  beans: {
    name: 'TIN OF BEANS',
    effect: '+18 HP',
    lore: 'Beans in a tin, label long gone. Still the best meal in the basin.',
    find: 'Wrecks, ruins, raider packs.',
    col: [0.95, 0.7, 0.45],
  },
  jerky: {
    name: 'JERKY',
    effect: '+10 HP',
    lore: 'Dried strips of something. Do not ask what. The kites carry it around for reasons of their own.',
    find: 'Everywhere, and in the beaks of carrion kites.',
    col: [0.9, 0.6, 0.4],
  },
  water: {
    name: 'CLEAN WATER',
    effect: '+8 HP, -8 RAD',
    lore: 'A sealed bottle from before. Some people out here would trade a rifle for it.',
    find: 'Raider packs, spitters\' hoards, the odd ruin.',
    col: [0.55, 0.85, 1.0],
  },
  iodine: {
    name: 'IODINE',
    effect: '-35 RAD',
    lore: 'Potassium iodide tablets. They flush the glow out of you and leave a taste like licking a battery.',
    find: 'The shores of the green lakes, and in the bellies of spitters.',
    col: [0.55, 1.0, 0.45],
  },
  radshield: {
    name: 'RAD-SHIELD',
    effect: 'RAD builds 4x slower for 60s',
    lore: 'Grey pills in a lead-foil blister pack. Swallow one before you wade into the green and it hurts a lot less.',
    find: 'Near toxic barrels, and on gasbags and shades.',
    col: [0.85, 0.6, 1.0],
  },
  scrap: {
    name: 'SCRAP',
    effect: 'Worth nothing yet',
    lore: 'Bits of everything. It buys nothing now, but Tower Nine keeps count, and so will whoever answers the signal.',
    find: 'Everywhere.',
    col: [0.75, 0.75, 0.72],
  },
  carbine: {
    name: 'RATTLE CARBINE',
    effect: 'New weapon, with 40 rounds',
    lore: 'See the arms section.',
    find: 'The Fallen Jet, or a raider.',
    col: [0.45, 0.9, 0.95],
  },
};

/** Order of the supplies section of the field guide. */
export const SUPPLY_ORDER: PickupKind[] = ['med', 'beans', 'jerky', 'water', 'iodine', 'radshield', 'rifleAmmo', 'carbineAmmo', 'scrap'];

// ------------------------------------------------------------------- balance

export const BALANCE = {
  rifleStart: 30,
  maxAmmo: { rifle: 60, carbine: 150 } as Record<AmmoType, number>,
  ammoPickup: { rifle: [8, 12], carbine: [20, 30] } as Record<AmmoType, [number, number]>,
  carbineFound: 40,
  /** supplies scattered across the basin at the start of a run */
  world: { rifleAmmo: 14, carbineAmmo: 8, med: 6, beans: 6, jerky: 9, water: 6, iodine: 7, radshield: 4, scrap: 34 } as Partial<Record<PickupKind, number>>,
  heal: { med: 45, beans: 18, jerky: 10, water: 8 } as Partial<Record<PickupKind, number>>,
  radShieldTime: 60,
};

// --------------------------------------------------------------------- places

export type PlaceAnchor = 'basin' | 'camp' | 'tower' | 'relay' | 'lake' | 'town' | 'fuel' | 'jet' | 'ribs' | 'road' | 'storm';

export interface PlaceDef {
  id: PlaceAnchor;
  name: string;
  tag: string;
  lore: string;
  notes: string;
  /** half height of the view in meters */
  zoom: number;
  storm?: number;
}

export const PLACES: PlaceDef[] = [
  {
    id: 'basin',
    name: 'ASHFALL BASIN',
    tag: 'The whole of it',
    lore: 'A dry lake bed ringed by mesas, two hundred kilometres from anything that still has a name. Route 9 runs across it, the green lakes sit in it, and every few years the storm wall walks over it. The ash fell nine years ago and the radios have been quiet ever since.',
    notes: 'Five relays, one tower, nine minutes. Everything else is in the way.',
    zoom: 34,
  },
  {
    id: 'camp',
    name: 'THE CAMP',
    tag: 'Where you start',
    lore: 'Your fire, your tent and a crate of rounds. The only place in the basin where nothing has tried to eat you yet.',
    notes: 'Spare rounds by the fire. The nearest relay is a short walk away.',
    zoom: 7,
  },
  {
    id: 'relay',
    name: 'THE RELAYS',
    tag: 'Five masts on the dust band',
    lore: 'Repeater masts that carried the dust band across the basin before the ash. Each one needs someone to hold the restart switch while the dish spins up. The noise carries, and everything nearby comes to see.',
    notes: 'Hold E at the housing until the bar fills. Let go and it drains. Each relay you wake brings a wave, and leaves rounds behind.',
    zoom: 6,
  },
  {
    id: 'tower',
    name: 'TOWER NINE',
    tag: 'The voice on the radio',
    lore: 'A broadcast mast thirty-four metres tall, the last one standing in the basin. The operator in the hut at its feet has kept the transmitter warm for years, waiting for someone to wake the relays.',
    notes: 'Once all five relays are up, go into the hut and hold E for seven seconds. The whole basin will come for you while you do.',
    zoom: 14,
  },
  {
    id: 'lake',
    name: 'THE GREEN LAKES',
    tag: 'Pretty, and hot',
    lore: 'Crater lakes full of runoff from the reactor up the valley. At night they glow and hold the moon very nicely. Glow spitters live along the shore.',
    notes: 'Wading raises RAD, and RAD lowers your maximum health. Iodine flushes it, Rad-Shield slows it, clean water helps a little. Iodine is often found on the shore.',
    zoom: 9,
  },
  {
    id: 'fuel',
    name: 'LAST STOP FUEL',
    tag: 'Toll booth',
    lore: 'A filling station on Route 9 whose canopy has been falling down for ten years. Raiders use it as a toll booth and the toll is everything you have.',
    notes: 'A relay stands just behind the station. Expect raiders.',
    zoom: 9,
  },
  {
    id: 'jet',
    name: 'THE FALLEN JET',
    tag: 'Cargo, mostly gone',
    lore: 'A cargo jet that came down the night the ash fell and broke into three pieces. Raiders have picked it over for years, but nobody ever found the weapons locker in the tail.',
    notes: 'A Rattle carbine lies in the wreck, guarded by raiders. Worth the detour.',
    zoom: 11,
  },
  {
    id: 'ribs',
    name: 'THE OLD RIBS',
    tag: 'Nobody agrees what it was',
    lore: 'The skeleton of something the size of a house, half sunk in the sand. It was here before the ash, and probably before the road. Kites roost on the ribs. Shades like the dark between them.',
    notes: 'Good cover, bad company.',
    zoom: 11,
  },
  {
    id: 'town',
    name: 'SALT HOLLOW',
    tag: 'Abandoned in a weekend',
    lore: 'Eight houses, a water tower and a main street, emptied the weekend the ash came. The fifth relay stands in the middle of town, and something very large has moved into the ruins.',
    notes: 'A wreck brute guards the relay. Lure it into a wall.',
    zoom: 13,
  },
  {
    id: 'road',
    name: 'ROUTE 9',
    tag: 'The safe ground',
    lore: 'The old highway across the basin: cracked asphalt, painted lines and rusting cars nobody will ever drive again.',
    notes: 'Lampreys cannot dig through asphalt. If the sand starts moving under you, get on the road.',
    zoom: 8,
  },
  {
    id: 'storm',
    name: 'THE STORM WALL',
    tag: 'Nine minutes out',
    lore: 'Every few years the wind turns and a wall of sand three kilometres tall walks across the basin. Visibility drops to arm\'s length, the shades come out, and in the end the air itself starts to hurt.',
    notes: 'The timer at the top of the screen is the storm. When it hits zero you lose health every second. Finish before it does.',
    zoom: 7,
    storm: 0.85,
  },
];
