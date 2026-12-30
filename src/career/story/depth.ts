import type { NarrativeState } from '../CareerState';
import type { StoryPerson } from './people';

/**
 * What the made-up people want, what frightens them, who they are to each other,
 * and what is different for them because of the player.
 *
 * A profile says who somebody was before the career began. This is the part that
 * moves. Each list is read from the top and the LAST line that is true today is
 * the one on the page, so an answer given in a conversation can be seen there
 * the same evening, and years later.
 */

/** `open` is still wanted, `done` is had, and `lost` is not going to happen now. */
export type WantState = 'open' | 'done' | 'lost';

export interface Step {
  text: string;
  /** How close they have to be to the player before this is on the page. */
  at?: number;
  when?: (n: NarrativeState) => boolean;
  /** For something wanted. Left out, it is still open. */
  state?: WantState;
}

export interface Tie extends Step { to: string }

export interface Depth {
  wants: Step[];
  fears: Step[];
  ties: Tie[];
  /** Everything here that is true is shown, newest idea last. */
  changed: Step[];
}

/** Every scene and answer these pages lean on, so that a check can see that they exist. */
export const MENTIONED: [id: string, picks: number[]][] = [];

/** Whether a scene has been answered, in any season, and with one of these answers if any are given. */
const said = (id: string, ...picks: number[]): ((n: NarrativeState) => boolean) => {
  MENTIONED.push([id, picks]);
  return (n) => Object.entries(n.answers ?? {}).some(([key, [choice]]) =>
    (key === id || key.startsWith(id + '@')) && (picks.length === 0 || picks.includes(choice)));
};

/** Whether the player has this person in their career yet. */
const met = (who: StoryPerson) => (n: NarrativeState): boolean =>
  n.bonds?.[who] !== undefined || (n.moments ?? []).some((m) => m.who === who);

const both = (...tests: ((n: NarrativeState) => boolean)[]) => (n: NarrativeState): boolean => tests.every((t) => t(n));
const either = (...tests: ((n: NarrativeState) => boolean)[]) => (n: NarrativeState): boolean => tests.some((t) => t(n));
/** True until the next thing happens to it. A page says where something is now, and not everywhere it has been. */
const until = (now: (n: NarrativeState) => boolean, ...then: string[]): ((n: NarrativeState) => boolean) => {
  const later = either(...then.map((id) => said(id)));
  return (n) => now(n) && !later(n);
};

const clubResult = (practice: number, radio: number) => both(
  either(said('clicks-school'), said('clicks-key')), said('clicks-foot', practice), said('clicks-thumb', radio),
);

