import type { LevelId, WeaponId } from './content';

// ------------------------------------------------------------------ perks

export type PerkId = 'hide' | 'pockets' | 'rations' | 'vest' | 'lungs' | 'hands' | 'bandolier' | 'scav' | 'medic';

export interface PerkDef {
  id: PerkId;
  name: string;
  /** what one level does */
  per: string;
  costs: number[];
}

export const PERKS: PerkDef[] = [
  { id: 'hide', name: 'LINED COAT', per: '+10 max health per level', costs: [25, 50, 90] },
  { id: 'vest', name: 'PADDED VEST', per: 'Start every run with 20 armour per level', costs: [40, 80] },
  { id: 'rations', name: 'TOWER RATIONS', per: 'Start with +10 rifle rounds and a tin of beans per level', costs: [20, 45] },
  { id: 'pockets', name: 'DEEP POCKETS', per: 'Carry one more of each throwable; start with a grenade at level 2', costs: [30, 70] },
  { id: 'bandolier', name: 'BANDOLIER', per: '+25% maximum rounds of every kind per level', costs: [35, 75] },
  { id: 'hands', name: 'STEADY HANDS', per: '-15% spread per level', costs: [30, 60] },
  { id: 'lungs', name: 'IRON LUNGS', per: 'Radiation builds 20% slower per level', costs: [25, 55] },
  { id: 'medic', name: 'FIELD MEDIC', per: 'Healing restores 20% more per level', costs: [25, 55] },
  { id: 'scav', name: 'SCAVENGER', per: 'Kills drop supplies 15% more often, and scrap counts 20% more, per level', costs: [35, 80] },
];

// ------------------------------------------------------------------- kits

export interface KitDef {
  id: WeaponId;
  cost: number;
  blurb: string;
}

/** Guns you can start a run with once you have found one in the field. */
export const KITS: KitDef[] = [
  { id: 'carbine', cost: 60, blurb: 'Start with a patched Rattle carbine and 40 rounds.' },
  { id: 'shotgun', cost: 70, blurb: 'Start with a patched Doorknocker and 12 shells.' },
  { id: 'lancer', cost: 110, blurb: 'Start with a patched Lancer AR and 45 military rounds.' },
];

// ------------------------------------------------------------------ coats

export type CoatId = 'dust' | 'ranger' | 'storm' | 'ember' | 'bone';

export interface CoatDef {
  id: CoatId;
  name: string;
  how: string;
  coat: number;
  pack: number;
  scarf: number;
}

export const COATS: CoatDef[] = [
  { id: 'dust', name: 'DUSTER', how: 'Yours from the start.', coat: 0x8a5a3a, pack: 0x5e4a32, scarf: 0xb03a2a },
  { id: 'ranger', name: 'RANGER GREEN', how: 'Make the Kessel Array sing.', coat: 0x4f6a3e, pack: 0x5a4a30, scarf: 0xd8c070 },
  { id: 'storm', name: 'STORM GREY', how: 'Win with three minutes or more to spare.', coat: 0x6a7078, pack: 0x3e4248, scarf: 0x4ad0e0 },
  { id: 'ember', name: 'EMBER', how: 'Set 25 creatures on fire.', coat: 0x8a2e1e, pack: 0x3a2a22, scarf: 0xffa040 },
  { id: 'bone', name: 'BONE WHITE', how: 'Carry all five weapons in one run.', coat: 0xd8d0bc, pack: 0x6a5e4e, scarf: 0x2a2a2a },
];

// ----------------------------------------------------------------- medals

export type MedalId = 'first_signal' | 'array' | 'wall' | 'brute' | 'fire' | 'boom' | 'arsenal' | 'relic' | 'hunter' | 'iron' | 'pacifist_relay' | 'untouched';

export interface MedalDef {
  id: MedalId;
  name: string;
  how: string;
  scrap: number;
  coat?: CoatId;
  unlock?: LevelId;
}

export const MEDALS: MedalDef[] = [
  { id: 'first_signal', name: 'FIRST SIGNAL', how: 'Transmit from Tower Nine.', scrap: 40, unlock: 'pine' },
  { id: 'array', name: 'THE ARRAY SINGS', how: 'Make the Kessel Array sing.', scrap: 60, coat: 'ranger' },
  { id: 'wall', name: 'AHEAD OF THE WALL', how: 'Win with three minutes or more to spare.', scrap: 40, coat: 'storm' },
  { id: 'brute', name: 'WRECKER', how: 'Put down a wreck brute.', scrap: 30 },
  { id: 'fire', name: 'FIRESTARTER', how: 'Set 25 creatures on fire (across runs).', scrap: 25, coat: 'ember' },
  { id: 'boom', name: 'ONE PIPE, THREE GRAVES', how: 'Kill three creatures with one grenade.', scrap: 30 },
  { id: 'arsenal', name: 'ARSENAL', how: 'Carry all five weapons in one run.', scrap: 35, coat: 'bone' },
  { id: 'relic', name: 'PRE-ASH', how: 'Pick up a relic-grade gun.', scrap: 50 },
  { id: 'hunter', name: 'HUNTER', how: 'Put down 100 creatures in one run.', scrap: 40 },
  { id: 'iron', name: 'IRON SKIN', how: 'Win with armour still on.', scrap: 20 },
  { id: 'untouched', name: 'NOT A SCRATCH', how: 'Wake three relays without dropping below 80% health.', scrap: 30 },
  { id: 'pacifist_relay', name: 'QUIET HANDS', how: 'Wake a relay without firing a shot since the last one.', scrap: 20 },
];

