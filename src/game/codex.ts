import { Group, Scene, Vector2, Vector3, Vector4 } from 'three';
import type { AsciiRenderer } from '../engine/AsciiRenderer';
import { IsoCamera } from '../engine/IsoCamera';
import type { Input } from '../engine/input';
import type { Sfx } from '../engine/audio';
import { MAT, Globals, worldMaterial } from '../engine/materials';
import { RIPPLE_N, DECAL_N } from '../engine/shaders';
import { clamp, TAU } from '../engine/math';
import {
  ENEMIES,
  ENEMY_ORDER,
  WEAPONS,
  WEAPON_ORDER,
  PICKUPS,
  SUPPLY_ORDER,
  PLACES,
  BALANCE,
  THROWS,
  THROW_ORDER,
  TIERS,
  AMMO_NAME,
  EnemyKind,
  PlaceDef,
  WeaponId,
  ThrowId,
  PickupKind,
  LevelId,
} from './content';
import { LEVELS } from './levels';

const ARMS: (WeaponId | ThrowId)[] = [...WEAPON_ORDER, ...THROW_ORDER];
const isThrow = (id: string): id is ThrowId => id in THROWS;
import { buildCreature, poseCreature, CreatureModel, GAIT } from './creatures';
import { mesh, o, pickupMesh, weaponModel } from './models';

export type GuideTab = 'creatures' | 'arms' | 'supplies' | 'basin';

const TABS: { id: GuideTab; label: string }[] = [
  { id: 'creatures', label: 'CREATURES' },
  { id: 'arms', label: 'ARMS' },
  { id: 'supplies', label: 'SUPPLIES' },
  { id: 'basin', label: 'THE BASIN' },
];

/** What the field guide needs from the game. */
export interface GuideHost {
  readonly G: Globals;
  readonly r: AsciiRenderer;
  readonly input: Input;
  readonly sfx: Sfx;
  readonly cam: IsoCamera;
  readonly time: number;
  guideKills(): Partial<Record<EnemyKind, number>>;
  guideSeen(): Set<EnemyKind>;
  placeFocus(id: PlaceDef['id']): Vector3;
  renderPlace(place: PlaceDef, cam: IsoCamera): void;
  guideLevel(): LevelId;
}

interface Subject {
  group: Group;
  /** rough height in meters, for framing */
  size: number;
  /** world height of its visual center */
  center: number;
  spin: number;
  creature?: { kind: EnemyKind; model: CreatureModel };
}

const $ = (id: string) => document.getElementById(id)!;
const pad2 = (n: number) => String(n).padStart(2, '0');
const esc = (s: string) => s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));
const pips = (n: number, max = 5) => `<span class="pips"><b class="pip">${'■'.repeat(n)}</b><b class="pip off">${'□'.repeat(max - n)}</b></span>`;

/**
 * The FIELD GUIDE: every creature, weapon, supply and place in the basin.
 * Creatures, weapons and supplies turn on a sand plinth, rendered through the
 * same ASCII pipeline as the game; places fly the real world camera there.
 */
export class FieldGuide {
  isOpen = false;
  tab: GuideTab = 'creatures';
  onClose: (() => void) | null = null;

  private idx: Record<GuideTab, number> = { creatures: 0, arms: 0, supplies: 0, basin: 0 };
  private el = $('guide');
  private tabsEl = $('g-tabs');
  private listEl = $('g-list');
  private textEl = $('g-text');
  private stageEl = $('g-stage');
  private hintEl = $('g-stage-hint');
  private scene = new Scene();
  private root = new Group();
  private noWater = new Group();
  private cam = new IsoCamera(30, 45);
  private placeCam = new IsoCamera(37, 45);
  private subjects = new Map<string, Subject>();
  private cur: Subject | null = null;
  private spin = 0.7;
  private zoom = 1;
  private placeZoom = 1;
  private anim = 0;
  private t = 0;
  private framed = false;
  private placeFramed = false;
  private drag: { id: number; x: number } | null = null;
  private ripples = Array.from({ length: RIPPLE_N }, () => new Vector4());
  private decals = Array.from({ length: DECAL_N }, () => new Vector4());
  private wind = new Vector2(0.707, -0.707);

