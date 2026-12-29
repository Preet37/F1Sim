# The game plan

Every problem found by going through the whole game, each written as a prompt that can be handed to an AI
(or a person) on its own: what the player sees, why it happens and where, exactly what to change, and how to
know it is right. Items are ticked as they land.

**213 problems found. 212 done, 1 to go.**

| Part | Problems | Done |
|---|---|---|
| What you asked for yourself | 11 | 11 |
| Pit stops and strategy | 28 | 28 |
| Driving, controls, physics and the other drivers | 27 | 27 |
| Career, story, My Team and the people | 28 | 28 |
| Menus and the screen while you drive | 25 | 25 |
| Sound, scenery, weather and speed | 28 | 27 |
| Found later, by playing it | 66 | 66 |

## How to use a prompt

Paste the block below first, then the item. One item at a time.

```text
You are working on F1Sim, a browser Formula 1 game: TypeScript, three.js, Vite. No game engine.
Read README.md first, then the files the item names. Line numbers may have moved: search for the names.

How it is put together
- src/physics  the car at 120 steps a second. Nothing in here may read the screen or the clock.
- src/race     the race: RaceEngine runs it, PitStop, Strategy and RaceControlManager hang off it.
- src/ai       the other drivers. They drive the same car model with the same controls as the player.
- src/render   three.js. Reads the race, never changes it.
- src/ui       HTML and CSS over the canvas. Hud.ts is the screen while you drive, main.ts builds the menus.
- src/career   seasons, My Team, saves. src/data has tracks, teams and drivers.
- A heading h points along (sin h, cos h). Left is positive for position across the road; right is positive
  for steering. A pit lane with a negative offset is on the right.

Rules
- Fix the cause, not the symptom. If the item turns out to be wrong, say so and change nothing.
- Never loosen a test to make it pass. Never make the car grip more, or the others slower, to hide a fault.
- Write for somebody who has never watched a race: say what to press and what will happen, in plain words,
  with the key they really have.
- No real team, sponsor or Formula 1 logos beyond what is already there. No secrets. Any new asset goes in
  LICENSES.md with where it came from.
- Reuse what is there. Do not add a library.

Before you say it is finished
- npx tsc --noEmit, npm run build, and every probe the item names.
- Play it. npm run dev, do the thing the item is about, and look at the picture.
- Write down what you did not check.
```

---

## What you asked for yourself

### [x] ASK-1. The people in the menus do not look like people

> **Done.** Thirty-seven people and the drivers, rendered from real human bodies, faces, hair and clothes, in the team's colours. Drivers stay in the helmet they race in. The drawn figures are gone.

- **What the player sees.** My Team, driver details, the garage, the podium and the press room are filled with flat paper dolls: one brown line for a mouth, mitten hands, hair like a helmet, narrow shoulders.
- **Why it happens.** They are drawn in code as SVG shapes (`src/ui/people/Face.ts`, `Body.ts`, `Figure.ts`, `PrincipalCard.ts`, `src/ui/DriverPortrait.ts`). That style cannot reach a human face however carefully it is tuned.
- **Do this.** Render a set of people once, offline, in Blender with the CC0 MakeHuman bodies already used for the pit crew: real skin texture with light scattering under it, hair with strands, a race suit with folds. Twenty or more fictional drivers and ten principals, both sexes, ages 18 to 65, believable skin and hair together, in three expressions (calm, smiling, disappointed). Head and shoulders and full length, transparent background, WebP, about 2 MB for the lot. The suit is rendered neutral with a second mask image so the game can tint it in any team's colours. Pick the person from a hash of the driver's name so somebody always has the same face. Keep the drawn version only as the fallback while an image loads. Never copy the likeness of a real driver: real names are shown with their helmet on.
- **It is right when.** A contact sheet of forty drivers looks like forty photographs. No two drivers in one team share a face. `probe:people`, `probe:press` and `probe:frontdoor` pass. The images add no more than 2.5 MB and nothing is loaded before the first screen that needs them. Sources are in LICENSES.md.

### [x] ASK-2. Shimmering air behind the rear wing

> **Done.** Shipped earlier in this branch.

- **What the player sees.** A visible wobble in the picture behind every car, like a glass blob.
- **Why it happens.** The heat-haze strength in `src/render/PostFX.ts` was set for a still picture.
- **Do this.** Take it down to where it is only seen against a hard edge, low sun, car stationary or slow.
- **It is right when.** `probe:effects` passes and nobody notices it at speed.

### [x] ASK-3. Blocky people at the pit wall and in the pit crew

> **Done.** Shipped earlier in this branch.

- **What the player sees.** Box-shaped mechanics.
- **Do this.** Real human bodies with suits, helmets and poses, cheap enough for a full crew on a phone.
- **It is right when.** `probe:pitcrew` passes; the crew holds up from the driver's seat at three metres.

### [x] ASK-4. The steering wheel

> **Done.** Shipped earlier in this branch.

- **What the player sees.** A flat plate with gloves floating on it.
- **Do this.** A modelled wheel: carbon body, rubber grips, a lit screen with gear, speed, battery and lap, real buttons and rotary dials, hands that hold it with sleeves behind them.
- **It is right when.** `probe:framing` passes on every view and the screen can be read at 1280 by 720.

### [x] ASK-5. The mirrors stick out of their housings

> **Done.** Shipped earlier in this branch.

- **What the player sees.** Glass wider than the mirror pod.
- **Do this.** Build the glass from the pod's own outline, and give the pod the size of the real one.
- **It is right when.** `probe:framing` passes at every screen shape with its limits untouched.

### [x] ASK-6. A camera above the airbox

> **Done.** Shipped earlier in this branch.

- **What the player wants.** The television view from on top of the car.
- **Do this.** Put the camera on the pod above the intake, looking down over the driver's helmet, fixed to the car.
- **It is right when.** `probe:cameras` and `probe:framing` pass and the road ahead fills the upper half of the picture.

### [x] ASK-7. The racing line

> **Done.** Shipped earlier in this branch.

- **What the player sees.** Broad coloured blocks on the road.
- **Do this.** A slim, continuous line with moving arrows: green to go, amber to lift, red to brake. It must join up through every corner and never float or sink.
- **It is right when.** `probe:racingline` passes on all eleven circuits.

### [x] ASK-8. Wheels and parts of the car go into the ground

> **Done.** Every wheel stands on the ground that is really under it, the car rests on the kerbs instead of in them, and the drawn grass and the driven grass are the same surface. Monaco still has a few spots where a verge is higher than the car.

- **What the player sees.** Tyres and the edge of the floor disappearing into the road, worst on banking and kerbs.
- **Why it happens.** Partly DRV-4 (the whole car is tilted, wheels included). Partly the road under the car being sampled more coarsely than it is drawn.
- **Do this.** Fix DRV-4 first. Then measure, on every circuit and at points across the road, the height of each tyre's lowest point against the drawn road mesh. Anything beyond 5 mm is a bug in whichever of the two is wrong.
- **It is right when.** A new probe walks all eleven circuits and no tyre is more than 5 mm under or 10 mm over the drawn road.

### [x] ASK-9. The pit lane: grass, walls, people and a black post

> **Done.** Shipped earlier in this branch.

- **What the player sees.** Grass where there should be tarmac, a wall across the lane, people standing in it, a black post in the way.
- **Do this.** Clear the lane, pave it to the garages, put the wall between the lane and the track, stand people where people stand.
- **It is right when.** `validate:world` and `probe:pitlane` pass and a drive down every pit lane meets nothing.

### [x] ASK-10. The My Team screen

> **Done.** Opens on the car in your paint, with one large next decision and tabs for the rest. A team is made in steps with the car always on screen.

- **What the player sees.** Plates of text. No car, no garage, nobody in it. See CAR-28.
- **Do this.** Open on the car in the team's colours, both drivers beside it, one large next decision, and four tabs: Factory, Drivers, Money, News. Creation is four steps (name, paint, engine, driver) with the car always on the screen and the money left always visible.
- **It is right when.** Somebody who has never seen it can say within five seconds what to do next.

### [x] ASK-11. The whole interface looks bad

> **Done.** New look for every menu. The screen while you drive followed.

- **What the player sees.** Neon on black, tiny spaced-out typewriter capitals, slanted boxes, glowing outlines.
- **Do this.** One typeface at readable sizes, sentence case, graphite surfaces that can be told apart, one red for the button that moves you on, white for what is selected, real switches. The front page is a list beside a big car. Quick Race shows the circuits first.
- **It is right when.** Nothing is under 13 px, every text passes 4.5:1 contrast, and the flows still pass `regress:career`, `regress:exit` and `probe:frontdoor`.

---

## Pit stops and strategy

### [x] PIT-1. Racer (and Pro) are refused the pit entry at 5 of 11 circuits, though Racer promises "pit stops are still made for you"

> **Done.** The aid makes the stop at every circuit, on every level it is offered at. `probe:pitaid` drives all eleven.

- **What the player sees.** Calls the stop, follows the racing line, the car slows for the entry, then "missed the pit entry — round again".
- **Measured.** Refused at Bahrain, Monaco, Red Bull Ring, Zandvoort and COTA. Rookie got in 11/11.
- **Why it happens.** The entry needs `lateral*pitSide > -0.5*halfWidth` (src/race/RaceEngine.ts 3426-3427), and the racing line is outside that at those tracks. The aid sets a pit-side target (src/race/RaceEngine.ts 3224-3231), but src/physics/DriverAids.ts:152 and the road-follow code only steer when `steering === 2`. Racer is 1 (line 74).
- `probe:pitaid` misses it because its non-Rookie case uses `ProbeDriver`, which moves to the pit side itself.
- **Do this.** When `aids.pit` is on and a stop is called, steer to the pit side over the last 260 m whatever the steering level, and let a firm opposite input cancel. For Pro, show an arrow: "PIT ENTRY 350 m · KEEP RIGHT". No UI file reads `entryS` today.
- **It is right when.** Add a Racer case to `probe:pitaid` with a driver that follows the racing line. Needs 11/11.

### [x] PIT-2. While the pit sheet is open, every radio message is discarded and the big pit cue is hidden

> **Done.** A message waits until the tyre is chosen, and the big instruction stays up.

- **What the player sees.** From pressing L until the lane exit, no "Box this lap", missed-entry, too-fast, good-stop, penalty, rain or safety-car call. YOUR BOX 80m / IN THE BOX / PIT EXIT never shows.
- **Why it happens.** `raiseCard` returns if `pitSheetOpen` (src/ui/Hud.ts 2536); `maxAlerts` returns 0 (src/ui/Hud.ts 1800); `setPitSheetOpen` clears the card (src/ui/Hud.ts 1825); styles.css ~5775 `.hud-notices.has-pit .hud-pit-cue { display:none !important }`. The sheet stays open for all of `pitRequested` (src/race/RaceEngine.ts 2966-2974). What is left is a 9.5px status line.
- Code, plus a run trace of when the sheet is open.
- **Do this.** After CONFIRM, or 6 s without input, collapse the sheet to one line ("HARD · no wing · T to change"). Always show the big cue. Queue safety, penalty and pit messages instead of dropping them.
- **It is right when.** With the sheet open, log a `pit-missed` note and assert the card renders.

### [x] PIT-3. After the stop, the panel says "BOX AHEAD · hard" for about 23 s

> **Done.** The panel closes once the stop is done.

- **What the player sees.** Tyres are on, the car is driving away, and the game says the box is still ahead.
- **Measured.** 31.4 s STATIONARY, 33.8 s "BOX AHEAD · hard", closed only at 56.9 s.
- **Why it happens.** `pitRequested` clears only at lane exit (src/race/RaceEngine.ts 3541-3542), and `pitDecisionPending` returns true for it without checking `servicedThisVisit` (src/race/RaceEngine.ts 2974).
- **Side effect.** T pressed in that window leaves a tyre order for the next stop.
- **Do this.** Return false when `car.inPitLane && car.servicedThisVisit`, and clear the request at release. Then show "GO GO GO", then "PIT EXIT 420 m · LIMITER ON".
- **It is right when.** The sheet closes within 0.1 s of release.

### [x] PIT-4. In the box, the panel names the old tyre

> **Done.** It names the set going on.

- **Measured.** "STATIONARY · medium going on" while hards were being fitted.
- **Why it happens.** Src/race/PitStop.ts 164-166 uses `car.compound`, which is still the old set, instead of `fitting`, which is already passed in.
- **Do this.** Use `fitting`.
- **It is right when.** For each compound, the status in the box names the requested one.

### [x] PIT-5. The pit exit has no road: the car is dropped on grass

> **Done.** The exit lane runs back to the road.

- **What the player sees.** Leaves at about 78 km/h and slides across grass and run-off to get back on track.
- **Measured.**
  - Grass at every circuit, 0.6-2.2 s, then 0.7-3.7 s of run-off.
  - Jeddah: into the barrier, down to 2 km/h, health 0.90.
  - Interlagos: into the barrier, plus two track-limits warnings. Spa and COTA: one warning each.
  - In an earlier run, Pro without steering was wrecked at 10 of 11. That is partly the missing steering, but the exit gives no help.
- **Why it happens.** At `exitS` the car is still at lane offset (12-16 m; half-width is 5-7.5 m). Once `inPitLane` clears (src/race/RaceEngine.ts 3515), `updateSurface` calls it grass (src/race/RaceEngine.ts 2140-2155). `blendRemainingM` (src/race/RaceEngine.ts 3521) guides only the AI (src/ai/AIVehicleController.ts:875).
- **Do this.** Treat the pit side as `pitlane` surface for the 260 m blend, tapering back to the track edge. Keep `h.lane` at the pit-side edge of the track in the blend for aided drivers. No track-limits strikes while `blendRemainingM > 0`. Draw matching asphalt.
- **It is right when.** All 11 exits with 0 s grass, 0 strikes, health 1.00.

### [x] PIT-6. Every strategy number uses a pit loss 2-4 times too small

> **Done.** Plans use what a stop costs at that circuit. `probe:pitloss` measures it.

- **What the player sees.** The strategy screen and wall say a stop costs about 11 s. The player loses 20-43 s and drops far more places than expected.
- **Measured.**

| Circuit | Real loss (s) | Game says (s) |
|---|---|---|
| Monza | 43.2 | 10.9 |
| Bahrain | 39.0 | 11.1 |
| Suzuka | 38.8 | 11.4 |
| Silverstone | 38.6 | 11.1 |
| Jeddah | 36.8 | 10.9 |
| Zandvoort | 32.6 | 11.9 |
| Interlagos | 31.6 | 10.6 |
| COTA | 29.4 | 11.3 |
| Red Bull Ring | 29.2 | 10.8 |
| Monaco | 27.4 | 13.3 |
| Spa | 20.7 | 11.6 |

- **Why it happens.** Hand-written `transitLossS` of 8.2-10.8 (src/data/tracks/circuits.ts:89 and siblings) feeds `pitLossS` (src/race/Strategy.ts:88) and the rain crossover for player and AI (src/race/RaceEngine.ts 1263, 1433). So wet/dry stops are recommended too early.
- Also: real F1 losses are about 18-25 s, and the lanes here take 26-43 s. The lanes are long for the game.
- **Do this.** Compute transit loss from geometry (lane length at the limit, minus racing time over the same stretch, plus entry/exit braking). Then shorten the longest lanes (Monza, Bahrain, Suzuka, Silverstone).
- **It is right when.** A probe asserting `pitLossS` is within 2 s of measured on every track. Re-check AI stop counts afterwards.

### [x] PIT-7. At Monaco the AI keeps missing the pit entry

> **Done.** They get in.

- **Measured.** 26 "missed the pit entry" messages for 26 completed stops, across most of the field. A 10-lap Silverstone race had none.
- **Why it happens.** The same pit-side test as problem 1. The Monaco racing line is at -0.59 of the half-width against a limit of -0.5. The AI only commits near its braking point (AIVehicleController 947-962), which it is likely is too late to cross.
- **Do this.** Start the AI's move across at least 250 m out, or relax the test to "can cross at 3.5 m/s before `entryOpenU`".
- **It is right when.** 0 misses in that race.

### [x] PIT-8. "How do I pit? How do I confirm?" The prompts never name the key

> **Done.** Every prompt names the key or the button on the pad that is plugged in.

