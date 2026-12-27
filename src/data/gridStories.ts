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
