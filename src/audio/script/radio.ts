import { book } from './build';

/**
 * Everything said between the car and the pit wall.
 *
 * The engineer is Owen Calder: a dry man who likes his driver and would rather be caught
 * without his headset than say so. He gives the thing the driver cannot see, a gap, a lap,
 * a reason, and when there is nothing to say he says nothing or something silly. The
 * driver answers, complains, and is sometimes frightened.
 *
 * RULES THE LINES KEEP
 * - No "he" or "she" for another driver: nobody recorded this knowing who it would be.
 * - No rule read out, and no number that is already on the dash.
 * - A key that ends in `~` is the same thing without a name in it, for a car whose name
 *   was never recorded.
 *
 * The keys are situations. Who says them when is in `RaceEngineer`, `RadioTalk` and `Hud`.
 */
export const RADIO = book({
  // --- The driving lesson ----------------------------------------------------
  // The card on the screen says which key it is. He never does.
  'school.out': [
    ["E warm| Morning. It's Owen. You have the whole circuit to yourself, so nobody will see. Out of the garage when you're ready.", 'D| On my way.'],
  ],
  'school.speed': [["E| Good. Now put your foot down, and keep it there until you're past two hundred. It feels worse than it is."]],
  'school.line': [["E| See the coloured line on the road? Green, you go. Yellow, you lift. Red, you brake. Follow it round a corner for me."]],
  'school.brake': [["E| This is the one that matters. When the line goes red, brake hard. Harder than you think. Then turn.", 'D| Brake first, then turn. Copy.']],
  'school.battery': [["E| There's an electric motor behind you as well. Give it more and you're quicker, until the battery is empty. Then you're a passenger."]],
  'school.override': [["E| When you're within a second of somebody, you have more electric power than they do. Hold it down and go past. There's nobody out here today, so just remember it."]],
  'school.view': [["E| Try another camera. Some like it from behind, some want to see their own hands. I won't tell anybody which."]],
  'school.pit': [["E| Those tyres won't last for ever. Tell me when you want new ones, and I'll have the crew ready.", "D| I'd like new ones, please."]],
  'school.box': [["E| Pick your tyres, then follow the arrows in. Stop in the box and keep your foot on the brake. The crew does the rest."]],
  'school.leave': [["E| All done. Go when it's clear, and mind the speed until you're out of the lane."]],
  'school.end': [["E warm| That's all of it. The rest is only doing it faster than nineteen other people.", 'D happy| How hard can it be?', 'E dry| Write that down. We can laugh about it later.']],
  'school.good': [['E| Good. That was it.'], ['E happy| Lovely.'], ["E| That's it. You've got it."], ["E warm| Better than my first time."], ['E| Yes. Like that, every time.']],

  // --- Before the start ------------------------------------------------------
  'grid': [
    ['E| Radio check, {me}. How do you hear me?', 'D| Loud and clear, Owen.', 'E dry| Shame. I had hoped for a quiet afternoon.'],
    ['E| Radio check.', 'D| Loud and clear.', 'E warm| Good. {pos} on the grid, all the lights are green here. Enjoy it.'],
    ["E| All good on our side, {me}. How's it in there?", "D| Warm. Let's go racing."],
    ['E| We start {pos}. Clean first lap, and then we talk.', 'D| Copy that. Clean first lap.'],
    ["E| Everything looks normal. Your heart rate doesn't, but that's allowed.", 'D| Very funny.'],
  ],
  'grid~': [
    ['E| Radio check. How do you hear me?', 'D| Loud and clear, Owen.', 'E dry| Shame. I had hoped for a quiet afternoon.'],
    ["E| All good on our side. How's it in there?", "D| Warm. Let's go racing."],
  ],
  'grid.pole': [
    ['E| Pole position, {me}. Nobody to look at but the road.', 'D| I like the view.'],
    ["E| You're at the front. So the first corner is yours to lose.", 'D| Thank you, Owen. Very calming.'],
  ],
  'grid.pole~': [
    ['E| Pole position. Nobody to look at but the road.', 'D| I like the view.'],
  ],
  'grid.last': [
    ['E dry| We start at the back. The good news is, nobody can overtake you.', 'D| Always looking on the bright side.'],
    ["E| Back of the grid. It's a long race and they're all in front of you. Go and get them.", 'D| On my way.'],
  ],
  'grid.wet': [
    ["E| It's wet out there. Find where the grip is before you ask for it.", 'D| Understood. Gently.'],
    ['E| Wet start. Nobody knows where the grip is, so go and be the first to find out.', "D| I'll let you know."],
  ],

  // --- The first lap ---------------------------------------------------------
  'start.good': [
    ['E happy| That was a start! {pos}, {pos}. Lovely job.', 'D happy| Yes! Told you.'],
    ["E happy| Brilliant start. You're up to {pos}.", "D| Copy. Who's ahead?", 'E| Never mind who. Settle down and look after the tyres.'],
    ['E happy| {pos} already. Somebody had their breakfast.', 'D happy| I saw a gap and I went for it.'],
  ],
  'start.bad': [
    ["E| Okay, that's {pos}. It's a long race, forget the start.", 'D flat| Too much wheelspin. My fault.'],
    ['E| {pos}. We lost a few there. Plenty of laps to get them back.', "D| I know. I'm on it."],
    ["E warm| Not our best. {pos}. Head up, {me}, they don't give points for lap one.", 'D| Copy that.'],
  ],
  'start.same': [
    ["E| Clean start. You're {pos}. Settle into it now.", 'D| Copy that. Car feels good.'],
    ["E| {pos}, and all four wheels still on. I'll take that.", "D| You're easy to please."],
  ],
  'lap1.done': [
    ['E| First lap done. Tyres are coming in nicely. Breathe out.'],
    ["E| That's the messy part over. Find your rhythm now.", 'D| Copy, finding it.'],
    ["E| One lap down, and the car is in one piece. Good job.", "D| That was busy."],
    ["E| Okay, first lap is behind you. {pos}. Now we race.", "D| Copy. Now we race."],
    ["E calm| Good first lap. Settle in, and look after the tyres.", "D| Settling in."],
  ],

  // --- Places ----------------------------------------------------------------
  'pass.made': [
    ["E happy| That's {who} done. You're {pos}.", "D happy| Yes! Who's next?"],
    ['E| Lovely move. {pos} now, with {who} behind you.', 'D| Good. They can have a look at my gearbox.'],
    ['E| {pos}. {who} is behind you now, so get out of range before the straight.', 'D| Copy, pushing.'],
    ['E| Good. That was clean on {who}. {pos}.', 'D calm| That one felt nice.'],
    ["E happy| Through! {pos}! I didn't see that one coming, and I have the data.", 'D happy| Neither did they.'],
    ["E| You're past {who}, up to {pos}. Don't look back, that's my job."],
  ],
  'pass.made~': [
    ["E happy| Through! {pos}! I didn't see that one coming, and I have the data.", 'D happy| Neither did they.'],
    ['E| Lovely move. {pos} now.', "D| Who's next?"],
    ['E| {pos}. Get out of their range before the straight.', 'D| Copy, pushing.'],
  ],
  'pass.lost': [
    ["E| {who} is through. {pos}. Stay with them, they'll use their tyres up.", 'D sharp| I know, I know.'],
    ["E| Okay, lost that one to {who}. {pos}. We'll get it back.", 'D flat| Copy.'],
    ['E| {pos}. Tuck in behind {who} and take a breath.', 'D| I had nothing on the straight.'],
    ["E calm| That's {who} past. {pos}. Don't fight it, plan it.", 'D| Copy that.'],
    ["E| {who} got you there. {pos}. Look for where they're slow.", "D flat| On it."],
    ["E| That's the place gone, {pos}. {who} had better tyres. It's not over.", "D| No, it isn't."],
  ],
  'pass.lost~': [
    ["E| Okay, lost that one. {pos}. We'll get it back.", 'D flat| Copy.'],
    ['E| {pos}. Tuck in and take a breath.', 'D| I had nothing on the straight.'],
  ],
  'mate.made': [
    ["E| That's {who} done, and it stays clean. {pos}. Nothing more said about it.", 'D| Sure. Say hello from me.'],
    ["E| You're past {who}. {pos}. I'll buy the other side of the garage a coffee.", 'D| Make it a big one.'],
  ],
  'mate.lost': [
    ['E| {who} is past, and that puts you {pos}. I know. No team orders, so go and take it back.', "D sharp| Oh, I'm going to."],
    ['E| Your teammate is through. {pos}. The other side of the garage are being very polite about it.', 'D flat| I bet they are.'],
  ],
  'lead.taken': [
    ["E happy| You're leading the race, {me}. Leading the race!", 'D happy| Say that again?', 'E warm| No. Drive the car.'],
    ["E happy| {pos}! {pos}! Clear road ahead. Now it's only us and the tyres.", 'D happy| I can see the road, Owen. All of it.'],
  ],
  'lead.taken~': [
    ["E happy| You're leading the race. Leading the race!", 'D happy| Say that again?', 'E warm| No. Drive the car.'],
  ],

  // --- Gaps ------------------------------------------------------------------
  'gap.ahead.closing': [
    ["E| {who} is {gap} ahead, and you're taking {rate} a lap out of them. You catch them in {laps} laps.", 'D| Copy. I can see them.'],
    ["E| Gap to {who}, {gap}. You're {rate} a lap quicker. Keep doing whatever that is.", 'D| Understood.'],
    ["E| You're closing on {who}. {gap} now, and coming down by {rate}.", 'D| Do they have a problem?', 'E dry| Yes. You.'],
    ["E| {gap} to {who}. You're finding {rate} every lap.", "D| I can smell their brakes."],
    ["E firm| {who} is next. {gap}. {rate} a lap is coming your way.", "D| Good. Keep telling me."],
  ],
  'gap.ahead.closing~': [
    ["E| The car ahead is {gap} up the road, and you're {rate} a lap quicker.", 'D| Copy. I can see them.'],
  ],
  'gap.behind.closing': [
    ['E| {who} is {gap} behind, and taking {rate} a lap out of you. We need a bit more.', "D| I'm giving you what I have."],
    ['E firm| {who} behind, {gap}. Coming at {rate} a lap. Tidy up the exits.', 'D| Copy, tidy exits.'],
    ["E| Watch {who}. {gap} back, and gaining {rate} every lap. That's about {laps} laps until they arrive.", "D| Understood. I'll be ready."],
    ["E| Company soon. {who}, {gap} back, and quicker by {rate}.", "D| Let them come."],
    ["E firm| {who} is closing. {gap}. Use the battery on the way out of the corners.", "D| Copy, using it."],
  ],
  'gap.behind.closing~': [
    ['E firm| Car behind, {gap}. Coming at {rate} a lap. Tidy up the exits.', 'D| Copy, tidy exits.'],
  ],
  'gap.both': [
    ['E| {gap} to {who} ahead. Nobody in your mirrors to worry about.', 'D| Copy that.'],
    ['E| {who} ahead, {gap}. Same pace as you. Be patient.', "D| I'm always patient.", "E dry| I'll write that down."],
    ["E| Gap ahead is {gap}. It's holding. Look after the tyres and wait for them to make a mistake.", 'D| Okay, waiting.'],
  ],
  'attack': [
    ["E firm| You're in range of {who}. Late on the brakes, and do it properly.", 'D sharp| Going for it.'],
    ["E firm| You're right with {who}. Now is the time, {me}. Now is the time.", 'D| I see them.'],
    ['E firm| {gap} to {who}. Show them the nose, and make them think about it.', "D sharp| They're thinking about it."],
    ['E firm| {who} is right there, {me}. Pick your corner.', 'D| Picked.'],
    ["E firm| You're quicker than {who}. Set it up on the exit, and go on the straight.", 'D sharp| Copy. Next straight.'],
  ],
  // The 2026 car: more electric power for whoever is within a second.
  'override': [
    ["E| You're close enough to {who}. You have Override.", 'D| Copy, using it.'],
    ['E| You have Override this lap. Save it for the long straight.', 'D| Saving it.'],
  ],
  'override~': [
    ['E| You have Override this lap. Save it for the long straight.', 'D| Saving it.'],
  ],
  'attack.tyres': [
    ['E firm| {gap} to {who}. You have the better tyres. Go and get them.', 'D sharp| On it.'],
    ['E firm| Your tyres are younger than theirs. {gap} to {who}. No hurry, but go and use them.', 'D| Copy, using them.'],
  ],
  'attack~': [
    ["E firm| You're in range. Late on the brakes, and do it properly.", 'D sharp| Going for it.'],
    ["E firm| You're right with them. Now is the time.", 'D| I see them.'],
  ],
  'defend': [
    ['E firm| {who} is right behind you. Cover the inside.', 'D sharp| Yes, I can see them.'],
    ["E firm| {gap} behind, {who}. They'll try it on the straight. Good exit, please.", 'D| Copy, good exit.'],
    ['E firm| {who} has you in range. Make the car wide.', "D dry| It's as wide as it goes."],
    ['E firm| Mirrors. {who}, {gap}. Brake where you always brake.', 'D| Always do.'],
    ["E firm| {who} is close. No mistakes, and they can't do anything.", 'D sharp| No mistakes. Copy.'],
  ],
  'defend~': [
    ['E firm| Car right behind you. Cover the inside.', 'D sharp| Yes, I can see them.'],
    ['E firm| They have you in range. Make the car wide.', "D dry| It's as wide as it goes."],
  ],
  'drs': [
    ['E| You have DRS on {who}. Use it.', 'D| Copy, using it.'],
    ['E| Wing is free on the next straight. Go and have a look.', 'D| Having a look.'],
  ],
  'drs~': [
    ['E| Wing is free on the next straight. Go and have a look.', 'D| Having a look.'],
  ],
  'battery.full': [
    ["E| Your battery is full. Use some on the straight, it doesn't earn interest.", 'D| Copy, spending it.'],
    ['E| Battery is full, {me}. Spend it.', 'D| Copy that.'],
  ],
  'battery.low': [
    ['E| The battery is nearly empty. Give it a lap to charge.', 'D| Copy, charging.'],
    ["E dry| You're out of battery. Lift and coast, please, and we'll all pretend it was the plan.", 'D dry| It was the plan.'],
    ["E| You've used all your battery. Lift a little early and it'll come back.", 'D| Understood.'],
  ],

  // --- Tyres -----------------------------------------------------------------
  'tyres.fading': [
    ["E| About {laps} good laps left in the {axle}. They're costing us {drop} a lap.", 'D| I can feel it.'],
    ['E| The {axle} are going off. {laps} laps in them, at {drop} a lap. Start thinking about a stop.', 'D| Already thinking about it.'],
  ],
  'tyres.gone': [
    ["E firm| The {axle} are finished. That's {drop} a lap. We should stop now.", 'D flat| They were finished two laps ago.'],
    ['E firm| Nothing left in the {axle}, and it costs {drop} every lap. Come in when I call.', 'D flat| Please call soon.'],
  ],
  'tyres.blister': [
    ['E| We can see blisters on the rears. Ease off in the fast corners for a lap or two.', 'D| That explains the shaking.'],
    ['E| There are blisters on the rears. Nothing terrible. Slower hands in the quick corners.', 'D| Copy, slower hands.'],
  ],
  'tyres.hot': [
    ["E| The tyres are too hot. Give them two gentle laps and they'll come back to you.", 'D| Copy, cooling them.'],
    ['E| Tyre temperatures are high. Lift a little before the fast ones, for a lap or so.', 'D| Understood. Lifting.'],
  ],
  'tyres.cold': [
    ["E| The tyres are cold. Two laps and they'll be with us.", "D| It's like driving on soap."],
    ["E| Tyres are still cold. Don't trust them yet.", "D| Trust me, I don't."],
  ],
  'tyres.good': [
    ['E| Tyres look good from here. How do they feel?', 'D| Yes, happy with them.'],
    ['E| No complaints from your tyres. None from me either.', 'D| Can I have that in writing?'],
    ["E| Your tyres look better than I expected. Keep that up.", "D| They feel good. I can push."],
    ["E| Tyres are in good shape. We can go longer if you like it out there.", "D| I like it out here."],
  ],
  'tyres.better': [
    ['E| Your tyres are in better shape than everybody around you. Lovely driving.', 'D| Finally, a compliment.', "E dry| Don't get used to it."],
    ["E| The cars around you are sliding more than you are. Whatever you're doing, do it again.", 'D| Copy. Doing it again.'],
  ],
  'flat-spot': [
    ["E| You locked the {axle}, and there's a flat patch on them. It'll shake until we change them.", 'D| Copy. I can feel it.'],
    ["E| Flat spot on the {axle}. Your eyes will be rattling. Tell me if you can't see.", "D flat| I can see. It's not pretty."],
    ['E| That lock-up has left a flat patch on the {axle}. We can live with it if you can.', 'D| I can live with it.'],
  ],

  // --- Stops -----------------------------------------------------------------
  'pit.tyres': [
    ['D flat| These rears are going away. How many more laps?', 'E firm| None. {laps} to go, so we stop now.', 'D| Copy, coming in.', 'E firm| Box, box. {Tyre} tyres are ready.'],
    ['D flat| I have nothing left out of the slow corners.', "E firm| That's the rears. Box this lap, {laps} to go.", 'D| Finally.', 'E| New {tyres} are waiting for you.'],
    ['D flat| The rears are sliding everywhere.', 'E firm| We see it. Box, box. {laps} laps left after this.', 'D| Copy, box.', 'E| {Tyre} tyres going on.'],
  ],
  'pit.damage': [
    ["D| Something isn't right with the car.", 'E firm| We can see it. Box, and we mend what we can. {laps} to go.', 'D| How much will it cost me?', 'E| Less than leaving it.'],
    ['D| It moves around when I brake.', "E firm| There's damage, it won't last. Box this lap, {laps} to go.", 'D| Coming in.', 'E| Good. The crew know what to do.'],
  ],
  'pit.weather': [
    ["D sharp| I'm on the wrong tyre out here!", 'E firm| Agreed. Box, box. {laps} laps left.', 'D| Is anybody else coming in?', 'E| Never mind them. {Tyre} tyres are ready.'],
    ['D sharp| I have no grip anywhere!', 'E firm| I know. Box this lap, we change you over. {laps} to go.', 'D sharp| About time!', 'E| {Tyre} tyres, and then go and use them.'],
  ],
  'pit.penalty': [
    ["D| What's the penalty for?", 'E| We argue about it later. We serve it this lap, {laps} to go.', "D flat| That's not on me.", 'E| {Tyre} tyres after it.'],
    ['D| Do I have to take it now?', "E firm| Yes. Serve it, and it's behind us. {laps} laps left.", 'D| Copy. Not happy about it.', 'E| Nobody is. {Tyre} tyres going on as well.'],
  ],
  'pit.strategy': [
    ['D| My tyres are okay. Can I stay out?', 'E firm| No. {laps} to go, and this is our window. Box, box.', "D| I don't want to stop.", "E| I know you don't. {Tyre} tyres are ready."],
    ['D| How are we looking on strategy?', 'E firm| Looking like this lap. Box, box, {laps} to go.', "D| I'm quick on these!", "E dry| You'll be quicker in a minute. {Tyre} tyres are ready."],
    ['D| Do I have to come in now?', 'E firm| Miss this one and we come out in traffic. {laps} laps left.', "D| Then let's take it.", 'E| Good. {Tyre} tyres.'],
  ],
  'pit.last': [
    ["D| We're really stopping now?", 'E firm| We are. Box, box. {Tyre} tyres.', 'D| Copy that.'],
    ["D| Now? It's nearly over.", 'E firm| I know. Trust me. Box, box. {Tyre} tyres.'],
  ],
  'pit.approach': [
    ['E firm| Pit entry coming up. Limiter on the line, hit your marks.'],
    ['E firm| Here we go. Brake for the line, and stop on the mark.'],
    ['E firm| Box, box. Limiter, and then nice and tidy into the box.'],
  ],
  'box.in': [
    ['E firm| Hold the brake. Hold it.'],
    ['E firm| Foot on the brake. Wait for it.'],
    ["E firm| Brakes on. They're working."],
  ],
  'stop.great': [
    ['E happy| Go, go! {drop} seconds, that was lovely.', 'D happy| Kiss the crew for me!'],
    ['E happy| {drop}! Best stop of the day. Go and thank them with some lap times.', 'D| Copy, I will.'],
  ],
  'stop.good': [
    ['E firm| Go, go! {drop} seconds. Good stop.', 'D| Good work, everybody.'],
    ['E| {drop} seconds. Clean stop. Off you go.', 'D| Copy that.'],
  ],
  'stop.slow': [
    ['E| {drop} seconds. That was slow, and it was us, not you. Sorry.', "D flat| Okay. Let's get it back."],
    ['E| Go, go. {drop}. The crew are all looking at the floor. Get some of it back for them.', "D| Tell them it's fine."],
  ],
  'stop.plain': [
    ['E| Good stop. Off you go.', 'D| Copy that.'],
  ],
  'stop.rejoin': [
    ['E| You come out {pos}. {laps} to go. Gentle with these for a lap.', 'D| Copy, gentle.'],
    ['E| {pos} on the road, {laps} laps left. Build them up.', 'D| Building them.'],
  ],
  'stop.rejoin.behind': [
    ['E| You come out {pos}, and {who} is {gap} up the road. {laps} to go.', 'D| I can see them.'],
    ['E| {pos}, {gap} behind {who}. {laps} laps left, on newer tyres. You know what to do.', 'D| I do.'],
  ],
  'stop.note.wing': [
    ['E| New wing is on. The car should turn again.', "D| Oh, that's much better."],
  ],
  'rival.stops': [
    ['E| {who} has stopped. Push now, this is where we take the place.', 'D sharp| Pushing!'],
    ['E firm| {who} is in the pit lane. Two good laps, {me}. Everything you have.', 'D sharp| Copy, everything.'],
  ],
  'rival.stops~': [
    ['E firm| The car ahead is in the pit lane. Two good laps now. Everything you have.', 'D sharp| Copy, everything.'],
  ],
  'rival.gift': [
    ["E happy| {who} is in the pits. That's a place for you, and we don't have to stop again.", 'D happy| Thank you very much.'],
    ["E| {who} is stopping, and we're done with that. The place is yours. Just bring it home.", 'D| Copy. Bringing it home.'],
  ],
  'rival.gift~': [
    ["E happy| A car ahead is in the pits. That's a place for you, and we don't have to stop again.", 'D happy| Thank you very much.'],
  ],
  'rival.early': [
    ['E| {who} has stopped from behind you. That is very early. We stay with our plan, lap {lap}.', 'D| Copy. Same plan.'],
    ["E dry| {who} is in already. Either that's very clever or something is wrong. We still stop on lap {lap}.", 'D| Copy, no change.'],
  ],
  'rival.early~': [
    ['E| A car behind you has stopped. That is very early. We stay with our plan, lap {lap}.', 'D| Copy. Same plan.'],
  ],
  'rival.stops.behind': [
    ["E| {who} has stopped from behind you. We don't answer that. We're going to the end on these.", 'D| Copy, to the end.'],
    ["E| {who} is in the pits behind you, and will be quick later. You don't stop again, so save a bit for that.", "D| Okay. I'll keep some in my pocket."],
  ],
  'rival.stops.behind~': [
    ["E| A car behind you has stopped. We don't answer that. We're going to the end on these.", 'D| Copy, to the end.'],
  ],
  'rival.out.lose': [
    ['E| {who} is out again, on {tyres}. If you stop now, you come out {gap} seconds behind. We need lap time.', "D| Copy. I'll find some."],
    ["E firm| {who} is out, on {tyres}. Right now that's {gap} seconds in front of us after our stop. Push, please.", 'D sharp| Pushing!'],
  ],
  'rival.out.lose~': [
    ['E| That car is out again, on {tyres}. If you stop now, you come out {gap} seconds behind. We need lap time.', "D| Copy. I'll find some."],
  ],
  'rival.out.win': [
    ['E| {who} is out again, on {tyres}. If you stop now, you come out {gap} seconds in front. That works for us.', 'D| I like that number.'],
    ["E| {who} is out, on {tyres}. We would be {gap} seconds ahead of them after our stop. Keep this pace.", 'D| Copy, keeping it.'],
  ],
  'rival.out.win~': [
    ['E| That car is out again, on {tyres}. If you stop now, you come out {gap} seconds in front. That works for us.', 'D| I like that number.'],
  ],
  'rival.out.ahead': [
    ['E| {who} is out again, on {tyres}. Still {gap} seconds in front of you, on newer tyres.', 'D| Copy. I see how it is.'],
    ["E| {who} kept the place. {gap} seconds ahead of you, on new {tyres}.", 'D flat| Shame. Okay.'],
  ],
  'rival.out.ahead~': [
    ['E| That car is out again, on {tyres}. Still {gap} seconds in front of you, on newer tyres.', 'D| Copy. I see how it is.'],
  ],
  'rival.out.behind': [
    ['E| {who} is out again, on {tyres}. {gap} seconds behind you, on newer tyres. Look after yours.', "D| Copy. I'll be nice to them."],
    ["E| {who} comes out {gap} seconds behind you, on new {tyres}. That will be a fight later. Not yet.", 'D| Understood. Ready when they are.'],
  ],
  'rival.out.behind~': [
    ['E| That car is out again, on {tyres}. {gap} seconds behind you, on newer tyres. Look after yours.', "D| Copy. I'll be nice to them."],
  ],
  'stop.soon.clear': [
    ['E| Two laps to your stop. New {tyres} are ready. You come out {pos}, with clear road.', 'D| Copy, two laps.'],
    ["E| We stop in two laps, for {tyres}. That puts you {pos}, with nobody in the way. Use up what you have.", 'D| Copy. Using it up.'],
  ],
  'stop.soon.behind': [
    ['E| Two laps to your stop. New {tyres} are ready. You come out {pos}, right behind {who}.', 'D| Copy, two laps.'],
    ["E| We stop in two laps, for {tyres}. As it looks now that's {pos}, just behind {who}. A quick lap would change that.", "D| Then I'll do a quick lap."],
  ],
  'stop.soon.behind~': [
    ['E| Two laps to your stop. New {tyres} are ready. You come out {pos}, right behind another car.', 'D| Copy, two laps.'],
  ],
  'stop.next.clear': [
    ['E| Your stop is next lap. New {tyres} are ready. You come out {pos}, with clear road.', 'D| Copy, next lap.'],
    ["E| One more lap, and then we stop for {tyres}. You should be {pos} after that, on an empty road.", 'D| One more. Copy.'],
  ],
  'stop.next.behind': [
    ['E| Your stop is next lap. New {tyres} are ready. You come out {pos}, right behind {who}.', 'D| Copy, next lap.'],
    ['E| One more lap, and then we stop for {tyres}. You should be {pos} after that, just behind {who}.', 'D| One more. Copy.'],
  ],
  'stop.next.behind~': [
    ['E| Your stop is next lap. New {tyres} are ready. You come out {pos}, right behind another car.', 'D| Copy, next lap.'],
  ],
  // Where they are, and where they really are.
  'net.cars': [
    ['E| {pos} on the road, but really {net}. {n} cars ahead of you still have to stop.', 'D happy| Even better.'],
    ["E| You're {pos}, and {net} once everybody has stopped. {n} cars in front haven't been in yet.", 'D| Copy. Good to know.'],
  ],
  'net.car': [
    ['E| {pos} on the road, but really {net}. One car ahead of you still has to stop.', 'D| Copy. Good to know.'],
    ["E| You're {pos}, and {net} once everybody has stopped. One car in front hasn't been in yet.", 'D| Okay. I can wait.'],
  ],
  'net': [
    ["E| You're {pos} on the road, and {net} once everybody has stopped.", 'D| Understood.'],
    ["E| The board says {pos}. When all the stops are done, that's {net}. So keep going.", 'D| Copy. Not finished yet.'],
  ],
  'pace.up.ahead': [
    ["E| That lap was {drop} quicker than {who}, {gap} seconds up the road. Good pace.", 'D| Copy. More of that.'],
    ["E happy| {drop} quicker than {who} on that lap. The gap is {gap} seconds. Keep going.", "D| Then let's go and get them."],
  ],
  'pace.up.ahead~': [
    ['E| That lap was {drop} quicker than the car ahead, {gap} seconds up the road. Good pace.', 'D| Copy. More of that.'],
  ],
  'pace.up.behind': [
    ["E| That lap was {drop} quicker than {who}, {gap} seconds behind you. Good pace.", 'D| Copy. Car feels good.'],
    ["E| You took {drop} out of {who} on that lap. {gap} seconds back now. Same again, please.", 'D| Same again. Copy.'],
  ],
  'pace.up.behind~': [
    ['E| That lap was {drop} quicker than the car behind you, {gap} seconds back. Good pace.', 'D| Copy. Car feels good.'],
  ],
  'pace.down.ahead': [
    ["E| That lap was {drop} slower than {who}, {gap} seconds up the road. We need a bit more.", "D| I know. I'm looking for it."],
    ["E| {who} was {drop} quicker on that lap, and is {gap} seconds ahead. Where are we losing it?", 'D flat| Everywhere, a little.'],
  ],
  'pace.down.ahead~': [
    ['E| That lap was {drop} slower than the car ahead, {gap} seconds up the road. We need a bit more.', "D| I know. I'm looking for it."],
  ],
  'pace.down.behind': [
    ["E| That lap was {drop} slower than {who}, {gap} seconds behind you. We need a bit more.", 'D| Copy. More to come.'],
    ['E firm| {who} was {drop} quicker on that lap, from {gap} seconds behind you. Clean exits now.', 'D| Copy, clean exits.'],
  ],
  'pace.down.behind~': [
    ['E| That lap was {drop} slower than the car behind you, {gap} seconds back. We need a bit more.', 'D| Copy. More to come.'],
  ],
  // The other side of the garage: where, and then how many stops.
  'mate.in': [
    ['E| {who} is in the pits, on the other side of the garage. The crew will be ready for you after that.', 'D| Copy. Tell them to tidy up.'],
    ['E| Other car is stopping now. {who} first, and then the crew are all yours.', 'D| Copy.'],
  ],
  'mate.in~': [
    ['E| Your teammate is in the pits. The crew will be ready for you after that.', 'D| Copy. Tell them to tidy up.'],
  ],
  'other.ahead': [
    ['E| {who} is {pos} in the other car, {gap} seconds up the road.'],
    ['E| News from the other side of the garage. {who} is {pos}, {gap} seconds ahead of you.'],
  ],
  'other.ahead~': [
    ['E| Your teammate is {pos}, {gap} seconds up the road.'],
  ],
  'other.behind': [
    ['E| {who} is {pos} in the other car, {gap} seconds behind you.'],
    ['E| News from the other side of the garage. {who} is {pos}, {gap} seconds back.'],
  ],
  'other.behind~': [
    ['E| Your teammate is {pos}, {gap} seconds behind you.'],
  ],
  'other.ahead.far': [
    ['E| {who} is {pos} in the other car, a long way up the road.'],
  ],
  'other.ahead.far~': [
    ['E| Your teammate is {pos}, a long way up the road.'],
  ],
  'other.behind.far': [
    ['E| {who} is {pos} in the other car, a long way behind you.'],
  ],
  'other.behind.far~': [
    ['E| Your teammate is {pos}, a long way behind you.'],
  ],
  'other.no-stop': [
    ['E| No stop yet on that side.', 'D| Copy, thanks.'],
    ["E| That car hasn't been in yet.", 'D| Okay. Interesting.'],
  ],
  'other.one-stop': [
    ['E| One stop done on that side.', 'D| Copy, thanks.'],
    ['E| That car has stopped once.', 'D| Okay. Good to know.'],
  ],
  'other.stops': [
    ['E| {stops} stops done on that side.', 'D| Copy, thanks.'],
  ],
  // What the team takes home if it ended now.
  'points.team': [
    ["E| As it stands, that's {n} points for the team today. Number {to} of {of} teams.", 'D| Copy. Not enough yet.'],
    ["E| If it ended now, the team would take {n} points home. That's number {to} out of {of}.", "D| Then let's not end it now."],
  ],
  'points.one': [
    ["E| As it stands, that's one point for the team today. Number {to} of {of} teams.", 'D| One is better than none.'],
  ],
  'points.best': [
    ["E happy| As it stands, that's {n} points for the team today. More than anybody else.", 'D happy| Music to my ears.'],
    ["E| {n} points for the team if it ended now. Nobody has more. I'm trying to stay calm.", "D| You're doing very well, Owen."],
  ],
  'plan.sooner': [
    ['E| These tyres are going off faster than we planned. We bring the stop forward, to lap {lap}.', 'D| Yes, I can feel it. Copy.'],
    ['E| The tyres are wearing quicker than we hoped. New plan, we stop on lap {lap}.', 'D| Copy. Earlier is good.'],
  ],
  'plan.later': [
    ['E| The tyres are lasting better than we planned. We stay out longer, to lap {lap}.', 'D| Copy. They feel good.'],
    ["E happy| You're looking after these very nicely. We can go longer, to lap {lap}.", 'D| Thank you. Going longer.'],
  ],
  'undercut.threat': [
    ["E| {who} behind has stopped. They're trying to jump us. Quick lap, please.", 'D| Copy, quick lap.'],
    ['E firm| {who} is in the pits behind us, and out on new tyres in a minute. We need this lap from you.', "D sharp| Copy. You'll get it."],
  ],
  'undercut.won': [
    ['E happy| {who} is out behind you. That worked!', 'D happy| Good call, Owen!', 'E dry| Write that down. I want it in my contract.'],
    ['E happy| There they are, coming out behind you. {who}, done, without a single overtake.', 'D happy| My favourite kind.'],
  ],
  'box-missed': [
    ["E| You went past the box, and the crew can't reach you. Drive on, we go again next lap.", 'D flat| Sorry. My mistake.'],
    ["E dry| That was the box, back there. Go round again and we'll wave this time.", 'D flat| Sorry, everybody.'],
  ],
  'stop-owed': [
    ['E| You still need tyres. Box again next lap.', 'D| Copy, next lap.'],
  ],
  'stop-owed.served': [
    ['E| Penalty served, but you still need tyres. Box again next lap.', 'D flat| Again? Okay.'],
  ],
  'plan.new': [
    ['E| You stayed out. Fine. New plan: we stop on lap {lap}, for {tyres}.', 'D| Copy, lap noted.'],
    ["E| Okay, we change the plan. Lap {lap} for {tyres}. Don't tell anybody.", 'D| My lips are sealed.'],
  ],
  'plan.none': [
    ['E| You stayed out, and these tyres will reach the end. No more stops. Drive it to the flag.', 'D| Copy, to the flag.'],
  ],
  'pit-closed': [
    ['E firm| Stay out, stay out. The pit entry is closed. We go again next lap.', 'D sharp| Staying out!'],
  ],
  'pit-missed': [
    ['E| You went past the entry. Round again, same call, same tyre.', 'D flat| Sorry. I was too late for it.'],
  ],
  'pit-fast': [
    ['E| Too quick for the entry, so they waved you past. Round again.', 'D flat| Copy. Slower next time.'],
  ],

  // --- The engineer asks -----------------------------------------------------
  'call': [
    ['E| I want to stop this lap, for {tyres}. What do you think?'],
    ['E| Our numbers say box now. {Tyre} tyres are ready. Yes or no?'],
    ['E| Good moment for a stop. New {tyres}, this lap. Are you happy with that?'],
    ['E| We think now, and {tyres}. Say no if you want a bit longer.'],
  ],
  'call.cover': [
    ['E| {who} has stopped, from {gap} behind you, and will be quick on new tyres. Box this lap to cover?'],
    ["E firm| {who} is in the pits, from {gap} behind you. If we don't answer, we could lose the place. Box this lap?"],
  ],
  'call.cover~': [
    ['E| The car behind you has stopped, and will be quick on new tyres. Box this lap to cover?'],
  ],
  'call.undercut': [
    ["E| You're stuck behind {who}. If we stop first, new tyres could get you past. Box this lap for the undercut?"],
    ["E| {who} isn't going to let you by. We can stop first and try to jump them. Box this lap?"],
  ],
  'call.undercut~': [
    ["E| You're stuck behind that car. If we stop first, new tyres could get you past. Box this lap for the undercut?"],
  ],
  'call.urgent': [
    ['E urgent| Box this lap, box this lap! {Tyre} tyres. Yes or no?'],
    ['E urgent| We need to stop now! {Tyre} tyres. Are you coming in?'],
  ],
  'reply.yes': [
    ['D| Yes, agreed. Coming in.', 'E firm| Box, box. {Tyre} tyres are ready.'],
    ['D| Copy, box this lap.', 'E| Good. The crew are out, with {tyres}.'],
    ['D| Copy. Coming in this lap.', 'E| Good. The crew are ready for you.'],
    ['D| Happy with that. Box.', 'E firm| Box, box. {Tyre} tyres going on.'],
  ],
  'reply.no': [
    ["D| No, I'm staying out.", 'E| Okay. Box next lap instead. The crew stay ready.'],
    ['D| Not yet. Give me one more.', 'E dry| One more. Then we box next lap, and I mean it.'],
    ['D| Negative. The car is good.', 'E| Your choice. We can box next lap if the numbers still agree with me.'],
  ],
  'reply.lapsed': [
    ["E| No answer, so we stay out. I'll ask you again next lap.", 'D| Sorry, I was busy.'],
    ["E dry| I'll take that silence as a no. Same question next lap.", 'D| I had my hands full, Owen.'],
  ],

  // --- What the car wants ------------------------------------------------------
  'advice.cheap': [
    ['E firm| Everybody is driving slowly, so this is the time to stop. It saves us about {n} seconds. Box this lap.', 'D| Copy, box.'],
    ['E firm| Cheap stop, {me}. About {n} seconds cheaper than normal. Come in now.', 'D| Understood. Coming in.'],
  ],
  'advice.cheap~': [
    ['E firm| Everybody is driving slowly, so this is the time to stop. Box this lap.', 'D| Copy, box.'],
  ],
  'advice.drive': [
    ['E firm| Drive-through penalty. Take it this lap. Through the pit lane, no stopping.', 'D flat| Copy. Coming through.'],
  ],
  'advice.penalty': [
    ['E firm| We have a penalty to serve. Box, and we take it at the stop.', 'D flat| Okay.'],
  ],
  'advice.damage': [
    ['E firm| The {part} is broken. Box this lap and we put a new one on.', 'D| Copy, box.'],
  ],
  'advice.puncture': [
    ["E urgent| You still have a puncture. Box, box, before the tyre takes the car with it.", 'D| Coming in.'],
    ['E firm| That tyre has no air in it. Come in now, slowly.', 'D flat| Copy. Slowly.'],
  ],
  'advice.damage.no': [
    ["E firm| There's damage to the {part}, and we cannot fix it in a stop. Bring it in and we do what we can.", 'D flat| Copy.'],
  ],
  'advice.rain': [
    ["E urgent| It's raining and you're on dry tyres. Come in for the right ones!", 'D sharp| Yes, please!'],
    ['E urgent| Wrong tyres for this! Box, box!', "D sharp| You don't have to tell me!"],
  ],
  'advice.dry': [
    ["E| The track is drying. Box for slicks when you're ready.", "D| Copy. It's nearly there."],
  ],
  'advice.gone': [
    ["E firm| Those tyres are finished. You're losing a second a lap. Box now.", 'D flat| Coming in. Thank you.'],
  ],
  'advice.second': [
    ['E firm| We have to run a second kind of tyre before the flag, or we lose the result. Box soon.', 'D| Copy, I remember.'],
  ],
  'advice.window': [
    ['E| Pit window is open, and the rears are going off. Your choice.', "D| Copy. I'll tell you."],
    ['E| We can stop any time from here. Tell me when they annoy you.', 'D| They annoy me already.'],
  ],
  'fuel.short': [
    ["E| We're {drop} laps short on fuel. Lift early into the slow corners from here.", 'D| Copy, saving fuel.'],
    ["E| We've used too much fuel. {drop} laps too much. Lift a little before the big stops.", "D| Okay, lifting."],
    ["E| I need some fuel back from you. We're {drop} laps down on it. Come off the throttle early, please.", "D| Copy. How long for?", "E dry| Until I stop asking."],
  ],

  // --- Weather -----------------------------------------------------------------
  'rain.coming': [
    ["E| Rain on the radar, laps {lap} to {to}. That's about {n} minutes. We go to {tyres} when I call it.", 'D| Copy. Tell me when.'],
    ["E| It's going to rain. Between laps {lap} and {to}, in {n} minutes or so. We'll have {tyres} ready.", 'D| I can smell it from here.'],
  ],
  'rain.maybe': [
    ["E| There might be rain, laps {lap} to {to}, about {n} minutes away. If it comes, we go to {tyres}. I'm not sure yet.", 'D| You never are.'],
  ],
  'rain.leaving': [
    ['E| It dries from lap {lap}. In {n} minutes we go to {tyres}. Be kind to these until then.', 'D| Copy. Looking for puddles.'],
  ],
  'rain.first': [
    ["D sharp| I've got rain on the visor.", 'E| Copy. Light rain. Tell me if it gets worse.', "D| You'll hear me."],
    ['D| Spots of rain down here, Owen.', 'E| We see it. Careful on the painted lines.'],
    ["D sharp| It's raining!", 'E dry| Thank you. I had to look at a screen for that.'],
  ],

  // --- Flags -------------------------------------------------------------------
  'safety-car': [
    ["E urgent| Safety car, safety car. Slow down and close up. You're {pos}.", 'D| What happened?', "E| There's a car off, and marshals on the track."],
    ['D sharp| Safety car boards!', 'E firm| Yes, safety car. {pos}. Stay behind it, keep the tyres warm.', 'D| Copy. Everybody okay?', 'E| We think so.'],
    ["E firm| Safety car. That's our gap gone, and everybody else's. You hold {pos}.", 'D flat| Of course it is.', 'E dry| It cares nothing for your feelings.'],
  ],
  'vsc': [
    ['E firm| Virtual safety car. Slow down to the delta. You hold {pos}.', 'D| Copy. What have we got?', "E| A car stopped at {corner}. They're moving it."],
    ['D| What is it, Owen?', "E firm| Virtual safety car, a car has stopped at {corner}. You're {pos}, and nobody can pass.", 'D| Understood.'],
  ],
  'vsc~': [
    ['E firm| Virtual safety car. Slow down to the delta. You hold {pos}.', 'D| Copy. What have we got?', "E| A car has stopped. They're moving it."],
  ],
  'delta.good': [
    ["D| How's my delta?", "E| Positive, by {gap}. That's good, stay there.", 'D| Copy, staying there.'],
    ['E| Delta is positive, {gap}. Nothing to win here. Just sit there.', "D| I'm sitting."],
  ],
  'delta.bad': [
    ["E urgent| You're negative, by {gap}. Lift, lift!", 'D sharp| Lifting!', 'E firm| Good. They give out penalties for that.'],
    ['E urgent| Delta is negative, {gap}! Lift now!', 'D sharp| Okay, okay.', 'E| Better. Stay above it.'],
  ],
  'end.vsc': [
    ["E firm| It's ending. Virtual safety car is ending.", 'D| How long?', 'E| They never tell us. Be ready.'],
    ['E firm| Green flag any moment. Wake the tyres up.', 'D| Copy, waking them.'],
  ],
  'end.unlap.go': [
    ['E firm| You can unlap yourself. Go now, past the queue.', 'D| All the way round?', 'E| All the way, and join the back.'],
    ["E firm| Lapped cars may overtake. That's us, so go.", 'D sharp| Going now.'],
  ],
  'end.unlap.hold': [
    ['E| Lapped cars are coming past. Let them go.', 'D| Copy. And then we race?', 'E| One more lap. Then we race.'],
    ["E| Some traffic coming through. They're only getting their lap back.", 'D| Copy that.'],
  ],
  'end.sc': [
    ['E firm| Safety car in this lap. Tyres and brakes, please.', 'D| Working on it.', "E| The leader sets the pace now. Don't fall asleep."],
    ['E firm| It comes in at the end of this lap. Get some heat into everything.', "D| Copy. I'm ready."],
  ],
  'end.line': [
    ['E firm| Green, green! But nobody passes before the line.', 'D| Waiting for the line.', 'E firm| Then go.'],
    ['E firm| Track is green. Wait for the line, and then have them.', 'D sharp| Copy that!'],
  ],
  'yellow': [
    ['E firm| Yellow flags at {corner}. Lift, and no overtaking there.', 'D| Copy, yellow.'],
    ['E firm| Careful at {corner}, somebody is off.', 'D| I see it.'],
  ],
  'blue.you': [
    ["E firm| Blue flags. A faster car wants to lap you. Let them by, or it's {n} seconds.", 'D flat| Yes, I see the flags.'],
    ["E firm| Blue flags, {me}. Lift on the straight and lose as little as you can. They give {n} seconds if you don't.", 'D flat| Letting them by.'],
  ],
  'blue.you~': [
    ['E firm| Blue flags. A faster car wants to lap you. Let them by.', 'D flat| Yes, I see the flags.'],
  ],
  'blue.them': [
    ['D sharp| Blue flags! Come on, move!', "E| We're telling them. They'll let you by.", 'D sharp| Tell them louder!'],
    ['D sharp| This car ahead is a lap down. Is it asleep?', "E dry| We've sent it a card."],
  ],

  // --- Trouble -----------------------------------------------------------------
  'off.big': [
    ['E urgent| Big one. Are you okay? Talk to me.', "D| Yes. Yes, I'm okay.", "E warm| Good. That's the only thing I wanted to hear."],
    ["E urgent| That was a big hit. Tell me you're all right.", "D flat| I'm all right. The car isn't."],
  ],
  'off.small': [
    ['E warm| All right, no harm done. Nothing broken here. Build it up again.', 'D flat| Sorry. I just lost it.'],
    ["E dry| That's grass. The road is the grey part.", 'D flat| Thank you, Owen.'],
    ["E| You're fine. Everything still works. Take a corner to breathe.", 'D| Copy. Breathing.'],
  ],
  'spin': [
    ["D sharp| I spun! I'm facing the wrong way!", 'E| Okay. Wait for the traffic, then turn round. No hurry.', 'D flat| Copy. Sorry.'],
    ['D sharp| Oh, no! I lost the rear!', 'E| It happens. Find a gap and get going again.'],
  ],
  'lockup': [
    ['D| Locked up there. My mistake.', 'E| We saw the smoke. The tyre looks okay.'],
    ['D flat| Big lock-up. Can you check the fronts?', "E| Checking. They're round, more or less."],
    ['D| Sorry, I was too late on the brakes.', 'E| Better there than in the wall. Move it back a bit.'],
  ],
  'contact': [
    ['D sharp| Somebody hit me!', 'E| We saw it. The car looks okay. Keep going.', 'D sharp| What are they doing?'],
    ['D| There was a bit of contact there. Is the wing all right?', 'E| Wing is fine. Tell me if it feels strange.'],
    ['D sharp| Did you see that?', 'E| I did. So did the stewards. Leave it with me.'],
  ],
  'damage.bad': [
    ["E firm| That has hurt the {part}. Box this lap. You won't finish on that.", 'D flat| Understood. Coming in.'],
  ],
  'damage.some': [
    ['E| A bit of damage to the {part}. The numbers are still good, so keep going.', 'D| It feels okay. A bit loose.'],
    ["E| We see something on the {part}. Not much. You won't lose a lot with it.", "D| Copy. I'll drive round it."],
    ["E| The {part} took a knock. It's holding, and so are we. Carry on.", 'D| Okay, carrying on.'],
  ],
  'damage': [
    ['D| Something let go. I can feel it in the fast corners.', "E| It's the {part}. We can live with it.", 'D| Easy for you to say.'],
    ['E| We can see something on the {part}. How does it feel?', 'D| Loose. It moves under braking.', "E| Stay off the kerbs. We're watching it."],
  ],
  'puncture': [
    ["E urgent| Puncture, puncture! Slow down and bring it in.", "D sharp| I feel it! It's pulling to one side!", 'E firm| Keep it off the kerbs. We are ready for you.'],
    ['D sharp| Something is wrong with a tyre!', 'E urgent| You have a puncture. Box now, and take it easy on the way.', 'D flat| Copy. Coming in.'],
    ["E urgent| One of your tyres has gone down. Box, box. Don't race anybody.", 'D flat| Unbelievable. Okay.'],
  ],
  'puncture.slow': [
    ["E firm| We're losing air from one tyre. It's a slow one. Box this lap.", 'D| I thought it felt lazy. Copy.'],
    ["E firm| You have a slow puncture. You can make it back, so make it back.", 'D| Copy, box this lap.'],
  ],
  'engine.hot': [
    ["E firm| The engine is getting hot. Get out of the air behind that car when you can.", 'D| Copy, looking for clean air.'],
    ['E| Temperatures are high. Lift early on the straights for a bit, and let it breathe.', 'D| Okay, lifting.'],
    ["E firm| It's too hot in the back of the car. Give it some air, please.", 'D| Copy. Cooling it down.'],
  ],
  'tyres.dirty': [
    ["E| You have half the gravel trap on your tyres. Careful for the next few corners.", 'D| I can feel every stone.'],
    ['E| Your tyres are dirty now. Give them a few corners to clean up.', 'D| Copy, taking it easy.'],
  ],
  'failure': [
    ["E firm| {cause}. Pull off the road and stop the car. I'm sorry, that's our race.", 'D flat| No. No, no, no.'],
  ],
  'stranded': [
    ["E firm| You're stuck. Leave it, and get out when they tell you. Nothing more to do here.", 'D flat| Sorry, everybody.'],
  ],
  'stranded.road': [
    ["E urgent| You've stopped on the racing line! Out of the car and behind the barrier, quickly!", 'D sharp| Going, going!'],
  ],
  'recovered': [
    ["E| They've taken your car away. The road is clear again."],
  ],
  'rescue.stuck': [
    ["E firm| You're stuck. Hold the brake, and back it out. If it won't come, call the marshals.", 'D sharp| Trying.'],
  ],
  'rescue.alone': [
    ["E firm| You're stuck. Hold the brake, and back it out by yourself. If the marshals push you, our race is over.", 'D sharp| Trying. Come on!'],
  ],
  'rescue.wait': [
    ["E| You're stuck. The marshals are waiting for a gap, and then they push you out.", 'D flat| Tell them I said please.'],
  ],
  'rescue.back': [
    ["E| You're back on the road. Check the car and get going.", 'D| Everything works. Going.'],
  ],
  'rescue.lost': [
    ["E| You're back on the road. That lap won't count, so start again.", 'D| Understood. Again.'],
  ],
  // The driver first, before the car and the cause, in a race and in qualifying.
  'retired': [
    ['E warm| Are you okay? Talk to me.', "D flat| I'm okay. Sorry, everybody.", 'E warm| Never mind the car. Switch it off, and come back to us.', 'D flat| Copy that.'],
    ['E warm| Are you okay?', 'D flat| Yes. There was nothing I could do.', "E warm| I know there wasn't. We go again."],
    ['E warm| Are you okay in there?', "D flat| I'm fine. I'm just angry.", 'E dry| Good. Keep it for next time.'],
    ['E firm| Are you okay? Then stop the car. Stop the car.', "D flat| Stopping. That's it, then.", "E warm| That's it for today. Not for us."],
  ],
  'black-flag': [
    ["E| Black flag. We didn't serve the penalty, and we're out of the race. Pull off and stop.", "D flat| I don't believe it."],
  ],

  // --- Stewards ------------------------------------------------------------------
  'penalty.time': [
    ['E| {n} second penalty, {me}, for {why}. We serve it at the stop.', 'D sharp| For that? Are they serious?'],
    ['E| Bad news, {me}. {n} seconds, for {why}. We take it at the stop.', 'D flat| Okay. Understood.'],
  ],
  'penalty.time~': [
    ['E| {n} second penalty, for {why}. We serve it at the stop.', 'D sharp| For that? Are they serious?'],
  ],
  'penalty.flag': [
    ['E| {n} second penalty, for {why}. It goes on at the flag, so we need a gap behind.', 'D| Copy. Making a gap.'],
  ],
  'penalty.drive': [
    ['E firm| Drive-through penalty, for {why}. We have {n} laps to take it. We take it now.', "D sharp| You're joking.", "E| I'm not. Head down, we get it back."],
  ],
  'serve-now': [
    ['E urgent| Last lap to serve that penalty. Come in now, or they throw us out!', 'D sharp| Coming in!'],
  ],
  'penalty-served': [
    ["E| Penalty served. It's behind us now. Go and take it all back.", 'D sharp| With pleasure.'],
  ],
  'limits.one': [
    ["E| Track limits. That's one. They count them.", "D| Copy. I'll tidy it up."],
  ],
  'limits.two': [
    ["E firm| Track limits again. One more and it's a black and white flag.", 'D| Okay. Copy.'],
  ],
  'limits.last': [
    ['E urgent| No more track limits, {me}. The next one is a penalty. Stay between the lines.', 'D| Understood. No more.'],
  ],
  'limits.last~': [
    ['E urgent| No more track limits. The next one is a penalty. Stay between the lines.', 'D| Understood. No more.'],
  ],
  'cede': [
    ["E firm| You have to give the place back to {who}. We have {n} seconds, or it's a penalty.", 'D sharp| I was ahead!', 'E firm| I know. Give it back, and then take it again properly.'],
    ['E firm| Give the place back to {who}, please. Within {n} seconds.', 'D flat| Fine. Copy.'],
  ],
  'cede~': [
    ["E firm| You have to give that place back. We have {n} seconds, or it's a penalty.", 'D sharp| I was ahead!', 'E firm| I know. Give it back, and then take it again properly.'],
  ],

  // --- Your teammate ---------------------------------------------------------------
  'mate.off.big': [["E| {who} has had a big one at {corner}. We're waiting to hear. Lift through there.", 'D| Copy. Let me know, please.']],
  'mate.off.small': [['E| {who} went off at {corner}, and is back on. Careful through there.']],
  'mate.puncture': [['E| {who} has a puncture, and is coming in.']],
  'mate.damage': [["E| {who} has some damage. They'll drop back from here."]],
  'mate.damage.some': [['E| {who} has a scratch or two on the car, and is still going.']],
  'mate.retired': [["E| {who} is out of the race. You're the only car we have now, so be nice to it.", 'D| No pressure, then.']],
  'mate.failure': [['E| {who} has stopped with a broken car. Keep an eye on your own.', 'D| Copy. Are they okay?', 'E| Yes, all fine.']],
  'mate.stranded': [['E| {who} is stuck out there and done for the day. There will be yellow flags.']],
  'mate.stranded.road': [['E firm| {who} has stopped on the track. Yellow flags, and maybe a safety car.']],
  'mate.recovered': [['E| {who} has been cleared away. That part of the track is green again.']],
  'mate.stop': [['E| {who} has stopped, and is out again on {tyres}.']],
  'mate.box-missed': [["E| {who} went past the box and has to go round again. Don't laugh."]],
  'mate.stop-owed': [['E| {who} is out again without new tyres. They still have to stop.']],
  'mate.serve-now': [['E| {who} has one lap left to serve that penalty.']],
  'mate.black-flag': [["E| {who} never served the penalty, so that's a black flag. They're out."]],
  'mate.pit-closed': [['E| {who} was coming in, but the entry closed. They stay out a lap.']],
  'mate.pit-missed': [['E| {who} went past the pit entry. They come round again.']],
  'mate.pit-fast': [['E| {who} was too quick for the pit entry and got waved past.']],
  'mate.penalty-served': [["E| {who} has served their penalty. That's them clear."]],
  'mate.flat-spot': [['E| {who} has a flat spot on the tyres. Expect them to stop early.']],

  // --- Quiet laps, and the clock ------------------------------------------------------
  'quiet.steady': [
    ['E| Lap times are very steady. Lovely rhythm.', 'D| Copy. Car feels good.'],
    ['E| Four laps, all the same. I could set my watch by you.', "D| Don't. It'll only say hurry up."],
  ],
  'quiet': [
    ["E| All quiet here. You're doing everything right.", 'D| That worries me when you say it.'],
    ['E dry| No news from the pit wall. The sandwiches are good.', 'D| Save me one.'],
    ['D| Is it always this quiet, Owen?', "E dry| Only when it's going well. Enjoy it."],
    ["E| Have a drink, {me}. There's time on the straight.", "D| It's warm. It's like soup."],
    ['D| Tell me something good.', "E| You're {pos}, and nothing is on fire.", "D| I'll take it."],
    ["E| Shoulders down. You're holding the wheel as if it owes you money.", 'D| Copy. Relaxing.'],
  ],
  'fastest.you': [
    ["E happy| That's the fastest lap of the race, {me}! Where did that come from?", 'D happy| I had it in my pocket.'],
    ["E happy| Fastest lap. That's you, by the way.", 'D happy| Nice!'],
  ],
  'fastest.you~': [
    ['E happy| Fastest lap of the race! Where did that come from?', 'D happy| I had it in my pocket.'],
  ],
  'half': [
    ["E| Halfway. You're {pos}. More of the same, please.", 'D| Copy, more of the same.'],
    ["E| That's half of it done. {pos}. The second half is the one they remember.", 'D| Then I had better make it good.'],
    ["E| We're at half distance. {pos}. You're doing this very nicely.", "D| Tell me that again at the end."],
    ["E| Half the laps are gone. {pos}. Have a drink, and keep your head.", "D| Drinking. It's warm."],
  ],
  'laps.five': [
    ["E firm| Five laps to go. {pos}. Whatever you've been saving, use it.", 'D| Copy. Using it.'],
    ['E| Five to go, {me}. Clean and quick. No heroes.', 'D| Not even a small one?'],
    ["E firm| Five more. {pos}. Everything you've got, but keep it on the road.", "D| Copy, five more."],
    ["E| Five laps left. You know what to do. I'll be quiet.", "D| You? Quiet?"],
  ],
  'laps.last': [
    ['E firm| Last lap, last lap. {pos}. Bring it home.', 'D| Bringing it home.'],
    ['E warm| Last lap, {me}. One more of those and we can all go and lie down.', 'D| Copy. One more.'],
    ['E firm| This is the last lap. Leave nothing in the car.', 'D sharp| Nothing left!'],
  ],
  'laps.last~': [
    ['E firm| Last lap, last lap. Bring it home.', 'D| Bringing it home.'],
  ],
  'final-lap': [
    ['E| Time is up, but this lap still counts. Finish it.', 'D| Copy, finishing it.'],
  ],

  // --- The flag -------------------------------------------------------------------------
  'flag.win': [
    ["E happy| You've won it! You've won the race! {pos}!", 'D happy| Yes! Yes! Oh, thank you, everybody!', 'E warm| No. Thank you. That was beautiful, {me}.'],
    ['D happy| Did we do it? Owen, did we do it?', 'E happy| {pos}! You did it! You did it!', "D happy| I can't believe it!", "E warm| I can. I've been telling them all year."],
    ["E happy| {pos}! {pos}! You've won it, {me}!", "D happy| Come on! Yes! What a car! What a car!", "E happy| What a driver."],
  ],
  'flag.win~': [
    ['D happy| Did we do it? Owen, did we do it?', 'E happy| {pos}! You did it! You did it!', "D happy| I can't believe it!", "E warm| I can. I've been telling them all year."],
  ],
  'flag.podium': [
    ["E happy| {pos}! That's a podium! Brilliant, brilliant drive!", 'D happy| Yes! Get the trophy cabinet out!', "E dry| We'll have to buy one."],
    ["D happy| Tell me that's a podium!", "E happy| It's a podium! {pos}! What a drive!", 'D happy| Oh, that feels good. Thank you, all of you.'],
  ],
  'flag.points': [
    ["E warm| That's the flag. {pos}, and points. Very well driven.", 'D happy| Good job, everybody. Thank you.'],
    ['D| Where did we finish?', 'E warm| {pos}. In the points. Good day at the office.', "D| I'll take that."],
  ],
  'flag.none': [
    ['E warm| {pos} at the flag. No points today, but you gave it everything. I saw.', "D flat| It wasn't enough. Next time.", 'E| Next time. Bring it back slowly.'],
    ['D flat| Is that it? Where are we?', 'E| {pos}. Not our day. But you never stopped pushing, and I noticed.', 'D| Copy. Thank you, Owen.'],
  ],
  'flag.quali': [
    ["E| That's the flag. {pos}. Bring it home gently.", 'D| Copy. Was that enough?', 'E dry| Ask me when the others have finished.'],
    ["D| That's all I had. Where are we?", 'E| {pos}. Cool it down and come back in.', 'D| Copy that.'],
  ],
  'flag.over': [
    ['D happy| What a race!', 'E warm| It was. Pick up some rubber on the way round, and wave at somebody.'],
  ],

  // --- Asking -----------------------------------------------------------------------------
  'ask': [
    ['D| Owen, talk to me. How are we doing?'],
    ['D| Where are we, Owen?'],
    ['D| Give me an update, please.'],
    ["D| What's the picture?"],
  ],
  'say.place': [["E| You're {pos}, with {laps} laps to go."], ['E| {pos}. {laps} to go.']],
  'say.place.one': [["E| You're {pos}. This lap and one more."]],
  'say.place.last': [["E| You're {pos}, and this is the last lap."]],
  'say.place.quali': [["E| You're {pos} at the moment."]],
  'say.ahead': [['E| {who} is {gap} ahead.'], ['E| Gap ahead, {gap}, to {who}.']],
  'say.ahead~': [['E| The car ahead is {gap} up the road.']],
  'say.behind': [['E| {who} is {gap} behind.'], ['E| Behind, {who}, at {gap}.']],
  'say.behind~': [['E| The car behind is at {gap}.']],
  'say.leading': [["E| Nobody ahead. You're the one they're chasing."]],
  'say.alone': [['E| Nobody close behind.'], ["E| And there's nobody behind you to worry about."]],
  'say.tyres.new': [['E| Tyres are nearly new.'], ['E| The tyres have hardly been touched.']],
  'say.tyres.laps': [['E| The tyres have about {laps} good laps in them.']],
  'say.tyres.gone': [['E| And the tyres are finished, which you knew.']],
  'say.tyres.home': [['E| Your tyres will get to the end.'], ['E| Those tyres will see the flag.']],
  'say.busy': [["E dry| You're in the pit lane. Watch the crew, not me."]],
});