- `pitCueText` says "PRESS PIT" (src/ui/Hud.ts 4313-4314, also 4144/4148). The key is L.
- The sheet's hint row lists tyre, wing and stay out but not confirm, though `hints.confirm` is available (src/ui/PitStopPrompt.ts 225-231). The button just says CONFIRM (src/ui/PitStopPrompt.ts 92 area).
- CONFIRM only plays a flash (src/ui/PitStopPrompt.ts 180-191), so the player cannot tell it worked.
- The help card shows for about 6.5 s and lists keyboard keys only.
- **Do this.** "PRESS L TO PIT" from the live binding, and the key on the HUD PIT button and CONFIRM. CONFIRM collapses the sheet and the engineer says "Copy, hards, box this lap". First-ever stop: one card, "The car drives the stop. You choose the tyres." Help should match the device in use.
- **It is right when.** Remap the key or use a pad and check the text changes.

### [x] PIT-9. A call that is already too late still says "BOX THIS LAP"

> **Done.** A late call says next lap.

- **Measured.** At Silverstone, calls from 80 m or closer fail; at Monza and Monaco, 250 m or closer. The sheet still said "BOX THIS LAP" after the car had passed the entry.
- **Why it happens.** `pitStatus` never checks reachability (src/race/PitStop.ts 163-174). src/race/RaceEngine.ts 3301 silently gives up. The radio message is lost (problem 2).
- **Do this.** Export the src/race/RaceEngine.ts 3301 test and show "TOO LATE — BOX NEXT LAP".

### [x] PIT-10. Pressing PIT just after the entry line pulls you in and gives a drive-through

> **Done.** A call after the entry line is for the next lap.

- **Measured.** Called 30 m past the line at 95 km/h → in, one penalty.
- **Why it happens.** Entry stays open for 40 m (src/race/RaceEngine.ts 3460), but the braking assist and limiter are off once `toEntry < 0` (src/race/RaceEngine.ts 3291). Speed is judged on the first step (src/race/RaceControlManager.ts 2537-2560).
- **Do this.** Refuse a call made after the line, or allow a 1.5 s grace period with the limiter on.

### [x] PIT-11. With no aid (Pro), one brake mistake costs a lap and the HUD misleads

> **Done.** With every aid off the panel counts down to the box and says when it was missed.

- **Measured.** The usable braking window is about 12-15 m, about 0.6 s at 78 km/h. Pro braking at 8 m ran 11.7 m long, no stop.
- The status flips to "BOX AHEAD" 3.2 m past the marks (src/race/RaceEngine.ts 2476, src/race/PitStop.ts 171, src/ui/Hud.ts 1424), though the crew accepts up to 7.5 m (`PIT_BOX_REACH_M`, src/race/RaceEngine.ts 3711).
- After a miss the car stays in the working lane through the other boxes for about 620 m, because `headingForBox` ignores `missedBox` (src/race/RaceEngine.ts 3613-3614). It passes through parked cars: contact skips them (src/race/RaceEngine.ts 4057-4060).
- **Do this.** Show "BRAKE NOW" and a distance bar, then "STOP — 4 m LONG", then "MISSED — BOX AGAIN NEXT LAP". Add `!box.missedBox` to `headingForBox`. Allow a short reverse if the lane is clear.

### [x] PIT-12. Rookie parks about 12 degrees crooked

> **Done.** The car stands square on its marks.

- **Measured.** Yaw 12.2-12.8 degrees at all 11. Racer 0.0.
- **Why it happens.** `roadHoldFor` aims at the fast lane (src/race/RaceEngine.ts 3223) while `updatePitLane` pulls the car to `workingLat` (src/race/RaceEngine.ts 3639). The two fight.
- **Do this.** Use one shared target lateral.
- **It is right when.** Yaw under 2 degrees in `probe:pitaid`.

### [x] PIT-13. A drive-through offers tyres you will not get, then drags you in again

> **Done.** A drive-through offers no tyres and only happens once.

- **Measured.** The sheet offers tyres until the entry, then the car drives straight through, then "you are still due in for tyres. Box again next lap."
- **Why it happens.** `pitTransitOnly` is set only at the entry line (src/race/RaceEngine.ts 3485). The request survives the transit (src/race/RaceEngine.ts 3541-3555).
- **Do this.** Show "DRIVE-THROUGH — do not stop" from the moment of the call. Remember why the stop was called, and clear it after serving if it was only for the penalty.

### [x] PIT-14. A drive-through can be ignored for the whole race

> **Done.** Ignore it for three laps and you are out of the race.

- Code: `convertUnservedPenalties` just adds 20 s at the flag (src/race/RaceControlManager.ts 2638-2665). There is no deadline or countdown. With real losses of 20-43 s, ignoring it is often faster.
- **Do this.** "SERVE WITHIN 3 LAPS" countdown on the HUD, then a black flag.

### [x] PIT-15. Damage warning hides everything else, including the disqualification one

> **Done.** The warnings take turns, the worst first.

- Code: `pitAdvice` returns "DAMAGE" for any part under 0.7 before it checks rain, TYRES GONE or SECOND COMPOUND REQUIRED (src/race/RaceEngine.ts 2858). The crew only repairs the wing and sidepods, so a damaged floor or suspension keeps the message up after the stop.
- **Do this.** Count only repairable parts. Order: penalty, second compound, tyres gone, rain, damage, worn.

### [x] PIT-16. Pit wall YES/NO cannot be answered from the keyboard or a pad

> **Done.** Y and N, or the pad.

- Code: only the two on-screen buttons are wired (src/ui/Hud.ts 380-384). No binding in src/input/InputController.ts (558-590) or GamepadProfile.ts. The offer expires after 55 s.
- **Do this.** Bind Y/N and two pad buttons, and print them on the card.

### [x] PIT-17. The player is never told a safety car is the time to stop

> **Done.** The radio says so, with what the stop would cost now and what it costs otherwise.

- Code: the AI pulls stops forward (src/race/RaceEngine.ts 3067-3073), but `pitAdvice` has no such branch (src/race/RaceEngine.ts 2851-2891). Wall calls are weather only. Nothing predicts the rejoin position, and `baseStopS` is computed but never shown.
- **Do this.** "SAFETY CAR — CHEAP STOP, saves ~15 s", and on the sheet "Rejoin about P9, 3 s behind NOR". Needs problem 6 fixed first.

### [x] PIT-18. Practice and qualifying default to hard tyres

> **Done.** Softs.

- Run/code: with no plan, `compoundForStint` falls back to `'hard'` (src/race/RaceEngine.ts 3970-3971). The note counts race laps ("15 laps left").
- **Do this.** Soft in qualifying, the current compound in practice, no laps line.

### [x] PIT-19. Tyres can be swapped at the last instant of the stop

> **Done.** The choice closes when the car stops.

- Code: the wing choice is latched on arrival (src/race/RaceEngine.ts 3758) but the tyre is read at release (src/race/RaceEngine.ts 3851). T during the stop changes what is fitted with no time cost.
- **Do this.** Latch both on arrival, then grey out the sheet.

### [x] PIT-20. Holds are not explained

> **Done.** The screen says what the car is waiting for.

- Code: being held for traffic, serving 5/10 s, or frozen at a red pit-exit light (src/race/RaceEngine.ts 3499-3505) shows only a running timer or nothing. `pitExitHold` is written and never read by the UI.
- **Measured.** A 5 s penalty made a 7.6 s stop with no reason given.
- **Do this.** "SERVING 5s PENALTY — 3.2", "HELD — TRAFFIC", "RED LIGHT — WAIT".

### [x] PIT-21. No release or limiter sound

> **Done.** Both can be heard.

- Code: only wheel guns and the jack play. `playLimiterBeep` (src/audio/AudioEngine.ts:671) has no caller.
- **Do this.** Beep on limiter on/off, a lane hum, a release tone with "GO".

### [x] PIT-22. Pit speeding in practice/qualifying gives a drive-through (already in docs/QA_FINDINGS.md, A9)

> **Done.** A fine in practice and qualifying, as in the real rules.

- **Measured.** The next visit is a transit, so no tyres can be fitted. `checkPitLaneSpeed` is called with no race check (src/race/RaceControlManager.ts 1111).
- **Do this.** A fine or reprimand outside races.

### [x] PIT-23. Praise and messages

> **Done.** The time decides what is said.

"Good stop" is said after any stop, even a slow one, with no time (src/ui/Hud.ts 4697). Use the time: "2.3, great stop" / "6.1, sorry, slow left rear". Overshoot messages lack `feed: 'team'` (src/race/RaceEngine.ts 3713-3716), so they look like FIA notices, for AI cars too.

### [x] PIT-24. Choreography

> **Done.** The wait comes first, and the front stays up until the nose is on.

On a stop-go the crew works immediately and waits afterwards (src/race/PitStopChoreography.ts:496). On a nose change the car drops off the jacks at about 2.3 s, then sits for 10+ s. Hold first, and keep the front jack up until the nose is on.

### [x] PIT-25. Crew

> **Done.** They step clear, stand up and watch it go, and a second crew works on the car next door.

Only one car has a crew at a time, and it vanishes at release (src/render/PitCrew.ts:311-337). Fade it over 3 s and add static crews for nearby AI cars.

### [x] PIT-26. Plan

> **Done.** A missed lap makes a new plan.

Miss the planned lap and the cue disappears, with no new plan (src/ui/Hud.ts 4021-4033).

### [x] PIT-27. Waving off in the lane

> **Done.** Waving it off in the lane drives through.

L or STAY OUT while already in the lane says "Stay out", but `pitDecisionPending` reopens the sheet and the car is still serviced . Honour it as a drive-through, or disable the button.

### [x] PIT-28. No double stacking

> **Done.** The second car of a team waits its turn.

Each car has its own box. Three team-mate pairs were in the lane together at Silverstone and nobody waited. Optional: one box per team with a queue.

Already known: the pit entry can never close (QA_FINDINGS A7).

---

## Driving, controls, physics and the other drivers

### [x] DRV-1. Race position is wrong on the opening lap: P20 shows as P1 at turn one

> **Done.** Places count from the grid.

- **What the player sees.** Started last at Monza with throttle held. The tower said P1 while the real leader was 65 m ahead. The same false P1 appeared at Bahrain and Spa. In an AI-only Monza race, 12 of 20 shown positions differed from road order at t=40 s. It mostly settled after lap 1.
- **Why it happens.** Every car starts with `totalDistance = 0` whatever its slot (src/race/RaceEngine.ts ~1058-1066; `placeOnTrack` sets `lastS`, src/race/CarEntry.ts:677). `ordersBefore` (RaceEngine.ts:2604) ranks on that distance, so the back row gets 72 m of free credit. Gaps (2526, 2543) are wrong by the same amount, all race. The give-position-back check (3106-3110) and the safety-car passing check (RaceControlManager.ts:2054) use it too.
- **Do this.** After placing each car, set `totalDistance = -(12 + row * GRID_ROW_SPACING_M)`, then `gridDistance = totalDistance`. Check that the first line crossing still counts as before (CarEntry.ts:767).
- **It is right when.** Every 0.5 s of lap 1 at five circuits, tower order must equal order by lap and `s`.

### [x] DRV-2. Automatic braking and steering are hard to find and turn off

> **Done.** Settings opens on "Driving help" with a switch for each: braking, steering, pit stops, traction, anti-lock and spin protection. The pause menu has the three quick choices.

- Default is Rookie: road-following steering, braking net, traction, ABS, stability (src/physics/DriverAids.ts:62-80).
- Today's way out: Settings > Driving > Driving aids > Racer (no auto-brake, some steering help) or Pro (none). The committed settings screen only offers the three presets (src/main.ts:2866-2878).
- Uncommitted work is adding per-aid overrides (`resolveAids`, `aidOverrides`). When I checked, it had no settings screen or `applyAids` wiring.
- Still automatic even on Pro:
  - safety car/VSC limiter plus brake: `neutralisationAssist = true`, RaceEngine.ts:592, applied ~3146-3217
  - pit-entry braking and limiter: ~3255-3306
- `brakeIntervention` is written (DriverAids.ts:174) but nothing in src reads it, so the player is never told an aid is braking.
- "Speed-sensitive steering" does nothing unless the steering aid is 0 (main.ts:4636-4637).
- **Do this.**
  - Separate switches: steering off/help/follow road; braking off/safety net/full; traction; ABS; stability; pit entry; safety-car speed. Show "Custom" when they differ from a preset.
  - Put the same panel in the pause menu, and ask once before the first race.
  - Show a small HUD chip (AUTO BRAKE, STEER HELP, SC LIMIT) while an aid acts.
  - Grey out speed-sensitive steering when it has no effect.
- **It is right when.** With everything off, `appliedControls` equals raw input for a whole lap, including pit entry and safety car.

### [x] DRV-3. The in-car wheel and front tyres do not show the real steering

> **Done.** Wheel and front tyres turn by the true angle.

- **What the player sees.** On Rookie with no key pressed, the wheel stays dead straight while the car turns. At Silverstone the front wheels were really at 5.3 degrees at 198 km/h and the drawn wheel was at 0. On full key at 300 km/h the opposite happens: 24 degrees of tyre and 72 degrees of rim are drawn when the car uses about 4.5. AI cars over-rotate too.
- **Why it happens.** Src/render/Renderer.ts:2381 uses `appliedControls.steer * maxSteerRad`. The real angle is `physics.steerAngleRad` (src/physics/VehiclePhysics.ts:1088). The rim multiplies by `RACK_RATIO = 3` (src/render/CockpitMesh.ts:283, 1458), so it can never pass 72 degrees.
- **Do this.** Drive tyres and rim from `-p.steerAngleRad`, interpolated between physics steps with about 40 ms smoothing. Use about 7:1 for the rim, so a hairpin is 150-170 degrees and 300 km/h is about 30. Check hands and arms at 170 degrees.
- **It is right when.** Hands-off Rookie lap; rim angle must track yaw rate with the right sign, and show opposite lock in a slide.

### [x] DRV-4. Car body leans and pitches the wrong way and pushes tyres into the road

> **Done.** The body leans the right way on wheels that stay flat.

- **What the player sees.** The nose rises under braking and dips under power, and the car leans into corners like a motorbike. This is probably part of "wheels in the ground".
- **Measured.** braking at 4 g puts the front axle 86 mm up and the rear axle 86 mm down. A 3 g left turn puts the inside at 0.8 m from centre 38 mm down.
- **Why it happens.** Both signs are reversed in src/render/CarAttitude.ts:69-76, and the angle is applied to the whole car, wheels included (Renderer.ts:2301-2302). `groundLift` is only used for retired cars (2303). The camera copies the same error (src/render/CameraDirector.ts:455-456).
- **Do this.** Flip both signs. Lean only the body and leave the four wheels on the road plane. Limit to about 1 degree roll and 0.7 degree pitch. Have the camera call the shared functions.
- **It is right when.** Nose down on braking, outside down in corners, no tyre contact point more than 5 mm below the road on every circuit.

### [x] DRV-5. Rolling forward after reverse leaves the car in gear -1

> **Done.** First gear, as soon as it rolls forward.

- After 2 s of reverse and then throttle, it stayed in -1 for 4.5 s up to 109 km/h on the limiter, then went 0, 1, 2. By code the HUD prints "-1" and "0" (src/ui/Hud.ts:1192).
- **Why it happens.** VehiclePhysics.ts:1185 sets -1 and nothing resets it. `updateGearbox` (1491) only steps up by one near the limiter.
- **Do this.** Set gear to 1 when reverse ends. Clamp forward gears to 1-8.
- **It is right when.** Reverse then throttle; gear is 1 on the first forward step.

### [x] DRV-6. A flying lap in progress is lost when the qualifying clock hits zero

> **Done.** A lap you are on when the clock runs out counts.

- **Why it happens.** `checkSessionEnd`, RaceEngine.ts:4764, finishes the session as soon as `time >= durationS`.
- **Do this.** Add a chequered phase. Close the pit exit at zero, let every lap already started finish, end when all cars are done, and show "FINAL LAP".
- **It is right when.** Cross the line with 2 s left; the lap counts.

### [x] DRV-7. AI mistakes last 8 ms, so nobody sees one

> **Done.** A mistake is a missed braking point you can see and use. `probe:opponents` counts them.

- src/ai/AIVehicleController.ts:2145-2149 adds a little brake for one physics step, and controls are rebuilt on the next. The difficulty screen promises mistakes "you can use" (main.ts ~2851).
- **Do this.** Timed mistakes: brake 5-15 m late, lock-up for 0.3-0.8 s, run 1-3 m wide, slow exit. Raise the odds with a car within 0.7 s, worn tyres, rain and low consistency.
- **It is right when.** Log mistakes. Target per driver per race: about 3 easy, 1.5 medium, 0.5 hard.

