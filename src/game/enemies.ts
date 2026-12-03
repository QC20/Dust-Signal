import { Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Sfx } from '../engine/audio';
import type { IsoCamera } from '../engine/IsoCamera';
import type { Overlay, RGB } from '../engine/overlay';
import { worldMaterial, Globals } from '../engine/materials';
import { clamp, lerp, smoothstep, angleDiff, RNG, TAU } from '../engine/math';
import { ENEMIES, EnemyKind, EnemyDef, EnemyStats, LevelId } from './content';
import type { DirectorMods } from './director';
import { buildCreature, poseCreature, CreatureModel, GAIT } from './creatures';
import { globMesh } from './models';
import { World, PLAY_R } from './world';

export interface Enemy {
  kind: EnemyKind;
  def: EnemyDef;
  s: EnemyStats;
  pos: Vector3;
  vel: Vector3;
  home: Vector3;
  roam: Vector3;
  /** charge direction, leap / dive target */
  aim: Vector3;
  /** leap / dive start */
  from: Vector3;
  roamT: number;
  facing: number;
  hp: number;
  maxHp: number;
  aggro: boolean;
  alertT: number;
  hitT: number;
  atkCd: number;
  windup: number;
  windMax: number;
  flash: number;
  dead: boolean;
  /** killed, but still about to do something (a gasbag's last breath) */
  doomed: boolean;
  /** blown apart: no corpse */
  gibbed: boolean;
  deadT: number;
  anim: number;
  rippleT: number;
  seed: number;
  model: CreatureModel;
  /** placed at a landmark: never recycled for being far away */
  guard: boolean;
  mode: number;
  modeT: number;
  modeDur: number;
  alt: number;
  side: number;
  charge: number;
  cloak: number;
  fuse: number;
  burst: number;
  shotT: number;
  special: number;
  stepAcc: number;
  stepSide: number;
  hitOnce: boolean;
  /** seconds left to show the name tag */
  tag: number;
  /** seconds left on fire */
  burn: number;
  burnAcc: number;
  burnTag: string;
  /** what hit it last: 'b' bullet, 'p' pipe, 'g7' grenade number 7, 'm3' molotov fire... */
  lastHit: string;
}

export type DamageSrc = 'bullet' | 'melee' | 'blast' | 'fire';

export interface ExplodeOpts {
  tag?: string;
  cause?: string;
  /** scale the damage the player takes from this blast */
  selfMul?: number;
  /** scale the damage creatures take */
  enemyMul?: number;
  /** a gasbag's green burst; grenades are just fire and nails */
  toxic?: boolean;
}

interface Fire {
  x: number;
  z: number;
  r: number;
  life: number;
  max: number;
  dps: number;
  tag: string;
  wild: boolean;
}

interface Shot {
  kind: 'glob' | 'bullet';
  pos: Vector3;
  dir: Vector3;
  from: Vector3;
  to: Vector3;
  t: number;
  T: number;
  apex: number;
  speed: number;
  life: number;
  dmg: number;
  mesh: Mesh | null;
}

interface Puddle {
  x: number;
  z: number;
  r: number;
  life: number;
  gas: boolean;
}

interface Blast {
  pos: Vector3;
  t: number;
  r: number;
}

/** What the horde needs from the game. */
export interface HordeHost {
  readonly world: World;
  readonly sfx: Sfx;
  readonly cam: IsoCamera;
  readonly time: number;
  readonly storm: number;
  readonly relaysOn: number;
  readonly level: LevelId;
  readonly mods: DirectorMods;
  isPlaying(): boolean;
  playerPos(): Vector3;
  playerVel(): Vector3;
  playerAlive(): boolean;
  hurtPlayer(dmg: number, from: Vector3, cause: string, rads?: number, knock?: number): void;
  poisonPlayer(rads: number, hp: number): void;
  burst(pos: Vector3, n: number, chars: string, col: RGB, speed: number, up: number, life: number, grav?: number): void;
  ripple(x: number, z: number, strength?: number): void;
  footprint(x: number, z: number): void;
  bloodDecal(x: number, z: number, size: number): void;
  scorch(x: number, z: number, size: number): void;
  floatText(pos: Vector3, text: string, col: RGB): void;
  shake(amount: number): void;
  validSpot(x: number, z: number): Vector3 | null;
  randomSpot(minD: number, maxD: number, from: Vector3): Vector3 | null;
  onKill(e: Enemy): void;
  onPuddle(): void;
  /** the player is standing in fire */
  burnPlayer(amount: number, cause: string): void;
  /** a creature caught fire from something the player started */
  onIgnite(e: Enemy): void;
}

type Proj = { x: number; y: number; z: number };

const KNOCK: Record<EnemyKind, number> = { hound: 6, husk: 2.5, tick: 7, kite: 4, spitter: 3, bloater: 1.2, raider: 3, lamprey: 0, shade: 4, brute: 0.3 };
const RED_BLOOD: RGB = [0.62, 0.1, 0.07];
const BLOOD: Record<EnemyKind, RGB> = {
  hound: RED_BLOOD,
  husk: [0.5, 0.42, 0.2],
  tick: [0.9, 0.45, 0.15],
  kite: RED_BLOOD,
  spitter: [0.45, 0.8, 0.25],
  bloater: [0.55, 0.85, 0.25],
  raider: RED_BLOOD,
  lamprey: [0.7, 0.2, 0.3],
  shade: [0.55, 0.56, 0.62],
  brute: RED_BLOOD,
};
const C = {
  red: [1.0, 0.33, 0.25] as RGB,
  orange: [1.0, 0.6, 0.25] as RGB,
  gold: [0.95, 0.78, 0.45] as RGB,
  dim: [0.55, 0.53, 0.48] as RGB,
  spark: [1.0, 0.8, 0.4] as RGB,
  toxic: [0.55, 1.0, 0.35] as RGB,
  toxicDim: [0.4, 0.85, 0.3] as RGB,
  sand: [0.8, 0.62, 0.4] as RGB,
  dust: [0.62, 0.5, 0.36] as RGB,
  name: [0.95, 0.55, 0.42] as RGB,
  tracer: [1.0, 0.45, 0.3] as RGB,
  white: [0.95, 0.93, 0.86] as RGB,
};

/** A line glyph for a direction given in screen space (x right, y up). */
function lineGlyph(sx: number, sy: number) {
  let a = (Math.atan2(sy, sx) * 180) / Math.PI;
  if (a < 0) a += 180;
  if (a < 22.5 || a > 157.5) return '-';
  if (a < 67.5) return '/';
  if (a < 112.5) return '|';
  return '\\';
}

/** Every creature in the basin: spawning, behavior, projectiles, hazards. */
export class Horde {
  enemies: Enemy[] = [];
  private shots: Shot[] = [];
  private puddles: Puddle[] = [];
  private blasts: Blast[] = [];
  fires: Fire[] = [];
  private globPool: Mesh[] = [];
  private globMat: ShaderMaterial;
  private rng: RNG;
  private spawnT = 0;
  private tmp = new Vector3();
  private tmp2 = new Vector3();

  constructor(
    private host: HordeHost,
    private G: Globals,
    private root: Group,
    seed: number,
  ) {
    this.rng = new RNG(seed * 31 + 5);
    this.globMat = worldMaterial(G);
  }

  clear() {
    for (const e of this.enemies) this.root.remove(e.model.root);
    this.enemies = [];
    for (const s of this.shots) this.recycle(s);
    this.shots = [];
    this.puddles = [];
    this.blasts = [];
    this.fires = [];
    this.spawnT = 0;
  }

  // -------------------------------------------------------------- spawning
  spawn(kind: EnemyKind, x: number, z: number, aggro = false, guard = false): Enemy {
    const def = ENEMIES[kind];
    const s = def.stats;
    const model = buildCreature(kind, this.G, this.rng.int(1, 9999));
    if (kind === 'husk') model.root.scale.setScalar(this.rng.range(0.95, 1.15));
    if (kind === 'tick') model.root.scale.setScalar(1.25);
    const e: Enemy = {
      kind,
      def,
      s,
      pos: new Vector3(x, this.host.world.heightAt(x, z), z),
      vel: new Vector3(),
      home: new Vector3(x, 0, z),
      roam: new Vector3(x, 0, z),
      aim: new Vector3(),
      from: new Vector3(),
      roamT: 0,
      facing: this.rng.range(0, TAU),
      hp: s.hp * this.host.mods.enemyHp,
      maxHp: s.hp * this.host.mods.enemyHp,
      aggro,
      alertT: aggro ? 0.8 : 0,
      hitT: 0,
      atkCd: 1,
      windup: 0,
      windMax: 1,
      flash: 0,
      dead: false,
      doomed: false,
      gibbed: false,
      deadT: 0,
      anim: this.rng.range(0, 10),
      rippleT: 0,
      seed: this.rng.next(),
      model,
      guard,
      mode: 0,
      modeT: 0,
      modeDur: this.rng.range(2.4, 4.4),
      alt: kind === 'kite' ? 3 : 0,
      side: this.rng.chance(0.5) ? 1 : -1,
      charge: 0,
      cloak: kind === 'shade' ? 0.9 : 0,
      fuse: 0,
      burst: 0,
      shotT: 0,
      special: kind === 'brute' ? this.rng.range(0.3, 1) : this.rng.range(1, 4),
      stepAcc: 0,
      stepSide: 1,
      hitOnce: false,
      tag: 0,
      burn: 0,
      burnAcc: 0,
      burnTag: '',
      lastHit: '',
    };
    model.root.position.copy(e.pos);
    model.root.rotation.y = e.facing;
    if (kind === 'lamprey') model.root.visible = false;
    this.root.add(model.root);
    this.enemies.push(e);
    return e;
  }

