import { clamp } from '../engine/math';

/**
 * The director keeps the game hard but fair. It tracks two numbers:
 *
 * - `rating`, saved between runs (-1..1): how well you have been doing lately. Deaths push it
 *   down, clean wins push it up, and several deaths in a row push it down faster.
 * - `heat`, for this run only (-0.35..0.35): how much pressure you are under right now.
 *   Losing health quickly cools it; cruising at full health warms it slowly.
 *
 * Together they make `threat`, which scales enemy damage, health, speed, numbers and waves,
 * and, when it runs below zero, how often healing drops.
 */
export interface DirectorMods {
  enemyDmg: number;
  enemyHp: number;
  enemySpeed: number;
  population: number;
  wave: number;
  /** extra chance, on top of the drop tables, that a kill leaves food or a medkit */
  healBonus: number;
}

interface Saved {
  rating: number;
  streak: number;
  runs: number;
}

const KEY = 'dust-signal-director';
const T_MAX = 0.45;

export type DirectorBand = 'EASING' | 'STEADY' | 'PRESSING' | 'HUNTING';

export class Director {
  rating = 0;
  /** consecutive deaths, so a rough patch gets easier faster */
  streak = 0;
  runs = 0;
  heat = 0;
  mods: DirectorMods = { enemyDmg: 1, enemyHp: 1, enemySpeed: 1, population: 1, wave: 1, healBonus: 0 };
  /** recent damage taken, decaying over ~20s */
  private pain = 0;
  private band: DirectorBand = 'STEADY';
  private bandT = 0;
  private sayCd = 40;

  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw) as Partial<Saved>;
        this.rating = clamp(Number(s.rating) || 0, -1, 1);
        this.streak = Math.max(0, Math.floor(Number(s.streak) || 0));
        this.runs = Math.max(0, Math.floor(Number(s.runs) || 0));
      }
    } catch {
      /* private mode or junk */
    }
    this.recompute();
  }

  get threat() {
    return clamp(this.rating * 0.32 + this.heat, -T_MAX, T_MAX);
  }

  /** Start a run. A run straight after a death starts a little cooler. */
  startRun() {
    this.heat = -0.05 * Math.min(3, this.streak);
    this.pain = 0;
    this.sayCd = 40;
    this.band = this.bandFor(this.threat);
    this.bandT = 0;
    this.recompute();
  }

  onHurt(dmg: number) {
    this.pain += dmg;
  }

  /**
   * Call every simulation step. Returns a radio line when the director shifts gear
   * in a way the player should hear about, otherwise null.
   */
  update(dt: number, hpFrac: number, inFight: boolean): DirectorBand | null {
    this.pain *= Math.exp(-dt / 20);
    if (hpFrac < 0.3 || this.pain > 70) this.heat -= dt * 0.022;
    else if (hpFrac < 0.5 || this.pain > 40) this.heat -= dt * 0.008;
    else if (hpFrac > 0.75 && this.pain < 12) this.heat += dt * (inFight ? 0.004 : 0.0022);
    this.heat = clamp(this.heat, -0.35, 0.35);
    this.recompute();
    this.sayCd -= dt;
    const b = this.bandFor(this.threat);
    if (b === this.band) {
      this.bandT = 0;
      return null;
    }
    // the band has to hold for a few seconds before it counts
    this.bandT += dt;
    if (this.bandT < 4) return null;
    const prev = this.band;
    this.band = b;
    this.bandT = 0;
    if (this.sayCd > 0) return null;
    this.sayCd = 60;
    const easier = ['EASING', 'STEADY', 'PRESSING', 'HUNTING'].indexOf(b) < ['EASING', 'STEADY', 'PRESSING', 'HUNTING'].indexOf(prev);
    return easier && b !== 'STEADY' ? b : !easier && b === 'HUNTING' ? b : null;
  }

  get label(): DirectorBand {
    return this.band;
  }

  private bandFor(t: number): DirectorBand {
    if (t < -0.12) return 'EASING';
    if (t < 0.1) return 'STEADY';
    if (t < 0.26) return 'PRESSING';
    return 'HUNTING';
  }

  private recompute() {
    const T = this.threat;
    const m = this.mods;
    m.enemyDmg = 1 + T * 0.8;
    m.enemyHp = 1 + T * 0.55;
    m.enemySpeed = 1 + T * 0.18;
    m.population = 1 + T * 0.7;
    m.wave = 1 + T * 0.9;
    m.healBonus = Math.max(0, -T) * 0.5;
  }

  /**
   * Fold the run into the saved rating.
   * Returns the change, for the end screen.
   */
  endRun(won: boolean, relaysOn: number, timeLeft: number, total: number, hpFrac: number): number {
    const before = this.rating;
    if (won) {
      this.rating += 0.1 + clamp(timeLeft / total, 0, 1) * 0.12 + (hpFrac > 0.6 ? 0.04 : 0);
      this.streak = 0;
    } else {
      this.rating -= relaysOn < 1 ? 0.22 : relaysOn < 3 ? 0.17 : 0.12;
      this.rating -= 0.05 * Math.min(3, this.streak);
      this.streak++;
    }
    this.rating = clamp(this.rating, -1, 1);
    this.runs++;
    this.save();
    return this.rating - before;
  }

  reset() {
    this.rating = 0;
    this.streak = 0;
    this.runs = 0;
    this.heat = 0;
    this.save();
    this.recompute();
  }

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ rating: this.rating, streak: this.streak, runs: this.runs } satisfies Saved));
    } catch {
      /* private mode */
    }
  }
}
