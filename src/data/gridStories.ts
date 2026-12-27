/**
 * Who the ten invented teams and their twenty invented drivers are.
 *
 * Every name in `teams.ts` is made up, which is what allows this file to exist:
 * a career runs on real names, and nobody here may guess at a real person's
 * character. Keep the two apart.
 *
 * What is said has to be true on the track. A driver described as good in the
 * rain has the wet skill to prove it, and a team that breaks down does.
 */

export interface TeamStory {
  /** What they are like, in two sentences at most. */
  about: string;
  /** What the principal says. */
  quote: string;
}

export const TEAM_STORIES: Record<string, TeamStory> = {
  apex: {
    about: 'The fastest car in the field, and they know it. Everything in the building is blue, including the fruit bowl.',
    quote: 'Second place is a very good view of somebody else\'s party.',
  },
  meridian: {
    about: 'They win by being early, tidy and slightly dull, and they are proud of all three.',
    quote: 'We made a plan. Then we followed it. People keep asking what the trick is.',
  },
  albion: {
    about: 'Two quick drivers, neither of them twenty-five yet. Broken front wings now have their own department.',
    quote: 'I love them both. I have asked them to love each other, or at least to use the mirrors.',
  },
  'scuderia-rosso': {
    about: 'The most powerful engine there is and the loudest fans. Both are hard on the tyres.',
    quote: 'If we win, the town rings the bells. If we lose, the town rings me.',
  },
  aurora: {
    about: 'Exactly in the middle of everything. Never the fastest, seldom in trouble.',
    quote: 'Nobody has our car on a poster. Two people have our accounts on one.',
  },
  vantage: {
    about: 'They arrived with a big purple lorry and bigger promises. The lorry has been excellent.',
    quote: 'We are nearly there. We have been nearly there for two years. I am thinking of having it framed.',
  },
  northstar: {
    about: 'The friendliest garage in the paddock. Everybody gets a coffee, even people from other teams who have come to look at the floor.',
    quote: 'We do not panic. There is a form for it, and nobody has ever got to the end of the form.',
  },
  lumen: {
    about: 'Small, clever and short of money. Most people here have two jobs, and one of them is finding the other one\'s tools.',
    quote: 'We could afford a new floor for the car or a new roof for the factory. Bring a coat.',
  },
  kestrel: {
    about: 'They build their own engines and sell them to two other teams, who then beat them with them.',
    quote: 'It is like lending somebody a ladder and watching them climb on to your roof.',
  },
  brava: {
    about: 'Last by most measures and first by volume. You can hear the strategy meeting from the car park.',
    quote: 'Everybody says we have nothing to lose. I have seen the invoices. We have plenty to lose.',
  },
};

export const DRIVER_STORIES: Record<string, string> = {
  'v-halvorsen': 'The one to beat. Says very little, and most of it is lap times.',
  'm-okonkwo': 'Can make a set of tyres last like a family car. Quick, patient and very hard to dislike.',
  'j-lindqvist': 'Fifteen seasons in. Has raced against some people\'s parents and been polite about it.',
  'a-mbeki': 'Quicker every year, and beginning to notice that the number one driver is thirty-six.',
  'r-whitfield': 'Has never seen a gap that was too small. Is right just often enough to keep going.',
  'k-tanaka': 'First in, last out, and always asking to see somebody else\'s notes.',
  'l-ferraro': 'Brilliant for a whole race on a good day. Brilliant for eleven laps on the others.',
  'd-vasquez': 'The calm one. In this team, somebody has to be.',
  'f-dubois': 'Fourteen seasons, and nobody has ever heard a raised voice on that radio.',
  's-novak': 'Reads the rule book for fun. Has won two arguments with the stewards and mentions both.',
  'p-marchetti': 'Fast, charming and regularly sideways. The mechanics keep a calendar.',
  'e-larsson': 'Quiet in the dry. Just as quiet in the rain, but further up the road.',
  'c-mcallister': 'Not the quickest over one lap. Try getting past on Sunday.',
  'y-alkaabi': 'Two seasons in and already asking the engineers questions they have to go and look up.',
  'g-hoffmann': 'Does an hour of sums after every session, and is nearly always right about the car.',
  'r-santos': 'Every race is a highlight or an apology. Occasionally it is both.',
  'i-petrov': 'Ten seasons and one lucky pair of socks. They have been washed.',
  'n-oshea': 'The youngest here. Still waves back at everybody, which takes most of Thursday.',
  'h-nakamura': 'Knows the car is slow and has decided to take it personally.',
  'l-moreau': 'Learning fast. Mostly from the wall, which marks hard.',
};

