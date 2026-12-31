import { book } from '../../audio/script/build';

/**
 * What the two commentators say. Miles Renshaw (L) calls the race; Dex Calloway (C) used
 * to drive in one, and says why things happen. Both are invented.
 *
 * RULES THE LINES KEEP
 * - A driver can be a real person. Nothing is said about anybody but what they are doing
 *   in this race: no opinion, no history, no gossip, and no "he" or "she".
 * - Nothing here is anybody's famous line.
 * - Dex says what is true of racing, never what is true of this race, unless the key he
 *   is under has checked it.
 * - The words get shorter as it gets louder.
 *
 * {who} is the one doing it, {whom} the one it is done to. A key with `~` has no name.
 */
export const RACE = book({
  // --- Before the lights: a few seconds, no more --------------------------------
  'welcome': [
    ['L lively| Welcome to {circuit}! {who} is on pole position.'],
    ['L lively| {circuit}, and a full grid. {who} starts first, {whom} beside them.'],
    ["L lively| It's race day at {circuit}. On pole, {who}."],
  ],
  'welcome.wet': [
    ['L lively| Welcome to a very wet {circuit}! {who} is on pole.'],
  ],
  'formation': [
    ['L lively| And away they go on the formation lap. One slow lap, and then it counts.', "C| Weave, brake, burn the clutch, find your grid slot. And try not to think about turn one."],
    ['L lively| Engines fire, and the grid rolls away. This is the formation lap.', "C lively| Longest lap of the day, this one. Your heart's already racing and you're doing eighty."],
  ],
  'lights': [
    ['L lively| Here come the red lights.'],
    ['L lively| Engines up. Everybody waiting.'],
    ['L lively| The grid is ready. Watch the lights.'],
    ["L lively| All of them in place. Here we go."],
    ["L lively| It goes very quiet in here just before this."],
    ["L lively| Five lights, and then it's up to them."],
  ],
  'go': [
    ["L roar| And they're racing!"],
    ['L roar| The lights are out! Here they come!'],
    ["L roar| Green, green! They're off!"],
    ['L roar| Off they go, all of them, into one corner!'],
  ],
  'go.any': [
    ["L roar| And they're racing!"],
    ['L roar| The lights are out! Here they come!'],
  ],

  // --- The first lap ------------------------------------------------------------
  'start.lead.keep': [
    ['L excited| {who} holds the lead into the first corner!'],
    ['L excited| Good start from {who}, still in front!'],
    ["L excited| {who} gets away well, and it's {whom} in second!"],
  ],
  'start.lead.new': [
    ['L roar| {who} takes the lead! {whom} has lost it at the start!'],
    ["L roar| And it's {who} in front! What a launch!", 'C lively| All in the first fifty yards. Everybody else was still spinning their wheels.'],
    ["L roar| {whom} is slow away, and {who} is through! {who} leads!"],
    ["L roar| {who} gets there first! A new leader into the first corner!", "C lively| That's the whole grid's hard work, gone in three seconds. Somebody is going to be quiet at dinner."],
    ["L roar| Look at that start! {who} goes from the grid to the lead!"],
  ],
  'start.up': [
    ['L excited| Look at {who}! Up to {place} already!'],
    ['L excited| {who} has made up a lot of ground. {place} now!'],
  ],
  'start.down': [
    ['L lively| A poor start for {who}, down to {place}.', 'C| Too much throttle, and the tyres just give up on you. It feels like forever in there.'],
    ['L lively| {who} has dropped back to {place}. Not the start they wanted.'],
  ],
  'start.order': [
    ['L lively| So, {who} leads, from {whom}, with {third} in third.'],
    ['L| The order at the front: {who}, {whom}, and {third}.'],
    ["L| Let's see how that shook out. {who}, then {whom}, then {third}."],
    ["L lively| Everybody breathe. {who} is in front, {whom} is second, and {third} is third."],
    ["L| So that's the start done. It's {who}, {whom}, {third}."],
  ],
  'start.clean': [
    ['L lively| And everybody is through.', "C| That's harder than it looks, Miles. You're blind in there. It's all smoke and elbows."],
    ['L lively| No contact in the first corners. All of them still running.', "C| Everybody was sensible. Don't worry, it won't last."],
  ],

  // --- Hello, once there is time for it -------------------------------------------
  'booth': [
    ["L| Time to say hello properly. I'm Miles Renshaw, and next to me is Dex Calloway.", "C| Hello, everybody. I have a warm coffee and a good chair, so for once I'm happier than the drivers."],
    ["L| If you've just joined us, I'm Miles Renshaw, and this is Dex Calloway, who used to do this for a living.", 'C| Used to. My neck still sends me letters about it.'],
    ['L| Miles Renshaw with you for this one, and Dex Calloway is here to tell us what it really feels like.', 'C| Loud, Miles. It feels loud.'],
    ["L| Miles Renshaw here, and beside me, the only one of us who has ever done this, Dex Calloway.", "C| Done it, crashed it, paid for it. Hello."],
    ["L| Hello again. I'm Miles Renshaw. Dex Calloway is next to me, and is already standing up.", "C| I can't sit down for the first lap. I never could."],
    ["L| With you all the way to the flag, Miles Renshaw and Dex Calloway.", "C| And if it gets boring, I'll tell you about my knees."],
  ],
  'weather.dry': [
    ['L| A dry track, Dex. What are they thinking about?', 'C| Tyres. Always tyres. You start thinking about them on Thursday and you stop on Monday.'],
    ['L| No rain about.', 'C| Good. That means whoever wins this will have to do it the honest way.'],
    ['L| The sky is clear, for the moment.', 'C| The sky never tells you, Miles. The sky just does it.'],
  ],
  'weather.wet': [
    ["L| It's wet out there. What does that do to a driver?", 'C| Your hands go quiet. Every line you know is wrong, and the rubber you want on a dry day is like ice.'],
    ['L| How much can they see in this spray, Dex?', 'C| Nothing. You follow a red light, and you hope the person it belongs to knows where the road is.'],
  ],

  // --- Passes ----------------------------------------------------------------------
  'pass': [
    ['L lively| {who} is past {whom}, for {place}.'],
    ["L lively| {who} goes through on {whom}. That's {place}."],
    ['L lively| And {whom} loses out to {who}.'],
    ['L lively| {place} for {who}, and {whom} has to follow.'],
    ['L lively| There goes {who}, up to {place}.'],
    ['L| A change further back. {who} gets by {whom}.'],
  ],
  'pass.at': [
    ['L lively| {who} on {whom}, at {corner}. Done.'],
    ['L lively| Nice move at {corner}! {who} takes {place}.'],
    ['L lively| {whom} leaves the door open at {corner}, and {who} walks in.'],
  ],
  'pass.hot': [
    ['L excited| {who} goes for it! And makes it! {place}!'],
    ['L excited| Down the inside! {who} is through on {whom}!'],
    ['L excited| {who} has done it! {place}!'],
    ["L excited| It's {who}, past {whom}! What a move!"],
    ["L excited| {whom} can't hold on! {who} takes {place}!"],
  ],
  'pass.hot.at': [
    ['L excited| {who}, late on the brakes at {corner}! Past {whom}!'],
    ['L excited| {corner}, and {who} is through! {place}!'],
  ],
  'pass.lead': [
    ['L roar| {who} takes the lead! {who} leads the race!'],
    ["L roar| Past {whom}! We have a new leader, and it's {who}!"],
    ['L roar| {who} hits the front!'],
  ],
  'pass.back': [
    ['L excited| And straight back at them! {who} takes it back!', "C lively| I love that. They haven't even had time to enjoy it."],
    ["L excited| No, {who} isn't having it! Back in front!"],
    ["L excited| Hold on, {who} comes back! {whom} had it for a moment, and it's gone!"],
    ["L excited| Not so fast! {who} is back ahead of {whom}!"],
    ["L excited| And {who} answers! What a fight!"],
    ["L excited| They've swapped again! {who} from {whom}!", "C lively| Don't stop! Let them do this all day!"],
  ],
  'why.tyres': [
    ['C| Look at the age of the tyres. One of them has grip and the other one has hope.'],
    ['C| Newer tyres. You get to brake later, turn earlier, and look like a genius.'],
    ["C| When their tyres are older than yours, you don't have to be brave. You only have to be patient."],
  ],
  'why.brakes': [
    ["C| That's all in the last ten yards of braking. You go in there not quite sure you're coming out."],
    ['C lively| Beautiful. Late, but not too late, and then straight on the power.'],
    ['C| Made two corners earlier, that one. The exit is where you do the work.'],
  ],
  'why.straight': [
    ['C| Sat in the slipstream all the way down, popped out, thank you very much.'],
    ['C| Nothing you can do about that. You see them in the mirror, and then you see them in front.'],
    ['C| No tricks in that one. More speed on the straight, and a nice clean line at the end of it.'],
  ],

  // --- Fights ---------------------------------------------------------------------------
  'battle': [
    ['L| Keep an eye on {who}, {gap} behind {whom}, and closing.'],
    ['L| {who} is catching {whom}. {gap} between them.'],
    ["L| Here's a fight for {place}. {whom} ahead, {who} coming.", 'C| You can feel somebody back there. You start driving in your mirrors.'],
    ['L| {who} has {whom} in sight now. {gap} is the gap.', "C| That's the good part. You stop driving the lap and you start driving the other car."],
    ['L| Further back, {who} is reeling in {whom}.'],
    ["L| {who} is quicker than {whom} at the moment, and it's only {gap}."],
    ["L| Don't lose sight of {who}. {whom} is next on the list, {gap} up the road."],
    ["L| There's something building here. {who}, {gap} away from {whom}."],
    ["L| {whom} will know all about {who} by now. {gap}, and shrinking.", "C| Your engineer tells you the number. You don't want the number. You want them to go away."],
    ["L| Eyes on {place}. {who} wants it, and {whom} has it."],
    ["L| {who} is having a good spell here. {whom} is getting closer every corner."],
    ["L| Is there a move coming from {who}? {whom} is only {gap} ahead.", "C| Not yet. First you follow. You find out where they're weak, and you keep it to yourself."],
    ["L| Here comes {who}. {gap}, and {whom} can hear it."],
  ],
  // Only where a flap still opens for whoever is close: Formula 2 and 3.
  'battle.drs': [
    ['L| {gap} now from {who} to {whom}.', "C| Inside a second it all changes. They get the wing open and it's a different game."],
  ],
  'battle.close': [
    ['L lively| {who} is all over the back of {whom}!'],
    ["L lively| There's nothing between {whom} and {who}!", "C lively| Don't blink now."],
    ['L lively| {who} is looking left, looking right. {whom} is making it hard.'],
    ['L lively| This is close! {who}, right behind {whom}!'],
    ["L lively| {whom} can't shake off {who}!"],
    ['L lively| Look at {who}! Right under the rear wing of {whom}!'],
    ['L lively| {who} wants {place}, and wants it now!', 'C lively| {whom} might have a view on that.'],
    ['L lively| Nose to tail, {whom} and {who}.', "C| You can't see anything back there. You see a gearbox and a red light."],
    ['L lively| {who} is having a look at {whom}. Not this time.'],
    ['L lively| {whom}, with a mirror full of {who}.'],
    ['L lively| Any moment now. {who} is right there with {whom}.'],
    ["L lively| {gap}! That's all there is between {whom} and {who}!"],
  ],
  'battle.long': [
    ['L| {laps} laps now that {who} has been behind {whom}.', 'C| And every lap in that dirty air cooks the tyres a bit more. At some point you have to go, or back off.'],
    ['L| {whom} is still ahead of {who}. How do you break somebody down like that, Dex?', 'C| You show them the nose in the same place every lap. Then one lap you do it somewhere else.'],
    ['L| {who} and {whom} again. {laps} laps of this now.', 'C| It gets personal after a while. You know every scratch on the back of that car.'],
  ],
  'battle.train': [
    ["L| There's a queue behind {whom}.", "C| That's what we call a train. Nobody can pass, everybody is angry, and the driver at the front feels terrible about none of it."],
    ['L| {whom} has a line of cars behind, and nobody can find a way by.', "C| The second one can't pass, so the third one can't either. You're not racing now. You're queueing."],
    ['L lively| Look how many cars {whom} is holding up!', 'C| And doing it well. Put the car in the middle of the road, be quick where it counts, and let them get angry.'],
    ["L| {whom} is at the front of a long line of cars.", "C| Somebody back there will lose patience. It's never the one you think."],
    ["L| It's a traffic jam behind {whom}.", "C| Your brakes get hot, your tyres get hot, you get hot. And you're going nowhere."],
    ["L| Everybody is stuck behind {whom}.", "C| This is where you stop and get new tyres, if you're clever. If you're not, you sit there and shout."],
  ],

  // --- The front of the race ---------------------------------------------------------------
  'leader': [
    ['L| {who} leads by {gap} seconds.'],
    ['L| At the front, {who}, {gap} clear of {whom}.'],
    ['L| {who} still in control. {gap} the gap to {whom}.'],
    ['L| Nothing wrong at the front. {who} has {gap} in hand.'],
    ['L| {whom} is second, {gap} down on {who}.'],
    ["L| And out in front it's still {who}, by {gap}."],
    ["L| {who} is having a quiet time of it in front. {gap} seconds clear."],
    ["L| No change at the top. {who} from {whom}, by {gap}.", "C| It looks easy from here. It never is. You start listening for noises that aren't there."],
    ["L| {gap}. That's the gap from {who} to {whom}."],
    ["L| {whom} is chasing, but {who} is still {gap} away."],
  ],
  'leader.away': [
    ['L| {who} is getting away out there. {gap} seconds now.', "C| It's lovely when it's like that. Clear road, clean air, and the engineer only calls to say well done."],
    ["L| {gap} seconds. That's how far ahead {who} is now.", 'C| The danger there is you start thinking about dinner. You have to give yourself little jobs.'],
  ],
  'leader.close': [
    ['L lively| {whom} is closing on {who} for the lead! {gap}!'],
    ['L lively| The lead is down to {gap}. {who} can hear {whom} now.'],
  ],
  'top.three': [
    ['L| The top three: {who}, {whom}, {third}.'],
    ['L| {who} leads from {whom}. {third} is third.'],
    ['L| As they run: {who}, then {whom}, then {third}.'],
    ["L| Let's go through them. {who} leads, {whom} is second, and {third} has third."],
    ["L| At the front, {who}. Behind them, {whom} and {third}."],
    ["L| If it ended now, it would be {who}, {whom} and {third} on the podium."],
  ],
  'fastest': [
    ['L| Fastest lap of the race, and it goes to {who}.'],
    ['L| {who} has just gone quicker than anybody else today.'],
    ['L| A new fastest lap, from {who}.', "C| That's a driver who has just found something. Watch the next two laps."],
  ],

  // --- Pit stops --------------------------------------------------------------------------------
  'pit.in': [
    ['L| {who} is into the pits.'],
    ['L| In comes {who}.'],
    ['L| A stop for {who}.'],
    ['L| {who} peels off into the pit lane.'],
  ],
  'pit.in.leader': [
    ['L lively| The leader is coming in! {who} gives up the front.'],
    ['L lively| {who} stops from the lead. {whom} goes through.'],
  ],
  'pit.out': [
    ['L| {who} is back out, on {tyres}, in {place}.'],
    ['L| Out goes {who}. {place}.'],
  ],
  'pit.slow': [
    ["L lively| That's a slow stop for {who}!", "C| Those seconds are so long. You're sitting there with your foot on the brake, watching the race leave."],
    ['L lively| {who} is still in the box! Something has gone wrong there!', "C| One wheel, that's all it takes. Everybody practises it a thousand times, and then there's one wheel."],
  ],
  'pit.first': [
    ["L| And that's the first of the stops.", "C| Now it's chess. The minute one of them stops, everybody else has to decide if they believe them."],
    ['L| So the pit stops have begun.', 'C| Watch the clock now, not the cars. The race moves into the pit lane for a while.'],
    ['L| The first one in. Who follows?', "C| If you stop early you get the clean air. If you stop late you get the newer tyres at the end. Nobody ever knows which until it's over."],
  ],
  'pit.undercut': [
    ['L lively| {who} stopped first, and has come out ahead of {whom}!', "C lively| That's the undercut. New tyres, one big lap, and you pass somebody without ever seeing them."],
    ['L lively| It has worked for {who}! {whom} is out, and behind.'],
  ],
  'pit.stay': [
    ['L| {who} is staying out. A long run on these tyres.', "C| It's a gamble. The last few laps on an old tyre are like walking home in wet shoes."],
    ['L| No stop yet for {who}. Everybody else has new tyres.', "C| Then there's a plan. Or there's an argument going on over the radio."],
  ],

  // --- Trouble -------------------------------------------------------------------------------------
  'off': [
    ['L excited| {who} is off! Off at {corner}!'],
    ['L lively| A mistake from {who}, wide at {corner}.'],
    ['L lively| {who} runs out of road at {corner}.', 'C| Asked for too much. The tyre said no.'],
  ],
  'off~': [
    ['L excited| {who} is off the road!'],
    ["L excited| Oh, {who} has gone off!"],
    ["L excited| {who} is in trouble! Off the road!"],
  ],
  'spin': [
    ['L excited| {who} has spun! {who} is facing the wrong way!'],
    ['L excited| Round goes {who}!', "C| You're a passenger at that point. You just hope everybody misses you."],
  ],
  'crash': [
    ["L roar| Oh, that's a crash! {who} is in the wall!"],
    ['L roar| {who} has hit the barrier! Hard!'],
    ['L roar| Big trouble! {who} is in the wall!'],
  ],
  'crash.at': [
    ["L roar| Crash at {corner}! It's {who}!"],
    ["L roar| {who} is in the barrier at {corner}! That's a big one!"],
  ],
  'crash.after': [
    ["C| That's a hard hit. These cars are built for exactly this, and they're very, very good at it."],
    ['C| It goes so quiet in there after a big one. First you count your fingers.'],
  ],
  'contact': [
    ['L excited| Contact! {who} and {whom} have touched!'],
    ["L excited| They've hit! {who} and {whom}!", 'C| Two cars, one piece of road. Somebody has to be the adult.'],
  ],
  'out': [
    ['L| {who} is out of the race.'],
    ["L| That's the end for {who}. The car is going no further.", 'C| Awful feeling. You can hear the race carry on without you.'],
    ["L| And {who} won't finish today."],
  ],
  'out.player': [
    ["L| That's the end of the race for {who}.", 'C| Nothing to say that helps, right now. You get back in and you do the next one.'],
    ["L| And that's it for {who} today. The race goes on without them.", "C| It's a long walk back. Everybody I know has done it."],
  ],

  // --- Safety car, flags, penalties ----------------------------------------------------------------
  'sc': [
    ['L excited| Safety car! The safety car is out!', 'C lively| And that changes everything. All those gaps, gone. Thank you and goodnight.'],
    ["L excited| It's a safety car! Everybody will bunch up!", 'C lively| Now watch the pit wall. Half of them will be shouting box, and the other half will be shouting why.'],
    ['L excited| And here comes the safety car!', 'C lively| Everybody who had a plan, throw it in the bin.'],
  ],
  'vsc': [
    ['L lively| Virtual safety car. Everybody slows down, and nobody may pass.', "C| It's a strange one to drive. You're chasing a number on your wheel, not a car."],
    ["L lively| It's a virtual safety car. They all have to slow down where they are.", "C| The gaps stay the same, that's the idea. Your heart rate doesn't."],
  ],
  'red': [
    ["L roar| Red flag! Red flag! The race is stopped!", "C lively| Wow. Everybody slow down, right now. That is a mess out there, and nobody goes near it at speed."],
    ["L roar| It's a red flag! They're stopping the race!", "C lively| Rip up the plans! New tyres for everybody, mended cars, and we start all over again!"],
  ],
  'red.grid': [
    ["L excited| So here we are again. {who} at the front, and a second standing start!", "C lively| All that lead, gone. Imagine having to do the scariest ten seconds of your job twice in one day."],
    ["L excited| They're back on the grid, and {who} has to win this start all over again!", "C lively| Cold hands, fresh tyres, and everybody behind is angry. I love this!"],
  ],
  'sc.talk': [
    ['L| {who} leads them round behind the safety car. What do you do in there, Dex?', "C| Weave, brake, weave. You're trying to keep four tyres warm at the speed of a bus."],
    ["C| It's lonely in the lead right now. Everybody you beat is parked right behind you, on tyres as good as yours."],
    ['C| Look at them weaving. The tyres lose their heat in half a lap, and then the first corner is a skating rink.'],
    ['L| What does the pit wall do with a moment like this?', 'C| Sums. Very fast sums. Do we stop, do they stop, and has anybody seen the spare front wing.'],
    ['C| This is the worst bit for the driver at the front. You did all the work, and now you have to do it again.'],
    ['L| {who} still at the head of the queue.', "C| And {who} decides when we go. You back them all up, you wait until they're half asleep, and you go."],
  ],
  'sc.in': [
    ['L lively| The safety car is coming in at the end of this lap. Get ready.'],
    ['L lively| Lights out on the safety car. We go racing at the end of this lap.'],
  ],
  'restart': [
    ["L roar| And we're racing again!"],
    ['L excited| Green flag! Away they go once more!'],
  ],
  'penalty': [
    ['L| A penalty for {who}. {n} seconds, for {why}.'],
    ['L| {n} second penalty for {who}, for {why}.', "C| They'll want that one back. But the stewards have more cameras than we do."],
  ],
  'jump': [
    ['L excited| Oh, {who} moved! {who} went before the lights!', "C| Five seconds, thank you very much. Your foot hears the gun before you do."],
    ["L excited| That's a jump start! {who} has gone too early!", 'C lively| You sit there, five lights on, and your brain just says go. I have been that brain.'],
  ],
  'penalty.drive': [
    ['L lively| Drive-through penalty for {who}, for {why}.', 'C| That one really hurts. Right through the pit lane, at the speed limit, with everybody watching.'],
    ["L lively| {who} has to drive through the pits. That's for {why}.", 'C| Twenty seconds, near enough, and nothing you can do about it but wave.'],
  ],

  // --- Weather ---------------------------------------------------------------------------------------
  'rain.start': [
    ["L excited| It's raining! Here comes the rain!", 'C lively| Oh, now we have a race. Whatever they planned this morning, throw it away.'],
    ['L lively| Rain is falling at {circuit}.', "C| First thing you do is find out who's brave. Second thing you do is find out who's right."],
  ],
  'rain.coming': [
    ["L| There's rain on the way, they tell us. About {n} minutes.", 'C| So do you stop now, or stretch it out? Somebody is about to look very clever.'],
    ["L| They're expecting rain here, in about {n} minutes.", 'C| Everybody on the pit wall has just stopped eating.'],
  ],
  'rain.drying': [
    ['L| The track is drying.', 'C| Look for the dark line. As soon as it joins up, somebody will gamble on slicks.'],
    ["L| It's getting drier out there with every lap.", "C| And that's harder than the rain. One corner is dry, the next one isn't, and you have to remember which."],
  ],

  // --- The player ------------------------------------------------------------------------------------------
  'player.up': [
    ['L| A good drive from {who}. {n} places gained since the start.'],
    ['L| {who} is {n} places better off than at the start.', "C| One at a time, that's how you do it. You never pass the whole field. You pass the next one."],
  ],
  'player.up.far': [
    ['L| {who} started a long way back, and is {place} now.', "C| Quietly done, too. Nobody was looking, and that's the best way to do it."],
  ],
  'player.where': [
    ['L| {who} is running in {place}.'],
    ["L| Let's find {who}. There, in {place}."],
    ['L| {place} for {who} at the moment.'],
    ['L| And how is {who} doing? {place}, and still in it.'],
  ],
  'player.points': [
    ['L| {who} is up into the points, in {place}.'],
  ],

  // --- The clock ---------------------------------------------------------------------------------------------
  'half': [
    ["L| We're at half distance, and {who} leads.", "C| This is where it gets hard. The tyres are tired, you're tired, and the car has started making noises."],
    ['L| Half the race gone. {who} from {whom}.'],
    ["L| Half way, and it's {who} at the front.", 'C| The first half you drive with your head. The second half you drive with whatever is left.'],
  ],
  'laps.ten': [
    ['L| Ten laps to go.', 'C| You start doing sums now. How much tyre, how much gap, how much nerve.'],
    ['L| Into the last ten laps.', "C| Now nobody is saving anything. This is the good bit. Don't go and make tea."],
  ],
  'laps.five': [
    ['L lively| Five laps to go, and {who} leads.'],
    ['L lively| Just five laps left at {circuit}!'],
    ['L lively| Five more laps. {who} from {whom}.'],
  ],
  'laps.last': [
    ['L excited| This is the last lap! {who} leads!'],
    ['L excited| One lap to go! Can anybody stop {who}?'],
    ['L excited| The last lap for {who}!'],
    ["L excited| Last time round! {who} is nearly there!"],
    ["L excited| This is it, the final lap, and it's {who} in front!"],
  ],
  'laps.last.close': [
    ['L roar| Last lap! And {whom} is right behind {who}!'],
    ["L roar| One lap to go, and it's not over! {who} leads, {whom} is coming!"],
  ],

  // --- The flag ----------------------------------------------------------------------------------------------------
  'win': [
    ['L roar| {who} wins! {who} wins at {circuit}!'],
    ["L roar| There's the flag! {who} wins the race!"],
    ["L roar| It's {who}! First across the line!"],
    ['L roar| {who} takes the flag! {who} wins it!'],
  ],
  'win.wait': [
    ["L excited| {who} is first across the line! But there's a penalty to come, so nobody celebrate yet."],
  ],
  'win.after': [
    ['L excited| The penalty is added, and that gives the win to {who}!', 'C| What a way to find out. Somebody in a headset tells you.'],
  ],
  'win.still': [
    ['L excited| The penalty is added, and {who} still wins it!'],
  ],
  'win.close': [
    ["L roar| They come to the line, and it's {who}! By {gap}! Unbelievable!"],
  ],
  'win.player': [
    ['L roar| {who} has won it! {who} wins at {circuit}!', 'C lively| Oh, what a drive! I have coffee all over my notes!'],
    ["L roar| It's {who}! They've done it! They've won the race!", "C lively| That's what it's all for. Every cold morning, every bad day. Right there."],
    ["L roar| They've done it! {who} wins!", "C lively| I'm standing up. I'm standing up, and I don't know why!"],
    ["L roar| {who} crosses the line, and it's a win!", "C lively| Look at that. You dream about this one your whole life, and it's over in an hour."],
  ],
  'one.two': [
    ['L| {team} are first and second at the moment.', 'C| Nice problem to have. Now somebody has to tell both of them to be sensible.'],
    ["L| {team} have both cars at the front.", "C| Lovely for the team. Horrible for whoever is second."],
    ["L| First and second, and they're both {team}.", "C| The same car, the same tyres, the same garage. Now there's no excuse left."],
  ],
  'one.two.win': [
    ["L lively| And it's first and second for {team}!"],
    ["L lively| Both of the {team} cars at the front! First and second!"],
    ["L lively| And {team} have the lot today! First and second!"],
  ],
  'win.team': [
    ['L lively| A win for {team}.'],
    ['L lively| And a very happy garage over at {team}.'],
  ],
  'podium': [
    ['L lively| {who} is second, and {whom} takes third.'],
    ['L lively| {who} and {whom} join them on the podium.'],
    ["L lively| Second place, {who}. And third, {whom}."],
    ["L lively| {who} comes home second, with {whom} right there in third."],
  ],
  'player.finish': [
    ['L| {who} comes home in {place}.'],
    ['L| And across the line, in {place}, {who}.'],
  ],
  'player.podium': [
    ['L excited| {who} is on the podium! {place}!', "C lively| Look at that. They won't sleep tonight, and they shouldn't."],
    ["L excited| {place} for {who}! They're on the podium!", "C lively| You spend all winter dreaming about that step. It's not very big. It feels enormous."],
  ],
  'player.scored': [
    ["L lively| {who} finishes in {place}, and that's points!", "C| That's a good day. Those are the ones that add up."],
    ['L lively| Points for {who}, in {place}!', "C| They'll take that. Everybody in that garage will take that."],
  ],
  'goodbye': [
    ["L| From {circuit}, that's all from us. I'm Miles Renshaw.", "C| And I'm Dex Calloway, going to find something to eat. Goodbye."],
    ["L| What a race. For Dex Calloway, I'm Miles Renshaw. Thank you for being with us."],
    ["L| And that's your race at {circuit}. For now, from both of us, goodbye.", "C| Drive home slowly. You've seen how the other way ends."],
  ],

  // --- When nothing is happening -------------------------------------------------------------------------------------------
  'talk': [
    ['L| What are they feeling in there right now, Dex?', "C| Heat. The seat is hot, the pedals are hot, the drink is hot. And you're smiling, because you're an idiot."],
    ["C| People ask me what the hardest part is. It's the braking. You hit that pedal like you're trying to put it through the floor, ten times a lap."],
    ["L| How much do they see of what's behind them?", 'C| Two mirrors the size of a playing card, and they shake. Mostly you go by the noise, and by guilt.'],
    ["C| Watch the hands on the straights. That's the only rest you get. Three seconds, open the fingers, breathe, and back to work."],
    ['L| It has gone a little quiet.', "C| It's never quiet in the car. In the car somebody is always telling you to save something."],
    ['C| A good lap and a great lap feel the same, by the way. You only find out when somebody reads you the number.'],
    ['L| You were good at this once, Dex.', 'C| I was fine at this once, Miles. I was very good at lunch.'],
    ["C| The trick with an old tyre is to be lazy. Slow hands, early on the brakes, late on the power. It feels wrong and it's quicker."],
    ['L| How do they remember where to brake?', 'C| A board, a tree, a crack in the road. I once used a man in a yellow coat. He went for a sandwich and I went into the gravel.'],
    ['C| Everybody looks at the front of the race. I like to look at tenth. Tenth is one point, and people will do terrible things for one point.'],
    ["C| You know what nobody tells you about? The underwear. Three layers of it, long sleeves, in the middle of summer."],
    ["L| What's the first thing you do when you get out, Dex?", "C| Sit down. Then somebody asks you a question, and you find out you've lost your voice from shouting at your own tyres."],
    ['C| When you follow somebody closely, you learn them. This one brakes early on the left, that one hates the kerb. And then you wait for the corner they hate.'],
    ['L| Is it true that you can feel the tyres through the seat?', "C| Through the seat, the wheel, your teeth. If they're happy, it hums. If they're not, you hear about it."],
    ['C| The best laps look slow. No smoke, no sliding, no drama. If it looks exciting, somebody is losing time.'],
    ['L| Would you still fit in one of these, Dex?', "C| I'd fit in it. Getting out again would be a job for the marshals."],
  ],
  'talk.spread': [
    ['L| The field is spreading out a little.', "C| Give it time. Somebody stops, somebody is late on the brakes, and we're all friends again."],
    ['L| Gaps opening up all the way down the order.', "C| This is when you talk to yourself. Brake there, turn there, don't be clever."],
    ["L| A bit of calm out there now.", "C| It isn't calm in the car. In the car you're having an argument with your own back tyres."],
    ["L| They've settled into a rhythm.", "C| Same corner, same mark, every lap. It's like brushing your teeth, but at two hundred miles an hour."],
    ["L| It's gone a little quiet.", "C| Don't say that, Miles. Every time you say that, somebody hits something."],
  ],

  // --- Qualifying, which is quieter ----------------------------------------------------------------------------------------------
  'q.welcome': [
    ['L| Qualifying at {circuit}. One good lap, and nothing else matters.', 'C| No traffic plan, no saving anything. Just you and the clock. I loved these days.'],
    ['L| Welcome to qualifying at {circuit}.'],
    ['L| This is qualifying at {circuit}. This is where we find out who starts where.', 'C| Everything you have, in about ninety seconds. Then you sit in the garage and watch somebody beat it.'],
  ],
  'q.first': [
    ['L lively| {who} goes fastest!'],
    ['L lively| To the top, {who}!'],
    ['L lively| {who} takes first place on the board.'],
  ],
  'q.place': [
    ['L| {who} goes {place}.'],
    ['L| {place} for {who}.'],
  ],
  'q.late': [
    ['L| Two minutes left.', 'C| The track is at its best right now. If you have a lap in you, this is the one.'],
    ['L| Under two minutes to go now.', 'C| Everybody goes out at once, so half the job is finding a piece of road with nobody on it.'],
  ],
  'q.flag': [
    ['L| The flag is out, but anybody on a lap may finish it.'],
  ],
  'q.pole': [
    ['L excited| Pole position for {who}!'],
    ['L excited| {who} is on pole!', 'C lively| Best seat in the house tomorrow. Nothing in front of you but trouble.'],
  ],
  'q.end': [
    ["L| So that's qualifying, and {who} is {place}."],
    ['L| And {who} will start from {place}.'],
  ],
});

