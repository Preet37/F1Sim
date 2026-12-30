import { book } from './build';

/**
 * The engineer and the driver while the clock is running: a lap in qualifying, line by line,
 * and the things in a race that take some laps. The rules of `radio.ts` hold here as well.
 *
 * ON A LAP HE IS SHORT, and nobody answers him: the driver has both hands full. When these
 * are said, and what has to be true, is in `RadioTalk`.
 */
export const LIVE_RADIO = book({
  // --- The lap out of the pits -----------------------------------------------------
  'lap.out': [
    ["E| Out lap. Bring the tyres in slowly, and leave yourself some room.", 'D| Copy. Making room.'],
    ["E| Take your time on this one. Warm tyres, clear road, and then it's yours.", 'D| Understood.'],
  ],
  'lap.out.target': [
    ["E| You're {gap} off the best time. Tyres first, and then we go and find it.", 'D| Copy. Tyres first.'],
    ["E| {who} is at the top, and you're {gap} away. It's there, {me}.", "D| Then I'd better go and get it."],
  ],
  'lap.out.pole': [
    ['E| You have the best time, and they all want it. This one is to make sure.', "D| Let's make sure."],
  ],
  'lap.out.cut': [
    ["E firm| {pos} won't take us through. We need {gap} from this lap.", "D sharp| You'll get it."],
    ["E firm| As it stands we're out, by {gap}. One clean lap, and we're in.", 'D sharp| One clean lap. Copy.'],
  ],
  'lap.final': [
    ["E firm| No time for another one after this. Everything you have."],
    ["E firm| This is the last one, {me}. Leave nothing out there."],
  ],

  // --- On it ---------------------------------------------------------------------------
  'lap.one.up': [
    ['E firm| Up by {gap}. Keep it coming.'],
    ['E happy| {gap} up on {who}! More of that!'],
    ['E firm| Great first sector. {gap} up.'],
  ],
  'lap.one.level': [['E firm| Level with the best. Keep going.'], ['E firm| Nothing between you and {who}. Go on.']],
  'lap.one.down': [
    ["E| {gap} down after one. It's all still there."],
    ['E| First sector, {gap} off {who}. Tidy from here.'],
    ['E firm| You need {gap}, and you have two sectors to find it.'],
  ],
  'lap.two.up': [
    ['E happy| Still up! {gap} up! Bring it home!'],
    ['E happy| {gap} up on {who}! One more sector, one more!'],
  ],
  'lap.two.close': [
    ["E firm| It's very close. Everything in the last sector."],
    ['E firm| Perfect last sector, please. This is close.'],
  ],

  // --- The line --------------------------------------------------------------------------
  'lap.pole.sure': [
    ["E happy| Pole position! That's pole! Nobody can take it now!", 'D happy| Yes! Oh, that felt good!', 'E warm| It looked good, too. Lovely job, {me}.'],
    ["E happy| It's pole! It's pole position! What a lap!", 'D happy| Come on! Thank you, everybody!'],
  ],
  'lap.best': [
    ["E happy| {pos}! You're fastest! That was a proper lap!", 'D happy| Yes! Will it hold?', "E warm| Let them try. Cool it down."],
    ["E happy| That's the best time! {gap} clear of {who}!", 'D happy| Come on!'],
    ['E happy| Top of the board, {me}! {pos}!', 'D happy| I knew it! That one felt right!'],
  ],
  'lap.near': [
    ["E| {pos}, and so close. Only {gap} in it.", 'D flat| So close. One more try.'],
    ['E warm| Lovely lap. {gap} behind {who}, that\'s all.', "D| I'll find it."],
  ],
  'lap.up': [
    ['E warm| Good lap. {pos} now, and {gap} from the top.', "D| There's more in it."],
    ["E| That's a step forward. {pos}.", 'D| Copy. I want another one.'],
    ['E warm| Better. Much better. {pos}, {gap} off {who}.', 'D| Good. Not finished yet.'],
  ],
  // The clock has run out, and that was the last one.
  'lap.up.last': [
    ['E warm| Your best one yet, and you kept it for the end. {pos}.', "D| I'll take that."],
    ['E warm| Quicker again, on the last lap. {pos}, {gap} from the top.', 'D| Good. That was all of it.'],
  ],
  'lap.none': [
    ['E| No gain on that one. Still {pos}.', 'D flat| Yes. Too many little mistakes.'],
    ["E| That one doesn't change anything, {pos}. Put it behind you.", 'D| Already forgotten.'],
  ],
  'lap.none.top': [
    ["E| Not quicker, but you're still on top.", "D| Good. Let's keep it that way."],
  ],
  'lap.gone': [
    ["E| That lap won't count. Forget it, and get ready for the next one.", 'D flat| I know. I felt it.'],
  ],
  'lap.through': [
    ["E warm| That's enough, as it stands. {pos}, and going through.", "D| As it stands? I'll keep the helmet on."],
    ["E warm| {pos}. That puts us on the right side of the line, for now.", "D| For now. Let's hope they're all slow."],
    ["E warm| We're in, {me}, as it stands. {pos}.", 'D| Good. Keep watching them for me.'],
  ],
  'lap.pushed': [
    ["E firm| Somebody went quicker, and we're {pos}. That's outside the cut.", 'D sharp| Then we go again.'],
  ],

  // --- In a race, over some laps ---------------------------------------------------------
  'tyres.theirs': [
    ['E| {who} is on {tyres}, and they\'re {n} laps older than yours. Be patient, then go.', 'D| Patient. Then go.'],
    ['E| Your tyres are {n} laps younger than theirs. Keep the pressure on.', 'D| Keeping it on.'],
  ],
  'tyres.newer': [
    ['E| {who} behind has newer tyres, by {n} laps. Clean exits, please.', 'D| Copy, clean exits.'],
    ['E| Their tyres are {n} laps newer than yours. Make them work for it.', "D sharp| They'll have to."],
  ],
  'plan.option': [
    ["E| We have two options. Stop on lap {lap}, or stretch it if the tyres hold on.", "D| Let me feel them for a lap."],
  ],
  'places.up': [
    ["E warm| That's {n} places since the start. I'm impressed. Don't tell anybody.", "D dry| I'll tell everybody."],
    ['E happy| {n} places made up, {me}! Keep going!', "D happy| Who's next?"],
  ],
  'lead.gap': [
    ["E| You're leading by {gap}. No need to rush anything.", 'D| Not rushing.'],
    ["E| {gap} back to {who}. This one is in your hands, {me}.", 'D| I like it there.'],
  ],
  'lead.press': [
    ['E firm| {who} is {gap} behind, and this is for the win. No mistakes.', 'D sharp| No mistakes.'],
    ['E firm| You have {gap} in hand, and the win is right there. Clean laps.', 'D sharp| Clean laps. Copy.'],
  ],
  'push.podium': [
    ["E firm| {gap} to {who}, and that's the podium. Go and get it!", 'D sharp| Going to get it!'],
    ["E firm| The podium is {gap} up the road. Come on, {me}!", "D sharp| I can see it!"],
  ],
  'push.points': [
    ['E firm| The last point is {gap} up the road. Go and take it.', "D sharp| It's mine."],
  ],
  'push.late': [
    ['E firm| {laps} laps left, and {who} is {gap} ahead. If you have anything left, now.', 'D sharp| I have something left.'],
    ['E firm| The next car is only {gap} ahead. {laps} laps, {me}. Now.', 'D sharp| Now. Copy.'],
  ],
  'hold.podium': [
    ["E firm| You're on the podium as it stands. {who} is {gap} behind. Hold on to it.", "D sharp| It's not for sale."],
  ],
});
