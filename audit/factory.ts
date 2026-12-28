import { FactoryStage } from '../src/render/factory/FactoryStage';
import type { FactoryModel } from '../src/render/factory/Site';

/**
 * The factory by itself, for photographs of it.
 * /audit/factory.html?level=3&evening=1&focus=aero&works=aero&quality=low
 */
const q = new URLSearchParams(location.search), n = Number(q.get('level') ?? 2);
const each = (q.get('levels') ?? '').split(',').map(Number);
const levels: FactoryModel['levels'] = each.length === 6
  ? { hq: each[0], aero: each[1], chassis: each[2], powertrain: each[3], durability: each[4], crew: each[5] }
  : { hq: n, aero: n, chassis: n, powertrain: n, crew: n, ...(q.has('test') ? { durability: Number(q.get('test')) } : {}) };
const stage = new FactoryStage({
  model: {
    name: q.get('name') ?? 'Northgate Racing', colours: { team: 0x0f4d35, accent: 0xe0a72c, trim: 0xe8e0d0 }, levels,
    staff: Number(q.get('staff') ?? n * 190), works: q.has('works') ? [{ id: q.get('works') as 'aero', done: Number(q.get('done') ?? 0.5) }] : [],
  },
  mark: 3, quality: q.get('quality') === 'low' ? 'low' : 'high', evening: q.has('evening'), still: true,
});
stage.mount(document.getElementById('box')!);
if (q.has('focus')) stage.focus(q.get('focus') as 'aero');
Object.assign(window, { stage });
