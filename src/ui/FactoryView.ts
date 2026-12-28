import { btn, el, pips } from './teamKit';
import type { Career } from '../career/Career';
import { DEPARTMENT_IDS, MAX_FACILITY_LEVEL, type DepartmentId } from '../career/MyTeam';
import { UPGRADE_LIMIT } from '../career/World';
import { FactoryStage } from '../render/factory/FactoryStage';
import type { BuildingId } from '../render/factory/Buildings';
import type { FactoryModel } from '../render/factory/Site';

/**
 * The picture of the factory, and the names written over it.
 *
 * One of these lives as long as Team HQ is open and is hung first on one page
 * and then on another: it holds a graphics context, and a browser has few.
 */

export const BUILDING_NAME: Record<BuildingId, string> = {
  hq: 'Main building', aero: 'Wind tunnel', chassis: 'Design office', powertrain: 'Engine building',
  durability: 'Test house', crew: 'Pit crew',
};

export const departmentOf = (id: BuildingId): DepartmentId | null =>
  (DEPARTMENT_IDS as readonly string[]).includes(id) ? id as DepartmentId : null;

/** The buildings this team has, main building first. */
export const buildingsOf = (career: Career): BuildingId[] =>
  ['hq', ...DEPARTMENT_IDS.filter((d) => career.myTeam?.departments[d]), 'crew'] as BuildingId[];

/** How far along a building is, 1 to 5. The main one is as large as all the others together make it. */
export function buildingLevel(career: Career, id: BuildingId): number {
  const t = career.myTeam!, dept = departmentOf(id);
  if (dept) return t.departments[dept].level;
  if (id === 'crew') return 1 + Math.round(((career.myTeamRecord()?.upgrades?.pitCrew ?? 0) / UPGRADE_LIMIT.pitCrew) * 4);
  // The test house is an extra: having one never makes the main building smaller.
  const share = Math.min(1, DEPARTMENT_IDS.reduce((n, d) => n + Math.max(0, t.departments[d].level - 1), 0) / (3 * (MAX_FACILITY_LEVEL - 1)));
  return 1 + Math.floor(share * 4 + 0.3);
}

export const peopleIn = (career: Career): number =>
  DEPARTMENT_IDS.reduce((n, d) => n + (career.myTeam!.departments[d]?.staff ?? 0), 0);

function modelOf(career: Career): FactoryModel {
  const t = career.myTeam!, levels: FactoryModel['levels'] = {};
  for (const id of buildingsOf(career)) levels[id] = buildingLevel(career, id);
  return {
    name: t.name, colours: { team: t.colour, accent: t.accent, trim: t.trim }, levels, staff: peopleIn(career),
    works: (t.works ?? []).map((w) => ({ id: w.department, done: (w.total - w.roundsLeft + 0.5) / w.total })),
  };
}

/** Evening when it is evening where the player sits, until they say otherwise. */
let evening: boolean | null = null;

export interface FactoryView {
  /** Hangs the picture in a box. False when this device cannot draw it. */
  mount(host: HTMLElement, onPick: (id: BuildingId | null) => void, lamp: boolean): boolean;
  /** Reads the team again after something was bought. */
  refresh(): void;
  select(id: BuildingId | null): void;
  dispose(): void;
}