// ---------------------------------------------------------------- profile

export interface RunRecord {
  level: LevelId;
  won: boolean;
  time: number;
  relays: number;
  kills: number;
  scrap: number;
  banked: number;
  at: number;
}

export interface ProfileData {
  v: 1;
  scrap: number;
  earned: number;
  perks: Partial<Record<PerkId, number>>;
  kits: Partial<Record<WeaponId, boolean>>;
  /** kits switched off for the next run, so a bought kit can be left at home */
  kitOff: Partial<Record<WeaponId, boolean>>;
  found: Partial<Record<WeaponId, boolean>>;
  medals: Partial<Record<MedalId, number>>;
  coat: CoatId;
  unlocked: LevelId[];
  burned: number;
  stats: { runs: number; wins: number; deaths: number; kills: number; best: Partial<Record<LevelId, number>> };
  history: RunRecord[];
}

const KEY = 'dust-signal-profile';

function blank(): ProfileData {
  return {
    v: 1,
    scrap: 0,
    earned: 0,
    perks: {},
    kits: {},
    kitOff: {},
    found: { pipe: true, rifle: true },
    medals: {},
    coat: 'dust',
    unlocked: ['basin'],
    burned: 0,
    stats: { runs: 0, wins: 0, deaths: 0, kills: 0, best: {} },
    history: [],
  };
}

export class Profile {
  d: ProfileData;
  onChange: (() => void) | null = null;

  constructor() {
    this.d = blank();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw) as Partial<ProfileData>;
        const b = blank();
        this.d = {
          ...b,
          ...s,
          perks: { ...s.perks },
          kits: { ...s.kits },
          kitOff: { ...s.kitOff },
          found: { ...b.found, ...s.found },
          medals: { ...s.medals },
          stats: { ...b.stats, ...s.stats, best: { ...s.stats?.best } },
          unlocked: Array.isArray(s.unlocked) && s.unlocked.length ? s.unlocked : ['basin'],
          history: Array.isArray(s.history) ? s.history.slice(-12) : [],
        };
        if (!COATS.some((c) => c.id === this.d.coat)) this.d.coat = 'dust';
      }
    } catch {
      this.d = blank();
    }
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.d));
    } catch {
      /* private mode */
    }
    this.onChange?.();
  }

  perk(id: PerkId) {
    return this.d.perks[id] ?? 0;
  }

  hasMedal(id: MedalId) {
    return !!this.d.medals[id];
  }

  coatUnlocked(id: CoatId) {
    if (id === 'dust') return true;
    return MEDALS.some((m) => m.coat === id && this.hasMedal(m.id));
  }

  levelUnlocked(id: LevelId) {
    return this.d.unlocked.includes(id);
  }

  kitReady(id: WeaponId) {
    return !!this.d.kits[id] && !this.d.kitOff[id];
  }

  /** Award a medal. Returns it the first time only. */
  award(id: MedalId): MedalDef | null {
    if (this.hasMedal(id)) return null;
    const m = MEDALS.find((x) => x.id === id);
    if (!m) return null;
    this.d.medals[id] = Date.now();
    this.d.scrap += m.scrap;
    this.d.earned += m.scrap;
    if (m.unlock && !this.d.unlocked.includes(m.unlock)) this.d.unlocked.push(m.unlock);
    this.save();
    return m;
  }

  markFound(id: WeaponId) {
    if (this.d.found[id]) return false;
    this.d.found[id] = true;
    this.save();
    return true;
  }

  buyPerk(id: PerkId): boolean {
    const def = PERKS.find((p) => p.id === id)!;
    const lvl = this.perk(id);
    const cost = def.costs[lvl];
    if (cost === undefined || this.d.scrap < cost) return false;
    this.d.scrap -= cost;
    this.d.perks[id] = lvl + 1;
    this.save();
    return true;
  }

  buyKit(id: WeaponId): boolean {
    const def = KITS.find((k) => k.id === id);
    if (!def || this.d.kits[id] || !this.d.found[id] || this.d.scrap < def.cost) return false;
    this.d.scrap -= def.cost;
    this.d.kits[id] = true;
    this.save();
    return true;
  }

  toggleKit(id: WeaponId) {
    if (!this.d.kits[id]) return;
    this.d.kitOff[id] = !this.d.kitOff[id];
    this.save();
  }

  setCoat(id: CoatId) {
    if (!this.coatUnlocked(id)) return false;
    this.d.coat = id;
    this.save();
    return true;
  }

  /** Bank what a run brought home. Returns the scrap banked. */
  bankRun(r: Omit<RunRecord, 'banked' | 'at'>): number {
    const scav = 1 + 0.2 * this.perk('scav');
    const banked = Math.round(r.won ? (r.scrap + 15 + 3 * r.relays) * scav : (r.scrap * 0.5 + 2 * r.relays) * scav);
    const d = this.d;
    d.scrap += banked;
    d.earned += banked;
    d.stats.runs++;
    d.stats.kills += r.kills;
    if (r.won) {
      d.stats.wins++;
      const best = d.stats.best[r.level];
      if (best === undefined || r.time < best) d.stats.best[r.level] = r.time;
    } else d.stats.deaths++;
    d.history.push({ ...r, banked, at: Date.now() });
    if (d.history.length > 12) d.history.splice(0, d.history.length - 12);
    this.save();
    return banked;
  }

  reset() {
    this.d = blank();
    this.save();
  }
}
