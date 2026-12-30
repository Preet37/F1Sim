import { book } from '../../audio/script/build';

/**
 * What the two commentators say while something is going on that takes longer than a
 * sentence: a lap against the clock, and a fight that lasts for laps.
 *
 * The rules of `race.ts` hold here as well. Dex has no holes in his lines, because nobody
 * recorded a name in his voice. What he says about THIS race is only said when the key he
 * is under has been checked, in `LapStory` and `RaceStories`.
 *
 * A LAP GETS LOUDER. The start of it is lively, the second sector is excited, and only the
 * line is a roar. `probe:commentary` holds it to that.
 *
 * {who} is on the lap, or behind and coming. {whom} is the one to beat, or in front.
 */
export const LAP = book({
  // --- The start of it ------------------------------------------------------------
  'lap.on': [
    ["L lively| Out of the last corner comes {who}, and away we go."],
    ['L lively| On board with {who} now. Here comes the lap.'],
    ["L lively| Let's go with {who}, out of the last corner, and the clock is running."],
    ['L lively| We join {who} for this one. One lap, and everything in it.'],
    ['L lively| {who} is about to start a lap. Watch the sectors.'],
    ['L lively| Eyes on {who}. This is where it counts.'],
    ["L lively| Here's {who}, winding it up for a lap."],
  ],
  'lap.on.cut': [
    ['L lively| {who} is in the drop zone, and this lap has to be the one.'],
    ['L lively| Out, as it stands. {who} needs something from this lap.'],
  ],
  'lap.on.target': [
    ["L lively| It's {whom} at the top, and that's the lap to beat."],
    ['L lively| {whom} has the time to beat.'],
    ['L lively| The one to catch is {whom}.'],
    ['L lively| {whom} is fastest so far.'],
  ],
  'lap.on.own': [
    ['C lively| Already the fastest, and going again. Greedy. I like it.'],
    ['C lively| Fastest of all, and still not happy. That tells you who gets up early.'],
  ],
  'lap.join': [
    ['L lively| Now look at this. {who} is on a good one.'],
    ['L lively| Quickly, over to {who}!'],
    ['L lively| Hold on. Keep an eye on {who} here.'],
  ],
  // On a lap that they had looked away from.
  'lap.back': [
    ['L lively| Back on board with {who}.'],
    ['L lively| And back to {who}.'],
    ["L lively| Now, {who}. Still on this lap."],
    ["L lively| Let's go back to {who}."],
    ["L lively| {who} again, then."],
  ],

  // --- The first sector --------------------------------------------------------------
  'lap.s1.purple': [
    ["L lively| Oh, that's quick! {who} goes purple in sector one!"],
    ['L lively| Purple in the first sector! Nobody has been quicker there!'],
    ['L lively| {who}, fastest of anybody in sector one!'],
    ['L lively| The first sector is purple! What a way to begin!'],
    ['L lively| Best first sector of the session, and it belongs to {who}!'],
  ],
  'lap.s1.second': [
    ["L lively| {who} has the second best first sector of them all."],
    ['L lively| Second fastest of anybody in the first sector.'],
    ['L lively| Only one car has been quicker through sector one.'],
    ['L lively| {who} is second fastest in the first sector.'],
  ],
  'lap.s1.place': [
    ["L lively| {who} goes {place} fastest in sector one."],
    ['L lively| {Place} fastest in the first sector.'],
    ['L lively| Sector one done, and {who} is {place} fastest there.'],
    ["L lively| That's the {place} fastest first sector we've had."],
  ],
  'lap.s1.green': [
    ["L lively| {who} is up on that first sector. A new personal best."],
    ['L lively| Green in the first sector! The best {who} has done.'],
    ['L lively| A personal best in sector one for {who}!'],
    ['L lively| {who} has never been quicker through the first sector today.'],
  ],
  'lap.s1.slow': [
    ['L| Not much in the first sector. {Place} fastest there.'],
    ['L| {who} is only {place} fastest in sector one.'],
  ],

  // --- The gap at the first line ---------------------------------------------------------
  'gap1.up.n': [
    ['L lively| {n} tenths up on {whom}!'],
    ["L lively| That's {n} tenths quicker than {whom} was here!"],
    ['L lively| {n} tenths to the good, against {whom}!'],
  ],
  'gap1.up.1': [
    ["L lively| {who} is a tenth to the good!"],
    ['L lively| A tenth up on {whom}!'], ['L lively| One tenth quicker than {whom}!']],
  'gap1.up.h': [
    ["L lively| It's {who}, by the width of a tyre!"],
    ['L lively| Just ahead of {whom}, by almost nothing!'], ['L lively| In front of {whom} by a breath!']],
  'gap1.up.s': [
    ["L lively| {gap} seconds quicker than {whom}! That's enormous!"],
    ['L lively| {gap} seconds up on {whom}!']],
  'gap1.down.n': [
    ['L lively| {n} tenths down on {whom}.'],
    ['L lively| {whom} was {n} tenths quicker to this point.'],
    ['L lively| {n} tenths to find now, to beat {whom}.'],
  ],
  'gap1.down.1': [["L lively| A tenth down on {whom}. That's nothing."], ['L lively| Only a tenth behind {whom}.']],
  'gap1.down.h': [
    ["L lively| {who} and {whom}, side by side on the clock!"],
    ['L lively| Level with {whom}, near enough!'], ['L lively| Nothing between that and {whom}!']],
  'gap1.down.s': [
    ["L| {whom} was a long way quicker there. {gap} seconds."],
    ['L| {gap} seconds down on {whom}.'], ["L| But that's {gap} seconds slower than {whom}."]],
  'gap.own.up': [['L lively| {n} tenths up on their own best lap!'], ['L lively| Quicker than their own best, by {n} tenths!']],
  'gap.own.down': [['L| A little down on their own best lap.'], ['L| Not as quick as the lap that put them on top.']],

  // --- In between ------------------------------------------------------------------------
  'lap.mid.up': [
    ["C lively| You can hear it. No waiting, no second thoughts. Straight back on the power."],
    ["C lively| I'm leaning into the corners up here. It doesn't help. I do it anyway."],
    ["C lively| Now the hard part. You know it's a good lap, and you have to drive as if you don't."],
    ["C lively| Don't touch anything. Don't even breathe."],
    ["C lively| When it goes like this it doesn't feel quick. You're just early everywhere."],
    ['C lively| Somebody in another garage has just put their coffee down.'],
    ["C lively| This is where the hands start to shake. Later, please. Shake later."],
  ],
  'lap.mid.down': [
    ["C| Now you have to choose. Take the risk, or save the tyres and go again."],
    ["C| It isn't gone. Two good braking points and you have a tenth back."],
    ["C| You can't chase it. You chase it, you slide, and then it really is gone."],
    ["C| It never takes much. One corner a little too wide, and that's your gap."],
    ['C| You feel it before they tell you. A bad lap has a smell.'],
  ],

  // --- The second sector --------------------------------------------------------------------
  'lap.s2.both': [
    ["L excited| Two out of two! Nobody can touch {who} so far!"],
    ['L excited| Purple again! Two sectors, and both of them the best of all!'],
    ['L excited| And another one! {who} is fastest in sector two as well!'],
    ['L excited| Purple, purple! {who} is flying!'],
  ],
  'lap.s2.purple': [
    ["L excited| The best middle sector of anybody! {who} is on it!"],
    ['L excited| Fastest of anybody in the middle sector!'],
    ['L excited| Purple in sector two! This lap has come alive!'],
    ['L excited| {who} goes purple in the second sector!'],
  ],
  'lap.s2.second': [
    ["L excited| {who} is second fastest there, and still in this!"],
    ['L excited| Second fastest in the middle sector!'],
    ['L excited| Only one car has done that sector quicker!'],
  ],
  'lap.s2.place': [
    ['L lively| {Place} fastest in sector two.'],
    ['L lively| That was the {place} fastest middle sector for {who}.'],
    ["L lively| Two sectors done. {who} was {place} fastest in that one."],
  ],
  'lap.s2.green': [
    ["L lively| {who} has never done that sector quicker!"],
    ['L lively| Another personal best! {who} is finding time.'],
    ['L lively| Green in sector two for {who}!'],
  ],
  'gap2.up.n': [
    ['L excited| {n} tenths up on {whom}, with one sector to go!'],
    ['L excited| {n} tenths! {who} is {n} tenths up!'],
    ['L excited| Still quicker than {whom}, by {n} tenths!'],
  ],
  'gap2.up.1': [
    ["L excited| {who} is a tenth up! Hold on to it!"],
    ['L excited| A tenth up on {whom}, and one sector left!'], ['L excited| One tenth in hand over {whom}!']],
  'gap2.up.h': [
    ["L excited| {who}, by a whisker! One sector to go!"],
    ['L excited| Ahead of {whom} by next to nothing!'], ['L excited| Up on {whom}, but only just!']],
  'gap2.up.s': [['L excited| {gap} seconds up on {whom}! {gap}!']],
  'gap2.down.n': [
    ['L lively| {n} tenths behind {whom}, with one sector to go.'],
    ['L lively| Still {n} tenths off {whom}.'],
    ["L lively| {whom} is {n} tenths away, and there's not much lap left."],
  ],
  'gap2.down.1': [
    ["L excited| One tenth to find, and one sector to find it!"],
    ['L excited| A tenth down on {whom}! Is there a tenth in the last sector?'], ['L excited| {whom} is only a tenth away!']],
  'gap2.down.h': [
    ["L excited| Dead level! It all comes down to the last sector!"],
    ["L excited| There's nothing in it! Level with {whom}!"], ['L excited| Too close to call! {who} against {whom}!']],
  'gap2.down.s': [
    ["L| {whom} is {gap} seconds up the road on the clock. That's too much."],
    ['L| {gap} seconds off {whom}. Not this time.']],
  // Against the last one who goes through, when that is the lap that matters.
  'cut.up.n': [['L lively| {n} tenths inside the cut!'], ['L lively| Safe by {n} tenths, if it stays like this!']],
  'cut.up.0': [
    ["L excited| {who} is in, by almost nothing!"],
    ['L excited| Just inside the cut! Only just!']],
  'cut.down.n': [['L lively| {n} tenths outside the cut.'], ['L lively| {n} tenths more, and {who} is through.']],
  'cut.down.0': [
    ["L excited| Next to nothing outside the cut!"],
    ['L excited| Right on the edge of the cut!']],
  'lap.course': [
    ['L lively| On course for {place}!'],
    ["L lively| That's good enough for {place}, if it holds."],
    ['L lively| Keep that up, and {place} is there for {who}.'],
  ],

  // --- The last corner ---------------------------------------------------------------------------
  'lap.last': [
    ["L excited| Last corner! It's going to be close!"],
    ['L excited| Now the run to the line!'],
    ['L excited| Here comes {who}! Watch the clock!'],
    ['L excited| Out of the last corner! Is it enough?'],
    ['L excited| {who}, on the power, to the line!'],
    ['L excited| One more corner! Come on, stop the clock!'],
  ],

  // --- The line -------------------------------------------------------------------------------------
  'lap.pole.sure': [
    ["L roar| {who}! Pole position! Nobody can take it away now!"],
    ["L roar| That's pole position for {who}! What a lap!"],
    ['L roar| Pole position! {who} has done it, and nobody is left to answer!'],
    ["L roar| It's pole! {who} is on pole, with the very last lap!"],
  ],
  'lap.pole': [
    ["L roar| Look at that time! {who} is fastest! Provisional pole for {who}!"],
    ["L roar| Yes! {who} goes fastest! That's pole, as it stands!"],
    ['L roar| Oh, what a lap! {who} is on provisional pole!'],
    ["L roar| It's {who}! To the top! Provisional pole!"],
    ['L roar| {who} takes it! Fastest of all!'],
    ['L roar| Stop the clock! {who} goes to the top of the times!'],
  ],
  'lap.top': [
    ['L excited| {who} goes to the top of the times!'],
    ['L excited| Nobody has been quicker! {who} is fastest!'],
    ["L excited| That's the best lap so far, and it's {who}!"],
  ],
  'lap.own': [
    ["L roar| {who} finds even more! Fastest again!"],
    ['L roar| Even quicker! {who} was on top, and has just gone faster!'],
    ["L roar| {who} beats {who}! Fastest already, and it's faster now!"],
  ],
  'lap.first': [
    ["L lively| {who} gets us started. There's a time to aim at now."],
    ['L lively| {who} sets the first time.'],
    ['L lively| The first lap is on the board, and it belongs to {who}.'],
  ],
  'by.n': [['L excited| By {n} tenths, from {whom}!'], ['L excited| {n} tenths clear of {whom}!']],
  'by.1': [
    ["L excited| One tenth! That's all, from {whom}!"],
    ['L excited| By a tenth, from {whom}!'], ['L excited| A tenth clear of {whom}!']],
  'by.h': [['L excited| By {n} hundredths! {n} hundredths, from {whom}!'], ['L excited| Only {n} hundredths in it, from {whom}!']],
  'by.0': [
    ["L excited| You could cover them both with a hand, {who} and {whom}!"],
    ['L excited| By nothing at all! {whom} is right there!']],
  'by.s': [
    ["L excited| And by {gap} seconds! {whom} has some work to do!"],
    ['L excited| {gap} seconds clear of {whom}!']],
  'lap.wow': [
    ["C lively| I'd have lifted. Everybody would have lifted. That one didn't."],
    ['C lively| Oh, what a drive! That was special.'],
    ["C lively| I've stopped breathing. When did I stop breathing?"],
    ['C lively| That was every corner, Miles. Every single one.'],
    ["C lively| You get a lap like that, and you just sit there and laugh in your helmet."],
    ["C lively| Beautiful! You can't teach that. I know, somebody tried to teach me."],
    ['C lively| Print that one out and put it on the wall!'],
  ],
  'lap.second': [
    ['L excited| {who} goes second!'],
    ['L excited| Not quite! {who} is second!'],
    ['L excited| Second for {who}! Not enough to beat {whom}!'],
  ],
  'lap.place': [
    ["L lively| {who} finds the time! That's {place}!"],
    ['L lively| Up to {place} goes {who}!'],
    ['L lively| {who} improves! {place} now!'],
    ['L lively| From {was} to {place}! Well done, {who}!'],
  ],
  'lap.same': [
    ['L| Quicker than before, but {who} stays {place}.'],
    ['L| {who} finds a bit more. Still {place}, though.'],
    ["L| A better lap from {who}, and it doesn't change the board. {Place}."],
  ],
  'miss.n': [['L lively| {n} tenths short of {whom}.'], ['L lively| {n} tenths off the top.']],
  'miss.1': [
    ["L excited| One tenth! That's all it needed!"],
    ['L excited| A tenth away from {whom}!'], ['L excited| Missed it by a tenth!']],
  'miss.h': [['L excited| Missed it by {n} hundredths!'], ['L excited| {n} hundredths! That was the difference!']],
  'miss.0': [
    ["L excited| By nothing! You can't be closer than that!"],
    ["L excited| You couldn't put a sheet of paper between them!"]],
  'miss.s': [
    ["L| {gap} seconds is the gap to the top."],
    ['L| {gap} seconds off the best.']],
  'lap.no': [
    ["L| No improvement for {who}. That's still {place}."],
    ["L| {who} crosses the line, and it isn't enough. {Place}."],
    ["L| That lap doesn't change anything. {who} stays {place}."],
  ],
  'lap.no.top': [
    ["L| Not quicker this time, and it doesn't matter. {who} is still on top."],
    ['L| No improvement, but the best time still belongs to {who}.'],
  ],
  'lap.fade': [
    ["L lively| No! The last sector has taken it all back! {who} stays {place}."],
    ['L lively| Oh, it got away in the last sector! {who} stays {place}!'],
    ["L lively| It was there after two sectors, and now it isn't! No gain for {who}."],
  ],
  'lap.fade.why': [
    ['C| The tyres. They give you two good sectors, and in the third one they send you the bill.'],
    ['C| Those are the ones you drive again at night. All the way to the ceiling.'],
  ],
  'lap.in': [
    ["L lively| {who} is through, for now! That's a big lap!"],
    ['L lively| And that puts {who} through, as it stands!'], ['L lively| Out of the drop zone comes {who}!']],
  'lap.bump': [
    ['L lively| Which means {whom} drops into the danger zone.'],
    ['L lively| And that pushes {whom} out, as it stands!'],
    ['L lively| Bad news for {whom}, who is now outside the cut.'],
  ],
  'lap.still.out': [
    ['L lively| Not enough! {who} is still in the drop zone, in {place}!'],
    ["L lively| {who} doesn't find it! Still {place}, and still going out!"],
  ],
  'lap.deleted': [
    ["L lively| That one is gone for {who}. It won't count."],
    ["L lively| No, that lap won't count for {who}."],
    ['L lively| {who} loses that one! No time from that lap.'],
  ],
  'lap.deleted.why': [
    ["C| That white line never moves. I've checked."],
    ["C| All that work, and it's gone for the width of a tyre."],
  ],
  'lap.pits': [
    ["L| {who} has seen enough of that lap, and heads for the pits."],
    ['L| {who} gives up on that one, and comes in.'],
    ['L| Into the pits goes {who}. No time from that lap.'],
  ],

  // --- Around the laps -----------------------------------------------------------------------------------
  'q.outlap': [
    ["L| They're all still finding their way round. No times yet.", "C| Everybody wants an empty road, and nobody wants to be the first to go."],
    ["L| Nobody has set a time yet.", "C| They're warming the tyres. Too gentle and they're cold for the first corner. Too hard and they're finished by the last one."],
    ["L| All quiet on the board so far.", "C| Look how slowly they come round. That isn't laziness. That's cooking."],
  ],
  'q.board': [
    ['L| As it stands, {who} is fastest, {whom} is second, and {third} has third.'],
    ['L| The top three at the moment: {who}, {whom}, {third}.'],
    ['L| {who} on top, then {whom}, then {third}.'],
  ],
  'q.lead': [
    ["L| {who} leads the way, and {whom} is {n} tenths behind."],
    ['L| {who} is still the one to beat, {n} tenths ahead of {whom}.'],
    ['L| {n} tenths. That\'s what {who} has over {whom}.', "C| It sounds like nothing. In there it's a whole car's length, and you feel every inch of it."],
    ['L| Nobody has an answer for {who} yet. {n} tenths clear.'],
  ],
  'q.tight': [
    ['L| {n} cars inside one second. That\'s how close this is.', 'C| Get one corner wrong and you fall down the board like a man on ice.'],
  ],
  'q.you': [
    ["L| {n} tenths. That's the gap between {who} and the top. {Place}, as it stands."],
    ['L| {who} is {place} so far, {n} tenths off the top.'], ['L| {Place} for {who} at the moment. {n} tenths to find.']],
  'q.you.s': [
    ["L| {Place} for {who}, {gap} seconds from the top."],
    ['L| {who} is {place} so far, and {gap} seconds off the best.']],
  'q.you.drop': [
    ['L lively| {who} is in trouble. {Place}, and outside the cut.'],
    ['L lively| {who} is {place}, and as it stands that means going home early.'],
  ],
  'q.drop': [
    ['L| As it stands, {who} is out, and {whom} is the last one through.'],
    ["L| The line is between {whom} and {who}. One is safe, the other isn't.", "C| You sit in the car and you look at a screen, and you do sums. Horrible sums."],
    ['L| {whom} is hanging on by a thread. {who} is the one just outside.'],
  ],
  'q.rush': [
    ['L lively| {n} cars on the road, and nearly no time left!', 'C lively| Everybody has been saving this. Now they all want the same empty piece of road.'],
    ["L lively| Here's the rush. {n} cars out there, for the last laps!", "C lively| One yellow flag now, and half of them can go home."],
  ],
  'q.faster': [
    ['L| The times keep falling. {n} drivers have gone quicker in the last two minutes.', "C| It's the rubber. Every car that goes round leaves some grip behind for the next one."],
    ["L| {n} drivers have improved in the last two minutes.", 'C| So whatever you did ten minutes ago is worth nothing now. You have to go again.'],
  ],
  'q.still': [
    ['L lively| Time is up! But {n} cars are still on a lap, and those laps count!'],
    ['L lively| The clock has stopped, and {n} cars are still out there on a lap!'],
  ],
  'q.pole.win': [
    ["L roar| That's the end of it! Pole for {who}! It's pole for {who}!"],
    ["L roar| It's over! {who} is on pole position!"],
    ['L roar| Nobody can beat it! Pole position goes to {who}!'],
    ["L roar| And that's it! {who} keeps pole!"],
  ],
  'q.cut': [["L| That's the end of this part. {who} is the first one out."], ["L| Time is up, and {who} just misses the cut."]],
  'q.you.in': [['L lively| {who} goes through, in {place}.'], ['L lively| And {who} is safe. {Place}, and into the next part.']],
  'q.you.out': [
    ["L| Not today for {who}. {Place}, and that's where it ends.", "C| Get out, drink some water, and don't look at the times until tomorrow."],
    ["L| It ends here for {who}. {Place}, and out.", "C| That's a long evening. You'll know every tenth by name."]],
});