  spawnGroup(kind: EnemyKind, cx: number, cz: number, n: number, aggro = false, guard = false, spread = 2.5): Enemy[] {
    const out: Enemy[] = [];
    const W = this.host.world;
    for (let i = 0; i < n; i++) {
      const p = this.host.validSpot(cx + this.rng.range(-spread, spread), cz + this.rng.range(-spread, spread));
      if (!p) continue;
      if (kind === 'lamprey' && W.isRoad(p.x, p.z)) continue;
      const e = this.spawn(kind, p.x, p.z, aggro, guard);
      e.home.set(cx, 0, cz);
      out.push(e);
    }
    return out;
  }

  private groupSize(kind: EnemyKind) {
    switch (kind) {
      case 'tick':
        return this.rng.int(3, 5);
      case 'kite':
        return this.rng.int(2, 4);
      case 'hound':
        return this.rng.int(1, 3);
      case 'raider':
        return this.rng.int(2, 3);
      default:
        return 1;
    }
  }

  private count(kind: EnemyKind) {
    let n = 0;
    for (const e of this.enemies) if (e.kind === kind && !e.dead) n++;
    return n;
  }

  /** Which creatures the basin sends, by how far along the run is. */
  private pick(): EnemyKind {
    const r = this.host.relaysOn;
    const st = this.host.storm;
    const table: [EnemyKind, number][] = this.host.level === 'pine' ? [
      ['hound', 4],
      ['husk', 3],
      ['tick', 1.5],
      ['kite', r >= 1 ? 1.2 : 0.8],
      ['spitter', r >= 1 ? 0.9 : 0.4],
      ['bloater', r >= 1 ? 0.9 : 0.4],
      ['raider', r >= 1 ? 1.3 : 0.6],
      ['lamprey', 0],
      ['shade', this.count('shade') >= 4 ? 0 : (r >= 2 ? 1.2 : 0.4) + st * 2.4],
      ['brute', this.count('brute') >= 2 ? 0 : r >= 3 ? 0.5 : r >= 2 ? 0.3 : 0],
    ] : [
      ['hound', 4],
      ['husk', 3],
      ['tick', 2],
      ['kite', r >= 1 ? 1.4 : 0.8],
      ['spitter', r >= 1 ? 1.1 : 0.3],
      ['bloater', r >= 1 ? 1.0 : 0.3],
      ['raider', r >= 1 ? 1.2 : 0.4],
      ['lamprey', r >= 1 ? 0.7 : 0],
      ['shade', this.count('shade') >= 4 ? 0 : (r >= 2 ? 0.7 : 0) + st * 2.2],
      ['brute', this.count('brute') >= 2 ? 0 : r >= 3 ? 0.5 : r >= 2 ? 0.2 : 0],
    ];
    let total = 0;
    for (const [, w] of table) total += w;
    let roll = this.rng.next() * total;
    for (const [k, w] of table) {
      roll -= w;
      if (roll <= 0) return k;
    }
    return 'hound';
  }

  population() {
    let n = 0;
    for (const e of this.enemies) if (!e.dead) n += e.s.weight;
    return n;
  }

  private spawnPoint(kind: EnemyKind, minD: number, maxD: number, from: Vector3) {
    for (let i = 0; i < 8; i++) {
      const p = this.host.randomSpot(minD, maxD, from);
      if (!p) continue;
      if (kind === 'lamprey' && this.host.world.isRoad(p.x, p.z)) continue;
      return p;
    }
    return null;
  }

  /** The starting population, including the creatures that guard landmarks. */
  populate(spawn: Vector3) {
    const W = this.host.world;
    const far = (minD: number) => this.host.randomSpot(minD, PLAY_R - 4, spawn);
    const at = (kind: EnemyKind, n: number, p: Vector3 | null, guard = false, spread = 2.5) => {
      if (p) this.spawnGroup(kind, p.x, p.z, n, false, guard, spread);
    };
    const more = this.host.mods.population;
    if (this.host.level === 'pine') {
      for (let i = 0; i < Math.round(4 * more); i++) at('hound', this.rng.int(2, 3), far(36));
      for (let i = 0; i < Math.round(6 * more); i++) at('husk', 1, far(30));
      at('husk', 3, W.sites.cabins, true, 8);
      for (let i = 0; i < 2; i++) at('tick', 4, far(30), false, 1.5);
      at('kite', 3, W.sites.lookout, true, 4);
      at('kite', 2, far(40));
      for (const l of W.lakes) {
        if (l.r < 7) continue;
        const a = this.rng.range(0, TAU);
        at('spitter', 1, new Vector3(l.x + Math.cos(a) * l.r * 1.6, 0, l.z + Math.sin(a) * l.r * 1.6), true, 0.5);
      }
      for (let i = 0; i < 2; i++) at('bloater', 1, far(35));
      at('raider', 3, W.sites.checkpoint, true, 5);
      at('raider', 2, W.sites.mill, true, 5);
      at('brute', 1, W.sites.mill, true, 3);
      at('shade', 1, far(45), true, 2);
      return;
    }
    for (let i = 0; i < 4; i++) at('hound', this.rng.int(2, 3), far(36));
    for (let i = 0; i < 6; i++) at('husk', 1, far(30));
    for (let i = 0; i < 2; i++) at('tick', 4, far(28), false, 1.5);
    at('kite', 3, W.sites.ribs, true, 4);
    at('kite', 3, far(40));
    for (const l of W.lakes) {
      if (l.r < 9) continue;
      const a = this.rng.range(0, TAU);
      at('spitter', 1, new Vector3(l.x + Math.cos(a) * l.r * 1.6, 0, l.z + Math.sin(a) * l.r * 1.6), true, 0.5);
    }
    for (let i = 0; i < 2; i++) at('bloater', 1, far(35));
    const lake = W.lakes[1];
    at('bloater', 1, new Vector3(lake.x + lake.r * 1.8, 0, lake.z), false, 1);
    at('raider', 2, W.sites.fuel, true, 4);
    at('raider', 2, W.sites.jet, true, 5);
    at('raider', 2, W.sites.town, true, 6);
    for (let i = 0; i < 2; i++) {
      const p = this.spawnPoint('lamprey', 32, PLAY_R - 6, spawn);
      if (p) this.spawn('lamprey', p.x, p.z);
    }
    at('shade', 1, W.sites.ribs, true, 3);
    at('brute', 1, W.sites.town, true, 3);
  }

  /** Keep the basin topped up around the player. */
  ambient(dt: number) {
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 3.5;
    const H = this.host;
    const target = Math.min(48, (18 + H.relaysOn * 3 + Math.floor(H.storm * 12)) * H.mods.population);
    if (this.population() >= target) return;
    const kind = this.pick();
    const pt = this.spawnPoint(kind, 30, 44, H.playerPos());
    if (pt) this.spawnGroup(kind, pt.x, pt.z, this.groupSize(kind), H.storm > 0.6 && this.rng.chance(0.4));
  }

  /** A hunting party that already knows where you are. `budget` is in population units. */
  wave(budget: number, minD = 18, maxD = 26) {
    const pp = this.host.playerPos();
    let left = budget * this.host.mods.wave;
    for (let guard = 0; left > 0 && guard < 12; guard++) {
      const kind = this.pick();
      const pt = this.spawnPoint(kind, minD, maxD, pp);
      if (!pt) continue;
      const n = Math.min(this.groupSize(kind), Math.max(1, Math.ceil(left / ENEMIES[kind].stats.weight)));
      const got = this.spawnGroup(kind, pt.x, pt.z, n, true);
      left -= got.length * ENEMIES[kind].stats.weight || 0.5;
    }
  }

  // ---------------------------------------------------------------- combat
  alert(e: Enemy) {
    if (e.aggro || e.dead) return;
    e.aggro = true;
    e.alertT = 0.9;
    const sfx = this.host.sfx;
    if (Math.random() < 0.6) {
      if (e.kind === 'hound') sfx.growl(1.4);
      else if (e.kind === 'husk') sfx.growl(0.8);
      else if (e.kind === 'brute') sfx.growl(0.5);
      else if (e.kind === 'tick') sfx.chitter();
      else if (e.kind === 'kite') sfx.screech();
      else if (e.kind === 'spitter' || e.kind === 'bloater') sfx.growl(1.1);
    }
    // packs share news
    if (e.kind === 'raider' || e.kind === 'hound' || e.kind === 'tick' || e.kind === 'kite') {
      for (const o of this.enemies) {
        if (o === e || o.kind !== e.kind || o.aggro || o.dead) continue;
        if (o.pos.distanceTo(e.pos) < 14) {
          o.aggro = true;
          o.alertT = 0.9;
        }
      }
    }
  }

  alertAround(pos: Vector3, radius: number) {
    for (const e of this.enemies) if (!e.dead && !e.aggro && e.pos.distanceTo(pos) < radius) this.alert(e);
  }

  /** Where a creature can be hit on the bullet plane. Flyers are projected along the view ray so you hit what you see. */
  hitCenter(e: Enemy, out: Vector3): Vector3 {
    if (e.kind !== 'kite' || e.dead) return out.copy(e.pos);
    const fwd = this.host.cam.fwd;
    const top = e.pos.y + e.alt;
    const t = (e.pos.y + 1.1 - top) / fwd.y;
    return out.set(e.pos.x + fwd.x * t, e.pos.y + 1.1, e.pos.z + fwd.z * t);
  }

  /** Can this enemy be hurt right now? */
  targetable(e: Enemy) {
    return !e.dead && !e.doomed && !(e.kind === 'lamprey' && e.alt < 0.5);
  }

