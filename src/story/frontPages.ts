import type { StorySave } from './contracts';
import { needOf, pointsFor, racePlaceFrom } from './season';
import type { Flag } from './types';

/**
 * The front page of Hanne's paper after every chapter.
 *
 * It says what this player did: a headline, three short pieces, a photograph
 * and one line for where the team stands. Hanne was there, so a page only knows
 * what somebody with a notebook could have seen or been told. What was said with
 * the door shut is not in it.
 *
 * Every chapter has a page for each way it can go. The first page that fits is
 * printed, and the first of the pieces that fits in each of its three places.
 * Words in {braces} are filled in from the save. This is only read, never spoken.
 */

interface Only { has?: Flag | Flag[]; not?: Flag | Flag[]; /** From this place to that one. */ place?: [number, number]; out?: true }
interface Piece extends Only { text: string }
export interface Page extends Only { headline: string; pieces: [Slot, Slot, Slot] }
type Slot = string | readonly Piece[];
/** `aside` is another story on the same page, whatever happened on the track. */
export interface Paper { day: string; photo: string; caption: string; aside?: Aside; pages: readonly Page[] }
interface Aside { headline: string; text: string }

/** What is on the page in front of the player. */
export interface FrontPage { day: string; headline: string; pieces: string[]; photo: string; caption: string; aside?: Aside; foot: string }

export const PAPER_NAME = 'The Long Run';

const RORY: Slot = [
  { has: 'said-sunday', out: true, text: 'On Thursday we asked who used to win when they were children. "Ask me on Sunday," said number nineteen. We thought it better not to.' },
  { has: ['said-sunday', 'three-held'], text: 'On Thursday we asked who used to win when they were children. "Ask me on Sunday," said number nineteen. So we did.' },
  { has: 'said-sunday', text: 'On Thursday we asked who used to win when they were children. "Ask me on Sunday," said number nineteen. On Sunday it was Rory.' },
  { has: 'said-tyres', text: 'On Thursday we asked who used to win when they were children. "He did. His tyres were newer," said number nineteen. They were newer on Sunday as well.' },
  { has: 'said-rain', text: 'On Thursday we asked who used to win when they were children. "I did. When it rained," said number nineteen. It did not rain on Sunday.' },
  { text: 'They have raced each other since they were children, and neither of them will say who won more.' },
];

const IVAN = 'Ivan Petrov hit the wall in the rain and broke his collarbone. He is out for the season. He would like it known that he has another one.';

const JOBS: Slot = [
  { has: 'gave-ruth-time', text: 'We knew this on Sunday. Number nineteen asked us to let Ruth Kestrel tell her people first, so we waited until Wednesday night.' },
  { has: 'print-it', text: 'On Sunday we told number nineteen what we were going to write. "Then print it," said number nineteen. Here it is.' },
  { text: 'We asked Ruth Kestrel if it was true. It is true.' },
];
const NINTH = 'If Kestrel finish the season ninth, the team will close. Sixty-one people work there.';

const CAME: Slot = [
  { has: 'gave-ruth-time', text: 'All sixty-one people at Kestrel knew by then that eighth place is the only way to keep their jobs. They all came to work. There were doughnuts.' },
  { text: 'Everybody at Kestrel had read that they need eighth place to keep their jobs. Ruth Kestrel offered to drive people to the airport. One of them asked for a ten millimetre socket.' },
];

const TRACK = 'Walt Hargreaves runs the kart track where number nineteen and Rory Whitfield both learned. The land has been sold for warehouses. He is painting the gate.';

