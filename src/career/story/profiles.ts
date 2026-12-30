import type { NarrativeState } from '../CareerState';
import type { StoryPerson } from './people';

/**
 * Who the made-up people are, for their own page.
 *
 * A paragraph with `at` is one they only tell somebody they are that close to.
 * A paragraph with `when` waits for the story to have got there, so a page never
 * gives away a scene that has not happened. Nobody real is in here: the drivers
 * on the grid are described by `Characters.ts`, from the results and nothing else.
 */
export interface Paragraph {
  text: string;
  at?: number;
  when?: (n: NarrativeState) => boolean;
}

/** What stands between you, from this number up. Highest first. */
export type Moods = readonly (readonly [from: number, text: string])[];

export interface Profile {
  /** In the first season of a career. */
  age: number;
  from: string;
  line: string;
  traits: [string, string, string];
  bio: Paragraph[];
  moods: Moods;
  /** A change of job the player knows about. */
  role?: (n: NarrativeState) => string | undefined;
  /** Instead of the usual, while they are somewhere else. */
  away?: { role: string; mood: string };
}

const heard = (id: string) => (n: NarrativeState): boolean => n.answers?.[id] !== undefined;

export const PROFILES: Record<StoryPerson, Profile> = {
  engineer: {
    age: 37, from: 'Swansea, Wales',
    line: 'Reads your driving the way other people read faces.',
    traits: ['Exact', 'Dry', 'Loyal'],
    bio: [
      { text: 'Owen grew up over a workshop where his mother mended the engines of fishing boats. From the age of nine it was his job to write down what was wrong with each one. He still has the notebook. The spelling is terrible, and he was nearly always right.' },
      { text: 'On the radio he uses short sentences and he never raises his voice. People who know his listen for the gap before he speaks. A long gap is bad news. A very long gap means that he is trying not to laugh.' },
      { at: 60, text: 'He started out timing races for other people. He was paid to write down lap times, and next to them he began to put small notes about why. One team read the notes before they read the times, and they gave him a headset.' },
      { at: 72, text: 'He cannot leave a mistake alone. If he makes a late call on a Sunday he will still be turning it over on Wednesday, and he will not tell you. He will only be a little shorter than usual. The way to fix it is to ask him.' },
      { at: 84, text: 'There is one race that he does not talk about. It was before you. He told a driver that there was time for one more lap, and there was not. Nobody was hurt. He has kept the sheet of paper from that day. It is in the drawer with the spare pens, so that he sees it every time he needs one.' },
      { when: heard('ines-back'), text: 'He left once, for a bigger team and a desk with a window. He came back after a winter. If anybody asks his why, he says that it was the coffee.' },
      { when: heard('ines-together'), text: 'He left once, for a bigger team, and then you signed for the same one. He had already moved the chairs.' },
      { when: (n) => !!n.arcs?.ines?.done && !heard('ines-goes')(n), text: 'A bigger team once offered him more money and a desk with a window. He turned it down to stay on your radio. He has mentioned it exactly twice.' },
    ],
    moods: [
      [85, 'He would follow you to any garage in the world, and would complain about the coffee in all of them.'],
      [70, 'He trusts you. He has started telling you things before he has checked them twice.'],
      [55, 'You work well together, and he has begun to make jokes on the radio.'],
      [40, 'He is polite, he is precise, and he is still working you out.'],
      [20, 'He gives you the numbers, and nothing else.'],
      [0, 'He speaks to you when the car needs him to.'],
    ],
    away: { role: 'Used to be your race engineer', mood: 'He is working for somebody else at the moment. He still watches your onboard.' },
  },

  mentor: {
    age: 73, from: 'Shropshire, England',
    line: 'Gave you your first go in a kart, and has not stopped watching since.',
    traits: ['Kind', 'Stubborn', 'Full of tea'],
    bio: [
      { text: 'Walt mended lorries for a living. The kart club was what he did at weekends: a gate, a shed, and a track that he laid out himself with a ball of string. In more than forty years he has never charged a child who could not pay. He thinks that nobody knows.' },
      { text: 'He rings instead of writing. He starts in the middle, and he tells you about something else first, usually the dog. Then, just before he hangs up, he says the thing that he rang to say. It is nearly always right.' },
      { at: 60, text: 'He was quick once. He built his own car when he was twenty-four, and somebody offered him a season in it, a long way from home. He had just bought the string. He says that he never thinks about it, and he told you that without being asked.' },
      { at: 72, text: 'Somebody called Jean did the teas at the club for nineteen years, and she could back a trailer up better than he could. Then she moved, to be near her sister. They send each other a card every Christmas. His always says that the urn is fine. He has had it mended four times, so that it stays true.' },
      { at: 84, text: 'There is a shoebox on top of his wardrobe with every race report in it that has your name in it, and that includes all the ones where you came last. He has underlined your surname in every one. He says that he is only checking the spelling.' },
      { when: heard('walt-keys'), text: 'The club was very nearly turned into warehouses. You helped him to save it. It is safe for ten years, and he has started talking about what he will do after that.' },
      { when: heard('walt-gnomes'), text: 'The old club is warehouses now. The new one is behind a garden centre, and it has fewer trophies and more gnomes. He says that the children cannot tell the difference, because there is not one.' },
      { when: (n) => heard('walt-stopped')(n) && !heard('walt-gnomes')(n), text: 'The club is warehouses now. The members meet in the scout hut on Thursdays, with the tea urn and the blackboard, and nowhere to drive. He still has the key in his pocket. Every week or so somebody stops him in a shop, to say that he taught them to brake.' },
    ],
    moods: [
      [85, 'He tells people in the paper shop that you are family. Nobody has ever corrected him.'],
      [70, 'He is as proud of you as he knows how to be, which is loudly.'],
      [55, 'He rings after every race, whatever happened in it.'],
      [40, 'He is glad when you ring. He would like you to do it more often.'],
      [20, 'He says that he understands you are busy. He has said it a few times now.'],
      [0, 'He has stopped ringing. He still watches.'],
    ],
  },

  manager: {
    age: 41, from: 'Cardiff, Wales',
    line: 'Talks for a living, and most of the time he is talking about you.',
    traits: ['Charming', 'Proud', 'Always eating breakfast'],
    bio: [
      { text: 'Dominic has never driven a racing car. He sold advertising on the backs of buses, until the day he filled in the wrong form and sold the side of a Formula 3 car by accident. The driver got a whole season out of it. Dominic got a new job.' },
      { text: 'He says there are two sorts of meeting: the ones with breakfast, and the ones that go badly. He talks fast and he dresses well. He is far better at solving your problems than he is at admitting to his own.' },
      { at: 60, text: 'He has kept the pass from every race that he has ever been to, all of them on one nail behind his office door. The nail has come out of the wall twice. He can take any pass off it and tell you who he had breakfast with that day, what they said, and what they meant.' },
      { at: 72, text: 'He cannot say that he is short of money, or tired, or wrong. He buys you lunch instead. The better the lunch, the worse the news. If Dominic ever orders the lobster, ask him what has happened.' },
      { at: 84, text: 'Somebody much more famous once asked him to drop you and look after them. He said no in under a minute. He has never told you about it. You heard it from the somebody.' },
      { when: heard('cufflinks'), text: 'His father drove a taxi, and he wore cufflinks to do it, because you never know who is going to get in. Dominic did his homework on the back seat between fares. It is where he learned to talk to strangers.' },
      { when: (n) => !!n.arcs?.dominic?.done && !n.flags['dom-away'], text: 'For a while he took more of your money than he had told you about, to pay himself back for something kind that he had not told you about either. It is settled now. He reads you every number out loud, whether you want him to or not.' },
    ],
    moods: [
      [85, 'He would sell his own cufflinks for you. He would get a good price for them, too.'],
      [70, 'He fights your corner, and he tells you about it afterwards in great detail.'],
      [55, 'You make each other look good, and you both know it.'],
      [40, 'He is working for you. He is also working out how long for.'],
      [20, 'He has begun every call this month with "Do not be angry".'],
      [0, 'You talk about percentages and nothing else.'],
    ],
    away: { role: 'Used to be your manager', mood: 'He does not work for you any more. His phone is still ringing in the empty office.' },
  },

  journalist: {
    age: 42, from: 'Aarhus, Denmark',
    line: 'Asks one question, and then waits.',
    traits: ['Patient', 'Fair', 'Never forgets'],
    bio: [
      { text: 'Hanne wrote about court cases until the motor racing reporter on her paper broke a leg. They sent her to one race. She did not understand any of it, so she talked to the mechanics instead of the drivers, and it was the best thing the paper printed all year.' },
      { text: 'She writes everything down by hand and she records it as well, because she does not completely trust either of them. She asks one question and then she waits. Most people cannot stand the quiet. They fill it with things that they had not meant to say.' },
      { at: 60, text: 'She is away from home for two hundred nights a year. In her flat there is one good chair, and a plastic plant that she is very fond of. She says that it is the only thing she knows that has never asked her when she is coming back.' },
      { at: 72, text: 'The court case that she remembers best was about a stolen bicycle. Nobody else on the paper wanted it. She sat through all four days, because the boy looked as if somebody ought to, and in the end she was the one who found out that he had not done it. He sends her a photograph of every bicycle that he buys.' },
      { at: 84, text: 'The last page of every notebook has the same heading: "Not for printing." Under it is a list of kind things that she has seen people do when they thought that nobody was looking. You are on it. She will not say what for.' },
      { when: heard('hanne-printed'), text: 'She wrote nine thousand words about you, and they put it on the front. She has never written anything as long about anybody else. She still thinks that the van was the best part.' },
    ],
    moods: [
      [85, 'She has put her pen down in front of you more than once. She does not do that.'],
      [70, 'She rings you before she prints something, and she does not have to.'],
      [55, 'She thinks that you are worth the question, and she tells other people so.'],
      [40, 'She is fair to you. She is fair to everybody. It is quite annoying.'],
      [20, 'She has started asking other people about you instead.'],
      [0, 'She prints what you say, word for word, and it does not help you.'],
    ],
  },

  standin: {
    age: 24, from: 'Leeds, England',
    line: 'Knows your braking points by heart. They used to be written on his arm.',
    traits: ['Keen', 'Nervous', 'Better than he thinks'],
    bio: [
      { text: 'Joss used to be the person who changed the batteries in the radios. He listened to every race through them, to make sure that they worked. That is how Owen found out that Joss knew all of his calls, and also the ones that he should have made.' },
      { text: 'He says sorry before he says anything else. On the radio he is somebody different. The moment the lights go out his voice drops, and he sounds as if he has done this for twenty years. He has no idea that it happens.' },
      { at: 60, text: 'He rings his mother from the car park before every race. She drove a bus for thirty years, and she gives him advice about other people on the road. He writes it down. Some of it has ended up in your race plan. Nobody has noticed yet.' },
      { at: 75, text: 'A quicker team rang him once. They wanted "the young one who works for Calder". He said no. He told you about it months later, and he was still a bit pink. He had said to them that he has got a name.' },
    ],
    moods: [
      [75, 'He would drive the truck to the next race himself if you asked him, and he has not got a licence for it.'],
      [55, 'He has stopped saying sorry before every sentence. It is every other one now.'],
      [35, 'He is trying very hard to be somebody else, and somebody ought to tell him to stop.'],
      [0, 'He gives you the gaps and the lap times, and he waits for you to shout.'],
    ],
  },

  mechanic: {
    age: 52, from: 'Porto, Portugal',
    line: 'Looks after your left rear wheel, and the people who look after the other three.',
    traits: ['Quiet', 'Proud', 'Up at five'],
    bio: [
      { text: 'Nuno came to racing at sixteen, to sweep the floor of a garage. He put the tools back in the wrong places until somebody showed him where they went. Now he is the one who does the showing, and there is an outline painted on the wall for every spanner.' },
      { text: 'He does not say much, and he says it from the doorway. If he comes all the way in, it matters. If he shuts the door behind him, it is serious. Nobody has ever seen him sit down.' },
      { at: 60, text: 'After every race he writes one line in a small blue book. It is never about the result. It says who was tired, whose hands were cold, and who needs to be told that they did it well. Then he goes and tells them. It takes him about three words.' },
      { at: 75, text: 'The last time he came in, he sat down. The rest of the garage is still talking about it.' },
      { when: heard('mech-three'), text: 'He had four races of his own once, a long time ago, and he was quick in the third one. Then somebody else had his old job. Every garage that he has worked in since has had a spare hook by the door.' },
    ],
    moods: [
      [75, 'He checks your wheel twice, and then he checks it once more for himself.'],
      [55, 'He nods at you in the morning. The others tell you that this is a lot.'],
      [35, 'He does his job, he does it well, and he goes home.'],
      [0, 'He has nothing to say to you, and he says it very clearly.'],
    ],
  },

  designer: {
    age: 34, from: 'Gothenburg, Sweden',
    line: 'Draws things that should not work, and then finds out why they do.',
    traits: ['Brilliant', 'Restless', 'Sleeps on floors'],
    bio: [
      { text: 'Teo studied birds before she studied cars. She keeps a box of feathers in her desk, and when a wing will not work she takes one out and looks at it for a while. Nobody in the factory has had the heart to ask if it helps.' },
      { text: 'When she has a good idea she talks very fast. When she has a very good idea she stops talking altogether. If you find her sitting on the floor, walk round her, and do not ask when it will be finished.' },
      { at: 60, text: 'At her last team she drew the wing on a car that won a race, and she found out from the television. She was in a shop at the time, and the television was for sale. She stood in front of it for a while, and then she went back to work.' },
      { at: 75, text: 'She cannot finish anything. There is always one more number to check. Somebody has to take the drawing out of her hands, and it has to be somebody that she trusts to look after it. These days that is you.' },
    ],
    moods: [
      [75, 'She shows you the drawings that she has not shown anybody else.'],
      [55, 'She likes it here. She has brought in a second chair, for visitors.'],
      [35, 'She is not sure yet that anybody is listening.'],
      [0, 'She has started keeping her drawings in a locked drawer.'],
    ],
    away: { role: 'Used to be your chief designer', mood: 'She has gone back to a bigger team. Her chair is still where she left it.' },
  },

  backer: {
    age: 68, from: 'Kumasi, Ghana',
    line: 'Four hundred cold stores, one question, and no time for a comfortable answer.',
    traits: ['Direct', 'Generous', 'Never late'],
    bio: [
      { text: 'Marguerite started with one fridge and a van, selling fish on a road where everybody else\'s ice had melted by ten in the morning. Hers had not. It took her three years to buy the second fridge. After that it went rather quickly.' },
      { text: 'She reads every letter that comes to her company, and she answers the rude ones first. She says that polite people can wait, and that rude people are sometimes right.' },
      { at: 62, text: 'There is no chair for visitors in her office. She does not mean it unkindly. She found out long ago that people get to the truth more quickly when they are standing up.' },
      { at: 76, text: 'The last time that she came to see you, she brought two chairs with her.' },
    ],
    moods: [
      [75, 'She has told her whole family about you, and they are all a little frightened of meeting you.'],
      [55, 'She likes your answers. She does not always like what is in them.'],
      [35, 'She is waiting to find out if you mean it.'],
      [0, 'She has stopped asking you questions, and that is not a good sign.'],
    ],
    away: { role: 'Used to sponsor your team', mood: 'Her name is not on your car any more. She still sends a card at the start of the season.' },
  },

  producer: {
    age: 36, from: 'Leicester, England',
    line: 'Knows what everybody does on a Sunday. She wants to know about the Monday.',
    traits: ['Honest', 'Nosy', 'Never without a biscuit'],
    bio: [
      { text: 'Priya made eleven series of a programme about people who build sheds. It was a very good programme. Then one year the winner cried, and so did the man who came fifth, and the man who came fifth was the one that she could not stop thinking about. She has been filming people who come fifth ever since.' },
      { text: 'She works with two people. Col has the camera, and nobody can remember hearing his voice. Bess has a microphone on a stick that is four metres long, and she has hit her own boss with it nine times. Priya keeps the count on the side of the van.' },
      { at: 60, text: 'She will show you the trick before she uses it. She says that a film is only ever a lot of true things in some order, and that the order is where people get hurt. It has cost her two jobs, and she has never been sorry about either of them.' },
      { at: 74, text: 'Her father ran a shop that sold lamps. Every evening she watched him turn off two hundred lights, one at a time, by hand. She says that this is how she learned to wait for people.' },
      { when: heard('film-last-malcolm'), text: 'The Other End was going to be about you. It is about a man called Malcolm and a pit board, and she says that it is the best thing she has made.' },
      { when: heard('film-last-tape'), text: 'She has given away only one piece of film in her life. She gave it to you.' },
      { when: heard('film-last-back'), text: 'She had never asked anybody if she could come back. She practised it in the van, on Col.' },
    ],
    moods: [
      [75, 'She has stopped looking at you through a screen. She says that you are taller.'],
      [55, 'She likes you, and it worries her, because it makes it harder to cut.'],
      [40, 'She waves. The stick waves as well, a little later.'],
      [0, 'She is polite, and she films the back of your head.'],
    ],
  },

  simulator: {
    age: 26, from: 'Cork, Ireland',
    line: 'Can do a very good impression of you with her feet.',
    traits: ['Quick', 'Blunt', 'Wide awake at three'],
    bio: [
      { text: 'Nell works nights at a simulator that teams hire by the hour. She learns a driver the way her brother learns a tune, a bar at a time. Sometimes he rings her and plays half of something down the phone to see if she can finish it.' },
      { text: 'She used to race a little red saloon with a white door. For the last two years she owned it, the car lived on a trailer. She could afford to enter a race or get the car there. She sold it to a man who lived beside a circuit.' },
      { at: 62, text: 'She can sleep through roadworks, a car alarm and the man downstairs learning the trumpet. At the first clink of a spoon in a cup she is wide awake. For years that was the sound of her brother making tea before they hitched the trailer up.' },
      { when: heard('night-rota'), text: 'The picture of the three names on the roof is her lock screen. She had to turn it sideways to get all three in. She knows how to crop a picture.' },
      { when: heard('night-test'), text: 'She keeps a strip of black tape in her wallet. It used to be part of the first F in Duffy.' },
    ],
    moods: [
      [75, 'If she finds you a tenth she rings you on the bus home. You can tell from the way she says hello.'],
      [60, 'She will show you a bad lap now. You still have to sit through a very good one first.'],
      [50, 'She saves her best questions for when the two of you are alone.'],
      [0, 'She sends your times over as soon as she has them. There used to be a little note.'],
    ],
  },

  sparring: {
    age: 26, from: 'Coventry, England',
    role: (n) => n.answers?.['clicks-key'] ? 'Club racer' : n.answers?.['clicks-school'] ? 'Simulator coach and club racer' : undefined,
    line: 'You’ve probably spent more time behind her than behind anybody on the grid.',
    traits: ['Frank', 'Competitive', 'A terrible passenger'],
    bio: [
      { text: 'Mara and her brother Len bought their first racing car from a man who wanted the wheels back. Len kept him talking while Mara tried to work out whether they could push it home on the brake discs.' },
      { text: 'She came to the paddock with a pair of linked simulators. Racing drivers get in one. In the other, out of sight, Mara can be anybody from a backmarker on cold tyres to the stubborn sod holding up a train of faster cars.' },
      { at: 60, text: 'The carpet on the passenger side of Len’s van has a bald patch just where the brake pedal would be. Mara says it was there when he bought it. Len bought it new.' },
      { when: heard('clicks-school'), text: 'Her first change as a coach was to pull down the curtain. Drivers have to look each other in the eye when they get out.' },
      { when: heard('clicks-key'), text: 'The last thing she did before she left was to put the seat in the blue car all the way back. She says it might as well be comfortable in there for the computer.' },
    ],
    moods: [
      [72, 'She can tell from your shoulders which way you’re going to go. She’s told you how.'],
      [55, 'She gives you the little nod drivers give each other across a collecting area.'],
      [45, 'She’s still trying to work out how much you want to know.'],
      [0, 'She’ll talk racing with you. Anything else and she looks for Len.'],
    ],
  },

  tabloid: {
    age: 55, from: 'Southend, England',
    line: 'Has the headline first, and then looks for the story that goes under it.',
    traits: ['Loud', 'Quick', 'A gentleman, he says'],
    bio: [
      { text: 'Gordon writes for Full Course, a paper that people read on the train and leave on the seat. He gets one page and nine minutes. He has been doing it for thirty years, and he has never once been late with it, or early.' },
      { text: 'He writes the headline before the race. If the race does not fit, he is very sorry for the race.' },
      { at: 60, text: 'His wife reads everything that he writes before it is printed. If she thinks that it is unkind she puts it in the bin, and he has to start again. He says that the bin has saved a lot of people, and that none of them will ever know.' },
      { at: 74, text: 'He wanted to write about cricket. There was no space at the cricket desk, so he said that he would do cars until there was. That was the first year. He still asks.' },
      { when: heard('sim-three'), text: 'He once wrote "Game over" about you, before your first race, and he waited years to use it. It is in a frame now. He tells people that it was his idea.' },
    ],
    moods: [
      [70, 'He would never say that he likes you. He says it to everybody else.'],
      [55, 'He looks for you first when he comes in on a Friday. He says that it is for work.'],
      [35, 'He writes about you when it is short.'],
      [0, 'He has three headlines ready about you, and none of them is nice.'],
    ],
  },

  clerk: {
    age: 33, from: 'Kettering, England',
    line: 'Has written your name more often than you have.',
    traits: ['Careful', 'Early', 'Sorry in advance'],
    bio: [
      { text: 'Neil works for a company that answers other people\'s post. It looks after nine racing drivers, two cooks and a man who reads the weather. There is a box of cards for each of them, and a number on the wall that says how many went out yesterday.' },
      { text: 'He writes on the bus. He once wrote to the council about the stop, because there was nowhere to sit, and they put in a bench. Until Carol, it was the only letter of his that had ever done anything.' },
      { at: 62, text: 'He keeps the real letters, the ones that people send in. He is supposed to throw them away. They are in his mother\'s spare room, in shoeboxes, and they are in order.' },
      { when: heard('purdy-box'), text: 'Six years ago he knocked a man off his bicycle, in the rain. The man was fine. Neil walked home and left the car where it was, and ever since then he has told people that he likes the bus.' },
      { when: heard('purdy-keys'), text: 'He lost his job for writing fourteen letters. He drove there to fetch the last of his things, and he drove home again, and nobody at work had known that he could.' },
      { when: heard('purdy-bus'), text: 'He still has a seat that he likes on the bus, on the left, near the front, where you can see the driver\'s hands.' },
      { when: heard('purdy-soup'), text: 'He was in your car park for an hour and ten minutes, with the engine off. Then it was on. His mother watched from the canteen, and she did not wave, because she did not want to put him off.' },
    ],
    moods: [
      [75, 'He used to know what you would say. Now he asks you, and he likes that better.'],
      [58, 'He brings your post himself. There is still a van for that.'],
      [40, 'He is trying to work out where you are different from the letters.'],
      [0, 'He sends your post in the van.'],
    ],
  },

  nurse: {
    age: 58, from: 'Kelso, Scotland',
    line: 'Drove for three days to say thank you, because the telephone would have been rude.',
    traits: ['Brisk', 'Kind', 'Reads the small print'],
    bio: [
      { text: 'Carol is a nurse who goes to people, because most of the people on her round cannot come to her. There are forty of them, up hills and down tracks. When she stopped driving she did it by bus and on foot. It took twice as long, and she did not miss anybody.' },
      { text: 'One morning in the fog a van came round a corner on her side of the road, and she ended up in a hedge. She was in it for an hour and a half. She took her own pulse, to pass the time. The man from the van was crying, so she talked to him through the window until somebody came.' },
      { when: heard('purdy-keys'), text: 'She has taught two of her own children to drive, and Neil. She says that Neil was the slowest, and the only one who said thank you to the car.' },
      { when: heard('purdy-soup'), text: 'She only made one change when she copied out his letter. He had put "if you feel like it" at the end, and she left that off.' },
    ],
    moods: [
      [60, 'She has told all forty of them about you. Some of them have been told twice.'],
      [40, 'She sends you a card at Christmas. It is a proper one, and she has signed it herself.'],
      [0, 'She is polite about you, and she changes the subject.'],
    ],
  },

  chauffeur: {
    age: 61, from: 'Zwolle, the Netherlands',
    line: 'Has never been late, and nobody has ever seen her hurry.',
    traits: ['Calm', 'Blunt', 'Always parked facing out'],
    bio: [
      { text: 'Jet drove an ambulance for thirty-one years. Then she was retired, and that lasted for nine days. On the tenth she drove her neighbour to the dentist, and he had not asked to go.' },
      { text: 'She tells you about people the way that you hand them to a doctor. How old, what happened, what she saw. She does it in shops. The man at the bakery is fifty, standing up, a bit pale, says that he is fine.' },
      { at: 62, text: 'She will not park with the nose to the wall. She says that you never know. She does it at home as well, and she lives next to a canal.' },
      { at: 78, text: 'People used to bring flowers to the ambulance station, for whoever had been driving that night. She always said that it was somebody else. She did not want to be told anything with the flowers.' },
      { when: (n) => heard('jet-page')(n) || n.answers?.['jet-key']?.[0] === 0, text: 'She began her book on the night that you were born. Before that she had never written anybody down.' },
    ],
    moods: [
      [78, 'She would drive you anywhere. It would take fourteen minutes.'],
      [60, 'She has started to tell you things without being asked, and she looks at the road while she does it.'],
      [45, 'She likes you. She has said that you are quite good at sitting still, for somebody who does that for a living.'],
      [0, 'She drives, you sit, and the radio is on.'],
    ],
    away: { role: 'Used to drive you to the track', mood: 'Somebody else drives you now. He brakes early. You still get in at the front.' },
  },
};