export interface DriverPage {
  /** Where they come from and what they are like. */
  about: string[];
  /** Something they would say. */
  quote: string;
  /** Life with the other driver in the garage. */
  mate: string;
  /** How to race them. It has to match the numbers: the AI drives with those. */
  beat: string;
}

export const DRIVER_PAGES: Record<string, DriverPage> = {
  'v-halvorsen': {
    about: [
      'Grew up two hours north of the nearest race track, and learned to drive on a frozen lake, because it was flat and nobody else wanted it.',
      'Gives the shortest press conferences in the paddock. The record is four words. Two of them were "thank you".',
    ],
    quote: 'It was a good lap. There will be another one.',
    mate: 'Okonkwo does the talking for both of them. Neither of them has ever mentioned this arrangement.',
    beat: 'There is no weak spot, only a less strong one: the last few laps on old tyres. Be close enough to use it.',
  },
  'm-okonkwo': {
    about: [
      'The son of a taxi driver who was proud of never having had to replace a tyre early. It turns out that this can be inherited.',
      'Knows the name of everybody in the factory, and most of their children. Has finished second to the car next door more often than anybody would like to count.',
    ],
    quote: 'Hurry up slowly. My father says it in traffic, and I say it in the last stint.',
    mate: 'Has beaten Halvorsen often enough to know that it is possible, and not often enough to sleep well.',
    beat: 'Attack early. By the end of a stint there is more tyre left on that car than on yours.',
  },
  'j-lindqvist': {
    about: [
      'Thirty-six years old, and still the best on the grid at nearly everything except being in a hurry. Was already racing here when some of the others were being driven to kart tracks by their mothers.',
      'Keeps a paper notebook for every circuit. Three teams have offered to buy them.',
    ],
    quote: 'I am not getting slower. The corners are getting closer together.',
    mate: 'Shows Mbeki everything. When people ask why, the answer is that somebody once did not.',
    beat: 'You will be given room and nothing else. Get alongside early, and hope that it does not rain.',
  },
  'a-mbeki': {
    about: [
      'Won everything there was to win on the way up, politely, and in order. Was the number two for five seasons and has begun to feel that it is a long time to be polite.',
      'Goes running at five in the morning. Meets Tanaka coming back.',
    ],
    quote: 'I have learned a lot from Johan. I would like to start using it.',
    mate: 'Has read all of Lindqvist\'s notebooks, and has quietly started one.',
    beat: 'Good at everything and best at nothing. Do not wait for a mistake, because you will be waiting on Tuesday.',
  },
  'l-ferraro': {
    about: [
      'Born eleven kilometres from the factory gate. The whole street has a flag out. One neighbour takes it in when the race goes badly, and hangs it out again when it is dry.',
      'Attacks every corner as if it had said something. When it works there is nothing better to watch in this sport.',
    ],
    quote: 'I do not regret the move. I regret the wall.',
    mate: 'Vasquez finishes the races that Ferraro was going to win. They are, to everybody\'s surprise, good friends.',
    beat: 'Stay close and leave room. The tyres go first and the patience goes straight after them.',
  },
  'd-vasquez': {
    about: [
      'Trained as an accountant for one year, and still does the mechanics\' tax returns in January. Drives in the same way. Everything goes in the right column.',
      'The only person in the team who reads the invoices, and the only one who sleeps well the night before a race.',
    ],
    quote: 'There are fifty-odd laps. I do not see why I should do them all in the first one.',
    mate: 'Keeps a spare front wing in mind for Ferraro at all times.',
    beat: 'In the dry there is hardly ever a mistake to wait for. In the rain there is. Look at the sky.',
  },
  'r-whitfield': {
    about: [
      'Learned to overtake in a kart class where forty people arrived at the first corner and nineteen came out of it.',
      'Has touched wheels with Ferraro in three different countries. Each of them describes it as the other one\'s hobby.',
    ],
    quote: 'If they left the door open, it is rude not to go in.',
    mate: 'Leaves it very late and says sorry. Tanaka has kept all of the sorrys. There is a drawer.',
    beat: 'Cover the inside, even when nobody could possibly be coming. That is when Whitfield comes.',
  },
  'k-tanaka': {
    about: [
      'Is in the simulator before the lights are on. The cleaners bought a birthday cake this year, and there was a small chequered flag on it.',
      'Grew up at the same kart track as Nakamura, four years apart. There is one lap record on the wall there, and they both have the photograph.',
    ],
    quote: 'I was two tenths slower in the third corner. I know why. Would you like to see?',
    mate: 'Studies Whitfield\'s laps every night. Has not yet found the page where the brakes are.',
    beat: 'Quick alone and less happy in a crowd. Get your car alongside, and get it there twice.',
  },
  'f-dubois': {
    about: [
      'Fourteen seasons in the middle of the grid, which is the hardest place to stay. Has never won a championship and has never missed a race.',
      'Rings Moreau every Monday to ask how the car is. Then asks how Moreau is, which is the real question.',
    ],
    quote: 'Somebody has to be seventh. You would be surprised how many people cannot manage it.',
    mate: 'Carries a small copy of the rule book now, so that Novak will stop reading it out loud.',
    beat: 'You will not see a mistake, so do not sit there waiting for one. Be quicker before the tyres start to matter.',
  },
  's-novak': {
    about: [
      'Was going to be a lawyer until somebody pointed out that lawyers mostly sit down. Knows the number of every article, and which ones have a typing error in them.',
      'Won ten seconds back from the stewards once with a photograph and a ruler. The ruler is framed.',
    ],
    quote: 'It says "may", not "must". Read it again. I will wait.',
    mate: 'Thinks that Dubois is the best driver never to have made a protest.',
    beat: 'Not at home in the rain, or in a long fight. Bring one of them.',
  },
  'p-marchetti': {
    about: [
      'Shared a kart with Ferraro when they were small, because neither family could pay for a whole one. They took alternate weekends. They still argue about whose turn it was.',
      'Arrives at every corner early and sideways, and usually smiling. The mechanics have a calendar for the days without damage. It is a small calendar.',
    ],
    quote: 'The car was fine until I was brave.',
    mate: 'Has tried to make Larsson laugh for two years. Once there was a cough.',
    beat: 'Wait. Speed comes early with this one, and so do worn tyres and trouble.',
  },
  'e-larsson': {
    about: [
      'Comes from a town with more rain than people. Does not see what the fuss is about.',
      'Says about thirty words on a normal race day. The team has learned to tell them apart by the pauses.',
    ],
    quote: 'Yes.',
    mate: 'Finds Marchetti very tiring, and saves a seat for Marchetti at every meal.',
    beat: 'Race hard, wheel to wheel, while it is dry. If it starts to rain, have a different plan.',
  },
  'c-mcallister': {
    about: [
      'Learned to race on dirt ovals, where the rule was that you had been passed only if you agreed that you had been passed.',
      'Drives a car that is slower than it looks from behind, and makes it as wide as the law allows. Has spent a whole Sunday in front of four faster cars, and calls it the best day of the year.',
    ],
    quote: 'Sure, you are quicker. Now what?',
    mate: 'Has taught Al-Kaabi everything about defending, using Al-Kaabi.',
    beat: 'Qualify in front. It is a great deal easier than getting past on Sunday.',
  },
  'y-alkaabi': {
    about: [
      'Asked so many questions in the first test that the engineers made a list. They found out later that nineteen of them had never been answered by anybody.',
      'Had seen rain four times before turning professional, and remembers each of them.',
    ],
    quote: 'Can I ask you something? It is quite long.',
    mate: 'Writes down what McAllister says about racing. Has had to look up some of the words.',
    beat: 'Steady alone, and still learning to fight. Go for the move in the first few laps, or whenever it is wet.',
  },
  'g-hoffmann': {
    about: [
      'Built the first kart from a kit and corrected the instructions. The company sent a letter to say thank you, and used the drawing.',
      'Is right about the car so often that the team has stopped checking. They check now and then, for the look of the thing.',
    ],
    quote: 'I am not guessing. I would tell you if I was guessing.',
    mate: 'Has worked out what Santos costs per season in front wings. Has decided not to say it before a race.',
    beat: 'Hard to wear down, but easier to surprise. Do something that is not in the sums.',
  },
  'r-santos': {
    about: [
      'Learned to drive in the rain, on a street that turned into a river at four every afternoon. Everybody else was going home. It was a very good time to practise.',
      'Loved by the crowd, the photographers and the man who sells the team its bodywork.',
    ],
    quote: 'First I would like to say sorry. Then I would like to say, did you see it?',
    mate: 'Asks Hoffmann for the numbers before every race, and has thanked them every time, and has never used them.',
    beat: 'In the dry, stay a second behind and wait. In the rain, do not be there at all.',
  },
  'i-petrov': {
    about: [
      'Ten seasons in slow cars, and one afternoon in third place. Everybody at Kestrel can tell you where they were standing.',
      'The socks were blue. They were in the bag on the day of the podium and have been to every race since. They were washed by accident in the seventh season. Nothing changed.',
    ],
    quote: 'I have been overtaken by some of the greatest names in this sport.',
    mate: 'Taught O\'Shea how to get through a Thursday. You wave with the left hand and you keep walking.',
    beat: 'Show your car down the inside. This is not somebody who wants to discuss it.',
  },
  'n-oshea': {
    about: [
      'Twenty-one years old and in a first season. Asked Halvorsen for an autograph on the grid, and then lined up eleven places behind.',
      'Answers every letter. There are more of them than there were in March, and it is becoming a second job.',
    ],
    quote: 'I cannot believe they let me do this. Please do not tell them.',
    mate: 'Thinks that Petrov is the funniest person alive. Petrov was not joking.',
    beat: 'Quick for two laps, and all over the place on the third. Be there for the third.',
  },
  'h-nakamura': {
    about: [
      'Holds half of a lap record at a kart track. The other half is Tanaka\'s, by some agreement that only the two of them understand.',
      'Has the slowest car on the grid and has decided that it is a private matter between the two of them. Has been seen talking to it.',
    ],
    quote: 'We were not last. Please write that down. We were not last.',
    mate: 'Leaves notes in Moreau\'s car. The most recent one said "third gear", and was underlined.',
    beat: 'Not quick, and not hard to pass. Say thank you anyway. It was somebody\'s best lap of the year.',
  },
  'l-moreau': {
    about: [
      'Went from a first kart to this in five years, and skipped one or two of the lessons on the way. They are being taken now, on Sundays, in front of everybody.',
      'Has hit most of the walls that there are, and thinks that the ones at home are the hardest. Never misses a Monday call from Dubois.',
    ],
    quote: 'I know what I did. I found it on the front wing.',
    mate: 'Has kept every one of Nakamura\'s notes. They are in the car, in a plastic bag, next to the seat.',
    beat: 'Brave, and new to nearly all of it. Take the place cleanly and do not hang about beside that car.',
  },
};