### [x] DRV-8. The spin from contact depends on compass direction, not where you were hit

> **Done.** The spin depends on where you were hit.

- RaceEngine.ts:4138-4139 uses the world-space X of the contact normal. The same tap spins you differently on different parts of the track.
- **Do this.** Compute torque from the contact point relative to each car's centre, divide by yaw inertia, add sideways friction, and refresh local velocity afterwards.
- **It is right when.** The same hit at four headings gives identical results in the car's own frame.

### [x] DRV-9. Throttle plus the braking net drives into the pack at turn one

> **Done.** Automatic braking sees the car in front. `probe:firstcorner`.

- In both starts I traced (Monza, Bahrain) the Rookie car hit someone in the first braking zone. It also made contact in my Silverstone run.
- **Why it happens.** `brakingNeed` is given only the track and position, not other cars (DriverAids.ts, braking aid block, ~line 190).
- **Do this.** On Rookie, include the gap and closing speed of the car ahead in our lane, or show a clear "CAR AHEAD" warning.
- **It is right when.** 20 hands-off starts with no rear-end contact above 5 m/s.

### [x] DRV-10. What you drive on does not match what you see, and gravel barely slows you

> **Done.** You drive on what you see, and gravel stops you.

- One point under the car picks the surface (RaceEngine.ts:2133-2158), so two wheels on grass do nothing.
- Bands are fixed everywhere: run-off to 5 m, grass to 12 m, then gravel. The mesh draws 9 m of run-off, or 2.2 m on street circuits (src/render/TrackMesh.ts:143-145). Painted tarmac 5-9 m out therefore grips like grass.
- Gravel coasting: 180 to 164 km/h in 1 s, against 171 on asphalt.
- **Do this.** One shared surface map for mesh and physics, sampled at each wheel. Gravel drag around 1 g. Pull the car sideways when only one side is off.
- **It is right when.** Per-wheel surface matches the drawn material at 500 points per circuit.

### [x] DRV-11. Slipstream and dirty air only exist within 30 m

> **Done.** The tow reaches much further back and fades with distance.

- RaceEngine.ts:437, 1686, 1704. That is 0.36 s at 300 km/h, so a car 0.5-1 s behind gets no tow and no dirty air.
- **Do this.** Tow fades out by about 100 m; dirty air is strongest under 0.5 s and gone by about 1.5 s; show a small "TOW" cue.
- **It is right when.** Speed gain on a 1 km straight at 0.3, 0.6 and 1.0 s gaps.

### [x] DRV-12. DRS never opens on a clean qualifying lap, and the rules mix two eras

> **Done.** It opens in its zones on a clean lap, and one set of rules decides.

- RaceEngine.ts:2732-2734 always requires a car within 1 s, qualifying included.
- Renderer comments say the 2026 car has active aero and no DRS, but the HUD and wheel say DRS. ERS is 120 kW and 4 MJ, the older rules (src/physics/VehicleSpec.ts:111, 326).
- **Do this.** At minimum, free use in zones in practice and qualifying. Better: straight-line mode for everyone in zones, plus an extra-energy Overtake button when within 1 s, renamed everywhere.
- **It is right when.** Solo lap opens in every zone; race use follows the chosen rule.

### [x] DRV-13. Race starts have no skill in them

> **Done.** Every driver has their own reaction and their own launch, and so do you.

- All 20 cars launched within 0.025 s. The player can hold full throttle before lights-out with no penalty (`holdOnGrid`, RaceEngine.ts:1646). There is no reaction or jump-start code.
- **Do this.**
  - AI reactions of 0.18-0.35 s by driver.
  - Movement before lights-out gives a 5 or 10 s penalty.
  - Launch grip depends on throttle position.
  - Show reaction time.
  - Stagger the grid: both cars in a row are level (~1058-1062), but real slots are 8 m apart.
- **It is right when.** Launch spread above 0.12 s; early move is penalised.

### [x] DRV-14. The AI only starts a pass in passing or DRS zones

> **Done.** They set passes up and finish them anywhere there is room.

- AIVehicleController.ts:1182. Elsewhere a slow or damaged car can hold up the whole field.
- **Do this.** Allow a pass anywhere there is room when closing speed is above about 8 m/s or the car ahead is damaged or limping.
- **It is right when.** Player at 60% pace; ten cars get by within a lap without contact.

### [x] DRV-15. Kerb and lock-up vibration is mostly cancelled

> **Done.** Kerbs and locked tyres shake the pad.

- Kerb target is 0.85; measured mean 0.17, peak 0.34. It feeds gamepad rumble and camera shake.
- **Why it happens.** VehiclePhysics.ts:1484 multiplies the stored value by the oscillation every step.
- **Do this.** Store the envelope, and apply the oscillation only to the output.
- **It is right when.** On a kerb the envelope exceeds 0.8 within 0.2 s.

### [x] DRV-16. Flat spots heal by themselves in about 9 s

> **Done.** A flat spot stays until the tyre is changed.

- src/physics/TireModel.ts:383 restores `surface` at 0.035/s. Tyres are per axle, so there is no left/right wear.
- **Do this.** Keep a permanent flat-spot value until tyres are changed, with vibration that rises with speed and a small grip loss. Later, model four tyres.
- **It is right when.** One 0.5 s lock-up at 200 km/h still vibrates three laps later.

### [x] DRV-17. Many retired cars standing on the road can be driven through

> **Done.** A stopped car is solid.

- `isSolidWreck`, RaceEngine.ts:4038. The code notes this as a compromise.
- **Do this.** Keep wrecks solid until recovered, since the AI already routes round stopped cars, or push them to the verge.
- **It is right when.** Ten-race run, no pile-up cascade, no ghost pass-through.

### [x] DRV-18. Missing driver controls

> **Done.** Hold V to look back. Brake balance, the battery, hold-to-overtake and the rest are on keys and on the pad, and the controls page lists them. There is no rewind.

- No look-back button, no brake-bias or differential change while driving (setup screen only), no hold-to-overtake. ERS is one cycling key (src/input/InputController.ts:729).
- Gamepad has no binding for reset car, racing line, help or automatic gearbox. One paddle press switches a pad player to manual with no pad way back.
- There is no rewind feature, but did not search exhaustively.
- **Do this.** Add these actions to keyboard and pad binding tables and the controls help. Look-back while held; bias in 0.5% steps shown on the wheel.
- **It is right when.** Every action is bindable on each device.

### [x] DRV-19. The wheel display lacks what drivers use

> **Done.** The screen on the wheel has the battery mode, the lap against your best, tyres, brake balance, fuel, place and lap, with flags, the safety car and the pit limiter across the bottom.

- CockpitMesh.ts:878 onwards shows only shift lights, gear, speed, battery and DRS.
- **Do this.** Add ERS mode, lap delta, position, lap, tyre temperatures, brake bias, fuel delta, and full-screen flag, safety car and pit-limiter states. Flash the lights at the limiter, as the HUD does.
- **It is right when.** Each field equals the HUD value.

### [x] DRV-20. No real force feedback on wheels

> **Done.** The page says what a browser can and cannot do to a wheel, and no longer lists a clutch nothing uses.

- Only dual-motor rumble is sent (`rumble()`, src/input/GamepadManager.ts). Clutch can be bound and calibrated but driving never reads it. There is no rotation-range setting.
- **Do this.** Say so in Settings and remove clutch, or use it for starts. Add rotation range (180-900 degrees), deadzone and linearity. Investigate WebHID force feedback separately.

### [x] DRV-21. Touch pedals are all-or-nothing, and tilt may use the wrong axis

> **Done.** Tilt goes by which way is up on the screen, so it works held either way round. Sliding a thumb down lets a pedal off by degrees. Checked by `probe:phone`, not on a real phone.

- `touchThrottle = 1` (InputController.ts:870) although the comment promises partial throttle. Tilt reads `gamma` (648-654); in landscape, left/right roll should be `beta`.
- **Do this.** Pedal value from finger height; choose the axis from screen orientation and invert for the opposite landscape.
- **It is right when.** On a real phone in both landscape directions.

### [x] DRV-22. Battery only charges under braking

> **Done.** Lifting off charges it, and Harvest charges it flat out too.

- VehiclePhysics.ts ~1205-1227. Harvest mode on a straight only cuts power.
- **Do this.** Charge on lift-off and part throttle, more in Harvest, with a charging indicator.
- **It is right when.** A lift-and-coast lap ends with more battery.

### [x] DRV-23. Wheels never lock, spin up or roll backwards on screen

> **Done.** Each wheel turns at its own rate: they lock, spin and roll backwards.


### [x] DRV-24. Number-key gear change is undone at exactly 30 fps

> **Done.** The gear you pick stays picked.


### [x] DRV-25. Only three AI levels

> **Done.** There are more levels, and they change how the others race and not only how fast they are.

(pace 0.945, 0.976, 1.0; AIVehicleController.ts:365-377). Fix: a 0-110 slider and an optional suggestion after each race.

### [x] DRV-26. Ignoring blue flags costs the player nothing

> **Done.** Ignoring them brings a warning, then a penalty.

(RaceControlManager.ts ~2690-2720), and AI cars pull far off line even mid-corner (AIVehicleController.ts:1102). Fix: warning, then 5 s penalty after three ignored marshal posts; AI yields on straights.

### [x] DRV-27. Auto-rescue is free

> **Done.** You wait for a gap in the traffic, and a timed lap stops counting.

1.8 s of throttle with under 4 m moved teleports you back at speed (RaceEngine.ts:544-546, 4473). By code it can also fire behind a stationary queue. Fix: ignore when a car is directly ahead, hold until traffic clears, show a message.

---

## Career, story, My Team and the people

### [x] CAR-1. Reloading makes every race come out the same

> **Done.** A race is different every time, and the same again only when it is meant to be.

- **What the player sees.** Play one round per visit and the same drivers win and retire each time. Six simulated rounds with a reload before each gave the same top 3, the same two retirements and the same P6 every time. Without reloads, all six differed.
- **Why it happens.** `Career.ts:142-147` restarts `rng` and `factoryRng` from the seed on every load and never saves their position. The other two championships, events and upgrade quality checks use the same streams.
- **Do this.** Derive a fresh stream per use from `hash(seed, year, round, tier, purpose)`, or save the stream state in `CareerState`.
- **It is right when.** Simulate a season with and without a save/load between rounds. Results must match each other and vary by round.

### [x] CAR-2. My Team's engine choice is fake: every supplier is locked

> **Done.** Suppliers have a price and a term, and can be changed.

- **What the player sees.** All five rows say LOCKED on the founding screen, then you get Mercedes, the most expensive unit.
- **Why it happens.** Founding reputation is 20 (`Career.ts:402`, `TeamCreate.ts:~73`), but the lowest `minReputation` is 30 (`powerUnits.ts`). The fallback is `POWER_UNITS[0]`. `createMyTeam` never checks it.
- **Do this.** Drop two suppliers to 15-20, make `createMyTeam` reject unavailable units, and remove the silent fallback.
- **It is right when.** At least two offers are available at reputation 20.

### [x] CAR-3. You can buy Verstappen for one salary and his points still go to Red Bull

> **Done.** A signing costs what it should, and the points follow the driver.

- After round 3, `signTeammate` accepted him. Red Bull dropped to 1 car and the field to 23. He scored 17 points over four rounds; my constructor total stayed 0.
- **Why it happens.** `Career.ts:1766-1811` checks only cash. It ignores the displayed buyout, contract, reputation and willingness, and never refills the rival's seat. An existing standings entry keeps its old `teamId`, which `Season.ts:~194` credits.
- **Do this.** Charge the buyout, pro-rate the salary, and add an acceptance rule (team rank, reputation, contract). Credit constructor points by the driver's team at that round, and refill the seat from reserves or F2.
- **It is right when.** Repeat the script. Expect 24 cars and points under `myteam`.

### [x] CAR-4. My Team's economy is a trap

> **Done.** A team can live on its results. One bailout.

- Four simulated seasons per strategy, seed 4242, always commissioning whatever was affordable:

| Strategy | Projects Y1/Y2/Y3/Y4 | Bank after each winter |
|---|---|---|
| None | 0/0/0/0 | about $70M, flat |
| Refinement | 16/6/0/1 | -$15M, -$41M, -$37M, -$40M |
| Development | 6/2/1/0 | -$10M, -$32M, -$39M, -$38M |
| Concept | 3/1/0/0 | -$10M, -$33M, -$31M, -$30M |

- The car peaked at 10th of 12 on a rough pace score, then fell back to last.
- **Limit:** the player's results were simulated too. Someone driving well earns more prize money.
- **Why it happens.** Fixed costs of about $76M a year roughly equal a last-place team's whole income. Negative cash has no consequence (`Career.ts:1311-1328`; only red text at `TeamHQ.ts:154`).
- **Do this.** Add season objectives with sponsor bonuses, raise the backmarker's income by $25-35M or cut fixed costs, and add a board or loan ultimatum when cash is negative.
- **It is right when.** A competent simulated owner should reach midfield by season 3-4 without going broke.

### [x] CAR-5. A champion can never leave the worst team

> **Done.** Every team that wants you makes an offer, and you choose.

- Three seeds, with the player forced to win every race: F3's worst team, then F2's worst, then Cadillac. Three straight F1 titles later, still Cadillac, with 0 contract years left and no offers.
- **Why it happens.** **
  - The team changes only on promotion (`Career.ts:768-812`).
  - `fillSeats` runs first, so only the weakest seat is left (`Career.ts:815-839`).
- The screens promise otherwise: `main.ts:2144`, `main.ts:2225-2227`, `DriverDetails.ts:202-203`.
- **Do this.** Add an off-season offers step before `fillSeats`. Give 1-4 offers based on championship position, rating against `retainRtg`/`targetRtg`, and reputation, with salary, length and a target. An expired contract must force a choice.
- **It is right when.** An F2 champion should get at least one midfield F1 offer.

### [x] CAR-6. Winning does not raise reputation or fans

> **Done.** Slowly, so it means something years later.

- Reputation stayed at 46 through three F1 titles. In My Team it stayed at 20 for four seasons, so better engines never unlock through results.
- **Do this.** In `recordPlayerRound`, move reputation, fans and pressure by result against expectation, with a title bonus.

### [x] CAR-7. The hub's main button silently deletes your qualifying result

> **Done.** It asks first, and going on with the weekend is the button.

- "Race Weekend" (`main.ts:2312`) resets a saved weekend with no warning, while Resume is a faint secondary button (`main.ts:2279`). "Practice Only" and "Simulate Race" also discard it (`main.ts:2295-2310`).
- **Do this.** Make Resume the primary button when a weekend is saved, and confirm before discarding.

### [x] CAR-8. Quitting wipes the whole weekend; reloading or restarting gives free retries

> **Done.** Your place is stored every lap. After a reload you are told where you were and can go out again, which uses one restart, or have the rest worked out.

- `abandonSession` (`main.ts:5317-5337`) forgets the weekend, qualifying included. The menu warns "no points, no result", but no round is recorded, so you just run it again.
- Reloading mid-race restarts from the lights. Pause > Restart is unlimited in career (`main.ts:4800`).
- **Do this.** Offer "save and leave" (back to the start of this session) or "retire" (records a DNF). Add a limited-restarts career option and a lap-by-lap race checkpoint.

### [x] CAR-9. Decisions that lead nowhere

> **Done.** The teammate and the engine can be kept on, with the length and the price on the button.

- "Re-sign your teammate" opens a market that says "Already in your second car" (`Newsroom.ts:555-565`, `DriverMarketScreen.ts:242`). "Your engine deal is up" leads to "Already your supplier" (`Career.ts:1726`).
- Nothing happens at expiry. In a test run the teammate was replaced without asking after year 2, because `fillSeats` includes your team (`Season.ts:412-418`).
- **Do this.** Add renew actions with price and length, and never auto-fill the player's seat without a prompt.

### [x] CAR-10. Event choices that do nothing

> **Done.** The old choices are gone. Every scene in the story does what it says, and `probe:story` fails on one that does not.

- `Events.ts:155-238` ignores `promoteToF1`, `teamTrust`, `hireStaff` and `carDevelopment`. The F2 choice "Take it… Promotion to F1 next season" does nothing.
- Morale changes update a copy the factory never reads.
- **Do this.** Implement each one, and fail a test on any consequence key without a handler.

### [x] CAR-11. Events arrive at the wrong time

> **Done.** Scenes know whether they come before or after a race, and the answer shows on the page.

