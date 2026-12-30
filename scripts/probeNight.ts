/** The long way in. Run with npx tsx scripts/probeNight.ts. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { NIGHT } from '../src/career/story/night';
import { nightReply, nightScene } from '../src/story/nightDirection';
import { hasActor, loadActor } from '../src/story/people';
import type { Beat } from '../src/story/types';
import { Shell, Thing } from './lib/handShape';

const script = readFileSync('NEW_STORY.md', 'utf8');
const spoken = (beats: Beat[]) => beats.flatMap((b) => 'text' in b ? [b.text] : []).join(' ');
assert(hasActor('simulator'));
const nell = await loadActor('simulator');
assert.equal(nell.object.name, 'simulator');
assert.equal(nell.object.getObjectByName('frames')?.parent?.name, 'head');

// Every possible memory, including the short and long versions of the offer.
let openings = 0, answers = 0;
for (const event of NIGHT) {
  assert.equal(event.speaker, nell.id);
  assert(script.includes(event.text), event.id);
  const memories = event.recall?.map((r) => r.text) ?? [];
  if (!memories.length || event.id === 'night-inlap') memories.push('');
  for (const recall of memories) {
    const text = [recall, event.text].filter(Boolean).join(' ');
    assert(script.includes(recall), recall);
    const scene = nightScene({ event, text }, nell.id);
    assert(scene, event.id);
    assert.equal(spoken(scene.beats), text);
    const photo = event.id === 'night-test' || event.id === 'night-rota';
    assert.equal(scene.beats.some((b) => 'text' in b && b.prop === 'phone' && b.shot === 'insert'), photo);
    openings++;
  }
  for (const [i, choice] of event.choices.entries()) {
    const lines = nightReply(event.id, nell.id, choice.reply, i);
    assert(lines, choice.text);
    assert.equal(spoken(lines), choice.reply);
    for (const s of [choice.text, choice.reply, choice.hint, choice.memory]) if (s) assert(script.includes(s), s);
    answers++;
  }
}

// Her fingers used to show through the glass and her thumb hid the Y.
// Check the middle half of the display in phone coordinates, in metres.
const shell = new Shell(nell.object), before = new Set(nell.object.children);
nell.hold('phone');
nell.read(true);
for (let i = 0; i < 60; i++) nell.update(1 / 30);
nell.object.updateMatrixWorld(true);
const phone = nell.object.children.find((c) => !before.has(c));
assert(phone);
const hand = shell.hand(1), touch = new Thing(phone, 'phone').touch(hand, 'nell');
assert(touch.deep < 0.005 && touch.gap.thumb < 0.005 && Math.min(touch.gap.index, touch.gap.middle) < 0.005);
for (let i = 0; i < hand.n; i++) {
  const p: Vector3 = phone.worldToLocal(new Vector3().fromArray(hand.p, i * 3));
  assert(!(Math.abs(p.x) < 0.033 && Math.abs(p.y) < 0.035 && p.z < -0.0046), hand.digit[i] + ' covers the picture');
}
nell.dispose();
console.log(`${openings} openings and ${answers} replies match the script. Both pictures clear of her fingers.`);
