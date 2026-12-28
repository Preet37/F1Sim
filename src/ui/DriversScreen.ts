import './career.css';
import { hex, nationOf } from '../career/Identity';
import type { CareerRecord, CareerSummary, DriverProfile } from '../profile/ProfileStore';
import { nationPlateSvg } from './DriverPortrait';
import { button, el, recordCells } from './frontendKit';
import { driverPicture } from './people/Portrait';
import { framed } from './profileKit';

/**
 * The drivers on this device.
 *
 * There is no account and no server, so there is nothing to sign out of. What is
 * real is offered: play as somebody else, change them, or delete them. Every
 * card shows the driver in their own helmet, with the careers they have run.
 */

export interface DriverRow {
  profile: DriverProfile;
  record: CareerRecord;
  active: boolean;
}

export interface DriversScreenSpec {
  drivers: DriverRow[];
  /** How a tier id reads. Supplied so this module needs no career import. */
  tierName: (tier: string) => string;
  onPlayAs: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onCreate: () => void;
  /** Opens a specific career belonging to a specific driver. */
  onOpenCareer: (profileId: string, careerId: string) => void;
  /** True when nothing written here survives a reload. */
  ephemeral: boolean;
}

/** What somebody wears when they are not under contract to anybody. */
const PLAIN = { suit: 0x2f3742, accent: 0xdfe3e8 };

export function buildDriversScreen(root: HTMLElement, spec: DriversScreenSpec): void {
  const note = el('p', 'who-note', root);
  el('b', '', note, 'There is no account, and nothing here leaves this device. ');
  note.append(spec.ephemeral
    ? 'This browser is also blocking storage, so a driver made now will be gone when the tab closes.'
    : 'Drivers and their careers are kept in this browser. Deleting one deletes their careers too.');

  const rack = el('div', 'who-rack', root);
  for (const row of spec.drivers) driverCard(rack, row, spec);

  const add = button('drv-new who-new', rack, spec.onCreate);
  el('b', '', add, 'New driver');
  el('span', '', add, 'Another name, another helmet, and careers of their own.');
}

function driverCard(rack: HTMLElement, row: DriverRow, spec: DriversScreenSpec): void {
  const p = row.profile;
  const card = el('section', 'who-card' + (row.active ? ' on' : ''), rack);
  card.style.setProperty('--card-me', hex(p.helmet.base));
  const top = el('div', 'who-top', card);
  el('div', 'who-art', top).appendChild(framed(driverPicture(p.helmet, { ...PLAIN, number: p.raceNumber, pose: 'arms', face: p.face })));
  const id = el('div', 'who-id', top);
  if (row.active) el('div', 'who-now', id, 'Playing now');
  el('h2', 'who-name', id, p.firstName + ' ' + p.lastName);
  const nat = el('div', 'who-nat', id);
  nat.appendChild(nationPlateSvg(p.nationality));
  el('span', '', nat, `${nationOf(p.nationality).name}, number ${p.raceNumber}`);

  const stats = el('div', 'who-stats', card);
  for (const cell of recordCells(row.record)) {
    const s = el('div', cell.none ? 'none' : '', stats);
    el('b', '', s, cell.value);
    el('span', '', s, cell.label);
  }

  // Every career they have run can be opened from here, not only the last one.
  if (p.careers.length > 0) {
    const list = el('div', 'who-careers', card);
    for (const c of p.careers) careerRow(list, c, spec.tierName, () => spec.onOpenCareer(p.id, c.id));
  }

  const actions = el('div', 'who-actions', card);
  if (!row.active) {
    button('btn primary', actions, () => spec.onPlayAs(p.id)).textContent = 'Play as ' + p.firstName;
  }
  button('btn ghost', actions, () => spec.onEdit(p.id)).textContent = 'Edit driver';
  button('btn danger', actions, () => spec.onDelete(p.id)).textContent = 'Delete';
}

function careerRow(
  parent: HTMLElement, c: CareerSummary, tierName: (t: string) => string, onOpen: () => void,
): void {
  const b = button('who-career', parent, onOpen);
  el('b', '', b, tierName(c.tier));
  el('span', '', b, `${c.seasonYear}, race ${c.round + 1}`);
  el('span', 'end', b, c.record.wins > 0
    ? c.record.wins + (c.record.wins === 1 ? ' win' : ' wins')
    : c.record.starts + (c.record.starts === 1 ? ' race' : ' races'));
}