// ---------------------------------------------------------------------------
// People somebody else tells you about
// ---------------------------------------------------------------------------

export interface FarPerson {
  id: string;
  name: string;
  from?: string;
  /** Known once this scene has been answered. */
  met: string;
  /** Their name, as the memories about them have it. */
  named: RegExp;
  role: (n: NarrativeState) => string;
  line: (n: NarrativeState) => string;
  traits: [string, string, string];
  bio: Paragraph[];
  mood: (n: NarrativeState) => string;
}

export const FAR_PEOPLE: FarPerson[] = [
  {
    id: 'pia', name: 'Pia', met: 'fan-letter', named: /\bPia\b/,
    role: (n) => (heard('kid-grown')(n) ? 'National karting champion' : heard('kid-spanner')(n) ? 'Builds karts' : 'Races karts'),
    line: (n) => (heard('kid-ninth')(n) ? 'Was ninth once. You had to be there.'
      : heard('kid-spanner')(n) ? 'Took her kart apart on the living room carpet, and put it back together faster.'
        : 'Came last in every race she had ever done, and wrote to ask you when it starts working.'),
    traits: ['Purple ink', 'Does not give up', 'Asks why'],
    bio: [
      { text: 'Pia wrote to you care of Walt, because his was the only address that she could find. She had finished last in every kart race that she had ever been in. She was not asking for a signed photograph. She wanted to know what to do about it.' },
      { when: heard('kid-visit'), text: 'She came to see your car, and she got underneath it. She asked Owen why the floor was not lower at the back. Owen had to go away and check.' },
      { when: heard('kid-ninth'), text: 'She finished ninth out of ten, and the tenth one had lost a wheel. She did two more laps after the flag, because nobody had ever told her what you do when you are not last.' },
      { when: heard('kid-spanner'), text: 'She stopped racing and took the kart to pieces instead. When she had put it back together her cousin won in it. She wrote to ask you if that counts. It does.' },
    ],
    mood: (n) => (n.arcs?.kid?.done ? 'She still writes, and it is still in purple.' : 'You owe each other a letter.'),
  },
  {
    id: 'ada', name: 'Ada Marsh', met: 'junior-shadow', named: /\bAda\b/,
    role: (n) => (heard('junior-grid')(n) || heard('junior-carpets')(n) ? 'Formula 3 driver' : 'Young driver'),
    line: () => 'Followed you for a weekend with a notebook, and wrote down who you said good morning to.',
    traits: ['Quick', 'Watchful', 'Says very little'],
    bio: [
      { text: 'Ada is quick, and nobody would talk to her, because her family had no money. Walt had never asked you for a favour before, and this was it. She followed you for a weekend and she did not say a word. She filled a whole notebook.' },
      { when: heard('junior-race'), text: 'Her first Formula 3 race came because somebody else had a cold. She finished twentieth. She did not ring her mother, and she did not ring Dominic. She rang you.' },
      { when: (n) => heard('junior-carpets')(n), text: 'Her father sells carpets. He put her on the side of his van, and a lap was paid for by every carpet that he sold. That is how she got her seat, and that is why there was a rug on the car.' },
      { when: heard('junior-grid'), text: 'She has a full season in Formula 3. There is a number written on the inside of her glove, where nobody is supposed to see it. It is yours.' },
    ],
    mood: (n) => (n.arcs?.junior?.done ? 'When people ask who helped her, she says that somebody saved her a chair.' : 'She has not said much yet. She is watching.'),
  },
];

