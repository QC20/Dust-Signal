import type { Input } from '../engine/input';
import type { Sfx } from '../engine/audio';
import { WEAPONS, type WeaponId } from './content';
import { COATS, KITS, MEDALS, PERKS, type Profile } from './profile';
import { LEVELS } from './levels';

type Tab = 'bench' | 'kits' | 'coats' | 'medals' | 'record';

const TABS: { id: Tab; label: string }[] = [
  { id: 'bench', label: 'WORKBENCH' },
  { id: 'kits', label: 'KITS' },
  { id: 'coats', label: 'COATS' },
  { id: 'medals', label: 'COMMENDATIONS' },
  { id: 'record', label: 'RECORD' },
];

const $ = (id: string) => document.getElementById(id)!;
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const clock = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/**
 * The OUTFITTER: Tower Nine trades banked scrap for gear that carries into every run.
 * Perks on the workbench, starting kits for guns you have found, coats earned with
 * commendations, and a record of the last few runs.
 */
export class Outfitter {
  isOpen = false;
  onClose: (() => void) | null = null;
  /** the coat changed: the player model needs rebuilding */
  onCoat: (() => void) | null = null;
  private tab: Tab = 'bench';
  private sel = 0;
  private el = $('outfit');
  private tabsEl = $('o-tabs');
  private bodyEl = $('o-body');
  private scrapEl = $('o-scrap');

