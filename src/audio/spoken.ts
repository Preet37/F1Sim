import { THURSDAY } from '../career/MediaDay';
import { PRESS_BACK, PRESS_SILENT } from '../career/PressBack';
import { PRESS_QUESTIONS } from '../career/PressRoom';
import { SCENES } from '../career/story/index';

/**
 * What is said out loud where the page has a name or a number in it.
 *
 * Nobody can record every driver's name in every voice, so a sentence with a
 * {word} in it has a second version that needs none. The question that is asked
 * and the words under it are then the same ones; an answer is read as it was
 * written on the button, and heard without the name.
 */
const QUESTIONS: Readonly<Record<string, string>> = {
  'pod-close': 'Second today. Is that a good day or a missed one?',
  'pts-solid': 'A quiet afternoon, or did we miss something?',
  'pts-over': 'That looked like more than the car had. Are you driving over your head?',
  'pts-under': 'The car looked quicker than where you finished. What went wrong?',
  'pts-first': 'Those points matter to a team like yours. What did they say on the radio?',
  'mate-behind': 'You finished ahead of your team-mate in the same car. Is there a number one in this team?',
  'mate-ahead': 'Your team-mate beat you today with the same machinery. How does that sit?',
  'riv-ahead': 'Your rival came out on top this time. Is this getting personal?',
  'riv-behind': 'You finished ahead of your rival. Did you enjoy that more than you should have?',
  'riv-ahead-look': 'Your rival finished ahead of you. When did you last see that car?',
  'riv-ahead-count': 'Do you keep count of the races that your rival finishes ahead of you?',
  'riv-behind-mirror': 'Your rival was behind you at the flag. How often did you look in your mirrors?',
  'riv-behind-next': 'You beat your rival today. What happens the next time that you both want the same corner?',
  'riv-quote': 'There is one camera now that does nothing but follow you and your rival. Does it feel like a race inside the race?',
  'riv-title': 'Does the championship go through your rival?',
  chase: 'You are not in front in the championship, and the races are running out. Is it on?',
  midfield: 'You are in the middle of the championship. Is this the season you were promised?',
  seat: 'Your contract ends this season. Will you be here next year?',
  'back-easy': 'You told us something earlier this year, and today did not look like it. Which one was wrong?',
  'back-again': 'We thought that what you told us earlier this year was a joke, and today you won. Should we have been writing this down?',
  'back-same': 'You made it sound easy earlier this year, and today you did not reach the flag. How does it sound to you now?',
  'back-blame': 'You had something to say about the team earlier this year. Today nobody expected that from that car. Have you spoken to them?',
  'back-crew': 'You thanked the crew earlier this year. Today the car did not get to the end. Would you still say it?',
  'back-own': 'You told us once that it was your fault and that the car was fine. Nobody says that in here. Has anybody asked you to stop?',
  'back-tyre': 'The last time that it rained, you did not like your tyre. It rained again today. Was it the right one this time?',
  'back-first': 'Early in the season I asked you what a good year looks like, and you said one word. Would you like another word?',
  'back-yes': 'Early in the season you told us what a good year would be. Now you lead the championship. Did you know something?',
  'back-number': 'You told us that you know how often your rival has beaten you. You were ahead today. What is the number now?',
  'back-mock': 'You had something to say about your rival, and today your rival finished ahead of you. Would you like to add to it?',
  'back-kind': 'You were very nice about your rival once. There has been some paint swapped since. Is that still how you feel?',
  'back-mate': 'We asked if this team has a number one, and you had an answer. Today your team-mate finished ahead of you. So I will ask the question again.',
  'back-machine': 'Your team-mate beat you, and you said that it was not quite the same machinery. Today it was the other way round. Was it the same machinery this time?',
  'back-tired': 'I said that you looked tired, and you told me to try it. So I did. Ten laps, in a hired kart. I cannot turn my head. How do you do this every week?',
  'back-dayoff': 'You were on the podium, and you told us that you had promised the car a day off. Did it get one?',
  'back-flat': 'We talked about Formula 2, and you had started looking at flats. Have you found one?',
  'back-next': 'I asked how much patience you had left, and you asked for the next question. This is the next question. How much now?',
  'back-head': 'I asked if there was anything to take home, and you said a headache. Today you have points. How is the head?',
  'back-last': 'We asked what you would tell a child at home, and you told them to finish last a few times. You were last today. So?',
  'back-sunday': 'You had something to say about the stewards. Have they forgiven you?',
  'back-quiet': 'You have gone home a few times now without a word to anybody in here. We have started to make things up about the weather. What did you want to say?',
};