// ---------------------------------------------------------------------------
// The people who run the Formula 1 teams
// ---------------------------------------------------------------------------

export interface PrincipalProfile {
  age: number;
  line: string;
  traits: [string, string, string];
  /** The first is for anybody. The others need their trust. */
  bio: [string, string, string];
}

export const PRINCIPALS: Record<string, PrincipalProfile> = {
  mclaren: {
    age: 57, line: 'Used to run ferries. Has never been late for anything that mattered.',
    traits: ['Calm', 'Punctual', 'Shy of parties'],
    bio: [
      'Duncan ran the timetable for a ferry company in the north of Scotland, where four minutes late means that an island has no milk. Somebody told him that racing teams worry about tenths of a second, and he thought that it sounded like a rest.',
      'He knows the name of everybody\'s children, and he never knows where he has parked. He has walked home from the factory more than once, and only remembered the car when he got to the front door.',
      'He leaves every party by the kitchen. After a win you will find him in the empty garage, sweeping. If he hands you the other broom, he is very pleased with you.',
    ],
  },
  ferrari: {
    age: 44, line: 'Speaks so quietly that the whole room leans in.',
    traits: ['Quiet', 'Sharp', 'Cooks when worried'],
    bio: [
      'Giulia was a lawyer, and she won her cases with the second question. The first one, she says, is only there so that people relax. She does the same thing in meetings about tyres.',
      'She cooks when she is worried. The people in the factory kitchen know how a season is going by whether or not they have been asked to leave it.',
      'When she was twenty she could have sung for a living. She says that racing was the quieter choice. If you stand by the stairs at the end of a good Sunday you can hear what the opera houses missed.',
    ],
  },
  'red-bull': {
    age: 66, line: 'Learned to make decisions on a mountain, at night, in the snow.',
    traits: ['Steady', 'Blunt', 'Collects stones'],
    bio: [
      'Wolfgang spent twenty years in a mountain rescue team, deciding things in the dark with half the facts. He says that a pit wall is the same job with better chairs.',
      'He goes for a walk before every race, and he comes back with a small stone in his pocket. There is a jar of them in his office. He will not say what they are for.',
      'There is one stone for every driver who has trusted him with a season. He has shown you which one is yours. It is an ugly one. He says that he looked for a long time to find one that stubborn.',
    ],
  },
  mercedes: {
    age: 52, line: 'Believes that when a job is done properly, nobody notices.',
    traits: ['Precise', 'Early', 'Says thank you'],
    bio: [
      'Katrin used to design railway signals. If she had done it well, nothing happened at all, and three hundred people got home for dinner. She runs a racing team on the same idea.',
      'She sends her messages at ten past five in the morning, and she is honestly surprised when anybody answers. They are always two lines long. The second line is always "thank you".',
      'She taught herself to juggle, to stop herself interrupting people. She does not need to do it any more. But when the two of you talk about next year, there is sometimes an orange in the air.',
    ],
  },
  'aston-martin': {
    age: 69, line: 'Taught history for twenty-six years, and still marks in red.',
    traits: ['Patient', 'Long stories', 'Cannot retire'],
    bio: [
      'Miles was a history teacher who ran the motor club in the old bicycle shed. Three of the children from that shed work for him now. They still call him sir, by accident, in front of people.',
      'He tells very long stories, and sooner or later you notice that they are about you. By then he has usually left the room.',
      'He has tried to retire twice. Both times he was back within a month. He says that he had reorganised the garden, and that the garden had asked him to stop.',
    ],
  },
  williams: {
    age: 38, line: 'Could mend a tractor before she could see over the wheel of it.',
    traits: ['Warm', 'Quick', 'Loud laugh'],
    bio: [
      'Siân grew up on a sheep farm in Wales, a long way from anybody who could mend things, so she learned to. She is one of the youngest people ever to run a team, and she would love to be asked about something else.',
      'She laughs very loudly, and she gets angry very quietly. New people sometimes mix the two up.',
      'She rings the farm after every race. Her father only ever has one question, and it is whether everybody got home. She says that it is the best question she hears all week, and she has started asking it herself.',
    ],
  },
  'racing-bulls': {
    age: 36, line: 'Nearly a professional goalkeeper. Still stands like one.',
    traits: ['Honest', 'Young', 'Writes letters'],
    bio: [
      'Matteo was a goalkeeper, and almost a good one. He says that it was the right training. You stand very still for a long time, and then everybody in the world is looking at you.',
      'He writes a letter to every new driver before they have turned a lap. At the end of the season he asks for it back, and the two of you read it together. It is his favourite day of the year.',
      'His hands shake before every start, and he keeps them in his pockets. He told you that himself. He wanted you to know that it never goes away, and that you can do the job anyway.',
    ],
  },
  audi: {
    age: 45, line: 'Used to build bridges. Draws every problem as one.',
    traits: ['Logical', 'Modest', 'Always has a pencil'],
    bio: [
      'Lena built bridges, and she says that nobody has ever clapped for a bridge. Then she went to a race, and four people changed a wheel, and a whole grandstand stood up. She sent off for the forms on Monday.',
      'She draws every problem in the same way, with you on one bank and the thing that you want on the other. There is nearly always a very small boat, in case the bridge does not work.',
      'Twice a year she goes a long way out of her way to drive over the first bridge that she ever built. She slows down in the middle. You are the second person that she has told.',
    ],
  },
  alpine: {
    age: 43, line: 'Ran a travelling circus, and says this is one with fewer animals.',
    traits: ['Cheerful', 'Late for lunch', 'Remembers birthdays'],
    bio: [
      'Théo ran a travelling circus: sixty people, nine lorries, a new town every few days, and a show that had to start on time. When he saw his first Grand Prix he said, "I know how to do this."',
      'He is an hour late for everything that is not a race. He has never once been late for a race. Nobody can explain it, and he does not think there is anything to explain.',
      'In his jacket there is an old photograph of the circus, and on the back of it are the birthdays of everybody in it. He has added the garage, person by person. You are in the corner, in green ink.',
    ],
  },
  haas: {
    age: 61, line: 'Never uses a long word when there is a short one standing near it.',
    traits: ['Plain', 'Careful', 'Takes the stairs'],
    bio: [
      'Dale flew small planes over big fields for a living, and in the end he bought the airfield. He came to racing to see what all the noise was. He stayed because somebody asked him to hold a wheel.',
      'He keeps a notebook with two columns, "Got" and "Need", and he shows it to anybody who asks. He says that keeping a secret costs money, and that he would rather spend the money on the car.',
      'He will walk up eleven floors, and he will tell you that it is for his knees. It is not. He is afraid of lifts. He told you so himself, somewhere around the ninth floor.',
    ],
  },
  cadillac: {
    age: 47, line: 'Started out answering emergency calls in the middle of the night.',
    traits: ['Unshakeable', 'Friendly', 'Sends postcards'],
    bio: [
      'Marisol answered emergency calls on the night shift in El Paso. She learned to ask short questions, and to sound as if everything was going to be all right. She still does both of those, usually on lap one.',
      'She learns one sentence of the language in every country on the calendar. It is never "hello". It is always "this is delicious, who made it?" She has friends in a great many kitchens.',
      'She has a list of all the people who ever told her no, and she sends each of them a postcard from every race. It is not revenge. A few of them have started to write back.',
    ],
  },
};

