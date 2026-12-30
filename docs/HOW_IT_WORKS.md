# How it works

For whoever reads or changes the code. The [README](../README.md) is the tour of the game.

---

## Presentation

Most of what follows is generated while the game runs. What is loaded from files is the
car, the people, the ground and wall textures, and the voices; `LICENSES.md` says where
each one comes from, and `tools/` holds the scripts that build them.

**Audio** (`src/audio/`). The engine is synthesised on the audio thread, one pressure
pulse per cylinder firing, from the crankshaft speed the physics reports. Around it:
turbo, wastegate, overrun, limiter chop, tyre squeal driven by contact-patch slip
speed, aero noise rising with v², and the nearest rivals as distance-attenuated,
Doppler-shifted voices. The spoken voices are recordings, made ahead of time by
`tools/voice/` and put through a radio or a commentary box as they play.

**Particles** (`src/render/ParticleSystem.ts`). Simulated entirely on the GPU: each
particle stores its birth state and the vertex shader evaluates a closed-form
trajectory with exponential drag, so the CPU touches a particle once, when it spawns.
Tyre smoke, dust, gravel, rain spray, sparks and exhaust flame.

**Skid marks** (`src/render/SkidMarks.ts`). A preallocated ring of quads stamped when
a tyre slips, drawn in one call, never rebuilt.

**Surface detail** (`src/render/SurfaceDetail.ts`). World-XZ projected grain, bump
and roughness break-up injected into the standard material, so it keeps real shadows,
the environment probe and fog. Two incommensurate tiling scales, so the texture's
repeat period is never visible down a straight.

**Sky** (`src/render/Renderer.ts`). A five-octave fbm cloud deck projected onto a
flat plane above the viewer, so the clouds foreshorten toward the horizon the way a
real deck does. Domain-warped for wispy shapes, shaded by the density gradient
toward the sun, and its coverage follows the weather — a wet race is genuinely
overcast.

**Racing line** (`src/render/RacingLine.ts`). Drawn from the same `lineOffset` and
`targetSpeed` the AI drives on, and coloured green-amber-red by whether the car is
arriving faster than each point ahead will take, given the road left to brake in.

**Post-processing** (`src/render/PostFX.ts`). Bloom before tone mapping — the order
matters, since scattering is proportional to real radiance and a tone-mapped spark is
indistinguishable from white bodywork. Then radial speed blur, chromatic aberration
and vignette in one pass. Disabled entirely on the low-quality tier.

Effects read quantities the physics already computes for its own purposes, so they
cannot disagree with the handling: the smoke that appears when you lock a front is
drawn from the same slip speed that is costing you braking distance.

---

## What makes it a simulation

The claim worth defending is that nothing important is faked. Specifically:

**Grip is load-sensitive, and load comes from downforce.** Cornering force is
`mu * (m*g + cl*v^2)`, so the car is planted at speed and nervous when slow. That
single term is why an F1 car takes a 500m-radius kink flat out and why the last
100 km/h of a braking zone is where it runs out of grip.

**The friction circle is enforced per axle.** You cannot brake at the limit and
turn at the limit at the same time. Front and rear slip angles are independent, so
understeer and oversteer are emergent states rather than flags.

**Exceeding the grip budget costs grip.** A sliding tyre delivers about 78% of
peak, which is why locking the fronts costs 8.8m of stopping distance in this model,
and why feeding the throttle in off the line (2.66s to 100 km/h) beats flooring it
(3.26s). Brake and throttle modulation are skills the sim actually rewards.

**Tyres have three separate degradation mechanisms**, because collapsing them into
one "tyre life" bar removes the strategy: temperature (responds within a corner,
peaks inside a window, falls away on both sides), wear (irreversible, nearly flat
to 40% then an exponential cliff), and surface condition (flat spots and graining).

**The AI drives the same car through the same physics.** Five inputs — throttle,
brake, steer, wings, battery — no grip bonus, no rubber-banding, no scripted lap times.
When an AI car is quicker it is because its driver's skill parameters let it commit
closer to the limit, and it computes that limit from its own live grip and
downforce. A car on worn tyres in dirty air on a damp track slows down because the
force balance says so, not because a difficulty slider said so.