  bulletTest(p: Vector3, skip: Set<Enemy> | null): Enemy | null {
    for (const e of this.enemies) {
      if (!this.targetable(e) || (skip && skip.has(e))) continue;
      const c = this.hitCenter(e, this.tmp);
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      if (dx * dx + dz * dz > e.s.hitR * e.s.hitR) continue;
      if (e.kind !== 'kite' && p.y > e.pos.y + Math.max(2.1, e.s.height + 0.3)) continue;
      return e;
    }
    return null;
  }

  private midHeight(e: Enemy) {
    if (e.kind === 'kite') return e.alt;
    if (e.kind === 'tick') return 0.3 + e.alt;
    if (e.kind === 'lamprey') return 1.6 * Math.max(0.2, e.alt);
    return e.s.height * 0.55;
  }

  damage(e: Enemy, dmg: number, dir: Vector3, src: DamageSrc, opts: { kb?: number; tag?: string } = {}): 'hit' | 'armor' | 'immune' | 'kill' | null {
    if (e.dead || e.doomed) return null;
    if (e.kind === 'lamprey' && e.alt < 0.5) return 'immune';
    const H = this.host;
    e.lastHit = opts.tag ?? (src === 'melee' ? 'p' : src === 'bullet' ? 'b' : src === 'fire' ? e.burnTag : 'x');
    let armor = false;
    if (e.kind === 'brute' && e.mode !== 4 && src !== 'blast' && src !== 'fire') {
      if (dir.x * Math.sin(e.facing) + dir.z * Math.cos(e.facing) < -0.3) {
        dmg *= 0.3;
        armor = true;
      }
    }
    e.hp -= dmg;
    e.flash = 0.12;
    e.hitT = 2;
    const kb = src === 'fire' ? 0 : KNOCK[e.kind] * (src === 'melee' ? 1.4 : 1) * (opts.kb ?? 1) * (e.kind === 'brute' && e.mode === 2 ? 0 : 1);
    e.vel.addScaledVector(dir, kb);
    this.alert(e);
    if (e.kind === 'shade') {
      e.cloak = 0;
      if (e.mode === 0) {
        e.mode = e.hp < e.maxHp * 0.5 ? 2 : 1;
        e.modeT = 0;
      }
    }
    if (e.kind === 'kite' && e.mode === 1) {
      e.mode = 3;
      e.modeT = 0;
      e.charge = 0;
    }
    const at = e.pos.clone().setY(e.pos.y + this.midHeight(e));
    if (src === 'fire') {
      H.burst(at, 2, "'^*", C.orange, 1.5, 2, 0.5, -1);
      H.floatText(at.clone().setY(at.y + 0.9), `${Math.round(dmg)}`, C.orange);
      if (Math.random() < 0.5) H.sfx.crackle();
    } else if (armor) {
      H.burst(at, 5, "*+'", C.spark, 3, 2, 0.35, 4);
      H.floatText(at.clone().setY(at.y + 0.9), `${Math.round(dmg)}`, C.dim);
      H.sfx.clank();
    } else {
      H.burst(at, 5, ';,.', BLOOD[e.kind], 2.5, 2, 0.55);
      H.floatText(at.clone().setY(at.y + 0.9), `${Math.round(dmg)}`, C.gold);
      H.sfx.hit();
    }
    if (e.hp <= 0) {
      if (e.kind === 'bloater') {
        // a gasbag gets one last breath, and spends it
        e.doomed = true;
        e.hp = 0;
        e.fuse = 0.28;
        e.charge = 1;
        H.onKill(e);
        return 'kill';
      }
      this.kill(e);
      return 'kill';
    }
    return armor ? 'armor' : 'hit';
  }

  private kill(e: Enemy) {
    const H = this.host;
    e.dead = true;
    e.deadT = 0;
    e.windup = 0;
    e.charge = 0;
    H.sfx.kill();
    if (e.kind !== 'kite' || e.alt < 1.2) H.bloodDecal(e.pos.x, e.pos.z, e.kind === 'brute' ? 2.2 : e.kind === 'tick' ? 0.5 : 1.2);
    H.burst(e.pos.clone().setY(e.pos.y + this.midHeight(e)), e.kind === 'tick' ? 5 : 10, ';,.:', BLOOD[e.kind], 3, 3, 0.8);
    if (e.kind === 'tick') H.burst(e.pos.clone().setY(e.pos.y + 0.3), 5, "*'.", C.orange, 2, 2.5, 0.7);
    if (e.kind === 'shade') H.burst(e.pos.clone().setY(e.pos.y + 1.4), 16, '.:·-', C.dust, 3, 1.5, 1.2, 0);
    H.onKill(e);
  }

  explode(at: Vector3, r: number, dmg: number, rads: number, src: Enemy | null, opts: ExplodeOpts = {}) {
    const H = this.host;
    H.shake(1.4);
    H.sfx.boom();
    H.burst(at, 26, '*#%@&', [1, 0.62, 0.25], 7, 4, 0.9, 6);
    if (opts.toxic !== false) H.burst(at, 16, 'oO°.', C.toxic, 4, 3, 1.2, 2);
    else H.burst(at, 14, ".,'·", C.dim, 9, 3, 0.7, 6);
    H.scorch(at.x, at.z, 2.2);
    this.blasts.push({ pos: at.clone(), t: 0, r });
    const pp = H.playerPos();
    const pd = Math.hypot(pp.x - at.x, pp.z - at.z);
    if (pd < r && H.playerAlive()) H.hurtPlayer(dmg * (1 - 0.65 * (pd / r)) * (opts.selfMul ?? 1), at, opts.cause ?? (src ? src.def.cause : 'A BLAST'), rads * (1 - pd / r), 10);
    for (const o of this.enemies) {
      if (o === src || o.dead) continue;
      const od = Math.hypot(o.pos.x - at.x, o.pos.z - at.z);
      if (od > r) continue;
      const dir = this.tmp2.set(o.pos.x - at.x, 0, o.pos.z - at.z).normalize();
      // gasbags set each other off
      if (o.kind === 'bloater' && o.fuse <= 0) o.fuse = 0.25 + Math.random() * 0.25;
      this.damage(o, dmg * (opts.enemyMul ?? 1.4) * (1 - 0.5 * (od / r)), dir, 'blast', { tag: opts.tag });
    }
  }

  // ------------------------------------------------------------------ fire
  /** Set the ground alight. Returns false if it landed in water and fizzled. */
  ignite(x: number, z: number, r: number, time: number, dps: number, tag: string, wild = false) {
    const H = this.host;
    if (H.world.isWater(x, z)) {
      H.ripple(x, z, 1.4);
      H.burst(new Vector3(x, H.world.heightAt(x, z) + 0.4, z), 10, '°o.', C.dim, 2, 3, 0.9, -1);
      return false;
    }
    this.fires.push({ x, z, r, life: time, max: time, dps, tag, wild });
    H.scorch(x, z, r * 0.7);
    return true;
  }

  /** Is there fire at this point? */
  fireAt(x: number, z: number) {
    for (const f of this.fires) if (Math.hypot(x - f.x, z - f.z) < f.r * this.fireK(f)) return f;
    return null;
  }

  private fireK(f: Fire) {
    return Math.min(1, f.life / 1.4) * Math.min(1, (f.max - f.life) / 0.25 + 0.4);
  }

  private setAlight(e: Enemy, tag: string, secs: number) {
    if (e.dead || e.doomed || !this.targetable(e)) return;
    if (e.kind === 'kite' && e.alt > 2.2) return;
    const fresh = e.burn <= 0;
    e.burn = Math.max(e.burn, secs);
    if (fresh || !e.burnTag) e.burnTag = tag;
    if (e.kind === 'bloater' && e.fuse <= 0) e.fuse = 0.6;
    this.alert(e);
    if (fresh && /^m/.test(tag)) this.host.onIgnite(e);
  }