/** For the junior teams, which nobody wrote by hand. One each, in roster order. */
export const JUNIOR_PASTS: readonly string[] = [
  'was a school bus driver for eleven years, and still counts everybody on and off the truck.',
  'used to repair church organs, and can hear a loose bolt from the other end of the pit lane.',
  'ran a bakery, and thinks that five in the morning is late.',
  'was a ski teacher, and has never been able to explain anything without bending both knees.',
  'came to racing as a cook. The food was so good that nobody would let the cook go home.',
  'was a referee, and is quite used to being shouted at by people in shorts.',
  'mended lighthouses, and says that a junior team is less lonely, but only a little.',
  'was a driving examiner, and has failed two people who later won championships.',
  'sold hearing aids, and then sold earplugs, and then thought about who was buying them.',
  'was a drummer in a band that was nearly famous, and still taps out every pit stop on the wall.',
  'grew flowers, and will tell you that young drivers are the same. Too much water is worse than too little.',
  'was a postal worker, and knows every short cut to every circuit in Europe.',
  'taught swimming, and has pulled a lot of people out of deep water without making a fuss about it.',
  'bought the team by accident at an auction, while trying to buy a van.',
  'was an air traffic controller, and cannot understand why anybody finds twenty-two cars confusing.',
  'made clocks, and has never told a driver a lap time without looking slightly sad about it.',
  'was a stage manager in a theatre, and says "and go" very quietly at every start.',
  'worked nights as a baker\'s driver, and has seen more sunrises than anybody else in the paddock.',
  'was a geography teacher, and wins every quiz that this championship has ever held.',
  'ran a boat yard, and still calls the back of the car the stern.',
  'was a translator, and can say "it was the other driver\'s fault" in nine languages.',
  'built stage sets for the opera, and says that a racing car is the first thing that never needed painting twice.',
  'was a vet for farm animals, and is not frightened of anything that kicks.',
  'ran the lost property office at a railway station, and has never lost a wheel nut.',
];