**The Formula 1 car is the 2026 one** (`HybridRules.ts`, `StraightZones.ts`): 400 kW of
engine and 350 of electricity that fades out from 290 km/h, and wings that open at both
ends on the straights, for everybody, on every lap. A car within a second at one line a lap
has Override until it comes round again: full electric power to 337 km/h. The battery is
charged by braking, by lifting and at part throttle, and a lap can empty it.
`npm run probe:car2026` drives all of it. Formula 2 and 3 are other cars and keep their DRS.

**Physics runs at a fixed 120Hz** on an accumulator, decoupled from rendering. A
lap time is therefore identical on a 60Hz phone and a 144Hz monitor.

---

## Weekend format

A full weekend runs FP1, FP2, FP3, Q1, Q2, Q3 and the race, defined in
`src/race/WeekendFormat.ts` so the headless probes test the format that ships.

Qualifying is a real knockout. Q1 runs the whole field and eliminates the slowest
five, Q2 runs the surviving fifteen and eliminates five more, Q3 is a ten-car
shootout. Eliminated cars keep the slots they earned, filled in from the back — so
the grid assembles from the rear as the session progresses.

Every session that is not a race start begins in the garage. The computer's cars stand
behind their doors, nose to the lane, and each has a plan (`src/race/SessionRuns.ts`):
a slow lap out, one or more fast ones, a slow lap in, pushed back into the garage, new
tyres, and out again if the clock allows. On a slow lap a car leaves the line for a
faster one behind it, yours included. How often they go out follows from how long the
session is; everybody gets a time in. Laps out and in are not timed. A session nobody
watches is driven in a hurry: one lap each. `npm run probe:sessions` and
`npm run validate:qualifying` exercise all of it without a browser.

---

## Verification

Five harnesses, run by `npm run validate`. They exist because almost every
significant bug in this project was found by one of them rather than by playing.

### `validate:tracks`

Circuits are authored as segment lists — "1.1km straight, then a 60-degree right at
28m radius" — because corner *radius* determines corner speed and corner speed
determines lap time. Authoring coordinates by eye gets the shape roughly right and
the radii arbitrarily wrong.