  constructor(private host: GuideHost) {
    this.scene.add(this.root);
    this.root.add(this.plinth());
    this.tabsEl.innerHTML = TABS.map((t) => `<button class="g-tab" data-tab="${t.id}">${t.label}</button>`).join('');
    this.tabsEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-tab]') as HTMLElement | null;
      if (b) this.setTab(b.dataset.tab as GuideTab);
    });
    this.listEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null;
      if (b) this.select(Number(b.dataset.i));
    });
    $('g-close').addEventListener('click', () => this.close());
    const st = this.stageEl;
    st.addEventListener('pointerdown', (e) => {
      this.drag = { id: e.pointerId, x: e.clientX };
      st.setPointerCapture(e.pointerId);
    });
    st.addEventListener('pointermove', (e) => {
      if (!this.drag || this.drag.id !== e.pointerId) return;
      this.spin += (e.clientX - this.drag.x) * 0.012;
      this.drag.x = e.clientX;
    });
    const end = () => (this.drag = null);
    st.addEventListener('pointerup', end);
    st.addEventListener('pointercancel', end);
    this.el.addEventListener(
      'wheel',
      (e) => {
        if (!this.isOpen) return;
        if ((e.target as HTMLElement).closest('.g-list, .g-text')) return;
        e.preventDefault();
        const k = 1 + Math.sign(e.deltaY) * 0.1;
        if (this.tab === 'basin') this.placeZoom = clamp(this.placeZoom * k, 0.4, 2.5);
        else this.zoom = clamp(this.zoom / k, 0.6, 2.4);
      },
      { passive: false },
    );
  }

  // ---------------------------------------------------------------- state
  open(tab?: GuideTab, idx?: number) {
    this.isOpen = true;
    this.el.classList.remove('hidden');
    document.body.classList.add('guide-open');
    if (tab) this.tab = tab;
    if (idx !== undefined) this.idx[this.tab] = idx;
    this.framed = false;
    this.placeFramed = false;
    this.refresh();
    this.host.sfx.page();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.add('hidden');
    document.body.classList.remove('guide-open');
    this.host.r.overlay.clear();
    this.onClose?.();
  }

  private setTab(tab: GuideTab | number) {
    if (typeof tab === 'number') {
      const i = TABS.findIndex((t) => t.id === this.tab);
      tab = TABS[(i + tab + TABS.length) % TABS.length].id;
    }
    if (tab === this.tab) return;
    this.tab = tab;
    this.zoom = 1;
    this.refresh();
    this.host.sfx.page();
  }

  private select(i: number) {
    const n = this.count(this.tab);
    const next = (i + n) % n;
    if (next === this.idx[this.tab]) return;
    this.idx[this.tab] = next;
    this.zoom = 1;
    this.refresh();
    this.host.sfx.page();
  }

  private count(tab: GuideTab) {
    return tab === 'creatures' ? ENEMY_ORDER.length : tab === 'arms' ? ARMS.length : tab === 'supplies' ? SUPPLY_ORDER.length : this.places().length;
  }

  /** The places of the level you are in. */
  private places() {
    const lv = this.host.guideLevel();
    return PLACES.filter((p) => p.level === lv);
  }

  // ----------------------------------------------------------------- DOM
  private refresh() {
    for (const b of this.tabsEl.querySelectorAll<HTMLElement>('[data-tab]')) {
      b.classList.toggle('on', b.dataset.tab === this.tab);
      if (b.dataset.tab === 'basin') b.textContent = this.host.guideLevel() === 'pine' ? 'THE BLACKPINE' : 'THE BASIN';
    }
    if (this.idx[this.tab] >= this.count(this.tab)) this.idx[this.tab] = 0;
    const brand = this.el.querySelector('.g-brand span');
    if (brand) brand.textContent = `· ${LEVELS[this.host.guideLevel()].name}`;
    const i = this.idx[this.tab];
    this.listEl.innerHTML = this.listHtml();
    this.textEl.innerHTML = this.textHtml();
    this.textEl.scrollTop = 0;
    this.listEl.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.hintEl.textContent = this.tab === 'basin' ? 'WHEEL TO ZOOM' : 'DRAG TO TURN · WHEEL TO ZOOM';
    for (const s of this.subjects.values()) s.group.visible = false;
    this.cur = null;
    if (this.tab === 'creatures') this.cur = this.subject(`c:${ENEMY_ORDER[i]}`);
    else if (this.tab === 'arms') this.cur = this.subject(`w:${ARMS[i]}`);
    else if (this.tab === 'supplies') this.cur = this.subject(`s:${SUPPLY_ORDER[i]}`);
    if (this.cur) this.cur.group.visible = true;
  }

  private listHtml() {
    const seen = this.host.guideSeen();
    const kills = this.host.guideKills();
    const row = (i: number, name: string, sub: string, cls = '') =>
      `<button class="g-item${i === this.idx[this.tab] ? ' on' : ''}${cls}" data-i="${i}"><span class="g-num">${pad2(i + 1)}</span><span class="g-name">${esc(name)}</span><span class="g-sub">${esc(sub)}</span></button>`;
    switch (this.tab) {
      case 'creatures':
        return ENEMY_ORDER.map((k, i) => {
          const met = seen.has(k);
          return row(i, ENEMIES[k].name, met ? `TAGGED ${kills[k] ?? 0}` : 'NOT YET MET', met ? '' : ' unseen');
        }).join('');
      case 'arms':
        return ARMS.map((w, i) => (isThrow(w) ? row(i, THROWS[w].name, THROWS[w].kind) : row(i, WEAPONS[w].name, WEAPONS[w].kind))).join('');
      case 'supplies':
        return SUPPLY_ORDER.map((k, i) => row(i, PICKUPS[k].name, PICKUPS[k].effect)).join('');
      default:
        return this.places().map((p, i) => row(i, p.name, p.tag)).join('');
    }
  }

  private textHtml() {
    const i = this.idx[this.tab];
    const n = this.count(this.tab);
    const kick = (label: string) => `<div class="g-kick">${label} ${pad2(i + 1)} / ${pad2(n)}</div>`;
    switch (this.tab) {
      case 'creatures': {
        const k = ENEMY_ORDER[i];
        const d = ENEMIES[k];
        const c = d.codex;
        const seen = this.host.guideSeen().has(k);
        const kills = this.host.guideKills()[k] ?? 0;
        return (
          kick('CREATURE') +
          `<h2>${d.name}</h2><div class="g-epi">${esc(d.epithet)}</div>` +
          `<div class="g-stats">` +
          `<span>THREAT</span>${pips(c.threat)}<span>SPEED</span>${pips(c.speed)}` +
          `<span>TOUGHNESS</span>${pips(c.tough)}<span>DAMAGE</span>${pips(c.dmg)}` +
          `</div>` +
          `<div class="g-line"><span>REACH</span> ${esc(c.reach)}<span class="sep">·</span><span>HEALTH</span> ${d.stats.hp}</div>` +
          `<p class="g-lore">${esc(d.lore)}</p>` +
          `<h3>HOW IT HUNTS</h3><p>${esc(d.hunts)}</p>` +
          `<h3>HOW TO SURVIVE</h3><p>${esc(d.survive)}</p>` +
          `<h3>WHERE</h3><p>${esc(d.habitat)}</p>` +
          `<div class="g-meta">${seen ? `MET IN THE BASIN · TAGGED ${kills}` : 'NOT YET MET IN THE BASIN'}</div>`
        );
      }
      case 'arms': {
        const id = ARMS[i];
        if (isThrow(id)) {
          const t = THROWS[id];
          const what = id === 'grenade' ? `BLAST ${t.dmg}<span class="sep">·</span><span>RADIUS</span> ${t.radius}m<span class="sep">·</span><span>FUSE</span> ${t.time}s` : `FIRE ${t.dmg}/s<span class="sep">·</span><span>RADIUS</span> ${t.radius}m<span class="sep">·</span><span>BURNS</span> ${t.time}s`;
          return (
            kick('ARMS') +
            `<h2>${t.name}</h2><div class="g-epi">${esc(t.kind)}</div>` +
            `<div class="g-line"><span>${what.split('<')[0].split(' ')[0]}</span> ${what.slice(what.indexOf(' ') + 1)}</div>` +
            `<div class="g-line"><span>CARRY</span> ${t.max} (more with Deep Pockets)</div>` +
            `<p class="g-lore">${esc(t.lore)}</p>` +
            `<h3>HOW TO USE IT</h3><p>${esc(t.use)}</p>` +
            `<h3>WHERE TO FIND IT</h3><p>${esc(t.find)}</p>` +
            `<div class="g-meta">F OR RIGHT CLICK: HOLD TO AIM, LET GO TO THROW · X SWITCHES</div>`
          );
        }
        const w = WEAPONS[id];
        const b = w.bars;
        const rate = ((1 / w.fireCd) * w.burst).toFixed(1);
        const ammo = w.ammo ? `${AMMO_NAME[w.ammo]} ROUNDS · CARRY ${BALANCE.maxAmmo[w.ammo]}` : 'NONE · NEVER RUNS DRY';
        const tiers = id === 'pipe' ? '' : `<h3>HOW WELL IT WAS MADE</h3><p>${TIERS.map((t) => `<b style="color:rgb(${t.col.map((c) => Math.round(c * 255)).join(',')})">${t.name}</b> ${esc(t.blurb)}`).join('<br>')}</p>`;
        return (
          kick('ARMS') +
          `<h2>${w.name}</h2><div class="g-epi">${esc(w.kind)}</div>` +
          `<div class="g-stats">` +
          `<span>DAMAGE</span>${pips(b.damage)}<span>RATE</span>${pips(b.rate)}` +
          `<span>REACH</span>${pips(b.reach)}<span>NOISE</span>${pips(b.noise)}` +
          `</div>` +
          `<div class="g-line"><span>HIT</span> ${w.dmg[0]}-${w.dmg[1]}${w.pellets > 1 ? ` ×${w.pellets}` : ''}<span class="sep">·</span><span>RATE</span> ${rate}/s<span class="sep">·</span><span>SLOT</span> ${w.slot}</div>` +
          `<div class="g-line"><span>AMMO</span> ${ammo}</div>` +
          `<p class="g-lore">${esc(w.lore)}</p>` +
          `<h3>HOW TO USE IT</h3><p>${esc(w.use)}</p>` +
          `<h3>WHERE TO FIND IT</h3><p>${esc(w.find)}</p>` +
          tiers +
          `<div class="g-meta">Q CYCLES WEAPONS · 1-5 PICKS ONE</div>`
        );
      }
      case 'supplies': {
        const p = PICKUPS[SUPPLY_ORDER[i]];
        return (
          kick('SUPPLIES') +
          `<h2>${p.name}</h2>` +
          `<div class="g-effect">${esc(p.effect)}</div>` +
          `<p class="g-lore">${esc(p.lore)}</p>` +
          `<h3>WHERE TO FIND IT</h3><p>${esc(p.find)}</p>` +
          `<div class="g-meta">WALK OVER SUPPLIES TO PICK THEM UP. HEALING IS LEFT ON THE GROUND WHILE YOUR HEALTH IS FULL.</div>`
        );
      }
      default: {
        const p = this.places()[i];
        return kick(this.host.guideLevel() === 'pine' ? 'THE BLACKPINE' : 'THE BASIN') + `<h2>${p.name}</h2><div class="g-epi">${esc(p.tag)}</div>` + `<p class="g-lore">${esc(p.lore)}</p>` + `<h3>WHAT TO KNOW</h3><p>${esc(p.notes)}</p>`;
      }
    }
  }

  // ------------------------------------------------------------- the plinth
  private plinth(): Group {
    const g = new Group();
    g.add(
      mesh(worldMaterial(this.host.G), (b) => {
        b.cyl(0, -0.2, 0, 2.6, 2.9, 0.4, 32, o(0xb8915e, MAT.SAND, 0, 0.1));
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU + 0.3;
          const r = 2.2 + (i % 3) * 0.15;
          b.rock(Math.cos(a) * r, 0.05, Math.sin(a) * r, 0.12 + (i % 4) * 0.05, o(0x8c7f70, MAT.ROCK, 0, 0.12), 1.2, 0.6, 1);
        }
        b.box(-1.7, 0.04, 1.1, 0.5, 0.08, 0.1, o(0xe8e2cf, MAT.BONE), { y: 0.6 });
        b.rock(1.6, 0.1, -1.3, 0.25, o(0x82904a, MAT.SCRUB, 0, 0.18));
        b.rock(-1.2, 0.1, -1.8, 0.2, o(0x82904a, MAT.SCRUB, 0, 0.18));
      }),
    );
    return g;
  }

  private subject(key: string): Subject {
    const cached = this.subjects.get(key);
    if (cached) return cached;
    const G = this.host.G;
    const group = new Group();
    const [kindTag, id] = key.split(':');
    let s: Subject;
    if (kindTag === 'c') {
      const kind = id as EnemyKind;
      const model = buildCreature(kind, G, 4242);
      if (kind === 'tick') model.root.scale.setScalar(1.25);
      group.add(model.root);
      const size = ENEMIES[kind].size;
      s = { group, size, center: kind === 'kite' ? 1.0 : size * 0.48, spin: 0.45, creature: { kind, model } };
    } else if (kindTag === 'w') {
      const w = weaponModel(G, id as WeaponId | ThrowId);
      w.scale.setScalar(2.4);
      w.position.y = 0.8;
      // tip it toward the viewer a little so the top of the stock and barrel catch the light
      w.rotation.x = -0.25;
      group.add(w);
      s = { group, size: 1.5, center: 0.8, spin: 0.5 };
    } else {
      const m = pickupMesh(worldMaterial(G, { selfLit: 0.4 }), id as PickupKind);
      m.scale.setScalar(2.6);
      m.position.y = 0.05;
      group.add(m);
      s = { group, size: 1.1, center: 0.5, spin: 0.6 };
    }
    group.visible = false;
    this.root.add(group);
    this.subjects.set(key, s);
    return s;
  }

  // -------------------------------------------------------------- per frame
  update(dt: number) {
    this.t += dt;
    const inp = this.host.input;
    if (inp.wasPressed('Escape', 'KeyJ')) {
      this.close();
      return;
    }
    if (inp.wasPressed('ArrowDown', 'KeyS')) this.select(this.idx[this.tab] + 1);
    if (inp.wasPressed('ArrowUp', 'KeyW')) this.select(this.idx[this.tab] - 1);
    if (inp.wasPressed('ArrowRight', 'KeyD', 'Tab')) this.setTab(1);
    if (inp.wasPressed('ArrowLeft', 'KeyA')) this.setTab(-1);

    const r = this.host.r;
    r.overlay.clear();
    if (this.tab === 'basin') {
      const place = this.places()[this.idx.basin];
      const focus = this.host.placeFocus(place.id);
      if (!this.placeFramed) {
        this.placeCam.focus.copy(this.host.cam.focus);
        this.placeCam.halfH = this.host.cam.halfH;
        this.placeFramed = true;
      }
      this.placeCam.targetHalfH = place.zoom * this.placeZoom;
      this.placeCam.update(dt, focus, r.gridAspect, r.cols, r.rows, 2.5);
      return;
    }

    const s = this.cur;
    if (!s) return;
    if (!this.drag) this.spin += dt * s.spin;
    s.group.rotation.y = this.spin;
    if (s.creature) this.animate(s.creature.kind, s.creature.model, dt);
    this.frame(s, dt);
    this.drawRing(s);
  }

  /** Walk in place, and every few seconds show the attack. */
  private animate(kind: EnemyKind, m: CreatureModel, dt: number) {
    const t = this.t;
    const cycle = t % 6;
    const lunge = cycle > 4.6 && cycle < 5.2 ? Math.sin(((cycle - 4.6) / 0.6) * Math.PI) : 0;
    const charge = cycle > 2.4 && cycle < 4.4 ? Math.min(1, (cycle - 2.4) / 1.1) : 0;
    const walk = kind === 'brute' ? 1.4 : kind === 'bloater' ? 1.1 : 1.8;
    this.anim += dt * walk * GAIT[kind] * 0.5;
    let alt = 0;
    let mode = 0;
    if (kind === 'kite') {
      alt = 0.8 + Math.sin(t * 1.3) * 0.08;
      mode = cycle > 4.4 && cycle < 5.4 ? 2 : cycle > 3.8 && cycle < 4.4 ? 1 : 0;
    } else if (kind === 'lamprey') alt = 1;
    else if (kind === 'raider') mode = cycle > 4.4 && cycle < 5.2 ? 2 : 0;
    poseCreature(kind, m, { t, anim: this.anim, speed: walk, aggro: true, lunge, charge, alt, mode });
    const shade = kind === 'shade' ? Math.max(0, 0.12 + 0.3 * Math.sin(t * 0.9)) : 0;
    m.mat.uniforms.uDissolve.value = shade;
    m.glow.uniforms.uDissolve.value = shade * 0.2;
    if (kind === 'raider') m.glow.uniforms.uEmitBoost.value = 1 + charge * 1.2;
  }

  /** Put the subject in the middle of the stage element, sized to fit it. */
  private frame(s: Subject, dt: number) {
    const r = this.host.r;
    const rect = this.stageEl.getBoundingClientRect();
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (rect.width < 4 || rect.height < 4) return;
    const nx = ((rect.left + rect.width / 2) / W) * 2 - 1;
    const ny = 1 - ((rect.top + rect.height / 2) / H) * 2;
    const fh = rect.height / H;
    const fw = rect.width / W;
    const aspect = r.gridAspect;
    const byH = (s.size * 1.3 + 0.6) / (2 * fh);
    const byW = (s.size * 1.5 + 0.6) / (2 * fw * aspect);
    this.cam.targetHalfH = clamp(Math.max(byH, byW) / this.zoom, 0.8, 30);
    if (!this.framed) this.cam.halfH = this.cam.targetHalfH;
    const halfH = this.cam.halfH;
    const halfW = halfH * aspect;
    const focus = new Vector3(0, s.center, 0).addScaledVector(this.cam.right, -nx * halfW).addScaledVector(this.cam.up, -ny * halfH);
    if (!this.framed) {
      this.cam.focus.copy(focus);
      this.framed = true;
    }
    this.cam.update(dt, focus, aspect, r.cols, r.rows, 9);
  }

  /** A slow scanning ring of glyphs around the plinth. */
  private drawRing(s: Subject) {
    const r = this.host.r;
    const ov = r.overlay;
    const pr = { x: 0, y: 0, z: 0 };
    const v = new Vector3();
    const rad = Math.max(0.7, s.size * 0.55);
    const n = 48;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const sweep = (((a - this.t * 0.9) % TAU) + TAU) % TAU;
      const k = Math.max(0, 1 - sweep / 2.2);
      if (k <= 0.02) continue;
      this.cam.project(v.set(Math.cos(a) * rad, 0.02, Math.sin(a) * rad), r.cols, r.rows, pr);
      ov.put(pr.x, pr.y, k > 0.85 ? '◆' : '·', [0.4, 0.93, 1.0], 0.25 + 0.75 * k);
    }
  }

  render() {
    const H = this.host;
    if (this.tab === 'basin') {
      H.renderPlace(this.places()[this.idx.basin], this.placeCam);
      return;
    }
    const G = H.G;
    G.uTime.value = H.time;
    G.uPlayer.value.set(0, 0, 0);
    G.uVision.value = 80;
    G.uStorm.value = 0;
    G.uLPos.value[0].set(2.6, 3.4, 3.2, 12);
    G.uLCol.value[0].set(1, 0.74, 0.5, 1.7);
    G.uLPos.value[1].set(-3.0, 2.8, -2.2, 11);
    G.uLCol.value[1].set(0.45, 0.75, 1.0, 1.2);
    G.uLPos.value[2].set(0, 0.6, 3.6, 6);
    G.uLCol.value[2].set(0.9, 0.6, 0.4, 0.6);
    G.uLCount.value = 3;
    H.r.render({
      scene: this.scene,
      worldRoot: this.root,
      water: this.noWater,
      camera: this.cam,
      globals: G,
      time: H.time,
      ripples: this.ripples,
      decals: this.decals,
      storm: 0,
      wind: this.wind,
      hurt: 0,
      fade: 1,
    });
  }
}