export const STORIES = book({
  // --- Somebody is catching somebody, lap after lap ---------------------------------------------
  'chase': [
    ['L lively| Lap after lap, {who} is closing on {whom}. {gap} now.'],
    ["L lively| It was {drop} seconds. Now it's {gap} between {who} and {whom}."],
    ['L lively| {laps} laps in a row now that {who} has been quicker than {whom}.'],
    ["L lively| Every lap, {who} is a little closer to {whom}. It's down to {gap}."],
    ['L lively| {whom} had {drop} seconds in hand over {who}. {gap} is all that\'s left.'],
  ],
  'chase.step': [
    ["L lively| {who} was {n} tenths quicker that time. {whom} has a problem."],
    ['L lively| {who} took {n} tenths out of {whom} on that last lap!'],
    ['L lively| {n} tenths in one lap! {who} is coming for {whom}.'],
    ['L lively| Another {n} tenths gone. {whom} is running out of road, and {who} knows it.'],
  ],
  'chase.laps': [
    ["L lively| {gap} between them, and shrinking. {laps} laps, and {who} will be there."],
    ['L lively| At this rate, {who} is with {whom} in {laps} laps.'],
    ['L lively| Do the sums. {gap} seconds, {laps} laps, and {who} is on the back of {whom}.'],
  ],
  'chase.lead': [
    ['L lively| The lead was {drop}. Now {who} is {gap} behind {whom}, and closing.'],
    ['L lively| {whom} is being caught! {gap} the lead, and {who} is coming.'],
    ['L lively| {who} can see the lead now. {gap}, and {whom} has no answer.'],
  ],
  'chase.late': [
    ['L excited| {laps} laps left, and {who} is coming for {whom}!'],
    ['L excited| {who} is closing, and the laps are running out! {gap} to {whom}!'],
    ['L excited| Can {who} get there? {gap} behind {whom}, and {laps} laps to do it!'],
  ],
  'stretch': [
    ["L| {who} keeps finding time. {whom} is {gap} behind now, and it was {drop}."],
    ["L| {who} is pulling away. It was {drop} seconds to {whom}, and it's {gap} now."],
    ['L| {laps} laps in a row that {who} has been quicker than {whom}. The lead is {gap} seconds.'],
  ],
  'stretch.why': [
    ["C| It looks boring from here. In that car it's the best feeling in the world."],
    ['C| Once nobody is close, you can breathe. And a driver who can breathe looks after the tyres.'],
    ["C| That's how you break somebody. A little bit every lap, until they stop looking."],
  ],

  // --- Why. Each of these has been looked up before it is said ------------------------------------
  'why.younger': [
    ["C| It's the tyres. Newer rubber, and every corner is worth a little bit."],
    ["C| Fresher tyres. You don't drive any better. You just get to brake later."],
    ["C| Look at the age of the tyres, and there's your answer. That gap only goes one way."],
  ],
  'why.softer': [
    ["C| Softer tyres do that. Lots of grip, short memory."],
    ['C| Softer tyre. It grips now and it pays later. The question is how much later.'],
    ["C| That's the softer rubber talking. Use it while it lasts, because it won't."],
  ],
  'why.pace': [
    ["C| It isn't the rubber. They have the same. One of them is just braking later."],
    ["C| And the tyres are the same, so it isn't that. That's just somebody who is quicker today."],
    ["C| Same tyres, same age. No excuses in that one."],
  ],
  'why.older': [
    ["C| And on older tyres, too. That's not grip. That's hands."],
    ["C| That should be the other way round. Those tyres have done more work, and they're still quicker."],
  ],
  'tyre.age': [
    ['L| {who} has tyres {n} laps younger than {whom}.', "C| That's money in the bank. You wait for one bad exit from the car in front, and you spend it."],
    ["L| Look at the tyres here. {who} has done {n} laps fewer on that set than {whom}.", 'C| Then time is on your side. Every lap, theirs get worse a bit faster than yours.'],
  ],
  'tyre.age.old': [
    ["L| {who} is on the older tyres, by {n} laps, and won't let {whom} go.", "C| That takes some driving. Every corner you ask a bit more, and every corner there's a bit less."],
    ['L| {whom} has the newer tyres here, by {n} laps, and {who} is still right behind.', "C| Then you have to do it soon. This doesn't get easier."],
  ],
  'tyre.mix': [
    ['L| Different tyres here. {who} is on {tyres}, and {whom} is on {others} for now.'],
    ["L| It's {tyres} for {who}, and {others} for {whom}."],
    ['L| {who} went for {tyres}. {whom}, just ahead, is on {others}.'],
  ],
  'tyre.mix.soft': [
    ["C| More grip now, less later. If I'm behind on those, I go now."],
    ['C| So the one behind has the grip now, and the one in front has it at the end. If there is an end.'],
    ["C| Attack early on the soft one. In a few laps it's a different conversation."],
  ],
  'tyre.mix.hard': [
    ["C| Hard tyres, long game. You don't win it on this lap. You win it when the other one runs out."],
    ['C| The harder tyre takes its time. You sit there, you wait, and you let the other one fall apart.'],
  ],
  'tyre.save': [
    ["L| {who} is {n} laps into this set of tyres now.", "C| So you give up a little bit every lap, and you hope nobody notices. Somebody always notices."],
    ["L| {who} has done {n} laps on this set, and has to look after it now.", "C| Early off the power, slow hands, no kerbs. It's like carrying a full glass across a room."],
    ["L| {n} laps on those tyres for {who}.", 'C| You save them in the fast corners and you spend them in the slow ones. Get it the wrong way round and you walk home.'],
  ],
  'tyre.fade': [
    ['L lively| {who} is losing time. {n} tenths slower than the lap before.', "C| That's the tyres. Now the pit wall has to choose. Change the plan, or sit there and watch."],
    ["L lively| That was a slow lap from {who}, by {n} tenths.", "C| They're going off. If I'm the team, I don't wait for the lap we wrote down this morning."],
  ],
  'stops.more': [
    ['L| {whom} has made one more stop than {who}.', "C| So one has the road, and the other one has the rubber. Ask me on the last lap which I'd rather have."],
    ["L| Remember, {who} has stopped once less than {whom}.", "C| That's twenty seconds you didn't spend. The tyres know about it, though."],
  ],

  // --- The pits, as a move ---------------------------------------------------------------------------
  'under.try': [
    ['L lively| {who} goes first! In before {whom}!', "C| That's how you pass somebody who won't be passed. New tyres, one big lap, and hope they stay out too long."],
    ["L lively| {who} is in, and {whom} stays out. That's a move for the place.", "C| Now it's a race against a car you can't even see."],
  ],
  'overcut': [
    ["L lively| Staying out has worked! {who} is ahead of {whom}!", "C lively| Everybody runs for new tyres, and sometimes the old ones still had something in them."],
    ['L lively| {who} stayed out longer, and comes out ahead of {whom}!', "C lively| The long way round! Clear road, old tyres, and nothing left to save."],
  ],

  // --- A fight, close up ---------------------------------------------------------------------------------
  'over.ready': [
    ["L lively| {who} has the extra power now. {whom} knows it's coming.", "C| And knowing it doesn't help. You can only be in the right place."],
    ['L lively| {who} was inside a second at the line, so there\'s extra power for this lap.', "C| The trick is not to use it where they expect it."],
    ['L lively| Extra electric power for {who} now, right behind {whom}.', 'C| You get it for being close. So the last thing you do is let go.'],
  ],
  'batt.low': [
    ["L lively| {whom} has nothing left in the battery! Now, {who}!", "C lively| You can't fight on a straight with an empty battery. You just wave."],
    ['L lively| {whom} is nearly out of battery, and {who} is right there!', 'C lively| Then the straight gets very, very long. You put your foot down, and nothing more comes.'],
  ],
  'fight.hot': [
    ['L excited| {who} is right there! How long can {whom} hold on?'],
    ["L excited| Look at this! {who} and {whom}, for {place}, and there's nothing in it!"],
    ['L excited| {gap}! {who} is all over {whom}!'],
    ['L excited| Still {whom}! Still {who}! Neither of them is giving a yard!'],
    ['L excited| {who} is so close now! {whom} has to get every corner right!'],
  ],
  'fight.still': [
    ["L| {who} hasn't given up on {whom}. {gap} between them."],
    ["L| Still {whom} ahead of {who}. {gap} in it."],
    ['L| Back to the fight for {place}. {whom} has it, and {who} is still there.'],
  ],
  'fight.last': [
    ["L excited| This is the last lap for it! {who} against {whom}!"],
    ['L excited| One lap to do it, {who}! {whom} is right in front!'],
    ['L excited| Last chance for {who}! {gap} behind {whom}!'],
  ],
  'why.lead': [
    ["C lively| No more dirty air. Now it's just you, and the thing you've been asking for since the start."],
    ["C lively| Getting there is one thing. Now everybody is looking at your gearbox."],
    ["C lively| That's the best view there is. And now you have to deserve it every lap."],
  ],
  'fast.again': [
    ['L lively| Fastest lap again! {who} beats their own time!'],
    ["L lively| {who} goes quicker still! That's another fastest lap."],
  ],
  'pace.lap': [
    ["L| {n} tenths. That's what {who} took out of {whom} on that lap."],
    ['L| {who} was {n} tenths quicker than {whom} last time round.'],
    ['L| On that last lap, {n} tenths between them. {who} is the quicker one, and {whom} is in the way.'],
  ],

  // --- On board ----------------------------------------------------------------------------------------------
  'on.you': [
    ['L lively| On board with {who} now, in {place}. {whom} is {gap} up the road.'],
    ["L lively| Let's ride with {who}. {Place}, and {gap} behind {whom}."],
    ["L lively| We're with {who}. The next target is {whom}, {gap} ahead."],
  ],
  'on.you.back': [
    ['L lively| On board with {who}, in {place}, with {whom} in the mirrors. {gap}.'],
    ['L lively| {who} has company. {whom} is {gap} behind, and wants {place}.'],
  ],
  'on.lead': [
    ['L lively| On board with the leader now. {who}, {gap} ahead of {whom}.'],
    ["L lively| Nothing but road ahead of {who}. {whom} is {gap} back."],
    ['L lively| This is what first place looks like. {who} leads, and {whom} is {gap} behind.'],
  ],

  // --- The end of it --------------------------------------------------------------------------------------------
  'laps.few': [
    ["L excited| {who} from {whom}, by {gap}, and {laps} laps to go!"],
    ['L excited| {laps} laps to go! {who} leads, and {whom} is only {gap} behind!'],
    ["L excited| Just {laps} laps left, and it's {gap} between {who} and {whom}!"],
  ],
  'laps.few.clear': [
    ["L lively| {laps} laps left, and {who} has {gap} seconds to play with."],
    ['L lively| {laps} laps to go. {who} has {gap} seconds in hand.'],
  ],
});