/** A few words about each place, once, when the first laps have calmed down. */
export const CIRCUIT_TALK = book({
  'at.bahrain': [['L| Bahrain, in the desert.', 'C| Sand on the road, long straights, and big stops at the end of them. If you want to pass somebody, this is a good place to be born.'],
    ['L| Bahrain, where the wind never leaves the road alone.', 'C| It eats the back tyres, this one. You come out of a slow corner, you get greedy, and twenty laps later you get the bill.']],
  'at.jeddah': [['L| Jeddah, between the walls.', "C| It's like threading a needle at two hundred miles an hour, in a corridor, and the corridor bends."],
    ['L| Jeddah. One of the quickest places there is.', "C| And you can't see round any of it. You drive to a corner you remember, and you hope nobody has parked there."]],
  'at.monaco': [['L| Monaco. The slowest track of them all.', 'C| And the longest day. You brush a wall here and there just to know where it is. You try not to shake hands with it.'],
    ['L| Monaco, and not much room for anybody.', "C| Two cars don't fit, that's the problem. So you do the whole job on Saturday, and on Sunday you defend it."]],
  'at.silverstone': [['L| Silverstone, and those famous fast corners.', 'C| Maggotts, Becketts, Chapel. Left, right, left, and your head wants to be somewhere else for all of it.'],
    ['L| This is Silverstone. It used to be an airfield, and it still feels like one.', 'C| Flat, wide, and windy. You arrive at Copse in top gear, and the wind decides how much grip you have.']],
  'at.redbullring': [['L| The Red Bull Ring, up in the hills.', "C| Short lap, few corners, no room to hide. A tenth here's a whole row of the grid."],
    ['L| The Red Bull Ring. Up the hill, and down again.', 'C| Three straights with a big stop at the end of each. Miss one, and you have the whole next climb to think about it.']],
  'at.spa': [['L| Spa. More than four miles of it.', 'C| You go down the hill into Eau Rouge and up the other side, and your stomach arrives about a second later.'],
    ['L| Spa, in the forest.', "C| It's so long that it can rain at one end and be dry at the other. You find out which end when you get there."]],
  'at.zandvoort': [['L| Zandvoort, by the sea.', "C| Narrow, banked, and full of sand. It's a roller coaster that somebody painted lines on."],
    ['L| Zandvoort, and that banked last corner.', "C| It pushes you down into the seat, your head weighs as much as a small child, and you're flat out."]],
  'at.monza': [['L| Monza. Nowhere is faster.', 'C| They take all the wing off for this place. So it flies down the straights, and then you ask it to stop, and it thinks about it.'],
    ['L| Monza, in the park.', "C| Four long straights. You sit in somebody's slipstream here and you feel like a genius. Then you're the one in front."]],
  'at.suzuka': [['L| Suzuka, the one that crosses over itself.', "C| Ask any driver for a favourite and you'll hear this name. The first part is one long corner that keeps changing its mind."],
    ['L| Suzuka. Narrow, fast, and old.', "C| No room for mistakes, because the grass starts where the road stops. That's how they used to build them, and I love it."]],
  'at.cota': [['L| Austin, Texas, and that climb to the first corner.', "C| You go up a hill, and you can't see where it goes. You turn in on faith."],
    ["L| This is Austin, and it's hard on the neck.", "C| Left, right, left, right, all the way down the hill. Get the first one wrong and you're wrong until the hairpin."]],
  'at.interlagos': [['L| Interlagos. Down into the bowl and up again.', "C| It goes the other way round from most, so it's the left side of your neck that quits. And it always, always rains when you've just stopped."],
    ['L| Interlagos, one of the shortest laps of the year.', 'C| And the last part is all uphill, flat out, for ever. If somebody is behind you there, you may as well wave.']],
});