- "Box now, commit to the slick" and "hold position" appear after the race (`main.ts:~6190`), and replies use a browser `alert()` (`main.ts:6221`).
- **Do this.** Tag events pre-race, in-race radio or post-race. Show results in the page.

### [x] CAR-12. Driver ratings do not affect the car you drive, and tyre management affects no car's wear

> **Done.** A driver's tyre care sets how fast their tyres wear, in a driven race and a skipped one, and the predicted stint uses the same sum.

- `tyreAbuse` is calculated at `AIVehicleController.ts:446` and never read. Tyre management only changes the predicted stint length (`Strategy.ts:76`).
- Preparation says training gives "Longer stints" (`Preparation.ts:42`) and that every option "moves a number the car uses". For a human driver, training makes the strategy screen promise tyre life the car does not have.
- **Do this.** Apply `tyreAbuse` to wear for AI cars and a small ±3-5% version to the player's car, or say clearly that ratings only affect simulated races.

### [x] CAR-13. "Simulator" preparation does nothing

> **Done.** A simulator day gives grip at that circuit for the weekend, and the screen prints how much time it is worth there.

- It sets `simulatorPrepared` (`Career.ts:926-928`), which nothing reads.
- In a driver career, media, factory and sponsor days have no useful effect either.
- **Do this.** Simulator gives a better baseline setup and a corner-by-corner target for that circuit.

### [x] CAR-14. Perks and accolades are display only

> **Done.** Replaced by three that work: less pressure after a bad race, less trust lost for a missed target, and an extra preparation slot.

- "2 Simultaneous Upgrades" and "R&D Rush" (`DriverRatings.ts:786-794`) are only drawn. One project per department is still enforced (`Career.ts:1470`).

### [x] CAR-15. Press conferences repeat and mostly change nothing

> **Done.** Fifty-three questions that know what happened in the race, and each answer says what it changes.

- The same scripted questions every race (`main.ts:6013-6105`), including a hard-coded "second wet race the championship has had" (line 6085) and "You led that from the front" for any win.
- **Do this.** A pool of 40+ questions with conditions (pole, first win, crash, teammate, rival, streak), with effects routed to values that matter.

### [x] CAR-16. Rules that differ from real F1

> **Done.** Cuts, the fastest-lap point, locked setups, sprints and engine penalties are in. Licence points are not.

- **Qualifying cuts:** fixed at 15 and 10 (`WeekendFormat.ts:33-34`) for a 22 or 24-car field. 22 cars should be 16 then 10.
- **Fastest-lap point:** still awarded in F1 (`World.ts:124`), though abolished from 2025. It also goes to the driver but not the constructor (`Season.ts:191-194`).
- **Parc ferme:** none. Full setup is editable between qualifying and the race (`main.ts:3958`, `4036`).
- **Penalties:** no grid penalties, licence points or engine allocation anywhere.
- **Sprints:** none in the career. F2/F3 use the F1 format instead of one qualifying, a reversed-grid sprint and a feature race (`main.ts:3407-3429`).
- **Pole and fastest-lap records:** lost if the driver retires (`Season.ts:176-191`). A simulated race credits the winner with pole (`main.ts:4521`).
- **Short races:** a 1-lap custom race pays full points (`WeekendFormat.ts:133-135`).
- **Fix order:** cuts, fastest lap, parc ferme (front wing only), sprint weekends, then grid penalties.

### [x] CAR-17. "Start from the championship order" is not true

> **Done.** It is now the championship order, or the pace of the teams before the first race.

- The text (`main.ts:3542`) does not match `fieldFor` (`main.ts:4094-4122`), which uses team list order. The championship leader can start last.
- **Do this.** Sort by `sortedStandings`, using team pace for round 1.

### [x] CAR-18. Losing a save is silent

> **Done.** Older good copies are kept and opened by themselves, "Not saved" is said out loud, and a career can be saved to a file, opened from one, or deleted.

- `saveCareer` returns false when storage is full, and every caller ignores it.
- There is one copy and no backup. `exportSave`/`importSave` (`SaveManager.ts:355-363`) have no button, and `removeCareer` (`ProfileStore.ts:388`) has none either.
- **Do this.** Keep the last two good copies, show a "Not saved" banner, and add export, import and delete-career buttons.

### [x] CAR-19. Key screens are missing or wrong

> **Done.** Both tables, the team's year in full, and a season page that knows whether you won. A career that is over stays over.

- There is no constructors' table (`main.ts:2315-2369`), though prize money depends on it.
- The team's year-end report (prize, cap audit, fines) is calculated and never shown (`main.ts:5703-5706`).
- An F1 champion reads "The top two moved up. You did not…" (`main.ts:5733`).
- History shows your new team for the season you just finished at the old one [RAN] (`Career.ts:696-718`).
- "Career over" can be bypassed with Back or a reload.

### [x] CAR-20. Upgrade types are unbalanced

> **Done.** Each upgrade is worth its money somewhere.

- At aero level 2, gain per $M is 0.00114 for Refinement, 0.00106 for Development and 0.00102 for Concept. Refinement also has the lowest risk (3% against 17%) and finishes in 2 rounds instead of 8. Unfinished work is wiped at season end (`Career.ts:1924`).
- **Do this.** Raise the Concept gain to about 0.045, make repeated refinements in one area give less, and carry unfinished work over at 60%.

### [x] CAR-21. Two different race simulators

> **Done.** Skipping a race now ends with the same podium, press and paddock as driving it. The instant result and the skipped race are still worked out in two ways.

- "Simulate Race" uses a scoring formula. Skipping from the briefing runs the full race engine, but then skips the podium, press, ratings and event screens (`main.ts:4506-4542`).
- **Do this.** Use one path and show the same screens.

### [x] CAR-22. Default weekend is far too long

> **Done.** A new career starts on a short weekend with one practice, and practice has three jobs that pay for the weekend.

- Three practices, full qualifying and 100% distance for a new F3 rookie (`WeekendFormat.ts:122-129`), and practice gives no reward.
- **Do this.** Ask at career start (Quick / Medium / Full) and default to 25% distance with one practice. Add practice programmes (track learning, tyre, qualifying pace) that pay development and setup knowledge.

### [x] CAR-23. Duplicate race numbers

> **Done.** One number, one driver.

- My Team grids had 2 duplicates after season 1 and 5 by season 4. Rookies get `40+(index%55)` (`Season.ts:471`), which can match yours. One rookie surname is Cyrillic, "Варга" (`Season.ts:429`).

### [x] CAR-24. Rivalries fade out after F3

> **Done.** Every season has a rival, picked from who you race.

- They are seeded only at creation (`Career.ts:964-984`). Declaring one changes only a label.

### [x] CAR-25. Random traits that do not belong together

> **Done.** Gone with the drawn faces. Drivers wear a helmet; everybody else was made one by one.

- `Look.ts:397-406` picks skin, hair colour and hair style independently and evenly. About half of the darkest-skinned drivers therefore get auburn, ginger, sand or blond hair. This applies to real names too: `presser-after.png` shows Norris with dark skin and long straight blond hair.
- `spread()` (`Look.ts:297`) deliberately favours extreme head shapes.
- **Do this.** **
  - Pick skin and hair from about 12 authored, believable pairs.
  - Cut driver hairstyles to short ones, with long as rare.
  - Use `centred()` for head shape.
  - Show real drivers helmet-on by default, or give them hand-authored looks in `src/data/roster/`. Drawing real people's likenesses is a decision for the owner.

### [x] CAR-26. Bug: every "stubble" driver gets a solid moustache

> **Done.** Gone with the drawn faces.

- `Face.ts:638` replaces `'0.92'`, but the moustache uses `opacity="0.86"` (line 621), so the fade never happens. One in five drivers is affected.
- **Do this.** Pass opacity as a parameter.

### [x] CAR-27. Doll-like faces and bodies

> **Done.** See ASK-1.

- **Eyes:** every iris is the same brown. The "white" is skin-coloured at 62% (`Face.ts:563-568`), so eyes look dull.
- **Mouth:** one brown line, with no lips and no expressions. Race winners frown on the podium.
- **Hair:** a flat cap with a hard edge that reads as a helmet.
- **Body:** driver shoulders are about 2.0-2.2 head-widths (`Body.ts:~433`); real ones are nearer 2.6-3. Hands are mitten shapes, and limbs are two flat tones.
- **Quick fix:** shoulders to 2.6-2.9; hands about 15% smaller with finger lines; off-white eyes, 5 iris colours and a lower lid; shaped lips; hair strands and a soft hairline; a `mood` option (neutral, smile, joy).
- **Proper fix:** this drawing style will always look like an illustration. For "real humans", use a pre-rendered portrait set (about 40-60 fictional faces, several expressions, small WebP files) or one good 3D head baked to images. Keep SVG for tiny icons.
- **It is right when.** Make a 40-driver contact sheet and review it by eye. The existing `probe:people` checks geometry and difference, not looks.

### [x] CAR-28. My Team is all plates and text

> **Done.** See ASK-10.

- Team HQ stacks decisions, a 38px logo, a cap bar, factory plates, ledger and news (`TeamHQ.ts:79-92`). It has no car, garage, teammate or principal.
- Team creation squeezes name, paint, a five-column engine table, a driver table and money into a 380px column (`myteam.css:147`).
- **Do this.** **
  - **HQ:** car in your livery in a garage at the top, both driver portraits, one large "next decision", then tabs for Factory / Drivers / Money / News. Show the car's rank against rivals in aero, chassis and power.
  - **Creation:** four steps (Identity, Livery, Engine, Driver) with the car always visible and a fixed "money left" bar.

---

## Menus and the screen while you drive

### [x] UI-1. Pause menu can't be operated by keyboard

> **Done.** Keys go to the pause menu while it is open. Resume is selected when it opens and the arrows move through it.

- **What the player sees.** Tabs to "Resume", presses Enter or Space, nothing happens.
- **Why it happens.** On pause `screen` stays `'racing'`, so `input.enabled` stays true (main.ts:613). `onKeyDown` calls `preventDefault()` for `' '` and `'enter'` (InputController.ts:551, `GAME_KEYS` 1178-1183), which cancels the button click. PauseMenu.ts never sets focus.
- **Do this.** Add an `input.menuMode` flag, set in `setPaused`, in which only P/Escape are handled and nothing is prevented. Focus Resume on open, and trap focus.
- The retirement buttons (main.ts:4983, 5226) are also shown while `screen === 'racing'`, so they probably fail the same way.

### [x] UI-2. Opening Controller setup from a paused race loses the race

> **Done.** Settings remembers where it was opened from.

- **What the player sees.** Pause → Settings → Controls → Controller setup → Done → Done lands on the hub or main menu.
- **Why it happens.** `showControllerSetup()` returns with `this.showSettings()` and no `back` (main.ts:3337, 3347). `onDevicesChanged` (479) and `onQualityChange` (411) drop it too, so plugging in a pad while in Settings does the same.
- **Do this.** Store `this.settingsBack` as a field, and clear it only when the player leaves Settings.

### [x] UI-3. No gamepad navigation in any menu

> **Done.** Arrow keys, D-pad or stick, on every screen. A presses, B goes back, the shoulder buttons change tab.

- **Why it happens.** The loop only calls `input.update` while racing (main.ts:6249-6265). The only pad handling outside it is on the Controller page and the intro skip.
- **Do this.** A `MenuNav` module that polls pads whenever `!racing || paused`. D-pad/stick moves spatial focus over `button, input, select, [tabindex]`; A clicks, B presses `.navback`, LB/RB change tabs.

### [x] UI-4. Can't find how to turn off automatic braking/steering

> **Done.** See DRV-2.

- **What the player sees.** One control, "Driving aids: Rookie / Racer / Pro".
- **Why it happens.** The preset bundles five aids (DriverAids.ts:56-78). Braking and road-following steering are only mentioned in the selected preset's 11.5px note (main.ts:2863-2876). Default is `rookie` (SaveManager.ts:149), with `braking: 1` and `steering: 2`.
- **Do this.**
  - Keep the presets as "Quick choice" and add a `custom` id.
  - Under it add five plain controls: **Steering help** (Off / Light / Follows the road), **Automatic braking** (Off / Emergency only / Brakes for corners), **Traction control** (Off / Light / Full), **Anti-lock brakes** (On/Off), **Stability** (On/Off).
  - Store a `DriverAids` object. `applyAids` (4630-4638) already accepts one.
  - Show a small "AUTO BRAKE" lamp on the HUD while it acts, and rename the tab "Assists".

### [x] UI-5. ERS label is unreadable jargon

> **Done.** "Battery", and four plain words for what it is doing.

- **What the player sees.** "ERS (P)", "ERS (H)".
- **Why it happens.** Hud.ts:1229-1230 prints one letter. "(B)" even matches the brake key. "ERS" is repeated beside the bar (612). No definition of ERS or DRS exists anywhere in the UI.
- **Do this.**
  - Badge reads `BATTERY · BALANCED` and `72%`, with a keycap for the live binding (E or the pad button).
  - Mode names: Charge, Balanced, Attack, Full power.
  - On change, show for 2 s, e.g. "Attack: more power, drains the battery".
  - Remove the duplicate label. Add a "What the display means" page to Settings and Pause.

### [x] UI-6. Pit instructions never say which key

> **Done.** See PIT-8.

- **What the player sees.** "PRESS PIT". On keyboard the key is L, and the PIT button (Hud.ts:686) shows no key.
- **Why it happens.** `pitCueText` (4313-4315) and `pitCall` (4144, 4148) are hard-coded.
- **Do this.** Pass the binding from `pitBindingHints` (InputController.ts:1200): "PRESS L TO PIT", the bound pad button, or "TAP PIT". Put the keycap on the button.
- The chip is also hidden on landscape phones (styles.css:2887).

### [x] UI-7. Pit sheet text is 7-10px, and CONFIRM does nothing

> **Done.** Readable, and it folds up when you confirm.

- **Why it happens.**
  - `.pitchip-name` 7.5px, used 7px, wing label and hints 8px, STAY OUT 8.5px in ink-3, CONFIRM 9px (styles.css:5541-5730).
  - `confirm()` only plays an animation (PitStopPrompt.ts:170-183).
  - STAY OUT and CONFIRM are `div`s.
- **Do this.** Minimum 12px, 44px targets, real buttons. After confirm, collapse to one line: "Box this lap: HARD, new wing".

### [x] UI-8. An "on" setting can be invisible

> **Done.** Controls no longer use the helmet colour.

- **Why it happens.** Every toggle, slider and selected choice uses `--me`, the helmet colour (frontend.css:884-885, 918-923, 958-970). Jet is 1.04:1 and Midnight 1.17:1 on the panel. `defaultHelmet` picks any of 16 colours at random (Identity.ts:344), so 1 in 8 default helmets hits this. Signal red also reads as "stopped".
- **Do this.** In `applyIdentityColours`, derive `--me-ui` by lightening in OKLCH until it is ≥4.5:1. Use it for all controls, and add a non-colour cue (tick or knob position).

### [x] UI-9. Weekend, tyre and device choices are mouse/touch only

> **Done.** All of them can be reached and pressed without a mouse.

- **Why it happens.** Plain divs with a click listener, no `tabIndex` or role: `.card` at main.ts:3456, 3496, 3509, 3525, 3538; `.tyre-chip` at 3944; SetupScreen.ts:459; ControllerScreen.ts:349.
- **Do this.** The kit `ChoiceCard` (button, `aria-pressed`).

### [x] UI-10. Every settings change rebuilds the page: focus lost, fade-in replays, scroll jumps to top

> **Done.** Redrawing the page you are on keeps your place, the selected button, and does not slide in again.

- **Why it happens.** `repaint = () => this.showSettings(back)` clears `innerHTML`, and the `rise` animations (styles.css:3791-3795) run again. Session select does the same after each weekend card (3440-3445). Nothing in main.ts restores scroll or focus; only TeamHQ.ts:118-121 restores scroll.
- **Do this.** When the same screen repaints, save and restore `.page-body`/`.set-panel` scrollTop and the focused control's `data-key`, and add a `no-anim` class.

### [x] UI-11. Touch players have invisible DRS and ERS controls

> **Done.** Buttons you can see.

- **Why it happens.** `TOUCH_ZONES.drs` and `.ers` (InputController.ts:240-241) are live, but Hud.ts:725-731 draws only brake, throttle and reverse. A stray tap in the upper right silently changes ERS mode. The help card lists keyboard keys only (696-722), and Backspace rescue has no touch equivalent.
- **Do this.** Draw DRS and BATTERY pads at those zones, show device-specific help, and add "Put car back on track" to Pause.