export const DEPTH: Record<StoryPerson | 'pia' | 'ada', Depth> = {
  engineer: {
    wants: [
      { text: 'To get to a Sunday evening and find that he was right about all of it.' },
      { when: said('number-ask'), text: 'One weekend when every number that he wrote down on the Friday is still true on the Sunday. It has not happened yet.' },
      { when: said('number-near'), text: 'One weekend when every number that he wrote down on the Friday is still true on the Sunday. He has been one car away from it.' },
      { when: said('number-wrong'), state: 'done', text: 'He used to want one weekend when all of his numbers were right. He has stopped waiting for it. The part that he always gets wrong is you, and he has decided that he likes that.' },
      { when: said('number-right'), state: 'done', text: 'One weekend when every number that he wrote down on the Friday was true on the Sunday. He got it, and you were driving.' },
      { when: said('number-after'), text: 'To teach Joss everything that he knows, while he is still young enough to be told that he is wrong.' },
    ],
    fears: [
      { at: 58, text: 'That you will be hurt by something that he did not check. When everybody else has gone to dinner he goes round the car once more, and he thinks that nobody has noticed.' },
      { at: 58, when: said('ines-goes'), text: 'That he left too soon, and that you will never say so. The desk did have a window, and all of it was car park.' },
    ],
    ties: [
      { to: 'mentor', text: 'Walt rings him when he cannot get hold of you. Owen has learned a great deal about tomatoes.' },
      { to: 'manager', text: 'He thinks that Dominic talks too much. Dominic thinks so too. It is the only thing they have ever agreed about.' },
      { to: 'manager', when: said('dom-page'), text: 'He checks the sums for Dominic now. Dominic asked him to. Owen has not found anything, and he has not stopped looking.' },
      { to: 'journalist', text: 'Hanne asks him for one sentence after every race. Owen gives him a number.' },
      { to: 'mechanic', when: met('mechanic'), text: 'Nuno checks the bolts, and Owen checks that Nuno has checked them. Nuno knows. Once a year he leaves a loose one, so that Owen feels needed.' },
      { to: 'standin', when: said('joss-first'), text: 'He gave Joss his headset when he left. Joss gave it back cleaned, with a label on it.' },
      { to: 'standin', when: said('number-after'), text: 'He is teaching Joss his job. He stands behind him with his hands in his pockets, and he finds that very hard.' },
      { to: 'pia', when: said('kid-visit'), text: 'Pia asked him why the floor of the car was not lower at the back. He still has not got an answer that he likes.' },
      { to: 'producer', when: said('film-stick'), text: 'He has measured the stick that belongs to Priya. It is four metres and eleven centimetres. He stands at four metres and twelve.' },
    ],
    changed: [
      { when: said('f3-arrival', 2), text: 'On your first day you asked him for all of the data. He has never got over it. He adds a folder every month.' },
      { when: said('mech-first', 2), text: 'There is a test on the spanner wall, and you are the only driver who has passed it. He has told every driver since.' },
      { when: until(said('late-sum'), 'late-habits', 'late-two', 'late-three'), text: 'At the front of his folder there is a sheet with a sum about you on it. Everybody else has forty thousand laps, and you have nine hundred.' },
      { when: until(said('late-habits', 0), 'late-two', 'late-three'), text: 'At the front of his folder there is a sheet with a sum about you on it. It has a date on it, and a time, and what he had for lunch.' },
      { when: until(said('late-two', 0), 'late-three'), text: 'His sum about you is on the garage wall, next to the fire notice. It is still right.' },
      { when: said('late-three', 0), text: 'His sum about you is crossed out, and both of you have signed it. It is the only page that he looks at for fun.' },
      { when: said('first-points', 2), text: 'The good biscuits are gone. He opened them on the day that you scored your first points.' },
      { when: said('open-near-miss', 1), text: 'There is a photograph of a wheel nut on the crew\'s wall. You all know what it cost.' },
      { when: said('ines-stayed'), text: 'He said no to a bigger team, and to a desk with a window.' },
      { when: said('ines-terms', 0), text: 'You promised to believe him about the tyres, and he has never once had to remind you.' },
      { when: said('ines-window', 1), text: 'He has a window. You got it for him.' },
      { when: said('ines-back', 0, 1, 2), text: 'He came back, and his chair was where he had left it.' },
      { when: said('half-ines', 2), text: 'He keeps a list of his own mistakes. You are the only person he has ever shown it to.' },
      { when: said('end-ines-yes', 0), text: 'There is a plan in a frame over his desk, with a tea stain on round four.' },
      { when: said('number-right'), text: 'In his drawer there is one sheet of paper with nothing crossed out on it.' },
    ],
  },

  mentor: {
    wants: [
      { text: 'To open the gate of the kart club every Saturday, for as long as somebody is standing outside it.' },
      { when: said('walt-letter'), text: 'To keep the kart club. Somebody else wants the land that it stands on.' },
      { when: said('walt-shut'), state: 'lost', text: 'The kart club. It has gone, and he still has the key in his pocket.' },
      { when: either(said('walt-keys'), said('walt-gnomes')), state: 'done', text: 'Somewhere for the children to drive on a Saturday. He has got it, and it is safe.' },
      { when: said('sunday-gate'), text: 'To find out what a person does with a Saturday. The gate opens without him these days.' },
      { when: said('sunday-here'), state: 'done', text: 'To stand next to your car while the engine is running. He has done it now. He says that it was LOUD, and that he would like to do it again.' },
    ],
    fears: [
      { at: 58, text: 'Being the one who has to tell you something bad. He will talk about soup, or greenfly, and hope that you work it out.' },
      { at: 58, when: said('sunday-quiet'), text: 'Getting old, and other people noticing before he does. He has put a rail on the stairs. He says that it is for the dog.' },
    ],
    ties: [
      { to: 'engineer', text: 'He calls Owen "the clever one", and he says it to his face.' },
      { to: 'manager', text: 'He sends Dominic a marrow every autumn. Dominic does not know what to do with a marrow, and he has never dared to ask.' },
      { to: 'manager', when: said('dom-page'), text: 'He reads the small print of everything that Dominic sends you. Dominic now posts him a copy, to save time.' },
      { to: 'journalist', text: 'He reads what Hanne writes out loud, to the dog. If the dog leaves, he rings Hanne and tells her.' },
      { to: 'pia', when: said('fan-letter'), text: 'He was the only address that Pia could find. He says that it is the best mistake that the post office ever made.' },
      { to: 'ada', when: said('junior-shadow'), text: 'He asked you to find Ada a chair. He had already told her that you would.' },
    ],
    changed: [
      { when: said('the-letters', 0), text: 'The folder with the nineteen letters in it is under the driver\'s seat of his van, next to the jack.' },
      { when: said('the-letters', 1), text: 'He burned the folder with the nineteen letters in it, in an oil drum. He read them all once more first.' },
      { when: said('the-letters', 2), text: 'Nineteen teams get a letter from him after every race, with your result in it. Two of them have started to write back.' },
      { when: said('kart-roof', 1), text: 'You promised the kart club a roof. The bucket is still there. He has measured the roof, only to know.' },
      { when: said('sim-push', 1), text: 'He tells every child who goes into the tyres about somebody who pushed a kart the whole way back, and then said thank you to it.' },
      { when: said('first-podium', 0), text: 'He drinks his tea out of a picture of you, dropping a trophy.' },
      { when: said('aim-walt'), text: 'Your name has been on the blackboard by the tea urn. The soup had to go on a paper bag.' },
      { when: said('low-tap'), text: 'The run without points is over, and he has washed up all the mugs. Even the one with the clown.' },
      { when: said('film-sheet'), text: 'The kart club has watched a film about you on a bedsheet, twice. The sheet has been washed since, and he is sorry about that.' },
      { when: said('walt-shut', 0), text: 'The trophies from the old club are on your wall. He says that they are on loan.' },
      { when: said('walt-keys', 0), text: 'The club is still there, and there is a corner on it with your name. It is the one where you always ran wide.' },
      { when: said('walt-keys', 1), text: 'The club is still there, and there is a corner on it called Hargreaves. He goes the long way round so that he can walk past the sign.' },
      { when: said('walt-keys', 2), text: 'The club is still there, and it has a kart with your name on the side. There is a queue for it.' },
      { when: said('walt-gnomes'), text: 'There is a kart club behind a garden centre. It has sixteen gnomes, and it did have seventeen.' },
      { when: said('walt-stopped', 2), text: 'He has a paddock pass and a chair. He wears the pass to the paper shop.' },
      { when: said('f1-win', 1), text: 'He has a passport. He got it because you won a Grand Prix, and told the whole world that he was coming to the next one.' },
      { when: either(said('sunday-ward', 0), said('sunday-phone', 1)), text: 'One of your mechanics opens the gate at the club on Saturdays, and talks to the padlock.' },
      { when: said('sunday-here', 1), text: 'There is a stool in your garage that nobody else sits on.' },
      { when: said('end-walt-yes', 2), text: 'The cloth from the blackboard hangs in Mrs Pugh\'s kitchen. He has been round to look at it more than once.' },
    ],
  },

  manager: {
    wants: [
      { text: 'To be in the room where the big decisions get made, with his own name on the chair.' },
      { when: said('room-bench'), text: 'To get through one door. He has been sitting on the bench outside it for years, and you are the first person that he has told.' },
      { when: said('room-out'), state: 'done', text: 'To be in the room. He has been in it now. There is a jug of water, and no window. He would rather be in your garage.' },
    ],
    fears: [
      { at: 58, text: 'That one day you will find out what something cost him. He would sooner pay for it himself, and buy you lunch.' },
      { at: 58, when: said('dom-page'), text: 'That you will read something before he has told you about it. So he tells you everything now, twice.' },
    ],
    ties: [
      { to: 'engineer', text: 'He shows Owen the figures before he shows them to you. Owen finds the mistakes, and Dominic calls it teamwork.' },
      { to: 'mentor', text: 'He gets a marrow from Walt every autumn. There are five of them in his office now. He is too polite to say anything.' },
      { to: 'mentor', when: said('dom-page'), text: 'He is a little afraid of Walt, who reads the small print. He says that it has made him a better man, and that he did not enjoy it.' },
      { to: 'journalist', text: 'He has been trying to buy Hanne breakfast for years. She always pays for her own.' },
      { to: 'mechanic', when: met('mechanic'), text: 'Nuno has mended his car four times. Dominic has tried to pay him five times.' },
    ],
    changed: [
      { when: said('contract-napkin', 0), text: 'There is a napkin in his office with your name on it. A lawyer has laminated it.' },
      { when: said('contract-napkin', 1), text: 'There is a napkin in his office with two numbers on it. The bigger one is in your writing.' },
      { when: said('contract-napkin', 2), text: 'He tells the story of the napkin at every breakfast. In his version it was a tablecloth.' },
      { when: said('f2-win', 1), text: 'He knows where the button is that turns his telephone off. You showed him. He has used it once.' },
      { when: both(said('dom-page'), (n) => !n.flags['dom-away']), text: 'He takes ten per cent. He reads you every number out loud, and he waits until you say yes.' },
      { when: said('dom-back'), text: 'You let him go, and then you gave him his job back. He has framed neither of those letters, and he has kept them both.' },
      { when: said('half-dominic', 2), text: 'You noticed that he orders fish when he is worried. He has started to worry in soup, to throw you off.' },
      { when: said('end-dominic-no', 2), text: 'You told him that you do not like lobster. It has saved both of you a great deal of money.' },
      { when: said('film-calls', 1), text: 'He looks after Malcolm and takes no fee for it. He says that it feels like a cold bath, and that he has started to like them.' },
      { when: said('back-dom-promise'), text: 'There are four hundred T-shirts in his hall with a sentence of yours on the front. He has to go in sideways.' },
      { when: said('room-out', 1), text: 'The pass from the big meeting is on the nail behind his door, with all the others. It is a bigger nail.' },
      { when: said('room-out', 2), text: 'He gave his chair in the big meeting to somebody who was waiting on the bench. They have breakfast on Thursdays.' },
    ],
  },

  journalist: {
    wants: [
      { text: 'To be told one true thing a day. On some days it takes her until the evening.' },
      { when: said('hanne-piece', 0, 1), text: 'To write one long piece about you, and to get it right.' },
      { when: said('hanne-drawer', 1), state: 'lost', text: 'To print the long piece about you. It is in a drawer, because you asked her to leave it there.' },
      { when: said('hanne-printed'), state: 'done', text: 'To write one long piece about you, and to get it right. She has read it again since, and she has not wanted to change a word.' },
      { when: said('desk-offer'), text: 'To find out if she is allowed to stop travelling, and if she wants to.' },
      { when: said('desk-answer'), state: 'done', text: 'She was offered a desk, and home at six every evening. What she wanted was ten past four on a Sunday, and she has it.' },
    ],
    fears: [
      { at: 58, text: 'The quiet when she sits down at a table. She thinks that one day it will not stop.' },
      { at: 58, when: said('desk-answer'), text: 'Being good at the wrong thing. She was, for a week, and she has not forgotten how easy it was.' },
    ],
    ties: [
      { to: 'mentor', text: 'She once rang Walt for one short quotation, and came away with eleven pages. She has kept all of them.' },
      { to: 'manager', text: 'She has never let Dominic buy her breakfast. He takes it badly, every time.' },
      { to: 'engineer', text: 'She trusts Owen more than anybody else in the paddock, because Owen has never once tried to make her like him.' },
      { to: 'mechanic', when: met('mechanic'), text: 'Nuno once gave her an interview. It was four words long. She thinks that it is the best one she has ever done.' },
      { to: 'ada', when: said('junior-grid'), text: 'She was the first person to print Ada\'s name, and she spelled it out loud, twice, to be sure.' },
    ],
    changed: [
      { when: until(said('kart-list'), 'kart-two', 'kart-three'), text: 'She has a list of drivers from kart clubs. She wrote one page about each of them, and you are number twelve.' },
      { when: said('kart-two', 1), text: 'There is a second page about you in her notebook. It used to say "number twelve" at the top. She crossed that out.' },
      { when: said('kart-three', 0), text: 'Eleven people who used to race karts come for a coffee once a year. You asked them, and she drove the van.' },
      { when: said('aim-hanne'), text: 'There is a sentence of yours in her files, with the results next to it.' },
      { when: said('low-gloves', 1), text: 'She printed one line about how you fold your gloves. Readers have sent you eleven pairs.' },
      { when: said('open-hanne', 0), text: 'You have the first page of one of her notebooks. People have offered her money to see it.' },
      { when: said('open-midfield', 2), text: 'There is one preview in her files with a blank where the sentence about you should be. She is prouder of it than of the others.' },
      { when: said('hanne-trace', 0), text: 'Perrin sold her notebook to pay his rent. He still has his job, because you talked to him first.' },
      { when: said('hanne-printed'), text: 'Nine thousand words about you have been on the front of a paper.' },
      { when: said('film-hanne', 1), text: 'She has tried to let somebody be boring. She lasted nine seconds, and she is working on it.' },
      { when: said('end-hanne-yes', 0), text: 'She printed the names of your whole crew. It took a bigger space than the race did.' },
      { when: said('desk-week', 1), text: 'There is a lamp on her folding table, next to the coffee. She corrects commas under it until ten past four.' },
      { when: said('desk-answer', 2), text: 'There are two chairs in her flat now.' },
    ],
  },

  standin: {
    wants: [
      { text: 'To be the engineer that a driver asks for by name. It is in the yellow folder, with the things that probably will not happen.' },
      { at: 75, state: 'done', text: 'To be the engineer that a driver asks for by name. You did, in front of people. It has moved to the green folder.' },
      { when: said('number-after'), text: 'To run one whole race by himself, with Owen in the building and his headset on the table.' },
    ],
    fears: [
      { at: 55, text: 'The quiet after he has said something on the radio. He counts it. The longest was four seconds, and he still thinks about it.' },
    ],
    ties: [
      { to: 'engineer', text: 'He can say what Owen is going to say about half a second before Owen says it. He has been asked to stop.' },
      { to: 'engineer', when: said('ines-back'), text: 'He kept her chair at the right height for the whole time that she was away.' },
      { to: 'mechanic', when: met('mechanic'), text: 'Nuno calls him "the boy". Joss has not told anybody how much he likes it.' },
    ],
    changed: [
      { when: said('ines-back', 1), text: 'Owen came back, and you kept him as well. There are two chairs now.' },
      { when: said('half-joss', 2), text: 'He has a piece of paper that says "Do not say sorry on the radio". You are the only person who has ever asked about it.' },
      { when: said('aim-joss'), text: 'There is a page in the green folder with your own words on it, and the date. He laminated it.' },
      { when: said('end-joss-yes'), text: 'He has one piece of paper that came true. It is on the wall at his mother\'s house.' },
      { when: said('number-after', 0), text: 'He has run a whole practice from the pit wall, with nobody telling him what to say.' },
    ],
  },

  mechanic: {
    wants: [
      { text: 'A pit stop that is so quick that nobody remembers it.' },
      { at: 56, text: 'For his daughter to come and hear the noise. She wants to be a vet, and she thinks that racing is a silly way to wear out tyres. Only once, and then she can go on thinking it.' },
      { when: said('noise-heard'), state: 'done', text: 'For his daughter to hear the noise. She came. She took her hands off her ears, and she did not put them back.' },
      { when: said('noise-stopped'), state: 'done', text: 'For his daughter to hear the noise. She came on the day that the car stopped, and he says that it was the right day.' },
      { when: said('noise-ear'), text: 'To hear one more thing at five in the morning that no computer has noticed. He has the stethoscope in his top pocket.' },
    ],
    fears: [
      { at: 54, text: 'A wheel that is not on properly. He has dreamed about it since he was nineteen. In the dream it is always the left rear.' },
    ],
    ties: [
      { to: 'engineer', text: 'Once a year he leaves one bolt loose, so that Owen can find it. Owen is always much nicer for the rest of the day.' },
      { to: 'manager', text: 'He has mended Dominic\'s car four times. He does not want to be paid. He would like Dominic to stop driving over things.' },
      { to: 'journalist', text: 'He once gave Hanne an interview. He thought that it went on too long.' },
      { to: 'standin', when: met('standin'), text: 'He calls Joss "the boy". It took him eleven years to call anybody else anything.' },
      { to: 'designer', when: met('designer'), text: 'He has to build what Teo draws. He asked her for fewer curves. She gave him one fewer.' },
      { to: 'chauffeur', when: said('jet-page', 1), text: 'Jet holds on to his hand when you race. He has started to wear a glove.' },
    ],
    changed: [
      { when: said('owner-first-win', 0), text: 'The first trophy that your team won is by the factory door. He built a small fence for it.' },
      { when: said('owner-first-win', 1), text: 'The first trophy that your team won went home with him. His daughter ate cereal out of it.' },
      { when: said('owner-first-win', 2), text: 'There is a very long shelf at the factory with one trophy on it. He built the shelf.' },
      { when: said('crew-coffee', 0), text: 'There is a coffee machine in the crew\'s room with a picture of a cat on one of the buttons. That was you.' },
      { when: said('crew-coffee', 1), text: 'There is a coffee machine in the crew\'s room that only makes soup. The two of you mended it.' },
      { when: said('crew-practice', 0), text: 'The crew used to practise with a bag of sand in the seat. Now they practise with you.' },
      { when: said('crew-record', 0), text: 'There is a wheel on the wall that everybody has signed. His name is the smallest one on it.' },
      { when: said('buy-shares'), text: 'He owns a very small part of your team. He has decided that it is the left rear wheel.' },
      { when: said('low-truck', 0), text: 'After a bad Sunday you were given Rui\'s stool to sit on. That had never happened before.' },
      { when: until(said('mech-hook'), 'mech-coat', 'mech-two'), text: 'There is a hook by the garage door for your old overalls. He put it up himself, and he hopes that it gets dusty.' },
      { when: until(said('mech-coat', 0), 'mech-two'), text: 'He put up a hook for you, and you gave it to the new boy. The boy polishes it.' },
      { when: said('mech-two', 0), text: 'There is a hook next to your car. Everybody has hit their head on it once, apart from him.' },
      { when: said('mech-two', 1), text: 'There is a hook by the sink with a towel on it. He says that it has done very well for itself.' },
      { when: said('mech-three', 1), text: 'He has sat in your car. It was only for a minute, and he was looking at the door the whole time.' },
      { when: said('noise-ear', 2), text: 'Everybody in the garage has a stethoscope. At five in the morning it looks like a hospital.' },
      { when: said('noise-ear', 0), text: 'His daughter has a worn bearing from your car next to her bed, with a bow on it.' },
    ],
  },

  designer: {
    wants: [
      { text: 'For somebody to come down the stairs and tell her, on the day that something she drew has worked.' },
      { when: said('hire-bench', 1), text: 'To build the fish. You promised her next winter, and it is on the wall with your name under it.' },
      { when: said('hire-bench', 0), state: 'done', text: 'To build the fish. She got a small one, and it worked.' },
      { when: said('hire-works', 0), state: 'done', text: 'To draw something mad and be right about it. She rang you from the floor of the wind tunnel to say so.' },
      { when: said('hire-works', 1), state: 'done', text: 'To have somebody come and see it, on the day that something she drew has worked. You drove through the night.' },
      { when: said('hire-leaves'), state: 'lost', text: 'To see what the drawing did next. She left it with you, and she asks people about it.' },
    ],
    fears: [
      { at: 58, text: 'The day when somebody asks her for a mad idea, and she finds that she has only got sensible ones left.' },
    ],
    ties: [
      { to: 'engineer', text: 'She and Owen argue about air. Owen wants to know what it did. Teo wants to know why it felt like doing it.' },
      { to: 'mechanic', when: met('mechanic'), text: 'Nuno asked her for fewer curves. She thought about it for a whole weekend, and took one out.' },
    ],
    changed: [
      { when: said('hire-drawing', 0), text: 'You built the one that looks like a surprised fish. Nobody else would even look at it.' },
      { when: said('hire-offer', 0), text: 'Her name is on the car. She goes and checks that it is still there.' },
      { when: said('hire-stays', 1), text: 'Her name is on a parking space. She comes by bicycle, and she leaves it in the middle.' },
    ],
  },

  backer: {
    wants: [
      { text: 'A straight answer from everybody that she pays. She says that it is the cheapest thing she buys, and the hardest to find.' },
      { when: said('backer-stays'), state: 'done', text: 'Somebody to give a second fridge to. It took her a long time to find one, and it was you.' },
      { when: said('backer-leaves'), state: 'lost', text: 'A straight answer from you. She stopped getting it, and so she left.' },
    ],
    fears: [
      { at: 60, text: 'That people agree with her because she is rich. She tests it. She says something foolish at a meeting, and then she waits.' },
    ],
    ties: [
      { to: 'manager', text: 'Dominic took her to lunch. She ate half of it, asked him one question, and left. He has never been so impressed by anybody.' },
    ],
    changed: [
      { when: said('backer-wants', 0), text: 'Her own board went behind her back, and you were the one who told her. There is a new board.' },
      { when: said('backer-stays', 1), text: 'Somebody you have never met is starting a business with the half that you did not take.' },
    ],
  },

  producer: {
    wants: [
      { text: 'To know what somebody does on the Monday, when they came nowhere on the Sunday. Everybody films the winner.' },
      { when: said('film-edit', 2), text: 'To put on television, just as you said it, what you told her about your Mondays.' },
      { when: said('film-bad'), text: 'To show the part that everybody else leaves out, and to be thanked for it by the person in it.' },
      { when: either(said('film-last-malcolm'), said('film-last-tape')), state: 'done', text: 'To know what somebody does on the Monday, when they came nowhere on the Sunday. She has got fifty minutes of it now, and she would not change one of them.' },
      { when: said('film-last-back'), text: 'To know about the Tuesday.' },
    ],
    fears: [
      { at: 58, text: 'That the company will send her back to the sheds. They have kept her chair, and they have told her so twice.' },
    ],
    ties: [
      { to: 'journalist', text: 'Hanne thinks that a camera makes people act. Priya thinks that a notebook does. They have shared a table every morning since she got here, and they both write that down.' },
      { to: 'journalist', when: said('film-hanne'), text: 'Hanne asked her how she does it. Nobody had ever asked her that, and she had to go and think about it.' },
      { to: 'engineer', when: said('film-stick'), text: 'Your engineer checks for a red light before saying anything at all now. Priya thinks that this is a pity.' },
      { to: 'manager', when: said('film-calls'), text: 'Dominic has asked her three times if there could be more of him in it.' },
      { to: 'mentor', when: said('film-sheet'), text: 'Walt sent her a letter about the film. It is mostly about a dog.' },
    ],
    changed: [
      { when: said('film-red', 2), text: 'You told Malcolm yourself. She asks everybody now if they would like to go down the stairs first.' },
      { when: said('film-edit', 1), text: 'You made her put a thing back in the right order. She has written it on the wall of the van: is that what happened?' },
      { when: said('film-bad', 0), text: 'On your worst day she put the camera down, because you asked. She says that it was the easiest thing she did all year.' },
      { when: said('film-bad', 2), text: 'On your worst day you told her to film it. She has not found out what to say to you about that.' },
      { when: said('film-last-back', 2), text: 'You sent her to somebody further down, so she went. She sends you a picture of the scoreboard every month.' },
    ],
  },

  simulator: {
    wants: [
      { text: 'To drive a whole lap her own way and have somebody time it.' },
      { when: said('night-inlap'), text: 'To be within two tenths of you over ten laps. It would get her two hours in a racing car.' },
      { when: said('night-rota'), state: 'done', text: 'Two hours in the car. She got them. She can pick which two.' },
      { when: said('night-start'), state: 'done', text: 'She took the start and handed the car over four places up.' },
      { when: said('night-finish'), state: 'done', text: 'She drove the last two hours and took the flag in fifth.' },
      { when: said('night-six'), state: 'lost', text: 'Two hours in the car. She missed them by six hundredths of a second.' },
    ],
    fears: [
      { at: 55, text: 'That she is better at being you than she ever was at being Nell Duffy.' },
    ],
    ties: [
      { to: 'engineer', text: 'Owen asks her how the car would feel to you. On a good night he stays on the line and asks how it feels to her.' },
    ],
    changed: [
      { when: said('night-together'), text: 'You spent an afternoon teaching her to keep off the painted kerb. She still had front tyres on lap ten.' },
      { when: said('night-alone', 1), text: 'She told you where to find the time that could put her out of a drive. You left it there.' },
      { when: until(said('night-six', 0), 'night-test'), text: 'You gave her the idea of charging for her time in laps. She asked for a whole morning.' },
      { when: said('night-test'), text: 'She got ten laps in the car. On the ninth the man who got the drive held out a board with her name on it.' },
      { when: said('night-off'), text: 'She turned down a night of work and watched the race at home. There are two people who know who she was cheering against. Her brother and you.' },
    ],
  },

  sparring: {
    wants: [
      { text: 'To be allowed to finish a shift with the blue car in front.' },
      { when: said('clicks-foot'), text: 'To get to the end of the straight in the saloon with her foot where she put it.' },
      { when: said('clicks-school'), state: 'done', text: 'She sets the drills now. Nobody gets a pass for free.' },
      { when: said('clicks-key'), state: 'lost', text: 'They kept the drill. The blue car drives itself now.' },
    ],
    fears: [
      { at: 54, text: 'That one day she’ll get into a racing car and find she’s very good at being in the way and good for very little else.' },
    ],
    ties: [
      { to: 'mentor', text: 'Walt beat her once in a simulator. She watched the replay. He’d driven straight across a field. She rang him up to ask how he’d got through the fence.' },
    ],
    changed: [
      { when: until(said('clicks-foot', 0), 'clicks-school', 'clicks-key'), text: 'She kept the recording you practised with. You can hear the clicks, then you begging her to let you by just this once.' },
      { when: until(said('clicks-foot', 1), 'clicks-school', 'clicks-key'), text: 'You taught her a way back round the inside. She calls it the long way home.' },
      { when: clubResult(0, 0), text: 'Mara won by a bonnet with Len apologising in her ear. At the prize giving she made him go up for the cup.' },
      { when: clubResult(1, 0), text: 'She lost by an inch. The photo in the kitchen has a greasy thumbprint where Len keeps showing people how little an inch is.' },
      { when: clubResult(0, 1), text: 'She came second. On the side of the van is the bit of the race she likes best, a dead straight line where she used to lift.' },
      { when: clubResult(1, 1), text: 'She won with the move she practised on you. Len got three orders off the back of that pit board.' },
      { when: said('clicks-school'), text: 'You stood up for her at the debrief. She still sits next to you at every one she can get to.' },
      { when: said('clicks-key', 0), text: 'Len put both surnames on the windows of the saloon. Mara measures the letters in yours whenever she thinks he’s been at them.' },
    ],
  },

  tabloid: {
    wants: [
      { text: 'To use a headline that he has in his wallet. It says "Game over", and it is about you.' },
      { when: said('sim-wallet'), text: 'To use a headline that he has in his wallet, about you. He looks a little less keen on it every Friday.' },
      { when: said('sim-three'), state: 'lost', text: 'To use the headline about you that he had in his wallet. He put it in a frame, and he is not sorry.' },
    ],
    fears: [
      { at: 58, text: 'That one day somebody will answer his question before he has asked it, and he will have to listen to them.' },
    ],
    ties: [
      { to: 'journalist', text: 'He thinks that Hanne writes too much. She thinks that he writes too little. They have both cut out things that the other one wrote, and kept them.' },
      { to: 'engineer', text: 'He once asked Owen for one word about a race. Owen gave him a number. He printed it, and nobody has ever complained.' },
    ],
    changed: [
      { when: until(said('sim-headline', 0), 'sim-three'), text: 'There is a headline in his wallet with your name signed under it. He says that it is the only thing in there worth stealing.' },
      { when: said('sim-two', 0), text: 'He has used "a long game" in his paper nine times. It was yours.' },
      { when: said('sim-two', 1), text: 'You told him that he was wrong. He looked the word up, and it is on a card over his desk.' },
      { when: said('sim-three', 1), text: 'He wanted to give you the frame, and you told him to keep it. It is empty now. He says that it is there to remind him.' },
    ],
  },

  clerk: {
    wants: [
      { text: 'To send somebody an answer that is not a card. He has done it, and he feels sick about it.' },
      { when: said('purdy-box'), text: 'For Carol never to find out who wrote to her. He thinks that if she knew, she would stop driving.' },
      { when: said('purdy-bus', 1), state: 'done', text: 'For Carol never to find out who wrote to her. He got what he asked for. He still looks for her writing in the bag.' },
      { when: said('purdy-bus', 0), text: 'To meet Carol. He has written to her, and he has signed it, and he has not been able to eat since.' },
      { when: said('purdy-bus', 2), text: 'To knock on a door in Kelso. He knows the times of all five of the things that he would have to catch.' },
      { when: either(said('purdy-keys'), said('purdy-soup')), state: 'done', text: 'To drive somewhere for no reason. He went to look at the sea. He stayed for ten minutes, and he says that it was plenty.' },
    ],
    fears: [
      { when: said('purdy-box'), text: 'A sound. It is the one that wipers make on dry glass.' },
      { when: either(said('purdy-keys'), said('purdy-soup')), text: 'Rain. He goes out in it now, and he goes slowly, and he lets people be cross.' },
    ],
    ties: [
      { to: 'journalist', text: 'Hanne wrote to you once, before she had your number, to ask for an hour of your time. He sent her a card. She has still got it.' },
      { to: 'manager', text: 'Dominic found the company that does your post. It was two pence a card. He thought that it was a very good price, and he has not thought about it since.' },
      { to: 'nurse', when: said('purdy-keys'), text: 'She rings him when the roads are bad. She does not say why, and he says that he was going out anyway.' },
      { to: 'nurse', when: said('purdy-bus', 1), text: 'He has never met her. He knows the names of all her neighbours.' },
    ],
    changed: [
      { when: said('purdy-card', 1), text: 'You told him to stop, so he sent Carol a card. He says that it was the longest nine seconds of the year.' },
      { when: said('purdy-minute', 0), text: 'He gives things one minute now. The dentist, the telephone, his mother. He got that from you.' },
      { when: said('purdy-minute', 1), text: 'When he does not know where to start, he sharpens a pencil. It is the one thing. He got that from you.' },
      { when: said('purdy-minute', 2), text: 'He says "too late to go home" when he sits down at his desk in the morning. He got that from you.' },
      { when: said('purdy-keys', 0), text: 'He answers your post and he signs it Neil Purdy. People have started writing back to him.' },
      { when: said('purdy-soup', 0), text: 'You sat next to him in a car that was not going anywhere. He has kept the paper cup.' },
    ],
  },

  nurse: {
    wants: [
      { text: 'To do a motorway. She has been to look at one, from a bridge.' },
    ],
    fears: [
      { text: 'Fog. She goes out in it all the same, and she sings, so that it knows where she is.' },
    ],
    ties: [
      { to: 'clerk', when: said('purdy-carol', 0), text: 'She walked past eleven desks to get to him, and she knew which one it was. It was the only one with a pencil on it.' },
      { to: 'clerk', when: said('purdy-bus', 0), text: 'She had been waiting for his name. She says that it suits the handwriting.' },
      { to: 'clerk', when: said('purdy-carol', 2), text: 'She has never asked you who he is. She has asked how his mother liked the soup.' },
    ],
    changed: [
      { when: said('purdy-carol', 0), text: 'You told her the truth while she still had hold of your hand. She says that it is how she would have done it.' },
      { when: said('purdy-carol', 1), text: 'You told her that she was welcome. She has thought about that on a number of hills.' },
      { when: said('purdy-carol', 2), text: 'You told her that somebody had asked you to say yes. She has borrowed it. She uses it on doctors.' },
    ],
  },

  chauffeur: {
    wants: [
      { text: 'To drive you to the track in fourteen minutes. She says that this is all there is to it.' },
      { when: said('jet-book'), text: 'To know how one of them was afterwards. One would be enough. She has four thousand to choose from.' },
      { when: either(said('jet-doors', 0, 1), said('jet-letter')), text: 'To know how the first one was afterwards. She has found out about a man with a hat, and now she keeps looking at the clip on page one.' },
      { when: said('jet-page'), state: 'done', text: 'To write one word in the last column on page one. She used a pen.' },
      { when: said('jet-key', 0), state: 'lost', text: 'To write one word in the last column on page one. She has given you the page, so it will have to be you.' },
      { when: said('jet-key', 1), text: 'To watch a whole race with the engine off, and with both eyes open.' },
      { when: said('jet-key', 2), state: 'lost', text: 'To tell you something. She got as far as the car park.' },
    ],
    fears: [
      { at: 58, text: 'Sundays. That is all that she will say about it, and she says it to the windscreen.' },
      { at: 58, when: either(said('jet-page', 0, 1), said('jet-key', 1)), text: 'That it will be the one Sunday when she has turned the engine off.' },
    ],
    ties: [
      { to: 'engineer', text: 'Owen asked her how she stops the van without moving the coffee. She showed him with her foot. He has written it down for you.' },
      { to: 'mentor', text: 'Walt has never met her. They ring each other about birds.' },
      { to: 'manager', text: 'Dominic is sick in cars, and he has never told anybody. She knew before the first bend, and she opened his window.' },
      { to: 'journalist', when: said('jet-letter', 1), text: 'Hanne asked her if it was true that you had walked. She said that yes, you had walked. Hanne wrote down how long it took her to say it.' },
    ],
    changed: [
      { when: said('jet-lift', 1), text: 'You asked her on the first morning if you could drive. She has thought about it since, and it is still no.' },
      { when: said('jet-hat', 1), text: 'She tells the other drivers about the gap that you saw behind the bus. It gets smaller every time.' },
      { when: said('jet-doors', 1), text: 'There is one line in her book with something written under After. You were standing next to her when she wrote it.' },
      { when: said('jet-letter', 0), text: 'She has read the letter that you wrote to the man from the bus stop. She keeps a copy in the van, behind the sun visor.' },
      { when: both(said('jet-book', 0), said('jet-page')), text: 'You told her to pick one. The boy who swallowed the whistle is grown up. He teaches the trumpet, and he plays it to her down the telephone.' },
      { when: said('jet-page', 0), text: 'On page one, under After, it says "not yet". She reads it before every race, and then she turns the engine off.' },
      { when: said('jet-page', 1), text: 'She has a chair in your garage. It faces the wall, and she turns round for the start and for the end.' },
      { when: said('jet-page', 2), text: 'You sent her to ask about the others. She rings somebody from the book every evening, and she has bought a whole box of pens.' },
      { when: said('jet-key', 0), text: 'You have page one of her book. There is a mark on it where the clip was.' },
      { when: said('jet-key', 1), text: 'She has her key back. She says that she is only ever going to watch one race, and she has said it more than once.' },
    ],
  },

  pia: {
    wants: [
      { text: 'To find out when it starts working.' },
      { when: said('kid-ninth'), state: 'done', text: 'To not be last. She was ninth, and nobody can take it off her.' },
      { when: said('kid-spanner'), state: 'done', text: 'To win something. A kart that she built won a race, with her cousin in it. You told her that it counts.' },
    ],
    fears: [],
    ties: [
      { to: 'mentor', text: 'She writes to you care of Walt. He gets a letter of his own now, on a separate page.' },
      { to: 'engineer', when: said('kid-visit'), text: 'Owen sends her one question a month about cars. Pia sends back one answer, and three questions.' },
    ],
    changed: [
      { when: said('kid-reply', 1), text: 'She has a drawing of two corners on her wall, with your line on it.' },
      { when: said('kid-wall', 1), text: 'She has your gloves. They are far too big, and she wore them anyway.' },
      { when: said('kid-spanner', 1), text: 'She has a job to come to when she is old enough. She has asked what the holidays are like.' },
    ],
  },

  ada: {
    wants: [
      { text: 'A seat of her own, and for nobody to feel sorry for her while she looks for it.' },
      { when: said('junior-grid'), state: 'done', text: 'A seat of her own. She has one, in Formula 3.' },
      { when: said('junior-carpets'), state: 'done', text: 'A seat of her own. It took four hundred carpets.' },
    ],
    fears: [
      { when: said('junior-question'), text: 'She wrote it down in her notebook, and she left the notebook open. "Is it all right to be frightened?"' },
    ],
    ties: [
      { to: 'mentor', text: 'Walt told her that you had said yes. He had not asked you yet.' },
      { to: 'manager', when: said('junior-money', 0), text: 'Dominic knows who paid for her first season. He has not told her, and it is nearly killing him.' },
    ],
    changed: [
      { when: said('junior-shadow', 0), text: 'She had the chair next to yours for a weekend. She has asked if she can keep it.' },
      { when: said('junior-money', 0), text: 'You paid for her first season, and she does not know.' },
      { when: said('junior-money', 1), text: 'She got her seat because you made a team watch her drive before they looked at her money.' },
      { when: said('junior-carpets', 0), text: 'There is a rug from her father\'s shop on your floor. It was the four hundredth.' },
    ],
  },
};