export function factoryView(career: Career, quality: 'low' | 'high'): FactoryView {
  const root = document.createElement('div');
  root.className = 'fv';
  const tags = new Map<BuildingId, HTMLButtonElement>();
  let pick: (id: BuildingId | null) => void = () => {}, stage: FactoryStage | null = null, chosen: BuildingId | null = null, dead = false;
  const hour = new Date().getHours();
  evening ??= hour >= 18 || hour < 7;

  const lamp = btn(root, '', 'fv-lamp', () => { evening = !evening; stage?.setEvening(evening); lampText(); });
  const lampText = (): void => {
    lamp.innerHTML = evening
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.6"/><path d="M12 2.6v3M12 18.4v3M2.6 12h3M18.4 12h3M5.4 5.4l2.1 2.1M16.5 16.5l2.1 2.1M5.4 18.6l2.1-2.1M16.5 7.5l2.1-2.1"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 14.6A8 8 0 0 1 9.4 4.6a8 8 0 1 0 10 10z"/></svg>';
    lamp.setAttribute('aria-label', evening ? 'Show it by day' : 'Show it in the evening');
  };
  lampText();

  const place = (): void => {
    if (!stage) return;
    root.classList.toggle('ready', stage.ready);
    const w = root.clientWidth, h = root.clientHeight, taken: { x: number; y: number; w: number; h: number }[] = [];
    // The corner that the lamp, or the team's name, already stands in.
    const corner = root.classList.contains('work') ? { x: w - 34, y: 34, w: 48, h: 48 } : { x: 124, y: 34, w: 236, h: 56 };
    // The chosen one is never moved; the rest make room for whoever stands nearer.
    const order = [...tags].map(([id, b]) => ({ id, b, at: stage!.point(id) }))
      .sort((a, b) => Number(b.id === chosen) - Number(a.id === chosen) || (b.at?.y ?? 0) - (a.at?.y ?? 0));
    for (const { b, at } of order) {
      const bw = b.offsetWidth, bh = b.offsetHeight;
      const x = at ? Math.max(bw / 2 + 6, Math.min(w - bw / 2 - 6, at.x)) : 0;
      let y = at ? at.y : -100;
      for (let i = 0; i < 6; i++) {
        const hit = taken.find((r) => Math.abs(r.x - x) < (r.w + bw) / 2 + 4 && Math.abs(r.y - y) < (r.h + bh) / 2 + 2);
        if (!hit) break;
        y = hit.y - (hit.h + bh) / 2 - 3;
      }
      const under = Math.abs(corner.x - x) < (corner.w + bw) / 2 && Math.abs(corner.y - (y - bh / 2)) < (corner.h + bh) / 2;
      const seen = !!at && !under && y > bh && y < h - 4 && at.x > -40 && at.x < w + 40;
      b.style.visibility = seen ? '' : 'hidden';
      b.style.transform = `translate(${(x - bw / 2).toFixed(1)}px, ${(y - bh).toFixed(1)}px)`;
      if (seen) taken.push({ x, y, w: bw, h: bh });
    }
  };

  const label = (): void => {
    for (const id of buildingsOf(career)) {
      let b = tags.get(id);
      if (!b) { b = btn(root, '', 'fv-tag', () => pick(id)); tags.set(id, b); }
      const level = buildingLevel(career, id), work = career.myTeam?.works?.find((w) => w.department === id);
      b.textContent = '';
      el('span', '', b, BUILDING_NAME[id]);
      if (level > 0) pips(b, level, MAX_FACILITY_LEVEL);
      b.classList.toggle('on', id === chosen);
      b.classList.toggle('busy', !!work);
      b.setAttribute('aria-label', BUILDING_NAME[id] + (level > 0 ? ', level ' + level : ', not built yet') + (work ? ', being made larger' : ''));
    }
  };

  // The picture is a luxury: a refused graphics context leaves the page as it is without one.
  const start = (): boolean => {
    if (stage) return true;
    if (dead) return false;
    try {
      stage = new FactoryStage({
        model: modelOf(career), mark: career.myTeam!.liveryMark, quality, evening: evening!,
        still: matchMedia('(prefers-reduced-motion: reduce)').matches,
        onPick: (id) => pick(id), onFrame: place,
      });
      stage.mount(root);
      return true;
    } catch (err) {
      console.warn('No picture of the factory on this device.', err);
      dead = true;
      return false;
    }
  };

  return {
    mount(host, onPick, withLamp) {
      pick = onPick;
      lamp.hidden = !withLamp;
      root.classList.toggle('work', withLamp);
      if (root.parentElement !== host) host.insertBefore(root, host.firstChild);
      const ok = start();
      host.hidden = !ok;
      if (ok) { label(); place(); }
      return ok;
    },
    refresh() { stage?.show(modelOf(career)); label(); place(); },
    select(id) { chosen = id; stage?.focus(id); label(); place(); },
    dispose() { stage?.dispose(); stage = null; dead = true; root.remove(); },
  };
}