### [x] UI-12. Controls card covers the start, every session

> **Done.** Shown the first time anybody drives. After that it is on H.

- **Why it happens.** Shown at session start (main.ts:4614-4616) for 6.5 s (6272), centred, z-index 7 above the lights at z-index 6. It is about 547px tall. In a 650px-high window it overlaps the lights. On a 390px-high phone it needs about 428px but gets 358px, and `pointer-events: none` prevents scrolling, so the last rows are cut.
- **Do this.** Show it once on a pre-race card with a "Got it" button. After that, use contextual hints. H reopens it.

### [x] UI-13. Low contrast everywhere `--ink-3` is used

> **Done.** Lighter panels, lighter secondary text.

| Where | Ratio |
|---|---|
| Panels | 3.18 |
| `--carbon-2` (table headers, 9px) | 2.96 |
| `--carbon-3` | 2.64 |
| Ghost buttons (styles.css:3918-3922), so "Car Setup" and "Standings" look disabled | 3.38 |
| Disabled buttons | 1.86 |
| White on purple/red sector boxes | 3.65 / 3.69 |

- **Do this.** The token change in (c). Ghost buttons use `--ink` with `--line-2`.

### [x] UI-14. HUD text is 7-11px with no size option

> **Done.** Bigger text, five sizes in Settings, and it grows with the screen by itself.

- **Why it happens.** Fixed px. Sector names 8.5 (1082) and 7 on phones (2656), damage 8.5 (2608), ERS label and DRS 10. Large screens only widen the tower (3208-3212). `user-scalable=no` in index.html blocks zoom.
- **Do this.** A `--hud-scale` variable and a Settings slider (80-160%), defaulting up with viewport height, with a 12px floor on desktop.

### [x] UI-15. "Start driving" does not start driving

> **Done.** It does.

It opens the main menu (main.ts:~1478-1484). Then "Start Career", the highlighted tile, asks for the same name and helmet again (1494-1590). Path to the first lap: titles → driver form → menu → career form → hub → briefing → grid.
- **Do this.** Rename it "Continue", or after a first run offer three cards: **Quick race (5 laps)**, **Learn the controls**, **Start a career**. Skip the career form when a profile exists, showing just "Sign as X" with an Edit link.

### [x] UI-16. No tutorial

> **Done.** Driving School: ten steps on the track, and each waits until you have done it.

Nothing teaches braking, DRS, battery or pitting.
- **Do this.** A guided one-lap practice with six prompts that each wait for the action, ending with a pit stop.

### [x] UI-17. Quick race: picking a circuit is at the bottom of a very long page

> **Done.** Circuits come first, sessions beside them.

Order is circuit, sessions, garage, five card grids of weekend options, then 11 circuits (main.ts:2492-2513).
- **Do this.** Circuit strip at the top, a "Race now" summary, and "Weekend options" collapsed. Those options duplicate Settings → Weekend.

### [x] UI-18. "Speed-sensitive steering" silently does nothing

> **Done.** It says "Only used when automatic steering is off".

unless aids are Pro (main.ts:4636-4637).
- **Do this.** Disable it with "Only used when steering help is off".

### [x] UI-19. Toggle is a 26px circle

> **Done.** Real switches.

Below a 44px target, no hover state, and clicking the label does nothing (frontend.css:864-886, frontendKit.ts:92-106).
- **Do this.** A 48×28 switch, with the whole row clickable.

### [x] UI-20. Setup sliders have no focus ring

> **Done.** It has one.

`outline: none` (setup.css:97) overrides the global `:focus-visible`. `.pitchip` and `.pitnose` have no hover state.

### [x] UI-21. Escape does nothing on menu screens

> **Done.** Back, on every screen.

Input is disabled outside sessions and there is no other handler.
- **Do this.** Escape triggers the current `back`. The Paddock arrow-key listener (main.ts:2718) is on `.page`, so it only works after something inside has focus; move it to `window`.

### [x] UI-22. Two control lists disagree

> **Done.** One list, used by both.

Settings lists 11 keys (main.ts:2975-2987) and help lists 17. Settings omits gears, G, T, F, Enter and Backspace. Neither mentions A/D, or that S brakes.
- **Do this.** One shared `BINDINGS` table.

### [x] UI-23. Fake or confusing furniture

> **Done.** Gone.

A pulsing green "Live" on every page including Settings (main.ts:892), `[ MAIN MENU ]` brackets, the status rail repeating the title, and developer text in notes ("Measured by probe:steeringfeel… 7.67m against 0.12m", main.ts:2900-2904).
- **Do this.** Delete these and rewrite the notes in player language.

### [x] UI-24. Ultra-wide

> **Done.** The display keeps to the middle of a very wide screen.

Menus are capped at 1500px (3566), which is fine. The HUD is pinned to the screen edges, so on 3440px the tower and speed are over 2900px apart.
- **Do this.** Inset the HUD to `max(10px, (100vw - 177.78vh) / 2)`, with a "HUD width" setting.

### [x] UI-25. Browser `alert`/`confirm` boxes

> **Done.** The game asks in its own windows.

at main.ts:1290, 1309, 1364, 2965, 3288, 6221 and TeamHQ.ts:559. They look foreign and don't work with a pad.
- **Do this.** One kit dialog. Update any probe that auto-accepts dialogs.

---

## Sound, scenery, weather and speed

### [x] WLD-1. Phones may render a black sky and black reflections by day

> **Done.** Skies are stored as 16-bit floats. Not yet seen on a real phone.

- **What the player sees.** Black sky and unlit cars on the 9 daytime circuits.
- **Why it happens.** `src/render/EnvProbe.ts:705` loads the sky as `FloatType`, and the generated probe at `:315-321` is also `FloatType` with `LinearFilter`. Linear filtering of 32-bit floats needs `OES_texture_float_linear`. Many iPhones and Mali Androids lack it, and the texture then samples as black. No fallback exists: grep for `float_linear` in `src` finds nothing.
- **Do this.** Find the sun and clamp on the CPU float array, then upload as `HalfFloatType` (`DataUtils.toHalfFloat`). Do the same for the generated probe. This also halves the roughly 32 MB per sky (2048×1024).
- **It is right when.** Block the extension in a probe and assert the sky's median luminance is above 0. Check a real iPhone.

### [x] WLD-2. If WebGL fails, the player is stuck on "BUILDING CIRCUIT" forever

> **Done.** Both now say what went wrong and offer a way back.

- **Why it happens.** The "could not start WebGL" message at the end of `main.ts` is a synchronous `try/catch` around `void game.start()`. `start()` is `async` and builds the `Renderer` inside it, so the error becomes an unhandled rejection. `launchSession` (`main.ts:4569-4623`) has no `.catch` either, so any build error also leaves the loader up. There is no global error handler.
- **Do this.** `game.start().catch(showFatal)`. Wrap the session build in try/catch, showing the error with "Retry" and "Back to menu". Add `error` and `unhandledrejection` handlers that show one friendly card.
- **It is right when.** Stub `getContext` to return null. Make `RaceEngine` throw.

### [x] WLD-3. A lost graphics context means a black screen while the race runs on

> **Done.** The race pauses with a message and the same picture comes back.

- **When.** IOS backgrounding, driver resets, too many contexts.
- **Why it happens.** No `webglcontextlost` or `webglcontextrestored` listener in `src`. Three.js re-creates its own state, but `EnvProbe.apply` skips its rebuild when the key is unchanged (`if (key !== this.key || !this.target)`). Reflections and ambient light would therefore stay black.
- Related: `PitStopStage.dispose` (`:542-551`) never calls `forceContextLoss()`, while `CarStage.ts:586` does. Repeat visits therefore use up contexts, and browsers evict the oldest, which is the race canvas.
- **Do this.** On loss, pause the race and audio and show "Graphics reset, restoring…". On restore, clear the EnvProbe caches, rebuild render targets, set materials `needsUpdate`, then offer Resume. Add `forceContextLoss()` to `PitStopStage`.
- **It is right when.** `WEBGL_lose_context` mid-race.

### [x] WLD-4. Sound may never unlock on iPhone

> **Done.** The sound keeps trying until it is running. Not yet heard on a real iPhone.

- **What the player sees.** Silent game until they pause and resume.
- **Why it happens.** `main.ts:447-459` unlocks on the first `pointerdown` or `touchstart`, then removes all its listeners. Neither event counts as a user gesture for touch; `pointerup`, `touchend` and `click` do. The later `resume()` in `launchSession` runs after a promise and an animation frame, outside any gesture.
- **Do this.** Listen on `pointerup`, `touchend`, `click` and `keydown`. Remove listeners only once `ctx.state === 'running'`. Call `audio.start()` synchronously in the Start Race click. Retry on `statechange` (iOS `interrupted`).
- **It is right when.** Real iPhone. In Chrome, assert the listeners survive while the context is suspended.

### [x] WLD-5. Every crash is completely silent

> **Done.** A thud, cracking carbon and falling pieces, from the side it happened on.

- **Why it happens.** `AudioEngine.playImpact`, `playScrape`, `playChime` and `playLimiterBeep` are never called. The simulation already queues hits (`RaceEngine.ts:4120`), and `Renderer.drainImpacts` (`Renderer.ts:1940-1962`) draws them and clears the list.
- **Do this.** Give the renderer an `onImpact(x, z, severity, isPlayer)` callback wired to audio, with volume and pan from distance. Add layers: carbon crack, metal scrape while touching a wall, glass-like debris. Play the scrape on floor strikes (`plankLoad`), the chime on a personal best or the flag, and the beep on the pit limiter.
- **It is right when.** Drive into a wall and assert one `playImpact` per queued hit. Cap at about 6 per frame.

### [x] WLD-6. In changing weather the whole picture flashes for one frame, over and over

> **Done.** The sky in place stays until its replacement has loaded.

- **What the player sees.** A random bright flicker and a different sky. Over 90 simulated minutes, wet seeds gave **104 flashes at Spa and 112 at Silverstone**.
- **Why it happens.** On every 2% wetness step, `applyWeather` calls `envProbe.apply` (`Renderer.ts:1239`). That first installs the generated sky and sets `hdriActive = false` (`EnvProbe.ts:641-645`), then restores the photo sky in a promise after the frame is drawn. That one frame uses exposure 0.8 instead of 0.56×(1−0.4·wet), so it is 1.4× to 2.4× too bright.
- **Do this.** If the loaded capture and key are unchanged, return early. If the capture is already loaded, install it synchronously. Cross-fade dry to overcast over about 10 s.
- **It is right when.** Step wetness 0 to 1 and assert `hdriActive` never drops and exposure never jumps by more than 2%.

### [x] WLD-7. The sun in the sky is about 95° away from the sun casting the shadows

> **Done.** The sky turns with the sun again after every change of weather.

- **What the player sees.** Shadows and glints pointing the wrong way on every dry daytime circuit.
- **Why it happens.** `applyAmbience` passes the sun direction (`Renderer.ts:1120`). It then calls `applyWeather(engine, true)`, which calls `apply` again without it (`:1239`), and the second callback resets the rotation to 0. The photo's sun is at azimuth −146° and the light is at −51°.
- **Do this.** Pass `this.sunDir` at `:1239`, or remember the last sun position in `EnvProbe`.
- **It is right when.** Assert `scene.backgroundRotation.y` equals wanted minus captured azimuth after load, and still does after a wetness change.

### [x] WLD-8. Power-saving mode wrecks the picture for no benefit

> **Done.** A screen held at 30 a second keeps its sharpness.

- **What the player sees.** On any screen capped at 30 fps (iPhone Low Power Mode, laptop battery saver), a blurry, low-detail game.
- **Why it happens.** `updateResolutionScale` times the gap between frames, not the work done. A steady 33 ms always exceeds `DROP_MS = 20`. A simulation: resolution at 50% by 6 s, tier medium to low by 13 s. 50 Hz screens sit exactly on the threshold.
- **Do this.** After two drops with less than 5% improvement, restore the scale and treat the interval as the display's cap. Detect steady 33.3 ms or 20 ms cadence. Measure CPU time inside the frame as a second signal.
- **It is right when.** Add 30 Hz and 50 Hz cases to `probe:autotier`.

### [x] WLD-9. No rain sound, and the audio does not know when it starts raining

> **Done.** Rain, thunder, tyre hiss and spray, and all of it follows the weather.

- **Why it happens.** `AudioEngine` has no rain, thunder or spray source. `configureForTrack` is called once at launch (`main.ts:4608`), so `wetness` is frozen. If it starts dry, tyres squeal as if dry in a downpour.
- **Do this.** Update wetness from `engine.weather` in `update()`. Add rain on bodywork (level from `rainRate`), hiss from standing water (speed × local water), spray roar from the car ahead, and distant thunder in heavy rain.
- **It is right when.** Force rain on lap 2 and assert rain gain rises and squeal falls.

### [x] WLD-10. Returning to a paused game brings the engine noise back behind the pause menu

> **Done.** Sound stays off while the race is paused.

- **Why it happens.** `main.ts:463-465` sets `setSuspended(hidden || screen !== 'racing')` and ignores `clock.paused`. In menus the opposite happens: after a tab switch, the context stays suspended until the next race.
- **Do this.** One `syncAudio()` function computing suspended from hidden, paused and screen. Call it everywhere.

### [x] WLD-11. Switching away never pauses the race

> **Done.** The race pauses when the window is hidden or loses the keyboard.

- **What the player sees.** Take a call, come back at 300 km/h with no warning. Alt-tab with the window visible and the race carries on with no hands on the wheel (`InputController.ts:440` only clears keys).
- **Do this.** Open the pause menu on `visibilitychange`, and on `blur` after about 0.5 s. Resume with a 3-2-1 countdown.

### [x] WLD-12. First load waits on a 17 MB texture download with no progress or timeout

> **Done.** There is a progress bar, it stops waiting after eight seconds, and the surfaces went from 17 MB to 3.5 MB.

- **What the player sees.** A looping bar for about 28 s at 5 Mbps, or forever if a request stalls.
- **Why it happens.** `launchSession` awaits `preloadPhotoMaterials`, which is 20 images totalling 17.25 MB with no timeout. Every tier downloads all of them. A 5.4 MB sky also starts at boot.
- **Do this.** Convert to KTX2 or WebP (target under 4 MB). Pack roughness, AO and height into one image. Use 512 px on low. Show real progress. After 8 s start with generated surfaces.
- Also: `night.hdr` and `sunset.hdr` (12.8 MB) ship but no circuit uses them; `HDRI_FOR.night` is null and no track is dusk. Delete them.

### [x] WLD-13. The first shower can cause a stutter mid-race

> **Done.** The skies are loaded before the start.

- **Why it happens.** `overcast.hdr` (4.3 MB) is fetched, decoded, scanned and filtered on the main thread when wetness first reaches the wet threshold. The probe is also rebuilt at each quarter step (11 times in my wet runs).
- **Do this.** Preload it on the loading screen when rain is possible. Decode in a worker.
- **It is right when.** No frame over 50 ms when rain arrives.

### [x] WLD-14. Circuits look alike

> **Done.** Each has its own land, sky, light, kerb colours and landmarks.

- Monza, Silverstone, Suzuka, COTA and Red Bull Ring are all `ambience: 'day', scenery: 'parkland'`. They share grass, tree mix, run-off, sky and a fixed sun position.
- Every stand is one mesh with one seat preset (`TrackMesh.ts`, `grandstandPreset('trackside', quality, 11)`).
- Placement is hashed only by slot number (`WorldObstacles.ts`, `buildSceneryLayout`), so the pattern repeats across circuits.
- No landmarks exist: no harbour, sea, Ferris wheel, tunnel, dunes or mountains (grep of `src` found none).
- **Do this.** Add a `look` block per circuit: sun azimuth and height, sky, haze, grass and gravel colours, tree species mix, seat and crowd colours, terrain skyline, kerb colours, 3–6 landmarks.
  - Monaco: water, yachts, tunnel
  - Suzuka: Ferris wheel
  - COTA: tower
  - Red Bull Ring: mountains
  - Zandvoort: dunes and sea
  - Jeddah: sea and waterfront lights
  - Monza: old banking
- Seed scenery with the circuit id.
- **It is right when.** Contact sheet of 11 circuits from the same camera, named correctly by eye.

### [x] WLD-15. Monaco and Jeddah have no trackside grandstands

> **Done.** Both have stands, water and palms.

- **Why it happens.** In `buildSceneryLayout` the street branch places a building and `continue`s before the stand code. Counts: Monaco 108 buildings and 0 trackside stands; Jeddah 206 and 0. Permanent circuits have 44–88. Only the three pit-straight stands exist.
- **Do this.** Narrow temporary stands behind barriers, balcony crowds and banners at corners listed per circuit.

