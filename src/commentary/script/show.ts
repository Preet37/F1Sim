import { CIRCUIT_NAMES } from '../../audio/said';
import { book, type Scenes } from '../../audio/script/build';

/**
 * What the two commentators say before a race, over pictures of the circuit and the grid.
 *
 * The rules of `race.ts` hold here as well, with one more thing allowed: what the table of
 * this championship says, and where the player finished in it. That is still nothing but
 * racing. Which of these is true today is worked out in `PreRace.ts`, and a line says no
 * more than the key it is under has checked.
 *
 * Most of them have no name in them. A sentence recorded whole sounds better than one with
 * a hole in it, and the names are on the screen.
 */
const hello: Scenes = Object.fromEntries([...CIRCUIT_NAMES].map(([id, name]) => ['show.hello.' + id, [
  [`L excited| Hello everyone, and welcome to ${name}!`],
  [`L lively| It's race day at ${name}! Hello, wherever you are. I'm Miles Renshaw, with Dex Calloway.`],
]]));

export const SHOW = book({
  ...hello,
  'show.dex': [
    ["C lively| Hello Miles. I've been here since six this morning, and I still haven't found a sandwich."],
    ['C lively| Hello everybody. I walked the whole track yesterday. My knees are not talking to me.'],
    ['C lively| Good to be here. I used to be more scared of the crowd than of the first corner.'],
    ["C lively| Hello Miles, hello everybody. I couldn't sleep, and I'm not even driving."],
  ],

  // --- The weather ---------------------------------------------------------------------
  'show.weather.dry': [
    ['L| The road is dry, and so is the sky.', "C| So nobody has an excuse today. That's bad news for about half of them."],
    ["L| The weather is being kind to us. It's dry.", 'C| Good. I only brought the one jacket.'],
  ],
  'show.weather.hot': [
    ["L| It's hot out there, and that road is even hotter.", 'C| You lose a few kilos in that car on a day like this. And the tyres feel it before you do.'],
  ],
  'show.weather.cold': [
    ["L| It's a cold one today.", 'C| Cold tyres, cold brakes, first corner. You drive that one with your eyebrows up.'],
  ],
  'show.weather.night': [
    ['L| The sun is down, and the lights are on.', 'C| You stop noticing them after a lap. What you do notice is that everything feels faster.'],
  ],
  'show.weather.wet': [
    ["L| It's raining, and the road is wet.", "C| You won't see the car in front of you. You'll see a red light, and you'll hope."],
    ['L| The rain is here, and it came early.', 'C| Everything you know about this place, you can forget. It all starts again from nothing.'],
  ],
  'show.weather.damp': [
    ['L| The rain has stopped, but the road is still wet.', "C| That's the hardest kind. It changes every lap, and nobody tells you."],
  ],
  'show.weather.coming': [
    ["L| It's dry now, but there is rain on the radar.", 'C| Then somebody is going to look very clever today. And somebody is going to look very wet.'],
  ],

  // --- The front of the grid --------------------------------------------------------------
  'show.front': [
    ['L lively| On the front row, {who} and {whom}.', 'C| One of them is going to be polite at the first corner. The other one is going to win it.'],
    ['L lively| {who} has the best seat in the house today. First on the grid.', "C| Nothing in front of you but road. It's lovely, and it's terrible."],
  ],
  'show.front.mates': [
    ['L lively| Look at that front row. {who} and {whom}, in the same car.', "C| So the only person you have to beat has everything that you have. That's a long night for the boss."],
  ],
  'show.front.you': [
    ['L excited| And look who is on pole! {who}!', 'C lively| Nobody to follow, and nobody to blame. Go on, then.'],
  ],

  // --- The player, when they are not on pole ---------------------------------------------------
  'show.you.near': [
    ['L| {who} starts {place} today.', "C| That's close enough to win it. One good start is all you need."],
  ],
  'show.you.middle': [
    ['L| {who} starts {place} today.', "C| That's the busiest place there is. Cars in front, cars behind, and everybody wants your piece of road."],
  ],
  'show.you.far': [
    ['L| {who} starts {place}, with a lot of work to do.', "C| Nothing to lose back there. That's when it gets fun."],
  ],

  // --- Why today is worth watching. The most important that is true goes first --------------------
  'show.why.final': [
    ['L excited| This is the last race of the season, and the championship is still open!', "C lively| Somebody is going to remember today for the rest of their life. And so is the one who comes second."],
  ],
  'show.why.last': [
    ["L lively| It's the last race of the season.", "C| Whatever you've been saving, you can use it today. After this there's only winter."],
  ],
  'show.why.debut': [
    ["L lively| And there's somebody new on this grid. It's a first race for {who}.", 'C| I remember mine. I mean, I remember the noise. The rest of it I had to read about.'],
  ],
  'show.why.first': [
    ["L lively| It's the first race of the season! Everybody starts from nothing.", "C| It's the only morning of the year when all of them think they can win it."],
  ],
  'show.why.leading': [
    ['L| {who} comes here leading the championship.', "C| It's a lovely place to be. Everybody looks at you, and you have to pretend that you haven't noticed."],
  ],
  'show.why.close': [
    ['L lively| {who} leads the championship, and {whom} is right behind.', "C| Every point matters when it's that close. You start counting them in your sleep."],
  ],
  'show.why.won': [
    ['L lively| {who} won the last one. Can they do it again?', 'C| The second one is harder. The first time, nobody sees you coming.'],
  ],
  'show.why.stopped': [
    ['L| The last race ended early for {who}.', 'C| You carry that one home with you. The only cure is the next race, and here it is.'],
  ],
  'show.why.home': [
    ['L lively| And this is a home race for {who}.', "C| Your whole family wants a ticket, and you can hear the crowd over the engine. You can't, really. But you think you can."],
  ],
  'show.why.beside': [
    ['L| {who} and {whom} drive for the same team, and today they start side by side.', 'C| The boss has asked them both to be careful. The boss always asks.'],
  ],
  'show.why.short': [
    ["L lively| It's a short race today, so there's no time to wait.", 'C lively| No saving anything. If you see a gap, you go.'],
  ],
  'show.why.long': [
    ["L| It's a long way to the flag today.", "C| Everybody says they'll be patient. Then the lights go out, and they forget."],
  ],
  'show.why.any': [
    ['L lively| A full grid, one first corner, and everybody wants to be there first.', "C| That's why I still get goosebumps. And all I have to do is sit here."],
    ['L| So who is going to win it, Dex?', "C| I have no idea, Miles. That's why I came."],
  ],

  'show.go': [
    ["L excited| The drivers are ready. Let's go racing!"],
    ["L excited| Helmets on, everybody. It's time!"],
    ["L lively| That's enough from us. Over to the drivers!"],
  ],
});

/** The greeting is kept with the circuit, and the rest of it together. */
export const showPack = (key: string): string => (key.startsWith('show.hello.') ? 'at-' + key.slice('show.hello.'.length) : 'show');