export const PAPERS: readonly Paper[] = [
  {
    day: 'Silverstone. Monday',
    photo: 'one', caption: 'Ruth Kestrel, who owns the team. She had been waiting for a cup of tea.',
    pages: [
      { has: 'one-out', headline: 'Reserve borrows car. Crane returns it.', pieces: [
        'Niall O\'Shea fell off a bicycle in the car park, forty minutes before the race. He was doing about four miles an hour.',
        'Kestrel gave his seat to their reserve, who had never started a race and was making the tea.',
        'Number nineteen started last and did not get to the end. A man with a crane brought back the car. He is not down to drive in Austria.' ] },
      // Late is not the same as broken: there was no crane.
      { out: true, headline: 'Reserve brings the car back late', pieces: [
        'Niall O\'Shea fell off a bicycle in the car park, forty minutes before the race. He was doing about four miles an hour.',
        'Kestrel gave his seat to their reserve, who had never started a race and was making the tea.',
        'Number nineteen started last, and did not make it home before the race was over. Nobody had told the kettle.' ] },
      { place: [1, 16], headline: 'Reserve puts down the tea and gains {gained} places', pieces: [
        'Niall O\'Shea fell off a bicycle in the car park, forty minutes before the race. He was doing about four miles an hour.',
        'Kestrel gave his seat to their reserve, who had never started a race and was making the tea.',
        [{ has: 'tea', text: 'Number nineteen started last and finished {place}. Ruth Kestrel finished the tea.' },
          { text: 'Number nineteen started last and finished {place}. The tea had to look after itself.' }] ] },
      { headline: 'Reserve brings the car back', pieces: [
        'Niall O\'Shea fell off a bicycle in the car park, forty minutes before the race. He was doing about four miles an hour.',
        'Kestrel gave his seat to their reserve, who had never started a race and was making the tea.',
        [{ place: [20, 20], text: 'Number nineteen started last and finished last, and came back with all four wheels. That is more than can be said for the bicycle.' },
          { text: 'Number nineteen started last, finished {place}, and came back with all four wheels. That is more than can be said for the bicycle.' }] ] },
    ],
  },
  {
    day: 'Austria. Monday',
    photo: 'two', caption: 'Ivan Petrov has driven for ten years. In this sport, he says, that is a ghost.',
    pages: [
      { out: true, headline: 'One point, and nobody there to collect it', pieces: [
        'Number nineteen was tenth in Austria with five laps left. Tenth is worth one point.',
        'The car did not get to the end, and somebody else has the point.',
        'It was the second race of a career that began when another man fell off a bicycle.' ] },
      { has: 'passed-ivan', place: [1, 10], headline: 'Hold position, said Kestrel. One of them did.', pieces: [
        'Close to the end in Austria, Kestrel told both of their drivers to stay in the order that they were in.',
        'Number nineteen went past Ivan Petrov and finished {place}, which is worth {points}.',
        'Petrov says that it was a good pass. He says that he would have done it.' ] },
      { has: 'passed-ivan', headline: 'Kestrel beat Kestrel, for no points', pieces: [
        'Close to the end in Austria, Kestrel told both of their drivers to stay in the order that they were in.',
        'Number nineteen went past Ivan Petrov and finished {place}. The points stop at tenth.',
        'Petrov says that it was a good pass. He says that he would have done it.' ] },
      { has: 'held-ivan', place: [1, 10], headline: 'Quicker Kestrel stays behind slower Kestrel, on purpose', pieces: [
        'Number nineteen had five laps, more speed than Ivan Petrov, and an order to stay behind him.',
        'Number nineteen stayed behind him, and finished {place}. That is worth {points}.',
        'Petrov has said thank you. He would not tell us what for.' ] },
      { has: 'held-ivan', headline: 'Kestrel keep their order and lose their points', pieces: [
        'Number nineteen had five laps, more speed than Ivan Petrov, and an order to stay behind him.',
        'Number nineteen stayed behind him. The people behind number nineteen had no such order.',
        'Tenth was worth a point, and number nineteen finished {place}. Petrov has said thank you.' ] },
      { headline: 'One Kestrel gets home from Austria', pieces: [
        'With five laps left in Austria, Kestrel had two cars, one behind the other.',
        'Ivan Petrov did not get to the end. Number nineteen did, and finished {place}.',
        'Nobody had to be told to hold position after that.' ] },
    ],
  },
  {
    day: 'Monaco. Monday',
    photo: 'three', caption: 'Rory Whitfield, on Thursday. He says that he meant it nicely.',
    aside: { headline: 'The man with the mug', text: 'When number nineteen was eleven, nineteen letters went out, to every racing team in the book. Walt Hargreaves, who runs the kart track, paid for the stamps. Three teams answered. All of them said no. Kestrel say that the number on the car is not about that. It was the last one in the box.' },
    pages: [
      { out: true, headline: 'Five laps too many in Monaco', pieces: [
        'Number nineteen was eighth with five laps left, on tyres that were forty laps old. Rory Whitfield was right behind, on new ones.',
        'The car did not get to the flag. It had been a very good fight until then.',
        RORY ] },
      { has: 'three-held', headline: 'New tyres stuck behind old tyres in Monaco', pieces: [
        'Rory Whitfield had new tyres and five laps. The road in Monaco is nine and a half metres wide, and number nineteen was in all of them, and finished {place}.',
        'They grew up at the same kart track. One came in a van with his name on it. The other came in a van that smelled of chips.',
        RORY ] },
      { headline: 'Old friend, new tyres', pieces: [
        'Number nineteen had tyres that were forty laps old, and Rory Whitfield behind on new ones. There were five laps left, and Rory did not need all of them.',
        'Number nineteen finished {place}. They grew up at the same kart track. One came in a van with his name on it, and the other in a van that smelled of chips.',
        RORY ] },
    ],
  },
  {
    day: 'Spa. Monday',
    photo: 'four', caption: 'Walt Hargreaves, who ran a kart track before he ran the weather. There were biscuits.',
    pages: [
      { out: true, headline: 'Spa keeps both Kestrels', pieces: [
        'Kestrel have a satellite, and it said dry until the end. Walt Hargreaves has a knee, and it said twenty to four. It rained.',
        'Number nineteen was ninth with four laps left, and did not get to the flag.',
        IVAN ] },
      { has: ['four-good', 'four-early'], headline: 'Knee beats satellite', pieces: [
        'Kestrel have a satellite, and it said dry until the end. Walt Hargreaves has a knee, and it said twenty to four. It rained.',
        [{ has: 'knee', text: 'Number nineteen had said, "I am with the knee." Number nineteen changed tyres before the car in front did, and finished {place}.' },
          { text: 'Number nineteen changed tyres before the car in front did, and finished {place}.' }],
        IVAN ] },
      { has: 'four-good', headline: 'Kestrel finish {place} in rain that was not coming', pieces: [
        'Kestrel have a satellite, and it said dry until the end. Walt Hargreaves has a knee, and it said twenty to four.',
        'Number nineteen began the last four laps ninth, on the wrong tyres for a wet road, and ended them {place}.',
        IVAN ] },
      { has: 'four-early', headline: 'Right tyres, right time, {place}', pieces: [
        'Kestrel have a satellite, and it said dry until the end. Walt Hargreaves has a knee, and it said twenty to four. It rained.',
        'Number nineteen changed tyres before the car in front did, and still finished {place}. Being right is not always worth points.',
        IVAN ] },
      { headline: 'It rained. A man had said so.', pieces: [
        'Kestrel have a satellite, and it said dry until the end. Walt Hargreaves has a knee, and it said twenty to four.',
        'Number nineteen finished {place}. Mr Hargreaves had been standing on the pit wall for some time, pointing at a cloud.',
        IVAN ] },
    ],
  },
  {
    day: 'Monza. Thursday',
    photo: 'five', caption: 'Dominic Vale, who looks after people, at Monza. He asked us to get his shoes in.',
    pages: [
      { out: true, headline: 'Nothing from Monza, and three races to save sixty-one jobs', pieces: [
        NINTH,
        'Number nineteen was seventh at Monza with four laps left, and did not get to the flag.',
        JOBS ] },
      { has: 'five-podium', place: [1, 1], headline: 'Kestrel win at Monza, and may still close', pieces: [
        NINTH,
        'Number nineteen was seventh with four laps left, and won. Kestrel have a cabinet for trophies. It is full of printer paper.',
        JOBS ] },
      { has: 'five-podium', headline: 'Kestrel win a trophy, and may lose the shelf', pieces: [
        NINTH,
        'Number nineteen was seventh at Monza with four laps left, and finished {place}. Kestrel have a cabinet for trophies. It is full of printer paper.',
        JOBS ] },
      { has: 'five-good', headline: 'Kestrel in the top five at Monza, and they may not get another go', pieces: [
        NINTH,
        [{ has: 'five-beat-rory', text: 'Number nineteen was seventh at Monza with four laps left, and finished {place}, in front of Rory Whitfield. At Monza, people notice.' },
          { text: 'Number nineteen was seventh at Monza with four laps left, and finished {place}. At Monza, people notice.' }],
        JOBS ] },
      { headline: 'Sixty-one jobs, and three races left', pieces: [
        NINTH,
        [{ has: 'five-beat-rory', text: 'Number nineteen finished {place} at Monza, in front of Rory Whitfield. It was a good try. Kestrel have had a lot of those.' },
          { text: 'Number nineteen was seventh at Monza with four laps left, and finished {place}. It was a good try. Kestrel have had a lot of those.' }],
        JOBS ] },
    ],
  },
  {
    day: 'Suzuka. Monday',
    photo: 'six', caption: 'Owen Calder and number nineteen in the Kestrel garage. Everybody else was looking for a socket.',
    pages: [
      { out: true, headline: 'The engine stops at Suzuka. The season does not.', pieces: [
        CAME,
        'Number nineteen was seventh with five laps left when the engine began to fail. The car did not get home.',
        'Owen Calder says that there is a hole in the engine that you could post a letter through. He says that nobody could have done any more.' ] },
      { place: [1, 8], headline: 'An engine with a hole in it finishes {place}', pieces: [
        CAME,
        'Number nineteen had five laps left when the engine began to fail. Owen Calder talked the car home on the radio. Some of it was about a train.',
        'That is worth {points}. The hole is big enough to post a letter through.' ] },
      { place: [9, 10], headline: 'Kestrel lose an engine and keep {points}', pieces: [
        CAME,
        'Number nineteen had five laps left when the engine began to fail. Owen Calder talked the car home on the radio. Some of it was about a train.',
        'The car finished {place}. There is a hole in the engine that you could post a letter through.' ] },
      { headline: 'Broken engine gets home, too late for the points', pieces: [
        CAME,
        'Number nineteen had five laps left when the engine began to fail. Owen Calder talked the car home on the radio, and it finished {place}.',
        'The points stop at tenth. There is a hole in the engine that you could post a letter through.' ] },
    ],
  },
  {
    day: 'Bahrain. Monday',
    photo: 'seven', caption: 'A box from the kart track. Mr Hargreaves is clearing out. He would not tell us what is in it.',
    pages: [
      { out: true, headline: 'One lap, and it did not count', pieces: [
        'Number nineteen had one set of new tyres and one lap to use them in. No time was written down.',
        'Kestrel started at the back and did not score.',
        TRACK ] },
      { place: [1, 6], headline: 'Kestrel start {place}. The clock has been checked.', pieces: [
        'Number nineteen had one set of new tyres and one lap to use them in, and put the car {place} on the grid.',
        'A race is longer than a lap. Kestrel finished it {race}, which is worth {racepoints}.',
        TRACK ] },
      { place: [7, 10], headline: 'Kestrel find half a second in the desert', pieces: [
        'Number nineteen had one set of new tyres and one lap to use them in, and put the car {place} on the grid.',
        [{ place: [10, 10], text: 'Kestrel finished the race {race}. The points stop at tenth. The half second does not carry over.' },
          { text: 'Kestrel finished the race {race}, which is worth {racepoints}.' }],
        TRACK ] },
      { headline: 'It looked quick. The clock disagreed.', pieces: [
        'Number nineteen had one set of new tyres and one lap to use them in, and put the car {place} on the grid.',
        'Kestrel finished the race {race}. The points stop at tenth.',
        TRACK ] },
    ],
  },
  {
    day: 'The first Sunday of the winter',
    photo: 'eight', caption: 'A letter, at the kart track. They are answered now, even if it is no.',
    pages: [
      { has: ['saved', 'left'], headline: 'There is a Kestrel next year. Nineteen is moving on.', pieces: [
        'Number nineteen finished {place} in Jeddah, and Kestrel finished the season eighth. Ruth Kestrel did the sum four times.',
        'Then all sixty-one of them went to a kart track, charged two thousand people at the gate, and made enough to buy the land. There will be no warehouses.',
        'Number nineteen is leaving, and Rory Whitfield has the seat. Owen Calder says that he will write. He has been told to check the name.' ] },
      { has: 'saved', headline: 'There is a Kestrel next year', pieces: [
        'Number nineteen finished {place} in Jeddah, and Kestrel finished the season eighth. Ruth Kestrel did the sum four times.',
        'Then all sixty-one of them went to a kart track, charged two thousand people at the gate, and made enough to buy the land. There will be no warehouses.',
        'Number nineteen is staying. We asked why. "Somebody has to finish the tea."' ] },
      { headline: 'Ruth Kestrel sells team, buys field', pieces: [
        [{ out: true, text: 'Number nineteen did not get to the flag in Jeddah, and Kestrel finished the season ninth. The team is closed.' },
          { text: 'Number nineteen finished {place} in Jeddah, and Kestrel finished the season ninth. The team is closed.' }],
        'Ruth Kestrel has sold the name, the lorries and the wind tunnel, and bought a kart track. There will be no warehouses.',
        'She asked Walt Hargreaves if he needed any staff. He asked how many. She said, "Sixty-one."' ] },
    ],
  },
];

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const PLACES = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth',
  'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