### [x] WLD-16. Part of Monaco's town is buried in the hill

> **Done.** No roof is below the road beside it.

- **Why it happens.** `townBehind` (`Backdrop.ts`) places every block at `track.elevation[0] - 6`, but the road climbs 34 m. **220 of 1,009 buildings have roofs lower than 3 m above the nearest road.**
- **Do this.** Use the terrain height function that the trees already use (`groundAt`), minus a small foundation.
- **It is right when.** Zero roofs below the nearest road.

### [x] WLD-17. The race ends with a hard cut

> **Done.** The flag waves, the camera sweeps, the car slows and the picture fades before the result. The podium is still a drawn page, not a 3D scene: the item called that optional.

- **What the player sees.** If you are the last car running when you cross the line, that same frame becomes a results page (`checkSessionEnd`, then `if (engine.over) this.finishSession()`). There is no flag waved, no crowd roar, no slow-down lap and no 3D podium.
- **Why it happens.** The crowd reacts only to the start and position changes (`updateCrowd`). The chequered signal is just a pale marshal panel. The podium is a flat screen (`Podium.ts`).
- **Do this.** Hold the session at least 8 s after the player's flag. Waved flag at the gantry, crowd swell, marbles and smoke, radio line, TV camera sweep, fade. Then an optional 3D parc fermé and podium with confetti.

### [x] WLD-18. No replay and no photo mode

> **Done.** Both. The pause menu, and the buttons after a crash, play the last half minute again from any of the eight cameras, on any car, at full, half or quarter speed. Photo mode moves the camera anywhere and saves the picture. It does not save a film.

- **What the player sees.** A crash or a great overtake is gone forever.
- **Do this.** Record car poses at 20–30 Hz in a 60 s ring buffer. Drive the existing render-pose path from it, with the existing eight cameras, scrub, slow motion and "Save clip or picture". `SimClock.timeScale` already exists. Photo mode is the pause screen plus a free camera, focal length, hidden HUD and PNG export.

### [x] WLD-19. Comfort and accessibility settings are missing

> **Done.** Settings, Comfort: shake, motion blur, field of view, flashing and colour-blind colours. Nothing on a phone is written smaller than 11 px except the sector names on the little map.

- `GameSettings` (`SaveManager.ts:53-143`) has no fields for text size, HUD scale, colour-blind palette, motion blur, camera shake, field of view or flash reduction.
- Reduced motion is honoured in menus only. In the race, shake (`CameraDirector.ts:819-827`), motion blur and full-screen flashes at the start and in crashes always run.
- CSS sizes include 5.4–8 px text.
- **Do this.** A Comfort tab with those controls, defaulting from `prefers-reduced-motion`. Minimum 11 px on phones.

### [x] WLD-20. One volume slider for everything

> **Done.** One slider each, and M mutes.

- **Why it happens.** The audio tab (`main.ts:3018-3080`) has only Master and a spoken-radio switch. The buses `gameBus` and `radioBus` already exist.
- **Do this.** Sliders for engine, tyres and wind, rivals, crowd, radio and interface. Quick mute on `M`. Play a sample when a slider moves.

### [x] WLD-21. Marshal panels depend on colour alone

> **Done.** Letters, crosses and bars as well as colours, yellows that blink, and a real person waving the flag. Colour-blind colours turn green into blue.

- **Why it happens.** `MarshalPost.ts` shows steady plain rectangles. Double yellow never flashes. "SC" and "VSC" are not written. Virtual safety car (0xd8e6ff) and chequered (0xdedede) look nearly the same. No marshals are drawn.
- **Do this.** A small texture atlas with SC, VSC, a chequer and red bars. Flash yellows at about 2 Hz. Add an instanced marshal who waves a flag. Use blue and orange alternates in colour-blind mode.

### [x] WLD-22. Outside cameras hear in-car sounds (C)

> **Done.** Outside the car there is no wind in the helmet.

In `AudioEngine.update`, wind, squeal and kerb noise ignore `ear`, so a TV or trackside camera hears 300 km/h wind. Scale by distance, and turn wind off when not onboard.

### [x] WLD-23. The crowd is a constant faint hiss (C)

> **Done.** It grows as you reach a stand and cheers a pass.

It has the same level everywhere on the lap, including empty forest. `silenceCar()` leaves it running, so it continues on menus and results. Use the nearest stands' distance for level and pan, and fade it out off-track.

### [x] WLD-24. Menus are almost silent (C)

> **Done.** Soft clicks, with their own slider.

`playUiClick` is called only from the Audio tab (`main.ts:3040, 3075`). Hook focus, confirm and back centrally, and add a light menu ambience.

### [x] WLD-25. Old car paint stays in memory on High (C by code; size not measured)

> **Done.** Freed between sessions.

`LiveReflections.bound` keeps every player car's materials. `unloadSession` never calls `release()`, so each restart holds another set of paint images. Call `reflections?.release()` there.
- **It is right when.** 10 restarts, heap flat.

### [x] WLD-26. The frame loop creates garbage despite its own "no allocation" rule (C; cost not measured)

> **Done.** What was found is gone. The gain was not measured.

`syncFx` builds and sorts new arrays of objects each frame. `syncDamage` creates an object and five arrays per car. `EffectsDirector.updateCar` creates an axle array per car. Reuse scratch arrays, and skip undamaged cars.

### [x] WLD-27. No full screen, stay-awake or offline support (C)

> **Done.** All of it: a full-screen switch, the screen stays awake, and it installs and starts with no connection.

No `requestFullscreen`, `wakeLock`, service worker or web manifest. Tilt and controller players' phones may dim. Add a full-screen button, a wake lock while racing, a manifest with icons, and a cached offline shell.

### [ ] WLD-28. Everything loads in one bundle (C)

1.73 MB of JavaScript (535 KB compressed) in one file. Lazy-load career, press conference and livery editor screens.

- **Looked at on 28 December, and left open on purpose.** The game is now 2.5 MB of code, 0.8 MB of it over the line. The conversations of a career are a quarter of that, and only two files use them (`src/career/Events.ts` and `src/audio/career.ts`), so they are what to split off.
- **Why it is still here.** It saves a fraction of a second, once. A career that is loaded later can also fail to load: when the game was updated while the page was open, the old file is gone. Do it only together with a way to say so and try again.

---

## Found later, by playing it

### [x] NEW-1. A black square flashes over the car

> **Done.** One place now guards every surface.

- **What the player sees.** Driving past a grandstand, a black square a quarter of the screen wide covers the car for a frame or two, then goes.
- **Why it happens.** Every grandstand has a few sliver triangles with no direction. Seen from one exact spot, one of them draws a pixel that is not a number. The glow (`BloomPass` in `src/render/PostFX.ts`) then blurs that one pixel into a square.
- **Do this.** In `src/render/Cascades.ts`, where the lighting code is patched, give a surface with no direction a safe one, and turn any pixel that is not a number into black before the glow sees it. Every material uses that code, so one place fixes them all.
- **It is right when.** At Interlagos, 3761 m into the lap, there is no square, and a read-back of the raw picture holds no value that is not a number.

### [x] NEW-2. The stewards punish drivers who did nothing

> **Done.** Over 33 test races: 8 penalties and 26 incidents looked at with no action. It was 18 and 20.

- **What the player sees.** In the first laps a car that ran wide on its own is passed, and the driver who passed it is given time for forcing it off.
- **Why it happens.** `src/race/Stewards.ts` looked only at who was near the car that left the road, not at whether they were ever side by side or whether the leaving car lost anything.
- **Do this.** Punish a squeeze only when the other car was on the road, was beside you all through, and you had room to give because no third car boxed you in. Count being forced off only when it cost the other driver something.
- **It is right when.** `npm run probe:stewards` passes with its limits unchanged.

### [x] NEW-3. Your pit stop plays back wrong in the replay

> **Done.** They match.

- **What the player sees.** In the replay of a stop, the crew stand about with no wheels, or in the pose of whatever is happening live.
- **Why it happens.** The replay kept a link to the live wheel jobs, not a copy, and the crew's own animation carried on from the live race.
- **Do this.** Copy the jobs as they are in `src/race/Replay.ts`, and let `src/render/PitCrew.ts` jump straight to a moment.
- **It is right when.** A picture of the replay and a picture of the live stop at the same moment match.

### [x] NEW-4. Monaco's houses float on the hillside

> **Done.** The town stands on stone terraces.

- **What the player sees.** Above the road the town hangs in the air on a smooth green slope.
- **Why it happens.** Houses were placed on a height worked out for the road, and the hill had no steps.
- **Do this.** Build terraces: a level floor under each row, a stone wall holding it up, and houses standing on it (`src/render/Terraces.ts`).
- **It is right when.** On a lap of Monaco nothing floats and `npm run validate:world` passes.

### [x] NEW-5. The catch fence looks like a sheet of glass

> **Done.** Posts, cables and the bend are there.

- **What the player sees.** The fence round the track is a flat grey film.
- **Why it happens.** It was one texture with no posts or cables on a flat strip.
- **Do this.** Posts every few metres, steel cables, and the bend towards the track at the top, in `makeFenceTexture` and the strip in `src/render/TrackMesh.ts`. It still has to stay one draw.
- **It is right when.** It reads as a fence from the cockpit and the frame costs no more draws.

### [x] NEW-6. Suzuka crosses itself with no bridge

> **Done.** All of that.

- **What the player sees.** The road passes over itself, but there is nothing there: a gap in the walls and grass between two heights.
- **Why it happens.** The gap in the barriers at a crossing was left empty on both roads.
- **Do this.** A deck with edge beams, side walls and barriers for the upper road. The road below stays clear. What the wheels feel has to match what is drawn (`src/race/SurfaceMap.ts`).
- **It is right when.** You drive over and under it, `npm run validate:world` passes, and `npm run probe:surfaces` has no fault at Suzuka.

### [x] NEW-7. Grandstands hang in the air or sink into the ground

> **Done.** Each stands on a base.

- **What the player sees.** At Suzuka and Zandvoort some stands were up to 11 m above the grass, others half buried.
- **Why it happens.** They took the height of the nearest piece of road, not of the ground they stand on.
- **Do this.** Stand each one on the lowest ground under it and fill the difference with a concrete base.
- **It is right when.** No stand has air under it on any circuit.

### [x] NEW-8. On a phone you see one answer out of three

> **Done.** They do.

- **What the player sees.** In a conversation with the phone held sideways, two of the three answers are below the edge.
- **Why it happens.** The page kept its desktop heading, gaps and letter sizes.
- **Do this.** Below 460 px of height: a one-line heading, tighter boxes, and the hint beside the answer, not under it (`src/ui/story.css`).
- **It is right when.** At 844 by 390 the question and every answer show without scrolling, in letters of at least 12 px.

### [x] NEW-9. A season has nothing at stake

> **Done.** 99 of 100 seasons have one. There are 294 scenes and 791 answers; it was 241 and 637.

- **What the player sees.** Conversations happen, but nobody asks what you want from the year, so nothing can be won or lost in the story.
- **Why it happens.** Scenes were picked one at a time from a list. No thread ran from the first race to the last.
- **Do this.** Somebody asks for your target early. It comes back at half distance, when you may keep it or change it. At the end it is judged, and people remember. Add a low point after a bad run (`src/career/story/aim.ts`, `kept.ts`, `low.ts`).
- **It is right when.** In a simulated career nearly every season has a target that is asked, looked at again and judged.

### [x] NEW-10. People's pages never change

> **Done.** All of it is there.

- **What the player sees.** You read a person's page once and it says the same thing for ever.
- **Why it happens.** The pages were written text with no link to what you had done.
- **Do this.** Begin with what the person wants and whether it has happened. What they fear stays shut until they trust you. Then what you said to them this year, what is different because of you, and how they get on with the others.
- **It is right when.** After a season with different answers, the same page reads differently.

### [x] NEW-11. One person does all the talking

> **Done.** They pass.

- **What the player sees.** The same face comes back three weekends running, and now and then a scene disagrees with an earlier one.
- **Why it happens.** No rule for taking turns, and facts were written into the scenes by hand.
- **Do this.** People take turns, and shared facts are kept in one place (`src/career/story/facts.ts`).
- **It is right when.** `npm run probe:people` and `npm run probe:story` pass.

### [x] NEW-12. The car floats above the floor in the menus

> **Done.** It does.

- **What the player sees.** On the first screen the car hangs in the air.
- **Why it happens.** Only the highest quality level cast a shadow there.
- **Do this.** Paint a soft shadow under the floor and the tyres on the other levels.
- **It is right when.** The car stands on the floor at every quality level.

### [x] NEW-13. The pit crew hold eight-sided wheels, through their own bodies

> **Done.** It does.

- **What the player sees.** Spare wheels were blocks, drawn through the person holding them, and nobody had a shadow.
- **Why it happens.** Too few sides on the wheel, and it was hung from the wrong point.
- **Do this.** Round wheels, held in front, and a shadow under each person.
- **It is right when.** It looks right on the Crew chief page and in the pit lane.

### [x] NEW-14. The helmet button shows one helmet and you get another

> **Done.** They match.

- **What the player sees.** Quarters, Starburst and Bands were drawn one way on the button and another on the driver.
- **Why it happens.** Two drawings of the same pattern.
- **Do this.** Draw both from one place.
- **It is right when.** Each button matches the driver.

### [x] NEW-15. In a quick race you are somebody else

> **Done.** It is.

- **What the player sees.** You type a name and paint a helmet, then race as another driver.
- **Why it happens.** Quick race always took a driver from the grid.
- **Do this.** You are yourself until you pick someone. Every session says how long it takes.
- **It is right when.** Your name is on the timing screen.

### [x] NEW-16. The pit call, the gaps and the running order disagree

> **Done.** They agree.

- **What the player sees.** The engineer says it is too late for this lap, and then you stop this lap. The gap ahead is not the gap on the timing list beside it.
- **Why it happens.** Three places measured the same thing in three ways.
- **Do this.** One measure for all of them.
- **It is right when.** Radio, gaps and list agree at any moment of a race.

### [x] NEW-17. Ninth finishes further back than tenth

> **Done.** It is.

- **What the player sees.** On the results page the gaps are out of order.
- **Why it happens.** After the flag they were worked out from distance, while the winner was slowing down.
- **Do this.** Race time against race time, with penalties in.
- **It is right when.** Every gap is larger than the one above it.

### [x] NEW-18. Career pages state things that are not so

> **Done.** Fixed on every page that was found.

- **What the player sees.** Thirteenth and one point from promotion before anybody has raced, a teenager on a million dollars, a race number back to front.
- **Why it happens.** Pages filled with a number whether or not it meant anything yet.
- **Do this.** Say nothing until there is something to say, and check each number against its source.
- **It is right when.** Every page of a new career is true before the first race.

### [x] NEW-19. A race turns into single file by lap three

> **Done.** Passes went from 80 to 179. Damaged cars 14 and 15, retirements 7 and 6.

- **What the player sees.** After the first lap the cars drift apart. Nobody catches anybody, and in Formula 3 the last car is almost three kilometres back after ten laps.
- **Why it happens.** In `src/ai/AIVehicleController.ts` a driver came off the throttle for a car two hundred metres ahead that was braking for its own corner, and slowed to its speed at once. Each car in the queue did it a little sooner than the one before.
- **Do this.** Leave the brakes alone until most of them are needed for the car ahead. Match the speed that car had at this spot, not the speed it has now. A car that is slower than its corner allows is still something to brake for. Bring junior drivers in identical cars closer to each other.
- **It is right when.** Over the same six Formula 1 races there are clearly more passes after the first lap, with no more damage and no more retirements.

### [x] NEW-20. The steering help spins you

> **Done.** All eleven circuits. Before, Monaco failed.

- **What the player sees.** With the help switched on you lift off in a corner and go round backwards, with nobody near you.
- **Why it happens.** The help in `src/physics/DriverAids.ts` held the front tyres at their best while the back was sliding, so it went on turning the car.
- **Do this.** When the rear axle is past its best, steer into the slide.
- **It is right when.** `npm run probe:firstcorner` passes: a held accelerator gets round the first lap on every circuit.

### [x] NEW-21. The safety car costs some drivers a lap

> **Done.** On the test race all 19 finish within 25 s. Three had been about 145 s down, and the safety car is in 90 s sooner.