/** By the answer as it is written, with its holes. */
const ANSWERS: Readonly<Record<string, string>> = {
  'I am going to miss {oldmate}.': 'I am going to miss having you next door.',
  'Help {teammate} close the gap.': 'Help the other car close the gap.',
  'Put it up. And find out what {rival} does better than me.': 'Put it up. And find out what the others do better than me.',
  'I will let {rival} go first.': 'I will let the other one go first.',
  'Take a photograph. Make sure that {exrival} gets one.': 'Take a photograph. Make sure that a certain person gets one.',
  'Give it to {teammate}. I can wait.': 'Give it to the other car. I can wait.',
  'Then give me {engineer} for a whole day. No phones.': 'Then give me my engineer for a whole day. No phones.',
  'I am going to {aimhigh}.': 'I am going to aim high.',
  'I am going to {aimsteady}.': 'I am going to be steady. Every race.',
  'I am going to {aimbeat}.': 'I am going to beat somebody, and I know who.',
  'I will {aimhigh}.': 'I will aim high.',
  'I will {aimsteady}.': 'I will be steady.',
  'I will {aimbeat}.': 'I will beat somebody. I know who.',
  'That I will {aimhigh}.': 'That I will aim high.',
  'That I will {aimsteady}.': 'That I will be steady.',
  'That I will {aimbeat}.': 'That I will beat one person. You know who.',
  'Change it. Write that I will {aimnext}.': 'Change it. Write down something harder.',
  'Rub it out. Put that I am going to {aimnext}.': 'Rub it out. I can do better than that.',
  'No. Print this one. I will {aimnext}.': 'No. Print a new one. I want more than that.',
  'A new one. I will {aimnext}.': 'A new one. I want more than that.',
  'Change it. Say that I will {aimnext}.': 'Change it. Say that I want more than that.',
  'Tell {rival} the results come out every Sunday.': 'The results come out every Sunday. You can pass that on.',
  '{rival} is the hardest one for me, too.': 'It is the hardest one for me, too.',
  '{teammate}. I will be the one who has to explain it to everybody.': 'My team-mate. I will be the one who has to explain it to everybody.',
  'A good one. {winner} drove better today.': 'A good one. The winner drove better today.',
  'Because {winner} did every lap nearly as good.': 'Because the winner did every lap nearly as good.',
  '{winner} happened to it. Fair play.': 'The winner happened to it. Fair play.',
  '{teammate} did a better job. I will be looking at the traces tonight.': 'It was a better job than mine. I will be looking at the traces tonight.',
  '{rival} makes me better. I would not swap that for anything.': 'It makes me better. I would not swap that for anything.',
  'All the time. You do not relax with {rival} on the track. That is a compliment.': 'All the time. You do not relax with that car on the track. That is a compliment.',
  'It does, and it is a good one. Tell {rival} I said so.': 'It does, and it is a good one. You can say that I said so.',
  '{rival} would like that.': 'Somebody would like that.',
};

/** The question as it is asked over a microphone. */
export const askedAloud = (id: string, text: string): string => QUESTIONS[id] ?? text;

/** An answer as it is said, by how it was written before the names went in. */
export const saidAloud = (written: string): string => ANSWERS[written] ?? written;

/** How an answer to the press was written, by its id: `pod-close-0`. */
export function pressAnswer(id: string): string | undefined {
  const cut = id.lastIndexOf('-'), q = id.slice(0, cut), n = Number(id.slice(cut + 1));
  return [...PRESS_QUESTIONS, ...PRESS_BACK, PRESS_SILENT, ...THURSDAY].find((x) => x.id === q)?.answers[n]?.[1];
}

/** How an answer in a conversation was written. */
export const talkAnswer = (scene: string, n: number): string | undefined => SCENES.find((e) => e.id === scene)?.choices[n]?.text;
