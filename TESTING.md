# How to test F1SIM

Written for whoever owns the game. Everything below is a thing you can do by hand, in order, with what
to look for and what a *known* fault looks like so you don't spend time reporting
something already on the list.

**Run the game:** `npm run dev` → http://localhost:5190/
**Run everything automated:** `npm run validate && npm run regress` (see §6).

---

## 0. Before you start — one setting that matters

**Settings → Video → Quality.** `auto` is now safe to leave alone: since #73 it needs
**six seconds of unbroken trouble** before it drops a tier, retries a tier once before
giving up on it, and tells you on screen when it moves in either direction. It used to
drop on three quarters of a second of evidence and never climb back, which is why the
game looked grainy on a busy machine and stayed that way.

**Force `high` if you want to judge the picture on its merits** regardless of what else
your machine is doing. A manually chosen tier is never touched by `auto` — that is
asserted, not assumed.

For scale: `low` measures **16× more speckle at the horizon** than `high` on identical
code. If the picture ever looks worse than you remember, check this setting first.

---

## 1. The car and the drive

| what | how | what should happen |
|---|---|---|
| **Gears** | Start any session, hold throttle down a straight | Reaches **8th**. The disc under the gear number reads `AUTO`. |
| **Manual gears** | Press `G` | Readout flips to `MANUAL`. Number keys `1`–`8` select a gear, `G` returns to auto. **Pressing a number should no longer trap you** — that was #45. |
| **Steering** | Take a fast corner on the keyboard | The car should hold a line. If it saws left–right at roughly 8 Hz, that is the fault #46 fixed — say so, because it means the fix did not reach you. |
| **Steering feel** | `STEER_FEEL=calm npm run dev` | Alternative feel: calmer mid-corner, slower to change direction. `classic` is the old behaviour, byte-identical, for A/B. |
| **Brakes, DRS, ERS** | On a straight | DRS opens only in a zone and only within a second of the car ahead. |
| **The wing opens differently per team** | Chase or rear camera behind two different teams' cars in a DRS zone | Four solutions on the grid: Red Bull/McLaren/Audi lay the flap almost flat (biggest opening, slowest), Ferrari/Williams/Cadillac tip it forward, Mercedes/Alpine/Haas the compromise, Aston Martin/Racing Bulls barely open it but do it quickest. **Until #19 every car on the grid ran the same one** — the lookup was keyed on team names this game stopped using. |
| **Sparks** | Fast, undulating circuits — Suzuka's esses, Zandvoort, COTA | Bursts as the floor strikes the road, over crests and kerbs and under the brakes. **They should never be a continuous flame.** The longest single shower on the calendar is now 3.4s at Suzuka, down from 10.4s. |
| **Skid marks** | Lock a front under braking; then drive a normal lap | A lock-up leaves a black line. **An ordinary corner should leave nothing at all** — cars slide in every corner and none of that marks the road. |
| **Rear lights** | Fit intermediates or wets, then brake hard | Three red lamps (one central, one in each rear-wing endplate pod). **Steady when merely on; they flash at 4Hz while you are braking**, because the MGU-K is recovering. On slicks in the dry they stay off however hard you brake — an F1 car has no brake light. |
| **The halo** | Any onboard camera — `driver` or `cockpit`. Worth doing at night and in shadow, which is where it used to disappear | The **top of the hoop is painted in your team's colour**, the whole way round the arc, with the underside and the centre pillar black. That is what `reference/target/76.png` and `90.png` show and it is what makes the halo read as part of the car rather than as a black bar floating over the cockpit — which is what you were seeing when you asked *"the halo is also floating atp?"*. It was never actually detached: all 146 parts are measured as bolted, with no tolerance in the test. **A dark-liveried team gets a dark halo** — that is deliberate, and if it looks wrong on a particular car, say so; see §5. |

**Known and not yet fixed:** at **280 km/h on a straight** with every aid off the car still
wanders 2.7m on a keyboard (it was 3.0–4.8m), against a limit of 2.0m. Tracked on #46.

**To play a whole race without touching the keys** — the way a player would, through the real
page: `node scripts/play.mjs --circuit spa --laps 2 --driver novice --input keyboard --wet 0.7
--shots 20 --out DIR` against a running dev server. `--driver` is `novice`, `steady`, `sharp` or
`idle`; `--input` is `keyboard`, `gamepad` or `touch`. `node scripts/shootTeams.mjs --out DIR`
photographs every team's car.

---

## 2. A race weekend

Start a **Quick Race** or a career weekend at any of the eleven circuits.

1. **Practice / Q1 / Q2 / Q3** run in order. Q1 should have 20 cars, **Q2 15, Q3 10.**
   *Known fault, #74: Q2 is currently running 20 and can show you P20.*
2. **You start from the pit lane**, under pit-lane rules, never from a standing start on
   an empty track.
3. **Timing tower** should list the whole field, contiguously — no gap between P1 and P7.
   On a 1280×800 laptop in the driver's eye it used to draw **4 rows of 20**; it now draws
   9 there, 20 in chase, and 22/24 on a bigger grid.