- **What the player sees.** You happen to be between the safety car and the leader. You sit there for minutes and finish a lap down.
- **Why it happens.** The rule that lets those cars past was missing, and a car waved past was still held to the speed of the car it had been told to overtake.
- **Do this.** Give the green light to the cars between the safety car and the leader, and let a waved car really go. The screen says which of the two it is.
- **It is right when.** In a test race with the safety car out, everybody who was on the lead lap still is.

### [x] NEW-22. Waiting at the lights ends your race

> **Done.** It does.

- **What the player sees.** You look at the start lights a little long. The first touch of the accelerator retires the car.
- **Why it happens.** The time spent waiting counted as time spent stuck.
- **Do this.** Start that clock again when the car first moves.
- **It is right when.** `npm run probe:fairplay` passes.

### [x] NEW-23. The marshals hold a car that is already driving away

> **Done.** It does.

- **What the player sees.** You brush the wall, pull away, and stand still for ten seconds while the whole field goes by.
- **Why it happens.** Anybody who had covered less than four metres in 1.8 seconds was rescued, moving or not.
- **Do this.** Leave a car alone once it is above walking pace.
- **It is right when.** A beginner at Monaco loses a second or two to the wall, not twelve.

### [x] NEW-24. Sitting in the garage keeps everybody else in

> **Done.** They are.

- **What the player sees.** In practice you read the screen for a minute and no other car comes out.
- **Why it happens.** All the cars began in the middle of the pit lane and queued behind yours.
- **Do this.** Begin every car in its own box, drive past one that has not left, and let a session start at once when the player presses the accelerator.
- **It is right when.** With the player parked, the other nineteen are on the circuit.

### [x] NEW-25. Your own team stops on the sand

> **Done.** It does.

- **What the player sees.** In My Team your car is serviced at the end of the pit wall, with no garage.
- **Why it happens.** The row of garages had room for ten teams and yours is the eleventh.
- **Do this.** Room for twenty-four cars, painted for the teams that are racing, with floors that follow the hill.
- **It is right when.** `npm run probe:fieldsize` passes.

### [x] NEW-26. A quick race counts in your career

> **Done.** It does.

- **What the player sees.** A quick race started from the menu carries the career's name and is scored as its next round. In a career, letting the finish shots run out scored the race twice.
- **Why it happens.** The menu kept the last career open, and two things ended the same race in one frame.
- **Do this.** Everything on the menu except Continue puts the career down first. A session is scored once.
- **It is right when.** `npm run regress:exit` passes.

### [x] NEW-27. The place at the flag is not the place you get

> **Done.** It does.

- **What the player sees.** The finish says tenth. The results say twenty-third.
- **Why it happens.** A lapped car that crossed the line behind the winner was put ahead of everybody still racing.
- **Do this.** One order, everywhere, from the same rule.
- **It is right when.** `npm run probe:finish` passes.

### [x] NEW-28. Photo mode and the finish shots ignore a gamepad

> **Done.** They can.

- **What the player sees.** The buttons change the camera behind the picture. The smoke keeps moving. One early press throws the finish away, and leaving takes it along to the menu.
- **Why it happens.** Neither listened to a pad or knew about the pause menu.
- **Do this.** A saves, B goes back, X hides the words. The world stands still while you take the picture. Nothing ends the finish shots in the first 0.8 seconds.
- **It is right when.** Both can be used from start to end with a pad.

### [x] NEW-29. A pad is told to press "Button 15"

> **Done.** It does.

- **What the player sees.** Prompts name buttons by number, and the page where you change them cannot be used with the pad at all.
- **Why it happens.** No table of names, and no way for the pad to reach that page.
- **Do this.** Names by the make of the pad, and a page a pad can walk through.
- **It is right when.** `gamepadHarness.mjs` passes.

### [x] NEW-30. Cars on the grass sink to the wheel nuts

> **Done.** Red Bull Ring 173 to 9 wheels, Spa 374 to 5, Zandvoort 250 to 3. Left over: the inside of a few hairpins at Suzuka, COTA and Monaco, where the ground folds over itself.

- **What the player sees.** Off the road on a corner that climbs, the wheels are five centimetres in the ground.
- **Why it happens.** One flat strip nine metres wide was laid on ground that twists.
- **Do this.** Cut the strip into narrow ones there (`src/render/TrackMesh.ts`).
- **It is right when.** `npm run probe:wheelground` counts next to none.

### [x] NEW-31. The career promises what it does not give

> **Done.** It does.

- **What the player sees.** An offer for a fifth season in a series you may only drive in for four. Sprint points that do not count. A pay rise that never comes. A story that stops half way.
- **Why it happens.** The rule was written in several places, and the scenes did not ask any of them.
- **Do this.** One place for each rule, and a check that works the sums out again by itself.
- **It is right when.** `npm run probe:story` passes.

### [x] NEW-32. The end of a season looks like the middle of one

> **Done.** It does.

- **What the player sees.** With every race run, the page still tells you to finish in the top two.
- **Why it happens.** Nothing told the page the season was over.
- **Do this.** Say where you finished and what that means, once, at the top.
- **It is right when.** It does so in all three series.

### [x] NEW-33. A phone opens without pedals

> **Done.** They do.

- **What the player sees.** On a phone the first race starts with a card of keyboard keys and nothing to press the throttle with.
- **Why it happens.** The touch pedals waited for a first touch, and the controls card always printed the keyboard.
- **Do this.** Show the pedals from the start on a touch screen, and write the card for whatever the player is holding: keys, a gamepad, a wheel or a phone.
- **It is right when.** `npm run validate:gamepad` and `npm run probe:phone` pass, and a phone-sized window shows pedals before the lights.

### [x] NEW-34. The newest radio message is cut off

> **Done.** It can.

- **What the player sees.** Your engineer is talking and the last line is below the edge of the card.
- **Why it happens.** In `src/ui/Hud.ts` the rows were set to a display mode in which the two-line limit does nothing, so old messages kept their full height.
- **Do this.** Hide the oldest row until the newest one fits whole.
- **It is right when.** With four long messages in a row, the newest can always be read to its end.

### [x] NEW-35. The tyres read Cold for the whole race

> **Done.** It is.

- **What the player sees.** You are on the tenth lap, sliding nowhere, and the dashboard still says that the tyres are cold.
- **Why it happens.** The word was measured against the temperature on the tyre maker's label. A medium tyre in this game races between 62 and 89 degrees, and its label starts at 95.
- **Do this.** Measure the word in `src/race/WheelData.ts` against the temperature that tyre really races at.
- **It is right when.** Cold is shown on the way out of the pits and after a long safety car, and not on a flying lap.

### [x] NEW-36. Sticks hang under the back of the car

> **Done.** Nothing does.

- **What the player sees.** Behind any car, thin dark bars reach down to the road.
- **Why it happens.** The fins of the floor in `src/render/CarMesh.ts` were all as long as the longest one.
- **Do this.** End each fin just under the floor above it.
- **It is right when.** From behind and low down, nothing hangs below the floor.

### [x] NEW-37. The dashboard guesses your fuel on the first lap

> **Done.** It does.

- **What the player sees.** On lap one you are told that you have laps to spare, and the number jumps about.
- **Why it happens.** It divided by the fuel used so far, which is almost nothing.
- **Do this.** Say nothing until one whole lap has been measured.
- **It is right when.** The first number appears on lap two and moves slowly.

### [x] NEW-38. Everybody in the story moves their mouth and says nothing

> **Done.** All 542 are recorded, and so are the 29 of the driving lesson.

- **What the player sees.** You play the story and people babble without a sound.
- **Why it happens.** The 542 lines of the story had never been recorded. The tool that records skipped them, and a line without a recording let the mouth go on moving.
- **Do this.** Record every line, for the driver as a man and as a woman. With nothing to hear, keep the mouth shut.
- **It is right when.** Every line of the eight chapters has a recording, and in a browser you hear the first scene from its first word.

### [x] NEW-39. Mouths out of time with the words

> **Done.** The match went from 0.29 to 0.52, and the best one from 75 thousandths of a second late to in time.

- **What the player sees.** Lips move, but not with what is said.
- **Why it happens.** The shapes came from the spelling alone, so a mumble and a shout were the same mouth. They were also a little late.
- **Do this.** In `src/audio/Speak.ts`, take how far the mouth opens from the loudness of the recording, look a little further ahead, and take off the time the speakers need.
- **It is right when.** Compare the opening of the mouth with the loudness of the sound over a scene, moved against each other by up to 0.3 s. The best match is in time.

### [x] NEW-40. The picture is grainy when you drive

> **Done.** All three, looked at enlarged at Silverstone at 280 km/h.

- **What the player sees.** Looking forward at speed, the road, the verge and the edges of things are full of dots.
- **Why it happens.** Three things. The road's own speckle was drawn sharp and in a new place every frame. The motion blur took fourteen looks at random places. The shading where things touch left a grid of dots.
- **Do this.** Let the speckle streak with the speed (`SurfaceDetail.ts`). Take as many looks as the blur is long, evenly (`PostFX.ts`). Draw the contact shading on its own half-size layer and average it (`SceneFx.ts`).
- **It is right when.** At 280 km/h an enlarged piece of road and gravel is smooth, with and without the blur.

### [x] NEW-41. Two race engineers

> **Done.** Owen everywhere.

- **What the player sees.** In a career you talk to Inés in the garage, and Owen is the voice in your ear.
- **Why it happens.** The career was written before the voices were.
- **Do this.** One engineer in the whole game. Owen has her conversations now, in the career as in the story.
- **It is right when.** No text calls the engineer by another name, `npm run probe:story` passes, and a career begun before still opens.

### [x] NEW-42. Press on in a scene and somebody stands in front of the camera

> **Done.** Done in `src/story/ScenePlayer.ts`.

- **What the player sees.** You press Next while a person is still walking in. The next picture is the back of their coat.
- **Why it happens.** The scene cut to the next line with that person still on the way.
- **Do this.** When a walk is cut short, put them where they were going before the next picture.
- **It is right when.** Press as fast as you can through every chapter and always see a face.

### [x] NEW-43. The people in the career talk in form letters

> **Done.** It does.

- **What the player sees.** Somebody says "You were P7 at Silverstone and Halvorsen was P3", and no recording can ever say that.
- **Why it happens.** Names and places were filled into the spoken words.
- **Do this.** Take them out of what is said. List them in `facts` on the scene, and show them as a small note on the screen (`src/career/story/sheet.ts`). A scene whose fact is missing does not play.
- **It is right when.** No spoken line in `src/career/story/` has a word in braces, and `npm run probe:story` passes.

### [x] NEW-44. A driver is asleep in the parked car

> **Done.** You can.

- **What the player sees.** In the garage you talk to your engineer, and behind him your car has somebody in it, in your helmet.
- **Why it happens.** The car on the track always has a driver in it, and the garage used the same one.
- **Do this.** Empty the seat for a parked car (`emptySeat` in `src/render/CarModel.ts`).
- **It is right when.** You can see the headrest.

### [x] NEW-45. The last scene shows the wrong letter

> **Done.** It does.

- **What the player sees.** In the last chapter a child gives you a letter, and it is the one that you wrote yourself.
- **Why it happens.** There was only one letter to hold.
- **Do this.** Write a second one, from the child (`src/story/people/letter.ts`).
- **It is right when.** It begins with "Dear Nineteen".

### [x] NEW-46. A line on the radio is only written down

> **Done.** You do.

- **What the player sees.** On a computer that is busy starting a race, your engineer opens the channel and nothing is said.
- **Why it happens.** The recording had 0.7 seconds to get ready, and the first lesson was said before there was a picture.
- **Do this.** Open the channel when there is something to hear (`src/audio/TeamRadio.ts`), and hold the first line back until the picture moves (`src/ui/DrivingSchool.ts`).
- **It is right when.** On a computer four times too slow you still hear the first line of the lesson.

### [x] NEW-47. The name on the front wing is cut in half

> **Done.** You can.

- **What the player sees.** Every car has a sponsor on the front wing that nobody can read.
- **Why it happens.** The word was painted across the gap between two pieces of the wing.
- **Do this.** Paint it on one piece, in front of the brackets (`src/render/Livery.ts`).
- **It is right when.** From the front you can read all of it, on both sides.

### [x] NEW-48. The place name is written across their faces

> **Done.** It was looked at.

- **What the player sees.** A scene opens, and the words "Paddock. Two minutes in a van" stand in front of the two people in it.
- **Why it happens.** The words were put in the middle of the picture.
- **Do this.** Put them low on the left, as a film does (`src/story/scene/scene.css`).
- **It is right when.** No face is behind a word.

### [x] NEW-49. What a race had to tell you is lost

> **Done.** It is.

- **What the player sees.** You close the page while the talk after a race is on. When you come back, nobody ever says it.
- **Why it happens.** The talk was marked as held before anybody had heard it.
- **Do this.** Keep it in the career as owed until it is answered (`src/career/CareerState.ts`, `Career.ts`), and open the career on it.
- **It is right when.** Close the page in the middle of the talk, open it again, and the talk is there.

### [x] NEW-50. Purple for nothing

> **Done.** It is.

- **What the player sees.** On the first lap, and on the lap out of the pits, the board shows the best sector of anybody.
- **Why it happens.** A sector was judged only once a whole lap counted.
- **Do this.** Count sectors as they are driven (`isSessionBestSector` in `src/race/RaceEngine.ts`), and show no live time on a lap out of the pits.
- **It is right when.** On the first lap only the quickest car is purple.

### [x] NEW-51. The leader is missing from the board

> **Done.** You do.

- **What the player sees.** On a laptop, 17 of 20 cars fit, and in Formula 2 the first two of 22 fall off the top.
- **Why it happens.** Rows had a smallest height that did not know how many cars there are.
- **Do this.** Let a row shrink to 15 pixels when that is what it takes (`src/ui/Hud.ts`). The letters stay the same size.
- **It is right when.** At 1280 by 720 you see every car, in Formula 1 and Formula 2.

### [x] NEW-52. Scenes go blocky on a slow computer

> **Done.** It has.

- **What the player sees.** People and rooms break up into squares.
- **Why it happens.** The scene lowered its own sharpness until it was quick enough, down to less than half.
- **Do this.** Wait longer and stop at three quarters (`src/story/scene/Stage.ts`).
- **It is right when.** A scene on a slow computer has clean edges.

### [x] NEW-53. The lips do not meet

> **Done.** In 99 of 100, from 43.

- **What the player sees.** You hear an M or a B, and the mouth is open.
- **Why it happens.** Each moment was mixed with the one before and after it.
- **Do this.** Let the nearest M, B or P count by itself, and let the jaw go with the syllable (`mouthAt` in `src/audio/Speak.ts`).
- **It is right when.** Over 86 recorded lines, the lips meet on nearly every M, B and P.

### [x] NEW-54. The opening shows one car and no story

> **Done.** It is 22 seconds long, all of it made in the game.

- **What the player sees.** The first thing you see is a car in a dark room and a title. Nobody in it, no race, no sound of a voice.
- **Why it happens.** It was made before there were people and scenes.
- **Do this.** Play a short one the first time, with a button to skip it, and keep it in the menu (`src/ui/OpeningFilm.ts`).
- **It is right when.** A new player sees it once. It can be skipped at any moment.

### [x] NEW-55. You can play a whole career and never meet a reporter

> **Done.** They come to you now.

- **What the player sees.** After a race the red button says Continue. The questions are behind a small grey one, and everything that grows out of them is lost with them.
- **Why it happens.** The press room was only ever offered.
- **Do this.** Let the reporters come when they have a reason: a first race, a podium, a race that ended early, or two weeks without a word (`pressWaits` in `src/career/PressRoom.ts`). Then talking to them is the main button, with a way past it.
- **It is right when.** `npm run probe:press` tries all of these.

### [x] NEW-56. The mechanics of the other teams appear out of nothing

> **Done.** They are out in time.

- **What the player sees.** You are behind another car in the pits. Its crew is there from the moment it stops, and not before.
- **Why it happens.** Only the player's crew came out early.
- **Do this.** Bring any crew out before its car arrives, but never take it from a car that is being worked on (`focusCar` in `src/render/PitCrew.ts`).
- **It is right when.** Follow a car into the pits. Its crew is on its knees before it stops.

### [x] NEW-57. A front page that is not true

> **Done.** It does, and Ruth says something else at Monza as well.

- **What the player sees.** Your car is late in the first race, and the paper says that a crane brought it back.
- **Why it happens.** The page looked for a missing place and not for a broken car.
- **Do this.** Print the crane only for a car that broke down, and give the late car a page of its own (`src/story/frontPages.ts`). At Monza, do not claim a pass that may not have happened.
- **It is right when.** `npm run probe:media` prints a page for both ways of not finishing.