An authored loop does not meet itself. Closing it exploits an asymmetry in what the
errors cost: a corner's radius sets its speed, but its *angle* does not — a 70 and
an 80 degree corner at the same radius are taken at the same speed. So closure error
is absorbed primarily by redistributing corner angles, secondarily by straight
lengths, and only as a last resort by radii. Because changing one angle rotates the
whole downstream chain, that is nonlinear, and it is solved by damped Gauss-Newton
against four constraints: endpoint x, endpoint z, total arclength, and total turn
(360° × turning number, which is **0** for Suzuka's figure-eight).

Result across all eleven circuits: exact closure, exact lap length, corner radii
within 1% of authored, and solved lap times within 5.7% of real pole times
(1.7% slow on average) on a single set of physical parameters.

```
CIRCUIT         OFFIC  BUILT   TURN  CLOSE  dANG  dSTR  dRAD     SOLVED      POLE
Monza            5793   5792    360   0.00   21°   11%    0%   1:21.537  1:19.000
Spa              7004   7002    360   0.00   10°   21%    0%   1:42.231  1:43.600
Suzuka           5807   5805     -5   0.00   37°   63%    1%   1:29.148  1:28.200
```

The racing line and the speed profile are solved, not authored. Braking points are a
*consequence* of the car's grip and downforce — change the aero package and the whole
profile moves.

### `validate:physics`

Runs the vehicle model through standard performance tests against published figures:
0–100 in 2.32s, 0–200 in 4.31s, top speed 348 km/h in Monza trim and 297 in Monaco
trim, peak braking 6.9g, lateral 2.7g at 100 km/h rising to 6.4g at 300, open wings worth
30 km/h. It also asserts that locking up costs stopping distance, that a flat spot
is applied, and that `step()` allocates nothing.

### `validate:race`

Runs whole races headlessly and asks whether the result is *racing*: does the field
finish, are lap times and the spread across the field credible, do overtakes and pit
stops happen, does the finishing order correlate with car and driver quality rather
than with grid position.

### `validate:world`

Asks whether the world is a place rather than a backdrop. Every piece of set dressing
on all eleven circuits is tested against the *whole* lap — not the node it was
generated at — for standing on the racing surface or the pit lane, and reports the
tightest clearance. It also drives a car into a wall at 200 km/h and asserts that the
session ends and the damage panel says why.

### `probe:shoulders`, `probe:kerbs`, `probe:debris`

Three questions about the corners and what is lying in them, answered per node and
per circuit without a browser.

`probe:shoulders` reports how far the ground beside the road reaches at every node of
every circuit, how often it steps between neighbours, and — the number that matters —
the mean corner radius at the nodes where it runs out entirely against the mean radius
over the lap. A defect that appears at "certain corners" and never on a straight is a
function of radius, and that is a thing to measure rather than to hunt for in
screenshots.

`probe:kerbs` reports what fraction of each lap carries kerbing and how many separate
stretches of it there are, so the automatic threshold is a measurement instead of a
guess.

`probe:debris` runs whole races and reports how much carbon ends up on the circuit,
how much of it is flagged, and what fraction of a race a marshalling sector spends
under a flag as a result — which is the cost side of making debris temporary by
sending marshals to it.

### `audit:circuits`, `audit:corners`

Photograph all eleven circuits through the game's own renderer, engine and world
model, headlessly. `audit:corners` picks the tightest corners off the curvature rather
than sampling fixed fractions of the lap, stands at them, and also causes an accident
and looks at what it left.

### `validate:integrity`

Containment, in world space, with no knowledge of how containment is implemented.

From anywhere a car can be, can it see drivable ground without a solid surface in the
way — and does its path ever cross one? It drives the *player's* car adversarially:
full throttle into the barrier at three angles and two speeds, at fourteen points
round each circuit, from the track and from the pit lane. It then sweeps the entire
containment envelope geometrically and asserts that no part of it is walled off from
the road.

This replaced a probe that measured `|lateral| - (halfWidth + runoff)` — the same
spline-relative quantity the containment code itself used — and therefore reported a
clean zero-metre overshoot on every circuit while a car was demonstrably parked behind
an armco and a catch fence. A test written against the implementation's own model
cannot see a bug in that model.

### `probe:renderperf` and `probe:sharpness`

Not part of `npm run validate`, because they need a real GPU and a real browser
window. They exist because the two harnesses that photograph the renderer —
`audit:circuits` and everything before it — drive `Renderer` with a hard-coded
`dt` of 1/60 on software GL, and there are two questions that setup cannot
answer:

- **What resolution is the player actually shown?** A fixed 1/60 computes
  exactly 60fps, so the dynamic resolution scaler never moves and every audit
  PNG is shot at full resolution — whatever the game does on a real machine.
  For years it did something else entirely. `probe:sharpness` takes the
  browser's own screenshot of the composited page, at whatever scale the game
  settles on, with the simulation frozen at a fixed step count so the same
  frame comes back before and after a change.
- **Where does the frame time go?** `probe:renderperf` drives the real game
  through its `?circuit=` deep link in a headful Chrome and reads
  `EXT_disjoint_timer_query_webgl2` around each frame. `PERF_PAIR=bloom,res,...`
  toggles one factor back and forth inside a single session and compares the
  arms cycle by cycle, so a machine that is busy — and a development machine
  always is — cancels out. Without that pairing the first sweep reported
  shadows-off as slower than shadows-on.

`scripts/measureSharpness.py` turns the resulting PNGs into two numbers,
high-frequency energy and mean gradient, so "grainy" stops being a matter of
opinion. Reference footage in `reference/` measures on the same scale.

---

## Bugs these harnesses caught

Documented because each one is a trap worth knowing about, and each is commented at
its fix site.

| Bug | Symptom |
|---|---|
| Body-frame velocity integrated without the yaw-rate coupling terms | Velocity locked to the chassis, so the car could not slide; measured lateral acceleration 0.01g where it should have been 2.2g |
| `frictionCircleScale` returned a shared module-level scratch object to two callers | Front axle silently used the rear axle's scale factors |
| Lock-up flat-spotting applied per physics step instead of per second | Runaway: damage lowered grip, lower grip raised the lock-up ratio; front grip collapsed to 0.19 in 1.5s |
| AI braking scan window derived from the braking distance for the corner it was *already in* — zero on a straight | Looked 40m ahead while needing 99m; drove into the gravel every lap |
| Braking scan targeted the raw reference profile while the car held a margin-reduced speed | Braked for a speed 19% too high, arrived too fast, spun |
| Pure pursuit drives the chord, not the arc | Tighter path than the racing line through long corners; understeered wide |
| Cross-track error compared current position against the line's offset 40m ahead | Lead/lag error: turned in early and sat permanently inside the line |
| `requiredBrakingDistance` assumed full longitudinal grip | Braked late, then could not slow while already cornering |
| Tyre thermal model had almost no inertia | Sustained high-g cornering cooked the fronts 0.89 → 0.71 grip in 1.5s |
| Racing line by Laplacian smoothing | Minimises a quantity that shrinks when the path gets *shorter*, so it produced the shortest path and hugged the inside of long corners at a **tighter** radius than the centreline |
| Racing line by minimum *bending energy* — the textbook fix for the above | Same bug wearing a suit. `sum \|p[i-1]-2p[i]+p[i+1]\|^2` is curvature times the *fourth power of node spacing*, and cutting inside a corner shortens the spacing faster than it tightens the radius. Monaco's line came out at a 3.5m minimum radius against the centreline's 9.5m. Weighting each term by the inverse cube of the line's own local spacing turns it back into `integral k^2 ds` |
| Reference lap time integrated centreline spacing, not the racing line's | The solved line runs ~1.2% shorter than the centreline; that 1.2% of lap time was discarded, and every braking point was solved against the wrong `ds` |
| `TrackSpline`'s "left normal" actually points right | Kerbs rendered and detected on the wrong side |
| Barriers rebuilt position from a stale along-track value | Any car touching a barrier was pinned there for the session |
| `targetPitLap` is -1 when no stops remain, and `lap >= -1` is always true | Every car pitted every lap — thousands of stops per race |
| A car retired by damage was never marked recovered | Held a yellow forever, safety car never came in, every lap ran at SC speed |
| Contact damage rewrote the spec and compounded unbounded | Cars left with no downforce after a few nudges |
| 20 cars × ~13 meshes | 271 draw calls; no phone renders that at 60fps |
| Chase camera smoothed position in world space toward a moving target | Steady-state lag of velocity/rate — 8m at 57 m/s, so the car shrank as it accelerated |
| `tractionLimitFraction` used the power-limited force while the gearbox is torque-limited at low speed | Overestimated available force 2.7×, making a modulated launch *slower* than flooring it |
| Set dressing placed at a lateral offset from the node it was generated at, with nothing checking the rest of the lap | A circuit folds back on itself, so an offset clear of the road at one node lands on it at another — a thirty-metre building across the racing surface at Monaco with the player's car inside it |
| The barrier laid at a flat 14m (2.5m on a street circuit) from the track edge for the whole lap | Where the circuit runs back within that distance of itself, one section's armco and five-metre debris fence were built across another section's run-off. A car legally in that run-off has a wall and a fence between it and the road |
| Containment measured against the *nearest* spline node | Once a car is in the corridor between two barriers, its projection snaps to the far section, its lateral offset is small, and containment never fires. The old integrity probe measured the same quantity, so it reported zero overshoot for a car that was visibly walled in |
| Nothing outside the barrier line was solid | Cars drove through buildings, grandstands and the pit wall without a scrape |
| The dynamic resolution scaler's climb branch required more than 68fps, which a vsync-limited display cannot report | Unreachable code. Every session on every circuit collapsed to half resolution in the first two seconds — a quarter of the pixels, stretched to the canvas — and stayed there. The complaint it produced was "grainy and unclear", and it was blamed on textures for months |
| The same scaler reacted to the first two seconds of a session, which is shader compilation | 3 to 15fps for five seconds on a machine that then holds 60 without effort, and the resolution it gave away in response was never given back |
| The scaler then judged headroom on a median frame time | Under vsync a machine missing every other frame produces only 16.7ms and 33.3ms, so a bare majority of fast frames reads as a flawless 60fps. Measured at 45fps on Spa with a median of 17.2ms |
| `EffectComposer` clones the target it is given, so `samples: 4` multisampled every full-screen quad | Three quarters of the write bandwidth of every post pass discarded, on a surface with no geometric edges to resolve |
| FXAA, at 17.5ms, ran last — on an image that had already been rendered at half resolution and stretched | Paid more than the entire scene render to blur an already-soft picture |
| `UnrealBloomPass` cost 14.4ms of a 31.5ms frame, and none of it was the blur chain | Halving the chain's resolution changed the frame by 0.38ms. The cost was its two full-resolution operations — a bright-pass read of the half-float buffer and an additive blend back into it — neither of which a bloom needs |
| The ground beside the road swept at the narrower of each span's two ends | The shoulder is a per-node width allowed to change 0.6m between neighbours, so its outer edge was a staircase and nothing joined the treads. Between the vertical skirts under two neighbouring spans was an open slot 0.6m wide and as deep as the circuit is high — a hole at the apex you could see through, at tight corners and nowhere else. `probe:shoulders` finds 3357 such steps on the calendar and puts the mean radius where the shoulder runs out entirely at 20-26m against a lap mean in the thousands |
| Debris removed only when the car it came off was *recovered* | A car that loses a sidepod and keeps racing is never recovered, so its bodywork stayed on the circuit until the session ended. Six contact events in two laps left six permanent piles of flat, saturated team colour on the racing line |
| Automatic kerbing at every radius under 400m | 400m is a curve these cars take flat. `probe:kerbs` measured 42.6% of the average lap kerbed on one side or the other, 59% at Monaco — a lap that is more kerb than road |
| The world beyond the circuit was one flat quad at y = -0.62, and the circuit climbs to 58m | Everything beside the road is drawn at the ROAD's height, and a vertical skirt closed the gap down to that quad — so the skirt was as tall as the circuit was elevated, all the way round. `probe:shoulders` measured a mean face of 4.1m at Bahrain, 27.2m at Spa and a worst of 58.6m. What it looks like is a corner on a walled plateau with the ground several car-heights below, and it shows at corners because that is where the barrier stands far enough back to see past it. The ground is a height field driven by the circuit's own elevation now; the mean face is 0.97m on all eleven circuits |
| Banking applied as `-lat * tan(bank)` with no limit on `lat` | `lat` runs out to the barrier. At Zandvoort's two 18-degree corners the ground beside the road is 16.8m wide, so its outer edge was drawn 7.4m above the racing surface on one side and 7.4m below on the other — a corner cut into a hillside, with the skirt under the raised side falling from 7.4m up. The camber runs out over five metres of shoulder now, so the worst is 1.6m |

---

## Known limitations

**Circuit centrelines are surveyed; everything else about them is authored.** The
shape of each lap — corner radii, straight lengths, the sequence of direction
changes — comes from the GeoJSON traces in `data/circuits/`, vendored from
bacinger/f1-circuits under the MIT licence. Track width, elevation, banking,
kerbing, DRS zones and corner names are not in that data and are authored, keyed
by distance around the lap.

**Solved laps run 1.7% slow on average, 5.7% at worst (Jeddah).** The racing line is a
minimum-curvature line, not a minimum-*time* one: the former apexes where the corner is
tightest, the latter apexes late to trade entry speed for exit speed onto a straight.
It is also low-pass filtered over 15m before the AI follows it, because the unfiltered
optimum is not trackable.

**Braking is at the optimistic end** of published figures, because peak brake force is
applied instantly with no pedal ramp.

**On a device too slow to keep up**, the fixed-step loop caps at 8 physics steps per
frame and drops the backlog, so the game runs in slow motion rather than skipping
simulation. Lap times stay correct because they are measured in simulation time.

**Damage is repairable only in part.** A pit stop replaces the nose and the bodywork the
crew can reach; floor, suspension and power-unit damage stays for the rest of the race.

What else is known to be wrong is in the
[open issues](https://github.com/Preet37/F1Sim/issues).

---

## Layout

```
src/
  core/         fixed-step clock, allocation-free math, seeded RNG
  data/         circuits (segment DSL), teams, drivers, tyre compounds
  track/        spline, solved racing line, solved speed profile
  physics/      slip-angle vehicle model, tyre thermal and wear model
  ai/           driver FSM: LINE_FOLLOWER / OVERTAKE / DEFEND / FOLLOW / RECOVER / PIT
  race/         race engine, race control, car entries, timing, component damage
  audio/        engine, tyre, aero and rival-car synthesis, and the recorded voices
  commentary/   what the two commentators say, and when
  story/        Nineteen Letters: the script, the scenes, the people, the playable races
  podium/       the ceremony
  profile/      who is driving: name, number, helmet, face
  render/       track and car meshes, camera director, dynamic resolution
                GPU particles, skid marks, surface detail, post-processing chain
  input/        unified keyboard / gamepad / touch / tilt
  ui/           telemetry HUD, wheel display, damage panel, sector board, paddock
  career/       three championships, the ladder, the transfer market, versioned saves
  data/roster/  the real 2026 grids — the only module that names anything real
scripts/        validation and calibration harnesses
tools/          the scripts that build the car, the people, the rooms and the voices
```

The simulation layer has no dependency on Three.js or the DOM. That is what lets the
validation scripts run entire race weekends in a few seconds with no browser, which
is the only practical way to test whether the AI can actually race.
