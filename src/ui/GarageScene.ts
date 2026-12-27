import './people/people.css';
import { fullName, principalFor } from './people/Cast';
import { personPicture } from './people/Portrait';

/**
 * A team's garage: a lit bay with room in the middle for the real car, and the
 * two people who run it standing either side.
 *
 * The car is not drawn here. The caller puts the game's own three-dimensional
 * one into the gap, so there is only ever one version of it.
 */
export interface GarageSpec {
  teamId: string;
  teamName: string;
  colour: number;
  accent: number;
}

export function buildGarage(parent: HTMLElement, spec: GarageSpec): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'garage';
  wrap.style.setProperty('--team', '#' + spec.colour.toString(16).padStart(6, '0'));
  parent.appendChild(wrap);
  const sign = document.createElement('div');
  sign.className = 'garage-sign';
  sign.textContent = spec.teamName;
  wrap.appendChild(sign);

  const boss = principalFor(spec.teamId);
  const stand = (side: string, id: string, name: string, role: string): void => {
    const who = document.createElement('div');
    who.className = 'garage-who ' + side;
    const art = document.createElement('div');
    art.className = 'garage-art';
    art.appendChild(personPicture(id, { suit: spec.colour, accent: spec.accent }));
    const tag = document.createElement('div');
    tag.className = 'garage-name';
    const b = document.createElement('b');
    b.textContent = name;
    tag.append(b, role);
    who.append(art, tag);
    wrap.appendChild(who);
  };
  stand('left', 'principal:' + spec.teamId, fullName(boss), 'Team principal');
  return wrap;
}