export const JUNIOR_WAYS: readonly string[] = [
  'There is a rule in this team that nobody talks about a race until everybody has eaten something.',
  'There is a chair by the door of the truck that is only for drivers with something to say. There is no time limit on it.',
  'The team has a bell. It has been rung twice, and nobody will say what the second time was for.',
  'Every driver who leaves the team signs the inside of the truck. Some of the names up there are worth reading.',
  'The meeting after a race always begins with one good thing. On some Sundays that takes a while.',
  'Bad news in this team is always delivered standing up, and good news is always delivered with cake.',
  'Nobody in this team is allowed to say "we were unlucky" more than once in a season.',
  'The office is a table at the back of the truck, and the door has been open for so long that it no longer shuts.',
  'There is a photograph of last place on the wall, in a very nice frame. "So that we say hello to it on the way past," the team says.',
  'Drivers here clean their own visors. It is not about the money.',
  'There is one question at the end of every day here. "What do you know now that you did not know this morning?"',
];

export const JUNIOR_WORDS: readonly (readonly [string, string, string])[] = [
  ['Fair', 'Tired', 'Good with nerves'], ['Strict', 'Funny', 'Never sits down'], ['Gentle', 'Organised', 'Hates waste'],
  ['Loud', 'Generous', 'Bad at names'], ['Careful', 'Kind', 'Reads the rules'], ['Restless', 'Hopeful', 'Always cold'],
  ['Wise', 'Slow to praise', 'Means it'], ['Practical', 'Curious', 'Fixes the kettle'], ['Tough', 'Fair', 'Soft about dogs'],
];

