import type { AccountId } from './Feed';

/**
 * What the player can post before a race.
 *
 * Three choices, written for where they are and what has just happened: one
 * kind, one funny, one that starts something. Whoever it is about, it is never
 * a person with a name: the grid may be real, and a post gets screenshotted.
 */

export type MyTone = 'kind' | 'funny' | 'trouble';

export interface MyChoice { tone: MyTone; text: string; answers: readonly (readonly [AccountId, string])[] }

/** What is true before a race. */
export interface Today {
  circuit: string;
  home: boolean; rain: boolean; opener: boolean; finale: boolean; sprint: boolean;
  won: boolean; podium: boolean; out: boolean; last: boolean; leads: boolean; filmed: boolean;
}

export interface Moment {
  id: string;
  when: (t: Today) => boolean;
  /** What has just happened is worth 3, where the race is 2, and anything else 1. */
  worth: number;
  /** Kind, funny, trouble, in that order. */
  choices: readonly [MyChoice, MyChoice, MyChoice];
}

/** What each tone does, in the words that `Career.applyPressEffects` knows, and what the backer thinks. */
export const MY_EFFECTS: Record<MyTone, { effects: { label: string; value: number }[]; backer: number; label: string }> = {
  kind: { effects: [{ label: 'Fan rating', value: 1 }, { label: 'Trust', value: 2 }], backer: 2, label: 'Kind' },
  funny: { effects: [{ label: 'Fan rating', value: 2 }, { label: 'Pressure', value: -2 }], backer: 0, label: 'Funny' },
  trouble: { effects: [{ label: 'Fan rating', value: 4 }, { label: 'Pressure', value: 4 }, { label: 'Trust', value: -2 }], backer: -3, label: 'Starts something' },
};

type Said = readonly [text: string, ...answers: (readonly [AccountId, string])[]];
const moment = (id: string, worth: number, when: (t: Today) => boolean, kind: Said, funny: Said, trouble: Said): Moment => {
  const one = (tone: MyTone, [text, ...answers]: Said): MyChoice => ({ tone, text, answers });
  return { id, worth, when, choices: [one('kind', kind), one('funny', funny), one('trouble', trouble)] };
};
const at = (circuit: string) => (t: Today): boolean => t.circuit === circuit;

