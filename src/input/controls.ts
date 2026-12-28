import { describeAxis, describeButton, type ButtonAction, type GamepadProfile } from './GamepadProfile';

export type ControlList = readonly (readonly [keys: string, does: string])[];

/**
 * Every key the game listens to, in the order somebody learning it needs them.
 * The settings page and the card in the car both print this list.
 */
export const KEYBOARD: ControlList = [
  ['↑ / W', 'Accelerate'],
  ['↓ / S / B / Space', 'Brake'],
  ['← → / A D', 'Steer'],
  ['↓ when stopped', 'Reverse'],
  ['Shift', 'DRS, when it is available'],
  ['E', 'Battery: charge, balanced, attack, full power'],
  ['Q (hold)', 'Full battery power'],
  ['L', 'Come into the pits, or wave it off'],
  ['T · F · Enter', 'Pit stop: next tyre, front wing, confirm'],
  ['Y · N', 'Answer your engineer'],
  ['X', 'Ask your engineer how the race is going'],
  ['C', 'Change camera'],
  ['V (hold)', 'Look back'],
  ['R', 'Racing line on or off'],
  ['G', 'Gears: automatic or manual'],
  ['1 to 8', 'Pick a gear yourself'],
  ['U · I', 'Brakes: more rear, more front'],
  ['Backspace', 'Put the car back on the track'],
  ['P / Esc', 'Pause'],
  ['M', 'Sound off or on'],
  ['H', 'Show this list'],
];

/** The same card for a pad or a wheel, with the buttons it really uses. */
export function padControls(p: GamepadProfile): ControlList {
  const b = (...actions: ButtonAction[]): string => actions.map((a) => describeButton(p.buttons[a], p)).join(' · ');
  return ([
    [describeAxis(p.axes.throttle, p), 'Accelerate'],
    [describeAxis(p.axes.brake, p), 'Brake. Hold it once stopped to reverse'],
    [describeAxis(p.axes.steer, p), 'Steer'],
    [b('reverse'), 'Reverse, when stopped'],
    [b('drs'), 'DRS, when it is available'],
    [b('ers'), 'Battery: charge, balanced, attack, full power'],
    [b('overtake'), 'Full battery power (hold)'],
    [b('pit'), 'Come into the pits, or wave it off'],
    [b('pitTyre', 'pitRepair', 'pitConfirm'), 'Pit stop: next tyre, front wing, confirm'],
    [b('pitConfirm', 'pitRepair'), 'Answer your engineer: yes, no'],
    [b('pitConfirm'), 'Ask your engineer how it is going, when no question is up'],
    [b('camera'), 'Change camera'],
    [b('lookBack'), 'Look back (hold)'],
    [b('autoGears'), 'Gears: automatic or manual'],
    [b('shiftDown', 'shiftUp'), 'Gear down, gear up'],
    [b('pause'), 'Pause'],
  ] as const).filter(([keys]) => !keys.includes('Not set'));
}

/** And for a phone, where most of it is written on the buttons. */
export function touchControls(tilt: boolean): ControlList {
  return [
    tilt ? ['Turn the phone', 'Steer, like a steering wheel. Level is straight ahead']
      : ['Left thumb', 'Slide it, anywhere on the left, to steer'],
    ['Throttle', tilt ? 'Accelerate, under your right thumb' : 'Accelerate, in the right corner'],
    ['Brake', tilt ? 'Brake, under your left thumb' : 'Brake, beside the throttle'],
    ['Brake (hold)', 'Reverse, once the car has stopped'],
    ['DRS', 'Opens the rear wing when it lights up'],
    ['Battery', 'How hard the electric motor pushes'],
    ['Pit', 'Come in for tyres'],
    ['Menu', 'Pause, driving help and settings'],
  ];
}
