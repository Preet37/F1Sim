import type { CarEntry } from '../race/CarEntry';
import { firstNameKey, surnameKey } from './names';
import { fill, type Fill, type Fills } from './phrases';

/** The two commentators, by the voice they have, and the man on the pit wall. */
export const BOOTH_NAMES = { lead: 'Miles Renshaw', colour: 'Dex Calloway' } as const;
export const ENGINEER_NAME = 'Owen Calder';

/**
 * What a driver is called out loud.
 *
 * By surname, when somebody recorded it. Otherwise by the number on the car, which is what
 * a commentator does with a name they cannot find on the sheet.
 */
let byNumber = -1;

/** The player would rather be a number than have their name said wrong. -1 for nobody. */
export function callByNumber(carIndex: number): void { byNumber = carIndex; }

export function whoFill(car: Pick<CarEntry, 'driver' | 'index'>): Fill {
  const number = fill.car(car.driver.raceNumber);
  if (car.index === byNumber) return number;
  const key = surnameKey(car.driver.lastName);
  return { key: key ?? 'typed', show: car.driver.lastName, chain: number.chain };
}

/** The engineer uses the first name, and leaves it out when nobody recorded it. */
export function meFill(firstName: string): Fills {
  const key = firstNameKey(firstName);
  return firstName.trim() ? { me: { key: key ?? 'typed', show: firstName.trim() } } : {};
}