4. **The board is meant to look like the reference you sent (#76).** Check it against
   `reference/target/68.png` yourself — that image is the specification. What you should
   see, top to bottom: `F1SIM RACE` on a lighter band, then `LAP 3/57` **centred** under
   it with the current lap bold; then a row per car, edge to edge, carrying a team-colour
   bar, the position, the team mark, the three-letter code, the gap and the compound
   letter coloured by compound (S red, M yellow, H white). P1 reads *`Leader`* in italic;
   everybody else `+1.230` to three decimals with the decimal points lining up down the
   column. Your own row is outlined. The fastest lap is a **purple circle** at the right
   of the row that holds it. In qualifying the lap counter becomes a clock, the header
   reads `Q1`/`Q2`/`Q3`, a car with no time reads `NO TIME` and a car in the garage gets a
   `P`.
   **Three things are knowingly NOT the reference and will look wrong if you compare
   closely.** (a) The rows are **less than two thirds as tall, relative to the panel, as
   the reference's** — 0.104 of the panel's width against 0.171. Twenty rows at the
   reference's spacing needs 725 pixels of board and a 900-pixel screen with a radio rail
   under it has about 580, so this is a straight trade against showing all twenty cars.
   Say which you want. (b) The **type is Titillium Web, not Formula One's own face**,
   which is proprietary and cannot be shipped. (c) The mark reads **`F1SIM`, not the F1
   logo**, which is a trademark.
5. **Crash deliberately.** The session should NOT take over the screen — you get a radio
   message, `CONTINUE` in the corner, and the session keeps running behind it.
6. **Press `Skip to the result`.** The other cars must still have real times. Retiring
   should never blank the classification (fixed, #52).
7. **Crash out of a RACE and press `Continue`.** You should get a progress screen headed
   *Running out Grand Prix* while the other nineteen finish, and only then the
   classification — **not the classification immediately** (fixed, #56). Before this, a
   race you retired from on lap 4 of 57 was scored from lap 4, and in a career that went
   straight into the championship. **This costs real time: about five minutes for a
   full-distance Grand Prix**, because it is the whole remaining race being simulated. Two
   ways out, both on screen: `Watch it instead` on the progress screen puts you back on the
   circuit, and `Watch the race` beside `Continue` never leaves it.
8. **Watch the finish.** Once the winner crosses the line, the rest of the field should take
   the flag one car at a time and the race should end — **nobody should start another lap**
   (fixed, #44). The lap counter on the board stops at the race distance; a car that has
   finished cannot then retire.
9. **Stop on the racing line and wait.** Race control should raise double yellows naming
   your car, and marshals should recover it (fixed, #28). The field should go past you —
   before the fix, **one stopped car froze the entire race**.
10. **Miss your pit box on purpose.** Press `PIT`, come down the lane, and do not brake.
    You should sail past the box, be told *"<your code> overshot the box — round again"*
    and then *"No stop — you are still due in. Box again next lap."*, and **still owe the
    stop**: come round, stop on the marks, and get your tyres. Two things
    that used to go wrong here are fixed. You should **not** collect a drive-through for
    speeding while the automatic limiter is holding you at the limit — the limiter now
    sits 2 km/h under the posted number the way the AI always has, and race control now
    judges how fast you are going *down the lane* rather than the magnitude of your
    velocity, which a sliding car makes bigger without going anywhere faster. And if you
    **do** pick up a drive-through for something, serving it must not cancel your stop:
    you should be told *"Penalty served — you are still due in for tyres"* and be able to
    box again next lap. Before this, that second visit ate the stop silently, and on a
    two-stop strategy you were disqualified at the flag for a stop you had asked for.
11. **Watch a stop from the pit lane.** Chase or drone camera as you come in. **The crew
    should be twenty-one different people**: different heights and builds, some down on
    their left knee and some on their right, some with charcoal sleeves and some in the
    team's colour, helmets in three different colours. Before this they were the same
    person twenty-one times, all in one flat team colour down to the boots and the visor,
    with both knees at exactly the same height. If they still look like a row of copies,
    say so — that is the whole of *"the people are like legos"* and it is what #24 is for.

8. **Race in the rain. It rains by itself now (#97) — but not often, on purpose.**
   Until 2026-08-04 it had **never** rained in this game, on any seed, at any circuit: a rate
   limiter snapped the rainfall back to zero faster than it could build at the rate the game
   steps at. That is fixed, and the schedule behind it is calibrated to a real season:
   **about one session in seven sees meaningful rain** (measured 14.55% over 2,200
   circuit-and-seed sessions), weighted by circuit — **Interlagos and Suzuka 24%, Spa 21.5%,
   Zandvoort 20%, Monaco 9.5%, Bahrain 0.5%, Jeddah 1.0%.** So a wet race is something you
   should occasionally *be surprised by* rather than something you can order, and if you want
   one on demand you still want the URL below.
   **To see the wet model on purpose: `http://localhost:5190/?wet=0.9`.**
   With `?wet=` set, watch where the cars put themselves through a corner. The field should
   stop using the dark, rubbered-in groove and run **wider — a later apex, roughly two and a
   half metres off the dry line at a tight corner** — because rubber under water is slick and
   the clean asphalt beside it is not. As the track dries the line comes back, because the
   groove dries first. **This is new in #42 and until it landed it did not happen at all**:
   the alternative line the cars steer to was being computed on the wrong side of the corner
   and never actually left the groove, so the grip beside the line measured exactly the same
   as the grip on it. If the field still runs the dry line in a downpour, say so — that means
   the fix did not reach you.

- **Virtual safety car and safety car, any race.** Hold the throttle flat. The game holds you
  to the limit, and the other nineteen to the same one: nobody should come past, and the gap
  to the car ahead should stay about what it was. The exceptions are a car that is broken or
  has stopped, and one that race control has told to hand a place back.

---

## 3. Career

**Career → create a driver → F3 → race a season.**

- **Four guests.** Neil, Jet, Nell and Mara each have a story of five conversations, and
  one of them is telling it at a time. A driver who started as a **simulator racer** or
  **late** meets Mara first; from **karting** or as a **mechanic** it is Nell. The first
  one turns up from the third race on: in your first season, or in your second if you
  began late or as a mechanic. Ten races after one has finished, the next one comes.
  Nell and Mara find you after a race, simulated or driven. Jet, and Neil most of the
  time, find you on your way into a **Race Weekend**. **People** in the career has a page for each of them, and it
  remembers what you answered. Reload before answering: they ask the same question.
  - **Nell** (*The long way in*): green top, round glasses. If you teach her to pat the
    wheel and she gets the drive, watch her do it again.
  - **Mara** (*Two clicks*): blue suit, black curls. She lets you by in the simulator.
  - **Jet** (*Not yet*): you sit next to her in the van, and the world goes by outside.
  - **Neil** (*Yours sincerely*): answers your post. Office, bus stop, car park, garage.
- The **podium** now fires after a simulated round — flag → rostrum → press room →
  paddock. You had never seen this; it was built and unrouted (#13).
- **Paddock → Into the garage** shows the garage scene with your car in it (#38).
- **My Team**: budget, cost cap, factory departments, engine contracts, a team-mate, the
  livery editor, the newsroom. Founding a team and coming back to it via `Continue`
  should work — that path used to save your career **filed under nobody** (#23).
- **Team principals** are 42 different people across F1/F2/F3. Every one used to be the
  literal string `"Pit wall"` on the real grid (#18).
- **The people have bodies now (#22).** On the podium: both arms up, a trophy held in a
  hand, champagne in the other, legs, race boots. At the press desk: hands on the desk,
  race suits with a collar, a yoke, a belt and sponsor blocks. In the garage: the
  principal standing whole in the foreground and three crew behind the bench. Until this
  landed the podium arm was a single stick with the trophy stuck to the end and the
  garage crew were torsos with no arms at all. **On a phone held sideways** the press
  room now sits beside the question instead of pushing the answers off the bottom.

**Driver ratings, the market, contracts, accolades and recognition (#77).** New, and the
whole of it hangs off two buttons on the career hub: **Driver Details** and **Driver
Market**.

- **Driver Details → Contracts.** Three figures — Target, Current, Retain Seat — and a
  chart of your rating over the race weekends you have run, with the target line in green
  and the retain line in amber across it. The chart is empty until you have raced at
  least once; that is correct, not a bug.
- **→ Accolades.** Five lifetime counters — race starts, top-ten finishes, podiums,
  championship points, championship top fives — each with three tiers and each naming the
  attribute it lifts. Click a card to read it.
- **→ Rivals.** Everybody who has taken an interest, with the head-to-head and a heat
  meter. **Declare** raises the heat and marks it, which is what the newsroom reads.
  `Career.declareRivalry` had been built and reachable from nowhere.
- **→ Recognition.** You against the other side of the garage, as a split percentage, with
  the perks each threshold unlocks. *A morning at the factory* spends a preparation slot,
  lifts every department's morale and counts toward the split.
- **→ Driver Ratings Graph / Driver Rating Comparison.** All five attributes over the same
  weekends; and a pentagon comparing you against anybody in the championship, with market
  value, base salary and buyout for both.
- **Driver Market.** The whole championship, sortable on any column, with a detail card
  down the right. In My Team this is also where you sign the second car — the old Team HQ
  driver market is **gone**, deliberately, because two markets would have disagreed about
  what a driver is worth.
- **The ratings reveal** fires between the podium and the paddock after a race, and is
  also reachable from Driver Details → **Ratings**.

**What to look for, because this is the part that would be a lie if it were broken:** the
rating must MOVE. Race a season and watch it; win and PAC and RAC should climb, retire and
AWA and FOC should fall, and the chart should show it. It is the same number the
simulation races — there is no second copy of a driver anywhere.

**Known not to be reproduced from the reference, and stated rather than substituted
quietly:** the flags on the market table and the chart's x-axis are this game's
three-letters-on-two-colours nation plate rather than drawn flags (an approximated flag
is visibly the wrong flag — the argument is in `DriverPortrait.ts`), and every face is
generated rather than a likeness. The overall RTG is this simulation's own weighting, not
F1 Manager's; theirs cannot be reproduced from the three worked examples in the
reference and guessing would have been fiction.

**Known and not built:** sponsors as a system, publicist/marketer/PA/manager/agencies.
Tracked on #23.

---

## 4. Radio, HUD, cameras

- **Radio card** — square, top-left, typed out. One **male** voice; **your own lines are
  typed but not spoken** (you don't hear your own voice in your ears). The card is
  readable at desktop and portrait — it used to be off-screen at both.
- **Cameras** — `C` cycles. `driver` is the view from behind the visor; `cockpit` and
  `onboard-t` are the roll-hoop pods. **Mirrors work**, including the sky in them, which
  was clipped out entirely until recently.
- **The cockpit should not move when the road does.** Drive up Beau Rivage at Monaco, or over
  Eau Rouge, in `driver` or `cockpit`. The **horizon** must rise and fall with the gradient —
  that is the road — but the **steering wheel, the halo and the mirrors must not move at
  all**, because they are bolted to the car you are sitting in. Until now they slid up and
  down the frame by a fifth of its height on any real gradient: the camera was taking the
  car's pitch and roll with the wrong sign, so on an 11° climb it was 22° out of line with the
  car it is mounted on. If you ever see the wheel rim drift up the screen on a hill again,
  that is the same fault back.
- **Track judder** — most visible at **Spa, COTA, Zandvoort**. Bahrain and Monza are flat
  and always looked fine, so they prove nothing either way. **Re-measured on merged `main`
  and closed (#9).** All three things that used to step are now drawn smoothly: a car in
  plan (drawn-step spread 200.0% → 0.0% at every steady rate), the world's height (125.1mm
  → 12.0mm of per-frame second difference against a 20mm bound), and the safety car
  (55.7mm → 3.8mm). If you still see the track lurching at Spa or COTA, that is a new
  fault and worth a recording.

- **The race-control banner (#15) — FIXED, and worth looking at against
  `reference/target/77.png` yourself, because that image is the specification.** Cause a
  bulletin: go off the track, or stop on the racing line and wait for the double yellows.
  What you should see, left to right: a **red block with crossed flags**, then a **black
  block with the governing mark**, then the message on a **neutral near-black** ground with
  the **flag state in red** on the first line or two and the facts under it in **white, one
  per line**, then a **red block on the right with the bulletin's number in it in black**.
  It should NOT open with the words `RACE CONTROL:` — the reference does not, and the mark
  block is what tells you whose voice it is.
  **A red flag, a yellow flag and a note are now three different graphics**: red, yellow and
  a pale grey. They used to be identical — `.hud-control.tone-urgent` styled nothing at all,
  so the most serious thing race control can say drew exactly like a track-limits note.

**Known faults:** the radio writing pool is 41 exchanges — bigger than it was, not enough
for a race distance (#61). **A penalty banner** — the segmented one with the sentence set
large across it — is unchanged, because `77.png` is a red-flag frame and has no penalty
banner in it to copy. If you have a broadcast still of one, send it.

---

## 5. What is knowingly not done

Do not spend time reporting these; they are on the list with measurements.

| | issue |
|---|---|
| **A WET RACE IS A BLOODBATH.** New, and only visible because it can now rain at all: an eleven-lap wet race at Spa loses **6 cars of 20**, has **59 car-to-car contacts** against 3 in the dry, needs **5 safety cars**, and put the driven car in the gravel. The wet grip model, the AI's wet pace and the wet racing line are all being used in anger for the first time. **If you get a wet race and it feels like a demolition derby, that is this — do not report it separately** | **#26** |
| Leaderboard: the row is **0.104 of the panel's width tall against the reference's 0.171**, because 20 rows at the reference's spacing needs 725px of board and a 900px screen with a radio rail has ~580. A straight trade against showing all 20 cars — **your call** | **#76** |
| Leaderboard: the type is **Titillium Web**, not Formula One's own face (proprietary), and the mark reads **`F1SIM`**, not the F1 logo (trademark) | **#76** |
| Leaderboard: a **race** board shows gaps and no lap-time column, because that is what the reference shows. Whether a race should also show lap times is **your call** | **#35** |
| Q2 runs 20 cars | **#74** |
| Cars phase through each other in the pit lane | **#75** |
| **An idle player in the first garage stops the whole field leaving the pit lane** — 0 of 20 out after 15 min at Monza | **#83** |
| ~~Every car sits level on a road that is not level~~ — **fixed**. Was up to 409mm of tyre under the asphalt at Monaco, 396mm at Zandvoort, 341mm at Spa; now 80 / 34 / 27mm, and 10 of 11 circuits are within 5.3mm of what the road MESH itself allows | **#71** |
| **The drawn road is up to 113mm away from the surface cars are placed on, between node rows.** A corner's road quad fans and is not planar, so its diagonal split lifts or drops the drawn triangles in between. Worst at Suzuka, Monaco, Zandvoort and COTA. This is what is left of #71 and it is a road-mesh job, not a car one | filed under **#71** |
| ~~**IT NEVER RAINS.**~~ — **fixed**. It had never rained on any seed at any circuit (0 of 440 sessions reaching even "Damp"); the floor in the weather model caught rain on the way *up* as well as on the way down. Fixing it alone would have put **98.5% of sessions in the rain**, so the schedule was calibrated with it: **14.55% now, one session in 6.9**, weighted by circuit. Two loose ends, both in the front end and neither fixed: the **`Simulate Race`** button still rolls the raw `rainChance` (25.7% calendar mean, 11 points wetter than a driven session), and the **`Rain risk` percentage** the briefing prints is that same raw weight, so it reads about 3× high | **#97** |
| The rain also works on demand: **`?wet=0.9`** on the dev-server URL forces standing water before the lights go out, and everything downstream — spray, the wet line, the crossover, the pit wall's call — is live from there | |
| **A full-distance race is interrupted seven times.** Measured at 52 laps, Silverstone, F3, P18, medium: **7 safety-car or VSC periods and 35% of the race neutralised.** Real F1 averages well under one a race. It is downstream of the cars retiring, so it closes when that does | **#26** |
| **IT NEVER RAINS.** Not on any seed, at any circuit, in any session — measured 0 of 440 circuit×seed sessions reaching even "Damp". A rate limiter in the weather model snaps the rainfall back to zero faster than it can build at the rate the game steps at, so the sky is permanently dry. Every weather probe passes because they all force the rain on directly, which is the one thing the game itself never does. **Do not spend time trying to get a wet race** — you cannot, and the fix needs the how-often-does-it-rain schedule calibrated at the same time, or three races in four would be wet | **#97** |
| The rain that *is* there works, and you can see all of it: **`?wet=0.9`** on the dev-server URL forces standing water before the lights go out, and everything downstream — spray, the wet line, the crossover, the pit wall's call — is live from there | |
| **A full-distance race is interrupted five or six times and about a third of it runs behind a safety car.** Measured at 52 laps, Silverstone, F3, P18, medium: **5.38 SC/VSC periods and 31.3% of the race neutralised.** Real F1 averages well under one a race. **This was said to be downstream of the cars retiring and it is NOT** — the damage-cascade work halved the retirements and the neutralised share went *up*, 23.9% → 31.3%, on a flat deployment count. The beachings that vanished were push-recoveries; what is left is accidents, which need a crane and a debris sweep, so the race is stopped less often and for longer. It needs its own work | **#26** |
| **Cars still leave the road about ten times each per race** — 205 excursions over a 52-lap Silverstone race, up slightly from 183 before the damage work, though **98% of them now rejoin** (was 94%) instead of ending in the gravel. More than half of what still retires is a healthy car on good tyres that simply left the road, which is AI path-tracking rather than damage | **#1**, **#30** |
| ~~The drawn road is up to 113mm away from the surface cars are placed on, between node rows~~ — **fixed**. Was 85.7mm at Spa, 82.7 at COTA, 78.7 at Monaco, 56.8 at Zandvoort; now 1.5 / 1.4 / 1.6 / 0.7mm on all eleven circuits, and `probe:banking` can see between the node rows at all, which it could not before | filed under **#71** |
| ~~Suzuka's crossover draws two roads 0.159m apart and neither leg is a bridge~~ — **fixed**. The two legs are 7.92m apart now, which is what the real overpass has. It did not move the lap-time solver at all | **#37** |
| ~~**A white line carries almost no surface relief**~~ — **decided, and it is correct.** Ours is 0.66° of facet slope against the asphalt's 1.86°, a ratio of 0.357. Measured off your own `reference/target/90.png`, the painted kerb blocks in that frame carry **0.32–0.50** of the asphalt beside them — so a white line really is a smooth film there too, and the paint stays as it is. It is now guarded by a **ceiling** rather than left exempt: wind the paint's bump up toward the road's and `probe:kerbs` goes red. **If it still looks wrong to you in motion, say so** — this was measured on a still frame, and the half that is not built is `probe:grain` masked to the kerb instead of the road | **#86** |
| No over-wheel winglet (deleted, not repaired — it could not attach at any radius) | **#67** |
| AI pace off the solved reference lap. **Re-measured 2026-08-04: the sweep's mean is 1.335 and 10 of 55 races fail** — and 7.5 points of it is a reference lap no driver in this car can reach, so the part that is really the AI is **1.176**. That last number went the WRONG WAY on purpose: the corner-exit defect it was chasing turned out to have been silently absorbed by the AI's throttle constant, and re-deriving that constant honestly costs solo pace and buys race stability. The full trade is in PROJECT.md §7 | **#1** |
| ~~The racing line can still read GREEN while the car is past its grip, on four circuits~~ — **fixed, and it was never the display**. `probe:racingline`'s own colour classifier had a hole between green 0.35 and 0.45, right in the middle of the amber-to-red ramp, and resolved it as GREEN — so a road drawn a deep orange (1.00, 0.41) was scored as "you are fine". The probe's driver then acted on that and drove into the corner it went on to blame the overlay for. 4 failures → **0**, with a sweep proving **0 band edges moved**. **If the line ever looks green to YOU while the car is sliding, that is a new fault and worth a recording** | **#30** |
| ~~The halo is near-black and loses its outline against a dark background~~ — **fixed**. The crown of the hoop is now painted in the team's own colour, as `76.png` and `90.png` both show; the pillar and the underside stay black, as `76.png` also shows. Measured on 11 circuits × day/night × two onboard cameras and behind ten teams' cars | **#34** |
| **A dark-liveried car gets a dark halo, and on the darkest liveries the paint buys very little outline.** A purple, a navy and a dark red on the grid draw only 4.7–12.7 display levels brighter than the old black. That is what a dark car's halo really looks like — the Aston in `90.png` is a dark green halo on a dark green car — so it is reported rather than "fixed". **If it looks wrong to you on a particular team, say which, and the rule can push dark bodies onto their accent colour instead** (which is what the black Mercedes in `76.png` does with its teal) | **#34** |
| Sparks at Suzuka/Zandvoort still run 3.4s at a stretch (was 10.4s) | **#11** |
| Career screens (ratings, market, accolades) not built | **#77** |
| Podium/press bodies: **the head does not turn with the body**, so a panel of three all face the camera from the neck down; there is no applause pose — the one written for it draws folded arms and is named `folded` for that reason; nothing is animated. The three defects that were on this line — a stick arm, armless crew, hands hidden by the desk — are **fixed** | **#22** |
| ~~The **3D pit crew** in the pit lane is a different rendering path and #22 did not touch it~~ — **done separately**. The twenty-one crew were **one figure drawn twenty-one times**: 0.0cm between the tallest and the shortest, identical build, identical flat team colour on every part of them including the boots and the visor, and **0 of 21** down on one knee. Now 17.7cm of stature spread, 1.36× between the heaviest and the lightest, 16 different kits, and **21 of 21** on one knee — 11 on the left, 10 on the right | **#24** |
| **The pit crew's kit is a team colour plus a charcoal and an off-white, and nothing else** — no sponsor blocks, no numbers, no second team colour. `reference/target/89.png` has all three. The wordmarks are an IP question (PROJECT.md §3); the rest is just not built | **#24** |
| **Nobody in the pit crew turns their head.** The helmet is its own part now, which is what turning it would need, and it is not wired to anything | **#24** |
| **The crew figure is 1.66m to the top of the helmet where its own source comment says 1.78m.** Found by measuring it. Not corrected, because the crew's stations, their reach to the hubs and the jack handle's length are all authored against the smaller figure — it is a re-authoring job, not a constant | **#24** |
| **The paddock is unchanged and was deliberately cut from #24.** The garages have team-coloured kerbs and pier faces and nothing else in them: no equipment on the floor, no signage over the opening, no real depth. The crew standing in the bays and on the pit wall ARE all different people now, which came free with the pit-crew work | **#24** |

---

## 6. The automated suite

The probes are the CI. There is no hosted runner.

```bash
npm run typecheck     # both projects, incl. scripts/
npm run validate      # tracks, physics, race, qualifying, integrity, world, flags
npm run regress       # lap counting, classification, session exit, career flow
npm run probe:smoke   # 39 front-end screens; 39 required routes since #77
npm run probe:ratings # the driver ratings model: does it move, does it predict
```

**`npm run build` had been failing on `main`, and so had every probe that builds the site
before driving it** — `probe:grain`, `probe:sharpness`, `probe:graphics`, `probe:autotier`
and the rest. A comment in `src/ui/styles.css` contained a directory name ending in an
asterisk and a slash, which closes a CSS comment; six lines of prose then parsed as CSS
and the minifier rejected the file. `vite dev` does not minify and the browser skipped the
garbage silently, so the game looked fine and only shipping it was broken. Fixed on this
branch. **If `npm run build` ever fails again, read the first error rather than the last —
the stack is thirty lines of bundler internals and the one useful line is at the top.**
**`npm run build` is BROKEN right now, and so is `probe:grain`.** One comment in
`src/ui/styles.css` line 162 contains the text `titillium*/`, and `*/` ends a CSS comment —
so everything after it is read as CSS and the minifier stops with `Invalid empty selector`.
It has been that way since the timing-board work landed on `main`; `npm run dev` is
unaffected (the dev server does not minify), so you can still play the game. `probe:grain`
does a real production build before it opens a browser, so **its "132 / 0" cannot be checked
until that comment is fixed.** One character. Nobody is on it.

**Run these on a quiet machine.** Nearly every probe in this project drives headless
Chrome, and under load they do not fail — they *time out*, which reads like a failure and
is not one. Load average above ~8 makes the numbers worthless. This has cost real time
repeatedly and it is why issue #25 existed at all.

**The exception, and it is worth knowing which probes it covers.** `probe:racesweep`,
`probe:envelope`, `validate:race` and the `diag:` scripts are node-only: no browser, no
wall-clock deadline anywhere in them, and every seed is stated. Under load they get *slower*
and they do not get *different*, so a number from one of those is trustworthy on a busy
machine. Everything driving Chrome is not.

Useful individual probes:

| command | proves |
|---|---|
| `probe:blockage` | a stopped car does not freeze the race |
| `probe:cascade` | **racing contact wears the car; it does not destroy it.** Repeated ordinary contact must not walk a component to its structural floor, and a written-off car must still be written off; what a race's worth of contact costs `baseMu`; a car crawling out of the run-off under its own power is not retired for being slow, one that has stopped still is, and one that potters about off the road for ever still gets ended. `CASCADE_BREAK=ratchet` puts the pre-fix damage model back (12 failures); `CASCADE_RACE=0` skips the two full-distance races and runs in seconds |
| `probe:gearbox` | a number key does not trap the gearbox |
| `probe:handling` | the keyboard can hold a lane |
| `probe:graphics` | the quality setting reaches the GL context |
| `probe:carrig` | every car part attached, nothing interpenetrating (146 parts) |
| `probe:halo` | the halo is painted in the car's own colour rather than the shared near-black — the same frame drawn twice, one texel of the livery apart, on 11 circuits × day/night × two onboard cameras and behind ten teams' cars |
| `probe:hudstrip` | the race-control banner matches `reference/target/77.png` block by block — and a red flag, a yellow flag and a note are three different graphics |
| `probe:effects` | sparks, skid marks and the rear lamps fire when they should **and not when they should not**; the four wing actuations reach the grid |
| `probe:crashrest` | a wreck stops moving, and every car — running or wrecked — lies ON the road rather than through it, on all 11 circuits |
| `probe:people` | 42 principals, all different, all reachable — **and every limb of every body, measured off the drawing**: 3,615 checks (576 of them the pre-#22 ones). `PEOPLE_LEGACY=1 npm run probe:people` runs it against the body as it shipped before #22 and fails 276 of 1,471 |
| `probe:banking` | cars stand on the asphalt that is DRAWN — and, since the road-surface work, **between** the mesh's node rows as well as on them, which is where an 85mm error had been hiding behind a probe reporting 0.000m |
| `probe:kerbs` | how much of a lap is kerbed — and that every surface which claims to have relief still HAS it: the band limit that fixed the road's speckle is shared by the kerbs, the grass and the run-off, and nothing measured them until now |
| `probe:people` | 42 principals, all different, all reachable |
| `probe:pitcrew` | the stop you asked for still happens if you miss the box, the pit lane cannot penalise you for a speed its own limiter is holding you at — **and what a crew member is made of, measured off the drawn triangles**: twenty-one different builds, one knee down, a kit that is not one flat colour. `CREW_LEGACY=1` runs it against the figure as it shipped and fails 11; `CREW_ONLY=1` runs the anatomy alone in about a second instead of the ten minutes the engine sections take |
| `probe:envelope` | the car does what the lap-time solver and the racing line say it will |
| `probe:racesweep` | 55 races. **Slow — 20+ minutes, and an hour on a busy machine** |
| `probe:qualiretire` | a crash in qualifying does not take the screen |
| `audit:circuits` | photographs 11 circuits × 7 camera modes |

**Known-failing, expected** — every number here re-measured on merged `main` on 2026-08-04:
`probe:framing` **5** (3 panes at 22.2–22.4% against a 22.0 bound already violated on `main` at
22.6; 2 Monaco horizon rows at 51% against 34–50, where 51 is the *correct* number for a car
climbing Beau Rivage — band questions, neither loosened) ·
`probe:crashrest` **1** (Monaco s=336, a 9.2m centreline radius on a 10m road) ·
~~`probe:racingline` **4**~~ **now 0** — the four were a hole in the probe's own colour
classifier, not the display; see §5 ·
`probe:racesweep` **10 of 55**, five of them `monaco: fastest lap ~149% of reference` and
three of them Spa (#1) · `validate:race` **3** (the cause is a single `throttleShare` where the physics wants an ERS-aware function — **#103**) — Monaco 150%, Spa 154% and an 81.1s Spa
spread, against **2** on clean `main` (Monaco 150%, COTA 145%): **Spa is a knowing cost of
the throttle-share change, explained in PROJECT.md §7** ·
`probe:racelog` **at `RACELOG_LAPS=full` only** (#26 — the quarter-distance
run passes) · `probe:stewards` **1** at 9.7 penalties against a bar of 8 (identical on clean
`main`, never previously recorded) · `probe:grade` **4 of 16**.
`probe:racingline` **4** (#46 — green still asks 103–107% of the car's grip; it was **28.7%**
before #1's work, and what remains is the *colouring* rule) ·
`probe:racesweep` **11 of 55** and `validate:race` **2** — `monaco: fastest lap 150%` **and
`cota: 145%`** (#1) · `probe:racelog` **at `RACELOG_LAPS=full`**, and **since #97 at quarter
distance too** — see below · `probe:stewards` **1** at 9.7 penalties against a bar of 8
(identical on clean `main`, never previously recorded) · `probe:grade` **4 of 16**.

**Two numbers in the paragraph above were stale and are corrected here**, which is §4's rule
again: `validate:race` was written down as **1** failure and measures **2** on `main` today
(Austin joined Monaco), and `probe:racesweep`'s mean lap/reference was written as **1.3131**
and measures **1.3284**. Both re-run on this tree on 2026-08-04 before being quoted.

**`probe:racelog` is NEWLY red at quarter distance, and it is the rain (#97).** Eight races;
exactly one of them — Spa, seed 20260729 — now rains, and that one race goes from 0
retirements to **6 of 20**, from 3 car-to-car contacts to **59**, and from 0 safety cars to
**5**. The eight-race mean goes 8.63 → **15.63** contacts against a bar of 12.0. **The bar
was not moved.** It had never been possible to see this because no race in this project had
ever been wet. **A wet race is currently a bloodbath and that is the next piece of work** —
it is the AI and the tyre model, not the weather.

**Nothing above was loosened to get there** — `probe:racesweep`'s `ratio > 1.45`,
`offTrack > 90` and `spread > 70` are untouched, and `probe:racingline`'s colour bands were
proved not to have moved by a sweep of every colour the ramp can draw.

**`probe:pitcrew` was RED on `main` and this list had never recorded it — the fifth time
that has happened in this project.** Measured on merged `main` at `0c39917` on 2026-08-04:
**2 failures**, both `Monza / nobrake`, and issue #24 had them written down as **6** against
a different approach. **Fixed** — see PROJECT.md §6, "A missed pit box was unrecoverable".
The substantive one was a real gameplay defect: serving a drive-through penalty silently
wiped a tyre stop you had asked for and not yet had. It is **0** now, and the probe carries
two new sections: an anatomy section that fails **11** checks against the crew figure as it
shipped, and a staged drive-through section that the recovery fix had no failing test
without. With all three fixes reverted the probe reads **8**, so `main` was carrying four
times the defect anybody had counted.

**Two more that this list had never recorded, both confirmed identical on clean `main` by a
controlled run on 2026-08-04** — so they are pre-existing and neither is a regression:
`probe:drivability` **4 of 8** (turn-in 0.658s against a 0.35s bar, free-yaw decay 0.34
against 0.40, one hands-still case diverging, and 0.27s of departure warning against 0.30 —
all four are #46's *"the car is gliding"* and *"it randomly starts oversteering"* stated as
numbers) · `probe:handling` **1**. **`validate:race` was recorded here as 1 and measures 2**,
which is the same species of stale number §8 keeps a list of.
`probe:racingline` **4** (#46 — green still asks 103–107% of the car's grip; it was **28.7%**
before #1's work, and what remains is the *colouring* rule) ·
`probe:racesweep` **11 of 55** (#1) · `probe:racelog` **at `RACELOG_LAPS=full` only** (#26 —
the quarter-distance run passes) · `probe:blockage` **1** (`monaco [held]`: 2 cars past a
stopped car in 90s against a floor of 2.5 — identical on clean `main`, never previously
recorded) · `probe:grade` **4 of 16**.

**Two entries above were wrong and were corrected on 2026-08-04 by running them:**

- `validate:race` is **2, not 1**. On a pristine `main` it fails `monaco: fastest lap 150%
  of reference` AND `cota: fastest lap 145% of reference` — both #1. This file had recorded
  only the Monaco one for as long as the entry existed. **On the `damage-cascade` branch it
  is still 2, but COTA's has changed character**: the pace bar passes there now
  (2:18.625 → 2:07.992) and what fails instead is `cota: 187.9s spread between fastest and
  slowest car`. That is attributable to the damage-model change and not to the stranded one
  — measured by disabling the latter and re-running, which reproduces it byte for byte —
  and `slowestCarBest` counts retired cars as well as finishers. Not isolated further.
- ~~`probe:stewards` **1** at 9.7 penalties against a bar of 8~~ — **now PASSES**, on the
  `damage-cascade` branch, without its threshold being touched. Confirmed failing on a
  pristine `main` first (`even the optimistic end of the full-distance estimate is 9.7
  penalties`, 6.5 implied over a 3.4–9.7 range); after, **2.7 implied over 0.5–4.9**. Fewer
  car-to-car contacts is fewer incidents on the bench. See PROJECT.md §6, "The damage
  cascade".

**New, and red on purpose:** `probe:cascade` **1 of 4 sections** — §4 reads **5.5 of 20 cars
a race ground under 0.50 on a component while still racing, against a bar of 4**. The bar is
derived from the sport and was NOT moved to make the branch that introduced the probe pass;
the first version read 5 on one seed, which is one car either side of a decision, so the
*measurement* was improved to two seeds and a mean and it read 5.5. Sections 1–3 pass.
See PROJECT.md §6/§7 under #26.

**Green as of 2026-08-04, and worth knowing because several were red for a long time:**
`shoot:panels` **0 rail + 0 mirror** · `probe:banking` PASS *including between the mesh rows* ·
`probe:grain` **132/0** · `probe:people` **3,615** · `probe:fieldsize` **0** · `probe:weather`
**0** · `probe:smoke` **32/32 routes** · `validate:flags` PASS · `npm run build` PASS ·
`probe:hudstrip` **46/0** (new, #15) · `probe:assets` **37/0**
with the byte-identity guarantee intact · `probe:carrig` **146 parts in 1 cluster**.
`probe:grain` **132/0** · `probe:kerbs` PASS *including the new paint ceiling* ·
`probe:people` **3,615** · `probe:fieldsize` **0** · `probe:weather` **0** *and §3c asserts
now* · `probe:framerate` PASS · `probe:strategy` PASS · `probe:attrition` PASS ·
`validate:tracks` PASS · `validate:world` PASS · `probe:smoke` **32/32 routes** ·
`validate:flags` PASS · `npm run build` PASS.

**`probe:racesweep`, re-baselined on `main` 2026-08-03 and AGAIN on `ae6c981` 2026-08-04** —
the numbers in issue #30 are stale and several of them are fixed:

| | issue #30 as filed | 2026-08-03 | `ae6c981`, 2026-08-04 | this branch |
|---|---|---|---|---|
| races failing | 13 / 55 | **11 / 55** | **11 / 55** | **10 / 55** |
| mean lap/reference | 1.3662 | 1.3131 | 1.3284 | 1.3351 |
| Monaco fastest | 151–175% | 148–150% | 148–150% | 149–150% |
| Monaco off-track | 107–123 | under the 90 bar | under the bar | under the bar |
| Silverstone | failed 2 seeds | passes all five | **1 of 5 fails, 160%** | passes all five |
| mean spread | — | — | 30.98 | **26.40** |
| mean retirements | — | 0.84 | 0.62 | 0.73 |

Nothing in the 2026-08-03 branch made those move — #10 (fuel), #4 (centreline easing) and the
`aeroBalanceFront` change did, and nobody had re-run the sweep afterwards.

**The third column is the one worth learning from.** The failing COUNT is identical to the
day before and three of the rows underneath it are not: the mean is 1.5 points worse,
Silverstone is back on one seed, and three SPREAD failures appeared that the earlier run did
not have. **A count that has not moved is not evidence that nothing has moved.**

**`probe:grade` needs shots first**, and it takes a tag:

```bash
SHARP_TAG=after npm run probe:sharpness    # shoot into sharp-out/after
npm run probe:grade                        # judge those against reference/target/
```

It compares median luma, RMS contrast, saturation and white balance against **your own
reference frames**. Currently **12 ok / 4 failed**, and the four are honest residuals, not
regressions:

| | ours | reference | note |
|---|---|---|---|
| Zandvoort exposure | 123 | 81 | a grade cannot manufacture dynamic range — the reference holds median 81 *with* an RMS of 57.1, and every exposure this renderer can take trades one for the other |
| Monza exposure | 139 | 89 | Monza is **50 code values brighter than Zandvoort under identical settings** while the two references differ by 8. **Undiagnosed** — reported rather than averaged away |
| Monza saturation | 0.258 | 0.146 | same cause |
| Monza balance | −28.9 | 1.1 | same cause |

Note `reference/` is gitignored, so a fresh clone has no specification to measure against
and this probe can only say so — it cannot pass.

---

## 7. Reporting

Screenshots and recordings are by far the most valuable thing you send — PROJECT.md §2
records that nearly every serious bug in this project was found that way, and today alone
your screenshots produced #45, #46, #47, #48, #54, #58, #73, #74, #75 and #76.

For recordings: **save to `~/Desktop/f1/`** rather than the Desktop. macOS
blocks shell access to `~/Desktop`, so a recording left there cannot be read — that has
already cost one video.