  constructor(
    private profile: Profile,
    private sfx: Sfx,
  ) {
    this.tabsEl.innerHTML = TABS.map((t) => `<button class="g-tab" data-tab="${t.id}">${t.label}</button>`).join('');
    this.tabsEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-tab]') as HTMLElement | null;
      if (b) this.setTab(b.dataset.tab as Tab);
    });
    this.bodyEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null;
      if (!b) return;
      this.sel = Number(b.dataset.i);
      this.activate();
    });
    $('o-close').addEventListener('click', () => this.close());
  }

  open() {
    this.isOpen = true;
    this.el.classList.remove('hidden');
    document.body.classList.add('outfit-open');
    this.sel = 0;
    this.refresh();
    this.sfx.page();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.add('hidden');
    document.body.classList.remove('outfit-open');
    this.onClose?.();
  }

  update(inp: Input) {
    if (inp.wasPressed('Escape', 'KeyO')) {
      this.close();
      return;
    }
    if (inp.wasPressed('ArrowRight', 'KeyD', 'Tab')) this.setTab(1);
    if (inp.wasPressed('ArrowLeft', 'KeyA')) this.setTab(-1);
    const n = this.count();
    if (n > 0) {
      if (inp.wasPressed('ArrowDown', 'KeyS')) this.pick(this.sel + 1);
      if (inp.wasPressed('ArrowUp', 'KeyW')) this.pick(this.sel - 1);
      if (inp.wasPressed('Enter', 'NumpadEnter', 'Space')) this.activate();
    }
  }

  private setTab(t: Tab | number) {
    if (typeof t === 'number') {
      const i = TABS.findIndex((x) => x.id === this.tab);
      t = TABS[(i + t + TABS.length) % TABS.length].id;
    }
    if (t === this.tab) return;
    this.tab = t;
    this.sel = 0;
    this.refresh();
    this.sfx.page();
  }

  private pick(i: number) {
    const n = this.count();
    this.sel = (i + n) % n;
    this.refresh();
    this.sfx.ui();
  }

  private count() {
    switch (this.tab) {
      case 'bench':
        return PERKS.length;
      case 'kits':
        return KITS.length;
      case 'coats':
        return COATS.length;
      default:
        return 0;
    }
  }

  private activate() {
    const P = this.profile;
    let ok = false;
    if (this.tab === 'bench') ok = P.buyPerk(PERKS[this.sel].id);
    else if (this.tab === 'kits') {
      const k = KITS[this.sel];
      if (P.d.kits[k.id]) {
        P.toggleKit(k.id);
        ok = true;
      } else ok = P.buyKit(k.id);
    } else if (this.tab === 'coats') {
      ok = P.setCoat(COATS[this.sel].id);
      if (ok) this.onCoat?.();
    }
    if (ok) this.sfx.buy();
    else this.sfx.deny();
    this.refresh();
  }

  private refresh() {
    const P = this.profile;
    for (const b of this.tabsEl.querySelectorAll<HTMLElement>('[data-tab]')) b.classList.toggle('on', b.dataset.tab === this.tab);
    this.scrapEl.textContent = `SCRAP BANKED ${String(P.d.scrap).padStart(4, '0')}`;
    const card = (i: number, html: string, cls = '') => `<button class="o-card${i === this.sel ? ' on' : ''}${cls}" data-i="${i}">${html}</button>`;
    const cost = (c: number) => `<span class="o-cost${P.d.scrap < c ? ' no' : ''}">${c} SCRAP</span>`;
    let html = '';
    switch (this.tab) {
      case 'bench':
        html = PERKS.map((p, i) => {
          const lv = P.perk(p.id);
          const max = p.costs.length;
          const next = p.costs[lv];
          const pips = '■'.repeat(lv) + '□'.repeat(max - lv);
          return card(i, `<h4>${p.name}</h4><span class="o-lv">${pips}</span><br>${p.per}<br>${next === undefined ? '<span class="o-done">FULLY BUILT</span>' : `NEXT LEVEL ${cost(next)}`}`);
        }).join('');
        break;
      case 'kits':
        html = KITS.map((k, i) => {
          const w = WEAPONS[k.id as WeaponId];
          const found = !!P.d.found[k.id];
          const owned = !!P.d.kits[k.id];
          const state = owned ? (P.d.kitOff[k.id] ? 'LEFT AT HOME · ENTER TO PACK IT' : '<span class="o-done">PACKED FOR EVERY RUN</span> · ENTER TO LEAVE IT') : found ? cost(k.cost) : 'FIND ONE IN THE FIELD FIRST';
          return card(i, `<h4>${w.name}</h4>${w.kind}<br>${k.blurb}<br>${state}`, found || owned ? '' : ' locked');
        }).join('');
        break;
      case 'coats':
        html = COATS.map((c, i) => {
          const have = P.coatUnlocked(c.id);
          const worn = P.d.coat === c.id;
          const sw = [c.coat, c.pack, c.scarf].map((x) => `<span class="o-swatch" style="background:${hex(x)}"></span>`).join('');
          return card(i, `<h4>${c.name}</h4>${sw}<br>${have ? (worn ? '<span class="o-done">WEARING IT</span>' : 'ENTER TO WEAR') : c.how}`, have ? '' : ' locked');
        }).join('');
        break;
      case 'medals':
        html = MEDALS.map((m, i) => {
          const at = P.d.medals[m.id];
          const extra = [m.scrap ? `+${m.scrap} SCRAP` : '', m.coat ? `${COATS.find((c) => c.id === m.coat)!.name} COAT` : '', m.unlock ? `UNLOCKS ${LEVELS[m.unlock].name}` : ''].filter(Boolean).join(' · ');
          return card(i, `<h4>${at ? '★' : '☆'} ${m.name}</h4>${m.how}<br><span class="${at ? 'o-done' : 'o-cost'}">${extra}</span>`, at ? '' : ' locked');
        }).join('');
        break;
      case 'record': {
        const s = P.d.stats;
        const lines = [
          `RUNS       ${s.runs}`,
          `SIGNALS    ${s.wins}`,
          `FALLS      ${s.deaths}`,
          `PUT DOWN   ${s.kills}`,
          `SET ALIGHT ${P.d.burned}`,
          `SCRAP EVER ${P.d.earned}`,
          '',
          ...Object.values(LEVELS).map((l) => `${l.name.padEnd(16)} BEST ${s.best[l.id] !== undefined ? clock(s.best[l.id]!) : '--:--'}${P.levelUnlocked(l.id) ? '' : '  (LOCKED)'}`),
          '',
          'LAST RUNS',
          ...(P.d.history.length
            ? P.d.history
                .slice()
                .reverse()
                .map((r) => `${r.won ? 'SIGNAL' : 'LOST  '} ${LEVELS[r.level].name.padEnd(16)} ${clock(r.time)}  ${r.relays}/5  ${String(r.kills).padStart(3)} KILLS  +${r.banked} SCRAP`)
            : ['  nothing yet']),
        ];
        html = `<pre class="o-record">${lines.join('\n')}</pre>`;
        break;
      }
    }
    this.bodyEl.innerHTML = html;
    this.bodyEl.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
}
