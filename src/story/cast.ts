import type { CastId } from './types';

/** Who is in the story. All of them are made up. */
export interface CastMember {
  name: string;
  role: string;
  /** For the people tool: who to build. */
  look: string;
  /** For the voice tool: what kind of voice. */
  voice: string;
}

export const CAST: Record<CastId, CastMember> = {
  you: {
    name: 'You', role: 'Reserve driver',
    look: 'The player: race suit in Kestrel navy and ice blue, and the helmet they designed. Never a face.',
    voice: 'Twenty-two. Quick, a bit nervous, funny when nervous. One recording as a man and one as a woman.',
  },
  owen: {
    name: 'Owen Calder', role: 'Your race engineer',
    look: 'Thirty-seven, Welsh, lean, tired eyes, short dark hair going grey, stubble, team shirt, headset round the neck.',
    voice: 'A man. Low, dry, calm, close to the microphone. He says the kind thing as if it were a tyre pressure.',
  },
  ruth: {
    name: 'Ruth Kestrel', role: 'Owns Kestrel',
    look: 'Sixty-one, upright, silver hair cut to the jaw, dark navy coat over a team shirt, reading glasses on a cord.',
    voice: 'A woman of sixty. Exact, unhurried, English. Never raises it.',
  },
  ivan: {
    name: 'Ivan Petrov', role: 'Your teammate',
    look: 'Thirty-two, Bulgarian, broad, shaved dark hair, heavy brows, race suit tied at the waist. Later, one arm in a sling.',
    voice: 'A deep, slow, deadpan man.',
  },
  rory: {
    name: 'Rory Whitfield', role: 'Drives for Albion',
    look: 'Twenty-four, English, fair wavy hair, good teeth, race suit in Albion orange.',
    voice: 'A bright, easy young man who has never had to ask twice.',
  },
  walt: {
    name: 'Walt Hargreaves', role: 'Runs your old kart track',
    look: 'Seventy-three, grey hair, weathered face, his one good coat over a striped shirt, a pass round his neck.',
    voice: 'An old man, warm, a little hoarse, takes his time.',
  },
  hanne: {
    name: 'Hanne Lund', role: 'Journalist',
    look: 'Thirty-eight, Danish, blonde hair to the jaw, dark jacket, a notebook.',
    voice: 'A woman, level and curious, speaks as if she is already writing it down.',
  },
  dominic: {
    name: 'Dominic Vale', role: 'Rory\'s manager',
    look: 'Forty-five, dark hair combed back, charcoal suit, no tie, very nice shoes.',
    voice: 'A smooth man. Every sentence sounds like good news.',
  },
};