### [x] NEW-58. Eyelids crumple in a blink

> **Done.** All 34 faces pass; all 34 old ones failed.

- **What the player sees.** Everybody blinks every few seconds, and halfway down each lid has a dark dent in it.
- **Why it happens.** To save triangles the lid had been thinned to a few long ones, and they were pulled through the eye.
- **Do this.** Keep the fine net of the skin round the eye (`tools/people/figure.py`), and let the eyeball draw back a little under a lid that is down (`src/story/people`).
- **It is right when.** `npm run probe:storypeople` looks at every eye from three sides, in six moods and five steps of a blink.

### [x] NEW-59. On a narrow phone the speed stands on the running order

> **Done.** They share the width.

- **What the player sees.** At 360 pixels wide the two columns overlap, and with the safety car banner up the lowest cars go under the tyres.
- **Why it happens.** Both columns had a fixed width that adds up to more than the screen.
- **Do this.** Let them share the width, make the banner two lines instead of four, and take the tyres down to where the other column ends (`src/ui/styles.css`).
- **It is right when.** Open a race at 360 by 640 behind a safety car. Nothing covers anything.

### [x] NEW-60. The field takes minutes to line up behind the safety car

> **Done.** Over three races the middle gap fell from 44, 45 and 58 m to 35, 40 and 51 m.

- **What the player sees.** You wait behind the safety car, and the cars behind it are strung out over half the lap.
- **Why it happens.** A driver twice as far back as allowed was barely quicker than the queue.
- **Do this.** Hurry earlier, with the same top speed (`src/physics/NeutralisedLimiter.ts`).
- **It is right when.** `npm run validate:flags`: the middle gap is inside ten car lengths.

### [x] NEW-61. The pit crew jumps when the car stops

> **Done.** They step across.

- **What the player sees.** All of them move in one frame, and the jack men move two metres.
- **Why it happens.** They wait at the painted marks and work where the car stopped, with nothing in between.
- **Do this.** Let them step across in a third of a second (`settled` in `src/render/PitCrew.ts`).
- **It is right when.** Watch your own stop from outside, frame by frame.

### [x] NEW-62. The track map lies over the tyres in a low window

> **Done.** Measured at ten sizes from 1536 by 730 down to 700 by 500: nothing overlaps.

- **What the player sees.** On a 1366 by 768 laptop with a browser bar, the map covers the tyres and the damage, and lower still the buttons.
- **Why it happens.** The map has one size, and the column above it needs 712 pixels before there is room for it.
- **Do this.** As big as what is left under the column. Below 640 pixels it stands beside the column, and where that would touch the car it goes (`src/ui/styles.css`).
- **It is right when.** Open a race at 1366 by 650, 1366 by 610 and 960 by 540, with a yellow flag out. Nothing covers anything.

### [x] NEW-63. Heads jolt while people talk

> **Done.** From up to 4.3 degrees in one frame to 0.13.

- **What the player sees.** On every stressed word the head drops two degrees in a single frame, and it twitches again when somebody starts or stops speaking.
- **Why it happens.** The nod was driven by a number that jumps to one, and the slow drift of the head changed speed with the talk.
- **Do this.** Let the nod start at rest and swing in and out, ease the talk in, and keep the drift at one speed (`src/story/people/person.ts`).
- **It is right when.** `npm run probe:storypeople`, "Starting to speak". Watch any scene in slow motion.

### [x] NEW-64. Everybody is faster than you, always

> **Done.** At Silverstone, Spa, Monza, COTA and Monaco the middle of the field settles within about a second of the player.

- **What the player sees.** On the setting everybody starts with, a careful lap on the keyboard is three to nine seconds slower than the middle of the field.
- **Why it happens.** One fixed level cannot suit both a keyboard and a wheel, and the one it started on was too hard.
- **Do this.** Move the field to the lap times of the player, never to the position (`src/race/PaceMatch.ts`), start lower, and remember the level between sessions. Moving the slider turns it off.
- **It is right when.** `npm run probe:pacematch`, then a whole weekend: the level of one session is where the next one starts.

### [x] NEW-65. Heavy rain cannot be seen

> **Done.** It does.

- **What the player sees.** The badge says heavy rain and the picture looks dry.
- **Why it happens.** The drops were pale lines one pixel wide, and most were too far away.
- **Do this.** Fewer metres, more drops, a streak with a width, pointing along its path past the camera (`src/render/Rain.ts`).
- **It is right when.** Open Spa with `&wet=0.9` on the low setting. It rains, and at speed it comes out of the road ahead.

### [x] NEW-66. A Formula 3 car shows a battery

> **Done.** Gone.

- **What the player sees.** The panel says Battery, 100 per cent, all race long.
- **Why it happens.** The panel was drawn for every car.
- **Do this.** Leave it out where the motor has no power (`src/ui/Hud.ts`).
- **It is right when.** Start a career and drive the first practice.

---

## The media: a story of its own

### [x] MED-1. What you say on Sunday is in the paper on Monday

> **Done.** The paper quotes you, the press throws it back, and four people talk about it. `npm run probe:media` checks every quote.

After a race you answer two or three questions, a number moves, and nobody ever mentions it again. That is why it does not feel like a story.

- **What the player should see.** On Sunday you say "You might want to change the room." On Monday the paper on the career page has it as its headline, in your words, with who wrote it. On Thursday your engineer, your team boss or Hanne says something about it. Two races later it is thrown back at you: you said you would win here, and you came eleventh.
- **Start here.** `src/career/PressRoom.ts` has the questions, the answers and their tone (warm, cool, sharp, hot). `src/career/Newsroom.ts` turns facts into headlines. `src/career/Events.ts` picks the conversations. `CareerState.narrative` is what is saved.
- **Do this.** Keep the last twelve things the player has said, with the question, the tone, the round, the circuit and the result that day (`narrative.said`). Older saves have none, and must load. Then:
  1. The best answer of the day becomes a story in the news, quoted word for word. A warm one is a small item. A hot one is the front page.
  2. New questions which only exist because of something said before: "In {circuit} you told us it was easy. You finished {pos}. Which one was wrong?" At least ten, each asked once a season at most.
  3. New short conversations, on the way to the next race, for the engineer, the team boss, the manager and Walt, each about a kind of thing said (blamed the team, praised the crew, mocked a rival, promised a result, said nothing at all three times running). At least twelve.
- **Careful.** Most of the grid are real people. They may be named as the winner or as the rival, which are facts. They never say, think or do anything that is made up.
- **It is right when.** Five races with five hot answers and five races with five cool ones give two front pages you could not mix up, every quote is one the player really chose, and `npm run probe:press`, `probe:news` and `probe:story` pass.

### [x] MED-2. The phone

> **Done.** In `src/ui/Phone.ts` and `src/career/Feed.ts`: eight accounts that write about your own races.

There is no crowd in a career. The fan number goes up and down and you never meet a fan.

- **What the player should see.** A phone on the career page with a short feed after every race: eight to ten posts, half of them funny, all of them about what really happened. Before a race you can post one thing yourself.
- **Start here.** `src/ui/Briefing.ts` draws the career page and its news. `src/career/Newsroom.ts` already knows every true thing that happened in a round.
- **Do this.** A new `src/career/Feed.ts` which, from the last result, the state and the last thing said, picks posts. Eight made-up accounts, each with a voice of its own: a fan who only counts pit stop times, a fan club run by somebody's nan, a gossip site, Walt's kart track, a school class who drew the car, a man who has been wrong about every race since 2009, the team's own account, and a photographer who posts one line under one picture. At least 120 posts in all, chosen by facts (won, passed many, hit somebody, retired, rain, a slow stop, last, first points, home race, a hot answer), and none seen twice in a season.
  Your own post: three choices, written for the moment, one kind, one funny, one that starts something. It moves fans, pressure, the team's trust and the backer, and at least one account answers it.
- **Careful.** Nothing cruel about anybody, nothing about how a person looks or where they come from, no real account, brand or app copied. No like button to press forty times: read, post, close.
- **It is right when.** A new probe walks twenty careers of three seasons and finds no post about a thing that did not happen, no empty word, and no post twice in a season. The page fits at 1280 by 720 and on a phone held upright.

### [x] MED-3. The film crew

> **Done.** Six scenes and four more that remember them, in `src/career/story/film.ts`.

The biggest thing missing: somebody with a camera and a reason of their own. This is the main story of the media.

- **The story.** In the first season with a team worth filming, a producer called Priya Raman turns up with two people and a microphone on a stick. She is making a series about the bottom of the table, and she is good, and honest about what she wants: "I am not here to make you look bad. I am here to make you interesting. Sometimes that is the same day."
  1. **The question.** Do they get in the garage? Everywhere, only in public, or not at all. All three go on: turned away, she films you from the grandstand and talks to everybody else.
  2. **The red light.** You find out that the microphone was on when your engineer said something unkind about an upgrade, and about the person who made it. Ask her to cut it, let it run, or tell the person yourself first.
  3. **The edit.** She shows you two minutes. Your words from one race are laid over another, and now you sound as if you were laughing at your teammate's crash. Every word is yours. Laugh it off, fight it, or offer her something true in its place.
  4. **It is out.** Fans go up a lot. The team boss has seen it. So has the person from the second scene. What is said depends on the three choices before.
  5. **The bad day.** You retire or finish last, and she has the camera on you, and she asks with her face whether to stop. Wave her off, keep talking, or say "film it".
  6. **The last cut.** At the end of the season, in an empty room with a projector, she plays the last three minutes. What is in it is put together from what the player really did that year: the best race, the worst one, one thing said on the radio wall, one in the press room. Three endings: she asks to come back, she leaves you the tape that she cut, or it is about somebody else and you are in the background, smiling.
- **Start here.** `src/career/story/hanne.ts` and `ines.ts` for how an arc is written, `people.ts` and `profiles.ts` for a new person, `src/career/story/types.ts` for the conditions, `src/ui/CareerStory.ts` for how a talk is staged in 3D, `src/story/people/` for who can stand there.
- **Do this.** Write the arc as `film.ts`, with a page for Priya among the people, and what you did remembered by at least three others. She needs a face: use one of the made-up people who already exist and is not used elsewhere, or have one built.
- **It is right when.** All three first answers lead to an ending that makes sense, no scene mentions a thing the player did not do, and somebody who reads only the player's side of it can tell you what Priya wants.

### [x] MED-4. The press conference looks like one

> **Done.** A rail in the paddock, three reporters and you, in `src/story/pressScene.ts`. Without the paddock file the old page opens.

The questions after a race are a page with buttons. The people to do it properly are already in the game, and so is the paddock, where drivers stand behind a rail and reporters lean over it.

- **Do this.** Play the questions as a scene in the paddock: you on one side of the rail, three reporters with microphones on the other who take turns, each a person with a name, a paper and a way of asking. Hanne is one. The other two are new and made up: one who only wants a headline, and one, very young, on a first trip, who asks what nobody else dares to. The young one gets better over the season. Answers are the same as now, with the same effects.
- **Start here.** `src/ui/CareerStory.ts`, `playStaged` in `src/story/ScenePlayer.ts`, `src/career/PressRoom.ts`.
- **It is right when.** It takes no longer than the page did if you press on through it, Skip still works, and on a device which cannot draw it the page is still there.

### [x] MED-5. The commentators have read the paper too

> **Done.** In `src/commentary/Told.ts`: once on a quiet lap, once more if the race answered it.

The people calling the race know nothing about what you said.

- **Do this.** When the last thing the player said was a promise, a boast or a row, the two commentators bring it up once in the next race, at a quiet moment, and once more at the flag if it came true or if it very much did not. About thirty lines in `src/audio/script/`, for both voices, recorded with `tools/voice/`.
- **Start here.** `src/commentary/RaceVoices.ts` for how the booth picks a line and when it keeps quiet.
- **It is right when.** It is heard at most twice in a race, never over the pit wall, and never about something the player did not say.

### [x] MED-6. The front page after every chapter

> **Done.** Thirty-three front pages, in `src/story/frontPages.ts`.

In the story, a chapter ends and a list of chapters comes back. Somebody who took a week off does not know where they are.

- **Do this.** After each chapter of Nineteen Letters, show the front page of Hanne's paper: a headline and three sentences about what this player did, a photograph from the chapter, and one line at the foot with where the team stands and how many races are left. When the story is opened again later, the last front page is what you see first, with "Last time" above it. Every chapter needs a page for each way it can go.
- **Start here.** `src/story/StoryMode.ts` for the order of things, `src/story/season.ts` for the points, and the flags in `src/story/script/`.
- **It is right when.** Somebody who sees only the eight front pages can tell the story back to you, and no page says something that this player did not do.

---

## What would make it better next

### [ ] NEXT-1. More passing

The others follow and pass each other now, but `npm run probe:traffic` counts 1,019 passes over its test races and asks for 1,500.

- **Start here.** `src/ai/AIVehicleController.ts`: how a driver chooses a side, how far back they commit to braking later, and how the car being passed defends.
- **Do this.** Log every time a faster car is within a second at the end of a straight and does not try, and why. Then give brave drivers a dive to the inside from further back, and let it sometimes go wrong. Leave the rule for the car ahead (see NEW-19) as it is.
- **Do not** lower the 1,500, and do not let more cars crash than do now.
- **It is right when.** The count is above 1,500 and `npm run probe:stewards` still gives at most 1.5 penalties a race.

### [x] NEXT-2. A podium you stand on

> **Done.** You stand on it: three drivers in helmets, a trophy, champagne, the crowd, and music.

After a top-three finish you see a drawn page. The champagne moment deserves to be in the game's own world.

- **Start here.** `src/ui/Podium.ts` for who stands where, `src/render/CrewFigure.ts` for people that can be posed, `src/render/Paddock.ts` for the building.
- **Do this.** A podium in front of the pit building with three drivers in their race helmets, the trophies, the crowd, and a slow camera. The present page stays as the result underneath.
- **It is right when.** It holds the frame rate of the race at every quality level, and works for any three of the twenty drivers and a My Team car.

### [ ] NEXT-3. Two careers that begin differently

When you make a driver you choose where they come from (karting, a late start, a mechanic, a sim racer). After that, two first seasons still share about a third of their conversations.

- **Start here.** `src/career/Background.ts` for the four, `src/career/story/junior.ts`, `season.ts` and `everyday.ts` for the scenes, and `index.ts` for how one is picked.
- **Do this.** Give each of the four its own first five scenes, its own worry, and its own person who doubts them. What was said there comes back once in Formula 2 and once in Formula 1.
- **It is right when.** Two careers from different backgrounds share fewer than one in five conversations in the first season, and `npm run probe:story` passes.

### [x] NEXT-4. Race your own best lap

> **Done.** A ghost of your best lap runs ahead of you in practice and qualifying. It touches nothing.

In practice nothing on the road shows you where you lose time.

- **Start here.** `src/race/Replay.ts` already stores a car's path cheaply.
- **Do this.** Keep your best lap for each circuit and car, and draw it as a see-through car you cannot touch. A switch in Settings, on in practice and off in a race.
- **It is right when.** The ghost crosses the line at your best time to within a hundredth of a second, touches nothing, and the race is the same with it on or off.

### [ ] NEXT-5. Check it on real machines

Everything here was measured without a graphics card, and nobody has listened to the sound.

- **Do this.** Play five laps at Monaco and Spa on the computer you use and on a phone. Note the frame rate in Settings, anything that flickers, and any sound that is too loud, too quiet or wrong.
- **It is right when.** There is a number for each circuit and device, and every fault has its own item here.

### [ ] NEXT-6. Tyre temperature that you can feel

More heat always means more grip in this game, because the tyres never reach the point where they are too hot. A medium races between 62 and 89 degrees and is at its best from 95. A soft races between 65 and 100. So there is nothing to look after.

- **Start here.** `src/physics/TireModel.ts` for the heat and the window, and `src/physics/VehiclePhysics.ts` for how the front and rear tyres share the grip.
- **Do this.** Move the window to where the tyres really race, so that a careful out-lap warms them and a lap of sliding cooks them. Do the front and the rear together: moving one of them alone changes how the car turns.
- **Careful.** Lap times on all eleven circuits, the first corner on cold tyres and the balance of the car all hang on this. Change it in one step, and measure before and after.
- **It is right when.** Three pushing laps in a row are slower than two pushing laps with a cooler one between them, `npm run probe:firstcorner` still passes on every circuit, and lap times move by less than half a second.