export const JUNIOR_HOPES: readonly string[] = [
  'The dream is simple. It is to be sitting on a sofa one Sunday, with the television on, pointing at a Formula 1 car and saying, "That one was ours."',
  'Good drivers leave, because that is what a junior team is for. You have been told, very quietly, that it does not get easier.',
  'There is a list of drivers who should have made it and did not. You were shown it once. "You are not going on this," you were told.',
  'There is not much money, and there never has been. You have found out that some winters, the boss is the only person who does not get paid.',
  'The biggest fear in this team is not coming last. It is a driver who goes home and never says what was wrong.',
  'There was an offer to go to Formula 1, years ago. The answer was no. "Somebody has to be here when they arrive."',
  'You have been trusted with the key to the truck. As far as anybody can remember, that has never happened before.',
];

export const BOSS_MOODS: Moods = [
  [85, 'Would build the whole team around you, and has said so out loud.'],
  [68, 'Trusts you with the car, and tells other people to do the same.'],
  [52, 'Happy to have you here.'],
  [38, 'Watching, and has not decided about you yet.'],
  [22, 'Has begun to look at who else is free next season.'],
  [0, 'Talks to you about results, and only about results.'],
];

// ---------------------------------------------------------------------------
// Drivers the game made up
// ---------------------------------------------------------------------------

/** Never for anybody on the real entry list. */
export const MADE_UP_DRIVERS: readonly string[] = [
  'Eats the same sandwich before every race, and will not say what is in it.',
  'Learned to drive on a frozen lake, and still looks happiest when the car is sideways.',
  'Reads detective stories on the grid, and has never once guessed who did it.',
  'Has a little brother who holds up a scoreboard at every race. He is not always kind.',
  'Writes a letter home after every race. Nobody writes letters any more, and they know that.',
  'Walks round every track the night before, alone, with their shoes in their hand.',
  'Is studying to be an architect by post, and does the homework in the truck.',
  'Gives every car a name. They have all been called Susan.',
  'Can sleep anywhere, and has been found asleep in a stack of tyres.',
  'Used to race bicycles, and still shaves their legs out of habit.',
  'Whistles inside the helmet. The engineers have asked them to stop. They do not know that they are doing it.',
  'Keeps every broken part, and has a wall of them at home with the date on each one.',
  'Says good morning to every marshal on the way to the grid, by name.',
  'Plays the piano quite badly and very loudly on the night before a race.',
];
