/** Run with tsx scripts/probeTwoClicks.ts. Play every route from the same
 * driver's first weekend. Never inject a scene or edit a race result. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Career } from '../src/career/Career';
import { characters } from '../src/career/Characters';
import { decode, encode } from '../src/career/SaveCodec';
import { CLICKS } from '../src/career/story/clicks';
import { stageClicks } from '../src/story/clicksScene';
import { hasActor, loadActor, Person } from '../src/story/people';
import type { CastId } from '../src/story/types';
import { Shell } from './lib/handShape';
import { Vector3 } from 'three';

const actor = await loadActor('sparring', { intercom: true });
assert(actor instanceof Person);
assert.equal(actor.object.getObjectByName('Venn')?.parent?.name, 'head');
const shell = new Shell(actor.object);
for (const prop of ['trace', 'trophy', 'phone'] as const) {
  const bare = new Set(actor.object.children);
  actor.hold(prop);
  const held = actor.object.children.find(o => !bare.has(o))!;
  for (let frame = 0; frame < 90; frame++) {
    if (frame === 30) actor.act('show', prop);
    actor.update(1 / 30);
    assert.deepEqual(actor.on(), [prop !== 'phone', true]);
    if (prop !== 'phone' || frame < 15) continue;
    // The phone is 8.2 mm thick. Only the thumb belongs over the glass.
    actor.object.updateMatrixWorld(true);
    const inv = held.matrixWorld.clone().invert(), hand = shell.hand(1);
    for (let i = 0; i < hand.n; i++) {
      if (hand.digit[i] === 'thumb') continue;
      const v = new Vector3().fromArray(hand.p, 3 * i).applyMatrix4(inv);
      assert(Math.abs(v.x) >= 0.033 || Math.abs(v.y) >= 0.070 || v.z >= -0.0041,
        hand.digit[i] + ' through the screen');
    }
  }
  actor.hold(null);
}
actor.dispose();

// The two fifth scenes share their four accounts of the race in the script.
const script = readFileSync(new URL('../NEW_STORY.md', import.meta.url), 'utf8');
const dialogue: string[] = [];
for (const scene of CLICKS) {
  if (scene.id !== 'clicks-key') {
    for (const line of scene.recall ?? []) dialogue.push('**Mara** ' + line.text);
  }
  dialogue.push('**Mara** ' + scene.text);
  for (const answer of scene.choices) {
    dialogue.push('**You** ' + answer.text, '**Mara** ' + answer.reply);
    assert(script.includes('*' + answer.hint + '*') && script.includes(answer.memory!), scene.id);
  }
}
assert.deepEqual(script.split('\n').filter(line => /^\*\*(Mara|You)\*\* /.test(line)), dialogue);

function resume(career: Career): Career {
  const copy = decode(encode(career.state));
  assert(copy.ok);
  return new Career(copy.state);
}

const lastLaps = new Map<string, string>();
const replies = new Set<string>();

function play(choices: number[]): void {
  let career = Career.create({
    firstName: 'Ari', lastName: 'Bell', nationality: 'Italy', raceNumber: 47, seed: 56,
    background: { origin: 'simracer', temperament: 'calm', drivingStyle: 'allround' },
  });
  const mara = () => characters(career).find(c => c.id === 'sparring');
  assert.equal(mara(), undefined);
  career.answerStory(career.storyMoment('opening')!, 0);
  let seen = 0;
  let recap: string | undefined;
  const teaches = choices[2] === 0;

  while (!career.seasonComplete) {
    const pre = career.storyMoment('pre');
    if (pre) career.answerStory(pre, 0);
    const result = career.simulatePlayerRound();
    career.recordPlayerRound(result);
    career.leaveCircuit();
    const moment = career.storyMoment('post', result);
    if (moment?.arc?.id !== 'clicks') {
      if (moment) career.answerStory(moment, 0);
      career.heardOut();
      continue;
    }

    // Close the tab on the question and again on the reply.
    career = resume(career);
    const again = career.storyMoment('post', career.unspoken!)!;
    assert.deepEqual(again, moment);
    assert.equal(moment.arc.scene, seen + 1);
    assert.equal(moment.speaker.name, 'Mara Venn');
    assert.equal(moment.recap, recap);
    const who = moment.speaker.id as CastId;
    assert(hasActor(who));
    const staged = stageClicks({
      id: moment.event.id, set: 'garage', light: 'night', caption: moment.title,
      there: [who], beats: [{ ask: [] }],
    }, moment);
    const lines = staged.beats.filter(b => 'text' in b);
    assert.equal(lines.map(l => l.text).join(' '), moment.text);
    assert(lines.every(l => l.text && l.shot && l.mood && l.who === who));
    assert('ask' in staged.beats.at(-1)!);
    assert.equal(lines.some(l => l.radioClicks), seen < 2 || (seen === 4 && choices[3] === 0));
    if (seen === 0) assert.equal(staged.intercom, who);
    if (seen === 4) assert.equal(staged.carrying?.prop, choices[1] === choices[3] ? 'trophy' : 'phone');
    if (seen === 0) {
      assert.match(moment.text, /Ari/);
      assert(moment.slips.some(s => s.value.includes(career.teammate()!.lastName)));
    }
    if (seen === 1 || seen === 2) {
      assert(moment.text.startsWith(moment.event.recall![choices[seen - 1]].text));
    }
    if (seen === 4) {
      assert.equal(moment.event.id, teaches ? 'clicks-school' : 'clicks-key');
      const lap = moment.event.recall?.find(r => moment.text.startsWith(r.text))?.text;
      const plan = [choices[1], choices[3]].join();
      assert(lap, 'Missing last lap for practice and radio choices ' + plan);
      assert.equal(lap.includes('Won the class'), choices[1] === choices[3]);
      assert.equal(lap, lastLaps.get(plan) ?? lap);
      lastLaps.set(plan, lap);
    }
    const before = career.state.prepSlotsLeft;
    const answer = career.answerStory(again, choices[seen]);
    assert(answer.reply && answer.notes.length);
    if (seen === 1) assert.equal(career.state.prepSlotsLeft, before - (choices[1] === 0 ? 1 : 0));
    if (seen === 4) replies.add(answer.reply);

    career = resume(career);
    assert.equal(career.unspoken, null);
    const page = mara()!;
    assert.equal(page.portrait, moment.speaker.portrait);
    assert.equal(page.moments.length, ++seen);
    recap = page.moments[0].text;
    assert.equal(recap, moment.event.choices[choices[seen - 1]].memory);
    assert.equal(!!career.state.narrative.arcs?.clicks?.done, seen === 5);
  }
  assert.equal(seen, 5);
  assert.equal(mara()!.want?.state, teaches ? 'done' : 'lost');
  assert.equal(mara()!.role, teaches ? 'Simulator coach and club racer' : 'Club racer');
  const raceMemory = [['won by a bonnet', 'came second'], ['lost by an inch', 'won with the move']];
  assert(mara()!.changed?.some(line => line.includes(raceMemory[choices[1]][choices[3]])));
}

for (let opening = 0; opening < 3; opening++) {
  for (let bits = 0; bits < 16; bits++) play([opening, ...[0, 1, 2, 3].map(i => (bits >> i) & 1)]);
}
assert.equal(new Set(lastLaps.values()).size, 4);
assert.equal(replies.size, 4);
console.log('Two clicks: all 48 paths reached scene five in one season, with four last laps and four closing replies.');
