import type { LevelId, PickupKind } from './content';

type V3 = [number, number, number];

export interface LevelDef {
  id: LevelId;
  /** order on the title screen and in the outfitter */
  num: number;
  name: string;
  blurb: string;
  /** what the timer stands for */
  hazard: string;
  /** what kills you when the timer runs out */
  hazardDeath: string;
  hazardVoice: string;
  relayName: string;
  goalName: string;
  goalVerb: string;
  voice: string;
  intro: [string, string];
  relayLines: string[];
  /** the radio line once the first relay is up, pointing at a weapon cache */
  cacheHint: string;
  hazardLines: [string, string, string, string];
  keying: string;
  winRadio: string;
  winHead: string;
  winSub: string;
  lostSub: string;
  /** better guns drop here */
  luck: number;
  /** supplies scattered across the level at the start of a run */
  supplies: Partial<Record<PickupKind, number>>;
  palette: {
    ground: V3;
    crack: V3;
    rock: V3;
    under: number;
    underCol: V3;
    ambSky: V3;
    ambGround: V3;
    moon: V3;
    dust: V3;
    haze: V3;
    glint: number;
    /** how far you can see in clear air and at the height of the hazard */
    vision: [number, number];
  };
}

export const LEVELS: Record<LevelId, LevelDef> = {
  basin: {
    id: 'basin',
    num: 1,
    name: 'ASHFALL BASIN',
    blurb: 'Five relays, one tower, a storm wall nine minutes out.',
    hazard: 'STORM',
    hazardDeath: 'THE STORM WALL',
    hazardVoice: 'STORM WATCH',
    relayName: 'RELAY',
    goalName: 'TOWER NINE',
    goalVerb: 'TRANSMIT',
    voice: 'TOWER NINE',
    intro: [
      '…kzzt… anyone on the dust band? {cs}, is that you? Five relays went dark when the ash came. Wake them and I can throw one signal past the storm wall.',
      'Nearest relay is on your compass. Hold {E} on the housing. The things out there love noise, so keep the rifle warm.',
    ],
    relayLines: [
      'Relay one is breathing. I can hear the basin again. Four to go.',
      'Two up. Something answered on the low band. Probably nothing. Probably.',
      'Three. The hounds are following the static now. Keep moving.',
      'Four relays. One more and the tower can sing.',
      'That is all five. Come home to Tower Nine and hold the key until the whole basin hears it.',
    ],
    cacheHint: 'One more thing. There was a weapons locker in the tail of the fallen jet, east of the highway, and the old fuel stop kept a shotgun under the counter. Either beats a pipe.',
    hazardLines: [
      'Storm wall is four minutes out. Visibility goes first, then your nerve.',
      'Two minutes. If you are near cover, it will not help.',
      'Thirty seconds. Run.',
      'It is here. Every breath is dust now. Finish it.',
    ],
    keying: 'Keying the tower… hold it, hold it, do not let go…',
    winRadio: 'SIGNAL SENT. Somewhere past the ash, a receiver just woke up.',
    winHead: 'SIGNAL SENT',
    winSub: 'Somewhere past the ash a receiver crackles, and for the first time in years someone hears a voice.',
    lostSub: 'The basin keeps what it takes.',
    luck: 0,
    supplies: { rifleAmmo: 14, carbineAmmo: 8, shells: 4, med: 6, beans: 6, jerky: 9, water: 6, iodine: 7, radshield: 4, scrap: 34, grenade: 3, molotov: 3, vest: 2 },
    palette: {
      ground: [0.88, 0.66, 0.42],
      crack: [0.76, 0.72, 0.64],
      rock: [0.58, 0.52, 0.47],
      under: 0,
      underCol: [0.3, 0.36, 0.2],
      ambSky: [0.1, 0.12, 0.19],
      ambGround: [0.07, 0.05, 0.04],
      moon: [0.36, 0.42, 0.6],
      dust: [0.78, 0.56, 0.36],
      haze: [0.5, 0.33, 0.19],
      glint: 1,
      vision: [31, 10],
    },
  },
  pine: {
    id: 'pine',
    num: 2,
    name: 'THE BLACKPINE',
    blurb: 'Over the ridge: dark forest, five repeaters, a crown fire walking in.',
    hazard: 'FIRE LINE',
    hazardDeath: 'THE FIRE',
    hazardVoice: 'LOOKOUT SIX',
    relayName: 'REPEATER',
    goalName: 'KESSEL ARRAY',
    goalVerb: 'SING',
    voice: 'KESSEL',
    intro: [
      '…this is Kessel Array. Vesna. Tower Nine said you would come over the ridge, {cs}. The pines swallow the signal. Wake my five repeaters and the dish can throw it to the coast.',
      'There is a fire walking in from the east. Nine minutes, maybe less. Hold {E} on each repeater housing, and do not get lost in the trees: the compass knows the way.',
    ],
    relayLines: [
      'Repeater one. I can hear Tower Nine through the trees. Faint, but there.',
      'Two. The dish is turning on its own now. That is a good sign. I think.',
      'Three. Something big is moving down by the sawmill. Stay off the logging road.',
      'Four. The smoke is in the clearing. One more.',
      'All five! Come down to the array. Into the control hut, and hold the key with me.',
    ],
    cacheHint: 'Listen. The guard left a locker at Checkpoint Kilo on the county road. Military rifles. And there are molotovs in the sawmill fuel shed, if you want to use the fire instead of running from it.',
    hazardLines: [
      'Lookout Six: fire line four minutes out. Smoke first, then embers.',
      'Two minutes. The crowns are going up behind you.',
      'Thirty seconds. Get to open ground.',
      'It is here. Everything is burning. Finish it.',
    ],
    keying: 'Dish is on target… hold the key, hold it, the coast is listening…',
    winRadio: 'THE ARRAY SINGS. The coast heard it. They heard you.',
    winHead: 'THE ARRAY SINGS',
    winSub: 'The dish throws Tower Nine\'s voice over the mountains, and four hundred kilometres away a harbour lights a lamp in answer.',
    lostSub: 'The pines keep what they take.',
    luck: 1,
    supplies: { rifleAmmo: 12, carbineAmmo: 10, shells: 8, milAmmo: 4, med: 6, beans: 7, jerky: 8, water: 7, iodine: 5, radshield: 3, scrap: 36, grenade: 3, molotov: 4, vest: 2 },
    palette: {
      ground: [0.5, 0.42, 0.3],
      crack: [0.36, 0.38, 0.28],
      rock: [0.6, 0.6, 0.62],
      under: 0.62,
      underCol: [0.34, 0.52, 0.26],
      ambSky: [0.07, 0.1, 0.13],
      ambGround: [0.05, 0.05, 0.035],
      moon: [0.3, 0.38, 0.52],
      dust: [0.62, 0.5, 0.44],
      haze: [0.6, 0.24, 0.08],
      glint: 0,
      vision: [27, 9],
    },
  },
};

export const LEVEL_ORDER: LevelId[] = ['basin', 'pine'];
