import { Group, Mesh, Scene, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import type { AsciiRenderer } from '../engine/AsciiRenderer';
import { IsoCamera } from '../engine/IsoCamera';
import type { Input } from '../engine/input';
import type { Sfx } from '../engine/audio';
import type { RGB } from '../engine/overlay';
import { createGlobals, worldMaterial, WATER_H, MAX_LIGHTS } from '../engine/materials';
import { clamp, lerp, smoothstep, angleDiff, RNG, vnoise, TAU } from '../engine/math';
import { RIPPLE_N, DECAL_N } from '../engine/shaders';
import { World, PLAY_R } from './world';
import { Hud } from './hud';
import { playerModel, relayModel, pickupMesh, bulletMesh, beaconMesh, throwMesh, PlayerModel, RelayModel } from './models';
import { LOGO, LOGO_WIDTH } from './logo';
import {
  ENEMIES,
  WEAPONS,
  WEAPON_ORDER,
  PICKUPS,
  BALANCE,
  THROWS,
  THROW_ORDER,
  TIERS,
  AMMO_PICKUP,
  AMMO_NAME,
  rollTier,
  tierName,
  EnemyKind,
  WeaponId,
  AmmoType,
  PickupKind,
  PlaceDef,
  WeaponDef,
  ThrowId,
  LevelId,
} from './content';
import { Horde, Enemy, HordeHost } from './enemies';
import { FieldGuide, GuideHost, GuideTab } from './codex';
import { LEVELS, LEVEL_ORDER } from './levels';
import { Director } from './director';
import { Profile, COATS, KITS, MedalDef, MedalId } from './profile';
import { Outfitter } from './outfitter';

export type State = 'title' | 'playing' | 'paused' | 'dead' | 'won';

const STORM_TOTAL = 540;
const UP = new Vector3(0, 1, 0);
const CALLSIGNS = ['ASH', 'KESTREL', 'SABLE', 'VESPER', 'JUNO', 'RUST', 'MOTH', 'ODA', 'SENNA', 'TALLOW'];

const COL = {
  white: [0.95, 0.93, 0.86] as RGB,
  gold: [0.95, 0.78, 0.45] as RGB,
  cyan: [0.4, 0.93, 1.0] as RGB,
  red: [1.0, 0.33, 0.25] as RGB,
  blood: [0.62, 0.1, 0.07] as RGB,
  spark: [1.0, 0.8, 0.4] as RGB,
  dust: [0.62, 0.5, 0.36] as RGB,
  ember: [1.0, 0.55, 0.2] as RGB,
  green: [0.55, 1.0, 0.45] as RGB,
  dim: [0.55, 0.53, 0.48] as RGB,
};

interface Bullet {
  pos: Vector3;
  dir: Vector3;
  speed: number;
  life: number;
  dmg: number;
  pierce: number;
  kb: number;
  tag: string;
  hit: Set<Enemy> | null;
  mesh: Mesh;
}

interface Pickup {
  kind: PickupKind;
  pos: Vector3;
  mesh: Mesh;
  t: number;
  weapon?: WeaponId;
  tier?: number;
}

interface Thrown {
  id: ThrowId;
  pos: Vector3;
  vel: Vector3;
  fuse: number;
  mesh: Mesh;
  tag: string;
  spin: number;
}

/** What you carry over the ridge when you continue to the next level. */
interface Carry {
  hp: number;
  armor: number;
  owned: Record<WeaponId, boolean>;
  tier: Record<WeaponId, number>;
  ammo: Record<AmmoType, number>;
  throws: Record<ThrowId, number>;
}

const AMMO_OF: Partial<Record<PickupKind, AmmoType>> = { rifleAmmo: 'rifle', carbineAmmo: 'carbine', shells: 'shells', milAmmo: 'military' };
const THROW_G = 18;

/** What the radio says the first time you pick each gun up. */
const NEW_GUN_LINES: Partial<Record<WeaponId, string>> = {
  carbine: 'Is that a Rattle carbine? Raider work. It eats rounds as fast as it spits them, so feed it carbine rounds, not rifle.',
  shotgun: 'A Doorknocker. Let them get close, then do not let them get any closer. Shells only.',
  lancer: 'Military issue. The Lancer fires in threes and the rounds go through. It only takes the green-tipped military rounds.',
};

/** Which guns turn up as loot, and how often, per level. */
const GUN_POOL: Record<LevelId, [WeaponId, number][]> = {
  basin: [['carbine', 5], ['shotgun', 3], ['rifle', 2.5], ['pipe', 0.6], ['lancer', 0.5]],
  pine: [['carbine', 3], ['shotgun', 3], ['rifle', 2], ['pipe', 0.6], ['lancer', 2.6]],
};

interface Particle {
  pos: Vector3;
  vel: Vector3;
  life: number;
  max: number;
  ch: string;
  col: RGB;
  grav: number;
}

interface FloatText {
  pos: Vector3;
  text: string;
  col: RGB;
  life: number;
  max: number;
}

interface Relay {
  pos: Vector3;
  active: boolean;
  progress: number;
  model: RelayModel;
  pulseT: number;
  idx: number;
}

interface Objective {
  pos: Vector3;
  key: string;
  label: string;
  count: string;
  short: string;
  pips: string;
  hint: string;
}

/** What the player has learned across runs: who they met, how many they put down. */
interface Tally {
  kills: Partial<Record<EnemyKind, number>>;
  seen: EnemyKind[];
}

function loadTally(): Tally {
  try {
    const raw = localStorage.getItem('dust-signal-tally');
    if (raw) {
      const t = JSON.parse(raw);
      return { kills: t.kills ?? {}, seen: Array.isArray(t.seen) ? t.seen.filter((k: string) => k in ENEMIES) : [] };
    }
  } catch {
    /* private mode or junk */
  }
  return { kills: {}, seen: [] };
}


const SCREEN_DIRS = ['up ahead', 'up and to the right', 'to the right', 'down and to the right', 'behind you, down', 'down and to the left', 'to the left', 'up and to the left'];

export class Game implements HordeHost, GuideHost {
  readonly scene = new Scene();
  readonly worldRoot = new Group();
  readonly G = createGlobals();
  readonly cam = new IsoCamera(37, 45);
  world!: World;
  level: LevelId = 'basin';
  readonly hud = new Hud();
  readonly horde: Horde;
  readonly guide: FieldGuide;
  readonly director = new Director();
  readonly profile = new Profile();
  readonly outfitter: Outfitter;
  state: State = 'title';
  time = 0;
  playT = 0;
  callsign = 'ASH';
  storm = 0;
  hurt = 0;
  fade = 0;
  mapOpen = false;
  relaysOn = 0;
  onDensity: ((delta: number) => void) | null = null;

  private rng: RNG;
  private p = {
    pos: new Vector3(),
    vel: new Vector3(),
    facing: Math.PI,
    aim: new Vector3(0, 0, -1),
    hp: 100,
    maxHp: 100,
    rads: 0,
    stamina: 100,
    scrap: 0,
    kills: 0,
    alive: true,
    fireCd: 0,
    meleeCd: 0,
    invuln: 0,
    inWater: false,
    stepAcc: 0,
    stepSide: 1,
    rippleT: 0,
    swingT: 0,
    recoil: 0,
    walked: 0,
    anim: 0,
    deadT: 0,
    armor: 0,
    /** maximum health before radiation, raised by the Lined Coat */
    baseMax: 100,
    /** seconds left showing that you are on fire */
    burnT: 0,
  };
  private arms = {
    owned: { pipe: true, rifle: true, carbine: false, shotgun: false, lancer: false } as Record<WeaponId, boolean>,
    tier: { pipe: 1, rifle: 1, carbine: 1, shotgun: 1, lancer: 1 } as Record<WeaponId, number>,
    ammo: { rifle: BALANCE.rifleStart, carbine: 0, shells: 0, military: 0 } as Record<AmmoType, number>,
    cur: 'rifle' as WeaponId,
    /** seconds left to show the weapon wheel */
    wheelT: 0,
    bloom: 0,
    throws: { grenade: 0, molotov: 0 } as Record<ThrowId, number>,
    throwSel: 'grenade' as ThrowId,
    burstLeft: 0,
    burstT: 0,
  };
  /** seconds the throw key has been held, or -1 when not aiming */
  private aimT = -1;
  private aimTarget = new Vector3();
  private thrown: Thrown[] = [];
  private throwMat: ShaderMaterial;
  private throwSeq = 0;
  private carry: Carry | null = null;
  private won: Carry | null = null;
  private burnAcc = 0;
  private hazardT = 0;
  private run = {
    medals: [] as MedalDef[],
    blastKills: new Map<string, number>(),
    minHp: 1,
    fired: false,
    banked: 0,
    rating: 0,
    finished: false,
  };
  private outfitFrom: State = 'title';
  private titleLevel: LevelId = 'basin';
  private radShield = 0;
  private help = { trailT: 0, bestD: 1e9, lostT: 0, target: '' };
  private runSeen = new Set<EnemyKind>();
  private tally: Tally = loadTally();
  private sightT = 0;
  private carbineDropped = false;
  private guideFrom: State = 'title';
  private pModel: PlayerModel;
  private bullets: Bullet[] = [];
  private bulletPool: Mesh[] = [];
  private bulletMat: ShaderMaterial;
  private pickupMat: ShaderMaterial;
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private floats: FloatText[] = [];
  private relays: Relay[] = [];
  private beacon: Mesh;
  private beaconMat: ShaderMaterial;
  private ripples: Vector4[] = Array.from({ length: RIPPLE_N }, () => new Vector4());
  private rippleIdx = 0;
  private decals: Vector4[] = Array.from({ length: DECAL_N }, () => new Vector4());
  private footIdx = 0;
  private bloodIdx = 0;
  private wind = new Vector2(0.707, -0.707);
  private god = false;
  private sinceHurt = 99;
  private muzzle = 0;
  private muzzlePos = new Vector3();
  private flags = new Set<string>();
  private transmit = 0;
  private transmitSpawn = 0;
  private endT = 0;
  private cause = '';
  private winPulse = 0;
  private lightCand: { x: number; y: number; z: number; r: number; c: RGB; i: number; d: number }[] = [];
  private tmp = new Vector3();
  private tmp2 = new Vector3();
  private tmp3 = new Vector3();
  private tmpHurt = new Vector3();
  private proj = { x: 0, y: 0, z: 0 };

  constructor(
    readonly r: AsciiRenderer,
    readonly input: Input,
    readonly sfx: Sfx,
    readonly seed: number,
  ) {
    this.rng = new RNG(seed * 13 + 1);
    this.scene.add(this.worldRoot);

    this.pModel = playerModel(this.G, this.coat());
    this.worldRoot.add(this.pModel.root);
    this.bulletMat = worldMaterial(this.G);
    this.pickupMat = worldMaterial(this.G);
    this.throwMat = worldMaterial(this.G);
    this.beaconMat = worldMaterial(this.G);
    this.beacon = beaconMesh(this.beaconMat);
    this.worldRoot.add(this.beacon);

    try {
      const last = localStorage.getItem('dust-signal-level') as LevelId | null;
      if (last && last in LEVELS && this.profile.levelUnlocked(last)) this.titleLevel = last;
    } catch {
      /* private mode */
    }
    this.loadLevel(this.titleLevel);

    this.horde = new Horde(this, this.G, this.worldRoot, seed);
    this.guide = new FieldGuide(this);
    this.guide.onClose = () => this.onGuideClosed();
    this.outfitter = new Outfitter(this.profile, sfx);
    this.outfitter.onClose = () => this.onOutfitClosed();
    this.outfitter.onCoat = () => this.rebuildPlayer();

    try {
      const saved = localStorage.getItem('dust-signal-callsign');
      this.callsign = saved || this.rng.pick(CALLSIGNS);
    } catch {
      this.callsign = this.rng.pick(CALLSIGNS);
    }
    this.hud.onRadio = () => this.sfx.radio();
    this.hud.onTip = (t) => t.cls === 'guide' && this.sfx.toast();
    this.resetRun();
    this.cam.focus.copy(this.world.campfire);
    this.refreshTitle();
  }

  get L() {
    return LEVELS[this.level];
  }

  get mods() {
    return this.director.mods;
  }

  private coat() {
    return COATS.find((c) => c.id === this.profile.d.coat) ?? COATS[0];
  }

  private rebuildPlayer() {
    this.worldRoot.remove(this.pModel.root);
    this.pModel = playerModel(this.G, this.coat());
    this.worldRoot.add(this.pModel.root);
    this.animatePlayer(0);
  }

  /** Build a level: terrain, props, relays, the goal beacon and the colours of the place. */
  loadLevel(id: LevelId) {
    if (this.world && this.world.level === id) return;
    const old = this.world;
    if (old) {
      this.worldRoot.remove(old.terrain, old.props);
      this.scene.remove(old.water);
      old.dispose();
    }
    for (const r of this.relays) this.worldRoot.remove(r.model.root);
    this.relays = [];
    this.level = id;
    this.world = new World(this.seed, this.G, this.cam.groundRight, this.cam.groundFwd, id);
    this.worldRoot.add(this.world.terrain, this.world.props);
    this.scene.add(this.world.water);
    this.beacon.position.copy(this.world.towerTop);
    this.world.relays.forEach((pos, idx) => {
      const model = relayModel(this.G);
      model.root.position.copy(pos);
      model.root.rotation.y = this.rng.range(0, TAU);
      this.worldRoot.add(model.root);
      this.relays.push({ pos, active: false, progress: 0, model, pulseT: 99, idx });
    });
    const pal = this.L.palette;
    const G = this.G;
    G.uGroundCol.value.set(...pal.ground);
    G.uCrackCol.value.set(...pal.crack);
    G.uRockCol.value.set(...pal.rock);
    G.uUnder.value = pal.under;
    G.uUnderCol.value.set(...pal.underCol);
    G.uAmbSky.value.set(...pal.ambSky);
    G.uAmbGround.value.set(...pal.ambGround);
    G.uMoonCol.value.set(...pal.moon);
    this.r.dustCol.set(...pal.dust);
    this.r.hazeCol.set(...pal.haze);
    this.r.glint = pal.glint;
    this.hud.setRegion(this.L.name, this.L.hazard === 'STORM' ? 'STORM WALL' : this.L.hazard);
    try {
      localStorage.setItem('dust-signal-level', id);
    } catch {
      /* private mode */
    }
  }

  /** The level buttons on the title screen, once there is more than one level to pick. */
  refreshTitle() {
    const el = document.getElementById('t-levels');
    if (!el) return;
    if (!this.profile.levelUnlocked('pine')) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = LEVEL_ORDER.map((id) => {
      const L = LEVELS[id];
      const open = this.profile.levelUnlocked(id);
      return `<button class="t-level${id === this.level ? ' on' : ''}${open ? '' : ' locked'}" data-level="${id}">${L.num} · ${L.name}<small>${open ? L.blurb : 'Send the first signal to open the way.'}</small></button>`;
    }).join('');
    const pine = this.level === 'pine';
    const story = document.querySelector('.t-story');
    if (story)
      story.innerHTML = pine
        ? 'Over the ridge the pines swallow the signal. Five repeaters, one radio dish,<br />and a crown fire walking in from the east.'
        : 'The ash came and the basin went quiet. Five relays on the dust band are dark.<br />Wake them, reach Tower Nine, and push one signal past the storm wall.';
    const how = document.querySelector('.t-how');
    if (how)
      how.innerHTML = pine
        ? '<span><b>1</b> Find the five repeaters in the forest. Hold <b>E</b> at each one to wake it.</span>' +
          '<span><b>2</b> Go to the Kessel Array and hold <b>E</b> in the shack under the dish.</span>' +
          '<span><b>3</b> Do it before the fire line arrives. Spot fires land ahead of it.</span>'
        : '<span><b>1</b> Find the five relays. Hold <b>E</b> at each one to wake it.</span>' +
          '<span><b>2</b> Go back to Tower Nine and hold <b>E</b> in the hut to transmit.</span>' +
          '<span><b>3</b> Do it before the storm wall arrives. The cyan marker always shows the way.</span>';
  }

  /** Pick the level to play from the title screen. */
  chooseLevel(id: LevelId) {
    if (this.state !== 'title' || !this.profile.levelUnlocked(id) || id === this.level) return;
    this.titleLevel = id;
    this.loadLevel(id);
    this.resetRun();
    this.cam.focus.copy(this.world.campfire);
    this.refreshTitle();
    this.sfx.ui();
  }

  openOutfitter() {
    if (this.outfitter.isOpen || this.guide.isOpen) return;
    if (this.state === 'playing') return;
    this.outfitFrom = this.state;
    this.outfitter.open();
  }

  private onOutfitClosed() {
    if (this.outfitFrom === 'title') {
      // perks change what you start with
      this.resetRun();
      this.refreshTitle();
    }
    if (this.state === 'dead' || this.state === 'won') this.showEnd();
  }

  // ----------------------------------------------------------------- lifecycle
  private resetRun() {
    const p = this.p;
    const W = this.world;
    const P = this.profile;
    const L = this.L;
    const carry = this.carry;
    this.carry = null;
    p.pos.copy(W.spawn);
    p.vel.set(0, 0, 0);
    p.facing = Math.atan2(W.campfire.x - p.pos.x, W.campfire.z - p.pos.z);
    p.baseMax = 100 + 10 * P.perk('hide');
    p.maxHp = p.baseMax;
    p.hp = carry ? clamp(carry.hp + 30, p.baseMax * 0.6, p.baseMax) : p.baseMax;
    p.armor = carry ? carry.armor : Math.min(100, 20 * P.perk('vest'));
    p.burnT = 0;
    p.rads = 0;
    p.stamina = 100;
    p.scrap = 0;
    p.kills = 0;
    p.alive = true;
    p.walked = 0;
    p.deadT = 0;
    this.pModel.root.rotation.set(0, p.facing, 0);
    this.pModel.mat.uniforms.uDissolve.value = 0;
    const A = this.arms;
    A.owned = { pipe: true, rifle: true, carbine: false, shotgun: false, lancer: false };
    A.tier = { pipe: 1, rifle: 1, carbine: 1, shotgun: 1, lancer: 1 };
    A.ammo = { rifle: BALANCE.rifleStart + 10 * P.perk('rations'), carbine: 0, shells: 0, military: 0 };
    A.throws = { grenade: P.perk('pockets') >= 2 ? 1 : 0, molotov: 0 };
    for (const k of KITS) {
      if (!P.kitReady(k.id)) continue;
      const w = WEAPONS[k.id];
      A.owned[k.id] = true;
      if (w.ammo) A.ammo[w.ammo] += w.found;
    }
    if (carry) {
      A.owned = { ...carry.owned };
      A.tier = { ...carry.tier };
      A.ammo = { ...carry.ammo };
      A.throws = { ...carry.throws };
    }
    A.cur = A.owned.lancer && P.kitReady('lancer') ? 'lancer' : 'rifle';
    A.throwSel = A.throws.grenade > 0 || A.throws.molotov === 0 ? 'grenade' : 'molotov';
    A.wheelT = 0;
    A.bloom = 0;
    A.burstLeft = 0;
    this.aimT = -1;
    this.radShield = 0;
    this.help = { trailT: 0, bestD: 1e9, lostT: 0, target: '' };
    this.runSeen.clear();
    this.carbineDropped = !!A.owned.carbine;
    this.burnAcc = 0;
    this.hazardT = 6;
    this.run = { medals: [], blastKills: new Map(), minHp: 1, fired: false, banked: 0, rating: 0, finished: false };
    this.won = null;

    this.horde.clear();
    for (const b of this.bullets) this.recycleBullet(b);
    this.bullets = [];
    for (const t of this.thrown) this.worldRoot.remove(t.mesh);
    this.thrown = [];
    for (const k of this.pickups) this.worldRoot.remove(k.mesh);
    this.pickups = [];
    this.particles = [];
    this.floats = [];
    for (const r of this.relays) {
      r.active = false;
      r.progress = 0;
      r.pulseT = 99;
    }
    this.relaysOn = 0;
    this.playT = 0;
    this.storm = 0;
    this.transmit = 0;
    this.flags.clear();
    for (const d of this.decals) d.set(0, 0, 0, 0);
    for (const rp of this.ripples) rp.set(0, 0, 0, 0);
    this.endT = 0;
    this.winPulse = 0;

    this.horde.populate(W.spawn);

    // supplies scattered across the level
    const sites = Object.values(W.sites);
    for (const [kind, n] of Object.entries(L.supplies) as [PickupKind, number][]) {
      for (let i = 0; i < n; i++) {
        let pt: Vector3 | null = null;
        if (kind === 'iodine') {
          const l = this.rng.pick(W.lakes);
          const a = this.rng.range(0, TAU);
          pt = this.validSpot(l.x + Math.cos(a) * l.r * 1.5, l.z + Math.sin(a) * l.r * 1.5);
        } else if (kind === 'rifleAmmo' && i < W.relays.length) {
          const rl = W.relays[i];
          pt = this.validSpot(rl.x + this.rng.range(-4, 4), rl.z + this.rng.range(-4, 4));
        } else if (kind === 'carbineAmmo' && i < sites.length) {
          const s = sites[i];
          pt = this.validSpot(s.x + this.rng.range(-6, 6), s.z + this.rng.range(-6, 6));
        } else if (kind === 'radshield' && W.toxics.length) {
          const t = this.rng.pick(W.toxics);
          const a = this.rng.range(0, TAU);
          pt = this.validSpot(t.x + Math.cos(a) * 2.2, t.z + Math.sin(a) * 2.2);
        }
        pt = pt ?? this.randomSpot(6, PLAY_R - 4, W.spawn);
        if (pt) this.spawnPickup(kind, pt.x, pt.z);
      }
    }
    this.spawnPickup('rifleAmmo', W.spawn.x + 1.6, W.spawn.z - 1.4);
    this.spawnPickup('beans', W.spawn.x + 2.4, W.spawn.z + 1.2);
    for (let i = 0; i < P.perk('rations'); i++) this.spawnPickup('beans', W.spawn.x + 2.8 + i * 0.7, W.spawn.z + 2.2);
    // lockers and caches in fixed places
    for (const st of W.stashes) {
      let c: Vector3 | null = null;
      for (const [dx, dz] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [2.4, 1], [-2.4, -1], [1, -2.6], [-1, 2.6]]) {
        c = this.validSpot(st.x + dx, st.z + dz);
        if (c) break;
      }
      if (c) this.spawnPickup(st.kind, c.x, c.z, st.weapon, st.tier);
    }
  }

  start() {
    const el = document.getElementById('callsign') as HTMLInputElement | null;
    const v = (el?.value || '').trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, '');
    if (v) this.callsign = v.slice(0, 12);
    try {
      localStorage.setItem('dust-signal-callsign', this.callsign);
    } catch {
      /* private mode */
    }
    el?.blur();
    this.sfx.init();
    if (this.state !== 'title') this.resetRun();
    this.state = 'playing';
    this.screen(null);
    this.hud.show(true);
    this.hud.fadeKeys(false);
    this.hud.clearRadio();
    this.hud.setRegion(this.L.name, this.L.hazard === 'STORM' ? 'STORM WALL' : this.L.hazard);
    this.director.startRun();
    this.help.trailT = 12;
    const L = this.L;
    for (const line of L.intro) this.hud.radio(L.voice, line.replace('{cs}', this.callsign).replace('{E}', this.k('E')));
    this.hud.tip(`Follow the cyan ▼ marker and the dotted trail to the nearest ${L.relayName.toLowerCase()}. ${this.k('M')} opens the map.`);
    if (this.director.streak > 0) this.hud.tip(`${L.voice}: noise on the low band is pulling some of them away. Easier going this time.`);
  }

  restart() {
    this.resetRun();
    this.start();
  }

  /** The buttons and keys on the end screen. */
  endAction(act: 'next' | 'retry' | 'basin' | 'outfit') {
    if (this.state !== 'dead' && this.state !== 'won') return;
    if (act === 'outfit') {
      this.openOutfitter();
      return;
    }
    if (act === 'next') {
      this.carry = this.won;
      this.loadLevel('pine');
    } else if (act === 'basin') this.loadLevel('basin');
    this.titleLevel = this.level;
    this.start();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.screen('pause');
      this.sfx.hum(0);
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.screen(null);
    }
  }

  openGuide(tab?: GuideTab, idx?: number) {
    if (this.guide.isOpen) return;
    this.guideFrom = this.state;
    if (this.state === 'playing') {
      this.state = 'paused';
      this.sfx.hum(0);
    }
    this.mapOpen = false;
    this.guide.open(tab, idx);
  }

  private onGuideClosed() {
    if (this.guideFrom === 'playing' && this.state === 'paused') {
      this.state = 'playing';
      this.screen(null);
    }
  }

  private screen(name: 'title' | 'pause' | 'end' | null) {
    for (const id of ['title', 'pause', 'end']) document.getElementById(id)?.classList.toggle('hidden', id !== name);
  }

  /** Key names in tips, adjusted for touch screens. */
  private k(key: string) {
    if (!this.input.touch.active) return key;
    return ({ E: 'the E button', Q: 'the ⇄ button', J: 'the ? button', M: 'the M button' } as Record<string, string>)[key] ?? key;
  }

  // ------------------------------------------------------------ host: horde
  isPlaying() {
    return this.state === 'playing';
  }
  playerPos() {
    return this.p.pos;
  }
  playerVel() {
    return this.p.vel;
  }
  playerAlive() {
    return this.p.alive;
  }
  shake(n: number) {
    this.cam.addShake(n);
  }

  // ------------------------------------------------------------ host: guide
  guideKills() {
    return this.tally.kills;
  }
  guideSeen() {
    return new Set(this.tally.seen);
  }
  guideLevel() {
    return this.level;
  }

  placeFocus(id: PlaceDef['id']): Vector3 {
    const W = this.world;
    switch (id) {
      case 'basin':
        return new Vector3(0, W.heightAt(0, -4), -4);
      case 'camp':
      case 'storm':
        return W.campfire.clone();
      case 'pine':
        return new Vector3(0, W.heightAt(0, -4), -4);
      case 'trailhead':
      case 'fire':
        return W.campfire.clone();
      case 'tower':
      case 'array':
        return new Vector3(W.tower.x, W.heightAt(W.tower.x, W.tower.z) + 3, W.tower.z + 3);
      case 'relay':
        return (this.relays.find((r) => !r.active) ?? this.relays[0]).pos.clone();
      case 'lake':
      case 'bog': {
        const l = W.lakes[0];
        return new Vector3(l.x, 0, l.z);
      }
      default:
        return (W.sites[id] ?? W.campfire).clone();
    }
  }

  renderPlace(place: PlaceDef, cam: IsoCamera) {
    const G = this.G;
    const f = cam.focus;
    G.uTime.value = this.time;
    G.uPlayer.value.copy(f);
    G.uStorm.value = place.storm ?? 0;
    G.uVision.value = Math.max(30, cam.halfH * 2.6);
    G.uViewDir.value.copy(cam.fwd);
    this.applyLights(f, false);
    for (const e of this.horde.enemies) e.model.root.visible = !e.dead && Math.hypot(e.pos.x - f.x, e.pos.z - f.z) < 50 && !(e.kind === 'lamprey' && e.alt < 0.02);
    this.r.render({
      scene: this.scene,
      worldRoot: this.worldRoot,
      water: this.world.water,
      camera: cam,
      globals: G,
      time: this.time,
      ripples: this.ripples,
      decals: this.decals,
      storm: place.storm ?? 0,
      wind: this.wind,
      hurt: 0,
      fade: 1,
    });
  }

  // ------------------------------------------------------------------- spawns
  validSpot(x: number, z: number): Vector3 | null {
    if (Math.hypot(x, z) > PLAY_R - 3) return null;
    if (this.world.isWater(x, z)) return null;
    if (this.world.colliders.query(x, z, 1.2).length > 0) {
      const t = new Vector3(x, 0, z);
      if (this.world.colliders.resolve(t, 0.6)) {
        if (this.world.colliders.resolve(t.clone(), 0.6)) return null;
        x = t.x;
        z = t.z;
      }
    }
    return new Vector3(x, this.world.heightAt(x, z), z);
  }

  randomSpot(minD: number, maxD: number, from: Vector3): Vector3 | null {
    for (let i = 0; i < 30; i++) {
      const a = this.rng.range(0, TAU);
      const d = this.rng.range(minD, maxD);
      const x = from.x + Math.cos(a) * d;
      const z = from.z + Math.sin(a) * d;
      const v = this.validSpot(x, z);
      if (v) return v;
    }
    return null;
  }

  spawnPickup(kind: PickupKind, x: number, z: number, weapon?: WeaponId, tier?: number) {
    if (kind === 'weapon' && !weapon) weapon = 'carbine';
    if (kind === 'weapon' && tier === undefined) tier = rollTier(Math.random(), this.L.luck);
    const mesh = pickupMesh(this.pickupMat, kind, weapon, tier);
    const pos = new Vector3(x, this.world.heightAt(x, z), z);
    mesh.position.copy(pos);
    this.worldRoot.add(mesh);
    this.pickups.push({ kind, pos, mesh, t: this.rng.range(0, 10), weapon, tier });
  }

  private dropNear(kind: PickupKind, x: number, z: number, weapon?: WeaponId, tier?: number) {
    const a = Math.random() * TAU;
    const s = this.validSpot(x + Math.cos(a) * 0.9, z + Math.sin(a) * 0.9) ?? new Vector3(x, 0, z);
    this.spawnPickup(kind, s.x, s.z, weapon, tier);
  }

  private spawnBullet(origin: Vector3, dir: Vector3, speed: number, dmg: number, pierce: number, life = 0.7, kb = 1, tag = 'b') {
    // Tracers are drawn as glyph streaks in the overlay; the mesh only shows up in water reflections.
    const mesh = this.bulletPool.pop() ?? bulletMesh(this.bulletMat);
    mesh.position.copy(origin);
    mesh.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
    mesh.visible = false;
    if (!mesh.parent) this.worldRoot.add(mesh);
    this.bullets.push({ pos: origin.clone(), dir: dir.clone(), speed, life, dmg, pierce, kb, tag, hit: null, mesh });
  }

  private recycleBullet(b: Bullet) {
    b.mesh.visible = false;
    this.bulletPool.push(b.mesh);
  }

  burst(pos: Vector3, n: number, chars: string, col: RGB, speed: number, up: number, life: number, grav = 9) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        pos: pos.clone(),
        vel: new Vector3(Math.cos(a) * s, up * (0.4 + Math.random() * 0.8), Math.sin(a) * s),
        life: life * (0.6 + Math.random() * 0.6),
        max: life,
        ch: chars[Math.floor(Math.random() * chars.length)],
        col,
        grav,
      });
    }
  }

  floatText(pos: Vector3, text: string, col: RGB) {
    this.floats.push({ pos: pos.clone(), text, col, life: 0.9, max: 0.9 });
  }

  ripple(x: number, z: number, strength = 1) {
    this.ripples[this.rippleIdx].set(x, z, this.time, strength);
    this.rippleIdx = (this.rippleIdx + 1) % RIPPLE_N;
  }

  footprint(x: number, z: number) {
    this.decals[this.footIdx].set(x, z, 0, 1);
    this.footIdx = (this.footIdx + 1) % 30;
  }

  bloodDecal(x: number, z: number, size: number) {
    this.decals[30 + this.bloodIdx].set(x, z, 1, size);
    this.bloodIdx = (this.bloodIdx + 1) % (DECAL_N - 30);
  }

  scorch(x: number, z: number, size: number) {
    this.decals[30 + this.bloodIdx].set(x, z, 2, size);
    this.bloodIdx = (this.bloodIdx + 1) % (DECAL_N - 30);
  }

  private once(flag: string) {
    if (this.flags.has(flag)) return false;
    this.flags.add(flag);
    return true;
  }

  // -------------------------------------------------------------------- update
  update(realDt: number) {
    // the whole world runs a little slower than real time; menus, radio and the guide do not
    const dt = realDt * BALANCE.gameSpeed;
    this.time += dt;
    this.input.tick(this.time);
    const inp = this.input;

    if (inp.wasPressed('BracketLeft')) this.onDensity?.(-1);
    if (inp.wasPressed('BracketRight')) this.onDensity?.(1);
    if (inp.wasPressed('KeyN')) {
      this.sfx.setMuted(!this.sfx.muted);
      this.setText('p-sound', this.sfx.muted ? 'OFF' : 'ON');
    }
    if (inp.wasPressed('KeyG')) {
      this.r.shapeAmt = this.r.shapeAmt > 0 ? 0 : 1;
      this.setText('p-shape', this.r.shapeAmt > 0 ? 'ON' : 'OFF');
    }
    // the fade-in runs in every state, so ?autostart does not leave the screen black
    this.fade = Math.min(1, this.fade + dt * 0.6);

    if (this.guide.isOpen) {
      this.guide.update(realDt);
      this.sfx.update(this.time, 0, 0, dt);
      inp.endFrame();
      return;
    }
    if (this.outfitter.isOpen) {
      this.outfitter.update(inp);
      this.sfx.update(this.time, 0, 0, dt);
      inp.endFrame();
      return;
    }
    if (inp.wheel) this.cam.zoom(inp.wheel * 0.08);
    if (inp.wasPressed('KeyJ') && this.state !== 'dead' && this.state !== 'won') {
      this.openGuide();
      inp.endFrame();
      return;
    }

    switch (this.state) {
      case 'title':
        if (inp.wasPressed('Enter', 'NumpadEnter')) this.start();
        if (inp.wasPressed('KeyO')) this.openOutfitter();
        LEVEL_ORDER.forEach((id, i) => inp.wasPressed(`Digit${i + 1}`) && this.chooseLevel(id));
        this.animatePlayer(dt);
        this.updatePickups(dt);
        this.updateParticles(dt);
        this.updateAmbient(dt);
        break;
      case 'playing':
        if (inp.wasPressed('Escape', 'KeyP')) this.togglePause();
        else this.simulate(dt);
        if (inp.wasPressed('KeyM', 'Tab')) this.mapOpen = !this.mapOpen;
        break;
      case 'paused':
        if (inp.wasPressed('Escape', 'KeyP')) this.togglePause();
        if (inp.wasPressed('KeyR')) this.restart();
        break;
      case 'dead':
      case 'won':
        this.endT += dt;
        this.simulateWorld(dt);
        if (this.endT > 1.2) {
          if (inp.wasPressed('Enter', 'NumpadEnter', 'Space')) this.endAction(this.state === 'won' && this.level === 'basin' ? 'next' : 'retry');
          else if (inp.wasPressed('KeyR')) this.endAction('retry');
          else if (inp.wasPressed('KeyB') && this.level !== 'basin') this.endAction('basin');
          else if (inp.wasPressed('KeyO')) this.endAction('outfit');
        }
        break;
    }
    if (this.state !== 'playing') this.mapOpen = false;
    if (document.body.dataset.state !== this.state) document.body.dataset.state = this.state;

    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    this.updateCamera(dt);
    this.updateGlobals();
    this.drawOverlay();
    this.updateHud(realDt);
    this.updateMap();
    const geiger = this.state === 'playing' ? this.world.radAt(this.p.pos.x, this.p.pos.z) * 1.6 : 0;
    this.sfx.update(this.time, this.storm, geiger, dt);
    inp.endFrame();
  }

  private setText(id: string, v: string) {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  }

  private simulate(dt: number) {
    this.playT += dt;
    this.updateStorm(dt);
    this.updatePlayer(dt);
    this.simulateWorld(dt);
    this.updateRelays(dt);
    this.horde.ambient(dt);
    this.updateDirector(dt);
    this.updateRadioScript();
    this.updateHelp(dt);
    this.updateSightings(dt);
  }

  /** Things that keep moving even after death / victory. */
  private simulateWorld(dt: number) {
    this.horde.update(dt);
    this.updateBullets(dt);
    this.updateThrown(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.updateAmbient(dt);
    this.animatePlayer(dt);
    if (this.state === 'dead' || this.state === 'won') {
      this.winPulse += dt;
      if (this.endT > (this.state === 'won' ? 2.4 : 1.6) && document.getElementById('end')?.classList.contains('hidden')) this.showEnd();
    }
  }

  private updateStorm(dt: number) {
    const t = this.playT;
    const left = STORM_TOTAL - t;
    let level = Math.pow(smoothstep(30, STORM_TOTAL - 15, t), 1.25) * 0.85;
    if (left <= 0) level = 1;
    const gust = level * 0.18 * Math.max(0, Math.sin(t * 0.31) * Math.sin(t * 0.11 + 2));
    this.storm = clamp(level + gust, 0, 1);
    // mostly blowing across the screen (west to east along the iso view)
    const a = -0.785 + Math.sin(t * 0.04) * 0.3;
    this.wind.set(Math.cos(a), Math.sin(a));
    if (left <= 0 && this.p.alive) {
      if (!this.god) this.p.hp -= dt * 3;
      this.hurt = Math.max(this.hurt, 0.25);
      if (this.p.hp <= 0) this.die(this.L.hazardDeath);
    }
    // in the Blackpine the fire line throws spot fires ahead of itself
    if (this.level === 'pine' && left < 170 && this.p.alive) {
      this.hazardT -= dt;
      if (this.hazardT <= 0) {
        const k = clamp(1 - left / 170, 0, 1);
        this.hazardT = lerp(10, 2.2, k) * (0.7 + Math.random() * 0.6);
        const spot = this.randomSpot(7, 24, this.p.pos);
        if (spot) {
          this.horde.ignite(spot.x, spot.z, 2 + Math.random() * 1.6, 9 + Math.random() * 6, 14, 'w', true);
          this.burst(spot.clone().setY(spot.y + 2), 10, "'^*", COL.ember, 3, 4, 1.2, -0.5);
          if (this.once('spotfire')) this.hud.radio(this.L.hazardVoice, 'Spot fires! Embers are carrying ahead of the line. Do not stand in them.');
        }
      }
    }
  }

  /** The director listens to how the run is going, and Tower Nine says so when it shifts. */
  private updateDirector(dt: number) {
    const p = this.p;
    if (!p.alive) return;
    this.run.minHp = Math.min(this.run.minHp, p.hp / p.baseMax);
    const band = this.director.update(dt, p.hp / p.maxHp, this.sinceHurt < 4);
    if (band === 'EASING') this.hud.radio(this.L.voice, `You sound rough, ${this.callsign}. I am putting noise on the low band to pull some of them off you.`);
    else if (band === 'HUNTING') this.hud.radio(this.L.voice, 'You are making it look easy, and the noise is carrying. More of them are coming. Careful.');
  }

  // -------------------------------------------------------------------- player
  private aimDirection(out: Vector3): Vector3 {
    const p = this.p;
    const inp = this.input;
    if (inp.usingMouseAim()) {
      const r = this.r;
      const gx = inp.mouseX * r.dpr + (r.cols * r.cellPxW - r.viewW) / 2;
      const gy = (r.viewH / r.dpr - inp.mouseY) * r.dpr + (r.rows * r.cellPxH - r.viewH) / 2;
      const nx = (gx / (r.cols * r.cellPxW)) * 2 - 1;
      const ny = (gy / (r.rows * r.cellPxH)) * 2 - 1;
      // a creature drawn under the cursor wins: clicking a tick's body should hit the tick,
      // even though the cursor ray meets the bullet plane a metre in front of it
      const v = this.tmp3;
      let snap: Enemy | null = null;
      let bd = 3.2;
      for (const e of this.horde.enemies) {
        if (!this.horde.targetable(e) || (e.kind === 'shade' && e.cloak > 0.6)) continue;
        const mid = e.kind === 'kite' ? e.alt : e.kind === 'tick' ? 0.3 : e.s.height * 0.5;
        v.set(e.pos.x, e.pos.y + mid, e.pos.z).project(this.cam.cam);
        // distance from the cursor in cell widths, minus a bit for big bodies
        const score = Math.hypot(((v.x - nx) * r.cols) / 2, (((v.y - ny) * r.rows) / 2) * (r.cellPxH / r.cellPxW)) - e.s.hitR * 2;
        if (score < bd) {
          bd = score;
          snap = e;
        }
      }
      if (snap) {
        const c = this.horde.hitCenter(snap, this.tmp2);
        out.set(c.x - p.pos.x, 0, c.z - p.pos.z);
        if (out.lengthSq() > 0.01) return out.normalize();
      }
      this.cam.ndcToGround(nx, ny, p.pos.y + 1.1, this.tmp2);
      out.set(this.tmp2.x - p.pos.x, 0, this.tmp2.z - p.pos.z);
      if (out.lengthSq() > 0.01) return out.normalize();
    }
    out.set(Math.sin(p.facing), 0, Math.cos(p.facing));
    // aim assist toward the closest enemy in a forward cone
    let found = false;
    let bestScore = 1e9;
    const best = this.tmp3;
    const c = new Vector3();
    const touch = inp.touch.active;
    for (const e of this.horde.enemies) {
      if (!this.horde.targetable(e) || (e.kind === 'shade' && e.cloak > 0.6)) continue;
      this.horde.hitCenter(e, c);
      const dx = c.x - p.pos.x;
      const dz = c.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 22) continue;
      const ang = Math.abs(angleDiff(p.facing, Math.atan2(dx, dz)));
      if (ang > (touch ? Math.PI : 0.5)) continue;
      const score = d + ang * 12;
      if (score < bestScore) {
        bestScore = score;
        best.copy(c);
        found = true;
      }
    }
    if (found) out.set(best.x - p.pos.x, 0, best.z - p.pos.z).normalize();
    return out;
  }

  private updatePlayer(dt: number) {
    const p = this.p;
    const inp = this.input;
    const A = this.arms;
    if (!p.alive) return;
    p.fireCd -= dt;
    p.meleeCd -= dt;
    p.invuln -= dt;
    p.swingT = Math.max(0, p.swingT - dt);
    p.recoil = Math.max(0, p.recoil - dt * 8);
    A.wheelT = Math.max(0, A.wheelT - dt);

    p.burnT = Math.max(0, p.burnT - dt);

    // weapons: Q cycles, 1-5 pick one, X switches throwables
    if (inp.wasPressed('KeyQ')) this.cycleWeapon();
    WEAPON_ORDER.forEach((id, i) => inp.wasPressed(`Digit${i + 1}`, `Numpad${i + 1}`) && this.selectWeapon(id));
    if (inp.wasPressed('KeyX')) this.cycleThrow();

    const [mx, my] = inp.move();
    const wish = this.tmp.set(0, 0, 0).addScaledVector(this.cam.groundRight, mx).addScaledVector(this.cam.groundFwd, my);
    const moving = wish.lengthSq() > 0.01;
    const wantRun = inp.isDown('ShiftLeft', 'ShiftRight') || inp.touch.run;
    const running = wantRun && moving && p.stamina > 1;
    p.stamina = clamp(p.stamina + (running ? -24 : 16) * dt, 0, 100);
    let speed = running ? 8.2 : 4.9;
    if (p.inWater) speed *= 0.6;
    const k = 1 - Math.exp(-12 * dt);
    p.vel.x += (wish.x * speed - p.vel.x) * k;
    p.vel.z += (wish.z * speed - p.vel.z) * k;
    const ox = p.pos.x;
    const oz = p.pos.z;
    p.pos.x += p.vel.x * dt;
    p.pos.z += p.vel.z * dt;
    this.world.colliders.resolve(p.pos, 0.38);
    const R = Math.hypot(p.pos.x, p.pos.z);
    if (R > PLAY_R) {
      p.pos.x *= PLAY_R / R;
      p.pos.z *= PLAY_R / R;
    }
    const g = this.world.heightAt(p.pos.x, p.pos.z);
    p.pos.y = g;
    const wasWater = p.inWater;
    p.inWater = g < WATER_H - 0.05;
    if (p.inWater && !wasWater) {
      this.ripple(p.pos.x, p.pos.z, 1.2);
      this.sfx.step(true);
    }
    const moved = Math.hypot(p.pos.x - ox, p.pos.z - oz);
    p.walked += moved;
    p.anim += moved * 3.2;

    // footsteps, footprints and ripples
    p.stepAcc += moved;
    if (p.stepAcc > 0.75) {
      p.stepAcc = 0;
      p.stepSide *= -1;
      const sx = Math.cos(p.facing) * 0.13 * p.stepSide;
      const sz = -Math.sin(p.facing) * 0.13 * p.stepSide;
      if (!p.inWater) {
        this.footprint(p.pos.x + sx, p.pos.z + sz);
        if (running || Math.random() < 0.3) this.burst(new Vector3(p.pos.x, g + 0.1, p.pos.z), 2, '.,·', COL.dust, 1.2, 1.2, 0.5);
      }
      this.sfx.step(p.inWater);
    }
    if (p.inWater && moved > 0.001) {
      p.rippleT -= dt;
      if (p.rippleT <= 0) {
        p.rippleT = 0.32;
        this.ripple(p.pos.x, p.pos.z, 0.9);
      }
    }

    // aim and facing
    const aim = this.aimDirection(p.aim);
    this.updateAimThrow(dt, inp.isDown('KeyF') || inp.mouse2Down || inp.touch.toss);
    const aiming = this.aimT >= 0;
    const firing = !aiming && (inp.isDown('Space') || inp.mouseDown || inp.touch.fire);
    if (aiming) p.facing += angleDiff(p.facing, Math.atan2(this.aimTarget.x - p.pos.x, this.aimTarget.z - p.pos.z)) * Math.min(1, dt * 18);
    else if (inp.usingMouseAim() || firing) p.facing = Math.atan2(aim.x, aim.z);
    else if (moving) p.facing += angleDiff(p.facing, Math.atan2(wish.x, wish.z)) * Math.min(1, dt * 14);
    A.bloom = Math.max(0, A.bloom - dt * (firing ? 0.02 : 0.3));

    // the rest of a burst follows the first round
    if (A.burstLeft > 0) {
      A.burstT -= dt;
      if (A.burstT <= 0) {
        const w = WEAPONS[A.cur];
        if (w.ammo && A.ammo[w.ammo] > 0 && !aiming) {
          this.fireRound(w, aim);
          A.burstLeft--;
          A.burstT = w.burstGap;
        } else A.burstLeft = 0;
      }
    } else if (firing && p.fireCd <= 0) this.pullTrigger(aim);

    // slow recovery when out of combat
    this.sinceHurt += dt;
    if (this.sinceHurt > 6 && p.hp < p.maxHp * 0.7) p.hp = Math.min(p.maxHp * 0.7, p.hp + dt * 1.5);

    // radiation
    this.radShield = Math.max(0, this.radShield - dt);
    const dose = this.world.radAt(p.pos.x, p.pos.z);
    p.rads = clamp(p.rads + dose * dt * this.radMul() - 0.15 * dt, 0, 100);
    p.maxHp = clamp(p.baseMax - p.rads * 0.55, 40, p.baseMax);
    if (p.hp > p.maxHp) p.hp = Math.max(p.maxHp, p.hp - dt * 6);
    if (p.rads >= 99) {
      p.hp -= dt * 2;
      if (p.hp <= 0) this.die('RADIATION');
    }
    if (dose > 3 && this.once('water')) this.hud.radio(this.L.voice, 'Get out of the green water. That geiger clicking is not decoration.');
    if (p.hp < 35 && p.alive && this.once('lowhp')) this.hud.radio(this.L.voice, `You sound bad, ${this.callsign}. Eat something. Medkits are the white boxes with the red cross. Do not be proud.`);
  }

  // ------------------------------------------------------------------- weapons
  cycleWeapon() {
    if (this.state !== 'playing') return;
    const order = WEAPON_ORDER.filter((w) => this.arms.owned[w]);
    const i = order.indexOf(this.arms.cur);
    this.selectWeapon(order[(i + 1) % order.length]);
  }

  /** How much radiation gets through: Rad-Shield and Iron Lungs both cut it. */
  private radMul() {
    return (this.radShield > 0 ? 0.25 : 1) * (1 - 0.2 * this.profile.perk('lungs'));
  }

  /** Rounds you can carry, raised by the Bandolier. */
  private maxAmmo(t: AmmoType) {
    return Math.round(BALANCE.maxAmmo[t] * (1 + 0.25 * this.profile.perk('bandolier')));
  }

  private throwCap(id: ThrowId) {
    return THROWS[id].max + this.profile.perk('pockets');
  }

  cycleThrow() {
    if (this.state !== 'playing') return;
    const A = this.arms;
    const next = THROW_ORDER[(THROW_ORDER.indexOf(A.throwSel) + 1) % THROW_ORDER.length];
    A.throwSel = next;
    A.wheelT = 0;
    this.sfx.swap();
    this.floatText(this.p.pos.clone().setY(this.p.pos.y + 2.6), `${THROWS[next].name} ×${A.throws[next]}`, THROWS[next].col);
  }

  private selectWeapon(id: WeaponId) {
    const A = this.arms;
    A.wheelT = 1.7;
    if (!A.owned[id]) {
      this.sfx.empty();
      return;
    }
    if (id === A.cur) return;
    A.cur = id;
    A.bloom = 0;
    A.burstLeft = 0;
    this.sfx.swap();
    this.p.fireCd = Math.max(this.p.fireCd, 0.22);
  }

  /** The other gun with rounds in it, or the pipe. */
  private bestLoaded(): WeaponId {
    const A = this.arms;
    for (const id of ['lancer', 'carbine', 'shotgun', 'rifle'] as WeaponId[]) {
      const w = WEAPONS[id];
      if (id !== A.cur && A.owned[id] && w.ammo && A.ammo[w.ammo] > 0) return id;
    }
    return 'pipe';
  }

  private pullTrigger(aim: Vector3) {
    const A = this.arms;
    const w = WEAPONS[A.cur];
    if (!w.ammo) {
      this.melee(aim);
      return;
    }
    if (A.ammo[w.ammo] > 0) {
      this.fire(w, aim);
      return;
    }
    // dry: click, then reach for something that works
    this.sfx.empty();
    this.p.fireCd = 0.3;
    const next = this.bestLoaded();
    this.selectWeapon(next);
    if (this.once(`dry-${w.id}`)) this.hud.tip(`${w.name} is empty. ${this.k('Q')} swaps weapons, and the pipe never runs dry.`);
    if (next === 'pipe' && this.once('empty')) this.hud.radio(this.L.voice, 'Out of rounds? The pipe still works. Get close and swing.');
  }

  /** One pull of the trigger: a single round, a fan of pellets, or the start of a burst. */
  private fire(w: WeaponDef, dir: Vector3) {
    const p = this.p;
    const A = this.arms;
    p.fireCd = w.fireCd * TIERS[A.tier[w.id]].cd;
    this.run.fired = true;
    this.fireRound(w, dir);
    if (w.burst > 1) {
      A.burstLeft = w.burst - 1;
      A.burstT = w.burstGap;
    }
    this.horde.alertAround(p.pos, w.noise);
    const ammo = w.ammo!;
    if (ammo === 'rifle' && A.ammo.rifle <= 6 && this.once('tip-low')) this.hud.tip(`Rifle rounds running low. ${this.k('Q')} swaps weapons. Rounds drop from kills and lie near the relays.`);
  }

  private fireRound(w: WeaponDef, dir: Vector3) {
    const p = this.p;
    const A = this.arms;
    const T = TIERS[A.tier[w.id]];
    A.ammo[w.ammo!]--;
    p.recoil = 1;
    const spread = (w.spread * T.spread + A.bloom) * (1 - 0.15 * this.profile.perk('hands'));
    A.bloom = Math.min(0.09, A.bloom + w.bloom);
    const fan = w.pellets > 1;
    const base = dir.clone().applyAxisAngle(UP, (Math.random() - 0.5) * spread * (fan ? 0.5 : 2)).normalize();
    p.facing = Math.atan2(base.x, base.z);
    const origin = p.pos.clone().addScaledVector(base, 0.85);
    origin.y += 1.1;
    const pierce = w.pierce + T.pierce;
    for (let i = 0; i < w.pellets; i++) {
      // pellets spread evenly across the cone, with a little jitter so no two blasts look alike
      const d = fan ? base.clone().applyAxisAngle(UP, (i / (w.pellets - 1) - 0.5) * 2 * spread + (Math.random() - 0.5) * spread * 0.4) : base;
      const dmg = (w.dmg[0] + Math.random() * (w.dmg[1] - w.dmg[0])) * T.dmg;
      const speed = w.speed * (fan ? 0.88 + Math.random() * 0.24 : 1);
      const life = w.life * (fan ? 0.8 + Math.random() * 0.4 : 1);
      this.spawnBullet(origin, d, speed, dmg, pierce, life, w.kb, fan ? 's' : 'b');
    }
    this.muzzle = fan ? 0.1 : 0.07;
    this.muzzlePos.copy(origin);
    this.burst(origin, fan ? 7 : 3, "*+'", COL.spark, fan ? 5 : 3, 1, fan ? 0.25 : 0.18, 0);
    this.cam.addShake(w.shake);
    if (w.id === 'carbine') this.sfx.shotLight();
    else if (w.id === 'shotgun') this.sfx.shotgun();
    else if (w.id === 'lancer') this.sfx.lancerShot();
    else this.sfx.shot();
  }

  // --------------------------------------------------------------- throwables
  /** Where the cursor meets the ground, when aiming with a mouse. */
  private cursorGround(out: Vector3): boolean {
    const inp = this.input;
    if (!inp.usingMouseAim()) return false;
    const r = this.r;
    const gx = inp.mouseX * r.dpr + (r.cols * r.cellPxW - r.viewW) / 2;
    const gy = (r.viewH / r.dpr - inp.mouseY) * r.dpr + (r.rows * r.cellPxH - r.viewH) / 2;
    this.cam.ndcToGround((gx / (r.cols * r.cellPxW)) * 2 - 1, (gy / (r.rows * r.cellPxH)) * 2 - 1, this.p.pos.y, out);
    return true;
  }

  /** Hold to aim the arc, let go to throw. */
  private updateAimThrow(dt: number, held: boolean) {
    const A = this.arms;
    const p = this.p;
    if (!held) {
      if (this.aimT >= 0) this.doThrow();
      this.aimT = -1;
      return;
    }
    if (this.aimT === -2) return; // held with nothing to throw: wait for the key to come up
    if (this.aimT === -1) {
      if (A.throws[A.throwSel] <= 0) {
        const other = THROW_ORDER.find((t) => A.throws[t] > 0);
        if (other) A.throwSel = other;
      }
      if (A.throws[A.throwSel] <= 0) {
        this.aimT = -2;
        this.sfx.empty();
        if (this.once('tip-nothrow')) this.hud.tip('Nothing to throw. Grenades and molotovs come off raiders, brutes, shades and the odd crate.');
        return;
      }
      this.aimT = 0;
      A.burstLeft = 0;
    }
    this.aimT += dt;
    const t = this.aimTarget;
    if (!this.cursorGround(t)) {
      // no mouse: the throw reaches further the longer you hold it
      const reach = Math.min(14, 4 + this.aimT * 9);
      t.set(p.pos.x + Math.sin(p.facing) * reach, 0, p.pos.z + Math.cos(p.facing) * reach);
    }
    const dx = t.x - p.pos.x;
    const dz = t.z - p.pos.z;
    const d = Math.hypot(dx, dz);
    const MAX = 15;
    if (d > MAX) t.set(p.pos.x + (dx / d) * MAX, 0, p.pos.z + (dz / d) * MAX);
    else if (d < 1.5) t.set(p.pos.x + Math.sin(p.facing) * 1.5, 0, p.pos.z + Math.cos(p.facing) * 1.5);
    t.y = this.world.heightAt(t.x, t.z);
  }

  /** Launch velocity that lands on `to` from `from`. */
  private throwVel(from: Vector3, to: Vector3, out: Vector3) {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const T = clamp(0.42 + Math.hypot(dx, dz) * 0.045, 0.42, 1.1);
    return out.set(dx / T, (to.y + 0.15 - from.y + 0.5 * THROW_G * T * T) / T, dz / T);
  }

  private throwOrigin(out: Vector3) {
    const p = this.p;
    return out.set(p.pos.x + Math.sin(p.facing) * 0.35, p.pos.y + 1.6, p.pos.z + Math.cos(p.facing) * 0.35);
  }

  private doThrow() {
    const A = this.arms;
    const p = this.p;
    const id = A.throwSel;
    if (A.throws[id] <= 0 || !p.alive) return;
    A.throws[id]--;
    const from = this.throwOrigin(new Vector3());
    const vel = this.throwVel(from, this.aimTarget, new Vector3());
    const mesh = throwMesh(this.throwMat, id);
    mesh.position.copy(from);
    this.worldRoot.add(mesh);
    const tag = `${id === 'grenade' ? 'g' : 'm'}${++this.throwSeq}`;
    this.thrown.push({ id, pos: from, vel, fuse: id === 'grenade' ? THROWS.grenade.time : 6, mesh, tag, spin: Math.random() * TAU });
    this.sfx.toss();
    p.swingT = 0.25;
    p.fireCd = Math.max(p.fireCd, 0.3);
    this.run.fired = true;
    this.horde.alertAround(p.pos, 6);
    if (A.throws[id] === 0) {
      const other = THROW_ORDER.find((t) => A.throws[t] > 0);
      if (other) A.throwSel = other;
    }
  }

  private updateThrown(dt: number) {
    for (let i = this.thrown.length - 1; i >= 0; i--) {
      const t = this.thrown[i];
      t.fuse -= dt;
      t.vel.y -= THROW_G * dt;
      const px = t.pos.x;
      const pz = t.pos.z;
      t.pos.addScaledVector(t.vel, dt);
      const sp = Math.hypot(t.vel.x, t.vel.z);
      t.spin += dt * Math.min(12, sp * 2);
      let smash = false;
      const g = this.world.heightAt(t.pos.x, t.pos.z);
      if (this.world.colliders.blocked(t.pos.x, t.pos.y, t.pos.z, g)) {
        if (t.id === 'molotov') smash = true;
        else {
          // grenades bounce off walls and props
          t.pos.x = px;
          t.pos.z = pz;
          t.vel.x *= -0.4;
          t.vel.z *= -0.4;
          if (sp > 2) this.sfx.bounce();
        }
      }
      // a bottle breaks on anything it hits
      if (t.id === 'molotov' && !smash && t.vel.y < 4 && this.horde.bulletTest(t.pos, null)) smash = true;
      if (t.pos.y <= g + 0.12) {
        if (t.id === 'molotov') smash = true;
        else {
          const wet = g < WATER_H - 0.05;
          t.pos.y = g + 0.12;
          if (t.vel.y < -3) {
            if (wet) this.ripple(t.pos.x, t.pos.z, 0.8);
            else {
              this.sfx.bounce();
              this.burst(t.pos.clone(), 2, '.,', COL.dust, 1, 1, 0.3);
            }
          }
          t.vel.y = wet ? 0 : Math.abs(t.vel.y) * 0.35;
          if (t.vel.y < 1) t.vel.y = 0;
          const f = wet ? 0.2 : 0.6;
          t.vel.x *= f;
          t.vel.z *= f;
        }
      }
      t.mesh.position.copy(t.pos);
      t.mesh.rotation.set(t.spin, t.spin * 0.7, 0);
      if (t.id === 'grenade') {
        // the fuse sputters
        if (Math.random() < dt * 14) this.burst(t.pos.clone().setY(t.pos.y + 0.2), 1, "'·", COL.spark, 0.6, 1.2, 0.25, -1);
        if (t.fuse > 0) continue;
        const at = t.pos.clone().setY(t.pos.y + 0.4);
        const G = THROWS.grenade;
        this.horde.explode(at, G.radius, G.dmg, 0, null, { tag: t.tag, cause: 'YOUR OWN GRENADE', selfMul: 0.45, enemyMul: 1, toxic: false });
        this.horde.alertAround(at, 30);
        if (g < WATER_H - 0.05) this.ripple(at.x, at.z, 2);
      } else {
        if (!smash && t.fuse > 0) continue;
        const M = THROWS.molotov;
        const at = t.pos.clone().setY(g + 0.3);
        this.sfx.glass();
        this.burst(at.clone().setY(at.y + 0.3), 8, ",.'·", [0.75, 0.9, 0.85], 3, 2.5, 0.5, 9);
        if (this.horde.ignite(t.pos.x, t.pos.z, M.radius, M.time, M.dmg, t.tag)) {
          this.sfx.ignite();
          this.burst(at, 20, "'^*\"", COL.ember, 4, 4.5, 0.9, -1);
          this.horde.alertAround(at, 14);
        }
      }
      this.worldRoot.remove(t.mesh);
      this.thrown.splice(i, 1);
    }
  }

  private melee(dir: Vector3) {
    const p = this.p;
    if (p.meleeCd > 0) return;
    const w = WEAPONS.pipe;
    p.meleeCd = w.fireCd;
    p.fireCd = w.fireCd;
    p.swingT = 0.25;
    this.sfx.swing();
    const fx = p.pos.x + dir.x * 1.2;
    const fz = p.pos.z + dir.z * 1.2;
    this.burst(new Vector3(fx, p.pos.y + 1, fz), 3, '-~', COL.white, 2, 0.5, 0.2, 0);
    const fa = Math.atan2(dir.x, dir.z);
    for (const e of this.horde.enemies) {
      if (!this.horde.targetable(e) || (e.kind === 'kite' && e.alt > 1.9)) continue;
      const dx = e.pos.x - p.pos.x;
      const dz = e.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.2 + e.s.hitR * 0.5) continue;
      if (Math.abs(angleDiff(fa, Math.atan2(dx, dz))) > 1.2) continue;
      this.horde.damage(e, (w.dmg[0] + Math.random() * (w.dmg[1] - w.dmg[0])) * TIERS[this.arms.tier.pipe].dmg, this.tmp2.set(dx, 0, dz).normalize(), 'melee', { tag: 'p' });
    }
    this.horde.alertAround(p.pos, w.noise);
  }

  private die(cause: string) {
    const p = this.p;
    if (!p.alive) return;
    p.alive = false;
    p.hp = 0;
    this.cause = cause;
    this.state = 'dead';
    this.endT = 0;
    this.aimT = -1;
    this.finishRun(false);
    this.sfx.death();
    this.sfx.hum(0);
    this.cam.addShake(1.5);
    this.burst(p.pos.clone().setY(p.pos.y + 1), 14, ';,.', COL.blood, 3, 3, 1);
    this.bloodDecal(p.pos.x, p.pos.z, 2);
  }

  hurtPlayer(dmg: number, from: Vector3, cause: string, rads = 0, knock = 6) {
    const p = this.p;
    if (!p.alive || p.invuln > 0) return;
    this.sinceHurt = 0;
    // the director scales what the creatures do to you; your own grenades are your own business
    if (!cause.startsWith('YOUR OWN')) dmg *= this.mods.enemyDmg;
    if (p.armor > 0) {
      const soak = Math.min(p.armor, dmg * BALANCE.armor.absorb);
      p.armor -= soak;
      dmg -= soak;
      this.sfx.armorHit();
      this.burst(p.pos.clone().setY(p.pos.y + 1.3), 4, "*+'", COL.spark, 2.5, 1.5, 0.3, 4);
      if (p.armor < 0.5) {
        p.armor = 0;
        this.floatText(p.pos.clone().setY(p.pos.y + 2.9), 'ARMOUR BROKEN', COL.dim);
      }
    }
    this.director.onHurt(dmg);
    if (!this.god) p.hp -= dmg;
    if (rads > 0) p.rads = clamp(p.rads + rads * this.radMul(), 0, 100);
    p.invuln = 0.25;
    this.hurt = 1;
    this.cam.addShake(0.9);
    this.sfx.hurt();
    const away = this.tmpHurt.set(p.pos.x - from.x, 0, p.pos.z - from.z);
    if (away.lengthSq() < 1e-6) away.set(0, 0, 1);
    p.vel.addScaledVector(away.normalize(), knock);
    this.burst(p.pos.clone().setY(p.pos.y + 1.2), 6, ";,.'", COL.blood, 2.5, 2.5, 0.6);
    this.floatText(p.pos.clone().setY(p.pos.y + 2.2), `-${Math.round(dmg)}`, COL.red);
    if (p.hp <= 0) this.die(cause);
  }

  poisonPlayer(rads: number, hp: number) {
    const p = this.p;
    if (!p.alive) return;
    p.rads = clamp(p.rads + rads * this.radMul(), 0, 100);
    hp *= this.mods.enemyDmg;
    this.director.onHurt(hp);
    if (!this.god) p.hp -= hp;
    this.hurt = Math.max(this.hurt, 0.35);
    this.sinceHurt = 0;
    if (p.hp <= 0) this.die('THE GREEN');
  }

  /** Standing in fire. Armour does nothing for it. */
  burnPlayer(amount: number, cause: string) {
    const p = this.p;
    if (!p.alive) return;
    p.burnT = 0.5;
    this.burnAcc += amount;
    this.hurt = Math.max(this.hurt, 0.3);
    if (this.burnAcc < 4) return;
    const a = this.burnAcc;
    this.burnAcc = 0;
    this.sinceHurt = 0;
    this.director.onHurt(a);
    if (!this.god) p.hp -= a;
    this.floatText(p.pos.clone().setY(p.pos.y + 2.2), `-${Math.round(a)}`, COL.ember);
    this.burst(p.pos.clone().setY(p.pos.y + 1), 3, "'^*", COL.ember, 1.5, 2.5, 0.5, -1);
    this.sfx.hurt();
    if (this.once('tip-burn')) this.hud.tip('You are standing in fire, and armour does nothing for burns. Get out of it.');
    if (p.hp <= 0) this.die(cause);
  }

  /** Something the player set alight caught fire. */
  onIgnite(_e: Enemy) {
    const P = this.profile;
    P.d.burned++;
    if (P.d.burned >= 25) this.award('fire');
    else if (P.d.burned % 5 === 0) P.save();
  }

  onPuddle() {
    if (this.once('puddle')) this.hud.radio(this.L.voice, 'Out of the green puddle. That stuff cooks you from the boots up.');
  }

  onKill(e: Enemy) {
    const p = this.p;
    const A = this.arms;
    p.kills++;
    const t = this.tally;
    t.kills[e.kind] = (t.kills[e.kind] ?? 0) + 1;
    this.saveTally();
    const { x, z } = e.pos;
    const scav = 1 + 0.15 * this.profile.perk('scav');

    // commendations
    if (e.kind === 'brute') this.award('brute');
    if (p.kills >= 100) this.award('hunter');
    if (/^g/.test(e.lastHit)) {
      const n = (this.run.blastKills.get(e.lastHit) ?? 0) + 1;
      this.run.blastKills.set(e.lastHit, n);
      if (n >= 3) this.award('boom');
    }

    // guns
    const gunChance: Partial<Record<EnemyKind, number>> = { raider: 0.22, brute: 1, shade: 0.08, lamprey: 0.06, husk: 0.03 };
    if (e.kind === 'raider' && !A.owned.carbine && !this.carbineDropped) {
      // the first raider you put down gives up its carbine
      this.carbineDropped = true;
      this.dropNear('weapon', x, z, 'carbine', rollTier(Math.random(), this.L.luck));
    } else if (Math.random() < (gunChance[e.kind] ?? 0) * scav) this.dropGun(x, z, e.kind === 'brute' ? 2 : 0);

    if (e.kind === 'brute') {
      this.dropNear('med', x, z);
      this.dropNear(Math.random() < 0.5 ? 'plate' : 'vest', x, z);
      this.dropNear(this.ammoKind(A.cur), x, z);
      this.dropNear('scrap', x, z);
      if (Math.random() < 0.6) this.dropNear('grenade', x, z);
    } else {
      const roll = Math.random();
      let acc = 0;
      for (const [kind, chance] of e.def.drops) {
        acc += chance * scav;
        if (roll < acc) {
          this.dropNear(this.smartAmmo(kind), x, z);
          break;
        }
      }
    }
    // when the run is going badly the director slips a little food into the drops
    if (Math.random() < this.mods.healBonus) this.dropNear(Math.random() < 0.3 ? 'med' : 'beans', x, z);
    if (this.once('firstkill')) this.hud.radio(this.L.voice, 'Heard that. Good. They come in packs when the static rises, so watch your back.');
  }

  /** Ammo for a gun, or rifle rounds for the pipe. */
  private ammoKind(id: WeaponId): PickupKind {
    return AMMO_PICKUP[WEAPONS[id].ammo ?? 'rifle'];
  }

  /** Most ammo drops turn into rounds for a gun you actually carry. */
  private smartAmmo(kind: PickupKind): PickupKind {
    if (!AMMO_OF[kind] || Math.random() > 0.6) return kind;
    const guns = WEAPON_ORDER.filter((w) => this.arms.owned[w] && WEAPONS[w].ammo);
    if (!guns.length) return kind;
    // lean toward the gun that is emptiest
    let best = guns[0];
    let bf = 2;
    for (const g of guns) {
      const a = WEAPONS[g].ammo!;
      const f = this.arms.ammo[a] / this.maxAmmo(a) + Math.random() * 0.35;
      if (f < bf) {
        bf = f;
        best = g;
      }
    }
    return this.ammoKind(best);
  }

  private dropGun(x: number, z: number, luckBonus = 0) {
    const pool = GUN_POOL[this.level];
    let roll = Math.random() * pool.reduce((a, [, w]) => a + w, 0);
    let id: WeaponId = pool[0][0];
    for (const [w, wt] of pool) {
      roll -= wt;
      if (roll <= 0) {
        id = w;
        break;
      }
    }
    this.dropNear('weapon', x, z, id, rollTier(Math.random(), this.L.luck + luckBonus));
  }

  /** Award a commendation the first time it is earned. */
  private award(id: MedalId) {
    const m = this.profile.award(id);
    if (!m) return;
    this.run.medals.push(m);
    this.sfx.medal();
    this.hud.tip(`COMMENDATION · ${m.name} · +${m.scrap} scrap banked${m.coat ? ' · new coat at the Outfitter' : ''}${m.unlock ? ` · ${LEVELS[m.unlock].name} is open` : ''}`, 'guide');
  }

  private saveTally() {
    try {
      localStorage.setItem('dust-signal-tally', JSON.stringify(this.tally));
    } catch {
      /* private mode */
    }
  }

  private animatePlayer(dt: number) {
    const p = this.p;
    const m = this.pModel;
    const A = this.arms;
    m.root.position.copy(p.pos);
    if (p.inWater) m.root.position.y = Math.max(p.pos.y, WATER_H - 0.55);
    const aiming = this.aimT >= 0 && p.alive;
    for (const id of WEAPON_ORDER) m.held[id].visible = id === A.cur;
    m.pipeBack.visible = A.cur !== 'pipe';
    for (const id of THROW_ORDER) m.inHand[id].visible = aiming && id === A.throwSel;
    m.vest.visible = p.armor > 0;
    m.plate.visible = p.armor > 55;
    const tc = TIERS[A.tier[A.cur]].col;
    m.markMat.uniforms.uTint.value.set(tc[0], tc[1], tc[2]);
    m.markMat.uniforms.uEmitBoost.value = A.tier[A.cur] >= 3 ? 1.2 + 0.4 * Math.sin(this.time * 3) : 0.7;
    if (!p.alive) {
      p.deadT += dt;
      m.root.rotation.z = Math.min(Math.PI / 2, p.deadT * 4) * 0.95;
      m.root.position.y -= Math.min(0.3, p.deadT * 0.3);
      return;
    }
    m.root.rotation.set(0, p.facing, 0);
    const speed = Math.hypot(p.vel.x, p.vel.z);
    const sw = Math.sin(p.anim) * Math.min(1, speed / 4) * 0.7;
    m.legL.rotation.x = sw;
    m.legR.rotation.x = -sw;
    m.body.position.y = Math.abs(Math.sin(p.anim)) * 0.04 * Math.min(1, speed / 3);
    m.body.position.z = -p.recoil * 0.06;
    const pipe = A.cur === 'pipe';
    m.armR.rotation.x = p.swingT > 0 ? -2.4 + (0.25 - p.swingT) * 12 : pipe ? -0.55 - sw * 0.3 : -1.1 - p.recoil * 0.3;
    m.armL.rotation.x = aiming ? -2.2 : pipe ? -0.3 + sw * 0.4 : -0.9 - p.recoil * 0.2;
    m.mat.uniforms.uFlash.value = p.invuln > 0.12 ? 0.6 : 0;
    (m.tip.material as ShaderMaterial).uniforms.uEmitBoost.value = 0.6 + 0.8 * (Math.sin(this.time * 6) > 0.6 ? 1 : 0);
  }

  // ------------------------------------------------------------------- bullets
  private updateBullets(dt: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      let dead = b.life <= 0;
      const total = b.speed * dt;
      const steps = Math.max(1, Math.ceil(total / 0.3));
      for (let s = 0; s < steps && !dead; s++) {
        b.pos.addScaledVector(b.dir, total / steps);
        const e = this.horde.bulletTest(b.pos, b.hit);
        if (e) {
          const res = this.horde.damage(e, b.dmg, b.dir, 'bullet', { kb: b.kb, tag: b.tag });
          if (res === 'kill' && b.pierce > 0) {
            // the rifle round keeps going
            b.pierce--;
            (b.hit ??= new Set()).add(e);
            b.dmg *= 0.8;
          } else {
            dead = true;
            break;
          }
        }
        const g = this.world.heightAt(b.pos.x, b.pos.z);
        if (b.pos.y < g) {
          if (g < WATER_H + 0.05) this.ripple(b.pos.x, b.pos.z, 0.7);
          else this.burst(b.pos, 3, '.,·', COL.dust, 1.5, 1.5, 0.4);
          dead = true;
        } else if (this.world.colliders.blocked(b.pos.x, b.pos.y, b.pos.z, g)) {
          this.burst(b.pos.clone().addScaledVector(b.dir, -0.2), 4, "*+.'", COL.spark, 3, 2, 0.35);
          dead = true;
        }
      }
      b.mesh.position.copy(b.pos);
      if (dead) {
        this.recycleBullet(b);
        this.bullets.splice(i, 1);
      }
    }
    this.muzzle = Math.max(0, this.muzzle - dt);
  }

  // ------------------------------------------------------------------- pickups
  private updatePickups(dt: number) {
    const p = this.p;
    const A = this.arms;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.t += dt;
      k.mesh.position.set(k.pos.x, k.pos.y + 0.12 + Math.sin(k.t * 2.4) * 0.08, k.pos.z);
      k.mesh.rotation.y = k.t * 1.3;
      if (!p.alive || this.state !== 'playing') continue;
      if (Math.hypot(k.pos.x - p.pos.x, k.pos.z - p.pos.z) > 1.15) continue;
      let label = '';
      let col = PICKUPS[k.kind].col;
      let sound: 'pickup' | 'eat' | 'drink' | 'armor' = 'pickup';
      const medic = 1 + 0.2 * this.profile.perk('medic');
      switch (k.kind) {
        case 'rifleAmmo':
        case 'carbineAmmo':
        case 'shells':
        case 'milAmmo': {
          const t = AMMO_OF[k.kind]!;
          const max = this.maxAmmo(t);
          if (A.ammo[t] >= max) continue;
          const [lo, hi] = BALANCE.ammoPickup[t];
          const n = lo + Math.floor(Math.random() * (hi - lo + 1));
          A.ammo[t] = Math.min(max, A.ammo[t] + n);
          label = `+${n} ${PICKUPS[k.kind].name}`;
          const gun = WEAPON_ORDER.find((w) => WEAPONS[w].ammo === t)!;
          if (!A.owned[gun] && this.once(`tip-ammo-${t}`)) this.hud.tip(`${PICKUPS[k.kind].name} only fit the ${WEAPONS[gun].name}. ${WEAPONS[gun].find}`);
          break;
        }
        case 'med':
        case 'beans':
        case 'jerky': {
          if (p.hp >= p.maxHp - 1) continue;
          const n = Math.round((BALANCE.heal[k.kind] ?? 10) * medic);
          p.hp = Math.min(p.maxHp, p.hp + n);
          label = `+${n} HP`;
          if (k.kind !== 'med') sound = 'eat';
          break;
        }
        case 'water': {
          if (p.hp >= p.maxHp - 1 && p.rads < 1) continue;
          const n = Math.round((BALANCE.heal.water ?? 8) * medic);
          p.hp = Math.min(p.maxHp, p.hp + n);
          p.rads = Math.max(0, p.rads - 8);
          label = `+${n} HP  -8 RAD`;
          sound = 'drink';
          break;
        }
        case 'iodine':
          if (p.rads < 1) continue;
          p.rads = Math.max(0, p.rads - 35);
          label = '-35 RAD';
          break;
        case 'radshield':
          this.radShield = Math.min(120, this.radShield + BALANCE.radShieldTime);
          label = `RAD-SHIELD ${BALANCE.radShieldTime}s`;
          break;
        case 'scrap': {
          const n = 1 + Math.floor(Math.random() * 3);
          p.scrap += n;
          label = `+${n} SCRAP`;
          break;
        }
        case 'grenade':
        case 'molotov': {
          if (A.throws[k.kind] >= this.throwCap(k.kind)) continue;
          A.throws[k.kind]++;
          if (A.throws[A.throwSel] === 0 || A.throws[A.throwSel] === undefined) A.throwSel = k.kind;
          label = `+1 ${THROWS[k.kind].name}`;
          if (this.once('tip-throw'))
            this.hud.tip(this.input.touch.active ? 'Hold the ◉ button to aim a throw, let go to throw it.' : 'Hold F or the right mouse button to aim a throw, let go to throw it. X switches between grenades and molotovs.');
          break;
        }
        case 'vest':
        case 'plate': {
          const max = BALANCE.armor.max;
          if (p.armor >= max - 1) continue;
          const n = BALANCE.armor[k.kind];
          p.armor = Math.min(max, p.armor + n);
          label = `+${n} ARMOUR`;
          sound = 'armor';
          if (this.once('tip-armor')) this.hud.tip('Armour soaks up most of each hit until it wears through. Fire goes straight past it.');
          break;
        }
        case 'weapon': {
          const id = k.weapon ?? 'carbine';
          const tier = k.tier ?? 1;
          const w = WEAPONS[id];
          col = TIERS[tier].col;
          const firstFind = this.profile.markFound(id);
          if (!A.owned[id]) {
            A.owned[id] = true;
            A.tier[id] = tier;
            if (w.ammo) A.ammo[w.ammo] = Math.min(this.maxAmmo(w.ammo), A.ammo[w.ammo] + w.found);
            this.selectWeapon(id);
            label = tierName(tier, id);
            const line = NEW_GUN_LINES[id];
            if (line && this.once(`gun-${id}`)) this.hud.radio(this.L.voice, line);
            if (this.once('tip-newgun')) this.hud.tip(`New weapon. ${this.k('Q')} cycles weapons${this.input.touch.active ? '' : ', 1-5 pick one'}. The colour of its name shows how well it was made.`);
          } else if (tier > A.tier[id]) {
            const old = A.tier[id];
            A.tier[id] = tier;
            if (w.ammo) A.ammo[w.ammo] = Math.min(this.maxAmmo(w.ammo), A.ammo[w.ammo] + Math.round(w.found / 2));
            this.selectWeapon(id);
            label = `${w.name}: ${TIERS[old].name} → ${TIERS[tier].name}`;
            if (this.once('tip-upgrade')) this.hud.tip('A better-made gun replaces the one you carry. Worse ones get stripped for their rounds.');
          } else {
            // not better than what you have: strip it for rounds
            if (!w.ammo) continue;
            const max = this.maxAmmo(w.ammo);
            if (A.ammo[w.ammo] >= max) continue;
            const n = Math.max(4, Math.round(w.found / 2));
            A.ammo[w.ammo] = Math.min(max, A.ammo[w.ammo] + n);
            label = `STRIPPED: +${n} ${AMMO_NAME[w.ammo]}`;
            col = PICKUPS[AMMO_PICKUP[w.ammo]].col;
          }
          if (tier === 4) this.award('relic');
          if (WEAPON_ORDER.every((x) => A.owned[x])) this.award('arsenal');
          if (firstFind && KITS.some((kt) => kt.id === id)) this.hud.tip(`${w.name} logged at the Outfitter. Buy its kit there to start every run with one.`);
          break;
        }
      }
      this.floatText(k.pos.clone().setY(k.pos.y + 1.2), label, col);
      this.burst(k.pos.clone().setY(k.pos.y + 0.4), 5, '+*·', COL.gold, 1.5, 2, 0.5, 2);
      if (sound === 'eat') this.sfx.eat();
      else if (sound === 'drink') this.sfx.drink();
      else if (sound === 'armor') this.sfx.armorOn();
      else this.sfx.pickup();
      this.worldRoot.remove(k.mesh);
      this.pickups.splice(i, 1);
    }
  }

  // -------------------------------------------------------------------- relays
  private interactHeld() {
    return this.input.isDown('KeyE', 'Enter') || this.input.touch.use;
  }

  private updateRelays(dt: number) {
    const p = this.p;
    let near: Relay | null = null;
    for (const r of this.relays) {
      r.pulseT += dt;
      const m = r.model;
      if (r.active) {
        m.dish.rotation.y += dt * 0.9;
        m.lightMat.uniforms.uEmitBoost.value = 1.5 + Math.sin(this.time * 5 + r.idx) * 0.6;
        m.lightMat.uniforms.uTint.value.set(1, 1, 1);
        if (r.pulseT > 4.5) r.pulseT = 0;
      } else {
        const blink = Math.sin(this.time * 2.2 + r.idx * 1.7) > 0.7 ? 1 : 0.15;
        m.lightMat.uniforms.uEmitBoost.value = 0.35 + blink * 0.9 + r.progress * 2;
        const k = r.progress;
        m.lightMat.uniforms.uTint.value.set(lerp(2.4, 1, k), lerp(0.38, 1, k), lerp(0.26, 1, k));
        const d = Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z);
        if (d < 3.4 && p.alive) near = r;
        if (d < 7 && p.alive && this.once('tip-relay')) this.hud.tip(`Hold ${this.k('E')} at the relay until the bar fills. Let go and it drains. Waking a relay draws a crowd.`);
      }
    }

    let working = 0;
    for (const r of this.relays) {
      if (r.active) continue;
      if (r === near && this.interactHeld()) {
        r.progress = Math.min(1, r.progress + dt / 2.4);
        working = r.progress;
        if (Math.random() < dt * 14) this.burst(r.pos.clone().setY(r.pos.y + 2.8), 1, "+*'·", COL.cyan, 2, 2, 0.4, 1);
        if (r.progress >= 1) this.activateRelay(r);
      } else {
        r.progress = Math.max(0, r.progress - dt * 0.6);
      }
    }

    // the tower
    const hut = this.towerHut();
    const atTower = this.relaysOn >= 5 && Math.hypot(hut.x - p.pos.x, hut.z - p.pos.z) < 5.5 && p.alive;
    if (atTower && this.interactHeld()) {
      if (this.transmit === 0) this.hud.radio(this.L.voice, this.L.keying, true);
      this.transmit = Math.min(1, this.transmit + dt / 7);
      working = this.transmit;
      this.transmitSpawn -= dt;
      if (this.transmitSpawn <= 0) {
        this.transmitSpawn = 1.6;
        this.horde.wave(1, 20, 26);
      }
      if (Math.random() < dt * 20) this.burst(this.world.towerTop.clone().setY(this.world.towerTop.y - Math.random() * 30), 1, "+*·'", COL.cyan, 2, 1, 0.6, 0);
      if (this.transmit >= 1) this.win();
    } else if (this.transmit > 0 && this.transmit < 1) {
      this.transmit = Math.max(0, this.transmit - dt * 0.15);
    }
    this.sfx.hum(this.state === 'playing' ? working : 0);
    const bm = this.beaconMat.uniforms;
    bm.uEmitBoost.value = this.relaysOn >= 5 ? 2 + Math.sin(this.time * 8) * 1.2 : Math.sin(this.time * 1.5) > 0.85 ? 1.6 : 0.2;
  }

  private towerHut() {
    const h = this.world.hut;
    return { x: h.x, z: h.z, y: this.world.heightAt(h.x, h.z) };
  }

  private activateRelay(r: Relay) {
    r.active = true;
    r.progress = 1;
    r.pulseT = 0;
    this.relaysOn++;
    this.sfx.relayOn();
    this.cam.addShake(0.6);
    this.burst(r.pos.clone().setY(r.pos.y + 3), 18, '+*·x', COL.cyan, 4, 3, 1, 3);
    const L = this.L;
    this.hud.radio(L.voice, L.relayLines[this.relaysOn - 1] ?? '', true);
    this.horde.wave(1 + this.relaysOn, 18, 26);
    const a = Math.random() * TAU;
    const spot = (ang: number) => this.validSpot(r.pos.x + Math.cos(ang) * 1.6, r.pos.z + Math.sin(ang) * 1.6) ?? r.pos;
    let s = spot(a);
    this.spawnPickup('rifleAmmo', s.x, s.z);
    const cur = WEAPONS[this.arms.cur];
    if (cur.ammo && cur.ammo !== 'rifle') {
      s = spot(a + 1.6);
      this.spawnPickup(AMMO_PICKUP[cur.ammo], s.x, s.z);
    }
    if (this.p.hp < 60) {
      s = spot(a + Math.PI);
      this.spawnPickup('med', s.x, s.z);
    }
    this.help.trailT = 9;
    // commendations for how this relay went
    if (!this.run.fired) this.award('pacifist_relay');
    this.run.fired = false;
    if (this.relaysOn >= 3 && this.run.minHp >= 0.8) this.award('untouched');
    if (this.relaysOn === 1) {
      this.hud.tip(`${L.relayName[0]}${L.relayName.slice(1).toLowerCase()} online. The next one is marked in cyan. ${this.k('M')} shows all five on the map.`);
      if (!this.arms.owned.carbine || this.level !== 'basin') this.hud.radio(L.voice, L.cacheHint);
    }
    if (this.relaysOn === 5) this.hud.tip(`All five are awake. ${L.goalName} is marked: get to it and hold ${this.k('E')}.`);
  }

  private win() {
    const p = this.p;
    const L = this.L;
    this.state = 'won';
    this.endT = 0;
    this.aimT = -1;
    this.sfx.hum(0);
    this.sfx.win();
    this.cam.addShake(1);
    this.hud.radio(L.voice, L.winRadio, true);
    for (const e of this.horde.enemies) e.aggro = false;
    this.award(this.level === 'basin' ? 'first_signal' : 'array');
    if (STORM_TOTAL - this.playT >= 180) this.award('wall');
    if (p.armor > 0) this.award('iron');
    // what you carry over the ridge into the next level
    const A = this.arms;
    this.won = { hp: p.hp, armor: p.armor, owned: { ...A.owned }, tier: { ...A.tier }, ammo: { ...A.ammo }, throws: { ...A.throws } };
    this.finishRun(true);
  }

  /** Fold the run into the director and the profile. Runs once per run. */
  private finishRun(won: boolean) {
    if (this.run.finished) return;
    this.run.finished = true;
    const p = this.p;
    this.run.rating = this.director.endRun(won, this.relaysOn, STORM_TOTAL - this.playT, STORM_TOTAL, p.hp / p.baseMax);
    this.run.banked = this.profile.bankRun({ level: this.level, won, time: Math.floor(this.playT), relays: this.relaysOn, kills: p.kills, scrap: p.scrap });
    this.refreshTitle();
  }

  private showEnd() {
    const p = this.p;
    const L = this.L;
    const won = this.state === 'won';
    const t = Math.floor(this.playT);
    const head = document.getElementById('e-head')!;
    head.textContent = won ? L.winHead : 'SIGNAL LOST';
    head.style.color = won ? 'var(--cyan)' : 'var(--red)';
    document.getElementById('e-sub')!.textContent = won ? L.winSub : `${this.callsign} was taken by ${this.cause.toLowerCase()}. ${L.lostSub}`;
    const best = this.profile.d.stats.best[this.level];
    const row = (k: string, v: string) => `${k.padEnd(11)}${v}`;
    document.getElementById('e-stats')!.textContent = [
      L.name,
      row('TIME', `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}${won && best === t ? '   NEW BEST' : ''}`),
      row(`${L.relayName}S`, `${this.relaysOn} / 5`),
      row('KILLS', `${p.kills}`),
      row('SCRAP', `${p.scrap}`),
      row('WALKED', `${Math.round(p.walked)} m`),
      row('BANKED', `+${this.run.banked} SCRAP  (${this.profile.d.scrap} at the Outfitter)`),
    ].join('\n');
    document.getElementById('e-medals')!.innerHTML = this.run.medals
      .map((m) => `<span class="e-medal">★ ${m.name}${m.scrap ? ` +${m.scrap}` : ''}${m.coat ? ' · NEW COAT' : ''}${m.unlock ? ` · ${LEVELS[m.unlock].name} OPEN` : ''}</span>`)
      .join('');
    const d = this.run.rating;
    const note = won
      ? d > 0.15
        ? `${L.voice} is impressed. The next run will push harder.`
        : 'The next run will push a little harder.'
      : this.director.streak >= 2
        ? `${L.voice} will put noise on the low band next time. Fewer of them, and slower.`
        : 'The next run will go a little easier on you.';
    document.getElementById('e-note')!.textContent = note;
    const btn = (act: string, label: string, main = false) => `<button class="e-act${main ? ' main' : ''}" data-act="${act}">${label}</button>`;
    const actions: string[] = [];
    if (won && this.level === 'basin') actions.push(btn('next', `CROSS THE RIDGE · ${LEVELS.pine.name} [ENTER]`, true), btn('retry', 'RUN THE BASIN AGAIN [R]'));
    else actions.push(btn('retry', won ? 'RUN IT AGAIN [ENTER]' : 'TRY AGAIN [ENTER]', true));
    if (this.level !== 'basin') actions.push(btn('basin', 'BACK TO THE BASIN [B]'));
    actions.push(btn('outfit', `OUTFITTER [O] · ${this.profile.d.scrap} SCRAP`));
    document.getElementById('e-actions')!.innerHTML = actions.join('');
    this.screen('end');
    this.hud.show(false);
  }

  // ------------------------------------------------------- guidance and tips
  private objective(): Objective {
    const p = this.p;
    const L = this.L;
    if (this.relaysOn >= 5) {
      const h = this.towerHut();
      const pos = new Vector3(h.x, h.y, h.z);
      const d = Math.hypot(h.x - p.pos.x, h.z - p.pos.z);
      const hint = this.transmit > 0 ? `Keep holding ${this.k('E')}. Do not let go.` : d < 5.5 ? `Hold ${this.k('E')} to transmit.` : `Get to the hut at the foot of ${L.goalName === 'TOWER NINE' ? 'Tower Nine' : 'the array'}.`;
      return { pos, key: 'tower', label: L.goalVerb, count: L.goalName, short: L.goalName, pips: '<b>■ ■ ■ ■ ■</b> <i>◆</i>', hint };
    }
    let best = this.relays[0];
    let bd = 1e9;
    for (const r of this.relays) {
      if (r.active) continue;
      const d = Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z);
      if (d < bd) {
        bd = d;
        best = r;
      }
    }
    const pips = this.relays.map((r) => (r.active ? '<b>■</b>' : r === best ? '<i>□</i>' : '□')).join(' ') + ' ◇';
    let hint: string;
    const rn = L.relayName.toLowerCase();
    if (bd < 3.4) hint = best.progress > 0 ? `Keep holding ${this.k('E')}. Letting go drains it.` : `Hold ${this.k('E')} at the ${rn} housing.`;
    else if (bd < 14) hint = `The ${rn} is just ahead.`;
    else {
      const dx = best.pos.x - p.pos.x;
      const dz = best.pos.z - p.pos.z;
      const sx = dx * this.cam.right.x + dz * this.cam.right.z;
      const sy = dx * this.cam.up.x + dz * this.cam.up.z;
      const a = (Math.atan2(sx, sy) + TAU) % TAU;
      hint = `${L.relayName[0]}${rn.slice(1)} ${best.idx + 1} is ${SCREEN_DIRS[Math.round(a / (TAU / 8)) % 8]}.`;
    }
    return { pos: best.pos, key: `relay${best.idx}`, label: `WAKE THE ${L.relayName}S`, count: `${this.relaysOn} / 5`, short: `${L.relayName} ${best.idx + 1}`, pips, hint };
  }

  /** Notice when the player is lost, and point the way again. */
  private updateHelp(dt: number) {
    const h = this.help;
    const p = this.p;
    const o = this.objective();
    const d = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z);
    if (o.key !== h.target) {
      h.target = o.key;
      h.bestD = d;
      h.lostT = 0;
    }
    if (d < h.bestD - 3) {
      h.bestD = d;
      h.lostT = 0;
    } else h.lostT += dt;
    if (this.sinceHurt < 3) h.lostT = Math.min(h.lostT, 25); // fighting is not being lost
    if (d < 8) h.lostT = 0;
    if (h.lostT > 32) {
      h.lostT = 0;
      h.bestD = d;
      h.trailT = 10;
      this.hud.tip(`${o.short} is ${Math.round(d)}m away. Follow the cyan trail, or open the map with ${this.k('M')}.`);
    }
    h.trailT = Math.max(0, h.trailT - dt);

    if (this.playT > 30 && this.once('tip-guide')) this.hud.tip(`${this.k('J')} opens the Field Guide: every creature, weapon and place out here, and how to deal with them.`);
    if (p.rads > 18 && this.once('tip-rad')) this.hud.tip('RAD caps your health (the x marks on the HP bar). Iodine, clean water and Rad-Shield bring it down.');
    if (!this.flags.has('tip-pickup')) {
      for (const k of this.pickups) {
        if (Math.hypot(k.pos.x - p.pos.x, k.pos.z - p.pos.z) < 4 && k.kind !== 'weapon') {
          this.once('tip-pickup');
          this.hud.tip('Walk over supplies to grab them. Food and medkits heal. Healing stays on the ground while your health is full.');
          break;
        }
      }
    }
  }

  /** Name new creatures the first time they come into view, and file them in the field guide. */
  private updateSightings(dt: number) {
    this.sightT -= dt;
    if (this.sightT > 0) return;
    this.sightT = 0.2;
    const p = this.p;
    const pr = this.proj;
    for (const e of this.horde.enemies) {
      if (e.dead || this.runSeen.has(e.kind)) continue;
      if (e.kind === 'shade' && e.cloak > 0.55) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (d > (e.kind === 'lamprey' ? 10 : 16)) continue;
      this.cam.project(e.pos, this.r.cols, this.r.rows, pr);
      if (pr.x < 2 || pr.x > this.r.cols - 2 || pr.y < 2 || pr.y > this.r.rows - 2) continue;
      this.runSeen.add(e.kind);
      e.tag = 3.5;
      const first = !this.tally.seen.includes(e.kind);
      if (first) {
        this.tally.seen.push(e.kind);
        this.saveTally();
      }
      this.hud.tip(`${first ? 'NEW ENTRY · ' : ''}${e.def.name} · ${this.k('J')} to read how to beat it`, 'guide');
      if (e.kind !== 'hound' || this.relaysOn > 0) this.hud.radio(this.L.voice, e.def.radio);
    }
  }

  // ------------------------------------------------------------- ambient & fx
  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      q.life -= dt;
      if (q.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      q.vel.y -= q.grav * dt;
      q.pos.addScaledVector(q.vel, dt);
      const g = this.world.heightAt(q.pos.x, q.pos.z);
      if (q.pos.y < g) {
        q.pos.y = g;
        q.vel.multiplyScalar(0.3);
      }
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      f.pos.y += dt * 1.4;
      if (f.life <= 0) this.floats.splice(i, 1);
    }
    if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
  }

  private updateAmbient(dt: number) {
    const c = this.cam.focus;
    // embers drifting up from nearby fires
    for (const l of this.world.lights) {
      if (l.kind !== 'fire') continue;
      if (Math.abs(l.pos.x - c.x) > 26 || Math.abs(l.pos.z - c.z) > 26) continue;
      if (Math.random() < dt * 3) {
        this.particles.push({
          pos: l.pos.clone().add(new Vector3((Math.random() - 0.5) * 0.4, -0.3, (Math.random() - 0.5) * 0.4)),
          vel: new Vector3(this.wind.x * 0.6 + (Math.random() - 0.5) * 0.3, 1.2 + Math.random(), this.wind.y * 0.6),
          life: 1.6,
          max: 1.6,
          ch: Math.random() < 0.5 ? '.' : "'",
          col: COL.ember,
          grav: -0.2,
        });
      }
    }
    // wind-blown dust motes around the camera
    const rate = 4 + this.storm * 40;
    if (Math.random() < dt * rate) {
      const a = Math.random() * TAU;
      const d = Math.random() * 18;
      const x = c.x + Math.cos(a) * d;
      const z = c.z + Math.sin(a) * d;
      this.particles.push({
        pos: new Vector3(x, this.world.heightAt(x, z) + 0.3 + Math.random() * 2, z),
        vel: new Vector3(this.wind.x * (3 + this.storm * 9), 0.1, this.wind.y * (3 + this.storm * 9)),
        life: 1.2 + Math.random(),
        max: 2,
        ch: this.storm > 0.5 && Math.random() < 0.5 ? '-' : '.',
        col: COL.dust,
        grav: 0,
      });
    }
    // bubbles on toxic water near the camera
    if (Math.random() < dt * 1.5) {
      for (const l of this.world.lakes) {
        if (Math.hypot(l.x - c.x, l.z - c.z) > l.r + 20) continue;
        const a = Math.random() * TAU;
        const d = Math.random() * l.r * 0.7;
        this.ripple(l.x + Math.cos(a) * d, l.z + Math.sin(a) * d, 0.35);
        break;
      }
    }
  }

  private updateRadioScript() {
    const left = STORM_TOTAL - this.playT;
    const L = this.L;
    const [l240, l120, l30, l0] = L.hazardLines;
    if (left < 240 && this.once('s240')) this.hud.radio(L.hazardVoice, l240);
    if (left < 120 && this.once('s120')) this.hud.radio(L.hazardVoice, l120);
    if (left < 30 && this.once('s30')) this.hud.radio(L.hazardVoice, l30);
    if (left <= 0 && this.once('s0')) this.hud.radio(L.hazardVoice, l0, true);
  }

  // ------------------------------------------------------------------- camera
  private updateCamera(dt: number) {
    const target = this.tmp;
    if (this.state === 'title') {
      const t = this.time * 0.06;
      target.copy(this.world.campfire).add(this.tmp2.set(Math.cos(t) * 4 - 1.5, 0, Math.sin(t) * 3 - 2));
      this.cam.update(dt, target, this.r.gridAspect, this.r.cols, this.r.rows, 1.2);
      return;
    }
    const p = this.p;
    target.copy(p.pos);
    if (p.alive) target.addScaledVector(p.aim, 1.4);
    if (this.state === 'won') target.lerp(this.world.towerTop.clone().setY(this.world.towerTop.y - 26), smoothstep(0.5, 3, this.endT));
    this.cam.update(dt, target, this.r.gridAspect, this.r.cols, this.r.rows, 5);
  }

  private updateGlobals() {
    const G = this.G;
    const p = this.p;
    G.uTime.value = this.time;
    G.uPlayer.value.copy(this.state === 'title' ? this.world.campfire : p.pos);
    G.uStorm.value = this.storm;
    const [clear, thick] = this.L.palette.vision;
    G.uVision.value = lerp(clear, thick, this.storm) * (this.state === 'won' ? 1 + smoothstep(0, 4, this.endT) * 2 : 1);
    G.uViewDir.value.copy(this.cam.fwd);
    this.applyLights(this.cam.focus, true);
  }

  /** Pick the lights nearest to `focus`. The player's lantern always wins a slot when `lantern` is set. */
  private applyLights(focus: Vector3, lantern: boolean) {
    const G = this.G;
    const p = this.p;
    const cand = this.lightCand;
    cand.length = 0;
    const fx = focus.x;
    const fz = focus.z;
    const push = (x: number, y: number, z: number, r: number, c: RGB, i: number) => cand.push({ x, y, z, r, c, i, d: (x - fx) ** 2 + (z - fz) ** 2 });
    if (lantern) {
      const lp = this.state === 'title' ? this.world.spawn : p.pos;
      push(lp.x + Math.sin(p.facing) * 0.6, lp.y + 2.2, lp.z + Math.cos(p.facing) * 0.6, 12, [1, 0.72, 0.42], p.alive ? 1.15 : 0.5);
    }
    if (this.muzzle > 0) push(this.muzzlePos.x, this.muzzlePos.y, this.muzzlePos.z, 10, [1, 0.85, 0.5], 3.5);
    for (const r of this.relays) {
      if (r.active) push(r.pos.x, r.pos.y + 3, r.pos.z, 11, [0.35, 0.9, 1], 1.6);
      else push(r.pos.x, r.pos.y + 3, r.pos.z, 3.5 + r.progress * 5, [1, 0.35, 0.25], 0.5 + r.progress * 1.5);
    }
    const tt = this.world.towerTop;
    if (this.relaysOn >= 5) {
      const hut = this.towerHut();
      push(hut.x, hut.y + 3, hut.z, 14, [1, 0.4, 0.3], 1.5 + this.transmit * 2);
    }
    push(tt.x, tt.y, tt.z, 6, [1, 0.3, 0.2], 1);
    for (const k of this.pickups) if (k.kind === 'weapon') push(k.pos.x, k.pos.y + 1, k.pos.z, 4.5, TIERS[k.tier ?? 1].col, 0.7 + 0.15 * (k.tier ?? 1));
    for (const t of this.thrown) if (t.id === 'grenade' && Math.sin(this.time * 30) > 0) push(t.pos.x, t.pos.y + 0.4, t.pos.z, 3, [1, 0.6, 0.3], 0.8);
    this.horde.lights(push);
    for (const l of this.world.lights) {
      let i = l.intensity;
      if (l.kind === 'fire') i *= 0.72 + 0.4 * vnoise(this.time * 7 + l.seed * 100, l.seed * 50);
      else i *= 0.85 + 0.15 * Math.sin(this.time * 1.3 + l.seed * 10);
      push(l.pos.x, l.pos.y, l.pos.z, l.radius, l.color, i);
    }
    const chosen = lantern ? [cand[0], ...cand.slice(1).sort((a, b) => a.d - b.d)] : cand.sort((a, b) => a.d - b.d);
    const n = Math.min(MAX_LIGHTS, chosen.length);
    for (let i = 0; i < n; i++) {
      const c = chosen[i];
      G.uLPos.value[i].set(c.x, c.y, c.z, c.r);
      G.uLCol.value[i].set(c.c[0], c.c[1], c.c[2], c.i);
    }
    G.uLCount.value = n;
  }

  // ------------------------------------------------------------------ overlay
  private drawOverlay() {
    const ov = this.r.overlay;
    ov.clear();
    const cols = this.r.cols;
    const rows = this.r.rows;
    const pr = this.proj;
    const at = (v: Vector3) => this.cam.project(v, cols, rows, pr);

    // particles
    for (const q of this.particles) {
      at(q.pos);
      if (pr.z > 1 || pr.z < -1) continue;
      const k = Math.min(1, (q.life / q.max) * 1.6);
      ov.put(pr.x, pr.y, q.ch, q.col, k);
    }

    // relay pulse rings
    for (const r of this.relays) {
      if (r.pulseT > 2.6) continue;
      const rad = r.pulseT * 7;
      const k = 1 - r.pulseT / 2.6;
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * TAU;
        const x = r.pos.x + Math.cos(a) * rad;
        const z = r.pos.z + Math.sin(a) * rad;
        this.tmp2.set(x, this.world.heightAt(x, z) + 0.2, z);
        at(this.tmp2);
        ov.put(pr.x, pr.y, i % 2 ? '·' : '°', COL.cyan, k);
      }
    }

    if (this.state === 'title') {
      this.drawTitle();
      return;
    }

    const p = this.p;
    this.drawTrail();
    this.horde.drawOverlay(ov, at, this.time);

    // pickup labels
    for (const k of this.pickups) {
      const d = Math.hypot(k.pos.x - p.pos.x, k.pos.z - p.pos.z);
      const special = k.kind === 'weapon' || k.kind === 'plate';
      if (d > (special ? 10 : 5)) continue;
      at(this.tmp2.copy(k.pos).setY(k.pos.y + 0.9));
      if (k.kind === 'weapon') {
        const id = k.weapon ?? 'carbine';
        const tier = k.tier ?? 1;
        const A = this.arms;
        const note = !A.owned[id] ? '' : tier > A.tier[id] ? ' ▲' : ' · rounds';
        ov.textCenter(pr.x, pr.y, `${tierName(tier, id)}${note}`, TIERS[tier].col, 1);
      } else ov.textCenter(pr.x, pr.y, PICKUPS[k.kind].name, special ? PICKUPS[k.kind].col : COL.dim, special ? 1 : 1 - d / 6);
    }

    // throwables in flight, and the arc while aiming one
    for (const t of this.thrown) {
      if (t.id !== 'grenade') continue;
      at(this.tmp2.copy(t.pos).setY(t.pos.y + 0.7));
      if (t.fuse < 1.2) ov.put(pr.x, pr.y, '!', COL.red, Math.sin(this.time * 24) > 0 ? 1 : 0.4);
    }
    if (this.aimT >= 0 && p.alive && this.state === 'playing') this.drawThrowArc();

    // threats outside the view: arrows pinned to the screen edge
    if (this.state === 'playing') {
      const blink = Math.floor(this.time * 4) % 2 === 0;
      for (const e of this.horde.enemies) {
        if (e.dead || !e.aggro || (e.kind === 'shade' && e.cloak > 0.6)) continue;
        at(this.tmp2.copy(e.pos).setY(e.pos.y + 1));
        if (pr.x >= 0 && pr.x < cols && pr.y >= 3 && pr.y < rows - 3) continue;
        const cx = clamp(pr.x, 1, cols - 2);
        const cy = clamp(pr.y, 3, rows - 4);
        const ch = pr.x < 0 ? '<' : pr.x >= cols ? '>' : pr.y < 3 ? '^' : 'v';
        ov.put(cx, cy, ch, COL.red, blink ? 1 : 0.55);
      }
    }

    // floating numbers
    for (const f of this.floats) {
      at(f.pos);
      ov.textCenter(pr.x, pr.y, f.text, f.col, Math.min(1, (f.life / f.max) * 2));
    }

    // interaction prompts
    for (const r of this.relays) {
      if (r.active) continue;
      const d = Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z);
      if (d > 7) continue;
      at(this.tmp2.copy(r.pos).setY(r.pos.y + 3.9));
      const k = d < 3.4 ? 1 : 0.55;
      ov.textCenter(pr.x, pr.y, d < 3.4 ? `[E] REBOOT ${this.L.relayName}` : `${this.L.relayName} ${r.idx + 1}`, COL.gold, k, true);
      if (r.progress > 0) ov.textCenter(pr.x, pr.y + 1, `[${'#'.repeat(Math.round(r.progress * 14))}${'·'.repeat(14 - Math.round(r.progress * 14))}]`, COL.cyan, 1, true);
    }
    if (this.relaysOn >= 5 && this.state === 'playing') {
      const hut = this.towerHut();
      const d = Math.hypot(hut.x - p.pos.x, hut.z - p.pos.z);
      if (d < 12) {
        at(this.tmp2.set(hut.x, hut.y + 4.2, hut.z));
        ov.textCenter(pr.x, pr.y, d < 5.5 ? '[E] HOLD TO TRANSMIT' : this.L.goalName, COL.gold, 1, true);
        if (this.transmit > 0) ov.textCenter(pr.x, pr.y + 1, `[${'#'.repeat(Math.round(this.transmit * 20))}${'·'.repeat(20 - Math.round(this.transmit * 20))}]`, COL.cyan, 1, true);
      }
    }

    // tracers
    for (const b of this.bullets) {
      at(b.pos);
      const hx = pr.x;
      const hy = pr.y;
      at(this.tmp2.copy(b.pos).addScaledVector(b.dir, -1.6));
      const dx = hx - pr.x;
      const dy = hy - pr.y;
      const n = Math.max(Math.abs(dx), Math.abs(dy), 1);
      const ang = Math.abs(Math.atan2(-dy * this.r.cellPxH, dx * this.r.cellPxW));
      const a = ang > Math.PI / 2 ? Math.PI - ang : ang;
      const slope = -dy * dx >= 0;
      const ch = a < 0.4 ? '-' : a > 1.17 ? '|' : slope ? '/' : '\\';
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        ov.put(pr.x + dx * t, pr.y + dy * t, ch, i === n ? [1, 0.97, 0.8] : COL.spark, 0.45 + 0.55 * t);
      }
    }

    this.drawObjective();

    // name tag, or the weapon wheel while switching
    if (this.arms.wheelT > 0 && p.alive) this.drawWheel();
    else if (p.alive || this.state === 'dead') {
      at(this.tmp2.copy(p.pos).setY(p.pos.y + 2.75));
      ov.textCenter(pr.x, pr.y, this.callsign, COL.white, p.alive ? 1 : 0.5);
    }
  }

  /** The arc a throw will fly, and a ring where it will land. */
  private drawThrowArc() {
    const ov = this.r.overlay;
    const pr = this.proj;
    const A = this.arms;
    const id = A.throwSel;
    const col = THROWS[id].col;
    const from = this.throwOrigin(this.tmp3);
    const v = this.throwVel(from, this.aimTarget, new Vector3());
    const to = this.aimTarget;
    const T = (to.x - from.x) / (v.x || 1e-6);
    const flight = Number.isFinite(T) && T > 0 ? T : 0.6;
    const n = 22;
    for (let i = 1; i < n; i++) {
      const t = (flight * i) / n;
      this.tmp2.set(from.x + v.x * t, from.y + v.y * t - 0.5 * THROW_G * t * t, from.z + v.z * t);
      this.cam.project(this.tmp2, this.r.cols, this.r.rows, pr);
      const wave = 0.5 + 0.5 * Math.cos(i * 0.9 - this.time * 10);
      ov.put(pr.x, pr.y, '·', col, 0.45 + 0.5 * wave);
    }
    const R = THROWS[id].radius;
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * TAU;
      const x = to.x + Math.cos(a) * R;
      const z = to.z + Math.sin(a) * R;
      this.cam.project(this.tmp2.set(x, this.world.heightAt(x, z) + 0.15, z), this.r.cols, this.r.rows, pr);
      ov.put(pr.x, pr.y, i % 2 ? '·' : 'o', col, 0.75);
    }
    this.cam.project(this.tmp2.set(to.x, to.y + 0.2, to.z), this.r.cols, this.r.rows, pr);
    ov.put(pr.x, pr.y, 'x', col, 1);
    ov.textCenter(pr.x, pr.y - 2, `${THROWS[id].name} ×${A.throws[id]}`, col, 0.9, true);
  }

  /** A pulsing dotted trail on the ground from the player toward the objective. */
  private drawTrail() {
    if (this.state !== 'playing' || this.help.trailT <= 0) return;
    const ov = this.r.overlay;
    const pr = this.proj;
    const p = this.p;
    const o = this.objective();
    const d = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z);
    if (d < 4) return;
    const fade = Math.min(1, this.help.trailT / 1.5);
    const ux = (o.pos.x - p.pos.x) / d;
    const uz = (o.pos.z - p.pos.z) / d;
    const len = Math.min(16, d - 2.5);
    for (let s = 1.4; s < len; s += 0.42) {
      const x = p.pos.x + ux * s;
      const z = p.pos.z + uz * s;
      const wave = 0.5 + 0.5 * Math.cos(s * 0.8 - this.time * 6);
      this.cam.project(this.tmp2.set(x, this.world.heightAt(x, z) + 0.15, z), this.r.cols, this.r.rows, pr);
      ov.put(pr.x, pr.y, '•', COL.cyan, fade * (0.55 + 0.5 * wave));
    }
    const x = p.pos.x + ux * len;
    const z = p.pos.z + uz * len;
    this.cam.project(this.tmp2.set(x, this.world.heightAt(x, z) + 0.15, z), this.r.cols, this.r.rows, pr);
    const sx = ux * this.cam.right.x + uz * this.cam.right.z;
    const sy = ux * this.cam.up.x + uz * this.cam.up.z;
    ov.put(pr.x, pr.y, Math.abs(sx) > Math.abs(sy) ? (sx > 0 ? '>' : '<') : sy > 0 ? '^' : 'v', COL.cyan, fade);
  }

  /** A floating marker over the objective, or an arrow pinned to the screen edge when it is out of view. */
  private drawObjective() {
    if (this.state !== 'playing') return;
    const ov = this.r.overlay;
    const cols = this.r.cols;
    const rows = this.r.rows;
    const pr = this.proj;
    const p = this.p;
    const o = this.objective();
    const d = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z);
    if (d < 8) return; // the close-range prompt takes over
    const pulse = 0.6 + 0.4 * Math.sin(this.time * 5);
    const label = `${o.short} · ${Math.round(d)}m`;
    this.cam.project(this.tmp2.set(o.pos.x, o.pos.y + 5.2, o.pos.z), cols, rows, pr);
    if (pr.x >= 3 && pr.x < cols - 3 && pr.y >= 6 && pr.y < rows - 7) {
      const bob = Math.round(Math.sin(this.time * 3) * 0.6);
      ov.put(pr.x, pr.y + bob, '▼', COL.cyan, pulse);
      ov.textCenter(pr.x, pr.y - 1 + bob, label, COL.cyan, 0.9, true);
      return;
    }
    const cx = cols / 2;
    const cy = rows / 2;
    const dx = pr.x - cx;
    const dy = pr.y - cy;
    const mx = cols / 2 - 4;
    // keep clear of the storm timer and tip line at the top, and the radio at the bottom
    const my = dy < 0 ? rows / 2 - Math.max(8, Math.round(rows * 0.18)) : rows / 2 - Math.max(9, Math.round(rows * 0.2));
    const t = Math.min(mx / Math.max(1e-3, Math.abs(dx)), my / Math.max(1e-3, Math.abs(dy)));
    const ex = Math.round(cx + dx * t);
    const ey = Math.round(cy + dy * t);
    const side = Math.abs(Math.abs(dx * t) - mx) < 1;
    if (side) {
      const s = dx > 0 ? `${label} >>` : `<< ${label}`;
      ov.text(dx > 0 ? ex - s.length + 1 : ex, ey, s, COL.cyan, pulse, true);
    } else {
      const lx = clamp(ex, label.length / 2 + 2, cols - label.length / 2 - 2);
      ov.textCenter(lx, ey, dy > 0 ? 'vv' : '^^', COL.cyan, pulse, true);
      ov.textCenter(lx, ey + (dy > 0 ? -1 : 1), label, COL.cyan, 0.9, true);
    }
  }

  /** A fan of weapon slots over the player's head while switching. */
  private drawWheel() {
    const ov = this.r.overlay;
    const pr = this.proj;
    const A = this.arms;
    const p = this.p;
    const k = Math.min(1, A.wheelT / 0.35);
    this.cam.project(this.tmp2.copy(p.pos).setY(p.pos.y + 1.0), this.r.cols, this.r.rows, pr);
    const cx = pr.x;
    const cy = pr.y;
    // an arc over the player: the pipe on the left, the Lancer on the right
    const R = Math.min(34, this.r.cols * 0.32);
    const RY = 12;
    const slots: [WeaponId, number][] = WEAPON_ORDER.map((id, i) => [id, Math.PI * (0.92 - (0.84 * i) / (WEAPON_ORDER.length - 1))]);
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI * 0.92 - (Math.PI * 0.84 * i) / 40;
      ov.put(cx + Math.cos(a) * R, cy - Math.sin(a) * RY, '·', COL.dim, 0.4 * k);
    }
    for (const [id, a] of slots) {
      const w = WEAPONS[id];
      const sel = id === A.cur;
      const owned = A.owned[id];
      const x = Math.round(cx + Math.cos(a) * R);
      const y = Math.round(cy - Math.sin(a) * RY);
      const name = `${w.slot} ${owned ? w.name : '· · ·'}`;
      const ammo = !owned ? 'NOT FOUND' : w.ammo ? `${A.ammo[w.ammo]} / ${this.maxAmmo(w.ammo)}` : 'MELEE';
      const empty = owned && !!w.ammo && A.ammo[w.ammo] === 0;
      const width = Math.max(name.length, ammo.length) + 4;
      const tc = TIERS[A.tier[id]].col;
      for (let j = -1; j <= 1; j++) ov.textCenter(x, y + j, ' '.repeat(width), COL.dim, 1, true);
      ov.textCenter(x, y - 1, sel ? `[ ${name} ]` : name, sel ? COL.gold : owned ? tc : COL.dim, k * (sel ? 1 : 0.75), true);
      ov.textCenter(x, y, ammo, empty ? COL.red : sel ? COL.cyan : COL.dim, k * (sel ? 1 : 0.6), true);
      if (sel) ov.textCenter(x, y + 1, '▲', COL.gold, k);
    }
  }

  private drawTitle() {
    const ov = this.r.overlay;
    const cols = this.r.cols;
    const rows = this.r.rows;
    const top = Math.max(2, Math.floor(rows * 0.12));
    const t = this.time;
    if (cols >= LOGO_WIDTH + 4) {
      const x0 = Math.floor((cols - LOGO_WIDTH) / 2);
      LOGO.forEach((line, j) => {
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === ' ') continue;
          const h = ((i * 73856093) ^ (j * 19349663)) >>> 0;
          const reveal = ((h % 1000) / 1000) * 1.6 + 0.2;
          if (t < reveal) continue;
          const flick = Math.sin(t * 3 + i * 0.3 + j) * 0.08 + (Math.random() < 0.004 ? -0.5 : 0);
          const warm: RGB = [0.98, 0.78 - j * 0.07, 0.42 - j * 0.05];
          ov.put(x0 + i, top + j, ch, warm, 1 + flick);
        }
      });
      this.setLogoSpace(top + LOGO.length + 2);
    } else {
      ov.textCenter(cols / 2, top, 'D U S T   S I G N A L', COL.gold);
      this.setLogoSpace(top + 2);
    }
  }

  private logoSpace = -1;
  private setLogoSpace(rowsFromTop: number) {
    if (rowsFromTop === this.logoSpace) return;
    this.logoSpace = rowsFromTop;
    const px = (rowsFromTop * this.r.cellPxH) / this.r.dpr - (this.r.rows * this.r.cellPxH - this.r.viewH) / 2 / this.r.dpr;
    document.documentElement.style.setProperty('--logo-space', `${Math.round(px)}px`);
  }

  // ---------------------------------------------------------------------- HUD
  private updateHud(dt: number) {
    this.hud.update(dt);
    if (this.state !== 'playing' && this.state !== 'paused') return;
    const p = this.p;
    const A = this.arms;
    this.hud.setVitals(Math.max(0, p.hp), p.maxHp, p.rads, p.stamina, this.radShield, p.armor, p.baseMax, p.burnT > 0);
    const touch = this.input.touch.active;
    this.hud.setArms({
      cur: A.cur,
      owned: A.owned,
      tier: A.tier,
      ammo: A.ammo,
      maxAmmo: { rifle: this.maxAmmo('rifle'), carbine: this.maxAmmo('carbine'), shells: this.maxAmmo('shells'), military: this.maxAmmo('military') },
      throws: A.throws,
      maxThrows: this.throwCap(A.throwSel),
      throwSel: A.throwSel,
      scrap: p.scrap,
      kills: p.kills,
      swapKey: touch ? '⇄' : 'Q',
      throwKey: touch ? '◉' : 'F',
    });
    this.hud.setThreat(this.director.label);
    const o = this.objective();
    const d = this.tmp2.set(o.pos.x - p.pos.x, 0, o.pos.z - p.pos.z);
    const sx = d.dot(this.cam.right);
    const sy = d.dot(this.cam.up);
    this.hud.setObjective(o.label, o.count, o.pips, o.hint, (Math.atan2(sx, sy) * 180) / Math.PI, Math.hypot(d.x, d.z));
    this.hud.setStorm(STORM_TOTAL - this.playT, this.storm);
    this.hud.fadeKeys(this.playT > 14);
    if (this.state === 'paused') this.setText('p-obj', `${o.label} · ${o.count}\n${o.hint}`);
  }

  private mapAcc = 0;
  private updateMap() {
    const el = document.getElementById('map');
    if (!el) return;
    if (!this.mapOpen) {
      if (!el.classList.contains('hidden')) el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    this.mapAcc -= 1 / 60;
    if (this.mapAcc > 0) return;
    this.mapAcc = 0.15;
    const W = this.world;
    const grid = W.mapBase.map((r) => [...r]);
    const cls: string[][] = grid.map((r) => r.map((c) => (c === '~' ? 'w' : c === '=' ? 'r' : c === '^' ? 'm' : c === '"' ? 'f' : '')));
    const cell = (x: number, z: number) => W.mapCell(x, z, this.cam.groundRight, this.cam.groundFwd);
    const mark = (x: number, z: number, ch: string, c: string) => {
      const { i, j } = cell(x, z);
      if (j < 0 || j >= grid.length || i < 0 || i >= grid[0].length) return;
      grid[j][i] = ch;
      cls[j][i] = c;
    };
    const blink = Math.floor(this.time * 3) % 2 === 0;
    // the way to go: a dotted line from you to the objective
    const o = this.objective();
    const a = cell(this.p.pos.x, this.p.pos.z);
    const b = cell(o.pos.x, o.pos.z);
    const n = Math.max(Math.abs(b.i - a.i), Math.abs(b.j - a.j));
    for (let s = 1; s < n; s++) {
      const i = Math.round(a.i + ((b.i - a.i) * s) / n);
      const j = Math.round(a.j + ((b.j - a.j) * s) / n);
      if (j < 0 || j >= grid.length || i < 0 || i >= grid[0].length) continue;
      if (s % 2 === 0) {
        grid[j][i] = '·';
        cls[j][i] = 'n';
      }
    }
    for (const l of W.landmarks) if (l.cls !== 'lake') mark(l.x, l.z, l.ch, l.cls === 'tower' ? 't' : 'l');
    for (const k of this.pickups) if (k.kind === 'weapon') mark(k.pos.x, k.pos.z, '+', 'g');
    this.relays.forEach((r) => mark(r.pos.x, r.pos.z, String(r.idx + 1), r.active ? 'on' : o.key === `relay${r.idx}` ? (blink ? 'next' : 'off') : 'off'));
    if (o.key === 'tower' && blink) mark(o.pos.x, o.pos.z, 'T', 'next');
    if (blink || !this.p.alive) mark(this.p.pos.x, this.p.pos.z, '@', 'p');
    let html = `<span class="head">${W.mapTitle} · M TO CLOSE</span>\n`;
    for (let j = 0; j < grid.length; j++) {
      let cur = '';
      let run = '';
      for (let i = 0; i < grid[j].length; i++) {
        const c = cls[j][i];
        if (c !== cur) {
          if (run) html += cur ? `<span class="${cur}">${run}</span>` : run;
          cur = c;
          run = '';
        }
        run += grid[j][i];
      }
      if (run) html += cur ? `<span class="${cur}">${run}</span>` : run;
      html += '\n';
    }
    html += `<span class="head">@ YOU  <span class="n">···</span> NEXT  <span class="g">+</span> GUN  ${W.mapLegend}</span>`;
    el.innerHTML = html;
  }

  // ------------------------------------------------------------------- render
  render() {
    if (this.guide.isOpen) {
      this.guide.render();
      return;
    }
    this.r.render({
      scene: this.scene,
      worldRoot: this.worldRoot,
      water: this.world.water,
      camera: this.cam,
      globals: this.G,
      time: this.time,
      ripples: this.ripples,
      decals: this.decals,
      storm: this.storm,
      wind: this.wind,
      hurt: this.hurt * 0.8 + (this.p.hp < 25 && this.p.alive && this.state === 'playing' ? 0.25 + 0.15 * Math.sin(this.time * 6) : 0),
      fade: this.fade,
    });
  }

  // ---------------------------------------------------------------- debugging
  debug() {
    return {
      teleport: (x: number, z: number) => {
        this.p.pos.set(x, this.world.heightAt(x, z), z);
        this.cam.focus.copy(this.p.pos);
      },
      setStormTime: (t: number) => (this.playT = t),
      activateAll: () => this.relays.forEach((r) => !r.active && this.activateRelay(r)),
      relays: () => this.relays.map((r) => r.pos.toArray()),
      state: () => ({ state: this.state, hp: this.p.hp, pos: this.p.pos.toArray(), enemies: this.horde.enemies.length, relays: this.relaysOn, arms: this.arms }),
      world: this.world,
      player: this.p,
      horde: this.horde,
      face: (deg: number) => (this.p.facing = (deg * Math.PI) / 180),
      god: (on = true) => (this.god = on),
      spawn: (kind: EnemyKind, dx: number, dz: number, aggro = true) => this.horde.spawn(kind, this.p.pos.x + dx, this.p.pos.z + dz, aggro).kind,
      clearEnemies: () => this.horde.clear(),
      give: () => {
        for (const id of WEAPON_ORDER) this.arms.owned[id] = true;
        this.arms.ammo = { rifle: this.maxAmmo('rifle'), carbine: this.maxAmmo('carbine'), shells: this.maxAmmo('shells'), military: this.maxAmmo('military') };
        this.arms.throws = { grenade: this.throwCap('grenade'), molotov: this.throwCap('molotov') };
        this.p.armor = 100;
      },
      tier: (id: WeaponId, t: number) => (this.arms.tier[id] = clamp(Math.round(t), 0, 4)),
      drop: (kind: PickupKind, weapon?: WeaponId, tier?: number) => this.spawnPickup(kind, this.p.pos.x + 2, this.p.pos.z + 1, weapon, tier),
      level: (id: LevelId) => {
        if (this.state !== 'title') return;
        this.loadLevel(id);
        this.resetRun();
        this.refreshTitle();
      },
      award: (id: MedalId) => this.award(id),
      director: this.director,
      profile: this.profile,
      weapon: (id: WeaponId) => this.selectWeapon(id),
      guide: (tab?: GuideTab, idx?: number) => this.openGuide(tab, idx),
    };
  }
}