const count = (n: number): string => WORDS[n] ?? String(n);
const points = (n: number): string => count(n) + (n === 1 ? ' point' : ' points');
const big = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const list = (x?: Flag | Flag[]): Flag[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

/** Whether something is true of this story and the place this chapter ended in. */
export function fits(o: Only, save: StorySave, place: number | null): boolean {
  return list(o.has).every((f) => save.flags.includes(f)) && !list(o.not).some((f) => save.flags.includes(f))
    && (!o.out || place === null) && (!o.place || (place !== null && place >= o.place[0] && place <= o.place[1]));
}

/** Where the team stands, in one line. `save` is the story as it was when the chapter had ended. */
function standing(chapter: number, save: StorySave): string {
  const { gap } = save;
  if (chapter === PAPERS.length - 1) {
    return save.flags.includes('saved') ? 'The final table: Kestrel are eighth.' : 'The final table: Kestrel are ninth. All sixty-one of them have work.';
  }
  const where = gap > 0 ? `Kestrel are ninth, ${points(gap)} behind Lumen.`
    : gap === 0 ? 'Kestrel are level on points with Lumen, in eighth.' : `Kestrel are eighth, ${points(-gap)} ahead of Lumen.`;
  const left = PAPERS.length - 1 - chapter;
  return left > 1 ? `${where} There are ${count(left)} races left.` : `${where} There is one race left. ${PLACES[needOf(save)].replace(/^./, (c) => c.toUpperCase())} or better in it ${gap < 0 ? 'keeps' : 'puts'} them there.`;
}

/** The page for a chapter that is over. */
/**
 * The paper uses names. The driver has a whole one the first time, the last one
 * where the story comes back to them, and is number nineteen in between.
 */
function named(pieces: string[], name: { firstName: string; lastName: string } | undefined): string[] {
  if (!name) return pieces;
  let known = false;
  return pieces.map((p) => p.replace(/\b[Nn]umber nineteen\b/, () => {
    const say = known ? name.lastName : name.firstName + ' ' + name.lastName;
    known = true;
    return say;
  }));
}

export function frontPage(chapter: number, save: StorySave, name?: { firstName: string; lastName: string }): FrontPage {
  const paper = PAPERS[chapter], place = save.places[chapter] ?? null;
  const page = paper.pages.find((p) => fits(p, save, place)) ?? paper.pages[paper.pages.length - 1];
  const race = place === null ? null : racePlaceFrom(place);
  const words: Record<string, string> = {
    place: place === null ? 'nowhere' : PLACES[place] ?? String(place),
    gained: place === null ? 'no' : count(20 - place),
    points: points(pointsFor(place)),
    race: race === null ? 'nowhere' : PLACES[race], racepoints: points(pointsFor(race)),
  };
  const fill = (t: string): string => t.replace(/\{(\w+)\}/g, (_, k: string) => words[k]);
  const say = (s: Slot): string => fill(typeof s === 'string' ? s : (s.find((p) => fits(p, save, place)) ?? s[s.length - 1]).text);
  return {
    day: paper.day, headline: big(fill(page.headline)), pieces: named(page.pieces.map(say), name),
    photo: 'assets/story/cards/' + paper.photo + '.webp', caption: paper.caption,
    aside: paper.aside && { ...paper.aside, text: named([paper.aside.text], name)[0] }, foot: standing(chapter, save),
  };
}
