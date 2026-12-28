import { book } from '../../audio/script/build';

/**
 * What the two commentators say about what the player said.
 *
 * The rules of `race.ts` hold here as well, and one more: when Miles repeats an answer, it
 * is that answer, word for word. A key with the name of an answer in it is only used after
 * that answer. The others are for any answer of their kind, so they say no more than what
 * is true of all of them.
 *
 * {who} is the player, {whom} the driver it was about.
 */
export const TOLD = book({
  // --- At a quiet moment: a promise ------------------------------------------------
  'told.riv-ahead-count-2': [
    ['L| {who} was asked last time about finishing behind {whom}. The answer was: I know the number. I am going to change it.', "C| So now we all have to count. I've brought a pencil."],
  ],
  'told.riv-behind-next-2': [
    ['L| They asked {who} last time what happens when {whom} wants the same corner. The answer was: I will be in it already.', "C| Two people can say that sentence. I was one of them once. We both walked home."],
  ],
  'told.goal-year-2': [
    ['L| {who} was asked what a good year looks like, and it was a short answer. First.', 'C| One word. I like that. The trouble with one word is that nobody ever forgets it.'],
  ],
  'told.back-easy-2': [
    ['L| {who} had this for the press after the last race. Today was wrong. Come to the next one.', "C| Well, this is the next one, and we came. I put on a clean shirt."],
  ],
  'told.back-first-2': [
    ['L| The press asked {who} for one word last time, and one word is what they got. Next.', 'C| I read that interview twice, and I still had time for lunch.'],
  ],
  'told.back-mock-2': [
    ['L| {who} was asked last time if there was anything to add about {whom}. The answer was: Yes. There is another race.', "C| And here we are, sitting in it."],
  ],
  'told.back-quiet-2': [
    ['L| {who} told the press last time: I will say it on the track. You will hear it from here.', "C| I've taken one side of my headphones off, Miles. I'm ready."],
  ],

  // --- A boast ---------------------------------------------------------------------
  'told.won-led-2': [
    ['L| They asked {who} after the last win if there was a moment when it might have got away. Only when I got bored, was the answer.', 'C| I was never bored in one of these. Hungry, yes. Upside down, twice.'],
  ],
  'told.won-again-2': [
    ["L| They asked {who} after the last win if it's getting easier. For me, yes, was the answer.", 'C| I said that once. A week later I was overtaken by the truck that came to fetch me.'],
  ],
  'told.form-good-2': [
    ['L| {who} was asked last time why things are going so well. I stopped listening to advice, was the answer.', "C| That's very good advice. I wouldn't listen to it."],
  ],
  'told.pod-close-2': [
    ['L| {who} came second last time, and told the press: A missed one. That was mine.', "C| Second is a funny place to stand. It's the best view there is of what you wanted."],
  ],
  'told.step-f2-2': [
    ['L| {who} was asked last time about moving up to Formula Two. I have started looking at flats, was the answer.', 'C| I did that a year too early. I had a flat, a sofa, and nobody to drive for.'],
  ],
  'told.back-again-2': [
    ['L| The press asked {who} last time if they should have been writing things down. Write it bigger this time, was the answer.', "C| So I did. Now there's no room on the page for the race."],
  ],
  'told.boast': [
    ["L| {who} wasn't shy with the press after the last race.", 'C| Good. Shy people give terrible interviews, and I was made to read all of them.'],
    ['L| There was no lack of confidence from {who} in front of the microphones last time.', "C| Confidence is free, Miles. It's the part after it that costs you."],
  ],

  // --- A few words about somebody else -----------------------------------------------
  'told.riv-ahead-2': [
    ["L| {who} was asked last time if it's getting personal with {whom}. It got personal at the second corner, was the answer.", 'C| The second corner! Somebody was in a hurry. I always waited for the third.'],
  ],
  'told.riv-title-2': [
    ['L| They asked {who} last time if the championship goes through {whom}. The answer was: {whom} would like that.', "C| That's a very small sentence, and it has four elbows."],
  ],
  'told.last-few-2': [
    ['L| {who} was asked last time about sleeping, with so few races left. I hope the others are not, was the answer.', "C| I always slept. It was waking up and remembering that I didn't like."],
  ],
  'told.mock': [
    ['L| {who} had a few words last time about the competition.', "C| And the competition can read. That's the trouble with them."],
  ],

  // --- A few words about the team -----------------------------------------------------
  'told.trust-2': [
    ['L| {who} was asked last time if things are cool with the team. It would be warmer if the car was quicker, was the answer.', 'C| I said something like that once. For a month my tea came cold.'],
  ],
  'told.pts-wet-2': [
    ['L| {who} told the press after the last race: We should have been on the other tyre ten laps sooner.', "C| Everybody can tell you the weather when they're wet. I was very good at it."],
  ],
  'told.halfway-2': [
    ['L| They asked {who} last time to give this season a mark. Ask me what I would give the car, was the answer.', "C| Out of ten, I hope. And never say it where the car can hear you."],
  ],
  'told.mate-ahead-2': [
    ['L| {who} was asked last time about losing to {whom} in the same car. It was not quite the same machinery, was the answer.', 'C| It never is. In all my years the good one was always the other one.'],
  ],
  'told.blame': [
    ["L| {who} had something to say about the car and the team after the last race. It wasn't thank you.", "C| You say it to a microphone, and then you have to walk back to the garage. That's the longest walk there is."],
  ],

  // --- At the flag, when it came true ---------------------------------------------------
  'told.flag.ahead': [
    ['L lively| {who} finishes in front of {whom}. After everything that was said last time!', "C| So that's settled, for about a week."],
    ['L lively| {who} talked about {whom} after the last race, and today {who} is the one in front.', "C| You can say it first, or you can do it first. Not many people get to do both."],
  ],
  'told.flag.won': [
    ['L lively| {who} talked like a winner after the last race. And now look.', "C lively| It's only called showing off if you lose."],
    ['L lively| They can print it all again now, what {who} said last time.', 'C lively| Word for word. I would have it framed, and I would hang it in the kitchen.'],
  ],
  'told.flag.good': [
    ['L| {who} had some big words after the last race, and that was a big race to go with them.', 'C| Most people only manage one of the two.'],
  ],
  'told.flag.thanks': [
    ["L| {who} had something to say about the team last time. That result looks like the answer.", "C| Nobody ever says sorry after a day like this. Somebody just makes you a very good cup of tea."],
  ],

  // --- And when it very much did not ----------------------------------------------------
  'told.flag.behind': [
    ['L| {who} had something to say about {whom} last time. Today {whom} is the one in front.', "C| The microphones will be waiting. I'd go out through the kitchen."],
    ['L| And {whom} finishes ahead of {who}. After last time, somebody is going to ask about that.', "C| Somebody always asks. They have it written down, and they've been smiling since the flag."],
  ],
  'told.flag.poor': [
    ["L| {who} had some big words after the last race. This wasn't the race to go with them.", "C| And they don't shrink, that's the trouble with words. You wash them and wash them."],
    ["L| After what {who} said last time, it's a long way past the microphones today.", "C| Walk fast, and hold a phone to your ear. It doesn't have to be switched on."],
  ],
  'told.flag.out': [
    ['L| {who} had plenty to say after the last race, and has no result at all today.', "C| The car always gets the last word. It just doesn't care when."],
  ],
  'told.flag.worse': [
    ["L| {who} had something to say about the team last time, and today won't have helped.", "C| There'll be a meeting. There's always a meeting. Bring your own chair."],
  ],
});