  private updateFires(dt: number) {
    const H = this.host;
    const pp = H.playerPos();
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.fires.splice(i, 1);
        continue;
      }
      const R = f.r * this.fireK(f);
      if (H.playerAlive() && Math.hypot(pp.x - f.x, pp.z - f.z) < R) H.burnPlayer(f.dps * dt * 0.55, f.wild ? 'THE FIRE' : /^m/.test(f.tag) ? 'YOUR OWN FIRE' : 'A FIRE');
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.pos.x - f.x, e.pos.z - f.z) > R + e.s.radius * 0.5) continue;
        this.setAlight(e, f.tag, 2.6);
        e.burnAcc += f.dps * dt * 0.6;
      }
      if (Math.hypot(pp.x - f.x, pp.z - f.z) < 20 && Math.random() < dt * 4) H.sfx.crackle();
    }
  }

  /** Burning creatures take damage over time and spread it to anything they brush past. */
  private updateBurning(e: Enemy, dt: number) {
    if (e.burn <= 0) return;
    const H = this.host;
    e.burn -= dt;
    e.burnAcc += 8 * dt;
    if (Math.random() < dt * 9) H.burst(e.pos.clone().setY(e.pos.y + this.midHeight(e) + 0.3), 1, "'^*\"", C.orange, 0.8, 2.2, 0.55, -1.5);
    if (Math.random() < dt * 1.5) {
      for (const o of this.enemies) {
        if (o === e || o.dead || o.burn > 0) continue;
        if (Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < (e.s.radius + o.s.radius) * 1.5 + 0.4) this.setAlight(o, e.burnTag, 2);
      }
    }
    if (e.burnAcc >= 6 || (e.burn <= 0 && e.burnAcc > 0.5)) {
      const a = e.burnAcc;
      e.burnAcc = 0;
      this.damage(e, a, this.tmp2.set(0, 0, 0), 'fire', { tag: e.burnTag });
    }
    if (e.burn <= 0) e.burnAcc = 0;
  }

  private detonate(e: Enemy) {
    const at = e.pos.clone().setY(e.pos.y + 1.0);
    e.dead = true;
    e.gibbed = true;
    e.deadT = 0;
    e.fuse = 0;
    e.model.root.visible = false;
    this.explode(at, 3.8, e.s.dmg, 14, e);
    this.puddles.push({ x: e.pos.x, z: e.pos.z, r: 2.6, life: 5, gas: true });
  }

  // -------------------------------------------------------------- movement
  private clampArena(p: Vector3) {
    const R = Math.hypot(p.x, p.z);
    if (R > PLAY_R) {
      p.x *= PLAY_R / R;
      p.z *= PLAY_R / R;
    }
  }

  private steer(e: Enemy, tx: number, tz: number, spd: number, dt: number, opts: { accel?: number; collide?: boolean; water?: boolean } = {}) {
    const W = this.host.world;
    const fly = e.kind === 'kite';
    for (const o of this.enemies) {
      if (o === e || o.dead || (o.kind === 'kite') !== fly) continue;
      if (o.kind === 'lamprey' && o.alt < 0.5) continue;
      const sx = e.pos.x - o.pos.x;
      const sz = e.pos.z - o.pos.z;
      const sd = sx * sx + sz * sz;
      const min = (e.s.radius + o.s.radius) * 1.6;
      const m2 = min * min;
      if (sd < m2 && sd > 1e-4) {
        const f = (m2 - sd) / m2;
        const l = Math.sqrt(sd);
        tx += (sx / l) * f * 1.5;
        tz += (sz / l) * f * 1.5;
      }
    }
    if (opts.water !== false && !fly && W.isWater(e.pos.x, e.pos.z)) spd *= 0.6;
    const k = 1 - Math.exp(-(opts.accel ?? 8) * dt);
    e.vel.x += (tx * spd - e.vel.x) * k;
    e.vel.z += (tz * spd - e.vel.z) * k;
    e.pos.x += e.vel.x * dt;
    e.pos.z += e.vel.z * dt;
    let hit = false;
    if (opts.collide !== false && !fly) hit = W.colliders.resolve(e.pos, e.s.radius);
    this.clampArena(e.pos);
    e.pos.y = W.heightAt(e.pos.x, e.pos.z);
    return hit;
  }

  private face(e: Enemy, angle: number, rate: number, dt: number) {
    e.facing += angleDiff(e.facing, angle) * Math.min(1, dt * rate);
  }

  private faceVel(e: Enemy, rate: number, dt: number) {
    if (Math.hypot(e.vel.x, e.vel.z) > 0.2) this.face(e, Math.atan2(e.vel.x, e.vel.z), rate, dt);
  }

  private roamDir(e: Enemy, dt: number, radius: number): [number, number, number] {
    e.roamT -= dt;
    if (e.roamT <= 0 || Math.hypot(e.roam.x - e.pos.x, e.roam.z - e.pos.z) < 1) {
      e.roamT = this.rng.range(3, 8);
      const a = this.rng.range(0, TAU);
      e.roam.set(e.home.x + Math.cos(a) * radius, 0, e.home.z + Math.sin(a) * radius);
    }
    const rx = e.roam.x - e.pos.x;
    const rz = e.roam.z - e.pos.z;
    const rl = Math.hypot(rx, rz) || 1;
    return [rx / rl, rz / rl, e.roamT > 5 ? 0 : e.s.walk];
  }

  private wander(e: Enemy, dt: number, radius: number) {
    const [tx, tz, spd] = this.roamDir(e, dt, radius);
    this.steer(e, tx, tz, spd, dt);
    this.faceVel(e, 6, dt);
  }

  /** Lampreys swim through sand but stop dead at water and asphalt. */
  private burrow(e: Enemy, tx: number, tz: number, spd: number, dt: number) {
    const W = this.host.world;
    const ok = (x: number, z: number) => !W.isWater(x, z) && !W.isRoad(x, z) && Math.hypot(x, z) < PLAY_R - 2;
    const l = Math.hypot(tx, tz);
    const k = 1 - Math.exp(-5 * dt);
    let found = false;
    if (l > 1e-4 && spd > 0) {
      tx /= l;
      tz /= l;
      for (const a of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        const rx = tx * c - tz * s;
        const rz = tx * s + tz * c;
        if (ok(e.pos.x + rx * 1.1, e.pos.z + rz * 1.1)) {
          e.vel.x += (rx * spd - e.vel.x) * k;
          e.vel.z += (rz * spd - e.vel.z) * k;
          found = true;
          break;
        }
      }
    }
    if (!found) e.vel.multiplyScalar(Math.exp(-8 * dt));
    const nx = e.pos.x + e.vel.x * dt;
    const nz = e.pos.z + e.vel.z * dt;
    if (ok(nx, nz)) {
      e.pos.x = nx;
      e.pos.z = nz;
    } else e.vel.set(0, 0, 0);
    e.pos.y = W.heightAt(e.pos.x, e.pos.z);
    if (Math.hypot(e.vel.x, e.vel.z) > 0.3) e.facing = Math.atan2(e.vel.x, e.vel.z);
  }

  /** Clear shot between two points at chest height? */
  private los(a: Vector3, b: Vector3) {
    const W = this.host.world;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const n = Math.ceil(Math.hypot(dx, dz) / 1.2);
    for (let i = 1; i < n; i++) {
      const x = a.x + (dx * i) / n;
      const z = a.z + (dz * i) / n;
      const g = W.heightAt(x, z);
      if (g > a.y + 2.4) return false;
      if (W.colliders.blocked(x, g + 1.2, z, g)) return false;
    }
    return true;
  }

  /** Telegraphed melee: start a windup in range, land the hit when it runs out. Returns true when a swing resolved. */
  private melee(e: Enemy, d: number, dt: number, dmg = e.s.dmg, range = e.s.range, windup = e.s.windup, cd = e.s.cd) {
    const H = this.host;
    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) {
        e.windup = 0;
        e.atkCd = cd;
        if (d < range + 0.5 && H.playerAlive()) H.hurtPlayer(dmg * (0.9 + Math.random() * 0.2), e.pos, e.def.cause);
        return true;
      }
    } else if (e.aggro && d < range && e.atkCd <= 0 && H.playerAlive()) {
      e.windup = windup;
      e.windMax = windup;
    }
    return false;
  }

  // ---------------------------------------------------------------- update
  update(dt: number) {
    const H = this.host;
    const pp = H.playerPos();
    const alive = H.playerAlive();
    const canSee = alive && H.isPlaying();
    const diff = (1 + H.relaysOn * 0.05 + H.storm * 0.12) * H.mods.enemySpeed;
    const focus = H.cam.focus;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.flash = Math.max(0, e.flash - dt);
      e.hitT = Math.max(0, e.hitT - dt);
      e.alertT = Math.max(0, e.alertT - dt);
      e.tag = Math.max(0, e.tag - dt);
      e.atkCd -= dt;
      e.special -= dt;
      if (e.dead) {
        this.applyMats(e);
        if (this.updateDead(e, dt)) {
          this.root.remove(e.model.root);
          this.enemies.splice(i, 1);
        }
        continue;
      }
      const dx = pp.x - e.pos.x;
      const dz = pp.z - e.pos.z;
      const d = Math.hypot(dx, dz) || 1e-3;
      if (!e.aggro && canSee && d < e.s.aggro * (1 - H.storm * 0.25)) this.alert(e);
      if (e.aggro && (d > 46 || !alive)) {
        e.aggro = false;
        if (e.kind !== 'lamprey' || e.mode === 0) e.mode = 0;
        e.charge = 0;
        e.burst = 0;
      }
      this.updateBurning(e, dt);
      if (e.dead) continue;
      const ox = e.pos.x;
      const oz = e.pos.z;
      this.behave(e, dt, dx / d, dz / d, d, diff, pp, alive);
      const moved = Math.hypot(e.pos.x - ox, e.pos.z - oz);
      const v = moved / Math.max(dt, 1e-4);
      e.anim += moved * GAIT[e.kind];
      if (e.kind !== 'kite' && e.kind !== 'lamprey' && v > 0.5 && H.world.isWater(e.pos.x, e.pos.z)) {
        e.rippleT -= dt;
        if (e.rippleT <= 0) {
          e.rippleT = 0.45;
          H.ripple(e.pos.x, e.pos.z, 0.6);
        }
      }
      if (e.kind === 'shade') {
        // the only honest thing about a shade: it leaves prints
        e.stepAcc += moved;
        if (e.stepAcc > 0.85) {
          e.stepAcc = 0;
          e.stepSide *= -1;
          H.footprint(e.pos.x + Math.cos(e.facing) * 0.14 * e.stepSide, e.pos.z - Math.sin(e.facing) * 0.14 * e.stepSide);
        }
      }
      this.applyMats(e);
      const m = e.model;
      m.root.position.copy(e.pos);
      m.root.rotation.set(0, e.facing, 0);
      const lunge = e.windup > 0 ? 1 - e.windup / e.windMax : 0;
      poseCreature(e.kind, m, { t: H.time, anim: e.anim, speed: v, aggro: e.aggro, lunge, charge: e.charge, alt: e.alt, mode: e.mode });
      m.root.visible = Math.hypot(e.pos.x - focus.x, e.pos.z - focus.z) < 50 && !(e.kind === 'lamprey' && e.alt < 0.02);
      // recycle calm, far away creatures so the spawner can bring them back near the action
      if (!e.aggro && !e.guard && d > 75) {
        this.root.remove(m.root);
        this.enemies.splice(i, 1);
      }
    }
    this.updateShots(dt);
    this.updatePuddles(dt);
    this.updateFires(dt);
  }

  private applyMats(e: Enemy) {
    const m = e.model;
    const f = e.flash > 0 ? 0.85 : 0;
    m.mat.uniforms.uFlash.value = f;
    m.glow.uniforms.uFlash.value = f * 0.5;
    if (e.dead) return;
    if (e.kind === 'shade') {
      m.mat.uniforms.uDissolve.value = e.cloak * 0.94;
      m.glow.uniforms.uDissolve.value = e.cloak * 0.4;
    } else if (e.kind === 'raider') {
      m.glow.uniforms.uEmitBoost.value = 1 + e.charge * 1.6;
    } else if (e.kind === 'tick') {
      m.glow.uniforms.uEmitBoost.value = 0.8 + 0.4 * Math.sin(this.host.time * 3 + e.seed * 9);
    }
  }

  private updateDead(e: Enemy, dt: number): boolean {
    e.deadT += dt;
    const m = e.model;
    if (e.gibbed) {
      m.root.visible = false;
      return e.deadT > 0.2;
    }
    if (e.kind === 'kite') {
      e.alt = Math.max(0, e.alt - dt * (2 + e.deadT * 10));
      m.body.position.y = e.alt;
    }
    if (e.kind === 'lamprey') {
      e.alt = Math.max(0, e.alt - dt * 0.7);
      m.body.position.y = -3.2 * (1 - e.alt);
      m.root.visible = e.alt > 0.02;
    } else {
      m.root.rotation.z = Math.min(Math.PI / 2, e.deadT * 5);
      m.root.position.y = e.pos.y - Math.max(0, e.deadT - 1.5) * 0.4;
    }
    const dis = smoothstep(1.2, 3.2, e.deadT);
    m.mat.uniforms.uDissolve.value = dis;
    m.glow.uniforms.uDissolve.value = dis;
    return e.deadT > 3.4;
  }

  // ------------------------------------------------------------- behaviors
  private behave(e: Enemy, dt: number, nx: number, nz: number, d: number, diff: number, pp: Vector3, alive: boolean) {
    const H = this.host;
    const W = H.world;
    const s = e.s;
    switch (e.kind) {
      // Fast pack hunter: rushes, bites, circles while the bite recharges.
      case 'hound': {
        if (e.aggro) {
          let tx = nx;
          let tz = nz;
          let spd = s.run * diff;
          if (e.atkCd > 0.2 && d < 4) {
            const cx = tx * 0.2 - tz * e.side;
            const cz = tz * 0.2 + tx * e.side;
            tx = cx;
            tz = cz;
          }
          if (d < s.range * 0.8) spd = 0.5;
          this.steer(e, tx, tz, spd, dt);
          this.face(e, Math.atan2(nx, nz), 10, dt);
        } else this.wander(e, dt, 10);
        this.melee(e, d, dt);
        break;
      }

      // Slow, heavy, relentless.
      case 'husk': {
        if (e.aggro) {
          this.steer(e, nx, nz, d < s.range * 0.8 ? 0.5 : s.run * diff, dt);
          this.face(e, Math.atan2(nx, nz), 10, dt);
        } else this.wander(e, dt, 10);
        this.melee(e, d, dt);
        break;
      }

      // Tiny swarmer: zigzags in, then leaps the last few meters.
      case 'tick': {
        if (e.mode === 1) {
          e.modeT += dt;
          const u = Math.min(1, e.modeT / 0.42);
          e.pos.x = lerp(e.from.x, e.aim.x, u);
          e.pos.z = lerp(e.from.z, e.aim.z, u);
          W.colliders.resolve(e.pos, s.radius);
          this.clampArena(e.pos);
          e.pos.y = W.heightAt(e.pos.x, e.pos.z);
          e.alt = 3.2 * u * (1 - u);
          this.face(e, Math.atan2(e.aim.x - e.from.x, e.aim.z - e.from.z), 20, dt);
          if (u >= 1) {
            e.mode = 0;
            e.alt = 0;
            e.atkCd = s.cd + 0.4;
            e.vel.set(0, 0, 0);
            if (alive && Math.hypot(pp.x - e.pos.x, pp.z - e.pos.z) < 1.05) H.hurtPlayer(s.dmg + 2, e.pos, e.def.cause);
            H.burst(e.pos.clone().setY(e.pos.y + 0.1), 3, '.,', C.dust, 1.2, 1, 0.4);
          }
          break;
        }
        if (e.aggro) {
          const wig = Math.sin(H.time * 8 + e.seed * 20) * 0.75;
          let tx = nx - nz * wig;
          let tz = nz + nx * wig;
          const l = Math.hypot(tx, tz) || 1;
          tx /= l;
          tz /= l;
          this.steer(e, tx, tz, d < s.range * 0.8 ? 0.4 : s.run * diff, dt, { accel: 12 });
          this.faceVel(e, 14, dt);
          if (d < 4.4 && d > 1.3 && e.atkCd <= 0 && alive) {
            e.mode = 1;
            e.modeT = 0;
            e.from.copy(e.pos);
            const pv = H.playerVel();
            e.aim.set(pp.x + pv.x * 0.22, 0, pp.z + pv.z * 0.22);
            if (Math.random() < 0.5) H.sfx.chitter();
          }
        } else this.wander(e, dt, 4);
        this.melee(e, d, dt);
        break;
      }

      // Flyer: circles out of reach, then dives through you.
      case 'kite': {
        const base = 3.0 + Math.sin(H.time * 1.3 + e.seed * 6) * 0.25;
        const fly = { collide: false, water: false, accel: 3 };
        if (!e.aggro && e.mode !== 2) {
          e.mode = 0;
          const a = e.seed * TAU + H.time * 0.55 * e.side;
          const tx = e.home.x + Math.cos(a) * 5 - e.pos.x;
          const tz = e.home.z + Math.sin(a) * 5 - e.pos.z;
          const l = Math.hypot(tx, tz) || 1;
          this.steer(e, tx / l, tz / l, Math.min(s.walk * 1.8, l * 2), dt, fly);
          e.alt += (base - e.alt) * Math.min(1, dt * 2);
          this.faceVel(e, 5, dt);
          break;
        }
        if (e.mode === 0) {
          const a = Math.atan2(e.pos.z - pp.z, e.pos.x - pp.x) + e.side * 0.7;
          const tx = pp.x + Math.cos(a) * 6.5 - e.pos.x;
          const tz = pp.z + Math.sin(a) * 6.5 - e.pos.z;
          const l = Math.hypot(tx, tz) || 1;
          this.steer(e, tx / l, tz / l, s.run * diff * Math.min(1, l / 2 + 0.4), dt, fly);
          e.alt += (base - e.alt) * Math.min(1, dt * 2);
          this.faceVel(e, 5, dt);
          e.modeT += dt;
          if (e.modeT > e.modeDur && e.atkCd <= 0 && d < 12 && alive) {
            e.mode = 1;
            e.modeT = 0;
            H.sfx.screech();
          }
        } else if (e.mode === 1) {
          e.modeT += dt;
          e.charge = Math.min(1, e.modeT / 0.45);
          e.vel.multiplyScalar(Math.exp(-4 * dt));
          e.pos.addScaledVector(e.vel, dt);
          this.clampArena(e.pos);
          e.pos.y = W.heightAt(e.pos.x, e.pos.z);
          this.face(e, Math.atan2(nx, nz), 8, dt);
          e.alt += (base + 0.4 - e.alt) * Math.min(1, dt * 3);
          if (e.modeT >= 0.45) {
            const pv = H.playerVel();
            e.aim.set(pp.x + pv.x * 0.35, 0, pp.z + pv.z * 0.35);
            e.from.copy(e.pos);
            const dir = this.tmp.set(e.aim.x - e.pos.x, 0, e.aim.z - e.pos.z);
            const L = dir.length() || 1;
            dir.divideScalar(L);
            e.vel.set(dir.x * 12, 0, dir.z * 12);
            e.special = L;
            e.mode = 2;
            e.modeT = 0;
            e.hitOnce = false;
            e.charge = 0;
            e.facing = Math.atan2(dir.x, dir.z);
          }
        } else if (e.mode === 2) {
          e.modeT += dt;
          e.pos.addScaledVector(e.vel, dt);
          this.clampArena(e.pos);
          e.pos.y = W.heightAt(e.pos.x, e.pos.z);
          const sp = Math.hypot(e.vel.x, e.vel.z) || 1;
          const along = ((e.pos.x - e.from.x) * e.vel.x + (e.pos.z - e.from.z) * e.vel.z) / sp;
          const L = Math.max(1, e.special);
          e.alt = along < L ? lerp(base + 0.4, 0.85, smoothstep(0, 1, along / L)) : 0.85 + (along - L) * 0.7;
          if (!e.hitOnce && d < 1.25 && e.alt < 1.8 && alive) {
            e.hitOnce = true;
            H.hurtPlayer(s.dmg, e.pos, e.def.cause);
          }
          if (along > L + 3.5 || e.modeT > 1.8) {
            e.mode = 3;
            e.modeT = 0;
          }
        } else {
          e.modeT += dt;
          e.vel.multiplyScalar(Math.exp(-1.5 * dt));
          e.pos.addScaledVector(e.vel, dt);
          this.clampArena(e.pos);
          e.pos.y = W.heightAt(e.pos.x, e.pos.z);
          e.alt += (base - e.alt) * Math.min(1, dt * 2.5);
          this.faceVel(e, 4, dt);
          if (e.modeT > 0.9) {
            e.mode = 0;
            e.modeT = 0;
            e.modeDur = this.rng.range(2.2, 4.2);
            e.atkCd = s.cd * this.rng.range(0.8, 1.2);
          }
        }
        break;
      }

      // Artillery: keeps its distance and lobs radioactive globs.
      case 'spitter': {
        if (e.mode === 1) {
          e.modeT += dt;
          e.charge = Math.min(1, e.modeT / s.windup);
          this.steer(e, 0, 0, 0, dt);
          this.face(e, Math.atan2(nx, nz), 10, dt);
          if (e.modeT >= s.windup) {
            this.spit(e, pp, d);
            e.mode = 0;
            e.atkCd = s.cd + this.rng.range(-0.4, 0.5);
          }
          break;
        }
        e.charge = Math.max(0, e.charge - dt * 3);
        if (e.aggro) {
          let tx: number;
          let tz: number;
          let spd: number;
          if (d > 13) {
            tx = nx;
            tz = nz;
            spd = s.run * diff;
          } else if (d < 7) {
            tx = -nx;
            tz = -nz;
            spd = s.run * 0.9;
          } else {
            if (e.special <= 0) {
              e.side *= -1;
              e.special = this.rng.range(1.8, 3.2);
            }
            tx = -nz * e.side;
            tz = nx * e.side;
            spd = s.walk * 1.8;
          }
          this.steer(e, tx, tz, spd, dt);
          this.face(e, Math.atan2(nx, nz), 8, dt);
          if (e.atkCd <= 0 && d < s.range && d > 2.2 && alive) {
            e.mode = 1;
            e.modeT = 0;
            H.sfx.gurgle();
          }
        } else this.wander(e, dt, 6);
        break;
      }

      // Walking bomb: swells and bursts when it reaches you, or when it dies.
      case 'bloater': {
        if (e.fuse > 0) {
          e.fuse -= dt;
          e.charge = e.doomed ? 1 : clamp(1 - e.fuse / s.windup, 0, 1);
          this.steer(e, nx, nz, e.doomed ? 0 : 1.2, dt, { accel: 3 });
          this.face(e, Math.atan2(nx, nz), 6, dt);
          if (e.fuse <= 0) this.detonate(e);
          break;
        }
        if (e.aggro) {
          this.steer(e, nx, nz, s.run * diff, dt, { accel: 4 });
          this.face(e, Math.atan2(nx, nz), 5, dt);
          if (d < s.range && alive) {
            e.fuse = s.windup;
            H.sfx.hiss();
          }
        } else this.wander(e, dt, 5);
        break;
      }

      // Gunner: strafes at range, aims with a visible sight line, fires bursts.
      case 'raider': {
        if (e.burst > 0) {
          e.shotT -= dt;
          this.steer(e, -nz * e.side, nx * e.side, s.walk * 0.6, dt);
          this.face(e, Math.atan2(nx, nz), 14, dt);
          if (e.shotT <= 0) {
            this.raiderFire(e, pp);
            e.burst--;
            e.shotT = 0.13;
            if (e.burst === 0) {
              e.mode = 0;
              e.charge = 0;
              e.atkCd = s.cd + this.rng.range(-0.3, 0.6);
            }
          }
          break;
        }
        if (e.mode === 1) {
          e.modeT += dt;
          e.charge = Math.min(1, e.modeT / s.windup);
          this.steer(e, 0, 0, 0, dt);
          this.face(e, Math.atan2(nx, nz), 12, dt);
          if (e.modeT >= s.windup) {
            e.mode = 2;
            e.burst = 3;
            e.shotT = 0;
          }
          break;
        }
        if (e.aggro) {
          let tx: number;
          let tz: number;
          let spd: number;
          if (d > 14) {
            tx = nx;
            tz = nz;
            spd = s.run * diff;
          } else if (d < 5.5) {
            tx = -nx;
            tz = -nz;
            spd = s.run * 0.85;
          } else {
            if (e.special <= 0) {
              e.side *= -1;
              e.special = this.rng.range(1.4, 2.8);
            }
            tx = -nz * e.side + nx * 0.15;
            tz = nx * e.side + nz * 0.15;
            spd = 3;
          }
          this.steer(e, tx, tz, spd, dt);
          this.face(e, Math.atan2(nx, nz), 8, dt);
          if (e.atkCd <= 0 && d < s.range && alive && this.los(e.pos, pp)) {
            e.mode = 1;
            e.modeT = 0;
          }
        } else this.wander(e, dt, 7);
        break;
      }

      // Burrower: hunts under the sand, erupts, stays up a moment, dives.
      case 'lamprey': {
        if (e.mode === 0 || e.mode === 4) {
          e.alt = Math.max(0, e.alt - dt * 3);
          let tx = 0;
          let tz = 0;
          let spd = 0;
          if (e.mode === 4) {
            e.modeT += dt;
            tx = -nz * e.side - nx * 0.6;
            tz = nx * e.side - nz * 0.6;
            spd = s.run * 0.8;
            if (e.modeT > 1.3) {
              e.mode = 0;
              e.modeT = 0;
            }
          } else if (e.aggro) {
            tx = nx;
            tz = nz;
            spd = s.run * diff * (d < 5 ? 0.75 : 1);
          } else {
            [tx, tz, spd] = this.roamDir(e, dt, 9);
          }
          this.burrow(e, tx, tz, spd, dt);
          if (e.mode === 0 && e.aggro && d < 2.9 && e.atkCd <= 0 && alive) {
            e.mode = 1;
            e.modeT = 0;
            e.vel.set(0, 0, 0);
            H.sfx.rumble();
          }
        } else if (e.mode === 1) {
          e.modeT += dt;
          e.charge = Math.min(1, e.modeT / s.windup);
          if (Math.random() < dt * 20) H.burst(e.pos.clone().setY(e.pos.y + 0.1), 1, '.,`', C.sand, 1.5, 1.5, 0.4);
          if (e.modeT >= s.windup) {
            e.mode = 2;
            e.modeT = 0;
            e.charge = 0;
            e.atkCd = 0.8;
            e.facing = Math.atan2(nx, nz);
            H.sfx.erupt();
            H.shake(0.8);
            H.burst(e.pos.clone().setY(e.pos.y + 0.3), 18, ".,:;`'", C.sand, 4, 4, 0.9);
            if (d < s.range && alive) H.hurtPlayer(s.dmg, e.pos, e.def.cause, 0, 9);
          }
        } else if (e.mode === 2) {
          e.modeT += dt;
          e.alt = Math.min(1, e.alt + dt * 4.5);
          this.face(e, Math.atan2(nx, nz), 5, dt);
          this.melee(e, d, dt, s.dmg * 0.8, 2.0, 0.35, s.cd);
          if (e.modeT > 2.7 || (e.hp < e.maxHp * 0.35 && e.modeT > 0.9)) {
            e.mode = 3;
            e.modeT = 0;
            e.windup = 0;
          }
        } else {
          e.modeT += dt;
          e.alt = Math.max(0, 1 - e.modeT / 0.45);
          if (e.modeT > 0.45) {
            e.mode = 4;
            e.modeT = 0;
            e.alt = 0;
            e.atkCd = 2.2;
            e.side = this.rng.chance(0.5) ? 1 : -1;
            H.burst(e.pos.clone().setY(e.pos.y + 0.2), 8, '.,:', C.sand, 2.5, 2, 0.6);
          }
        }
        break;
      }

      // Stalker: nearly invisible, circles, rushes in, slashes, melts away.
      case 'shade': {
        const reveal = e.hitT > 0.9 || d < 2.4 || W.isWater(e.pos.x, e.pos.z) || e.windup > 0;
        const target = reveal ? 0 : e.mode === 1 ? 0.5 : 0.9;
        e.cloak += (target - e.cloak) * Math.min(1, dt * (target < e.cloak ? 10 : 2.5));
        if (!e.aggro) {
          this.wander(e, dt, 8);
          break;
        }
        if (e.mode === 0) {
          const a = Math.atan2(e.pos.z - pp.z, e.pos.x - pp.x) + e.side * 0.55;
          const tx = pp.x + Math.cos(a) * 7.5 - e.pos.x;
          const tz = pp.z + Math.sin(a) * 7.5 - e.pos.z;
          const l = Math.hypot(tx, tz) || 1;
          this.steer(e, tx / l, tz / l, Math.min(s.walk * 1.8, 1 + l), dt);
          this.faceVel(e, 6, dt);
          e.modeT += dt;
          if (e.modeT > e.modeDur && e.atkCd <= 0 && alive) {
            e.mode = 1;
            e.modeT = 0;
            H.sfx.whisper();
          }
        } else if (e.mode === 1) {
          e.modeT += dt;
          this.steer(e, nx, nz, d < s.range * 0.8 ? 0.5 : s.run * diff, dt, { accel: 10 });
          this.face(e, Math.atan2(nx, nz), 12, dt);
          if (this.melee(e, d, dt) || e.modeT > 2.6) {
            e.mode = 2;
            e.modeT = 0;
          }
        } else {
          e.modeT += dt;
          this.steer(e, -nx - nz * e.side * 0.5, -nz + nx * e.side * 0.5, s.run * 0.75, dt);
          this.faceVel(e, 8, dt);
          if (e.modeT > 1.4) {
            e.mode = 0;
            e.modeT = 0;
            e.modeDur = this.rng.range(2.4, 4.6);
            e.side = this.rng.chance(0.5) ? 1 : -1;
          }
        }
        break;
      }

      // Armoured charger: roars, charges in a straight line, slams up close.
      case 'brute': {
        if (e.mode === 0) {
          if (e.aggro) {
            this.steer(e, nx, nz, d < s.range * 0.8 ? 0.3 : s.run * diff, dt, { accel: 3 });
            this.face(e, Math.atan2(nx, nz), 3, dt);
            if (this.melee(e, d, dt)) {
              H.shake(0.9);
              H.sfx.stomp();
              H.burst(e.pos.clone().setY(e.pos.y + 0.1), 12, '.,:', C.dust, 4, 2, 0.6);
            }
            if (e.windup <= 0 && e.special <= 0 && d > 4.5 && d < 15 && alive && this.los(e.pos, pp)) {
              e.mode = 1;
              e.modeT = 0;
              H.sfx.roar();
              H.shake(0.5);
            }
          } else this.wander(e, dt, 7);
        } else if (e.mode === 1) {
          e.modeT += dt;
          e.charge = Math.min(1, e.modeT / 0.95);
          this.steer(e, 0, 0, 0, dt);
          this.face(e, Math.atan2(nx, nz), 6, dt);
          if (Math.random() < dt * 12) H.burst(e.pos.clone().setY(e.pos.y + 0.1), 1, '.,`', C.dust, 2, 1, 0.5);
          if (e.modeT >= 0.95) {
            e.mode = 2;
            e.modeT = 0;
            e.charge = 0;
            e.hitOnce = false;
            e.aim.set(Math.sin(e.facing), 0, Math.cos(e.facing));
            H.sfx.stomp();
          }
        } else if (e.mode === 2) {
          e.modeT += dt;
          e.vel.set(e.aim.x * 13.5, 0, e.aim.z * 13.5);
          e.pos.addScaledVector(e.vel, dt);
          const hit = W.colliders.resolve(e.pos, s.radius);
          this.clampArena(e.pos);
          e.pos.y = W.heightAt(e.pos.x, e.pos.z);
          if (Math.random() < dt * 25) H.burst(e.pos.clone().setY(e.pos.y + 0.2), 1, '.,', C.dust, 1.5, 1.5, 0.5);
          // bowl over anything in the way
          for (const o of this.enemies) {
            if (o === e || o.dead || o.kind === 'kite') continue;
            const ox = o.pos.x - e.pos.x;
            const oz = o.pos.z - e.pos.z;
            const od = Math.hypot(ox, oz);
            if (od < 1.5 && od > 0.01) {
              o.vel.x += (ox / od) * 10;
              o.vel.z += (oz / od) * 10;
              if (o.hitT < 1.5) this.damage(o, 10, this.tmp2.set(ox / od, 0, oz / od), 'blast');
            }
          }
          if (!e.hitOnce && d < 1.6 && alive) {
            e.hitOnce = true;
            H.hurtPlayer(34, e.pos, e.def.cause, 0, 14);
            e.mode = 3;
            e.modeT = 0;
          } else if (hit && e.modeT > 0.12) {
            e.mode = 4;
            e.modeT = 0;
            H.sfx.crash();
            H.shake(1.2);
            H.burst(e.pos.clone().setY(e.pos.y + 1.6).addScaledVector(e.aim, 0.8), 12, '*#%', C.spark, 4, 3, 0.6);
          } else if (e.modeT > 1.35) {
            e.mode = 3;
            e.modeT = 0;
          }
        } else if (e.mode === 3) {
          e.modeT += dt;
          this.steer(e, 0, 0, 0, dt, { accel: 3 });
          this.face(e, Math.atan2(nx, nz), 2, dt);
          if (e.modeT > 0.9) {
            e.mode = 0;
            e.special = this.rng.range(4.5, 6.5);
          }
        } else {
          e.modeT += dt;
          this.steer(e, 0, 0, 0, dt, { accel: 6 });
          if (e.modeT > 1.9) {
            e.mode = 0;
            e.special = this.rng.range(4, 6);
          }
        }
        break;
      }
    }
  }

  // ----------------------------------------------------------- projectiles
  private spit(e: Enemy, pp: Vector3, d: number) {
    const H = this.host;
    const W = H.world;
    const pv = H.playerVel();
    const T = 0.6 + d * 0.035;
    const to = new Vector3(pp.x + pv.x * T * 0.7 + this.rng.range(-0.6, 0.6), 0, pp.z + pv.z * T * 0.7 + this.rng.range(-0.6, 0.6));
    to.y = W.heightAt(to.x, to.z) + 0.05;
    const from = new Vector3(e.pos.x + Math.sin(e.facing) * 0.8, e.pos.y + 0.6, e.pos.z + Math.cos(e.facing) * 0.8);
    const mesh = this.globPool.pop() ?? globMesh(this.globMat);
    mesh.visible = true;
    mesh.position.copy(from);
    if (!mesh.parent) this.root.add(mesh);
    this.shots.push({ kind: 'glob', pos: from.clone(), dir: new Vector3(), from, to, t: 0, T, apex: 1.4 + d * 0.12, speed: 0, life: T, dmg: e.s.dmg, mesh });
    H.sfx.spit();
  }

  private raiderFire(e: Enemy, pp: Vector3) {
    const H = this.host;
    const from = new Vector3(e.pos.x + Math.sin(e.facing) * 0.8, e.pos.y + 1.12, e.pos.z + Math.cos(e.facing) * 0.8);
    const a = Math.atan2(pp.x - from.x, pp.z - from.z) + this.rng.range(-0.06, 0.06);
    const dir = new Vector3(Math.sin(a), 0, Math.cos(a));
    this.shots.push({ kind: 'bullet', pos: from.clone(), dir, from, to: from, t: 0, T: 0, apex: 0, speed: 30, life: 0.9, dmg: e.s.dmg, mesh: null });
    H.sfx.raiderShot();
    H.burst(from, 2, "*'", C.spark, 2, 0.5, 0.15, 0);
  }

  private recycle(s: Shot) {
    if (!s.mesh) return;
    s.mesh.visible = false;
    this.globPool.push(s.mesh);
  }

  private updateShots(dt: number) {
    const H = this.host;
    const W = H.world;
    const pp = H.playerPos();
    const alive = H.playerAlive();
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      let done = false;
      if (s.kind === 'glob') {
        s.t += dt;
        const u = Math.min(1, s.t / s.T);
        s.pos.lerpVectors(s.from, s.to, u);
        s.pos.y += 4 * s.apex * u * (1 - u);
        s.mesh?.position.copy(s.pos);
        if (u >= 1) {
          done = true;
          const { x, z } = s.to;
          H.sfx.splash();
          H.burst(s.to.clone().setY(s.to.y + 0.2), 12, 'oO°.,', C.toxic, 3, 2.5, 0.7);
          if (W.isWater(x, z)) H.ripple(x, z, 1.2);
          else this.puddles.push({ x, z, r: 1.7, life: 6, gas: false });
          if (alive && Math.hypot(pp.x - x, pp.z - z) < 1.35) H.hurtPlayer(s.dmg, s.to, 'A GLOW SPITTER', 8);
        }
      } else {
        s.life -= dt;
        const total = s.speed * dt;
        const steps = Math.max(1, Math.ceil(total / 0.3));
        for (let k = 0; k < steps && !done; k++) {
          s.pos.addScaledVector(s.dir, total / steps);
          if (alive && Math.hypot(pp.x - s.pos.x, pp.z - s.pos.z) < 0.5) {
            H.hurtPlayer(s.dmg, s.pos, 'A SCAV RAIDER', 0, 3);
            done = true;
            break;
          }
          const g = W.heightAt(s.pos.x, s.pos.z);
          if (s.pos.y < g) {
            H.burst(s.pos, 3, '.,·', C.dust, 1.5, 1.5, 0.4);
            done = true;
          } else if (W.colliders.blocked(s.pos.x, s.pos.y, s.pos.z, g)) {
            H.burst(s.pos.clone().addScaledVector(s.dir, -0.2), 3, "*+.'", C.spark, 3, 2, 0.3);
            done = true;
          }
        }
        if (s.life <= 0) done = true;
      }
      if (done) {
        this.recycle(s);
        this.shots.splice(i, 1);
      }
    }
  }

  private updatePuddles(dt: number) {
    const H = this.host;
    const pp = H.playerPos();
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const q = this.puddles[i];
      q.life -= dt;
      if (q.life <= 0) {
        this.puddles.splice(i, 1);
        continue;
      }
      const k = Math.min(1, q.life / 1.2);
      if (H.playerAlive() && Math.hypot(pp.x - q.x, pp.z - q.z) < q.r * (0.6 + 0.4 * k)) {
        H.poisonPlayer((q.gas ? 6 : 8) * dt, 1.6 * dt);
        H.onPuddle();
      }
    }
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      this.blasts[i].t += dt;
      if (this.blasts[i].t > 0.5) this.blasts.splice(i, 1);
    }
  }

  // --------------------------------------------------------------- drawing
  lights(push: (x: number, y: number, z: number, r: number, c: RGB, i: number) => void) {
    const W = this.host.world;
    for (const s of this.shots) if (s.kind === 'glob') push(s.pos.x, s.pos.y, s.pos.z, 4, [0.5, 1, 0.35], 1.4);
    for (const q of this.puddles) push(q.x, W.heightAt(q.x, q.z) + 0.6, q.z, q.r * 2, [0.45, 1, 0.3], 0.7 * Math.min(1, q.life / 1.2));
    for (const b of this.blasts) push(b.pos.x, b.pos.y + 1, b.pos.z, 12, [1, 0.6, 0.25], 3.5 * (1 - b.t / 0.5));
    const t = this.host.time;
    for (const f of this.fires) push(f.x, W.heightAt(f.x, f.z) + 1, f.z, f.r * 3.4, [1, 0.55, 0.2], (1.5 + 0.5 * Math.sin(t * 13 + f.x)) * this.fireK(f));
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.burn > 0) push(e.pos.x, e.pos.y + 1.2, e.pos.z, 4, [1, 0.55, 0.2], 1.1 + 0.4 * Math.sin(t * 17 + e.seed * 9));
      if (e.kind === 'spitter' && e.charge > 0.1) push(e.pos.x, e.pos.y + 0.8, e.pos.z, 3.5, [0.5, 1, 0.3], e.charge * 1.4);
      if (e.kind === 'bloater' && e.fuse > 0) push(e.pos.x, e.pos.y + 1.2, e.pos.z, 4, [0.9, 1, 0.3], 1.2 + Math.sin(this.host.time * 20));
    }
  }

  /** Telegraphs and tells drawn into the character grid. */
  drawOverlay(ov: Overlay, at: (v: Vector3) => Proj, t: number) {
    const H = this.host;
    const W = H.world;
    const tmp = this.tmp;
    const pp = H.playerPos();
    const right = H.cam.right;
    const up = H.cam.up;
    const blink = Math.floor(t * 6) % 2 === 0;

    for (const f of this.fires) {
      const k = this.fireK(f);
      const R = f.r * k;
      const n = Math.round(8 + R * R * 3.2);
      const step = Math.floor(t * 12);
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996 + f.x;
        const rr = R * Math.sqrt((i + 0.5) / n);
        const x = f.x + Math.cos(a) * rr;
        const z = f.z + Math.sin(a) * rr;
        const hh = Math.abs(Math.sin(i * 12.9898 + step * 7.1 + f.z) * 43758.5453) % 1;
        const pr = at(tmp.set(x, W.heightAt(x, z) + 0.1 + hh * 0.9 * (1 - rr / Math.max(R, 0.01)), z));
        const ch = hh > 0.8 ? '^' : hh > 0.55 ? '*' : hh > 0.3 ? "'" : '"';
        const col: RGB = hh > 0.7 ? [1, 0.88, 0.45] : hh > 0.35 ? C.orange : [0.9, 0.32, 0.15];
        ov.put(pr.x, pr.y, ch, col, k * (0.55 + 0.45 * hh));
      }
    }
    for (const e of this.enemies) {
      if (e.dead || e.burn <= 0) continue;
      const top = e.kind === 'kite' ? e.alt + 0.5 : e.s.height;
      for (let i = 0; i < 3; i++) {
        const hh = Math.abs(Math.sin(i * 7.7 + Math.floor(t * 14) * 3.3 + e.seed * 50) * 43758.5453) % 1;
        const pr = at(tmp.set(e.pos.x + (hh - 0.5) * 0.8, e.pos.y + top * (0.4 + hh * 0.7), e.pos.z + (0.5 - hh) * 0.5));
        ov.put(pr.x, pr.y, hh > 0.5 ? '^' : '*', hh > 0.7 ? [1, 0.88, 0.45] : C.orange, 0.9);
      }
    }
    for (const q of this.puddles) {
      const k = Math.min(1, q.life / 1.2) * (q.gas ? 0.6 : 1);
      const n = Math.round(10 + q.r * 9);
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996;
        const rr = q.r * Math.sqrt((i + 0.5) / n);
        const x = q.x + Math.cos(a) * rr;
        const z = q.z + Math.sin(a) * rr;
        const lift = q.gas ? 0.4 + Math.sin(t * 2 + i) * 0.3 : 0.05;
        const pr = at(tmp.set(x, W.heightAt(x, z) + lift, z));
        const hh = Math.abs(Math.sin(i * 12.9898 + Math.floor(t * 3) * 7.1) * 43758.5453) % 1;
        const ch = q.gas ? (hh > 0.6 ? '°' : '.') : hh > 0.75 ? 'o' : hh > 0.4 ? '~' : '·';
        ov.put(pr.x, pr.y, ch, q.gas ? C.toxicDim : C.toxic, k * (0.45 + 0.55 * hh));
      }
    }

    for (const s of this.shots) {
      if (s.kind === 'glob') {
        const u = s.t / s.T;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          const x = s.to.x + Math.cos(a) * 1.2;
          const z = s.to.z + Math.sin(a) * 1.2;
          const pr = at(tmp.set(x, W.heightAt(x, z) + 0.05, z));
          ov.put(pr.x, pr.y, '·', C.toxic, 0.25 + 0.75 * u);
        }
        const pr = at(s.pos);
        ov.put(pr.x, pr.y, u > 0.75 ? '@' : 'o', C.toxic);
      } else {
        const p1 = at(s.pos);
        const hx = p1.x;
        const hy = p1.y;
        const p0 = at(tmp.copy(s.pos).addScaledVector(s.dir, -1.2));
        const dx = hx - p0.x;
        const dy = hy - p0.y;
        const n = Math.max(Math.abs(dx), Math.abs(dy), 1);
        const ch = lineGlyph(dx, -dy);
        for (let i = 0; i <= n; i++) ov.put(p0.x + (dx * i) / n, p0.y + (dy * i) / n, ch, C.tracer, 0.45 + (0.55 * i) / n);
      }
    }

    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.kind === 'lamprey' && e.alt < 0.3) {
        if (Math.hypot(e.pos.x - pp.x, e.pos.z - pp.z) > 34) continue;
        const sp = Math.hypot(e.vel.x, e.vel.z);
        const dx = sp > 0.1 ? e.vel.x / sp : Math.sin(e.facing);
        const dz = sp > 0.1 ? e.vel.z / sp : Math.cos(e.facing);
        const vis = 0.45 + 0.55 * Math.min(1, sp / 3) + (e.mode === 1 ? 0.4 : 0);
        for (let k = 0; k < 5; k++) {
          const x = e.pos.x - dx * k * 0.7;
          const z = e.pos.z - dz * k * 0.7;
          const pr = at(tmp.set(x, W.heightAt(x, z) + 0.1, z));
          ov.put(pr.x, pr.y, k === 0 ? '^' : k % 2 ? '~' : ',', C.sand, (1 - k / 5) * vis);
          if (k > 0 && k < 3) {
            for (const sd of [-1, 1]) {
              const qx = x - dz * 0.55 * sd;
              const qz = z + dx * 0.55 * sd;
              const pq = at(tmp.set(qx, W.heightAt(qx, qz) + 0.1, qz));
              ov.put(pq.x, pq.y, '·', C.sand, 0.5 * vis);
            }
          }
        }
        if (e.mode === 1) {
          // the ground cracks before the mouth comes up
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * TAU + e.seed;
            const rr = 0.6 + e.charge * 1.0;
            const x = e.pos.x + Math.cos(a) * rr;
            const z = e.pos.z + Math.sin(a) * rr;
            const pr = at(tmp.set(x, W.heightAt(x, z) + 0.05, z));
            const sx = Math.cos(a) * right.x + Math.sin(a) * right.z;
            const sy = Math.cos(a) * up.x + Math.sin(a) * up.z;
            ov.put(pr.x, pr.y, lineGlyph(sx, sy), blink ? C.red : C.orange, 0.6 + 0.4 * e.charge);
          }
        }
        continue;
      }
      const top = e.kind === 'kite' ? e.alt + 0.5 : e.s.height;
      const hidden = e.kind === 'shade' && e.cloak > 0.6;
      if (e.tag > 0 && !hidden) {
        const pr = at(tmp.set(e.pos.x, e.pos.y + top + 0.9, e.pos.z));
        ov.textCenter(pr.x, pr.y, e.def.name, C.name, Math.min(1, e.tag));
      }
      if (hidden) continue;
      if (e.kind === 'raider' && e.mode === 1) {
        // the red sight line
        const fx = e.pos.x + Math.sin(e.facing) * 0.8;
        const fz = e.pos.z + Math.cos(e.facing) * 0.8;
        const L = Math.hypot(pp.x - fx, pp.z - fz);
        const n = Math.floor(L / 0.7);
        for (let i = 1; i < n; i++) {
          const k = i / n;
          const pr = at(tmp.set(lerp(fx, pp.x, k), lerp(e.pos.y, pp.y, k) + 1.12, lerp(fz, pp.z, k)));
          if ((i + Math.floor(t * 14)) % 3 === 0) continue;
          ov.put(pr.x, pr.y, '·', C.red, 0.35 + 0.65 * e.charge);
        }
      }
      let mark = '';
      let col = C.red;
      if (e.kind === 'brute' && e.mode === 1) mark = blink ? '!!' : '';
      else if (e.kind === 'bloater' && e.fuse > 0) mark = blink ? '!' : '';
      else if (e.kind === 'kite' && e.mode === 1) mark = blink ? '▼' : '';
      else if (e.kind === 'spitter' && e.mode === 1) {
        mark = '◆';
        col = C.toxic;
      }
      const pr = at(tmp.set(e.pos.x, e.pos.y + top + 0.4, e.pos.z));
      if (mark) ov.textCenter(pr.x, pr.y, mark, col);
      else if (e.kind === 'brute' && e.mode === 4) {
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + (i * TAU) / 3;
          ov.put(pr.x + Math.cos(a) * 2.5, pr.y + Math.sin(a) * 0.8, '*', C.gold);
        }
      } else if (e.alertT > 0) ov.put(pr.x, pr.y, '!', C.red);
      else if (e.hitT > 0) {
        const n = Math.max(1, Math.round((e.hp / e.maxHp) * 5));
        ov.textCenter(pr.x, pr.y, '='.repeat(n) + '-'.repeat(5 - n), C.red, 0.9);
      }
    }

    for (const b of this.blasts) {
      const u = b.t / 0.5;
      const rr = b.r * (0.3 + u * 0.9);
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU;
        const x = b.pos.x + Math.cos(a) * rr;
        const z = b.pos.z + Math.sin(a) * rr;
        const pr = at(tmp.set(x, W.heightAt(x, z) + 0.3, z));
        ov.put(pr.x, pr.y, i % 2 ? '*' : '#', C.orange, 1 - u);
      }
    }
  }
}