export const MOMENTS: readonly Moment[] = [
  // What has just happened.
  moment('won', 3, (t) => t.won,
    ['The trophy went round the whole garage and came back with fingerprints on it. I am not cleaning it.',
      ['garage', 'The big thumb is ours.'], ['nan', 'You leave it exactly as it is.']],
    ['I put the trophy on the kitchen table. Now I have to eat standing up.',
      ['class', 'We have a table that you can borrow. It is quite small.']],
    ['I have a trophy on my shelf, and a space next to it. I have measured the space.',
      ['wrong', 'There will be no second one. You can order the shelf.'], ['garage', 'Please stop measuring things in public.']]),
  moment('podium', 3, (t) => t.podium,
    ['I stood on that box because a lot of people did not go to bed. Good morning to all of you.',
      ['garage', 'Good night.']],
    ['Nobody tells you that the drink on the podium goes in your eyes. I waved at a pillar.',
      ['photo', 'I have the pillar.'], ['nan', 'I would have had a towel ready.']],
    ['I had a good look from the box. There is one step that I have not tried yet.',
      ['gossip', 'It is the TALL one. We have a diagram.'], ['wrong', 'Down. They mean down.']]),
  moment('out', 3, (t) => t.out,
    ['The car did not finish last time. The people who put it back together did. Thank you, all of you.',
      ['garage', 'There were two screws left over. That is a joke. There was one.'], ['karts', 'Give them a biscuit each.']],
    ['Last time I got to see some of the race from the side. It is quite good. You should all watch it.',
      ['watch', 'Which bit of the pit lane could you see?'], ['nan', 'We do watch it, dear.']],
    ['I did not get to finish the last one. So I have some racing left over, and I am bringing all of it.',
      ['gossip', 'LEFTOVER RACING. We are bringing a fork.'], ['class', 'Miss Hart says that you should not save things up.']]),
  moment('last', 3, (t) => t.last,
    ['I finished last, and there were still people at the fence with a flag. I saw you. I will not forget that.',
      ['nan', 'It was a tablecloth, but thank you.']],
    ['There is one good thing about finishing last. Nobody was in my mirrors.',
      ['karts', 'That is the spirit. Collect your spanner.'], ['wrong', 'I had not thought of the mirrors. I will put it in the method.']],
    ['Take a good look at the back of the grid. I am only here to see where everybody keeps their mistakes.',
      ['gossip', 'We have a list. It is in order of size.'], ['garage', 'Ours are in the blue box. Please do not tell them.']]),
  moment('leads', 3, (t) => t.leads,
    ['My name is at the top of a table. It should be about sixty names, but they would not fit.',
      ['garage', 'We have counted. It is sixty-four, and a dog.']],
    ['I am leading the championship, and I still had to take the bins out.',
      ['gossip', 'We can confirm this. We were behind the bins.'], ['nan', 'I should think so.']],
    ['I am at the top of the table. It is not crowded up here. Somebody could make an effort.',
      ['wrong', 'You will be caught by Sunday. Put your house on it. Do not put your house on it.'], ['garage', 'Give us the phone.']]),
  moment('home', 3, (t) => t.home,
    ['A home race. If you see my family, be nice to them. They have been awake since Tuesday.',
      ['nan', 'I have saved them a seat, and a sandwich.']],
    ['Home race. Four hundred people have asked me for tickets. I have two. One of them is for me to get in.',
      ['class', 'There are thirty-one of us. We can sit on knees.']],
    ['This is my home race. Everybody else is a visitor. Wipe your feet, and stay off the racing line.',
      ['gossip', 'WE HAVE WIPED OUR FEET.'], ['karts', 'I should put that on our gate.']]),
  moment('opener', 3, (t) => t.opener,
    ['First race of the season. A hundred people have built this car, and they are going to hand it to me. I will hold it with both hands.',
      ['garage', 'Nine hundred bolts. We have counted them. Bring back nine hundred.'], ['nan', 'Both hands. Good.']],
    ['First race of the season. I have tried the seat, the belts and the drinks bottle. Two out of three work.',
      ['class', 'Is it the drinks bottle? Josh says that it is the drinks bottle.'], ['garage', 'It works. You have to suck.']],
    ['New season. Everybody has zero points, so for one more day I am level with all of them. After that I make no promises.',
      ['wrong', 'You will still be level on Sunday night. I am sure of it.'], ['gossip', 'It has STARTED.']]),
  moment('finale', 3, (t) => t.finale,
    ['Last race of the season. Thank you for every flag, every letter and every egg sandwich. Mostly the letters.',
      ['nan', 'Mostly the letters?'], ['garage', 'We would also like to be thanked for eating the sandwiches.']],
    ['Last race of the season. After this I have to learn how to drive past a petrol station without stopping for eleven people.',
      ['watch', 'I would pay to see that.']],
    ['Last race of the season. If there is anything that anybody on the grid still wants to settle, I am free on Sunday afternoon.',
      ['gossip', 'We have cancelled Sunday lunch.'], ['garage', 'We would like to have a car left for the winter. Even a small one.']]),
  moment('filmed', 2, (t) => t.filmed,
    ['There is a film crew around this year. If you are ever in the back of the picture, you are the reason that I am in the front.',
      ['garage', 'Which side is our good side?']],
    ['The film crew asked me to do what I always do. I have now forgotten how I walk.',
      ['class', 'You put one foot in front. Then the other one.'], ['photo', 'I know that problem. I forgot how I stand.']],
    ['The film crew wants drama. I said, stand next to the pit wall on Sunday and hold on to your hat.',
      ['watch', 'I will be next to them. I do not own a hat.'], ['wrong', 'It will be a quiet one. I would leave the hat at home.']]),

  // Where the race is.
  moment('bahrain', 2, at('bahrain'),
    ['There is sand in everything we own. Thank you to the people who sweep the garage, and then look outside, and then start again.',
      ['garage', 'There is sand in this post.']],
    ['There is sand in everything here. I found some inside a sealed envelope. The envelope was full of socks.',
      ['nan', 'Shake it all out before you come in, {first}.'], ['class', 'We have a sand pit. We found a sock in it. So it works both ways.']],
    ['Some teams have brought three lorries and a chef. We have brought a car. I will see you all on Sunday.',
      ['gossip', 'WHO has a chef? Everybody has a chef. This is going to be a lovely weekend.'], ['garage', 'We have a chef. It is Friday\'s soup, and it is on its fourth day.']]),
  moment('jeddah', 2, at('jeddah'),
    ['We race at night here, so the garage works all night, and the day as well. If you see somebody in our colours asleep on a tyre, let them sleep.',
      ['garage', 'It is the soft one. That is why.']],
    ['Twenty-seven corners, with a wall next to nearly all of them. I went round on foot and said hello to each wall. It is best to be polite.',
      ['class', 'Did they say anything?'], ['photo', 'I have a portrait of number nineteen.']],
    ['The walls are very close here. I am fine with that. I have seen a few faces that are not.',
      ['gossip', 'We are looking at faces NOW.'], ['nan', 'You leave those walls alone, {first}.']]),
  moment('monaco', 2, at('monaco'),
    ['To the people who live on the corner with all the noise. I am sorry. I will be as quick as I can.',
      ['class', 'We are next to a bus stop. We think that this is very polite.']],
    ['There are more boats here than places to overtake. I have asked if I may use a boat.',
      ['nan', 'You are not to go on a boat, {first}.'], ['karts', 'We have a pond. No overtaking on that either.']],
    ['Everybody says that you cannot pass at Monaco. Everybody should look in their mirrors on Sunday.',
      ['wrong', 'You cannot pass at Monaco. I have said that since 2009. So do be careful, because that means that you can.']]),
  moment('redbullring', 2, at('redbullring'),
    ['There are cows on the hill above this track. Nobody asked them. Thank you, cows.',
      ['class', 'We have written to the cows as well.']],
    ['One lap here takes about as long as brushing your teeth. I have tried both. Not at the same time.',
      ['nan', 'Two minutes, {first}. It should be two minutes.'], ['karts', 'Ours takes forty seconds. That explains the tooth we found.']],
    ['It is a very short lap. Some people out there will still find the time to complain in it. I have my list ready.',
      ['gossip', 'We have seen the list. It is the entry list.']]),
  moment('silverstone', 2, at('silverstone'),
    ['They built this track on an airfield, so there is nothing to stand behind. To everybody who stands out there in the wind: I can see your flags, and I can see your coats.',
      ['nan', 'The blue coat is me.']],
    ['This track used to be an airfield. In the fast corners, a part of me still thinks that it is.',
      ['garage', 'Please bring it back with the wheels on the bottom.'], ['class', 'Leo has added wings to the drawing. We voted. They stay.']],
    ['The first corner here is flat out if you are brave. On Sunday we all find out who has been telling stories.',
      ['wrong', 'I know exactly who will lift. I have never been so sure of anything.'], ['gossip', 'We will be there with a very long lens.']]),
  moment('spa', 2, at('spa'),
    ['Seven kilometres, and at every corner there is somebody in orange who has been standing there since six. Thank you, every one of you.',
      ['photo', 'I stood next to one of them. They had soup. I will remember that soup.']],
    ['This lap is so long that it can rain at one end and not at the other. I have packed half a coat.',
      ['nan', 'Pack the other half.'], ['wrong', 'It will be dry at both ends. Bring a boat.']],
    ['There is a hill here where you find out who means it. I will post the names on Sunday night.',
      ['gossip', 'We will be awake. We will be so awake.'], ['garage', 'You will be helping us pack on Sunday night.']]),
  moment('zandvoort', 2, at('zandvoort'),
    ['A race track next to a beach, and everybody in the stands sings. I cannot hear it in the car. I can see it. Do not stop.',
      ['nan', 'We tried singing. They asked Jean to stop.']],
    ['Some of the corners here lean over like a bath. On the second lap, my lunch changed sides.',
      ['class', 'Which side is it on now? This is for science.']],
    ['It is a narrow track, and I am coming through. If anybody would like to get out of the way early, the beach is lovely.',
      ['gossip', 'We are on the beach. Nobody has come yet. We have brought a second chair.'], ['karts', 'Ask nicely first. Then come through.']]),
  moment('monza', 2, at('monza'),
    ['My foot is flat on the floor for most of a lap here. That is the easy part. Thank you to the people who built the thing that has to put up with it.',
      ['garage', 'We have told it that you said so. It is only an engine, but it sounded pleased.']],
    ['Everybody makes the car as light as they can for this track. I have taken a coin out of my pocket.',
      ['class', 'Josh had no breakfast, and he is not any faster.'], ['garage', 'We weighed the coin. Good work.']],
    ['Every year, somebody tries something silly at the first corner here. I have looked in my diary, and I am free.',
      ['nan', '{first}. No.'], ['wrong', 'Nobody will try anything at the first corner. You can relax.']]),
  moment('suzuka', 2, at('suzuka'),
    ['The people in the stands here make their own hats. One of them had a whole pit stop on it, with lights. I have not made anything that good in my life.',
      ['watch', 'I need to know who made that hat.'], ['class', 'We are making hats. We have run out of glue.']],
    ['This track goes over itself on a bridge. If you see me twice, do not worry. One of them is real.',
      ['class', 'We drew the track. It looks like a pretzel. Then we were hungry.'], ['nan', 'I will wave at both, to be safe.']],
    ['There is nowhere to hide on this track. I am looking forward to seeing who tries.',
      ['gossip', 'We have hidden. It is quite nice in here.'], ['garage', 'We will be behind the tyres. That is not hiding. That is where we work.']]),
  moment('cota', 2, at('cota'),
    ['The first corner here is at the top of a very big hill, and the marshals walk up it with their lunch. I only have to press a pedal. Thank you for climbing.',
      ['karts', 'We have a hill as well. It is made of old tyres.']],
    ['The first corner is so wide that you can choose your own way through it. I have been practising in the supermarket.',
      ['nan', 'So it was YOU who hit the tins.']],
    ['The first corner is wide enough for five cars. I would be happier with four, and I know which one I would keep.',
      ['wrong', 'Nobody will even be close. It will be a very polite first corner.'], ['garage', 'It is not wide enough for five. We have the bill from the last time.']]),
  moment('interlagos', 2, at('interlagos'),
    ['Some of the people in the stands have been in the queue since last night, and they are singing. I will try to be worth a queue.',
      ['nan', 'I once queued six hours for a cooker. You are worth more than a cooker.']],
    ['This lap goes round to the left. Most of them go to the right. If I look surprised on Sunday, that is why.',
      ['watch', 'I have moved my chair to the other side of the television.'], ['class', 'We walked round the table to the left. Oscar feels strange.']],
    ['This lap goes the other way round from most of them. Good. Some people on the grid needed a new excuse.',
      ['gossip', 'We keep the old excuses in a drawer. The drawer is full.'], ['wrong', 'It will make no difference to anybody. Mark my words. Then rub them out.']]),

  // Any other week.
  moment('sprint', 2, (t) => t.sprint,
    ['Two races this weekend, so everybody in the garage does everything twice. If you meet one of them on Monday, speak quietly.',
      ['garage', 'Quieter than that.']],
    ['Two races in one weekend. It is like having lunch twice. I would like to make clear that I am in favour of that.',
      ['nan', 'I will pack two of everything.'], ['wrong', 'I have a prediction for each. So one of them could be right.']],
    ['Two races in one weekend. That is two chances for somebody to be brave. I will leave the door open once.',
      ['gossip', 'WHICH door? Which race? Hello?']]),
  moment('rain', 1, (t) => t.rain,
    ['It often rains here, and the people who hold the umbrellas over us never get one of their own. This week I will hold one.',
      ['garage', 'It was over the tyres. But it was kind.'], ['nan', 'Now that is how you were brought up.']],
    ['It often rains here. I have been told to feel the grip with my whole body. My whole body would like a towel.',
      ['karts', 'Come here and practise. We have mud.']],
    ['It often rains here. Good. In the rain we find out which cars were doing the driving.',
      ['wrong', 'It will not rain. I have put the washing out. Nan, bring yours in.'], ['nan', 'It is in.']]),
  moment('letters', 1, () => true,
    ['I answered some letters today. One of them asked if I am ever scared. Yes. Then the lights go out, and I am too busy.',
      ['class', 'That was Oscar\'s letter. He has read your post to the hamster.']],
    ['I answered some letters today. Somebody wants to know if the car has a horn. It does not, and I think about that every single week.',
      ['karts', 'I have one on a tractor. You can have it.'], ['garage', 'No.']],
    ['I answered some letters today. One of them said that I should give up. I have put it in the car, behind the seat, where I can lean on it.',
      ['gossip', 'It was not us. We always sign ours.'], ['nan', 'Who wrote that? I only want to talk.']]),
  moment('sleep', 1, () => true,
    ['Everybody asks the driver how they slept. Nobody asks the person who drove the lorry here. How did you sleep?',
      ['garage', 'Sitting up. Thank you for asking.']],
    ['The hotel gave me a room next to the lift. I now know everybody\'s floor.',
      ['gossip', 'Call us.'], ['watch', 'How long does it stop at each one?']],
    ['I slept very well. I hear that some people on the grid did not. I wonder if it was something that they saw on the timing screen.',
      ['wrong', 'I slept badly. I dreamed that I was right.'], ['garage', 'We did not sleep. Some of us were working on your car.']]),
  moment('gloves', 1, () => true,
    ['Somebody in the garage sews my number into my gloves by hand. I have never asked who. Whoever you are, I look at it before every start.',
      ['garage', 'Everybody in here is looking at everybody else.']],
    ['I have three pairs of gloves, and all six of them are for the left hand. The race is on Sunday. How is your week?',
      ['nan', 'What size are you? I have wool.'], ['class', 'We could swap. We have nine that are right.']],
    ['New gloves this week. I like to break them in on somebody else\'s mirror.',
      ['garage', 'We would like to say that this is not a plan.'], ['gossip', 'We would like to say that it SOUNDS like a plan.']]),
];
