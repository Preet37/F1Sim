/**
 * Every key the game listens to, in the order somebody learning it needs them.
 * The settings page and the card in the car both print this list.
 */
export const KEYBOARD: readonly (readonly [keys: string, does: string])[] = [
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
