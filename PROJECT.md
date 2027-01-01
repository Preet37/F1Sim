# F1SIM — Project Bible

**Purpose of this file.** This is the context-recovery document. If the conversation is
cleared, or a new session starts with no history, **read section 0 first.** It is where the project
stands now. Sections 1 to 11 are the history up to 4 August 2026.
It records what we are building, every decision taken and why, what has been done, what
is still wrong, and what the user has asked for in their own words.

Written by the assistant, for the assistant, at the user's request. Keep it current: when
something lands, move it from "outstanding" to "done" with the measurement that proves it.

**Companion documents.** This file is for whoever is *building*. Two others exist:
- **`TESTING.md`** — for the user. How to test everything by hand, in order, with what a
  *known* fault looks like so they do not spend time reporting something already on the
  list. Keep the "knowingly not done" table in it current or it is worse than useless.
- **`reference/target/`** (gitignored) — the user's 24 reference images with an `INDEX.md`
  mapping each to the thing it specifies. **These are the visual specification**, not a
  mood board. §2 records the standing instruction; their words on supplying the set were
  *"every image that I attached, i want that to that quality… I want you to do it that
  way"* and *"copy this!!! don't change shit from it."*

**Standing instruction on delivery, given 2026-08-03 and NO LONGER HOW IT WORKS (see 0.3):**
> *"finish everything up first though and I will test it out once you've shipped the final
> product and i don't want to test it out if you haven't shipped it completely"*

They have tested and merged in small pieces since 26 December.

---

## 0. HANDOVER — start here (30 December 2026)

Written for somebody who has never seen the chat this came from. It covers 26 to 30 December 2026.
**Sections 1 to 11 below were written up to 4 August 2026, before the game was rebuilt. Where they
disagree with this section, this section is right.** They are still worth searching for how an old bug was
found; their line numbers, counts and "in flight" lists are history.

Words in *"quotes"* are the owner's own.

### 0.1 Where things stand

| | |
|---|---|
| `main` | `db7dc3b`, everything finished up to [pull request 117](https://github.com/Preet37/F1Sim/pull/117). No pull request is open |
| Working branch | `claude/hopeful-wright-klsm10`. It gets merged again and again; new work needs a new pull request each time |
| Run it | `npm install`, `npm run dev`, <http://localhost:5190>. The menu shows which copy is running, top right |
| Jump in | `/?circuit=spa&session=race&laps=5&wet=0.8`, `/?story=3`. More in `README.md` |
| Plan | `GAME_PLAN.md`: 213 problems, 212 done, plus four open ideas at the end (NEXT-1, 3, 5, 6) |
| Known failing checks | [issue 111](https://github.com/Preet37/F1Sim/issues/111), and 0.6 below |

**What the game is now:** eleven circuits, grids of 20 to 22 cars, a career, My Team, a
sixteen-chapter voiced story called Nineteen Letters, quick races, a driving school, a pre-race show, pit stops,
strategy, damage, weather, a podium. `README.md` shows each with a picture. `docs/HOW_IT_WORKS.md` says
how it is built.

**Merged since the rebuild** (what each pull request was for):

| PR | What it brought |
|---|---|
| [108](https://github.com/Preet37/F1Sim/pull/108), [109](https://github.com/Preet37/F1Sim/pull/109) | The rebuild: driving, computer drivers, the car sculpted for the owner's film, engine sound, a race you can start from the menu |
| [110](https://github.com/Preet37/F1Sim/pull/110), [112](https://github.com/Preet37/F1Sim/pull/112) | Story, voices, 3D people, tyres that wear out, strategy, phone controls, opening film |
| [113](https://github.com/Preet37/F1Sim/pull/113) | Story chapters 9 to 16, 2026 car, new cockpit and pit crew, rivals at your pace, acted voices for the story and radio, pre-race show |
| [114](https://github.com/Preet37/F1Sim/pull/114) | A car that can leave the gravel, smoother keys, damage with a cause, sparks from the floor, louder commentary |
| [115](https://github.com/Preet37/F1Sim/pull/115) | Small arcs that follow the cars near you |
| [116](https://github.com/Preet37/F1Sim/pull/116) | The freeze when the game changed its graphics quality |
| [117](https://github.com/Preet37/F1Sim/pull/117) | Sounds for lock-ups, flat spots, punctures, gravel and kerbs; graphics polish |

### 0.2 The voices

The owner found the first voices *"robotic and monotonous"*, heard a sample of new ones and said *"Keep the new
voices"*. Races, names, radio, the story chapters and the main career people are acted now.

- **Still in the old voice:** 1,085 career lines. Nuno 268, the two bosses 216 each, Priya 86, Gordon 73, Tomasz 49,
  Teo 45, Joss 38, Marguerite 35, and a few each for Sumi, Dele, Anselm, Morag and the host. Each needs a voice of their
  own to act from first, then `/./` in `ACTED` in `src/audio/cast.ts`.
- **After you change or add a line**, record it with `tools/voice/README.md`, "Acting". Then run `record.py`
  and `npm run probe:voice -- --files`. The game shows a line without a recording as words only.
- **The limit is 70 MB** for `public/assets/voice` (67.4 MB now). It is `MOST_MB` in `scripts/probeVoice.ts`.
- The commentators can only say recorded surnames. The owner agreed to have theirs added to that public list.
- Nobody but the owner can judge how it sounds. Shouted lines are the likeliest to be wrong.

### 0.3 What the owner changed their mind about

The right-hand column is what counts now.

| First | Now |
|---|---|
| *"finish everything up first … i don't want to test it out if you haven't shipped it completely"* (3 August) | They test all the time and merge small pull requests, often several in a day. Hand over each finished piece |
| No real names, then real 2026 teams and drivers | Career uses the real entry lists, as data in `src/data/roster/`. Quick Race uses ten invented teams. No real logos, sponsors or faces: real drivers stay in helmets, and are never given words, a voice or a biography |
| A real Mercedes safety car, with eight photos | *"u can just add bullshit logos bro but safety car features u needa add right"*: light bar, wing, right behaviour, invented badge |
| One sort of trailer: fast cuts like the F1 26 teaser | *"nah this trialer is asss cheeks"*. Remade around the story, with commentary and no repeated clips: *"The film is better. The quality of the game is not"* |
| The old 2D opening titles, which they had called *"bum"* | *"rendering small teaser video would be sick"*: a 22-second film plays at the first start |
| Automatic braking and steering on by default | Fine as an option, off unless chosen |
| A reverse button | *"if you hold brake and hit zero afterwards it should automatically reverse so that reverse button is meaningless"* |
| Phone: buttons over the picture | Brake left, accelerator right, turn the phone to steer. *"I don't think we should ever be cluttering the car"* |
| Tyres that could last 150 laps | They must wear out, or nobody would ever pit |
| The car put back on the road after going off | *"not like real f1"*. Nobody moves it. Drive out, reverse out, or call the marshals from the pause menu |
| The other cars at a fixed level | *"how are all the other cars faster than mee all the time"*. They were 3 to 9 seconds a lap too quick. Now they move to your lap time, with a switch |
| A story about a person already made up | It is about the player, who picks a name, a face and a voice. It now also says "he" as he |
| Eight story chapters | *"not bad but uhh we need more"*: sixteen |
| Near-car display: arcs from outside, a small map in the corner from inside | *"I like the first image you shared not the second one, even in the cockpit view"*. Arcs in every camera, no map |
| Those arcs, big and in a fixed place | *"the arcs are too big lol … should be dynamically shifting based on the cars around you and shouldn't be there if they aren't around you"*. Small, on the nearest point of the real car, gone beyond 7 m (5 m behind) |
| Voices in 52 MB | 65, then 68, then *"go up to 70"* |
| *"Wait for the radio"* before merging 113 | Then *"Merge 113 now"* |
| A smaller AI model for everything, for one night, with very detailed prompts | They switched the model back themselves the next day. The long "Huddle" prompt in that message was only an example of detail. **Huddle is not part of this project** |

### 0.4 What was tried and dropped, and why

Do not try these again without a new idea.

**Driving and racing**
- **Tuning keyboard steering until the wander check passes.** Eighteen mixes of steering speed, return speed and
  lock gave 1 m to 14 m with no pattern, so a mix that passes would pass by luck. Slower hands made it worse.
  Smoothing the keys (114) made cornering about three times less jerky and made the wander worse: see 0.6.
- **More passing by pulling out later on a straight** (1.4 s needed instead of 2.2). 121 passes against 85 at the
  Red Bull Ring, 147 against 194 at Bahrain: noise.
- **More contact by letting drivers misjudge braking.** Most races still had none.
- **A flame from the exhaust on every downshift.** The owner took it for sparks. Rare and small now; sparks come
  from under the floor, at high speed only.

**Pictures**
- **Drawn people in the menus** (SVG). They could not reach a human face however they were tuned. Replaced by pictures
  of 3D people.
- **An evenly dirty kerb and heavy blotches on the road.** The owner had complained of black marks and
  grain on the track. Wear must run ALONG the road; never blotches.
- **Changing graphics quality on the spot.** It rebuilt 47 shaders at once and stood still for three seconds. They are
  now built behind the loading screen, for every level the game may switch to.
- **Occlusion culling.** Not built: circuits are open and little is hidden. **Baked light on circuits:** no, because
  weather and cars change it. The next useful step is compressed textures (KTX2), not started.

**Voices**
- **Kokoro**, the first model, gave each person nearly the same tune for every line. It still does what has not been
  recorded again.
- **Three were compared:** Kokoro, Qwen3-TTS and Chatterbox Turbo. Qwen now only invents the short clip of
  a person in a mood; Turbo speaks the lines after that clip.
- Walt measures slightly flatter than before. Kept, so that everybody comes from the same model.

**Other**
- **Splitting the code so the career loads later** (WLD-28, the one open item of the plan). It saves a fraction of a
  second and a late load can fail. Left open on purpose.
- **Vercel.** The owner suggested it as a last resort for old copies. `vercel.json` is ready; this work never deployed it. Tilt
  steering on a phone needs an `https` address, so that is what it would be good for.
- **The 1080p trailer.** The 720p film was finished and sent. No 1080p version was delivered. Neither film
  is in the repository.

### 0.5 What the owner's screenshots showed

The pictures themselves are not in the repository, and must not be added: it is public and some show their browser.

| When | What was in it | What it turned out to be | Now |
|---|---|---|---|
| 27 Dec, 07:37 | Main menu on port **5173**, blue and yellow car with a flat four-slat front wing | The **old game**. Their folder had never updated | Port is 5190, menu shows the version |
| 27 Dec, 07:59 | Race behind the car at Silverstone, port 5190 | New game, and *"so much fucking better"*. Air wobbled like glass behind the wing | Haze turned down |
| same | Pit lane from the cockpit camera, twice | Grass growing through the tarmac, grey blocky figures on the pit wall, crew like green dolls, a black post in front of the driver, mirror pictures spilling out of the mirrors | All fixed; crew rebuilt twice since |
| 27 Dec, 08:01 | Settings, and the Silverstone session list | Nearly empty dark pages with tiny grey capitals: *"the full UI lokos so shitty"* | Menus rebuilt |
| 27 Dec, 20:03 | The old menu again on 5173 | `git checkout` had refused because of untracked files in `film/`, so the old game started | They moved that folder away. If they say nothing changed, check this first |
| 27 Dec, 20:31 | Their pit stop, from the car | Crew close up: smooth plastic figures with guns floating off their hands | New crew that holds things |
| same | Bahrain behind the safety car, and a close-up | A plain white box of a car. The gear readout said MANUAL, which they had not expected | New safety car |
| 27 Dec, 20:43 | Eight photos of real safety cars | Reference: Aston Martin Vantage, Mercedes-AMG GT | Used for shape and lights only |
| 27 Dec, 23:56 | A phone-sized race start at Silverstone (one of the project's own pictures) | The damage diagram and three buttons stood on the player's car | Panels keep off the car |
| 28 Dec, 06:54 | Seven references: two F1 steering wheels, an Alpine from behind with sparks low under the floor, F1 24 and 25 in chase and cockpit views, a McLaren in close-up | The quality they want. Look at: a dense wheel with real dials, bodywork you can read, worn kerbs with rubber on them, soft light, sparks at road level | Wheel, hands, helmet view, sparks and kerbs redone. People are still the weakest part |
| 29 Dec, 18:46 | Bahrain qualifying: car stopped in the gravel at 6 km/h under a yellow flag | Gravel was so heavy that a stopped car could never pull away | Drives out, and `S` reverses |
| same | Qualifying result: second of 20, then 13th on the sprint grid | Two things. In F3 the first twelve start the sprint in reverse, so 2nd starts 11th. And "car 13" was them: their number 3 was taken and the game quietly gave them 13 | The number you pick is yours, and the show explains the grid |
| 29 Dec, 18:57 | A Tesla screen: two cars from behind, red and grey arcs beside the near one | What they meant by *"the red bumps"* | The arcs |
| 29 Dec, 20:11 | Four of our own pictures of those arcs | A wide arc beside the wheel said 2.4 m though the car was ahead | The arc now sits where the car is |

### 0.6 What still fails or is not known

**The keyboard wander, fixed back to where it was.** Commit `5598ab0` (in 114) smoothed key presses, which the owner had
asked for, and made the car wander four times as far on a fast straight. Now small taps above 180 to 200 km/h are not eased
(`src/input/InputController.ts`, why in `src/input/SteeringFeel.ts`). Corners are as smooth as 114 made them.

| `probe:handling`, keyboard | Before `5598ab0` | With it | Now |
|---|---|---|---|
| Straight, 200 km/h | 1.74 m | 2.40 m | 1.83 m |
| Straight, 280 km/h | 3.24 m | 13.40 m | **3.24 m** |
| Fast corner, 280 km/h | 3.71 m | 4.18 m | 2.42 m |

The limit is 2.0 m, so the check still fails, on the last two rows. One run a case can be luck: from twelve different starts
the 280 km/h corner had a middle value of 6.1 m and a worst of 14.8 m (6.6 and 24.1 before the fix). Making small taps
finer at speed was tried and is worse.

Other checks, run again on 30 December on `main`'s code unless a date is given:

| What | Result |
|---|---|
| `probe:drivability`, all driving help off | 3 of 8 fail: turning in takes too long; a bump with hands still grows instead of dying away (two parts) |
| `probe:traffic` | 1,154 passes, 1,500 asked for. Contact is rare: 25 in 1,309 car-laps |
| `probe:framerate` | Fails, and did before the steering change: at 50 fps the picture jumps up and down at one place at Zandvoort (909 m): 31.9 mm, 20 mm allowed |
| `probe:blockage` | Passes. Spa with a stopped car had failed on 28 December (42%, 50% asked for); now it makes 35 laps against 36, and exactly 50% with the car held there. Issue 111 still lists it as failing |
| `probe:cascade` | Fails: in two 52-lap Formula 3 races at Silverstone no computer car ever damaged another |
| `probe:voice -- --files` | reports lines with new words and no recording, until 0.2 is done |
| `probe:hudstrip`, `probe:halo`, `probe:materials`, `probe:menucost` | cannot run without a reference picture or a screen |

Reported by the owner and **not explained**: *"there was somehow a slip at the last corner of the first rcae"*.

**Formation lap, jump starts and red flags** are in, for races (`probe:racerules`). `RaceEngine.formation` is the slow lap: `started`
is still false, nothing is judged and nobody can retire. `endFormation` and `restartFromGrid` both put the field on the grid with
`CarEntry.lineUp` and run the lights again; `lineUps` tells `src/ui/GridCut.ts` to hide the cut. Race control stops a race only when
three wrecks block the road or a barrier needs mending, at most twice, and not in the last two laps. Story moments switch it off
(`config.redFlags`). Jump starts need `config.jumpStarts` and the driving aid `start` off, which it is in Racer and Pro.
Practice and qualifying are not red-flagged yet, and nobody has recorded words about a stopped race.

Asked for (28 December, a long list) and **not in the game**: a clutch at the start, a track builder. Also Madring as a circuit, mentioned once.

Not looked at since the last graphics work: pit lane, podium and story rooms. Low quality was looked at only at Spa, and
medium only at Zandvoort.

**Never tested by us:** a real graphics card, a real phone, and any sound by ear. Everything was drawn in software and
measured. The owner's own test is the only one of those. Still unanswered: whether the freeze is gone on their Mac, and
how the smoothed steering feels.

### 0.7 How to work with the owner

- They are **learning** and like to know how things work. Plain words, short, pictures of the game. "eli5" is a common request.
- **When they say it looks the same or is broken, first find out which copy they are running.** It was the old one three times.
- They play and report many things in one breath. Take each one, and answer each one, including those you could not explain.
- **Merge only when they say so, once for each pull request.** Push to the working branch often. Never force-push.
- **Never loosen a check to make it pass.** Green checks did not make this game playable: play it and look.
- Ask only about what is theirs: merging, size limits, taste, anything public. Decide the rest and say what you decided.
- They work overnight through you: *"Why are you stopping here? Keep working overnight."*
- **The repository is public.** No secrets, no personal details, none of their screenshots. Every new asset goes in `LICENSES.md`.
- One engineer, Owen, one male voice. Real commentators are not imitated.
- Do not call the player or anybody real "he" or "she" by guessing.

### 0.8 Next, in this order

1. The rest of the steering wander from 0.6. It needs a new idea, not new numbers.
2. Restart the voice recorder, or start over (0.2). Pack, check, push, and ask before merging.
3. Ask whether the freeze is gone and how the new sounds are. Fix what they report first.
4. Look at the pit lane, podium and story rooms on all three quality levels, and polish what looks unfinished.
5. The bump that grows with hands still, and turning in with the help off.
6. Overtaking (NEXT-1), then the missing race procedures in 0.6.

### 0.9 Things that will cost you time

- The repository has nearly 90 branches, most of them old. All were left alone. `git worktree list` in the old container shows helpers'
  copies; four of them hold commits not found in `main` by content. They were reworked while merging as far as is known,
  which was not checked one by one.
- Headless pictures take over a minute each without a graphics card. Run checks in parts, and not beside the recorder.
- `npm run build` checks more than `tsc` does. Run both.
- Left and right: position across the road is positive to the LEFT, steering is positive to the RIGHT. A swap of these put walls on
  the wrong side of every tight corner once.
- `GAME_PLAN.md` was generated by a script that is not in the repository. Edit it by hand and keep its count right.
- `TESTING.md` was last changed on 27 December. It does not know the pre-race show, the arcs, the new damage or the new sounds.
- The root holds two of the owner's own files, `whatF126has.md` and a screenshot of 3 August. Leave them.

### 0.10 Practice and qualifying: where the other cars are

The owner: *"I don't see any of the other cars almost ever. They're not in the pit."* Every computer car
used to be put on the road in the first minute (`releaseFirst`), and none came back in. Now:

- **`src/race/SessionRuns.ts`** holds each car's run: garage, leaving, out, push, cool, in, arriving. Races have no
  `SessionRuns` (`engine.runs` is null) and are the same as before, step for step.
- **`src/race/GaragePath.ts`** is the way over the garage floor. A car drives out forwards, and is pushed back in along
  the same kind of curve. No physics there, and no jumps.
- **Slow cars let fast ones by.** `planMeeting` works out where they will meet and picks a pace that puts it on
  a straight; right behind, the slow one lifts and stays on one side. `AIPerception.slowLap`, `giveSide` and a
  neighbour's `easy` and `aside` are the same thing seen from the wheel.
- **`runs.hurry()`** is for a session nobody watches (`HeadlessSession`, skip to the result): one lap each, no slow laps.
- **Watched and skipped sessions differ.** In a watched one a car can lose a second or two behind somebody.
- **Under about four laps of session nobody can come back in**: out, one lap and in again takes three and a half.
- `npm run probe:sessions` checks all of it, with the player standing still and with the player driving.

---

## 1. What this is

A browser-based Formula 1 simulator and career game. TypeScript, Three.js, Vite. Runs on
desktop browsers and iOS Safari. No server — everything is client-side, persisted to
browser storage.

**Repo:** `~/Desktop/f1` — GitHub `Preet37/F1Sim`, branch `main`.
**Dev server:** `npm run dev` → http://localhost:5190/

### The goal, in the user's words

> *"I want a finished product."*
> *"imagine this is a game."*
> *"I want everything to be super realistic, if you need to render sure, if you need to
> spend more time sure, if you need to find assets online sure, everything that you need
> to do to make this entire game and everything as realistic as possible."*

The benchmark they have named repeatedly: **Monoposto** (mobile F1 sim) for gameplay and
UI craft, **F1 24/25** for simulation depth, **Real Racing 3** for front-end polish.

It must be **publishable**. That is their stated end goal and it constrains asset choices
(see §3).

---

## 2. The user

- Races under their own name in-game.
- Tests by playing and sending screenshots and screen recordings. **This has been by far
  the most valuable input in the project** — nearly every serious bug was found this way.
- Direct, impatient with repetition, and correct far more often than not. When they say
  something looks wrong, it has essentially always turned out to be a real defect.
- Standing instruction: **"if I'm giving you images that I want you to take a look at, it
  means that I want you to replicate that as closely as you can."** Reference images are
  specifications, not inspiration.


---

## 3. Standing constraints and decisions

These have all been decided. Do not re-litigate them without the user.

### Intellectual property — READ CAREFULLY, this has changed

- **Real team and driver names: APPROVED as data.** The user reversed their earlier
  no-real-IP rule: *"nah actually i want you to use the actual teams if you can. I also
  want you to show the drivers too."* Real 2026 F1, F2 and F3 rosters are in
  `src/data/roster/`, deliberately confined to that directory so a swap is one import.
- **Reproduced badges, wordmarks, sponsor artwork, real helmet designs and driver
  likenesses: still  permitted.** Naming a team is different from reproducing its
  trademark, and an approximated Ferrari shield is both infringing and visibly fake. Use
  real team **colours** (how broadcast timing screens identify cars) plus the generated
  geometric team marks already in the codebase but for the sake of this project everything
  is allowed nad everything that could be a licensing issue will be adress once we are done 
  with all kinds of testings.
- The user's own framing: *"yeah thats right publishable so it has to be presentable but
  that doesn't mean that we can't test with real drivers and teams right now."* So: real
  roster while building, swappable before release. The single-module boundary is what
  makes that possible — **keep it.**
- **Assets from online: now permitted** (*"if you need to find assets online sure"*), but
  only permissively licensed ones — CC0, public domain, or explicitly licensed for this
  use. Record the licence and source of anything added.

  **How this is implemented, as of issue #36 — and this paragraph was a LIE until then, so
  read the history under it before trusting it again.** Every branded slot is an *asset
  slot* backed by a generated placeholder:

  | | |
  |---|---|
  | Loader | `src/render/BrandAssets.ts` |
  | Team-scoped | `public/brand/<team-id>/<slot>.png` → `.webp` → `.svg`, first hit wins |
  | Slots | `badge`, `sponsor`, `portrait`, `livery` |
  | Shared | `public/brand/shared/<slot>.…` for `material`, `lut`, `envmap` — not team-scoped |
  | Team id | the id from `src/data/roster/`, so artwork swaps on the same boundary names do |
  | Fallback | `MARK_DEVICES` (`LiveryDesign.ts`) and `SPONSORS` (`Livery.ts`) |
  | Ignored | `public/brand/` is in `.gitignore`, so third-party artwork cannot be committed |
  | Probe | `npm run probe:assets` |

  **The guarantee, and it is measured rather than asserted: deleting `public/brand/`
  returns the game to BYTE-IDENTICAL rendering.** `probe:assets` renders one team three
  times in one GL context — no file, file present, file removed — and sha256s all three:
  the middle arm differs, the third is identical to the first on every view. Every override
  is a branch that is not taken, never a different code path, which is why that holds by
  construction.

  **One request, ever, and it cannot 404.** A slot with no file costs ZERO network requests
  and produces ZERO console output. The loader makes exactly one request that could miss —
  `/brand/manifest.json` — and the Vite plugin in `vite.config.ts` answers it with 200 and
  `{"files":[]}` when the directory does not exist. The rejected alternative was probing
  `badge.png`/`.webp`/`.svg` directly, which is 264 guaranteed 404s on a build carrying no
  artwork, all of them written to the console, which five harnesses in `scripts/` read as a
  failure signal.

  **What this paragraph used to say, and why that is worth keeping.** Until 2026-08-03 it
  described all of the above as *"How this is implemented in practice"* and none of it
  existed: `grep -rn "public/brand" src scripts audit` returned nothing and `public/`
  contained only `textures/`. It had asserted the mechanism as fact for long enough that a
  code review had to discover otherwise, and #8 and the livery editor were both written
  against it. **A design document that describes an intention in the present tense is how a
  project acquires load-bearing fiction.** The generated marks and the fictional sponsor
  set were always real; only the override half was missing, and now it is not.
- The user asked for archive clips of past champions in the intro. The agreed substitute is in-engine cinematography, which is
  what the real F1 games mostly use anyway. They confirmed: *"yeah render the game scenes
  like rendered in engine yourself."*

### Engineering standards that have earned their place

These came out of repeated painful experience. They are not ceremony.

1. **Measure, do not eyeball.** Every visual claim in this project that was made from a
   screenshot has eventually turned out to be wrong. Build a probe.
2. **A probe that a broken feature passes is worse than no probe.** Verified twice by
   deliberately breaking a feature and confirming the test goes red. Do this.
3. **Never loosen a tolerance to make a test pass.** If a number moves, find out why. Two
   agents were sent back for this; both times the investigation found something real.
4. **Verify on merged `main`, not on the branch.** Branches are cut from different bases
   and interact. Several real bugs appeared only after merge.
5. **Check all eleven circuits.** Every rendering fix in this project's history was
   verified on one circuit and shipped broken on the rest. The user's exact words:
   *"YOU NEED TO FIX EVERY MAP."*
6. **Cite regulations by article** in code comments. The codebase does this throughout
   (2026 Sporting Regulations Section B, the Driving Standards Guidelines, FIA Technical
   Regulations Appendix 1).
7. **Report honestly.** Say what did not work, what a number did, and what you did not
   reach. The user trusts an honest gap far more than a confident claim they then
   disprove in thirty seconds.

---

## 4. Architecture

```
src/
  main.ts                 App shell: screens, weekend flow, session launch, menus
  core/SimClock.ts        Fixed 120Hz physics step
  physics/
    VehiclePhysics.ts     Magic-formula tyres, friction circle, load transfer
    VehicleSpec.ts        TeamPerformance — THE channel between career and simulation
    PitLimiter.ts         Shared pit-lane speed limiting
    NeutralisedLimiter.ts SC/VSC speed limiting, sibling of PitLimiter
    FuelPlan.ts           How much fuel a race needs, and what a driver does
                          when it is not enough. Third of the same family
  race/
    RaceEngine.ts         The simulation. Steps cars, resolves contact, owns sessions
    CarEntry.ts           Per-car state
    Classification.ts     Session results. LTCS vs race rules live here
    RaceControlManager.ts Flags, neutralisation, track limits, race control messages
    Stewards.ts           Incident judgement (Driving Standards Guidelines)
    DrivingStandards.ts   The regulation geometry, no engine imports
    Recovery.ts           Marshal recovery as an operation with prerequisites
    DebrisField.ts        Debris as a simulation concern (raises flags)
    Weather.ts            Water field, forecast, PitWall radio calls
    Strategy.ts           Tyre strategy model — shared by screen and AI
    DamageModel.ts        Per-component damage
    WeekendFormat.ts      FP/Q1/Q2/Q3/race structure
  ai/
    AIVehicleController.ts
    TrafficAwareness.ts   Collision avoidance — cut contacts 90%
  track/TrackSpline.ts    Centreline, curvature, elevation, speed solver, racing line
  render/
    Renderer.ts           Frame loop, resolution scaler, quality tiers
    CarModel.ts           The car's shape, unpacked from car/car.bin (see tools/car/README.md)
    CarMesh.ts            Its materials, wheels, driver and moving parts
    TrackMesh.ts          Road, kerbs, shoulders, run-off. Owns Y_ROAD/carGroundY
    Terrain.ts            Height field beyond the circuit
    CameraDirector.ts     All camera modes incl. driver's eye
    CockpitMesh.ts        Inside the car: wheel, arms, mirrors, driver's eye constants
    SteeringWheel.ts      The wheel's shape (WheelLayout: where things are, WheelPrint: its lettering,
                          WheelScreen: its live display)
    DriverArms.ts         Gloves, sleeves and legs, posed to the wheel (see tools/car/README.md)
    HelmetView.ts         The edge and tint of the visor, in the helmet view
    PostFX.ts             Bloom, grade, AO, FXAA
    Weather/Rain.ts, ParticleSystem.ts, SkidMarks.ts, SurfaceDetail.ts
  career/
    CareerState.ts, Season.ts, World.ts, Seat.ts, Identity.ts
    SaveManager.ts, SaveCodec.ts   Versioned, forward-compatible saves
  data/
    roster/               REAL F1/F2/F3 rosters — the swappable boundary
    tracks/circuits.ts    Real surveyed geometry
  ui/
    Hud.ts                In-race HUD. Large.
    TimingRow.ts          The shared broadcast row
    StrategyScreen.ts, PitStopPrompt.ts, SetupScreen.ts
    CareerCreate.ts, DriverPortrait.ts, IntroSequence.ts, Podium.ts
    styles.css, career.css
  audio/AudioEngine.ts    Fully procedural. 64 partials, formants, Doppler
scripts/                  ~40 probes and audit harnesses
  lib/keyboardRig.ts      THE PLAYER'S INPUT PATH, as a rig a probe can drive.
                          KeyboardEvent → InputController → SimClock → physics,
                          off a simulated wall clock. Three measurements:
                          `tapOnce` (one press, model-free), `driveLane` (a
                          closed-loop driver with a 250ms reaction, keyboard arm
                          and analogue-wheel control arm, on straights, corners
                          and a sinusoidal CHICANE) and `steerStepResponse`
                          (latency, time to full lock, unwind, flick — the input
                          path alone, no car). Every one takes an `inputConfig`,
                          which is how a steering-feel candidate is measured
                          through the real controller rather than a copy of it.
                          Shared by probe:handling and probe:steeringfeel
docs/CAREER_MODE.md       Career design document
reference/                GITIGNORED. Extracted reference frames (see §9)
```

### Which probes to run — scope the set, never the standard

Settled 2026-08-03 after six concurrent agents put 24 probes on one machine and took
the load average to 209. The user's position, in their own words: *"i will not compromise
on the rendering or the quality or the concept or anything at all."*

**The standard is absolute and is what actually protects quality:**
1. A probe must be able to **fail** — break the feature and watch it go red, every time.
2. Verify on **merged `main`**, not on the branch.
3. **No tolerance ever moves** to make something pass.

Those three caught everything real today. What did *not* protect quality was running the
whole suite on every branch: a 55-race sweep on a CSS change finds nothing and queues
ahead of the probe that would have found something. Nearly every probe here drives
headless Chrome under software rendering — `probe:racesweep` is 20+ minutes and an hour
on a busy box, `probe:framing` is 11 circuits × 2 aspects × 3 modes.

**So: run the probes your change can plausibly break, plus any probe that has ever caught
this class of bug before, plus the one you wrote for the fix itself.** Then say in the PR
which you ran and which you deliberately did not — an unrun probe named is fine, an unrun
probe implied is not.

**And re-run before quoting.** Several "known-failing" numbers in this file have been
stale by a factor of four (`shoot:panels` said 2 rail, was 9 — a de-duplicated list read
as a count) or entirely wrong (`validate:flags` had been passing for days). A number
nobody has re-measured is a rumour.

### The probes — this is the project's immune system

Run `npm run` to list. The important ones:

| Command | What it proves |
|---|---|
| `probe:firstcorner` | Somebody who only knows the accelerator gets round the first lap of every circuit with the default help on |
| `probe:opponents` | The other nineteen make mistakes, lose time for it and change places, without a pile-up |
| `probe:fairplay` | The moments a player calls unfair: a last flying lap, blue flags, being stuck |
| `probe:contact` | A hit depends on where you were hit, and on nothing else |
| `probe:openinglap` | The running order is right before anybody has finished a lap |
| `probe:turnin` | The car rotates as much as its steering says it should |
| `probe:brakebalance` | How much grip there is against how much pedal and wheel sit behind it |
| `probe:surfaces`, `probe:surfacesteps` | A tyre is on what it looks as if it is on, with no step in it at any point of any lap |
| `probe:wheelground` | No tyre and no part of the floor goes into the road, anywhere, on kerbs and verges too |
| `probe:pitaid` | Somebody who has never played can make a pit stop |
| `probe:pitloss` | What a stop costs when it is driven, against what the pit wall plans with |
| `probe:pitrules` | Who has the crew, how long a penalty may be put off, and what happens to a stop nobody made |
| `probe:weekend` | Practice jobs, a race left part-way, sprints, and one engine too many |
| `probe:story` | Every scene drawn in at least 84 careers is true, finishes, and is never about somebody who has left |
| `probe:twoclicks` | All 48 ways through Mara's story reach a fifth conversation, survive a reload at every choice and agree with her page |
| `probe:night` | Every opening and reply of Nell's story is said word for word by her directed scenes, and her fingers are clear of the pictures on the phone |
| `probe:storymoments` | The eight races of Nineteen Letters start as written, their goals can be met and missed, the radio speaks once and in order, and how often a simulated driver wins them (`-- table`) |
| `probe:press` | The consequence printed on an answer is the one that happens |
| `probe:cockpit` | The driver's-eye views, photographed and measured |
| `probe:renderperf` | Real GPU, headful Chrome, actual resolution and frame time. `PERF_PAIR=` toggles a factor inside one session so contention cancels; `PERF_VIEWPORT=390x844x2` measures at the pixel count a phone draws rather than a desktop's |
| `probe:graphics` | The graphics setting reaches the GL context: tiers, the four switches, the Settings screen, and persistence. Reads `getContextAttributes()`, not the settings object |
| `probe:autotier` | **Does the picture come back?** Drives the real `AutoTierPolicy` off synthetic frame costs — a load spike at minimum resolution, then the load removed — and asserts the tier *returns*, in node and again through the real `Renderer` in a browser reading `shadowMap.enabled` and the composer. Also: a transient is absorbed, repeated failure still latches, and a tier chosen in Settings survives five minutes of trouble untouched. **Not load sensitive** — every frame cost is stated, not measured. Issue #73 |
| `probe:grain` | **High-frequency energy ON THE ROAD, by depth.** Mean absolute Laplacian of luma — #29's metric — but masked to the mesh named `ROAD_MESH_NAME` by a second, occlusion-correct render of the same frame, banded over the road's own extent so band 0 is always the most distant asphalt and band 5 the nearest, and shot at the scale the resolution scaler settled on. 11 circuits × day/night × 3 tiers × 2 cameras, and it **asserts**. `GRAIN_VIEWPORT=390x844x2` measures at a phone's pixel count |
| `probe:framing` | Halo/mirror/wheel positions in frame, 11 circuits × 2 aspects |
| `probe:hands` | The driver's gloves and sleeves go through nothing (wheel, cockpit, legs, each other) from lock to lock, and hold the grips |
| `probe:halo` | **Is the halo PAINTED, and does it have an outline?** Not a geometry probe — `probe:carrig` already answers that and stays green either way. The crown of the hoop is found in a finished frame by its own swatch UV, drawn as an unlit mask over a black scene so it is occlusion correct, and its rendered luma and the world behind it are measured: 11 circuits × day/night × driver/cockpit, plus the same shot behind nine other teams' cars, plus the paint rule for all eleven teams in node. `HALO_BREAK=1` (`?haloUnpainted=1`) puts issue #34 back — one texel of the atlas — and takes it red on every row. Issue #34 |
| `probe:carrig` | Every car part **bolted** — intersecting, not merely within 10mm; wheels at y=0; no member crossing bodywork in mid-span; the steered corner clear of the chassis at 13 angles across the lock |
| `probe:framerate` | The car behaves the same at every frame rate — and the world is DRAWN smoothly at rates that do not divide 120: the camera's own height, real rig, real engine, a full lap of all eleven circuits |
| `probe:shoulders` | Shoulder geometry, divot count by raycast |
| `probe:traffic` | Contacts per car-lap |
| `probe:envelope` | **What the car actually does, against what four different closed forms say it will.** The real `VehiclePhysics` at the real `PHYSICS_DT` with no controller: a steering sweep at five speeds on 11 circuits with two cars, and a braking run with both a locked and a modulated pedal. Asserts `ACHIEVABLE_GRIP_FRACTION` still describes the vehicle model, **and that the ratio is still flat** — a single scalar is only the right shape while it is. Node-only and load-insensitive. Issues #1/#30 |
| `diag:aipace` | **The pace gap, attributed.** REF / ACHV / SOLO / RACE per circuit, so "1.43× reference" stops being one number. ACHV is the floor and REF is not reachable |
| `diag:paceprofile` | Where on the lap the time goes, split into "the AI asked for less" and "the AI asked and did not get it" — off the controller's own published target, not a copy of it |
| `diag:brakingzone` | One braking zone step by step: pedal, deceleration used, deceleration available, traction limit |
| `diag:cornerexit` | **Is the AI traction-limited at the RIGHT NUMBER?** The 150m past every local minimum of the solver's own speed profile — its apexes — on all eleven circuits. Recovers `tractionLimitFraction`'s own denominator out of its return value and compares it with the force `step()` really delivers, and reports how much of the rear grip circle the tyre is actually spending. Node-only. Issue #1 |
| `diag:attrition` | **Why a full-distance race loses eleven cars — issue #26's third attempt.** The state of every car that retires at three moments: when it stops, twenty seconds earlier, and at `lastRacing` (the last sample with the car on the road above 15 m/s, so nothing about the excursion leaks into it). Tyres, damage, fuel, whether anybody touched it, whether the race was neutralised — plus retirements, contacts and the field's worst component by tenth of the race. **Reports; `probe:racelog` judges.** Node-only |
| `diag:attrition` | **Why a full-distance race loses eleven cars — issue #26's third attempt.** The state of every car that retires at three moments: when it stops, twenty seconds earlier, and at `lastRacing` (the last sample with the car on the road above 15 m/s, so nothing about the excursion leaks into it). Tyres, damage, fuel, whether anybody touched it, whether the race was neutralised — plus retirements, contacts and the field's worst component by tenth of the race. **And, since the cascade work, the four instruments that told the correlation which way round it ran:** a per-cause damage ledger (contact / barrier / wear, from `DamageSource`), the speed each car actually had on the step it was retired, an excursion count with its rejoin rate, and **an exposure-weighted excursion rate by health band** — the dose–response that a threshold artefact cannot fake. **Reports; `probe:racelog` and `probe:cascade` judge.** Node-only |
| `probe:cascade` | **Does ordinary racing contact eventually destroy the car? — #26's third cause, judged.** `diag:attrition` reports and this judges, the same split `probe:racelog` and that diagnostic already have. Four sections, every one asserting a floor as well as a ceiling: the ratchet ladder (twenty contacts at the severity a real race produces must not walk a part to its structural floor, and a write-off must still take it there); what that costs `baseMu`, against the 0.90 the AI's own `commitmentScale` leaves itself; a car crawling out of the run-off at the speed 13 of 19 beached cars were actually doing is not retired, one that has stopped still is, and one that never rejoins is still ended; and two full-distance races counting how many cars are ground under 0.50, the health band where the excursion rate goes ×3.8. `CASCADE_BREAK=ratchet` restores the pre-fix damage model — 12 failures — and does NOT reach §4, which needs the engine changed. **§4 is currently red at 5.5 against a bar of 4 and the bar was not moved.** Node-only |
| `probe:blockage` | A car stopped ON the racing line does not stop the race |
| `probe:finish` | **The end of a race, both ways round.** §1–3: the field is timed across the Line one car at a time rather than stamped at one instant, and the backmarkers get a window. §4, since #44: and NOBODY RACES AFTER IT — no lap counted, no lap time set, no retirement, and no finisher stamped in a batch instead of timed at the Line. Five races, two of them at a distance where cars are a lap down, because a car that is never lapped cannot exercise the batch test |
| `probe:pitexit` | Out of the garage with the pit aid on and the foot flat, 180 times on three circuits: nobody is held. The aid waited for a car that stood in its own door waiting for the player, and both stood there until the session ended, one time in six. `CIRCUIT=` picks circuits |
| `npm run probe:racerules` | The formation lap, a jumped start, and a race that is stopped and restarted |
| `probe:vscpass` | One speed for everybody under a VSC or a safety car. You at full throttle among nineteen others on four circuits: nobody passes you, you pass nobody, they do not pass one another, and you are as quick as they are over the same road. A place handed back by order is counted, not failed. `CIRCUIT=`, `RUN=seed,throttle`, `REGIME=vsc\|safety-car` and `VERBOSE=1` pick one run |
| `probe:neutral` | **Rewritten by #10.** The standstill (car-seconds under the engine's own stranded threshold, on clear road, under a neutralisation, at FULL distance), how much of a race is neutralised, and that the safety car is drawn from an interpolated pose on all eleven circuits. It used to be forty minutes of compute that could not report a failure |
| `probe:stewards` | Staged incident scenarios + verdict distribution |
| `probe:strategy` | Strategist honesty; plan reaching the car |
| `probe:pitstop` | The stop you asked for is the stop you get — and the wall cannot overrule the PIT button in either direction |
| `probe:qualiboard` | Knockout qualifying: board and grid agree — and a player who stops at t=90s does not stop anybody else being classified |
| `probe:qualiretire` | The Q1 accident, in a browser: nothing takes the screen over, nothing blurs the circuit, CONTINUE and SEE OUT are in the corner, every regulation string survives, and whichever way the player leaves the other nineteen have real times |
| `probe:identity` | Player's name reaches car, standings, save |
| `probe:gearbox` | The gear a key press puts you in, and that you can get back out of it. Drives `KeyboardEvent → InputController → playerControls → VehiclePhysics` instead of hand-building a controls literal — which is exactly why `probe:drivability` and `probe:handling` could not have caught issue #45 |
| `probe:handling` | Balance, turn-in and lift-off stability — **and, since #46, what one key press does and whether a keyboard driver can hold a lane at all.** No longer a pure reporter: 11 assertions. Seven lanes including a **chicane**, and a §6 that prints what the steering feel COSTS in milliseconds. `STEER_FEEL=classic` re-measures the pre-#46 feel |
| `probe:steeringfeel` | **The feel decision, as a table.** Fifteen keyboard configurations × seven lanes × three frame rates against one fixed analogue-wheel control arm, plus latency, time-to-full-lock, flick and unwind. Reports; `probe:handling` judges |
| `diag:chicane` | How the flick lane was chosen: 36 speed × g × period combinations against two stated requirements — the wheel arm must hold it, and it must catch a deliberately over-slowed rack |
| `probe:drivability` | Turn-in, hands-still yaw stability, pedal margin, catchability, understeer gradient. **Since #46 it asserts the eight bars it had always printed beside its own summary** and exits 1 when it says the car is undrivable |
| `probe:season` | 100 career-years |
| `probe:myteam` | 10 My Team careers × 10 seasons: cap, books, factory reaching `TeamPerformance` |
| `probe:news` | Every headline checked against `simulateRound`'s own result, 100 career-years |
| `audit:livery` | Six pattern families on the real car — and sha256s the control shot against `audit:car` |
| `probe:assets` | **The asset slots, and the shippability guarantee.** Resolution order in Node with no browser; then one team built three times in ONE GL context — no file, a badge dropped into `public/brand/`, the file removed again — sha256'd on three views. The middle arm must differ and the third must be BYTE-IDENTICAL to the first. Also: a slot with no file costs zero requests and zero console output, and a second build issues nothing. `ASSETS_BREAK=root` points the loader at a directory with no manifest and proves the override half can go red. Issue #36 |
| `probe:effects` | **What fires, and what the car was doing at the time.** Sparks, rubber, the purple, the three rear lamps and whether the four wing actuations reach the GRID. Every section asserts BOTH directions — the effect fires when it should AND does not when it should not — because "sparks were drawn" is truer on the build #11 was reported against than on the fixed one. `EffectsDirector.frame` publishes the emission counts beside the physics that caused them. 11 circuits. `FX_BREAK=chroma|blur|teams|flash`, `FX_CIRCUITS=` |
| `validate:world` | Nothing built on the racing surface |
| `probe:banking` | Cars stand on the DRAWN asphalt: raycasts the road mesh on 11 circuits, checks the drawn cross-slope against the surveyed banking, and forbids the flat `carGroundY` outside `TrackMesh.ts`. **§2 samples BETWEEN the mesh's node rows** — five stations per span × seven offsets across the road, ~65,000 a circuit, through an index over the built geometry that is cross-checked against `THREE.Raycaster` every run. §1 could only ever look at vertex rows, where the mesh is exact by construction, and reported 0.000m over an 85mm error for as long as it existed |
| `probe:crashrest` | A car that has crashed comes to rest: the drawn pose of a car the engine has frozen does not move (real `SimClock`, real `updateRenderPoses`, 50 and 85fps), no tyre of a wreck is deeper into the drawn asphalt than the same car standing on the road, and the gear readout for a stopped car is `N` and stays `N` (#58). **And since #71, §4: a RUNNING car lies ON the road** — all eight contact patches raycast against the drawn triangles on **all eleven circuits**, at the racing offset and hard against each white line, with the road mesh's own departure from the placement rule measured in the same run so the bound is derived rather than chosen. §4b reads the source of `Renderer` **and** `CameraDirector`, which used to carry a copy of the same rule |
| `probe:curvature` | Surveyed vs authored curvature, and the inner edge of the ribbon still advancing at every node — nothing folded |
| `probe:kerbs` | How much of a lap is kerbed and how tight the corners are — **and, since #86, that every surface which CLAIMS relief still has it.** #48's band limit is on a height field shared by the kerbs, the paint, the grass and the run-off, and `probe:grain` masks to the road. Facet slope in degrees RMS off the real `makeGrain(256)` texture at stated WORLD wavelengths, floored as well as capped, because "the kerb is not noisy" is passed by a kerb flattened to a mirror |
| `probe:grade` | **The in-race picture against `reference/target/`.** Median luma, RMS contrast, HSV saturation and mean(R)-mean(B) over a stated region, ours against the user's own frames, off `probe:sharpness` shots taken at the scale the real scaler settled on. Bars are the reference frame plus a tolerance. Issue #78 |
| `probe:env` | **What is actually lighting the scene**, in a real browser: the captured sky is fetched from a gitignored directory and falls back silently by design, and a light mast that cannot be placed clear of the circuit is not placed — so both can be false while everything still looks fine. Reports `environmentSource` and the mast count |
| `audit:circuits` | Photographs 11 circuits, 7 camera modes each |
| `shoot:panels` | Measures HUD boxes; fails on overlap, and on the radio card not being on screen at all |
| `probe:radio` | The team radio, in real Chrome: the link band by rendered-sample RMS, the two squelches, the dropout, the ONE MALE VOICE, the interrupt spacing, and that `speech` is emitted on the first `boundary` and never on `onstart` |
| `probe:hudtext` | What the HUD says, including **every** authored radio variant off a fixed seed |
| `probe:hudstrip` | **The race-control strip against `reference/target/77.png`, element by element.** Real `Hud`, real `RaceEngine`, the game's own stylesheet, `getBoundingClientRect`; the reference is DECODED on every run by `scripts/lib/png.ts`, so no number in it is a constant somebody copied out of a picture. Where each of the four blocks sits as a fraction of the strip, the wording, the colour system by HUE (luma cannot separate a red headline from a white one), the ground, the numeral's polarity, and the type ratio, on three frame shapes. **§4 is a PAIRED ARM**: the same message at three severities in one page, asserting the RESOLVED colours differ — because grepping the stylesheet for `tone-urgent` tests the instrument. `HUDSTRIP_BREAK=prefix\|tone\|seq\|ground` puts one row of #15's table back. Issue #15 |
| `probe:tower` | **The running order, after layout, in a real browser** — real `Hud`, real `RaceEngine`, the game's own stylesheet, `getBoundingClientRect`. §1 every rival's lap time in a cell with pixels in it (#35); §2 the row count against the room the panel has, and that positions increment by exactly one (#17, #76); §3 fields of 18/20/22/24; §4 the five things the reference's row is, per row, drawn; **§5 the COPY — where each column sits as a fraction of the panel, against numbers measured off `reference/target/68.png` itself, plus the face, the size relationships, the compound's own colour, the header's wording, centring and weights, and the badge's shape (#76).** Writes `hud-out/tower/*.png` |
| `probe:people` | **Two halves, and the second is not arithmetic.** §1–6: 42 principals, all named, all unique, none within a look distance. §Anatomy (#22): 40 figures × 5 poses, **measured off the drawn markup** — a hand overlaps its forearm, a forearm its upper arm, an upper arm the torso without being buried in it, a held object's grip is inside the hand, and every limb is a filled shape that measurably tapers. 3,615 checks. `PEOPLE_LEGACY=1` runs it against the body as it shipped at `5ac0a09` (**276 of 1,471 fail**); `PEOPLE_BREAK=hands|detach|stick|bury|grip` damages the drawing five ways |
| `probe:ratings` | **The driver ratings model — does it MOVE, does it PREDICT, and do the screens read it?** RTG plus EXP/RAC/AWA/PAC/FOC as a pure projection of the `WorldDriver` the simulation races. A season of wins rates 64 and a season of retirements 59; between two drivers **in the same car** the higher-rated one finishes ahead **69.3%** of 11,600 pairs; caps bind over 340 starts; and **no file in `src/ui/` may read a raw driver attribute** — four were, three of them printing `skill x 100` under a column headed "Pace". Node only and **not load sensitive**. `RATINGS_BREAK=static\|weights`. Issue #77 |
| `probe:smoke` | **The front end, in a real browser, as a player walks it.** A **required set** of routes — the main menu, all eight settings tabs, the driver rack, career create, My Team, team create, the paddock, session select, car setup, the briefing, the strategy screen, Continue, standings, Team HQ and its three rooms, **and since #13/#38 the opening titles, the podium, the press conference and the garage** — each of which must open *and land on the screen id it names*, then a free walk of everything else. Screens are de-duplicated by **what they are** (the shell's own `Screen` id + the headings it prints + its set of buttons), never by the button that led to them, which is what stops a livery swatch reading as a new screen. Rewritten for issue #62 — see §7 |

**Known-failing, all pre-existing and documented:**
- **`probe:handling` 1** (was 4). The steering-feel work took it to **10 ok / 1 failed** —
  see §6, "Three candidates for the swerve". What remains is one assertion covering two
  lanes: the 280 km/h straight (2.98m, a floor no candidate moves and nobody has diagnosed)
  and the 2.6g/280 km/h corner (4.83m, which the old feel left the road on entirely).
- **`probe:drivability` 4, `probe:racingline` 3 — NEW, and new only in the
  sense that these probes can now fail at all.** Nothing was changed in `src/physics/`,
  `src/track/` or `src/ai/` on the branch that added them; every number they report was true
  on `main` before and was being printed and ignored. Two of the three had no assertions
  whatsoever. Full breakdown in §6 and §7 under issue #46. **These are the swerve.**
- ~~`probe:hudtext`~~ — **passes as of the `team-radio-voice` merge**, and independently
  confirmed again by the `fix-race-blockage` work. The bulletin failure ("no team-owned
  bulletin was filed in a 20-minute race") is gone on the merged tree: `team voice: 44
  distinct lines across 31 events`. **Do not go to `RaceEngine.ts` ~2525** — the original
  "call site that never fires" diagnosis was wrong and that code works. Issue #28 supplied
  the correct explanation (the probe parked its own car), and #21 supplied the missing
  half, which was content: 13 authored exchanges became 41.
- ~~`validate:flags`~~ — **PASSES on merged `main`, and it had already been passing before
  the safety-car work of issue #10 started.** Run on a clean `main` on 2026-08-03: exit 0,
  `Flag compliance validated`, zero failures. Issue #6's three failures (219m median form-up
  gap, x1.36 safety car lap ratio) were fixed by the `safetyCarPaceMs` rewrite that is
  already merged — its own comment quotes the 219m — and **nobody re-ran the probe
  afterwards**, so this file carried it as the project's last known-failing probe for
  longer than it was true. Today: median form-up gap **34.4m against a 56m limit**, safety
  car lap **x1.65** a green lap (bar 1.45–2.20), green shown **100m from the Line**, 3 of 3
  lapped cars unlapped, 0 illegal passes, 0 delta penalties. Proved it can still fail — see
  §6. **Check a known-failing entry by running it before quoting it.**
- `shoot:panels` — **9 rail + 2 mirror layout failures. THIS ENTRY USED TO SAY 2 + 2 AND
  THE RAIL NUMBER WAS FOUR AND A HALF TIMES WRONG.** Measured on 2026-08-03 on this branch's
  own base, with the branch stashed, while working #76: **9 rail failures, deduplicated to
  two sentences** — `phone/clear: overlap .hud-pit-cue x .hud-carstate by 138x12px` and
  `phone/pit-choice: overlap .pitprompt x .hud-carstate by 138x12px`, each recurring across
  the landscape-phone scenes. The harness prints a count and then a de-duplicated list, and
  reading the list as the count is how "2" got written down. The mirror figure is right:
  **2**, `phone/pit-choice/cockpit: .hud-notices over mirror[R1] by 26×72px`. §6's claim
  that the rail reached zero was true of the tree it was measured on and is not true of
  this one; nobody re-measured it, which is the exact failure mode this file keeps warning
  about. **Run it before quoting it.** The #76 branch is byte-identical at 9 + 2.
- ~~`probe:weather` — two failures, both the dry line~~ — **FIXED, #42. See §6.** The
  "0.830 against 0.830" was one value used for both sides: `TrackSpline.solveWetLine`
  took its direction from `lineCurvature`'s sign under a comment that had the sign
  backwards, so the wet line was pushed INTO the apex and never left the rubber groove,
  and `TrackSurface` read the on-line water and the on-line rubber for the off-line
  sample. One sign. The probe is green, and it now carries **§5b — twenty-two new
  assertions across all eleven circuits** that name the direction rather than the
  symptom, because §5 could only ever have said "these two numbers are equal at Spa".
- `probe:framing` — **113 failures, and this entry has been wrong twice.** It said 56; merged
  `main` measured **51** on 2026-08-03, so the count had already come down with some other
  merge and nobody re-ran it. It is now 113 and **+49 of the difference is a second
  instrument correction, not a feature**: the probe placed its car at
  `track.elevationAt(car.s)` while `CameraDirector` places every eye relative to
  `bankedCarGroundY`, so it had been projecting the halo and the mirror panes onto a car
  **20mm below the one the camera was looking at**, on every circuit, since that line was
  written — and 20mm moves the halo three per cent of a frame height by the camera's own
  note. `main` with the instrument corrected measures **100**. The remaining **+13 is
  #71**, thirteen of its seventeen new rows at Monaco, whose onboard rig now pitches with an
  11-degree road. The bulk of all three counts is the HUD's `MIRROR_PANES` keep-out, whose
  rectangles were calibrated against the 20mm-low car. Full breakdown in §6 under #71.
  **This is a probe that got stricter twice, not a feature that broke.**
- ~~`shoot:panels`~~ — **0 rail + 0 mirror, exit 0, on the `framing-keepouts` tree.** It was
  **9 rail + 2 mirror**, and this entry used to say 2 + 2 because the harness prints a count
  and then a de-duplicated list and the list was read as the count. Both halves are fixed and
  both were arithmetic in the failure message: the 9 rail deduplicate to
  `phone/clear: overlap .hud-pit-cue x .hud-carstate by 138x12px`, where **138 is the tyre
  panel's own width and 12 is 92 − 80** — the rail's foot on a landscape phone was written at
  80 with a comment saying it reached the top of the tyre panel, and the panel's top edge is
  92. The 2 mirror are `phone/pit-choice/cockpit: .hud-notices over mirror[R1] by 26x72px`,
  where **26 is 220 − 194** — a 176px pit sheet plus a 44px slide put into a corridor that
  had been 227 wide when the number was chosen and was 194 by the time it was measured. See
  §6, "The onboard camera rode the MIRROR IMAGE of the car". **Run it before quoting it.**
- `probe:weather` — **two failures, both the dry line**: on a soaked track the rubbered
  line measures grip 0.830 against 0.830 beside it, and on a drying track a car on slicks
  is no faster on the dry line than off it. Confirmed identical on pristine `main`
  (stash, run, pop) while working issue #32, so it is pre-existing and not the pit-wall
  work. **Real bug, unfixed** — §6 claims the fast line moves off the dry groove and this
  says the grip difference driving that is currently zero.
- `probe:framing` — **passes since the cockpit was rebuilt** (new onboard cameras, mirror table
  measured again). What follows is the history: 5 failures on the `framing-keepouts` tree, down from 113 on `main`, and
  this entry had been wrong twice before that. It said 56; merged `main` measured **51**;
  two instrument corrections took it to 113 (the car placed 20mm below where the renderer
  draws it, +49, and #71's surface attitude, +13). The 113 broke down as **99 `MIRROR_PANES`
  keep-out escapes, 3 rails leaving through the SIDE of the frame, 10 Monaco
  crown/wheel/horizon rows and 1 over-wide pane** — and **108 of them were one sign**: both
  onboard rigs built their orientation as a single Euler with the `+ Math.PI` half turn
  OUTERMOST, so the chassis pitch and roll were taken about axes that half turn had already
  reversed and the camera rode the MIRROR IMAGE of the car, `2 x rigPitch` out. Invisible
  while the attitude was the load lean alone; 22 degrees once #71 put the road into it. Full
  write-up in §6, "The onboard camera rode the MIRROR IMAGE of the car" (#49/#50/#31).
  **What is left is 3 rows of `wide driver: a mirror pane reads 22.2–22.4% of frame width`
  against a 22.0 bound — already violated on `main` at 22.6 — and 2 of
  `monaco cockpit: horizon at 51%` against a 34–50 band, which is the correct number for a
  car on Beau Rivage's climb. Neither bound was moved. Nobody is on them.**
- ~~`shoot:frontend`~~ — **was red on `main` and nobody had recorded it, and the cause was
  not the front end.** It exited 1 on every run with three identical lines, one per
  viewport: `console Failed to load resource: the server responded with a status of 404`.
  The text of a console error is the same for a missing icon as for a missing module, so
  the report said nothing about which. Measured on 2026-08-03 by listening on `response`
  and printing every non-2xx URL the front end produces: **exactly one, `404
  /favicon.ico`.** `index.html` references no icon, `public/` holds only `textures/`, and
  Chrome asks every document for one. Filtered on the URL — the same exclusion
  `probe:smoke` has carried since #62 — and any surviving console error now prints its URL.
  **Same species as `probe:fieldsize` below: a probe going red without anybody noticing.**
  **NOT YET CONFIRMED GREEN**, and the reason is worth writing down: the confirming re-run
  died at load average 47–72 on `TimeoutError: Waiting for selector '.mm' failed —
  20000ms exceeded`, waiting for the main menu after `Start driving`, and it threw before
  the error summary is printed. **That is a fixed 20-second deadline on a probe driving a
  software rasteriser — issue #25's defect exactly, in a third harness.** `probe:smoke`
  and `regress:career` both open that same menu happily on the same tree, so the menu is
  fine and the stopwatch is not. `shootFrontEnd.ts` was NOT rewritten for it: that is its
  own job with its own measurement, and it is listed here rather than done badly.
  **Nobody is on this.**
- `probe:racelog` at FULL distance — **2 failures on the `damage-cascade` branch, `6.75 cars
  retire per race` and `13.88 car-to-car contacts a race`; THREE on merged `main` at
  `ae6c981`, at 10.13, 26.88 and a player-contact bar of 3.00 against 1.20.** **This entry
  had said 11.50 and 22.50 and BOTH were stale — that is the third time a count here has
  been wrong by a merge — and the third failure had never been recorded at all.** The
  player's bar is #12's crash half and it now passes. Byte-identical before and after the
  #44 fix, so cars racing past the flag is not part of it. See §6, "The damage cascade", and
  §7.
- `validate:race` — **2 failures, not 1: `monaco: fastest lap 150% of reference` AND
  `cota: fastest lap 145% of reference`,** both #1 and both pre-existing on a pristine `main`
  measured 2026-08-04. **This entry had recorded only Monaco.** On the `damage-cascade`
  branch it is still 2, with COTA's changed in character — its pace bar passes there now and
  what fails is `cota: 187.9s spread between fastest and slowest car`, which is attributable
  to the damage-model change (measured by disabling the stranded change and reproducing it
  byte for byte) and is not isolated further. See §6 and TESTING.md.
- `probe:cascade` — **1 of 4 sections, §4 at `5.5 of 20 cars a race ground under 0.50`
  against a bar of 4.** New with the `damage-cascade` branch, red on the branch that
  introduced it, and the bar was NOT moved to fix that. See §6.
- `probe:blockage` — **1 failure, `monaco [held]: 2 cars got past a car standing on the
  racing line in 90s (1.3/min, floor 2.5)`.** Pre-existing and identical on a pristine
  `main`, measured 2026-08-04; never previously recorded here.
- ~~`probe:fieldsize`~~ — **PASSES. Fixed by the `race-lifecycle-fixes` branch, issue #44.**
  It was **16 failures** on merged `main` at `8cde5ae` on 2026-08-03, not the 14 this entry
  had said and not the 23 it said before that — **the count has now been wrong here three
  times running**, because it moves with any change to how a race runs and nobody re-measures
  it. Do not quote it; run it. What it was: nothing in the step loop read `car.finished`, so
  a car that had taken the chequered flag went on being driven, went on counting laps, and
  went on being eligible to retire for as long as `checkSessionEnd` held the session open —
  180 seconds. See §6, "A race that did not know it had ended". Now **0 failures**, with the
  finisher counts at 20/22/24 cars byte-identical to before, so nothing else moved.

- ~~`probe:pitcrew`~~ — **was RED on `main` and NOTHING RECORDED IT, which is the fifth time
  that has happened in this project.** Issue #24 had it written down as **6** failures;
  merged `main` at `0c39917` measured **2**, both `Monza / nobrake`, and the issue's own
  quote put the speeding penalty on `waylong`, which passes. **Fixed — 0.** The substantive
  one was a gameplay defect: serving a drive-through silently discharged a tyre stop the
  driver had asked for and not yet had. See §6, "A missed pit box was unrecoverable". The
  probe now also carries an anatomy section that fails **11** against the crew figure as it
  shipped, and a staged drive-through section without which the recovery fix has no failing
  test at all — with all three fixes reverted the probe reads **8**, so `main` was carrying
  four times the defect anybody had counted.

**Corrected record — `probe:hudtext` (#5).** This file used to say the failure was "an
engine call site that never fires (`RaceEngine.ts` ~2525)". **That diagnosis was wrong and
an agent sent to that call site would have found working code.** The probe builds a race
with `playerIndex: 0` and never writes `engine.playerControls`, so its player car sat on
its grid box at zero throttle; the stopped-car bug (#28) then froze the entire field behind
it, and a frozen race files no bulletins because nothing happens in it. Fixing #28 made the
probe pass with no change to the call site or to the probe: **44 distinct team lines across
31 events, 17 messages on the team channel.** Trust the mechanism, not the note.

---

## 5. Conversation history — the user's own words

Preserved verbatim because the phrasing carries information a summary loses.

### Early: graphics quality
> *"nah its still not enough, like its not to that caliber that is expected... its still kinda mid."*
> *"the graphics are utter dogshit."*
> *"why are you unable to get to the quality and rendering as everyone else is able to?"*

### Simulation fidelity
> *"the barriers, the maps should be actually drawn to how it looks in real life. also racing lines most optimal? how close the car gets the redder it becomes, yellow mild, green is good."*
> *"the cars never start off on the track, its always from the paddock following the pit lane rules."*
> *"F1 weekend format is a must... q3, q2, q1 need to happen."*
> *"when you hit a barrier the car is supposed to bounce off of it."*
> *"laptimes should not be deleted until all parts of the car are not off the white line."*
> *"you should be putting up signals somewhere on the map... what sector got what flag."*

### The map/quality complaint that changed how I verify
> *"also all of the other maps still have the weird black lines and grainy maps... YOU NEED TO FIX EVERY MAP."*

### Handling
> *"the car is literally gliding when the user turns, its genuinely not a good user experience whatsoever, its very shit, it randomly starts oversteering and makes some goofy donuts."*
> *"if the racing line is green how did i go off the track? it seems to be swerving a lot again."*

### The car
> *"the lighting is cooked and youre messing up, these are parts that move and certain parts that don't move, I need you to research how an F1 car looks like and moves and what parts are used and understand the entire study completely cuz you seem to be screwing up the most simplest things."*
> *"the tires are clean and smooth, yours have lines on them and its wrong."*
> *"the pipes that are supposed to be attached to the front wing are just flying?"*
> *"there is some black floating piece above the tires."*
> *"the halo is also floating atp?"*
> *"the front wing and the front is so big versus the back wing is super tiny."*
> *"it looks like the hands are turning from the steering wheel but there is blue lego hands on the cockpit makes it seems like the hands are detached."*

### UI
> *"the UI is still mid dude this isn't how a game UI looks like, take a look at Real Racing 3 on the iOS app and shit the way that looks, or like monoposto UI."*
> *"the radio stuff is being covered by the pit options."*
> *"whats this bullshit of holding the minimum every sector make the radios legit and smart think of it like a genuine interaction."*
> *"that text box i told u to make it a square and make it bigger its so hard to read, and you have to type it out in a typewriter animation as well as say what it actually says like volume wise."*
> *"also the radio messages have to vary why is it always the same message? also it seems like whatever the message is saying is so different than what the voice is saying, we also need one voice and use the male one not the female one i don't like that one. on top of that i cant see any of the messages bruh"*
> *"this is so much better i just atp wouldn't say anything for the audio if its a conversation because you don't need to be saying what the driver says ykwim? but this is wayy better for sure."*
> *"Also still seems like you have the same statement when something happens, we need to vary it up, like once you gotta ask if they okay or maybe another time, u say like better luck next time, or like im sorry we'll have to retrire the car here."*
> *"also like i said get rid of the female voice. only keep the male voice"*
> *"why does it seem like the same person as the team principal for all the teams?"*
> *"why can I only see like 4 cars on the leaderboard, where is everyone and all the cars?"*
> *"don't do this shit. just have the team radio in some message and then top right corner or smth just be like continue and then once the user presses continue you can check the stats and shit."*

### Race control / stewards
> *"the FIA doesn't say shit but give notifications, the rest of the stuff happens between the team principal and the driver."*
> *"if I had no room to make a turn because the other car kinda boxed me out, or like I was at the apex first and by the rules they weren't and therefore that corner should've been mine but they passed me and caused me to slow down / go off the track, they should be told to give me the position back."*
> *"if there is a penalty, they have to serve it in the pitlane otherwise if they don't pit it gets added to their final time at the end of the race."*

### AI
> *"inherently the AIs are not that smart... if there is a car in front or something that doesn't mean that they go into the car to try to crash into them?? when im in the pitlane and i haven't moved, they shouldn't just like crash into me in the back."*
> *"there are too many accidents happened and way too many penalties being given out... real f1 drivers don't crash that much they are a lot more careful but very competitive."*

### Career / story
> *"lets make this the entire story line, the main user is a new rookie on his route to becoming an F1 driver and more importantly an F1 champion. starts off with F3 and then gets into F1. top 2 in each championship end up being moved up the ranks."*
> *"My Team Mode: You act as both the team owner and the lead driver. You design the car livery, sign sponsors, choose an engine supplier, hire a teammate, and build a racing empire from the ground up."*
> *"I also want you to get the complete storyline done... Right now, apparently, it's there, but it's jittery. It's not clear what's going on, what you're supposed to do, or how it works."*
> Full world requested: *"All the other teams / Their stories / News media headlines / Your analyst / Your publicist / Your marketer / Your PA / Your manager / Your contracts / Your sponsorships / Your agencies."*

### First-run / identity
> *"imagine if I logged into the website for the first time, what would i see? rn it seems that i am logging in with [the owner's name] somehow, but in the future how would we do that... do I need to logout someway or some form?"*
> *"I have yet to see the in game renders at all about the podiums, the career starts."*

### Process criticism — worth keeping
> *"what the fuck are you keep on testing for all i see is that you start a new session the car goes in a straight line, and then it crashes, what are you getting from that? i don't see you making the changes that we talked about?"*
> *"with all the coding prowess that you have and all the skills and mcps and shit you can do you should've been done with this a while ago. not sure why you are still struggling so much. especially when you are able to run so many sessions at the same time in parallel."*
> *"you need a separate session that runs and debugs and goes through everything... just an agent that looks through all of the files and like finds the bugs so I don't have to manually tell you that."*

---

## 6. What has been done — with the measurement that proves it

Ordered by impact. Each of these was verified on merged `main`.

### The damage cascade — #26's third cause, closed at two of its three links (#26, #12)

**The direction of the arrow was measured before anything was changed, because "20 of 26
retiring cars were already broken" is a correlation and the fix is different for each of
its two readings.** `diag:attrition` gained three instruments for it — a per-cause damage
ledger (`DamageSource` in `DamageModel.ts`: every loss booked against contact, the barrier
or wear), an excursion counter, and an exposure-weighted excursion rate by health band.

**Re-baselined first, and BOTH headline numbers in this file were stale.** `probe:racelog`
at `RACELOG_LAPS=full` on merged `main` at `ae6c981`, 4 circuits × 2 seeds:
**10.13 retirements and 26.88 contacts a race**, not the 11.50 / 22.50 recorded here and in
the issue. It also failed a THIRD bar nobody had recorded: **the player is in 3.00 contacts
a race against a derived share of 1.20**, which is #12's crash half.

**What the instruments said, at #26's own configuration (Silverstone, F3, P18, medium, 2
seeds, full distance):**

| | |
|---|---|
| the field's damage ledger | **72% car-to-car contact** (56.7 health-units a race over 113.5 damaging impacts), 27% barrier, 1% wear |
| excursions a race | **183.5**, of which 94% rejoined — the 6% that did not are the beachings |
| contacts under a neutralisation | **1.00 of 44.00 (2%)** — the safety-car loop does NOT generate contacts, so the arrow runs one way |
| beached cars still MOVING when retired | **13 of 19**, at 0.7–1.9 m/s; only 3 were at a standstill |

**And the dose–response, which is what a correlation has to survive.** Excursions per 1000
car-seconds ON the road, by the car's worst component — five bands, monotone, which a
threshold artefact cannot produce:

| worst part | rate | |
|---|---|---|
| ≥ 0.95 | 0.86 | ×1.0 |
| 0.85–0.95 | 1.23 | ×1.4 |
| 0.70–0.85 | 1.36 | ×1.6 |
| 0.50–0.70 | 1.60 | ×1.9 |
| **< 0.50** | **3.29** | **×3.8** — 35% of all excursions on 16% of the exposure |

So contact breaks the car, a broken car leaves the road, and **the knee is below 0.50**.
That is where the leverage was applied, and it is why it was not applied to the contact
rate in `src/ai/`: excursions are essentially zero for the first three tenths of a race and
121 of 162 fall in tenths four to six. The field can drive. It stops being able to once it
is broken.

**Three changes, all in the two links this named.**

1. **An impact can only do so much damage, however many times it is repeated.** The linear
   term took `rate * w` off whatever was LEFT, every time, with no reference to how hard
   the hit was — a ratchet, so a sequence of ordinary touches walked a component to
   `COMPONENT_FLOORS`, which is the last value before a car cannot corner at all. Measured:
   the field's worst component fell 0.94 → 0.50 and its minimum was 0.10, the front wing's
   floor exactly. A non-terminal impact may now wear a component to `1 - s * w` and no
   further — **derived, being the loss the model's own linear term would produce at
   `rate = 1`**, so it is the model's worst case for a single hit of that severity. A
   `writeOff` bypasses it entirely, and `probe:damage`'s three-hits-to-strip-a-wing ladder
   is untouched: a 0.8 hit still bottoms the front wing at 0.20, under the 0.30 detach.
2. **A sidepod rub no longer bends all four corners of the suspension.** The side zone put
   **0.6** on `suspFL`/`suspRL` — the largest weight on an unrepairable component anywhere
   in the table, and larger than the **0.35** a square nose-first impact puts on the same
   corner, which cannot be right in either direction. It mattered because `applyTo` weights
   the worst corner and because a stop replaces the nose and the sidepod panels and cannot
   touch a suspension corner. Twenty ordinary side contacts left `baseMu` at **88.3%** of
   pristine against the **0.90** the AI's own `commitmentScale` leaves itself — the car was
   asking every corner for more grip than it had. At 0.35 the same twenty leave **93.2%**.
3. **A car that is going somewhere has not stopped.** `checkStranded` retired an off-road
   car that had been under `STRANDED_SPEED_MS` = 2.5 m/s for nine seconds and never asked
   whether it was moving — so **13 of 19 beached cars were written off while crawling out
   under their own power at 0.7–1.9 m/s.** The timer now resets when the car has covered
   its own length (`CONTACT_GAP_M`), bounded by `BEACHED_ABANDON_S`. Off the road only: the
   on-track rule and `probe:blockage`'s ground are untouched.

**What it did.** `probe:racelog`, `RACELOG_LAPS=full`, 4 circuits × 2 seeds, before and
after on the same seeds:

| | before | after | bar |
|---|---|---|---|
| cars retired a race | 10.13 | **6.75** | 3.0 |
| car-to-car contacts a race | 26.88 | **13.88** | 12.0 |
| **the player's own contacts** | 3.00 | **0.25** | 1.20 — **passes** |
| the player carries a badge | 13% | **0%** | 20% |
| failures | 3 | **2** | |

and underneath it, `diag:attrition` at #26's configuration:

| | before | after |
|---|---|---|
| retirements a race | 13.00 | **7.50** |
| contacts a race | 44.00 | **20.50** |
| `Beached in the gravel` | 9.50 | **2.00** |
| retirements already under 0.70 while racing | 20 of 26 | **7 of 15** |
| retirements already under **0.40** | **15 of 26** | **0 of 15** |
| health lost to contact | 56.7 over 113.5 impacts | **31.0 over 68.0** |
| excursions rejoined | 94% | **98%** |

**`probe:stewards` went from failing to passing without its threshold being touched** —
9.7 penalties implied for a Grand Prix on clean `main` (bar 8), **2.7** after. Fewer
contacts is fewer incidents on the stewards' bench, which is #12's complaint measured from
the other end.

**What did NOT happen, and it was predicted the other way.** Neutralisations did not fall
with contacts: **23.9% → 31.3%** of the race, on a flat deployment count (5.50 → 5.38).
The beachings that vanished were push-recoveries; what is left is `Accident` and
`Accident damage`, which are craned and swept, so the race is interrupted slightly less
often and for longer each time. **The excursion count did not fall either** — 183.5 → 205.0.
Both bars moved because excursions stopped becoming retirements and damage stopped
compounding, not because the field stopped leaving the road.

**The probe, and it goes red in both directions.** `probe:cascade`
(`scripts/probeDamageCascade.ts`) judges the mechanism where `probe:racelog` judges the
race. Four sections, every one asserting a floor as well as a ceiling, because a field of
indestructible cars is a worse simulation than a field that eats itself: the ratchet ladder
and what it costs `baseMu`; that a write-off still destroys a car and that contact still
hurts; that a crawling car survives, a stopped car is still retired, and a car that
pottters about off the road for ever is still ended; and one full-distance race counting
how many cars are ground under 0.50. **`CASCADE_BREAK=ratchet` restores the pre-fix damage
model and takes it to 12 failures**; disabling the progress test takes section 3 red on its
own.

**Section 4 of that probe is RED on this branch and the bar was not moved.** 5.5 of 20 cars
a race are still ground under 0.50 on a component while racing, against a bar of 4 derived
from the sport. The first version of it read 5 against the 4 on ONE seed — one car either
side of a decision — and the response was to make the MEASUREMENT better (two seeds and a
mean, the same two `probe:racelog` and `diag:attrition` use at this configuration) rather
than the bar looser. It then read 5.5. That is the honest state: the cascade no longer
converts damage into retirements — 2 of 15 retirements were in that band, against 15 of 26
under 0.40 before — but the field still grinds a quarter of itself into it.

**One number in this was got wrong and `validate:race` caught it, which is worth keeping.**
The first backstop on the progress test was `RECOVERY_BACKSTOP_S` (210s) — an existing
constant of roughly the right kind, reached for because it was existing. It answers a
different question: how long before the MARSHALS are finished, not how long a DRIVER may
take. A car spent three minutes shuffling around the COTA run-off and finished the race,
and `validate:race` read it back immediately as `cota: 187.9s spread between fastest and
slowest car`. 187.9 is 210 minus a lap. `BEACHED_ABANDON_S` is now derived from the two
numbers the test is built out of — the deepest a car can be and still be pushed rather than
craned (`RECOVERY_CRANE_OFFROAD_M`), over the slowest speed that still counts as progress
(`CONTACT_GAP_M / BEACHED_RETIRE_S`) — which is 19 seconds. **An existing constant is not
automatically the derived one.**

### Rendering: the single biggest fix
The dynamic resolution scaler dropped below 60fps and could only climb above **68fps**,
which a vsync-limited display cannot report. **Dead code.** Every session on every circuit
collapsed to `MIN_SCALE = 0.5` — a quarter of the pixels — within two seconds and stayed.
It also reacted to the startup transient (shader compilation, 3–15fps for ~5s).

- **25% of native pixels → 81–100%. 19–30fps → 48–60fps.**
- The bottleneck was post-processing at **71% of frame time**, not the scene. Bloom was
  14.4ms of a 31.5ms frame — and none of it was the blur chain; it was two full-resolution
  operations on a half-float buffer.
- `EffectComposer` clones the target it is given, so `samples: 4` multisampled every
  full-screen quad.
- Sharpness measured **5.4–11.3× better**, from below Monoposto to inside the real-footage
  range.
- **Why nobody found it:** `audit:circuits` drives the renderer with a hard-coded `dt` of
  1/60, computing exactly 60fps — neither below 59 nor above 68 — so **the scaler never
  moved in the audit.** Every audit PNG ever produced was shot at full resolution. The
  harness was photographing an image no player had ever seen.

### Rendering: every phone was on the cheapest image the renderer can draw (issue #29)

The tier was `touchPrimary || cores <= 4 ? 'low' : 'high'`, and `touchPrimary` is
`matchMedia('(pointer: coarse)')` — so **every phone that has ever existed was `low`**, and
`low` withheld the post-processing chain, the shadow map, MSAA and half the geometry as one
indivisible decision, with no in-game control. This is the mirrors defect one level up, and
the reporting device is a phone.

**How much of "the graphics are utter dogshit" is the tier rather than the renderer?**
Measured, not argued. `probe:sharpness` gained a grain metric — mean absolute Laplacian of
luma in six horizontal bands, read back inside the frame that drew it, at the resolution
the scaler actually settled on — and a `SHARP_QUERY` passthrough so a tier can be
photographed at all. Bahrain, cockpit, identical frame, scale 1.00, buffer ~2940×1396:

| tier | band 1 (horizon) | band 2 (mid-distance) | band 5 (near field) |
|---|---|---|---|
| `low` — what every phone got | **20.3** | **63.6** | 3.0 |
| `low` + post chain, low detail | 2.1 | 18.7 | 6.7 |
| `medium` (post, full detail, no MSAA) | 4.0 | 22.6 | 6.2 |
| `medium` + MSAA | 1.7 | 15.5 | 5.8 |
| `high` — what the developing machine got | 1.2 | 14.8 | 6.1 |

**The phone's image carried 16× the high-frequency speckle at the horizon and 4.3× in the
middle distance, and the cause is the missing post chain, not the renderer.** Turning post
on and changing nothing else — geometry still at low detail, still no MSAA, still no
shadows — recovers 9.7× of the horizon band and 3.4× of the mid-distance. Geometry detail
contributes nothing measurable (low+post 18.7 against medium's 22.6, i.e. slightly worse).
MSAA is worth a further ~1.5×. Chase view agrees within 10% on every row. This is the
user's *"all of the other maps still have the weird black lines and grainy maps"* and it is
a tier artefact.

**Can a phone afford the chain? Yes — and it is not even a trade.** The obvious objection is
that the post chain was 71% of frame time, so switching it on for phones would tank the
device. Measured on an Apple M5 with GPU timer queries, in paired A/B inside one session, at
**390×844 @ dpr 2 — the pixel count a phone actually draws**, not a desktop's:

| | Bahrain | Monaco | Spa |
|---|---|---|---|
| scene alone (no chain) | 5.02ms | 4.90ms | 5.14ms |
| scene + post chain | 9.78ms | 8.23ms | 10.98ms |
| post chain costs | +4.26ms (1.9×) | +3.35ms (1.7×) | +5.68ms (2.1×) |
| MSAA on top of that | +1.69ms | +1.32ms | +4.45ms |
| **`medium` @ scale 0.50 vs `low` @ scale 1.00** | **3.63 vs 4.99ms — 27% CHEAPER** | 5.17 vs 4.99ms — 6% dearer | **3.90 vs 5.51ms — 29% CHEAPER** |

The last row is the whole decision as one number, measured as one paired factor
(`PERF_PAIR=tiertrade`) rather than composed from the others, and the spreads are tight
(−1.82..−1.18, −1.15..+0.56, −1.95..−1.25). **The post chain at a quarter of the pixels
costs the same or less than no chain at full resolution**, and the grain table above says
`medium` at scale 0.50 still measures **32.8** in the mid-distance against `low` at scale
1.00's **63.6**, and **6.8** at the horizon against **20.3** — 1.9× and 3.0× cleaner while
being no more expensive. A phone was paying full price for the worse image.

What landed:
- **`src/render/QualityTiers.ts`** — one place that decides what every `quality === 'high'`
  gate in `src/render/` means. Three tiers and four independent switches (post, shadows,
  MSAA, resolution ceiling), because the four do not scale together and the binary tier
  forced an all-or-nothing choice a phone always lost.
- **Detection cannot solve this and does not pretend to.** `hardwareConcurrency` is clamped
  on iOS — every iPhone reports the same small number whatever silicon is behind it — and
  `deviceMemory` is not implemented in Safari at all. Any rule written on those reproduces
  the bug. So `auto` starts from a floor it is confident about and then **measures**:
  `Renderer.updateAutoTier` promotes a tier after 8s under budget *at the scaler's ceiling*
  and demotes-and-latches when the resolution scaler has run out of room. Same shape as the
  resolution scaler, which is the only thing in this renderer that has ever correctly
  described the machine it was on. `auto` is still the default; it can no longer pin a phone
  at `low`.
- **`PostFX.enabled` was `quality === 'high'` and `readonly`.** The chain now builds and
  tears down on demand, so the setting takes effect without ending the session.
- **MSAA has two homes and they did not agree.** The GL context's `antialias` attribute is
  what antialiases when the chain is off and is *dead* when it is on — the samples that cost
  bandwidth then are the composer target's. Before three tiers existed the two could not
  disagree; `medium` is post-without-MSAA and would silently have paid for four samples a
  pixel. Both follow one switch now, and `probe:graphics` asserts both.
- **`probe:graphics`, 67 checks**, reading the **GL context** — `getContextAttributes()
  .antialias`, `shadowMap.enabled`, whether a composer was allocated, the target's
  `samples`, the drawing-buffer size — rather than the settings object, because a build with
  the wire cut has a settings object that agrees with itself perfectly. **Proved it goes
  red:** deleting the arguments to `new Renderer` in `main.ts`, which is the exact bug the
  issue describes, takes it from **67 ok / 0 failed to 48 ok / 19 failed**, and the three
  tiers collapse to one GL configuration.

### Auto quality latched DOWN permanently on transient load (issue #73)

> *"everything is very grainy again and like you can't really see anything in front of you
> to a high quality its pixelated and idk why its like that"*

**A regression introduced by #29 the same day, and the mechanism was exactly as filed.**
`Renderer.updateAutoTier` demoted a tier the instant `frameCostMs` read above
`AUTO_DEMOTE_MS` while the scaler happened to be at `MIN_SCALE`, and set
`autoLatchedCeiling` to the tier it was **leaving** — which the promotion path then refused
forever (`if (!up || up === this.autoLatchedCeiling) return`). Six headless Chromes were
running on the user's machine at load average 17–148. The scaler gave up pixels first
(correct); then `high` → `medium`, latching `high` out; then `medium` → `low`, latching
`medium` out. They finished on `low` — **20.3 horizon / 63.6 mid-distance grain against
`high`'s 1.2 / 14.8, i.e. 16× and 4.3× more speckle by #29's own table above** — and it
never came back, with nothing on screen saying it had happened.

**Two faults, not one, and both had to be fixed.** The evidence was one trimmed mean over
45 frames — about three quarters of a second — and the consequence was permanent.

- **Duration.** A demotion now needs `AUTO_VERDICT_S` (6s) of **unbroken** trouble at
  minimum resolution. Any comfortable frame resets the clock. That is eight times the
  evidence, and the resolution scaler continues to absorb everything shorter, which is what
  it is for. Measured: 20 five-second bursts of 40ms frames at `MIN_SCALE`, each broken by
  0.2s of calm, move the tier **not at all**.
- **Repetition.** The latch survives — deleting it is not the fix, because promoting into
  `high` turns the shadow map on and `applyResolved` then marks **every material in the
  scene** `needsUpdate`, a stall of a few hundred milliseconds — but it now counts. A tier
  is retried **once**; a **second** failure is a verdict about the device and latches
  (`AUTO_LATCH_AFTER_DEMOTIONS = 2`). The worst case for a genuinely weak machine is one
  extra stall per tier per page load, which is bounded and stated.
- **Escalating proof.** A retry of a tier that has already failed costs **twice** the
  comfortable time the first attempt did (`promoteAfterS`), so a machine hovering on the
  boundary walks away from it instead of flapping. Measured: twelve alternating
  trouble/calm cycles produce **6 tier changes and exactly 1 promotion into `high`**, then
  it stops.
- **The player is told.** A one-line renderer-owned banner — *"Graphics reduced to Low to
  keep the frame rate"* / *"It will go back up on its own — or set it in Menu ▸ Settings ▸
  Video"* — and *"Graphics back to High"* when it returns. A routine first promotion is
  **not** announced; auto doing its job quietly is the design. It is deliberately its own
  element with inline styles and is **not** inside `.hud-notices`, whose band `shoot:panels`
  measures.
- **The decision moved out of `Renderer` into `AutoTierPolicy` in `QualityTiers.ts`** — no
  THREE, no DOM — for the same reason `RenderPose.ts` exists: so a probe can drive **the
  real rule**. `Renderer.updateAutoTier` is now glue that derives the scaler's two facts and
  applies whatever comes back, and `probe:autotier` §6 asserts by source inspection that no
  threshold or latch is compared against anywhere in `Renderer.ts`.

**A tier chosen in Settings was already safe, and that is now measured rather than
asserted.** `resolveGraphics` sets `adaptive` from `tier === 'auto'`, and `updateAutoTier`
reads it first. Five minutes of 40ms frames at `MIN_SCALE` against a stored `quality:'high'`
move nothing — tier, `shadowMap.enabled` and the composer all unchanged, and no notice is
shown. The same holds for a stored `medium`, checked separately so *"it had nowhere to go
anyway"* cannot be what passes it. **No second bug.**

**`probe:autotier` — 55 checks, 40 of them with no browser at all.** §1–§4 drive the real
policy off synthetic frame costs; §5 loads the real game in headless Chrome and drives
`Renderer.feedFrameCost` — the real policy, the real `moveTier`, the real `applyResolved` —
then reads the **GL context**, because a tier that "came back" without `shadowMap.enabled`
and the composer coming back with it has not come back. **It is not load sensitive**: every
frame cost is stated, never measured, so unlike `probe:renderperf` it says the same thing on
a busy machine.

**Proved it goes red.** Restoring the old rule verbatim inside `AutoTierPolicy.update` —
demote on one window, latch on the first failure — takes it from **55 ok / 0 failed to 33 ok
/ 22 failed**, and the two headline lines are the user's session:

    FAIL  THE TIER COMES BACK WHEN THE LOAD GOES AWAY  — low -> low
    FAIL  THE REAL RENDERER GETS BACK TO HIGH          — on 'low'

Under that same re-break the four manual-tier assertions stayed **green**, which is the
independent confirmation that requirement 4 was never broken. `probe:graphics` **72 ok / 0
failed** unchanged.

### The world
- **Corner "cliffs":** the ground beyond every circuit was one flat quad at y = −0.62
  while circuits climb to 58m at Spa. The vertical skirt was as tall as the circuit was
  elevated — mean 4.1m at Bahrain, 27.2m at Spa, 58.6m worst. Now 0.97m everywhere.
  New `Terrain.ts` samples the circuit's own elevation so ground and road meet by
  construction.
- **Banking** was applied with no limit on lateral distance: Zandvoort's run-off edge was
  drawn **7.4m above** the racing surface.
- **`carGroundY` ignored the banking**, so a car displaced sideways on a banked corner was
  placed at the CENTRELINE's height. Against the drawn triangles, at 80% of half-width:
  **1.560m at Zandvoort** (s=4127, 18° through Hugenholtz and the final turn), 0.392m at
  Spa, zero on the other nine. `bankedCarGroundY` now sweeps the car with the same
  `bankHeight` the road mesh is swept with, bounded the same way, so the two cannot
  disagree: **0.000m on all eleven circuits, 17,220 rays.** Every renderer-side placement
  goes through it and `probe:banking` fails if anything in `src/` outside `TrackMesh.ts`
  calls the flat rule. (Issue #3, closed 2026-08-03.)
- **The centreline turned tighter than the road is wide** at ten nodes, so the inside edge
  of the ribbon ran backwards and the asphalt folded over itself — COTA s=3431 at **−0.203**
  of the centreline's advance, Bahrain s=2544 at −0.009, six folded spans and 28 under the
  margin. Fixed by easing the CENTRELINE, not by narrowing the road: `realGeometry` carries
  a control point every ~25m, so a hairpin arrives as one vertex turning through 130°, and
  the fold is a sampling artefact of the trace rather than a road that is too wide.
  Narrowing alone was measured and does not work — it takes Bahrain, Spa, Monza and COTA to
  the 12m floor (from 15m, below the FIA-recommended width) and still leaves Monaco folded
  at −0.072. After easing, the worst span on the calendar advances **0.342** (Monaco s=336)
  against a 0.30 margin and **nothing folds**; the width pass now narrows nothing at all and
  stands as the guarantee. Lap times did not move: `validate:tracks` worst error 5.7%, mean
  bias +1.7%, identical to before. (Issue #4, closed 2026-08-03.)
- **Divots:** `computeShoulders` tested a probe **disc as long as the road is wide**, so on
  corners it read the road's own asphalt as an obstruction — 162 false zeros, **134 of them
  self-blocked**, each dragging 84m of shoulder to nothing. Bahrain's Turn 1 had asphalt
  then a 1.03m drop into the desert. Divots by raycast: **528 → 127.**
- **Kerbs:** 42.6% of every lap was kerbed (59% at Monaco). Threshold 400m → 250m radius;
  now 33.9%. Astroturf added.
- **Black seams:** the ground plane showing through a 0.45m unfilled slot along both road
  edges, 4.7–11.6km per circuit. Bahrain's sandy ground hid it — which is exactly why
  Bahrain-only verification kept passing.
- A grandstand was drawn at the **world origin** on every circuit (an empty InstancedMesh
  drawing one instance at identity). At Jeddah the world origin is on the road.

### The game rebuild
- **The car is new.** One sculpted shape (`film/src/car_shape.py`), cut and packed by
  `tools/car/` into `src/render/car/car.bin` at four levels of detail (60k, 17k, 10k and 7k
  triangles). Everything below about lofts describes the car it replaced.
- **Steering is a slip target, not a wheel angle.** The aids ask for the slip angle the tyres can
  use and a loop at physics rate finds it; the AI drives through the same path.
- **The grid no longer jams at the start.** Twenty cars converged on one line, each giving up a
  share of the last one's speed. They now hold their lane until there is room.
- **Daylight exposure depends on which sky is loaded.** 0.333 was fitted to captured skies that
  are not in the repository; without them the road drew at 17–42 of 255. See `EXPOSURE_GENERATED`.
- **The engine is one pressure pulse per firing** on the audio thread. `npm run compare:engine`
  measures it against the V6 in `film/src/engine.py`.
- **`probe:frontwing` is gone with the car it measured**: it repainted one cell of the old atlas.

### The old car
- **`loft()` wound both end caps inward on every loft in the project.** Correct for
  sections whose z increases; every list in `CarMesh` is authored front-to-back. All
  "capped" lofts were hollow. **The airbox had no intake at all** — 250 of 250 throat
  vertices hidden from every direction, ~300 triangles never drawn. Three previous passes
  "fixed the airbox" behind a skin that was never what hid it.
- Rebuilt against **FIA Technical Regulations Appendix 1** (explicit XYZ polygons in mm),
  with the conversion written into `CarMesh.ts` as a ~150-line reference block.
- **Tyres:** 28 painted tread lines and 36 cycles of sine in the normal map — on a slick.
  Compound band 16mm → 28mm. Albedo graining was reading as blistering.
- **Suspension:** front ball joints **130mm out of position** (Art. 10.3.4 caps the
  outboard joint 40mm below wheel centre; ours was 156mm). Members were round 42mm bar;
  now 78×22mm aerofoil, the 3.5:1 regulation aspect limit. Vertical span in the onboard
  frame **73–100% → 10–13%**.
- **DRS hinge was on the flap's leading edge**, from which a slot physically cannot open.
- **Wheels sat 20mm underground** — the drawn asphalt is `ROAD_SURFACE_Y` above the
  simulated elevation and cars were placed on the elevation. A 237mm-wide bite from every
  tyre. `carGroundY()` now owns that arithmetic.
- **24 suspension members floated**, worst 154mm. The halo was bolted to nothing (hoop
  66mm clear, pillar 74mm). The "black slab over the rear tyre" was the rear wing endplate.
- **Materials:** painted bodywork was at **metalness 0.26** — a physically impossible
  half-metal that deletes a quarter of the diffuse and tints highlights with the paint's
  own hue. That was the "blown out white plastic" look; global exposure was never the
  problem.
- Front wing endplate was 25mm too far out (placed at the 1000mm *bodywork* limit; the
  wing's own limit is 975).

### The asset slot loader, and the shippability guarantee (issue #36)

The mechanism §3 described as existing, and which did not. `grep -rn "public/brand" src
scripts audit` returned nothing; `public/` held one directory, `textures/`. The generated
marks were always real; the override half was missing, and #8 and the livery editor had
both been written against a boundary that was not there.

**The contract, in one table.** `src/render/BrandAssets.ts`:

| | |
|---|---|
| Team-scoped | `public/brand/<team-id>/<slot>.png` → `.webp` → `.svg`, first hit wins |
| Slots | `badge`, `sponsor`, `portrait`, `livery` |
| Shared | `public/brand/shared/<slot>.…` — `material`, `lut`, `envmap` |
| Team id | the id in `src/data/roster/` — same boundary the names already swap on |
| Falls back to | `MARK_DEVICES` (`LiveryDesign.ts`), `SPONSORS` (`Livery.ts`) |
| Ignored | `public/brand/` is in `.gitignore` |

- **`badge` replaces the generated device rather than sitting on it**, at the same three
  stations, and it shows even for a team whose `mark` is `-1` — the default, and what every
  car on the real grid has — because a user who has put `ferrari/badge.png` on disk has
  chosen a mark. `sponsor` replaces the 115mm title wordmark on the sidepod and nothing
  else; the small print stays generated, because a flank carrying one graphic and no small
  print reads emptier than one carrying none. `livery` is a whole replacement atlas, laid
  over the painted panels and UNDER the badge, so a community livery still gets the team's
  badge stamped where the game puts badges. The twelve flat swatches are repainted after
  all three and are deliberately out of reach: they are not graphics, they are the single
  texel a wishbone, a tyre and a visor pin their UVs to.

- **DELETING `public/brand/` RETURNS THE RENDER TO BYTE-IDENTICAL, and that is measured.**
  `probe:assets` builds one team three times in ONE GL context — no file, file dropped in,
  file removed — and sha256s three views of each. Separate page loads would have left "and
  the two contexts agreed" as an unstated premise, which is the class of hidden assumption
  §3.2 exists to catch. **35 ok / 0 failed.** The middle arm moves 1047 pixels across the
  three views, in a bounding box on the engine cover and the flank; **0 of those 1047
  carried the badge's hue before and 146 do after**; and the third arm is
  `5f21ed39e05c / 44d258083e0b / a3ea642d3f06` against the first arm's identical three.

- **Proved it can go red.** `ASSETS_BREAK=root` points the loader at a directory with no
  manifest and no artwork while the badge is on disk: **30 ok / 5 failed, exit 1**, and the
  five are exactly the override half — the slot resolves to nothing, the manifest is empty,
  the render does not change, 0 px move, and nothing carries the badge's hue. **The
  byte-identity assertions stay green**, which is the right answer rather than a weakness: a
  loader that finds nothing IS the shipped state, and a break that turned the shippability
  guarantee red would mean the probe was measuring the loader rather than the guarantee.

- **A slot with no file costs ZERO network requests and produces ZERO console output.** The
  loader makes exactly one request that can miss, `/brand/manifest.json`, and the Vite
  plugin in `vite.config.ts` answers it 200 with `{"files":[]}` when the directory is not
  there — so the shipped game makes one request that succeeds and none that fail. The
  rejected design was probing the three extensions directly: Chrome writes every failed
  subresource load to the console, five harnesses in `scripts/` read `page.on('console')`
  as a failure signal, and 22 teams × 4 slots × 3 extensions is **264 guaranteed 404s** on a
  build carrying no artwork at all. Asking for the same slot twice issues nothing: the
  negative answer is cached for the life of the page and is never retried.

- **The painter is synchronous and the network is not, and the resolution is a repaint
  rather than a rebuild.** A slot that arrives after the first frame is composited into the
  canvas the livery was already painted into and the texture is re-uploaded
  (`Livery.ts` holds ONE process-wide `onBrandChange`). Rebuilding instead would mean a new
  `CanvasTexture`, a new material and a new mesh per car — a scene-graph edit mid-session.
  Nothing here measures, sizes or reflows anything, so there is no layout shift by
  construction.

- **The rest of the suite, on the merged tree, at load 11–45:** `typecheck` both projects,
  `vite build` (which emits `dist/brand/manifest.json`), `probe:carrig` clean at 141 parts
  in 1 cluster, `probe:graphics` **72 ok / 0 failed**, `probe:sharpness` clean on every
  circuit at `high+post+shadow+msaa`, `shoot:panels` at the **2 rail + 2 mirror** §4 records
  — confirmed, not added to — `audit:livery` OK, and `probe:smoke` **PASS** with 35 distinct
  screens and **32 of 32 required routes**.

- **`portrait` and the shared slots RESOLVE but nothing CONSUMES them yet, and that is a
  gap rather than an omission.** `probe:assets` §1 asserts all four team slots and all three
  shared ones resolve to the right paths, and `brandUrl(team, 'portrait')` returns a usable
  URL — but `src/ui/DriverPortrait.ts` draws the PLAYER's helmet from a helmet design and
  knows nothing about a team id, so there is no correct place to hang a team-scoped portrait
  on it without deciding what a driver-scoped slot should look like first. Left explicit:
  the badge, the sponsor decal and the replacement livery are wired end to end and
  photographed; the portrait and the shared material/LUT/envmap slots are resolvable and
  unused.

- **Two things the probe found that were not the loader.** (a) `CarMesh` loads the
  carbon-weave normal map with an asynchronous `TextureLoader` that nothing in `buildCar`
  waits for, so the FIRST car built in a page is drawn without it and every one after is
  drawn with it — two builds of the identical car are not identical, and a byte-identity
  assertion anchored on the first build would have been measuring texture arrival. The
  probe warms up.

- **(b) A FILE DROPPED INTO `public/` IS INVISIBLE TO A DEV SERVER STARTED WITH
  `watch: null`, and the answer it gives instead is `index.html` with a 200.** Vite keeps an
  in-memory Set of the files in `public/` scanned once at server start and its static
  middleware `next()`s past anything not in it, the Set being kept current by the file
  watcher — and every harness in `scripts/` creates its server with `watch: null`. The
  request then falls through to the SPA html fallback, which accepts `Accept: */*`, and
  `fetch` sends exactly that. **Measured: `element text/html 1509B
  /brand/__probe__/badge.png`.**

  This is worth its own entry because of how long it took to see, and the reason it took
  that long is §3.1 in a new costume. Through an `<img>` the whole failure arrives as a
  **single `onerror` on a 200 response**, and the harness's own `page.on('response')` showed
  `200`. Two implementations of `decode()` were rewritten against it; a manual `fetch` in
  the page reported `image/png`, 6508 bytes, a valid PNG signature, and a `new Image()` that
  loaded fine — which made it look like a race, and then like the load-average artefact §8
  records, and it was neither. **One bit of failure information is not a diagnosis.** It
  became obvious in one run the moment the decoder was asked to say WHY: `createImageBitmap`
  rejects with `InvalidStateError` and the fallback path reports the blob's own
  `Content-Type`, and `text/html` names the bug immediately.

  Two things landed from it. `decode()` fetches first and hands the bytes to
  `createImageBitmap` — bytes in hand, a real rejection message, no dependence on the DOM —
  falling back to an `<img>` over an object URL only for SVG, which has no intrinsic size
  and which `createImageBitmap` refuses. And the Vite plugin **serves the artwork as well as
  the manifest**, which is not a workaround: `public/brand/` is the one directory in this
  project whose entire purpose is that a file appears the moment it is dropped in, and a
  cache refreshed only by a watcher is the wrong mechanism for that.

### Materials: the wheel corner's table contradicted its own comment (issue #36)

§6 above records painted bodywork at **metalness 0.26** as the "blown out white plastic"
look, and the fix as understanding that metalness is a SWITCH between two BRDFs and not a
gloss dial. **The same defect was still sitting in three other places, one of them behind a
comment that describes the correct physics in full and is followed by a table that does not
implement it.**

`TyreTexture.ts` says, verbatim, that a current wheel cover is "a mandated aerodynamic
fairing, moulded in carbon composite … a DIELECTRIC", that carbon-carbon discs are "not
remotely metallic", and that "the only genuinely metallic things on the corner are the
centre-lock nut and the caliper". Underneath it: cover **0.10**, spokes **0.25**, discs
**0.05**, and the two named metals at **0.55** and **0.60**.

| part | was | now | why |
|---|---|---|---|
| `rimFace` cover | 0.10 | **0.02** | moulded composite fairing — the file already says so |
| `rimSpoke` | 0.25 | **0.02** | same part |
| `rimLip` ring | 0.40, `#6e747c` | **1.0, `#b9bec4`** | machined/anodised aluminium, reflectance ~0.72 |
| `hub` nut | 0.60, `#4a4f57` | **1.0, `#b0b4b8`** | steel, reflectance ~0.69 |
| `caliper` | 0.55, `#57402c` | **1.0, `#9d7c46`** | bronze anodising, ~0.62/0.49/0.27 |
| `disc`/`discFace` | 0.05 | **0.02** | carbon-carbon |
| `inner` well | 0.10 | **0.02** | coated composite |
| `Livery` `trim` swatch | 0.10 | **0.02** | see below |
| `Livery` carbon weave map | 0.05 | **0.02** | dry laminate and resin are both dielectrics |
| `CockpitMesh` `accent` | 0.20 | **0.02** | painted trim in the team's colour |

**What it looks like, at real on-screen size.** `audit:car` before and after, `rimClose` and
`steer--wheelFront`: the centre-lock nut goes from a flat blue-grey blob to a machined
hexagon with a specular highlight, and the rim's outer ring from a faint blue line to a
brushed machined band that catches the floodlights at night. **The cover itself is
unchanged in character** — still a dark composite fairing, no chrome — which is the part
that mattered, because the whole reason those numbers existed was a report of wheels
reading as blue mirrors. At `hero` distance the change is not visible at all. `cost.md` is
**identical**: same draw calls, same triangles, same vertices, on all fourteen passes.

**THE ALBEDOS HAD TO MOVE WITH THE METALNESS, and that is the part that is easy to get
wrong.** Under metalness 1 the base colour stops being a diffuse albedo and becomes the
specular reflectance at normal incidence. Switching `hub` to metal while leaving it at
`#4a4f57` would have produced a **30%-reflective centre nut — darker than the dielectric it
replaced**, which is how a physically correct change comes out looking like a regression.
The three new colours are measured reflectances, not picks. **Every roughness is unchanged**:
this is a correction to the BRDF, not a restyle, and how glossy each part is was decided
separately and is not in question.

**The `trim` swatch is the one that was an argument rather than a mistake**, and it is worth
recording why it still moved. Its comment read *"the halo is the metal one and it is 30mm of
the car; the wishbones are not"* and it split the difference at 0.10 — which is exactly what
the paragraph above the table forbids: a half-metal is not a weighted average of two
materials, it is a third material that does not exist. It is also the wrong minority to have
optimised for. A regulation halo is titanium **under a bonded aerodynamic fairing**, and on
every car on the grid that fairing is painted in the team's colours, so the surface being
drawn is paint over composite and 0.02 is right for both users of the swatch rather than a
compromise between them.

### Six texels of sun turned the whole frame to NaN, and only on some GPUs (#36, follow-up)

`probe:assets` measured **35 ok / 0 failed** on the branch #85 was cut from and **32 ok / 3
failed** on merged `main`, the same day, on the same machine. The three failures were the
whole override half — *"the override CHANGED the render"*, *"0 px over 3 views"*, *"0 -> 0
of 0 px"* — while the loader reported the file resolved, decoded and listed.

**The difference was not in the diff and not in `main`.** It is `public/assets/hdri/`,
which is gitignored and fetched by `scripts/fetchAssets.ts`: #85's branch had never run the
fetcher and `main`'s working tree had. Reproduced by symlinking that one directory into a
clean worktree — **35/35 without it, 32/3 with it, deterministic both ways.**

**THE `0 px` WAS NEITHER OF THE TWO THINGS IT LOOKED LIKE.** The obvious reading is "the
badge was not drawn"; the careful reading is "the badge was drawn and the comparison cannot
see it", and #78 had just moved `EXPOSURE.day` from 1.35 to 0.333, which makes that a live
hypothesis. **Both are wrong.** The diff is an exact per-channel equality test with no
threshold in it at all, so it cannot miss a change; and the real answer was visible in the
probe's own output all along:

    top: f4cb2a36a4c1   hero: f4cb2a36a4c1   side: f4cb2a36a4c1

**Three different camera stations, three different lenses, one hash.** The frame was blank.

**What it is.** `EnvProbe.load` asks the Radiance decoder for `FloatType`, for the stated
reason that `brightestAzimuth` scans the texels. `PMREMGenerator` filters into
`HalfFloatType` targets — fixed inside three, not a parameter. So the source can carry
values the target cannot, and Poly Haven's `partly_cloudy`, **the default daylight sky**,
does:

| capture | peak radiance | texels over 65504 |
|---|---|---|
| **partly_cloudy** (day, dry) | **73503.1** | **6** |
| overcast (wet) | 61166.9 | 0 |
| sunset (dusk) | 8352.6 | 0 |
| night (unused) | 345.3 | 0 |

Six texels of 8,388,608, all of them the core of the solar disc. They become `+Inf` in the
half-float target; the blur multiplies an infinity by a zero weight; `Inf * 0` is `NaN`; the
NaN propagates through every remaining mip, so **every roughness level of the environment
map is NaN.** Every `MeshStandardMaterial` in the scene samples it and writes zero. The
frame goes black **with 45 draw calls and 130,486 triangles issued, `glGetError` clean, no
shader error and nothing on the console.**

The diagnostic that separates this from a lost context, a leaked render target or a culled
scene — all of which it resembles exactly — is that **`scene.environmentIntensity = 0` does
NOT bring the picture back and `scene.environment = null` does.** `0 * NaN` is `NaN`. That
asymmetry is what NaN looks like from outside a shader.

**WHY NOBODY SAW IT, AND IT IS NOT THAT NOBODY LOOKED.** Whether `Inf * 0` yields `NaN` or
is flushed to zero is a property of the DRIVER. Apple's Metal backend compiles with
fast-math, which is licensed to assume no infinities exist; SwiftShader is IEEE-strict.
Measured, same commit, same capture, same three views:

| GPU | top | hero | side |
|---|---|---|---|
| real (headful, Metal/ANGLE) | 111/121/129 | 86/91/97 | 66/71/74 |
| SwiftShader — **what every headless probe here uses** | 0/0/0 | 0/0/0 | 0/0/0 |

So every frame a human has ever judged was rendered on the machine where the bug is
invisible, and `probe:env` reported **6 ok / 0 failed** with the correct capture name
throughout — it boots the real app **headful on the real GPU** and reads
`environmentSource`, not pixels, so it could not have caught this even under a strict
rasteriser. **This is a shipping defect and not a probe artefact: a browser game is not
entitled to assume the driver has fast-math.**

**Fixed by clamping the `FloatType` data to 65504 before PMREM.** Not a patch over the
symptom: three's own `HalfFloatType` path already clamps (`DataUtils.toHalfFloat`), so this
makes the two paths agree rather than inventing a rule. It touches six texels on one
capture. **With the clamp, SwiftShader agrees with the real GPU to within one code value**
— top and side exact, hero 85 vs 86.

**AND THE PROBE COULD NOT SAY SO, WHICH IS THE SECOND HALF.** Every comparison in
`probe:assets` is a difference — arm B against arm A, arm C against arm A — and a blank
canvas satisfies all of them perfectly. The three §4 byte-identity assertions, which are the
shippability guarantee the whole probe exists for, **went green on three identical black
images.** §3.2. Two assertions added: the baseline arm carries a real picture (distinct
colours and mean level, not a cleared buffer), and the three views are distinct images —
the second needs no threshold at all.

**Measured, on merged `main` with `public/assets/` present: 32 ok / 3 failed → 37 ok / 0
failed** (the original 35, plus the two new). **Proved red two ways, and the contrast
between them is the point.** Removing the clamp gives back the reported failure exactly —
32 ok, the same three lines, the same `f4cb2a36a4c1` — *plus* the two new assertions naming
the actual cause: `the baseline arm is a real picture, not a blank buffer (top 1c/0.0, hero
1c/0.0, side 1c/0.0)`. `ASSETS_BREAK=root` gives 32 ok / 5 failed, the override half only,
and **the two new assertions correctly stay green**, because a broken loader is not a blank
frame.

### The safety car's paint and the paddock's glazing (§7's two worst half-metals)

Both are §6's *"painted bodywork at metalness 0.26"* in different clothes, and §7 had named
them as the pair worth doing together. Neither file was held by anybody.

| | was | now | why |
|---|---|---|---|
| `SafetyCarMesh.ts` body | 0.38 / **0.35**, `0xdfe3e8` | 0.38 / **0.02**, **`0xd8dce1`** | painted bodywork is a dielectric |
| `Paddock.ts` glazing | 0.14 / **0.70**, `0x24404f` | 0.14 / **0.02**, **`0x11222b`** | soda-lime glass is n = 1.52, i.e. F0 = 0.040 neutral |
| `Paddock.ts` garage monitors | as glazing, `0x0a1a26` | **`0x030a12`** | same merged bin, same BRDF, same rescale |
| `Paddock.ts` pit-wall screens | as glazing, `0x0d2430` | **`0x041118`** | same |

**Every roughness is unchanged.** This is a correction to the BRDF, not a restyle — the
same standard #85 set on the wheel corner.

**THE ALBEDOS MOVED, AND THE TWO MOVED FOR OPPOSITE REASONS, which is the part worth
recording.** #85's table went TO metal, where the base colour becomes specular reflectance
and leaving it puts a 30%-reflective nut where a dielectric used to be. These go the other
way, so the correction inverts: dropping metalness *restores* deleted diffuse, and carrying
the old base colour over would have brightened both surfaces in one commit.

- **The safety car's paint is targeted on a measured reflectance.** At 0.35 the shader
  deleted 35% of the diffuse and added it back as a lobe tinted with the paint's own hue —
  F0 was **(0.284, 0.295, 0.308)** against a dielectric's neutral 0.04, i.e. the car was
  drawn as a 30%-reflective coloured mirror. The base colour is now set so its brightest
  channel lands on linear **0.75**, the visible reflectance of white automotive topcoat,
  which is a ceiling as well as a target: nothing real reflects much more than that
  diffusely.
- **The glazing is targeted on holding its diffuse where it was**, and that difference is
  deliberate. What its diffuse term stands for is the dark interior seen through a tint, and
  that was already a defensible value; the safety car's was a white paint being drawn at
  half the reflectance of white paint. At 0.70 the drawn diffuse was `linear x 0.30` and at
  0.02 it is `linear x 0.98`, so every vertex colour feeding that material is scaled by
  **0.306** — all four of them, including the garage monitors and the pit-wall screens,
  which are in the same merged bin and would otherwise have tripled in lightness for free.
  F0 goes from a **blue** 0.024–0.067 to a neutral **0.040**, which is not a choice: it is
  Fresnel at normal incidence for n = 1.52, and it is what makes glazing read as glazing —
  dark head-on, mirror at a glancing angle.

**Measured, `npm run shoot:safetycar`, the flank box on the `side` view:** mean RGB
**91.0 / 109.9 / 112.6 → 99.2 / 117.8 / 121.0**, +8.2 / +7.9 / +8.4 code values, channel
spread 21.6 → 21.8. The pictures show it: the flank loses a mirror-like tonal wash down the
body and becomes even painted white, and the green flash stops being washed out by the
tinted specular. **The hue-tinting term is small here precisely because the paint is nearly
white** — that is honest rather than disappointing, and it is why the case for the change is
that a 30%-reflective body is wrong whatever colour it is, and that the safety car now
shares one definition of paint with the twenty-two cars behind it.

### The front corner, and the two questions `probe:carrig` was not asking (issue #47)

> *"phasing through the carbon and the wheel covers on the top are actually floating
> confirmed"* — reported with a driver's-eye screenshot. `probe:carrig` was **green**.

**The probe gap had two halves, and both are the same mistake in different clothes.**

- **The wheel covers were not in the part list at all.** `frontUprightGeometry` merged the
  upright column, the steering arm, the over-wheel cover, its support vane and the brake
  drum into ONE buffer named `front upright`. The connectivity check unions *parts*, and
  the upright column touches the wishbones, so the whole merge joined the car by
  association and everything inside it was carried along — including a blade hanging in
  clear air over the tyre. `carPartsForProbe` now takes the corner as five named pieces
  from `frontCornerParts`. **139 parts → 147.** This is `mergeGeometries` hiding a part
  exactly as §6 records it hiding "the black slab above the rear tyre", one level up.
- **Attachment and interpenetration are the same measurement with opposite signs, and the
  probe only read one sign.** Section 2 treats "inside another part" as a PASS — correct
  for a pickup, blind to a leg crossing a panel.

**And splitting it out was not enough**, which is the part worth remembering. With the
cover as its own part the probe *still* passed, because `JOIN_TOL` is 10mm and the cover's
nearest surface was its own vane **2.30mm** away at the high tier and **8.56mm** at the
low one. The probe's own tolerance note already said what the rule should be — *"parts of
a car are authored to overlap … so genuine joints measure zero"* — so a positive number is
not a joint, it is daylight. Three new sections:

- **Bolted joints.** Every part must *intersect* another: a sampled point of one inside
  the solid of the other, tested both ways. Volumetric, no tolerance in it, cannot be tuned.
- **Interpenetration.** Every member's centreline walked at 2mm; a run inside a piece of
  bodywork reaching neither end is a passage clean through somebody else's carbon.
- **Steering lock.** 13 angles across ±0.42 rad (`BASE_F1_SPEC.maxSteerRad`), both corners:
  nothing on the steer group may enter the chassis, and no steered fairing may enter a
  member. **There is no ride-height axis to sweep** — `Renderer` places the whole visual at
  `bankedCarGroundY` and nothing moves the body relative to the wheels — so the corner is
  the only articulation the car has, and it was measured nowhere.

**On the build the screenshot came from: 33 defects.** What they were:

- **The over-wheel cover was bolted to nothing.** 2.30/2.60mm off its vane at the high
  tier, **8.56/8.64mm at the low tier — the tier every phone runs** — and at the low tier
  the vane's own nearest surface was the *tyre*, 5.40mm away, so cover and vane were a
  two-part assembly attached to the car by nothing at all. Its vane also passed through
  **both upper wishbone legs, 14mm each, at every steering angle.**
- **The "front wake fin" was a bargeboard**, deleted from the regulations in 2022 and
  named as such in this file's own reference block. It stood at x = 0.480 where the floor
  reaches 0.150–0.278, i.e. **200mm outboard of the nearest floor, in open air.** It read
  as attached only because the lower-front leg, the lower-rear leg and the trackrod passed
  clean **through** it — 40mm, 38mm and 32mm. Lower it clear of them, as the first attempt
  did, and the probe immediately calls it floating **21.6mm** (high) / **29.8mm** (low).
- **Front wing flick:** met the endplate over 3mm of superellipse tip, which the high
  tier's polygon reaches and the low tier's does not — **7.15mm** at the low tier, to
  `front wing element 4` rather than to the plate it is folded over.
- **Sidepod winglet:** 0.64mm off the pod at the high tier, 4.09mm at the low. Its comment
  already claimed it was "bedded into the pod's shoulder"; it was measured as a distance
  and set to nearly-zero, which is not the same as inside.

**Why the over-wheel cover was deleted rather than re-bolted, and this is the finding.**
Any rigid support must stand inboard of the tyre's wall at 0.1625 and rise past the upper
wishbone, while the corner steers ±24.1° and the wishbone does not. In plan about the hub
axis the two upper legs block a fixed pair of angular bands — at a support's radius,
**[−29.0°, −7.0°] and [+4.3°, +25.9°]** — leaving **11.3° between them against the 48.1°
the sweep needs**. That window is 5.3° at r = 0.18 and still only 31.7° at r = 0.50, so it
does not fit at *any* radius; going outside the pair needs |θ| > 53°, which puts the
support 300mm or more ahead of the axle. The real car solves it with a shaped aperture
around the wishbone and none of the loft primitives in `CarMesh` can express a hole. The
choice was a blade that floats, a blade that passes through the suspension between 12° and
24° of lock (measured: 2–24mm of a leg, both corners, both tiers), or no blade.

**Proved red three ways.** Restoring the original cover and vane: **102 defects**, the
same 2.30/2.60 and 8.56/8.64 numbers back, plus the lock fouls. Restoring the wake fin and
un-bedding the sidepod winglet: **17 defects**, the same six THROUGH reports per tier.
Widening the steered brake drum until it reaches the floor: **105 defects**, naming the
monocoque, the floor and two floor fences at each angle — which is what makes the steering
section load-bearing rather than decorative.

**After: 141 parts, both tiers, every section green.** `probe:framing` unchanged at 56
(54 `MIRROR_PANES`, 1 Suzuka rail, 1 Monaco band); `probe:suspension`, `probe:rideheight`,
`probe:activeaero`, `audit:car` and `typecheck` all pass.

### Cameras and mirrors
- **The halo:** the T-cam sat 0.40m *in front of* the hoop. Crown at **82% of frame
  height** — two diagonals in the bottom fifth, which is exactly "two black tubes".
  Now 65% against a 56% reference. Cockpit camera was aimed 7.8° down at the floor.
- **Mirrors were mounted 78.6° out of roll.** `setFromUnitVectors` gives the shortest
  rotation onto the normal and says nothing about roll about it; a mirror's normal is
  nearly antiparallel to a plane's default, so the shortest rotation stands the plane on
  end. A 42mm-wide, 112mm-**tall** portrait sliver showing a 2.67:1 landscape feed sideways.
  Plus: the feed ran only in `cockpit` mode and only on the `high` tier, and the tier is
  `(pointer: coarse) || cores <= 4` — so **every phone is `low` and it had never run on the
  reporting device at all.** That second half was never a mirror bug: it was the tier, and
  it was one of about a dozen gates behind it. See "every phone was on the cheapest image"
  above and issue #29 — the tier itself is now three tiers and four switches.
- Mirror housing was lofted **widest 30mm in front of the glass**. Pane 74×32mm →
  **150×46mm** (150 is the FIA minimum). Then the cap fix revealed the housing's rear cap
  was a solid disc the size of the aperture — once drawn, **it was the mirror.**
- **Driver's-eye view** added — *"imagine from the perception of the driver's lenses"* —
  and held to `probe:framing` like the others, on all eleven circuits in both frame shapes.
  The eye is at car-local **(0, 0.770, 0.165)**, 0.58m forward and 0.21m below the roll-hoop
  pod the `cockpit` mode uses, pitched 1.98° down. **The targets are geometry-derived, not
  reference-derived** — see §9: there is no genuine F1 driver's-eye onboard on disk, so
  every number is solved against the car's own modelled parts (the wheel rim's top bar at
  y = 0.703, the halo crown at 0.812, the helmet crown at 0.828) rather than read off a
  frame. What it measures: **halo crown 41–44% of frame height against a horizon at 46–48**
  — crown *above* the horizon, the exact inverse of the two pod cameras, which carry it
  below at 59–66; rails leaving through the **sides** rather than the bottom; panes at
  **10–22% of frame width** against the cockpit's 7–10 and the T-cam's 5–7, with the hoop
  across **0%** of them.
- **The sky was clipped out of the mirror feed.** The sky is a dome of radius 3600 dropped
  onto the main camera each frame; a mirror's far plane is `MIRROR_FAR` = 120, so every
  triangle of it was clipped and what was left was the renderer's clear colour, `0x0a0c10`.
  **The top half of both panes was solid black in daylight for as long as the feed had
  existed.** Every earlier pass asked whether the feed *contained* anything — it did: a
  strip of road under a black void. Now clears to `scene.fog.color`, which is already what
  the far end of the pane fades into, so there is no seam. Two state changes, no draw calls.
- **The mirror lens was 42° vertical, which on the feed's aspect is 91° across** — a rival
  25m back was two and a half pixels of pane. Now **28° vertical = 78.2° across** on a pane
  rebuilt to the FIA minimum 150×46mm: same horizontal angle, twice the glass, ~2.1× the
  on-glass size of a car 25m back.
- **`probe:framing` was reading the rig mid-lens-transition.** Every mode starts on the
  chase camera's 39° lens and damps toward its own; twenty frames of settling caught the
  driver's eye at **56.50° instead of 63.65°** (converged; 300 frames gives the same
  number), the cockpit at 38.96 against 40.07 and the T-cam at 42.78 against 45.49. Now
  settled for two seconds. **This made the probe stricter, not looser** — see §7.
- Reverse-camera jitter: slip angle measured against the car's nose, so a reversing car
  sat on ±π and the sign flipped every time the wheel moved — a **66° lurch per frame.**

### The near field was the one place the road's relief could not be drawn, and the only place it was (issue #48)

> *"the ground is different why is that? some fps shit i think like that would need to be
> fixed no?"* — a Bahrain night frame, HUD reading 60fps.

**They were right that something was wrong and wrong about what it was**, which is the
usual shape. The frame rate is fine; the SURFACE changes character with distance. Far and
mid-distance asphalt reads smooth and correct, the bottom third is dense high-frequency
speckle, and there is a visible band between the two. This is the unfinished half of
*"all of the other maps still have the weird black lines and grainy maps"* (§5): the black
seams were found and fixed, the graininess never was.

**`probe:grain` is the instrument, and it exists because `probe:sharpness` could not be
it.** #29 gave that probe a grain metric — mean absolute Laplacian of luma in six bands —
but it prints and exits 0 whatever the numbers say, and it measures the WHOLE FRAME, which
mixes the sky, the barriers and the car into a figure that is supposed to describe the
road. The new probe keeps the metric so the tables can be read together and changes three
things: the support is the asphalt only, masked by a second occlusion-correct render of
the same frame with `ROAD_MESH_NAME` emissive-white and everything else black and then
eroded by two pixels; the bands span the ROAD's own vertical extent, so band 0 is always
the most distant asphalt on screen and band 5 the nearest whatever the circuit and camera;
and it is shot at the resolution the scaler settled on. **11 circuits × day and night ×
`low`/`medium`/`high` × cockpit and chase = 132 configurations, and it asserts.**

**On the build the screenshot came from.** Bahrain, `low` — the tier every phone was
pinned to before #29 — cockpit, road pixels only, far → near:

| | band 0 | 1 | 2 | 3 | 4 | 5 | near−mid |
|---|---|---|---|---|---|---|---|
| night, before | 2.1 | 1.5 | 1.6 | 2.2 | **12.4** | **18.0** | **+16.4** |
| night, after | 2.1 | 1.5 | 1.6 | 1.8 | 2.7 | 2.2 | **+0.6** |
| day, before | 1.5 | 2.0 | 2.2 | 2.7 | **10.3** | **13.4** | **+11.2** |
| day, after | 1.5 | 2.0 | 2.2 | 2.3 | 2.8 | 2.2 | **+0.0** |

Flat, then a cliff — and the cliff is where the user drew the band. **Across all 132
configurations: 26 red before, 0 after.** They are not evenly spread, and that is the
"check every map" lesson again in reverse — the worst circuit on the calendar is not the
one the screenshot came from. Suzuka `low` by night measured **24.2** in the near band
against 1.3 in the middle distance, an excess of **22.9**; Bahrain's worst is 16.4 and
Silverstone's 6.6. Verified on `main` merged into the branch (`7911adb`).

**IT IS THE NORMAL MAP AND NOTHING ELSE, bisected rather than argued.** Setting
`asphalt.normalStrength` to zero takes those two ratios from 11.32 and 6.04 to 0.88 and
0.73 and flattens the whole profile; zeroing the aggregate bump instead moves them by 0.02.
The issue's other three candidates are all clear: **anisotropy is already 16** on both
detail maps and on the fence, kerb and marker textures, there is **no negative mip bias
anywhere in `src/`**, and every procedural threshold is already widened by its own
`fwidth`.

**Why it could only ever have aliased, and why two earlier passes at it did not work.**
The height field's finest octave has a four-texel period in a 256-texel tile and the
asphalt tiles that map at 1.4 cycles per metre, so it is an **11mm bump**. A central
difference is a high-pass filter and an octave's contribution to SLOPE goes as `amp/period`
— so that band carried **59% of the map's gradient energy on 35% of its contrast**. Both
earlier passes trimmed its AMPLITUDE, which moved the tint and left the derivative where it
was. From a camera 0.77m above the road the along-view pixel footprint is `6.5e-4 · z²`
metres — 2.8mm at 2m, 5.9mm at 3m, 23mm at 6m — so an 11mm feature is **under two pixels
from three metres out and never more than four pixels anywhere the road is on screen**.
Mip-mapping averages the normals, which is the wrong average, and the specular lobe does
not follow. `detailResolve` was the guard and it did its job in the only direction it was
pointed: it fades a band out with DISTANCE, so beyond ~4m the bump is gone — which is why
the mid-distance measures 1.5 and reads as a flat plane — and inside ~2m it is at full
strength. **The transition band is that smoothstep.**

Two changes, both in the map rather than in a strength:

- **The normal map is differentiated from a low-passed copy of the height field**
  (separable, wrapping, σ = 3.4 texels). The R channel is untouched, so the tint, the
  roughness break-up and the aggregate stretch are exactly as they were — a mip chain
  filters colour correctly and colour was never the problem. **3.4 is the smallest σ that
  leaves the 16-texel band dominant**, i.e. that makes the band the map claims to carry the
  band it actually carries; at 2.6 the eight-texel residual still leads it.
- **`detailResolve`'s ramp was `smoothstep(0.25, 0.85)` cycles per pixel. Nyquist is 0.5**,
  so it drew a band at full strength down to four pixels per cycle and at HALF strength at
  1.8 — past the point the pixel grid can represent it at all. Now `smoothstep(0.08, 0.25)`:
  full only while a band spans twelve pixels, gone by four. With the coarser map this leaves
  every surface's relief reaching as far as it did before (grass fades at 6.6m against 6.1m),
  so it is a change of CONTENT, not of extent.

**Rejected, and recorded because it is the obvious idea:** restoring the map's original RMS
slope after the low pass, so the surface keeps its facet-angle distribution at a longer
wavelength. Implemented and measured — the ratio only came down to **3.74** and the road
photographs as gravel, because a 13° mean slope at 45mm is a rough surface where the same
slope at 11mm is a fine one. Real asphalt is self-affine; its slope falls with wavelength
and inventing it back is inventing a road. The gain stays at 2.4: mean slope **13.3° → 4.1°**,
worst facet **40.7° → 12.1°**.

**The probe's own bound had to change shape, and that is a finding too.** Written as a
ratio at 1.60 it failed three of the 132 rows *on the fixed build*, all Suzuka by night —
2.18 from bands of 1.23 and 2.68. Nothing there is boiling: Suzuka's mid-distance asphalt
is the cleanest on the calendar (1.2, against Bahrain's 1.6 and Monza's 5.9) and a ratio
with a tiny denominator reports the denominator. **Not a case for relaxing the bound; a
case for the bound being the wrong shape.** The Laplacian is in display levels and "how
much more speckle the near field carries" is a subtraction. Both rules are differences now:
near−mid ≤ **4.0** levels (worst on the fixed build **2.42**, on the shipped bug **22.9**)
and no two adjacent depth bands more than **5.0** apart (worst on the fixed build **3.48**,
on the shipped bug **15.1**, on the rejected intermediate build **6.1**). The second rule
exists because the first is two numbers and cannot see a defect that lifts the whole
profile — an intermediate build that moved the aliasing from the bottom of the frame to the
middle passes it with a *negative* excess.

**Proved it goes red, three ways, and the third is why there are two rules.** Reverting the
whole change gives back the shipped numbers on all eleven circuits (**26 of 132 rows red**).
Keeping the corrected ramp but putting the fine octaves back into the map is **worse than
the original** — Bahrain night `low` cockpit `2.1 1.5 1.6 5.3 19.9 20.7`, an excess of
**19.1** — because a fade told the map carries 16 cycles per tile when it carries 64 holds
an 11mm band at strength further out than the old fade did; that is the band limit and the
fade being one mechanism rather than two. Keeping the band limit but restoring the
past-Nyquist ramp gives `1.4 2.0 7.7 7.2 4.5 2.6`, whose near−mid is **−5.06 — a pass on
the first rule** — and the step rule catches it at **5.64**.

**And the instrument was checked for repeatability rather than assumed to have it**, because
two one-off runs of the reverted build produced weaker numbers than the sweep did and that
had to be resolved before any of the above could be quoted. Three independent runs of the
same configuration, fresh browser each time, Bahrain night `low` cockpit: the fixed build
gives an excess of **0.68, 0.64, 0.67** and the broken build **16.41, 16.52, 16.49**. The
bands agree to a tenth. The two odd runs did not reproduce in six attempts and were not
chased further; they are recorded here rather than deleted.

**`probe:sharpness` did not move, and proving that needed care.** Sharpness and grain pull
in opposite directions and §6 records the 5.4–11.3× that was hard-won, so the road being
band-limited is exactly the kind of change that could quietly give it back. Measured with
`measureSharpness.py` on the same eleven cockpit frames before and after — **but the shots
are taken at whatever the resolution scaler settles on, and it did not settle on the same
figure twice.** Where it landed within 0.02 (Bahrain 0.86, Interlagos 0.94, Monaco 0.86)
the change is **hf −3.7%, grad +0.6%** — nothing. Where it drifted, the metric moves with
it and not with the change: Spa 0.90 → 0.99 reads **hf +64.8%** and Red Bull Ring
0.85 → 1.00 reads **+56.9%**, which is the resolution scale and is an accidental
demonstration of exactly the trap §6 records. Only the scale-matched rows mean anything.

**The photographed asphalt material does not fix this and would make it worse.** `main`
now carries ambientCG **Asphalt033** (CC0, 2K, colour/normal/roughness/AO/displacement) and
the obvious hypothesis is that a real material with a real mip chain behaves correctly at
grazing angles by construction. Measured, on the file: its normal map carries an **RMS
slope of 18.2°**, and **93% of that slope energy is at wavelengths under 4mm** — only
**1.1%** survives above 16mm. It is a photograph of a surface whose relief is genuinely
millimetre-scale, and millimetre-scale relief is precisely what #48 is about. Binding it
unfiltered would reintroduce the reported artefact at greater amplitude; binding it through
the same band limit keeps about a hundredth of it, which the procedural coarse bands
already provide. The conclusion is robust to tiling: to get 90% of its slope into the band
this road can draw you would have to stretch one tile over about **5.8m**, at which point
it is not asphalt texture. **Its COLOUR and ROUGHNESS maps are a different story** — those
mip-filter correctly and are pure gain — and binding them is a real job (a loader, an asset
slot, 12MB of JPEG, a look review) that belongs with #36. Left as a follow-up, deliberately.
See §7.

### The world juddering vertically — the half of the render pose #9 did not carry (issue #54)

> *"also not sure if you see this jittering happening for the track like there are lags
> or something"* — and they said the **track**, not the cars, which is the whole diagnosis.

#9 interpolated the render pose between physics steps and its doc comment states the
intent: *"Every consumer below — the cars, the cameras, the effects, the shadow frustum,
the motion-blur focus — reads the render pose, and they must all read the same one."*
**The intent was not met, because the pose was three numbers.** `renderX`, `renderZ` and
`renderHeading` place a car in PLAN. Every HEIGHT in the scene comes from the other two —
the road is a swept ribbon, so the only way to ask how high the asphalt is under a car is
`bankedCarGroundY(track, s, lateral)` — and `s`/`lateral` were raw 120Hz solver state at
every one of them: the car mesh, the camera's own eye, the tyre smoke, the shadow frustum,
the racing line. So the drawn world was a continuous function of wall-clock time
horizontally and a **staircase vertically**, #9's own 2, 2, 3, 2, 3 rotated 90°. And
because the CAMERA's height came from the same stepped pair, the error was applied to the
viewpoint instead of cancelling in screen space the way it does for the car being followed
— which is exactly why it reads as the world bobbing rather than the cars juddering.

- **The diagnosis in the issue was written from the code, and the measurement confirmed it
  exactly.** On the build the bug was filed against, the "stepped" and "interpolated"
  columns of the new probe section are **identical to four decimal places on all 44 rows**,
  which is the signature of a render pose with no vertical component and of nothing else.
- **`CarEntry` now carries `prevS`/`prevLateral` and `renderS`/`renderLateral`**, written
  in the same place and on the same step as the plan pose. The rule moved out of
  `Renderer` into **`src/render/RenderPose.ts`** so that a probe can drive the real one.
  `s` is lerped **the short way round the lap**, exactly as heading is round ±π, and the
  `TELEPORT_M` snap now covers along-the-lap and across-the-lap jumps as well as plan ones
  — which also catches a projection that jumps with no teleport behind it, as at Suzuka's
  crossover (#37).
- **Measured: `probe:framerate`, new "WORLD SMOOTHNESS" section.** The real
  `CameraDirector` on a real `RaceEngine`, a **full lap** of each of the eleven circuits at
  **50 and 85fps** — neither divides 120 — reading the camera's own world Y and taking its
  per-frame second difference. Worst |d2| at 50fps, stepped → interpolated: **Spa 123.8mm →
  11.5mm, COTA 92.9 → 5.7, Monaco 47.5 → 3.6, Red Bull Ring 32.1 → 3.0, Interlagos 25.1 →
  2.2, Suzuka 18.5 → 1.9, Zandvoort 36.1 → 12.3.** RMS falls **20–30×** on every circuit
  with a gradient (Spa 15.0mm → 0.7mm, COTA 13.2 → 0.6, Monaco 8.6 → 0.3). Bahrain is
  4.2mm → 4.2mm and that is correct: it is flat, there is no gradient for a staircase to be
  a staircase OF, and it is why the issue says do not verify there.
- **The bound is derived from the world model, not from the output.** Every circuit is
  stored as a polyline with a node every **3.00m**, elevation interpolated linearly, so the
  drawn road creases at every node and a camera crossing one gets a real step in vertical
  velocity. Worst node kink on the calendar is 0.0057 of gradient (Spa, at the foot of Eau
  Rouge, also the steepest road at **18.7%**), worth 9.2mm in a 50fps frame at 80 m/s;
  Zandvoort's 18° banking against the projection's own per-node lateral kink measures
  12.3mm. The bound is **20mm**, and the artefact it is there to catch is 124mm.
- **Two of those numbers went DOWN and both are the rail being paid what it is owed.**
Portrait chase is 17 rather than 20 because the radio card in portrait has no fixed
plate and cannot be squeezed — it is as tall as its content, 214px measured — so the
floor there is the card rather than the squeeze. A landscape phone is 8 rather than 9
because the cue a short rail has to carry under a safety car is the neutralisation cue at
45px, not the pit cue at 30. Both were found by `shoot:panels`, which on the first version
of this work went from **2 rail failures to 107**, then 30, then 8, and finally to
**`rail: nothing overlaps anything, all viewports, all scenes` — zero, which is two
better than `main`.** The mirror failures stay at the pre-existing 2.

**Proved it can go red, twice.** Pointing the camera's `carY` back at `car.s`/`car.lateral`:
  **24 of 44 rows red**, the interpolated column collapsing exactly onto the stepped one —
  *"spa driver 50fps: the camera's height moves 123.8mm of second difference at s=866m,
  bound 20mm"*. Restoring the old camera floor: **3 rows red at Zandvoort**, 52.4mm.
- **A second, independent judder the probe found on its own.** The camera's "never below
  the road" floor was measured against the **centreline's** elevation. On the low side of
  18° banking the road is up to 2.5m below the centreline, so the floor sat **0.83m above
  the asphalt** and the driver's eye — which rides 0.77m up — spent Hugenholtz **pinned to
  it**, tracking `elevationAt(s)` instead of the car and popping off as the car climbed
  back: **52.4mm in one frame, four times anything else on the calendar.** Same mistake as
  issue #3, one line, now measured against `bankedCarGroundY`. **Zandvoort 52.4mm → 12.3mm.**
- **`probe:cameras` had the same datum error and it was hiding behind the same clamp.** Its
  "underground" check asks whether the camera is 1.5m below `elevation[indexAt(car.s)]`,
  which on banking is nowhere near the road; it could never fire while the clamp held every
  camera at `centreline + 0.35`, and the moment the clamp was corrected it produced **10
  false positives at Zandvoort**. Now measured against `bankedCarGroundY` — the rule
  `probe:banking` already forbids departing from anywhere in `src/` — and it prints the
  worst depth and the mode rather than a bare count. **All eleven circuits clear.**
- **What was NOT interpolated, deliberately: the safety car.** `Renderer.syncSafetyCar`
  draws it from `sc.s`/`sc.lateral`, and its X and Z come from `toWorld(sc.s, …)` too — so
  unlike a racing car it is stepped in **all three axes**, not just in height. Giving it a
  render pose means a `prevS`/`prevLateral` on `SafetyCar` itself, which is race-side code
  the in-flight safety-car work owns. Listed in §7.

### The crashed car that shook, and sank its wheels into the road (issue #58)

> *"one the wheels are in the ground not sure how thats possible, second there is a lot of
> shaking back and forth even tho the car has crashed which it shouldnt do, third the
> speedometer is in N?"* — from a screen recording.

The issue proposed that all three were **one** contact-resolution state that never
converges. **That hypothesis is wrong, and disproving it is the first result.** A retired
car is not stepped at all — `RaceEngine.step` opens with `if (car.retired) continue` — so
there is no contact loop to fail to converge and its solver state is frozen by
construction. #28's agent measured exactly that and handed the issue back, correctly. Both
real defects are in the **drawing** of that frozen state, they are independent of each
other, and neither is in `src/physics/`.

**1. The shaking: `prev` is never refreshed for a car the engine does not step.**
`updateRenderPoses` draws every car at `prev + (now − prev) × alpha`, and `prev` is
captured in `RaceEngine.step` immediately before `physics.step`. **Four branches of that
loop `continue` before the capture** — a retired car, a car sitting the period out, a car
on its release timer, and the whole field before the lights go out. For those the pair
never advances again: it stays at the top of the last step the car *was* stepped on while
`physics.position` holds the end of that step, and the two differ by one step of travel
plus the barrier push-out — **311mm at Monza off a 293 km/h accident.** `alpha` is the
accumulator's remainder and sweeps 0..1 as the display beats against 120Hz, so the wreck is
**drawn sliding back and forth across its final step, every frame, for the rest of the
session.** It cannot decay, because nothing about it is a transient, and it is below
`TELEPORT_M` so the snap that exists for placements does not catch it.
- Measured by the new `probe:crashrest` §1, driving the **real** `SimClock` and the **real**
  `updateRenderPoses`, at 50 and 85fps with frame jitter — neither rate divides 120:
  **Monza 296.7mm of movement in a single frame, Zandvoort 180.8mm, Monaco 79.0mm, Spa
  55.7mm**, mean 201/123/54/38mm. The **vertical** half is there too, which is #54's
  channel: **Spa 11.9mm, Monaco 10.8mm, Zandvoort 3.5mm per frame.**
- Fixed by `CarEntry.holdPose()` — prev := now — called on the retired branch and inside
  `holdOnGrid`, which covers the other three. **All eight rows go to 0.00mm.** The
  interpolation itself is untouched and was never wrong; what was wrong is that the
  invariant *"prev is where the car was at the top of this step"* had not been made to hold
  for a car that is standing still.

**2. The wheels: the wreck's lean is applied about the origin, and the origin is the
road.** A wreck has no accelerations, so the roll and pitch that make a running car look
loaded up both fall to zero and it would sit dead level; `Renderer.syncCars` gives it a
settled lean from its own index instead, up to **0.075 rad of roll and 0.045 of pitch**.
That rotation is about the car's origin — which is the contact-patch plane, the thing
`bankedCarGroundY` puts *exactly* on the drawn asphalt (#3, 2mm on eleven circuits). So
every contact point on the low side goes straight through the surface: the outer edge of a
front tyre is **962mm** from the roll axis and the front axle is **1800mm** from the pitch
axis. **Measured against the drawn triangles, worst car of twenty: 164.2mm at Monza,
Zandvoort and Spa, 163.9mm at Monaco — 46% of a 360mm tyre, buried.**
- `src/render/CarAttitude.ts` now owns the lean and a `groundLift`, in its own module for
  the same reason `RenderPose.ts` is: **so a probe can drive the real rule.** The lift is
  the depth of the deepest of the eight contact points under the rotation *as actually
  applied* — which is why it takes the heading as an argument (see §7).
- **Applied to a wreck only, deliberately.** A running car's roll and pitch model the BODY
  moving on its suspension while the tyres stay planted, and this rig cannot express that:
  `Renderer` places the whole visual at one height and nothing moves the body relative to
  the wheels (`CarMesh.frontCornerForProbe` says so in as many words). Lifting the whole
  car under braking would draw it hopping off the road — a worse artefact than the one it
  fixes, and transient in a way a wreck's permanent lean is not.
- **`probe:crashrest` §2b reads the source**, because §2 computes the root height itself and
  would therefore stay green with the renderer's call deleted — the tautology §3.2 exists
  to prevent. Same shape of second check as `probe:banking`'s call-site rule.

**3. The `N` is correct, and this is the deliberate decision the issue asked for.**
`Hud.update` reads `N` below 0.6 m/s with the throttle shut. A write-off is stopped dead —
`onSolidImpact` calls `physics.stop()` precisely so the HUD does not keep reading a speed
for a car pinned against a barrier — so the rule fires and the answer it gives is the right
one: FIA Technical Regulations Art. 12.4 requires a retired car to be left with a neutral
selector reachable from outside so marshals can move it, which is why every broadcast
onboard of a stopped car reads N. `probe:crashrest` §3 asserts it **and asserts that it is
stable over 120 steps** rather than flickering against the gear the car died in — measured
`N` on all four circuits, one distinct label each, against frozen physics gears of 1, 1, 2
and 1. **`src/ui/Hud.ts` was not touched** (held by #17/#35), and does not need to be.

**Proved red three ways.** Removing `holdPose` from the retired branch: **16 of 16 §1
checks red**, with the numbers above. Making `groundLift` return zero: **4 of 4 §2 checks
red at 164.2mm**. Deleting the renderer's call to it: **2 of 4 §2b wiring checks red** while
§2 stayed green, which is the whole reason §2b exists.

`probe:banking`, `probe:carrig`, `probe:rideheight`, `probe:recovery`, `probe:blockage`,
`probe:gearbox` and `validate:world` are all unchanged and passing.

### Every car was drawn LEVEL WITH THE WORLD, on a road that is neither (issue #71)

> *"one the wheels are in the ground not sure how thats possible"* — the larger half of the
> same sentence #58 answered, and a different population: every car, all the time.

`Renderer.syncCars` set the car root's `rotation.y` from the heading and its
`rotation.x`/`rotation.z` from the car's **own accelerations**, and from **nothing at all
about the surface under it.** The origin was placed correctly — `bankedCarGroundY`, which
`probe:banking` holds to 2mm on eleven circuits (#3) — and the car was then drawn
**horizontal**, so on any gradient the downhill axle went under the asphalt and on any
banking the low-side tyre did. This is **#3 one level up**: the placement rule is right *at
the origin*, and a car is a rigid body 3.6m long and 1.9m wide, so being right at one point
is not being right.

Raycast against the drawn `road-asphalt` triangles under the eight contact points, **with
no lean at all**, worst on the lap:

| circuit | before | after | | circuit | before | after |
|---|---|---|---|---|---|---|
| **Monaco** | **408.7mm** | **79.7mm** | | Red Bull Ring | 254.4mm | 8.6mm |
| **Zandvoort** | **396.3mm** | **34.4mm** | | Interlagos | 112.4mm | 3.4mm |
| **Spa** | **341.4mm** | **27.3mm** | | Suzuka | 62.4mm | 34.3mm |
| **COTA** | **295.0mm** | **46.5mm** | | Bahrain | 19.2mm | 2.4mm |
| Monza | 16.0mm | 2.7mm | | Silverstone | 12.7mm | 0.5mm |
| | | | | Jeddah | 3.4mm | 0.4mm |

**Monza is 16mm because Monza is flat**, which is PROJECT.md §3.5 in one line: a check
written at Monza reports this as fine, and a check written at Jeddah reports it as perfect.
Eleven circuits or nothing.

**What landed.**

- **`TrackMesh.roadPoseUnderCar`** reads the drawn surface at the car's **own eight contact
  patches** and fits the plane through them by least squares; **`CarAttitude.surfaceAttitude`**
  turns that plane into a pitch and a roll. The split is deliberate and is the same one
  `RenderPose.ts` makes: the surface belongs to `TrackMesh`, and `CarAttitude` stays free of
  three and of the track model, so a probe can drive the angle rule with nothing loaded.
  **`Renderer.syncCars` and `CameraDirector.update` both call the one function**, which is
  what retires the line-for-line copy of `rigRoll`/`rigPitch` the camera used to carry.
- **FORWARD ONLY, and that is the whole design.** The obvious implementation asks what the
  road is doing at the world point 1.8m ahead of the car, which needs the world → (s,
  lateral) inverse. That inverse is a fixed point whose contraction factor is
  `|1 − lateral·κ|`, and a hairpin drives it toward zero: **measured, a two-step version of
  it was wrong by 277mm at Monaco s=336, 122mm at Spa and 98mm at COTA** — the same order as
  the defect it was there to correct. So nothing is inverted. The samples are placed in
  TRACK space, where the map is a straight evaluation, corrected for **arc against chord**
  (`1 + lateral·κ`, which reaches 1.5 at Monaco) and for the **interpolated** road heading
  rather than `headingAt`'s node-snapped one (25° out at Monaco's tightest span), and then
  pushed onto the patch's true world position by **one clamped refinement step**. A
  refinement, not a solver, and the cap says so.
- **The lift.** A plane pinned through the middle of a 3.6m car runs *below* a road with
  vertical curvature at both ends: every one of the eight contact points was under the
  asphalt by **42mm at Spa's drop out of La Source, 59mm at COTA's turn 1 climb, 39mm at
  Zandvoort.** The origin now rises by the deepest of the eight, so a car in a compression
  rides on its axles with its middle clear. **Clamped at zero, deliberately**: over a crest
  the residuals are the other sign and a rigid plate teeters on its middle with its axles
  hanging, which is what a car does; a signed correction would push the middle of every car
  through the road over every brow on the calendar.
- **The Euler order was `'XYZ'` and it is now `'YXZ'`.** `RX · RY · RZ` applies the yaw
  first and takes the pitch about the WORLD x axis, so a car heading along +x received its
  braking pitch as pure **roll** and a car heading along +z received it correctly.
  `CameraDirector` built the identical Euler in the identical order, so the two were wrong
  together and it had never shown up as a mismatch. **`probe:framing` was already right** —
  its `toWorld` applies `Euler(pitch, 0, roll, 'XYZ')` to the car-local vector and *then*
  the yaw by hand, which is `Ry·Rx·Rz`, i.e. `'YXZ'` — so the probe had been describing a
  car the renderer was not drawing. Its own comment claiming otherwise is corrected.
  A second, smaller half of the same defect: the camera's **orientation** was already
  `'YXZ'` while the **eye offset** it is rotated by was `'XYZ'`, so those two disagreed with
  each other inside one function.
- **Reconciled with #58 rather than overriding it.** #58 applied `groundLift` to **wrecks
  only**, on the stated grounds that *"a running car's roll models the BODY moving on its
  suspension while the tyres stay planted, and this rig cannot express that"*. That decision
  stands untouched. What changed is that the two attitudes are now **different things**: the
  road's is exact, undamped and applies to every car, and the lean under load is a deviation
  **from the road plane** rather than from the horizontal, damped at 8/s in its own
  accumulator (`Renderer.leanRoll`, `CameraDirector.leanRoll`) so that the road is never put
  through the filter. `groundLift` takes the plane's gradient as an argument for exactly
  that reason — measured against the horizontal it would fling a car into the air on every
  banked corner. **The wreck lean's own cost fell from 11.8–12.9mm to 0.0–0.6mm** on the
  four circuits `probe:crashrest` §2 stages an accident on, because a lean measured against
  the right plane is a smaller lean.

**`probe:crashrest` gained §4 and §4b, on all eleven circuits.** §4 places a car with **no
lean at all** at the racing offset and hard against each white line, every 8 nodes, and
raycasts all eight contact points against the drawn triangles. §4b reads the source of
**both** consumers, because §4 computes the root pose itself and would stay green with the
renderer's call deleted — the tautology §3.2 exists to prevent, and the same shape of check
as §2b and as `probe:banking`'s call-site rule.

**Proved red twice.** Making `surfaceAttitude` return level — which is exactly the shipped
build — takes it from **48 ok / 1 failed to 39 ok / 10 failed**, and the numbers are the
issue's own: **Zandvoort 396.3mm, Spa 341.4mm, Monaco 408.7mm**, with §2's level-baseline
column reading **396 / 341 / 398 / 14mm** against the issue's 396 / 341 / 434 / 15. **Only
Jeddah stays green, because Jeddah is flat and level.** Restoring `'XYZ'` in both consumers:
**46 ok / 3 failed**, with §4 unchanged and both §4b order checks red — which is what makes
§4b load-bearing rather than decorative.

**`probe:framing` moved, and the movement decomposes cleanly into a part that is this
work's and a much larger part that is not.** Three runs, same machine, same day:

| | failures |
|---|---|
| merged `main`, the instrument as it stood | **51** |
| merged `main`, instrument corrected | **100** |
| **this branch, instrument corrected** | **113** |

**PROJECT.md said 56 and merged `main` measures 51** — the count came down with some other
merge and nobody re-ran it. §4's own note about checking a known-failing entry before
quoting it, again.

**The instrument correction is +49 of the +62 and it is pre-existing.** `probe:framing`
placed its car at `engine.track.elevationAt(car.s)` while `CameraDirector` places every eye
relative to `bankedCarGroundY(...)` — so the car it projected the halo, the rim and the
mirror panes onto stood **`ROAD_SURFACE_Y` = 20mm below the car the camera was looking at**,
on every circuit, since the day that line was written. `CameraDirector`'s own note says 20mm
of eye-to-chassis disagreement moves the halo three per cent of a frame height, which is
exactly the scale of the 49. The `MIRROR_PANES` keep-out rectangles in `Hud.ts` were
therefore calibrated against a car 20mm low. **That is the HUD work's to resolve**
(`src/ui/Hud.ts` is #17/#35's ground and was not touched); the probe now measures the car
the renderer draws, which is the only version of it that can be believed. It also uses the
DRAWN pose — `renderX`/`renderZ`/`renderHeading` — rather than the solver's last step, for
the same reason.

**This work's own +13 is the road, and it is the feature.** Seventeen new, eight gone, and
**thirteen of the seventeen are Monaco** — whose car at 30 seconds is on the Beau Rivage
climb, so its onboard rig now pitches with an 11-degree road instead of a 3.4-degree load
lean. `monaco phone cockpit: horizon at N% of frame height` is the honest signature of that:
the horizon IS lower in the view from a car going up a hill. The other four are mirror panes
at Suzuka and Zandvoort. The eight that went away are mostly Red Bull Ring. Nothing in the
`MIRROR_PANES` band is this branch's to move, and nothing in it was moved.

`probe:cameras` **PASS on all eleven circuits**, `probe:carrig`, `probe:rideheight`,
`validate:world` and `audit:car` all unchanged and green, and **`probe:banking` is
0.000m** — #3 is closed and has not moved.

**What is left, and it is not the attitude.** §4's bound is the road mesh's own departure
from `bankedCarGroundY`, measured in the same run at the same points, plus 10mm — because no
placement rule can beat that floor, and the floor is **not zero**. Ten of eleven circuits
are inside **5.3mm** of it. Monaco's s=336 is 43.6mm over, and that node is a **9.2m
centreline radius on a 10m-wide road**, the tightest span on the calendar and the one this
file already names as the fold margin's worst case. See §7 for the mesh defect itself, which
is a real finding of this work and is **not** fixed here.

**Superseded in part.** The mesh defect this section hands to §7 is fixed in the next
section, and the numbers above moved with it: Monaco's §4 excess went 43.6mm → **10.7mm** on
a bound that came DOWN, and the whole calendar's worst tyre burial 79.7mm → **11.3mm**. The
attribution of Suzuka's 113.5mm to the fan was wrong; it was #37. Read both.

### The probe that reported 0.000m was sampling the four corners of the one place the mesh can be wrong (issue #71's road half, and #37)

**`probe:banking` fired every ray at `px[i] + nx[i] * lat`.** That is a row of mesh
VERTICES, where the drawn road is on `bankedCarGroundY` by construction. It reported
`0.000m` on eleven circuits for as long as it existed, and it was not wrong — it was blind.
#71 found the defect from the side, in `probe:crashrest` §4, while measuring something else.

**The mechanism, and it is one line of geometry.** The road was swept as ONE quad per node
across its FULL width. Take the four corners

    A = c0 + v0*n0   B = c1 + v0*n1   C = c1 + v1*n1   D = c0 + v1*n0

and C sits off the plane of A, B, D by `|v1 - v0| * |d(tan bank) - fan * gradient|`: the
lateral span of the quad, times the change in cross-slope across it, plus the angle the
frame turns through times how steeply the road climbs. **Exactly zero on a straight,
exactly zero on the flat, worst where a tight corner has a gradient on it.** The diagonal
the quad is split on then carries the drawn surface away from the placement rule everywhere
except at the four corners, which is precisely where the probe was looking.

**`probe:banking` §2 samples between the rows** — five stations across every span, seven
offsets across the road, none of them a vertex row, ~65,000 samples a circuit. Same rule,
same comparison, same exclusion of the crossover; only the sample positions differ. It
raycasts through an index over the built geometry rather than `THREE.Raycaster`, because
70k rays × every triangle is minutes a circuit, and the index is **cross-checked against
the raycaster on a thinned subset every run** (worst disagreement 0.0000mm).

| circuit | before | after | | circuit | before | after |
|---|---|---|---|---|---|---|
| **Spa** | **85.7mm** | 1.5mm | | Red Bull Ring | 52.4mm | 0.8mm |
| **COTA** | **82.7mm** | 1.4mm | | Suzuka | 23.4mm | 0.7mm |
| **Monaco** | **78.7mm** | 1.6mm | | Interlagos | 19.5mm | 0.5mm |
| **Zandvoort** | **56.8mm** | 0.7mm | | Bahrain | 7.6mm | 0.7mm |
| Monza | 5.6mm | 0.7mm | | Silverstone | 1.2mm | 0.4mm |
| | | | | Jeddah | 0.6mm | 0.3mm |

A denser sweep than the probe's own — 13 stations × 61 offsets out to 0.97 of half-width —
agrees and finds the true worst: **before 88.9 (Spa) / 85.9 (Monaco) / 83.7 (COTA), after
1.8 / 1.8 / 1.7mm.** The bound is **2mm, the same number §1 holds**, and it is the same
number for the same reason rather than a second budget: every vertex of the road is on the
rule exactly, so between them the only thing that can differ is tessellation, which is a
decision this file makes and not a property of the surveyed data. There is no floor here to
be generous about.

**Suzuka's 113.5mm in `probe:crashrest` §4 is NOT this defect, and that is worth writing
down.** Sampling out to the very edge of the road at Suzuka reports **177.4mm at s=4654,
lat=-7.00** — the crossover, where the ray finds the OTHER leg of the figure-of-eight. At
0.97 of half-width, where only one piece of asphalt is under the sample, Suzuka's genuine
fan error is **23.2mm at s=2655**, the Degner-to-hairpin run. §4's Suzuka figure was #37
leaking through the same window as #71. Both are fixed below; the attribution was wrong.

**The fix is to sub-divide ACROSS the width the way the sweep already sub-divides ALONG it**
— a ribbon has two directions and only one of them was being tessellated. The deviation is
LINEAR in the lateral span, so `n` columns divides it by `n`, and the count is derived per
span from `width * (fan * grade + d(tan bank))` against a 1.5mm target. Adaptive, because
both factors are zero on a straight and zero on the flat and most of every lap is one or
the other.

**The first version of that fix opened cracks down every node row, and the measurement
caught it.** With a per-SPAN column count, two neighbouring spans meet along a row carrying
two different chains of vertices — collinear in double precision, and NOT collinear once
rounded into a Float32 attribute. A T-junction of about **60 microns**, on every node row of
the road, showing the ground through the middle of the asphalt: the "weird black lines" this
project has already fixed once. **386 of ~19,000 vertex-row rays at the racing offset found
no triangle at all** — §1 went red while §2 went green. So the column count belongs to the
ROW, both spans meeting there use it, and the two rows of a span are **zipped** rather than
quadded: every vertex of a row is shared exactly with the span on its other side, the road's
outer boundary is untouched (still `±halfWidth`, still the chord between them, so the white
lines, kerbs and run-off meet it exactly where they always did), and with one column on both
rows it emits the old quad's own two triangles with the old quad's own diagonal, byte for
byte.

**What it costs.** Road triangles ×1.0 (Jeddah) to ×7.4 (Zandvoort); the whole circuit mesh
**+0.0% to +9.7% on `high`** (worst Monaco) and **+0.0% to +13.8% on `low`** (worst Monaco,
Zandvoort +13.0%). Zandvoort and Monaco are the expensive ones for different reasons — 18
degrees of banking ramping in and out at Zandvoort, a 9.2m radius on a 10m road at Monaco.
For scale, the per-node sub-quad change that preceded this cost 2.0–5.6%.

**What it bought the cars, and the bound came DOWN rather than out.** `probe:crashrest` §4
bounds a car's burial by the road mesh's own departure from the placement rule **plus 10mm**,
measured in the same run — so a mesh that stops departing tightens its own bound with no
line of the probe edited. Every column of §4, before → after, in millimetres:

| circuit | mesh vs rule | worst tyre buried | over the bound | circuit | mesh vs rule | worst tyre buried | over the bound |
|---|---|---|---|---|---|---|---|
| **Suzuka** | **113.5 → 0.4** | 34.3 → 5.9 | 5.3 → 5.9 | Spa | 30.8 → 0.6 | 27.3 → 2.8 | 0.5 → 2.6 |
| **Monaco** | **51.6 → 1.5** | **79.7 → 11.3** | **43.6 → 10.7** | Interlagos | 12.8 → 0.4 | 3.4 → 0.3 | 0.2 → 0.2 |
| COTA | 45.9 → 1.3 | 46.5 → 2.5 | 4.1 → 1.8 | Monza | 2.9 → 0.4 | 2.7 → 0.3 | 0.5 → 0.0 |
| Zandvoort | 45.2 → 0.8 | 34.4 → 0.6 | 0.2 → 0.2 | Bahrain | 2.7 → 0.4 | 2.4 → 0.4 | 0.0 → 0.1 |
| Red Bull Ring | 35.4 → 0.8 | 8.6 → 0.6 | 0.3 → 0.5 | Silverstone | 0.8 → 0.3 | 0.5 → 0.2 | 0.0 → 0.0 |
| | | | | Jeddah | 0.4 → 0.3 | 0.4 → 0.2 | 0.0 → 0.0 |

**Every circuit's mesh departure is now 1.5mm or less**, and the worst tyre buried anywhere
on the calendar is **11.3mm against 79.7mm.** The probe is still **48 ok / 1 failed** and the
one is still Monaco s=336, but it is no longer a road-mesh defect: the mesh there is right to
a millimetre and what is left is a rigid 3.6m plate on a 9.2m radius.

**Suzuka's crossover is a bridge now (issue #37).** The two legs cross in plan at
s=2274–2300 and s=4649–4676, and the elevation profile — whose own comment said *"the
crossover is a bridge, so the elevation profile carries the height difference"* — put them
**0.25m apart at the nodes and 0.159m apart on the drawn asphalt.** Two pieces of road on
top of each other, no single answer to "what height is the road here", and a car on the
lower one with the upper one through its bodywork. Two control points either side of the
crossing now separate them by **7.92m**, which is the clearance the real overpass has. The
steepest gradient that asks for is **2.8%** (the drop from Dunlop into Degner) against 1.7%
before and Spa's 18.7% on the same calendar. `probe:banking`'s two-surface counts go **12 →
0** in §1 and **395 → 0** in §2, and the twelve points it could not measure are now measured.

**It did not move the speed solver, and that is measured rather than assumed.**
`validate:tracks` reports Suzuka's solved lap at **1:29.148, +1.1% of the real pole time,
before and after, to the millisecond** — the solver reads curvature and banking and does not
read elevation. Grade forces in `VehiclePhysics` do read it, so a DRIVEN lap at Suzuka will
differ; `probe:racesweep` was not re-run (20+ minutes on a quiet machine, and the machine
was not quiet — see below).

**The regression set, on the merged tree with all of the above in it:** `probe:banking` PASS,
`probe:curvature` PASS, `validate:limits` PASS, `validate:world` PASS, `validate:tracks` PASS
(**every circuit's solved lap identical to `main`'s to the millisecond**, mean bias +1.7%,
checked by reverting `TrackSpline.ts` to `8cde5ae` and running it again), `probe:shoulders` 0
invisible, `probe:kerbs` PASS, `probe:framerate` PASS, `probe:racingline` the known 4 (#30),
`probe:crashrest` 48 ok / 1 known, `npm run typecheck` clean. **`probe:grain` could not be
run at all** — see §7: `npm run build` fails on `main` on a CSS comment, and that probe does
a real `vite build` first.

**One `validate:tracks` run in twenty gave a different answer and it has not been
explained.** At 23:18 on 2026-08-03 it reported mean bias +2.1% with Monaco at 1:09.599
(−1.0%), Bahrain 1:29.760, Spa 1:42.638, Monza 1:22.046 and Austin 1:36.532. Five runs
before and after it, on the same tree and on `main`'s `TrackSpline.ts`, all report +1.7% with
Monaco at 1:08.555 (−2.5%) and every other row byte-identical. There is no wall clock and no
`Math.random` anywhere in the solver or the harness. **Recorded rather than deleted**; the
figure this branch is reported against is the one five runs agree on, which is `main`'s.

**`car.s` advanced further than the car travelled, and it was the projection stepping
between nodes (issue #66).** `TrackSpline.project` took the NEAREST node and read `s` off
that node's own tangent line. Every term of that is continuous in the car's position except
the choice of node, and the choice steps: the moment a car crossed the perpendicular
bisector between two nodes, `s` jumped by however much the two node frames disagreed —
`h*(k*h)^2/6 + 2*w*sin(k*h/2)`, dominated by `w*k*h`, which is over a metre at Monza's
Ascari. It is now a blend of BOTH nodes' opinions, weighted by `a0/(a0-a1)`, which is 0
exactly where the first node's perpendicular is and 1 exactly where the second's is — the
two places the segment choice changes. **Continuous across every node on the lap by
construction**, and on a circular arc exact to first order in the curvature, so `ds` per
metre travelled comes out at `1/(1 - w*k)`: the geometric answer, in the middle of the
envelope `probe:framerate` checks against. The obvious alternative — the nearest point on
the polyline — is worse and was rejected on the geometry: on the OUTSIDE of a corner it
sticks at the node for the whole wedge between two segments, and at Monaco's hairpin that
wedge is nineteen degrees, so a car five metres out covers 1.65m of ground for no advance at
all. The same defect with the sign reversed.

**AND WHAT IS LEFT OF #66 IS NOT IN `project()` AT ALL — the ruler is wrong, found
2026-08-04.** The residue after the blend was assumed to be the function's own second-order
error plus the probe's node-snapped envelope. **The arithmetic rules the first one out before
any probe does.** Expanding the blend on a circular arc, with `h` the node spacing, `k` the
curvature, `w` the lateral offset and `x` the fraction of the segment:

```
ds − h·x  =  (h³/6) · [ k²·x(1−x)(1−2x)  +  k³w·x(x³+(1−x)³−x²) ]
```

The first bracket maxes at 0.0962, so `|error| ≤ 0.016·k²·h³` — at `h` = 3m and the tightest
radius on the calendar, **well under a millimetre**, three orders of magnitude below what
`probe:framerate` counts.

**It is `dist`.** The constructor writes `dist[i] = i · def.lengthM / count` — a perfectly
uniform ruler, every node exactly 3.00m of `s` from the last — and `easeCentrelineKinks()`
then **moves nodes, by up to 10.4m at Monaco's hairpin by its own comment, without
recomputing it.** Where the easing pulled two nodes together, the car drives the real gap and
`s` advances the uniform figure. Measured over the eleven circuits, uniform spacing against
the polyline's own gaps:

| circuit | min gap | rms error | worst | at | worst jump `probe:framerate` records |
|---|---|---|---|---|---|
| **Monaco** | **2.247m** | 3.58% | **+33.6%** | s=330m | +0.11m at **s=328m** |
| **COTA** | 2.792m | 0.82% | +7.4% | s=3428m | +0.05m at **s=3429m** |
| **Monza** | 2.928m | 0.25% | +2.5% | s=618m | +0.14m at **s=615m** |
| Bahrain | 2.882m | 0.45% | +4.1% | s=2541m | +0.09m at s=518m |
| Spa | 2.926m | 0.23% | +2.5% | s=204m | +0.05m at s=6639m |
| the other six | ≥2.987m | ≤0.03% | ≤+0.4% | | |

**The three circuits with a real ruler error have their worst jump at the same metre.** A
2.247m gap carrying 3.001m of `s` is `s` advancing **33.6% faster than the car**, which is
issue #66's title, literally, and it is not a projection defect.

**AND THE COUNT WAS NEVER ONE NUMBER.** `probe:framerate` attributes all 3548 jump frames
now, and the first line is the one that matters:

| | frames | |
|---|---|---|
| `s` running **AHEAD** of the car | **1665** | this is what #66 is about |
| `s` running **BEHIND** it | **1883** | the opposite sign, and not a projection defect at all |
| …of which the car's own SIDEWAYS SLIP accounts for | **1577** | 84% of them |
| the RULER accounts for | 553 | |
| the ENVELOPE's own node-snapping accounts for | 274 | |
| **outside all three** | **1256** | **no mechanism, nobody is on it** |

**More than half the count was never the defect.** `plan` is how far the car moved *through
the world*, and a car sliding sideways covers ground that buys no advance along the lap, so
`ds < plan·(1 − |lateral·k|)` is what an F1 car does in every corner. The probe allows a flat
**20mm** for it — which is *exactly* 1 m/s of slip at 50fps — and takes the frames that
exceed it into a count whose headline is "`s` advanced further than the car travelled". Take
the frame's own lateral movement out of `plan` and 1577 of the 1883 under-runs are inside the
floor. The second column above is the honest size of #66: **1665 frames, not 3548.**

**Nothing was changed for it here, deliberately.** There are two fixes and both are
constructor work: re-space the centreline after the easing so the uniform ruler becomes true
again, or make `dist` the polyline's own cumulative length — and the second breaks every
`(s / length) · count` lookup in `TrackSpline` (`toWorld`, `elevationAt`, `bankingAt`,
`indexAt`), all of which assume the uniform ruler. Either moves node positions or `s` on four
circuits and re-baselines every seeded race. `TrackSpline.ts` was held to `project()` on this
branch. **`probe:framerate` now prints the ruler per circuit on every run and reports how
many of its jump frames the ruler alone accounts for. #66 stays open on it — see §7.**

### #48's low pass reached every surface in the scene and only the road was ever measured (issue #86)

The normal map is differentiated from a LOW-PASSED copy of the height field (§6, #48), and
**that height field is shared by every surface**: kerbs, grass, run-off, paint and the road
all read the same two textures at their own tiling scale. `probe:grain` masks to
`ROAD_MESH_NAME`. Nothing measured any of the others at all.

`probe:kerbs` now measures them, headlessly, off `makeGrain(256)` — the same call
`SurfaceDetail`'s constructor makes — and each surface's own `scaleA` and `normalStrength`,
reported as facet slope in degrees RMS at stated **world** wavelengths:

| surface | cycles/m | mm/texel | strength | kept (>12mm) | fine (<12mm) | at >40mm |
|---|---|---|---|---|---|---|
| asphalt | 1.40 | 2.79 | 0.42 | 1.86° | 0.10° | 1.40° |
| paint | 1.40 | 2.79 | 0.15 | **0.66°** | 0.04° | **0.50°** |
| kerb | 2.20 | 1.78 | 0.30 | 1.27° | 0.14° | **0.72°** |
| run-off | 0.75 | 5.21 | 0.85 | 3.86° | 0.05° | 3.50° |
| grass | 0.55 | 7.10 | 0.80 | 3.66° | 0.01° | 3.45° |
| wall | 0.50 | 7.81 | 0.00 | — | — | declares no bump |

**TWO BOUNDS, AND THE FLOOR IS THE LOAD-BEARING ONE.** §3.2 in its exact form: "the kerb is
not noisy" is passed with flying colours by a kerb flattened to a mirror. So the RMS slope
at wavelengths a pixel can hold must be **at least 1.0°** — a Lambertian term moves about
1.2% per degree of facet tilt at a 45° sun, one display level in 128, so below that a
surface is a painted plane — and the slope below 12mm must be **at most 1.5°**. Proved red
both ways: `BUMP_SIGMA_TEXELS` 3.4 → 12 takes asphalt to 0.26°, kerb to 0.18°, run-off to
0.54° and grass to 0.51° and fails four of four; differentiating from `height` instead of
`bumpHeight` — reverting #48 outright — takes the KERB's sub-12mm slope to **1.65°** and
fails the ceiling. The kerb is the surface that fails first because it tiles finest.

**The answer to the question #86 asked is: the kerb's 55mm is safe and its bump is not.** A
kerb's 55mm relief is `Y_KERB`, the extruded SECTION in `TrackMesh.ts` — mesh geometry,
which a texture low pass never touched and cannot touch. What #48 did touch is the bump, and
because the kerb tiles at 2.2 cycles/m — **the finest in the scene, 1.6× finer than the
road** — the relief that survives lands at correspondingly shorter world wavelengths: at
40mm and above the kerb carries **0.72°** against the road's 1.40° and the run-off's 3.50°.
It clears the resolvable-limit floor at 1.27° and it is the closest thing to it on the
calendar. The `>40mm` column is printed and NOT asserted, because 40mm is read off the kerb's
crown and the crown is geometry; moving the bound to it would be choosing a number from the
output. **Paint is exempt from the floor by a stated property of the object** — track paint
is a thermoplastic film and is smoother than the aggregate beside it, which is why its
profile carries 0.15 against 0.42 — and its number is printed anyway, because #48 took it
from about 1.8° to 0.66°. See §7: whether a white line should read as a film or as painted
aggregate is a LOOK question and needs a look review.

**What this does NOT measure.** It reads the MAP, not a frame, so it cannot see
`detailResolve` fading a band out with distance. That is a screen-space question, it belongs
in `probe:grain` masked to the kerb the way it is masked to the road, and **that half is not
built.**

#### The paint decision, made against the reference frame — #86's look half, CLOSED

The paint was left exempt from the floor on a stated property of the object, its 0.66° was
printed rather than hidden, and the question — *should a white line read as a smooth film or
as painted aggregate?* — was left open as a **look decision**. It has been made, and it was
made the way this project is supposed to make them: with a number, off the user's own
reference frames, not from an opinion about a screenshot.

**Measured on `reference/target/90.png`** — Bahrain at night, which `INDEX.md` names as *"the
lighting and surface target"* and which is more than half kerb. Metric: relative
high-frequency luma modulation, RMS of luma minus a σ=2 Gaussian of luma, divided by the
patch's own mean luma — normalising by the mean is what makes a white surface comparable with
a dark one, because a Lambertian facet changes luma by a *fraction* of the local level.
Regions are found **by colour** and then eroded by more than the blur radius, so no
measurement contains a paint/asphalt boundary; a boundary is a step edge and would dominate
any high-pass.

| region of `90.png` | relative HF modulation | pixels |
|---|---|---|
| near asphalt, same distance band as the kerb | **5.62%** | 79,599 |
| mid asphalt, further up the straight | 3.92% | 10,214 |
| kerb **white** paint | **2.83%** | 16,288 |
| kerb **red** paint | **1.80%** | 22,266 |

**In the specification, painted kerb blocks carry 0.32 to 0.50 of the asphalt's fine relief**
— and 0.50 is the generous end, because the white mask also contains the fluted drainage
grooves cut into the kerb, which are geometry rather than surface. **Ours is 0.66 / 1.86 =
0.357: inside that range, nearer the red blocks than the white.** So #48 did not take
anything from the paint that the reference frame has, and the answer to the look question is
that **a white line IS a smooth film. `paint.normalStrength` stays at 0.15.**

`76.png`'s own white lines could not be measured and that is reported rather than fudged: at
that frame's resolution the edge line and the grid markings are a few pixels across, so every
pixel of them is inside the blur radius of their own edge. `90.png`'s kerb blocks are
hundreds of pixels wide and are the right instrument.

**The exemption is now from the FLOOR and not from measurement.** Paint carries a **ceiling**
instead — `PAINT_RELIEF_CEILING = 0.50`, read off the reference and not off our own output —
because the finding went the opposite way from the one #86 feared: the risk worth guarding is
that somebody later "fixes" the 0.66° by winding `normalStrength` back up until a white line
reads as aggregate. **Proved red**: 0.15 → 0.30 takes the ratio to 0.714 and `probe:kerbs`
exits 1.
### The onboard camera rode the MIRROR IMAGE of the car (issues #49, #50, #31)

`probe:framing` was the biggest known-failing probe in the project at **113**, and this file
records the count as having been wrong twice already (56 written down, 51 measured, then
+49 for the instrument correction and +13 for #71). It is now **5**, and the 108 that went
away were **one sign**.

**The 113, broken down by cause on merged `main` before anything was changed.** Parsed off
the probe's own table rather than its de-duplicated summary, which is the mistake that made
`shoot:panels` read as 2 for hours:

| | rows | what |
|---|---|---|
| `MIRROR_PANES` keep-out escapes | **99** | 11 circuits x 2 frame shapes x 3 modes x 2 panes = 132 possible; 99 escaped. Issue #49, which was filed at **54** — before #71 moved the car |
| a rail runs off the SIDE of the frame | **3** | `bahrain wide cockpit SIDE@x=0%,y=83%`, `cota wide cockpit SIDE@x=100%,y=88%`, `interlagos wide cockpit SIDE@x=100%,y=83%`. Issue #50 |
| Monaco crown / wheel / horizon | **10** | crown 29 and 41 per cent, wheel rim 48 and 57, horizon 34 — four rows each of crown and wheel, two of horizon, all Monaco, both frame shapes |
| a pane reads too wide | **1** | `cota wide driver: 22.6% of frame width` against a 22.0 bound |

**#50 IS NOT AT SUZUKA ANY MORE, and the issue says Suzuka.** Filed as
`suzuka wide cockpit: a rail runs off the SIDE of the frame (SIDE@x=0%,y=87%)`; on merged
`main` today Suzuka's cockpit rail leaves through the corner at y=100% and passes, and the
same defect is at Bahrain, COTA and Interlagos instead. #71's surface attitude moved which
circuits show it. **The defect is real and was still there; the circuit list in the issue was
stale.** Same species as everything else this file keeps warning about — run it before
quoting it.

**THE CAUSE, and it is one line.** Both onboard rigs built their orientation as a single
Euler:

```ts
camera.rotation.set(rigPitch - EYE_PITCH, heading + headYaw + Math.PI, rigRoll, 'YXZ')
```

The `+ Math.PI` is there because a three.js camera looks along its own `-z` and the car's
nose is `+z`. In `'YXZ'` the **yaw is the outermost rotation**, so the pitch and the roll
that follow it are taken about axes that the half turn has already reversed — and a rotation
of `+rigPitch` about a reversed x axis is a rotation of `-rigPitch` about the car's. The
camera did not ride the chassis; it rode its mirror image, and the disagreement is
**2 x rigPitch**, not zero.

Measured on the composition alone, with three.js doing the arithmetic and nothing else
loaded:

| the car is at | the camera is off the car by |
|---|---|
| pitch 11.5°, roll 0 | **pitch −22.92°** |
| pitch 0, roll 11.5° | **roll −22.92°** |

and in the plainest form there is: at `rigPitch = 11.5°` the car's nose points at `y = −0.199`
and the camera looks at `y = +0.199`. **Nose down, camera up.**

**It was invisible for as long as the chassis attitude was the load lean alone** — 3.4° of
roll and 2.9° of pitch, symmetric about zero, and a lean the wrong way still reads as a lean.
**Issue #71 put the ROAD into `rigPitch`/`rigRoll`**, which took them to 11° at Monaco and 18
of roll at Zandvoort. Twenty-two degrees of camera-to-chassis disagreement is the whole
cockpit sliding around the frame, and it is what the probe was reporting as
`monaco phone cockpit: crown at 41% of frame height` and `the wheel rim tops out at 57%`.
**The steering wheel is bolted 0.44m in front of the driver's face and cannot move relative
to it.** §6's #71 entry called those rows "the honest signature of an 11-degree road" and
that reading was wrong: the horizon moving is the road, the *furniture* moving is a bug.

**The fix is `CameraDirector.aimFromCar`**: the car's attitude first, exactly as
`Renderer.syncCars` puts it on the car root, and then the neck — the half turn, the head's
yaw about the driver's own spine, and the fixed nose-down bias about the camera's own
horizontal — applied INSIDE it. With the car level the result is identical to the old
expression, which is why nothing on a flat circuit moved. Verified directly: the camera's
rotation relative to the car is now **−3.04° on every circuit**, which is `EYE_PITCH`, where
it used to read −10.20 at Monaco, −3.16 at Spa and −1.60 at Red Bull Ring.

**What it did to the panes, which is the whole of #49.** The cockpit's own left pane used to
start anywhere between **63.3 and 84.9 per cent of frame height** depending on the gradient;
it now starts between **78.5 and 81.3** on all eleven circuits. No rectangle can enclose a
22-point vertical range without swallowing a third of the picture, which is why the keep-out
had been re-measured twice and was wrong both times. What is left of the spread is the HEAD
TURN — ±11.4° in the cockpit, ±13.9° in the driver's eye — which slides both panes the same
way across the frame, and is why the new rectangles are wide rather than tall.

**The probe's own "head straight" camera had the same composition mistake** and had to be
corrected with it: `rest.rotation.y -= dir.headTurn` is the right inverse only while the head
turn is the outermost rotation. It is now un-turned about the CAR's up axis. Left
uncorrected it reported `a mirror lands at 167% of frame width`.

**`MIRROR_PANES` re-derived a third time**, and this time from a table the probe prints
rather than from a person reading escape messages out of a failing run. `probe:framing` now
ends with a **MEASURED PANE ENVELOPE** — 11 circuits x 2 frame shapes, head at rest and
turned — and the declared table is that envelope plus the one-point margin its own note
states. It is still authored rather than generated, for the reason written on it: a table
computed from the thing it checks agrees with it and checks nothing.

| mode | before | after |
|---|---|---|
| driver left | `0, 69.5, 27.0, 90.5` | `0, 65.0, 37.0, 89.0` |
| driver right | `69.0, 68.5, 100, 93.0` | `63.5, 65.0, 100, 89.5` |
| cockpit left | `2.0, 77.5, 37.0, 94.0` | `0, 77.5, 44.5, 92.5` |
| cockpit right | `60.0, 76.5, 93.5, 95.0` | `55.5, 77.0, 100, 93.0` |
| onboard-t left | `22.0, 81.5, 36.5, 90.5` | `23.0, 77.0, 37.5, 87.5` |
| onboard-t right | `64.0, 81.5, 78.5, 91.5` | `62.5, 76.5, 76.5, 87.5` |

**The T-cam is the one that did not move vertically, and that is a finding rather than an
omission.** `onboard-t` is not built from Euler angles at all — it is a `lookAt` at a point
on the road twenty metres ahead, world-levelled by construction — so it never had the sign
error and never will. Its 8-point spread is the CAR pitching under a stabilised camera,
which is what a broadcast T-cam does.

**PROVED RED THREE WAYS, and the probe carries two of them as switches** (`FRAMING_BREAK`,
diagnosis only, nothing may be quoted from a run that sets it):

| break | failures | what comes back |
|---|---|---|
| none | **5** | — |
| `FRAMING_BREAK=narrowlens` — read the rig after 20 frames, mid-transition from the chase camera's 39° lens, which is the configuration issue #49 was filed against | **16** | 15 keep-out escapes, all `onboard-t` |
| `FRAMING_BREAK=lowcar` — the car back at `track.elevationAt(car.s)`, 20mm below where the renderer draws it | **25** | 22 keep-out escapes; every pane drops 1.5–2.3 points down the frame |
| `aimFromCar` reverted to the one-Euler form, by hand | **42** | 28 escapes, **all three of #50's rail rows at `main`'s exact numbers** (`bahrain 0%/83%`, `cota 100%/88%`, `interlagos 100%/83%`), all four Monaco crown rows at 29 and 41, all four wheel rows at 48 and 57, both horizon rows at 34 |

That last row is the one that matters: every symptom of #50 and every Monaco band failure
comes back with the sign restored, at the numbers merged `main` prints.

**`shoot:panels` went from 9 rail + 2 mirror to ZERO AND ZERO**, and the four intermediate
runs are the red proof for each half.

- **#31, `phone/pit-choice/cockpit: .hud-notices over mirror[R1] by 26x72px`, and 26 is
  arithmetic.** The pit sheet was moved sideways into the corridor between the panes at a
  width of 176px on the reasoning that the cockpit's corridor was 227 wide and 227 less the
  44 the cards slide in from is 183. #31's own first half — widening the keep-out for banking
  — took that corridor to **194**, and `176 + 44 = 220` does not fit in 194. **220 − 194 =
  26.** Nobody re-derived it. Re-deriving the table against a camera that rides the car takes
  the corridor to **92**, where a pit sheet cannot go at any width worth reading, so the rail
  goes back to the left edge lifted clear by `--floor` — the same place it is in every other
  camera — and the running order stands down, which is the trade that block already states
  and stopped one step short of. The binding camera there is the driver's eye, whose band is
  the deepest at 137 pixels of 390: **241 pixels of rail for a 191-pixel sheet**, against
  the 183 that was eight short.
- **The 9 rail failures were an off-by-twelve, and the twelve is in the failure message.**
  `phone/clear: overlap .hud-pit-cue x .hud-carstate by 138x12px`: 138 is the tyre panel's own
  width and 12 is `92 − 80`. The tyre panel on a landscape phone is 86 tall and sits 6 up, so
  its top edge is 92 — and the rail's foot was written at 80, with a comment saying it went
  "down to the top of the tyre panel". It did not. 94 now, two pixels clear, and the running
  order pays one row of twenty for it.
- **The desktop right-hand column has a floor and the floor moved.** The driver's right pane
  starts at 65.0 per cent of frame height rather than 68.5, which on a 900px screen is 585
  rather than 616, and `shoot:panels` duly reported `.hud-damage over mirror[R1] by 84x30px`.
  Narrowing the panel was tried first on the 1.7:1 arithmetic in its own note and **bought 24
  pixels where the arithmetic predicted 34**, because the summary line reflows onto a second
  line as the panel narrows and gives a third of it back — the harness said so, `by 64x6px`
  where the sum said clear. Capping the drawing's height instead is exact.
- **Portrait under a mirror camera lost 29 pixels of rail** (the driver's band went from 31.5
  to 35 per cent of frame height, the T-cam's from 18.5 to 23.5) and clipped the
  neutralisation cue out of it. The conditions strip stands down there now, which is the trade
  the landscape phone already makes and for the same reason: it is the one panel whose fact is
  also legible out of the windscreen.

**`probe:halo` was checked too, and it is the interesting one to have checked.** It landed on
`main` the same day (#34) and it photographs the halo *through the camera this work re-aims*,
on 11 circuits x day/night x both onboard modes. **44 ok / 0 failed, plus 8 ok / 0 across
teams** — the paint measurement is an edge contrast and does not care where in the frame the
edge is, which is the right answer and is worth knowing rather than assuming.

**`probe:tower` was disturbed and put back, which is worth recording because it was not
supposed to be touched.** #76 landed it at 156 ok / 0 the same day. Moving two rail feet made
it fail three assertions — `portrait phone/cockpit: 12 of 20 cars with 63px of unused rail
beneath it`, the same at `driver`, and `landscape phone/chase: the tower leaves the rail 67px
against a floor of 73px` — because `towerFit` derives the rail's foot from a list of the
stylesheet's own numbers rather than measuring it, deliberately (see the note there: measuring
it gives the same answer a frame late and cost 19 rail failures once). Two of those four
numbers moved and the list is now five. **156 ok / 0 again**, and the probe caught the
inconsistency the same day it was created, which is the only reason this paragraph is short.

**What is left: five.** Three are `bahrain/cota/interlagos wide driver: a mirror pane reads
22.2–22.4% of frame width across` against a **22.0** bound, and two are
`monaco phone/wide cockpit: horizon at 51% of frame height` against a band of **34–50**.
Neither was loosened. The pane-width bound was **already violated on `main`** at COTA (22.6)
and the corrected camera moves the other two rows 0.4–0.6 points over it; the Monaco horizon
was failing at **34** before and fails at **51** now, and 51 is the correct number — a car on
Beau Rivage's climb pitches its camera up with it and the horizon genuinely lands just below
centre. Both are band questions on targets this work did not own, and both are honest
residuals rather than regressions. **Nobody is on them.**

### The in-race picture, measured against the reference frames (issue #78)

> *"every image that I attached, i want that to that quality, the way that is, the way it
> looks, everything that I showed you and shared with you I want you to do it that way."*
> *"im not going to publish this game until it doesn't look like that."*

`reference/target/` is the specification (§2, and `INDEX.md` in that directory). Nothing in
this project had ever measured the drawn frame against it. **The first result is therefore
the measurement, and two thirds of the brief this work was given turned out to be wrong.**

**`probe:grade`** photographs the real game through `probe:sharpness` — the browser's own
screenshot at whatever scale the real resolution scaler settled on, because `audit:circuits`
drives a fixed `dt` and has only ever produced full-resolution frames no player has seen
(above) — and compares four separable properties of a stated region of the frame against the
same four taken from the user's own images: **median luma** (exposure), **RMS contrast**,
**mean HSV saturation**, and **mean(R) − mean(B)** (white balance). One number per thing that
can be wrong, so that a movement can be attributed.

**The gap on `main`, before anything was touched:**

| | `76.png` | ours | `90.png` road | ours | `90.png` sky | ours |
|---|---|---|---|---|---|---|
| median luma | **81** | 166 | **107** | 57 | **106** | 29 |
| RMS contrast | **57.1** | 47.0 | **48.8** | 45.0 | **30.6** | 27.3 |
| saturation | **0.253** | 0.153 | **0.126** | 0.212 | **0.060** | 0.670 |
| warmth | **−17.0** | −8.4 | **+6.4** | +14.7 | **+3.0** | −33.4 |
| 1st percentile | **1** | 46 | **3** | 4 | **59** | 8 |
| in shadow | **6.1%** | 0.1% | **18.9%** | 13.6% | **0.0%** | 53.5% |

**Three findings, and the two that matter most contradict the brief.**

1. **The pass named `grade` did not grade.** It added bloom, occluded, vignetted,
   desaturated for rain, dithered and flashed — every one of which is a lens or a weather
   effect. **There was no tonal or chromatic transform in the renderer at all**; the frame
   went from ACES straight to the screen. This was invisible for as long as it was precisely
   because "colour grading" is the one thing everybody assumes is already there.
2. **The day image was over-exposed by about a stop and a third, not slightly.**
   `EXPOSURE.day = 1.35` is justified in `Renderer.ts` against a stated target — *"reference
   footage of a real circuit, day or night, has its road sitting closer to 0.45"* of full
   scale. **That number was never measured off a reference frame, and it is wrong.**
   `76.png`'s asphalt band sits at 68/255 = **0.27**. Ours sat at 0.65, with 4.4% of the
   frame clipped to white at Zandvoort and 9.2% at Monza, and with **no black anywhere in
   it**: 1st percentile at code value 46 against the reference's 1, and 0.1% of the frame in
   shadow against 6.1%.
3. **We were 40% UNDER-saturated, not over.** The look was described as "slightly
   desaturated"; the daylight frame measured 0.153 against the reference's 0.253. Almost all
   of the deficit was the clipping — HSV saturation collapses as pixels approach white.
   Pulling saturation, which is what the brief asked for, would have made it worse.

**A fourth, found while fitting: the reference set does not define a daylight white balance.**
`76.png` reads −17.0 and `71.png` reads +0.9. The least-squares balance term is a compromise
that is wrong for both, so the day grade ships with **balance at unity** and says so.

**`scripts/lib/gradeModel.ts` is what made this a measurement loop rather than a week.** One
shoot of `probe:sharpness` is a build, a preview server, a headful Chrome and eleven
circuits. The model inverts three's ACES exactly — the matrices, `RRTAndODTFit` by bisection,
the sRGB transfer — recovers the linear radiance behind a frame the renderer already
produced, applies a candidate grade in the shader's own arithmetic, and re-applies the
pipeline. **The identity round trip is 0 code values on every statistic**, which is the check
that the inverse is real. A candidate then costs a second. Its one stated inexactness is that
ACES clips at 1.0, so a frame with clipped highlights under-predicts what raising contrast
does to them — which is why the model chooses the parameters and a real shoot confirms them.

**What landed.**

- **A four-term colour grade in linear light, before the tone mapper.** White balance
  (per-channel gain), contrast about a pivot, a shadow toe, saturation — one term per number
  the probe reports separately. Run before ACES for the same reason bloom is: a contrast
  curve applied after the tone mapper is operating on highlights that have already been
  thrown away. It is **not a LUT**, deliberately, and the shader says why: a LUT is an
  arbitrary transform nobody can measure the parts of, and it is measuring the parts that let
  these be fitted. `PostFX.setGrade` is the swap point if a hand-authored `.cube` is ever
  wanted.
- **`EXPOSURE.day` 1.35 → 0.333**, from an exposure sweep on a real shot.
- **A captured CC0 sky as `scene.environment`.** Poly Haven HDRIs from `public/assets/hdri/`
  through `PMREMGenerator`. Loaded **asynchronously with the generated probe installed
  first**, so a clone that never ran `scripts/fetchAssets.ts`, a build with the directory
  deleted and a dropped request all still light their scene — deleting
  `public/assets/hdri/` returns the renderer to its pre-#78 behaviour exactly.
- **Night deliberately keeps the generated probe, and that is a measurement.** `hdri/night`
  is Dikhololo Night, a rural starfield with no artificial light in it. A floodlit circuit is
  the opposite, and `PALETTES.night` already models the thing that matters — fourteen point
  sources at 20× radiance in two staggered rows, which is what puts hard specular streaks
  along a car's flanks. A real sky of the wrong place loses to a deliberate model of the
  right one.
- **The environment's sun did not agree with the scene's, by 104°.** `applyAmbience` takes
  care to point the sky dome's disc at the key light so *"the halo, the silver lining on the
  cloud edges and the shadows on the track all agree"*, and then handed the probe nothing.
  `PALETTES.day.sunAzimuth` is 205°; the day key light stands at 309.3°. **The reflected
  highlight came from 104° away from the light casting the shadow.** A loaded HDRI is now
  scanned for its own brightest direction and rotated so that direction lands on the key
  light's azimuth. Rotating the environment rather than moving the light is deliberate: the
  shadow direction is what `probe:framing`, `probe:banking` and every audit shot in the
  repository are laid out against.
- **The Bahrain night sky.** It measured a median of **29 against the reference's 106** and
  was a near-black navy void: `0x01030a / 0x081020 / 0x243149` put sRGB (0,0,2), (1,7,24) and
  (30,52,90) on screen. The reference frame's own sky is a **neutral hazy grey** — top 5%
  mean sRGB (99, 98, 100), horizon (128, 126, 119), saturation 0.06, and **no black in it at
  all**. The three dome colours are now *solved*, not picked: `toScene()` inverts the whole
  display chain on those measured targets and returns the hexes.
- **`FloodlightTowers.ts` — the light masts.** Put the two frames side by side and the
  largest single difference is that theirs is full of floodlight towers and ours had none,
  **while the environment probe was already reflecting fourteen of them off the cars**. Same
  shape of defect as the mirrors in #29: the effect was modelled and the thing producing it
  was not drawn. **47 masts at Bahrain, 53 at Jeddah, 0 by day**, three `InstancedMesh` draws,
  placed by the same outward walk against `buildKeepOutField` the marshal posts use. They
  **cast no light** and the module says so — the aggregate illumination is the night
  hemisphere light that is already there and already tuned, and adding real lights would
  double-count it.
- **The night light rig scaled 1.9×** — hemisphere 1.85 → 3.5, sun 0.75 → 1.4, fill 0.78 →
  1.45, rim 1.0 → 1.6. The lever is the rig and **not** the exposure, because with the sky
  corrected the two *skies* agreed at 112 against 106 while the two *roads* read 58 against
  107: the sky half was already right, and exposure would have moved both.

**Probes, and what each of them is for.**

- **`probe:env`, new, and it exists because both new claims can be false while everything
  still looks fine.** The HDRI is fetched over HTTP from a gitignored directory and falls
  back silently *by design*; a mast that cannot be placed clear of the circuit is not placed,
  and a `FloodlightTowers` with a count of zero adds an empty group and throws nothing.
  §3.2. It boots the real built application in a real browser and asserts what is actually
  lighting the scene: `hdri:partly_cloudy` at Zandvoort, the generated probe at night, and
  the mast counts. **6 ok / 0 failed — and proved red twice, with each break failing exactly
  the assertions it should and no others.** Pointing the HDRI URL at a file that does not
  exist: Zandvoort reports `generated` and fails, while Bahrain and Jeddah stay green,
  because the generated probe is what they are *supposed* to have. Gating the masts off with
  `if (false && …)`: Bahrain and Jeddah fail at 0 masts while Zandvoort's `0 masts` correctly
  passes. **3 ok / 3 failed** on each break, exit 1; restored, **6 ok / 0 failed**.
- **`probe:world` now scans `FloodlightTowers`.** That file's own header is a list of
  renderer-side builders that were *not* in its scan and were therefore drawing on the road
  unchecked; a 36m steel column would have been the next entry on it. **PASS on all eleven
  circuits**, nothing named `floodlight` among the offenders.

**After, on the same shoot harness, same eleven circuits, same windows:**

| | `76.png` | before | **after** | `90.png` road | before | **after** | `90.png` sky | before | **after** |
|---|---|---|---|---|---|---|---|---|---|
| median luma | 81 | 166 | **123** | 107 | 57 | **83** | 106 | 29 | **113** |
| RMS contrast | 57.1 | 47.0 | **54.5** | 48.8 | 45.0 | **54.6** | 30.6 | 27.3 | **22.0** |
| saturation | 0.253 | 0.153 | **0.255** | 0.126 | 0.212 | **0.173** | 0.060 | 0.670 | **0.061** |
| warmth | -17.0 | -8.4 | **-16.9** | +6.4 | +14.7 | **+12.1** | +3.0 | -33.4 | **+2.1** |
| 1st percentile | 1 | 46 | **1** | 3 | 4 | **3** | 59 | 8 | **40** |
| in shadow | 6.1% | 0.1% | **13.1%** | 18.9% | 13.6% | **7.7%** | 0.0% | 53.5% | **0.2%** |
| clipped white | 1.1% | 4.4% | **0.1%** | 0.3% | 0.0% | **1.7%** | 0.6% | 0.0% | **0.1%** |

**`probe:grade`: 6 ok / 10 failed -> 12 ok / 4 failed.** On `76.png` — the frame the user
called "the best image" — three of the four land almost exactly: saturation **0.255 against
0.253**, white balance **-16.9 against -17.0**, contrast **54.5 against 57.1**, and the black
point is **1 against 1** where it had been 46. All four of Bahrain's night road numbers and
all four of its night sky numbers now pass, from two and one respectively.

**Sharpness held.** `probe:sharpness`'s own grain-by-band metric, mean over 11 circuits:
band 1 (horizon) **2.78 -> 2.89**, band 2 **12.50 -> 13.34**, band 3 **26.19 -> 29.51**,
bands 5 and 6 **down**. The middle bands rising ~7-13% is the contrast term doing exactly
what it was raised to do — a power curve amplifies existing luma differences, including
high-frequency ones — and it is nowhere near the 5.4-11.3x that §6 records as hard won. One
shot moved a lot and it is explained rather than averaged: **Bahrain cockpit band 2 went
1.5 -> 10.1**, because that band was the near-black night sky and now contains a hazy
gradient, cloud and floodlight masts. That is content arriving, not speckle.

- **`probe:grade`'s bars are the reference frame plus a tolerance**, and the first version of
  them was wrong in a way worth recording. They were absolute ranges derived from four
  world-and-road crops, then applied unchanged to the night *sky* — which is nearly
  colourless, so **the specification failed the bar taken from it**. A bar the reference
  cannot pass is not measuring what it claims to. Per-pair tolerances are also tighter almost
  everywhere: the old median bar allowed 55 code values of drift at Zandvoort, the new one
  allows 25.

### `baseMu` is not grip, and four things had been reading it as though it were (issues #1, #30)

The project's oldest open item is *"AI pace is ~1.43× reference"*, and the ratio it names is
`fastest lap / TrackSpline.referenceLapTime`. **Nobody had ever asked whether that
denominator is a lap time this simulation's car can drive.** It is not, and the reason is
one confusion repeated in four places.

`REFERENCE_CAR.mu` is **1.86**, fitted by `npm run calibrate` against real pole times across
the calendar — but fitted *through a point-mass closed form*, so it is a parameter of that
model and not a property of a car. `VehicleSpec.baseMu` is **1.70** and is a **magic-formula
coefficient**. Neither is the lateral acceleration an axle pair produces, and four places
evaluate `mu * (m*g + cl*v^2)` and treat one of them as though it were:
`solveSpeedProfile`, `TrackSpline.corneringSpeedForCar`, `TrackSpline.brakingDecelForCar`
and `AIVehicleController.corneringSpeedLimitMs`.

It cannot come out right, and the reasons are all already in `VehiclePhysics`: tyre grip is
sub-linear in load, so transferring load across an axle loses more on the unloaded wheel
than the loaded one gains; the two axles peak at different slip angles by construction (see
`corneringStiffnessFront`/`Rear`); and holding a steady corner spends some of the budget on
drag.

**`npm run probe:envelope` measures the difference** — the real `VehiclePhysics` at the real
`PHYSICS_DT`, no controller in the way, a steering sweep at five speeds on eleven circuits
with a front-runner on mediums with 60L and a backmarker on hards with 100L:

| | mean | range | samples |
|---|---|---|---|
| lateral, measured ÷ closed form | **0.7770** | 0.730..0.813 | 110 |
| braking, measured ÷ closed form | **0.7392** | 0.714..0.790 | 110 |

**The spread is the part that earns the single scalar.** 0.083 wide across a 2.6× range of
speed, a 0.12..1.00 range of downforce demand, two teams and two compounds. The residual
structure in it is real and is the direction the physics predicts — the ratio falls slightly
with speed, because more downforce means more load and grip is sub-linear in load — and the
probe asserts the flatness as well as the mean, because a scalar is only the right shape
while it stays flat.

That is `ACHIEVABLE_GRIP_FRACTION = 0.777`. **It went red on its own first run**: the value
written into it was 0.858, from hand arithmetic off one circuit, and the probe failed it and
printed the correct number. That is the §3.2 demonstration, obtained for free.

**What it is applied to, and what it is deliberately not.** It is applied in
`RacingLine.capabilityOf`, because the overlay colours GREEN against that number and was
therefore promising the player **28.7% more grip than the car has** — the user's *"if the
racing line is green how did i go off the track?"*. It is **not** applied inside
`solveSpeedProfile`: `REFERENCE_CAR.mu` is a fitted parameter, not a claim, and moving it
re-bases every lap-time assertion in the suite at once. The gap between the reference lap
and what the car can do is real, is 7.5% on average, and is now measured by
`scripts/diagAiPace.ts` rather than hidden.

**`rawCapabilityOf` exists for exactly one caller.** `probe:envelope` has to measure against
the *uncorrected* capability, because measuring the correction against the corrected number
reads 1.000 by construction — §3.2 with the arithmetic hidden inside a division. Nothing in
`src/` calls it.

**`probe:racingline` had transcribed the rule instead of calling it.** Its `capabilityFor`
was `mu: spec.baseMu * sc.tyre, cl: spec.clBase, …` — the same four lines `capabilityOf`
contains, copied. So the probe and the game had stopped sharing the code under test, and a
fix to the real rule could not have moved a single number in it. It calls the shipped
function now. **This is the same species as `probe:handling` before #46 and `raceSweep`
before its exit code: an instrument that had quietly stopped pointing at the thing.**

**The result on `probe:racingline` is 3 failures → 4, and it is the probe getting stricter.**
Correcting `capabilityOf` corrects the car the probe FLIES as well as the ribbon it flies at,
and the flown car had been braking 28% harder than any real one — which was flattering the
display. The controlled run is in §7. **The load column is not comparable across the two
runs**, because its denominator changed meaning; what is comparable is the colour at the
moment of exceedance, and on an honest car four circuits still read GREEN past the limit.

**Those four were a HOLE IN THE PROBE'S OWN COLOUR CLASSIFIER, and the display had been
telling the truth all along — see "The four green lies" below.** They are 0 now. Nothing in
`RacingLine.ts` changed except that `colourFor` is exported, so that the probe stops
transcribing the colouring rule the way it used to transcribe `capabilityOf`.

**No simulation behaviour changed.** `capabilityOf` has one consumer in `src/`, the
`Renderer`'s overlay. The one addition to `src/ai/` is `lastTargetSpeedMs`, which is written
and never read by the simulation, and exists so that a harness can tell *"the AI aimed low"*
apart from *"the AI aimed right and could not hold it"* off the real rule rather than a copy
— which is how §7 can now say those are two thirds and one third rather than guessing.

### `tractionLimitFraction` was dividing by a force the car does not make (issue #1)

§7 named corner exit and `tractionLimitFraction` as where the controller's 16.6% goes, and
said nobody was on it. **The traction limit is real and its SHAPE is right** — an F1 car in
second gear at 60 km/h genuinely cannot use full throttle, so an AI that is traction-limited
for most of every exit is not by itself a bug. The question worth asking was whether it is
traction-limited **at the right number**, and it was not.

`tractionLimitFraction` is `remaining rear longitudinal capacity / force at full pedal`. The
denominator was re-derived inside the getter, under a comment stating it was *"computed with
the SAME min(torque, power) expression step() uses"*. **It was not.** It read
`icePowerW * torqueCurve(rpm) + ersPowerW`, and the drive branch applies four things it
omits: the **ERS deployment mode** (`balanced` deploys 0.55 of `ersPowerW`, `harvest` deploys
NOTHING, against the full value assumed here), the flat-battery and 4MJ-per-lap cut-offs, the
sub-12 m/s derate, and `airDensityRatio`. Every one inflates the denominator, and the
denominator is what the permitted throttle is divided by — so **the AI was held under the
throttle it had.**

**`npx tsx scripts/diagCornerExit.ts all` measures it**, over the 150m past every local
minimum of the solver's own speed profile — the apexes — on all eleven circuits:

| | before | after |
|---|---|---|
| getter's denominator ÷ force the car really makes | **1.088** (range 1.083..1.095) | **1.000** |
| `tractionLimitFraction` on exit, mean | 0.4658 | 0.5045 |
| rear grip circle actually spent | 0.842 | 0.870 |

**The fix is to stop having two copies.** `step()` computes the full-pedal force with the
same expression that produces the force it applies — factored so they cannot drift — and
publishes `driveForceFullN`; the getter divides by that. Computed **unconditionally** rather
than inside the `throttle > 0.001` branch, because a cached value would be stale by a whole
braking zone at exactly the moment a corner exit asks for it. `frontLongitudinalN` /
`rearLongitudinalN` are published alongside, the other half of the friction circle from the
lateral forces that already were: without them nothing outside the class could say how much
of an axle's budget is really spent, so *"the AI is traction-limited"* and *"the AI is at the
limit"* were the same observation.

**`probe:envelope` gained a section that asserts it and never transcribes the rule.** In a
straight line the rear axle spends nothing on cornering, so the getter's own denominator can
be recovered from its return value as `capRearN / tractionLimitFraction` and compared with
the force the car is *observed* to make at a pedal under the limit,
`rearLongitudinalN / pedal` — both read off the same car at the same instant, so nothing
depends on holding a speed. Sixteen cases: two teams × four ERS modes × charged/flat.

**Proved red for free (§3.2)**, by restoring the old denominator verbatim — and the shape of
the failure is the finding:

| ratio | state |
|---|---|
| 0.9983 | `overtake`, charged — **the one state the old expression was right in** |
| 1.0254 | `push`, charged |
| 1.0842 | `balanced`, charged — **what the field actually runs** |
| 1.2121 | `harvest`, or **any** mode on a flat battery |

→ 4 ok / 1 failed, worst 21.2% out. Fixed: **mean 1.0000, worst departure 0.0000 over all
16.**

**And that table is the real defect, not the 8.8%.** A nominal `throttleShare` of 1.03 was
really a throttle discipline that **wandered between 0.85 and 1.03 of the rear axle's true
limit as a side effect of which ERS mode `chooseErsMode` happened to have picked** — most
aggressive in `overtake` and `push` (which is what the AI selects when a corner opens onto a
straight), most timid in `harvest`. Nobody chose that coupling, nothing recorded it, and it
had been silently doing part of the tuning. See §7 for what removing it cost and what had to
be re-derived because of it.

### The four green lies were a hole in the probe, not in the display (issues #46, #30)

`probe:racingline` §3 had four standing failures — *"green still asks 103–107% of the grip
the car has"* at Bahrain s=543m, Monaco s=346m, COTA s=3441m and Interlagos s=2696m — and
they were the last of the user's *"if the racing line is green how did i go off the track?"*
after `capabilityOf`'s 28.7% was fixed. §7 recorded them as a live bug in the colouring rule
with nobody on it. **They were not in the colouring rule. They were in the probe's own
classifier, and the ribbon had been drawing the right colour the whole time.**

`reads()` decides which band a drawn colour is in:

```
if (r > 0.85 && g < 0.35) return 'RED';
if (r > 0.6  && g > 0.45) return 'AMBER';
return 'GREEN';
```

`colourFor` shades amber to red as `[1.0, 0.75 - 0.70k, 0.03]`, so the green channel sweeps
0.75 down to 0.05 and **passes straight between those two tests**. A colour of
**(1.00, 0.41, 0.03)** — a deep orange three quarters of the way from amber to red — is not
RED, because `g` is not below 0.35, and is not AMBER, because `g` is not above 0.45. It fell
through to the `return 'GREEN'` at the bottom. **A classifier with an undefined region,
defaulting it to the one answer that makes the display look like it lied.**

`RL_TRACE=1` prints every near-limit sample with the raw colour beside the band it was put
in, which is how it was found and is why it is kept:

```
s=541 v=11.70 grip=12.21 ask=0.958 colour=GREEN rgb=1.00,0.41
s=543 v=12.81 grip=12.21 ask=1.049 colour=GREEN rgb=1.00,0.41
```

The ribbon's own ratio there is **0.958** and it is drawing a red-orange. Worse, the probe's
driver *acts on its own classification* — so having read that as green it went to full
throttle, which is how a 0.958 ratio became the 1.049 load it then blamed the display for.
**The probe was manufacturing the excursion it reported.**

**The fix classifies on the one channel that is monotone over the whole ramp.** Red saturates
at 1.0 halfway along and cannot tell the second half apart at all; green falls 0.95 → 0.75 →
0.05 without ever turning back, so a single threshold on it is total by construction.

**No boundary moved, and the probe proves that rather than asserting it.** A new first
section sweeps ratio 0.000..1.400 at 0.0005, classifies every colour both ways, and requires
that the only disagreements are colours the old rule matched neither positive test on:
**35 resolved out of the hole (up to ratio 0.968), 0 band edges moved.** 0.844 is not a new
number either — on the green-to-amber ramp `r = 0.15 + 0.85k` and `g = 0.95 - 0.20k` are both
linear in the same `k`, so the old `r > 0.6` **is** `g < 0.844`; 0.35 is the old red test
untouched. This is not §3.3 being bent, it is an undefined region being defined, and the
sweep exists so that nobody has to take that on trust.

| circuit | worst load | colour at that moment |
|---|---|---|
| bahrain | 1.049 → **1.015** | GREEN → AMBER |
| jeddah | 1.004 → **0.949** | GREEN → AMBER |
| monaco | 1.066 → **1.002** | GREEN → AMBER |
| redbullring | 1.009 → **0.955** | GREEN → AMBER |
| spa | 1.143 → **1.057** | RED → AMBER |
| cota | 1.031 → **1.017** | GREEN → AMBER |
| interlagos | 1.028 → **0.928** | GREEN → AMBER |

**4 failures → 0.** The loads fall as well as the colours, because a driver who reads a deep
orange correctly brakes for it.

**Proved red (§3.2), and against the DISPLAY rather than the probe.** With `colourFor`'s band
shifted to hold green to a ratio of 1.02, the same fixed probe fails six circuits, up to
*"monaco: asked for 117% of the grip it has with the road ahead still reading GREEN"*. So the
assertion still catches an overlay that lies; it has simply stopped catching one that does
not.

**This is the third instrument in this file to have quietly stopped pointing at the thing** —
after `probe:handling` before #46, `raceSweep` before its exit code, and `probe:racingline`'s
own `capabilityFor` transcription. The species is the same and it is worth naming: **a probe
that reads the product of the code under test through a hand-written decoder is two programs
that have to agree, and nothing checks that they do.** `colourFor` is exported now and the
probe calls it.

### Handling and input
- **The racing line was graded for a car nobody drives.** `RacingLine.update` received no
  information about the player's car and coloured against the AI's reference car. Green
  promised **9–30% more grip than the car had**. The old probe flew the reference car at a
  line drawn for the reference car and passed — a tautology.
- **The keyboard bug:** a key held for 200ms was only seen by frames that ticked while it
  was down, each ramping by `rate × its own dt`. Steering bought was proportional to
  *(ticks during the press) × frame period*, **not to how long you held it.** One 200ms
  press: **0.447 of lock at 15fps, 0.652 at 144fps.** A 40ms flick was discarded on 40% of
  attempts. Unbiased on average, so it never showed as "too heavy" — it produced *spread*.
  **Fixing the frame rate is what made the car feel like it was swerving.**
  Peak-steer spread across 15–144fps: **47% → 9.3%**.
- Text fields: `preventDefault` on every game key with no check on the event target, so the
  career name field silently ate `w a s d b h c p e l t f`, the digits, space and Enter.

### The handling probes could not fail, and what they said once they could (issue #46)

Four probes covered handling. **All four exited 0 while the player could see the car
swerving, and two of the four had no assertions of any kind** — `probe:handling` and
`probe:drivability` printed tables, and `probe:drivability` printed a summary block with
its own `(want < 0.35)` targets beside numbers that had failed them for as long as anyone
had looked. PROJECT.md §3.2 has said since the beginning that a probe a broken feature
passes is worse than no probe. These were those probes, and that was the finding.

**No number in `src/` moved on this branch.** Everything below was already true on `main`.

- **The three tables that were printed and never checked now carry 11, 8 and 3 assertions.**
  On `main` today: `probe:handling` **7 ok / 4 failed**, `probe:drivability` **4 ok /
  4 failed**, `probe:racingline` **3 failed**. Not one bar was invented for the occasion —
  `probe:drivability`'s eight are verbatim the `want` values it had always printed, and
  `probe:racingline`'s is its own `G_TOLERANCE = 1.02`, which its follow-the-green section
  has always asserted and its driver-in-the-loop section never did.
- **They never touched the player's input path either**, which is why neither could have
  caught #45 and why neither had anything to say about a complaint that is about how the
  car answers a KEY. `scripts/lib/keyboardRig.ts` (§4) is the chain `main.ts` runs, driven
  off a simulated wall clock, and `probe:handling` §4 and §5 are built on it.
- **What one press does, model-free — no driver, no controller, no tuned constant.**
  One press of `d` from straight running at 200 km/h, lateral displacement after 1s / 2s:
  30ms **0.16 / 0.34m**, 50ms **0.48 / 1.00m**, 80ms **1.17 / 2.48m**, 120ms
  **2.53 / 5.51m**, 200ms **6.25 / 14.53m** at 2.69g. A circuit is 12–15m wide.
- **The frame-rate fix is real and it is incomplete.** `probe:framerate` reports 9.3% spread
  on peak steer and that is unchanged and correct. Measured as METRES rather than as units
  of lock, the same press spreads **14.5–16.4% across 15–144fps at 80ms — and a 30ms press
  is worth 0.00m at 15fps and 0.16–0.22m at 30fps and above.** It is deleted, not attenuated:
  the frame ramps the wheel up for the 30ms the key was down and then centres it for the
  remaining 37ms at 5.5 units/s, which is more than the 3.4 units/s ramp bought, so the
  value the physics is handed at the end of the frame is exactly zero. This is mechanism B
  in `probe:framerate`'s own closing note — the zero-order hold — and that note says it is
  inherent to sampling input once per frame. It is now measured in the unit the player feels.
- **THE SWERVE IS IN THE INPUT PATH, NOT IN THE CAR.** `probe:handling` §5 flies one
  pure-pursuit driver with one 250ms reaction time down one lane twice: once through the
  keyboard, once with a continuous wheel. Same driver, same car, same lane, ten seconds of
  settling discarded, peak-to-peak wander over the rest:

  | lane | keyboard | wheel | ratio |
  |---|---|---|---|
  | straight, 120 km/h | 0.84m | 0.09m | 9.4× |
  | straight, 200 km/h | 1.67m | 0.02m | 99× |
  | straight, 280 km/h | 2.89m | 0.06m | 51× |
  | 1.2g corner, 120 km/h | 6.32m | 0.20m | 31× |
  | 2.0g corner, 200 km/h | 7.67m | 0.12m | 62× |
  | 2.6g corner, 280 km/h | **left the road** | 0.62m | — |

  **The mechanism is that a keyboard cannot HOLD a lock.** The wheel winds on at 3.4
  units/s while a key is down and springs back at **5.5 units/s — 62% faster** — the
  instant it is released, so every steady lock between zero and full is a sawtooth, and the
  amplitude of that sawtooth is set by how finely a hand can meter a press. A 2.0g corner at
  200 km/h needs a steady **0.253** of lock; the wheel arm converges on 0.253 and holds
  0.12m of line, and the keyboard arm oscillates between **0.00 and 0.71** at about 8Hz and
  scallops through 7.67m. Every open-loop measurement of the CAR in the same probe run
  passes: nothing spins, turn-in is 0.025–0.083s against a 0.35s bar, the front axle
  saturates first at all four speeds, and a lift at the limit settles at 3.4–3.7° of
  sideslip. The car is fine and the control is not.

  **This table is now HISTORY, and it is reproducible on demand.** The three candidates
  were swept and one ships as the default — see "Three candidates for the swerve" below.
  Everything above is what `STEER_FEEL=classic npm run probe:handling` still prints, to
  the digit; the shipped default reads **0.87 / 1.62 / 2.98 / 0.93 / 0.36 / 4.83** on the
  same six lanes and leaves the road on none of them.
- **The racing line is still over-promising, on three circuits, with a driver in the loop.**
  `probe:racingline`'s section 3 was explicitly *"reported, not asserted"* on the reasonable
  grounds that past the point the colour turns, what happens belongs to the driver. Right
  reasoning, wrong conclusion: it left six circuits sitting above 1.00 with nothing failing.
  It now records **the colour the road was showing at the instant the car ran out of grip**,
  which splits the question cleanly, and asserts only the display's half. Three circuits
  fail: **Monaco 1.042 at s=408m, Zandvoort 1.032 at s=3137m, COTA 1.032 at s=4995m — over
  the limit with the road ahead still reading GREEN.** Spa 1.017, Suzuka 1.012 and
  Interlagos 1.001 also exceed the limit but had already gone amber, so they are reported
  and not asserted. This is the user's *"if the racing line is green how did i go off the
  track?"*, still live, at 2–4% rather than the 9–30% of the original bug.
- **Proved red, twice, both deliberate breaks.**
  (a) A step change in rear grip — `muRear` × 0.80 in `VehiclePhysics` — takes
  `probe:handling` from **7 ok / 4 failed to 3 ok / 8 failed**: section 2 reads
  `REAR (spin)` at all four speeds instead of `front`, section 1 spins, the lift-off check
  goes red, and the *wheel* arm now leaves the corner too. On `probe:drivability` the
  composition of the failures changes to exactly the two that name a rear-grip loss —
  brake pedal margin **0.66 → 0.42** and smallest uncatchable rear slip **17.51° → 6.38°**
  against an 8.85° tyre peak — while the two stability checks that were red on `main` go
  green, because the break moves the limit rather than the damping.
  (b) Restoring the pre-`HoldClock` frame-rate-dependent ramp (`tRight = isDown ? dt : 0`)
  takes the tap's frame-rate spread from **14.9% to 382%** at 200 km/h: a 30ms press moves
  the car **1.09m at 15fps and 0.23m at 144fps**. Note the two breaks fail *different*
  checks — the restored ramp actually makes `no press is silently deleted` pass, because
  over-crediting a low frame rate is the opposite error to deleting the press.

### Three candidates for the swerve, measured — and the one that ships (issue #46)

PR #64 found the mechanism and deliberately stopped there: *"this is a feel decision and
should not be taken unilaterally in the same PR that built the ruler."* This is the
decision, taken from measurements.

**`probe:steeringfeel`** flies **fifteen configurations down seven lanes at three frame
rates each** — 315 closed-loop runs — against the analogue-wheel control arm, and
`probe:handling` §5 gained the seventh lane. **`probe:handling` 7 ok / 4 failed → 10 ok /
1 failed.**

| candidate | corner | strt | ratio | 2.6g | lat90 | full | flick | unwind | chicane | 30ms@15fps |
|---|---|---|---|---|---|---|---|---|---|---|
| **classic** 3.4/5.5/end — what shipped | **off** | 2.89 | 187× | **LEFT** | 83ms | 300 | 367 | **183** | 1.92 | **0.000 dead** |
| 1. return 4.5 | off | 2.95 | 132× | LEFT | 83 | 300 | 367 | 233 | 1.87 | 0.000 dead |
| 1. return 3.4 (symmetric) | 13.90 | 2.92 | 74× | held | 83 | 300 | 367 | 300 | 1.81 | 0.000 dead |
| 1. return 2.8 | off | 3.06 | 53× | LEFT | 83 | 300 | 367 | 367 | 1.77 | 0.000 dead |
| 1. return 2.2 | 3.64 | 3.08 | 5.5× | held | 83 | 300 | 367 | 450 | 2.43 | 0.097 / 182% |
| 2. ramp 2.8 | off | 2.91 | 79× | LEFT | 100 | 350 | 450 | 183 | 1.94 | 0.000 dead |
| 2. ramp 2.2 | off | 3.27 | 111× | LEFT | 117 | 450 | 567 | 183 | 2.85 | 0.000 dead |
| 2. ramp 1.7 | off | 3.33 | 166× | LEFT | 150 | 583 | 733 | 183 | 3.04 | 0.000 dead |
| 3. mean lock | off | 3.06 | 137× | LEFT | 83 | 300 | 383 | 200 | 1.81 | 0.170 / 10.5% |
| 1+3 return 3.4 + mean | 8.77 | 2.90 | 43× | held | 83 | 300 | 383 | 300 | 2.19 | 0.210 / 3.7% |
| **1+3 return 2.8 + mean — SHIPS** | **4.83** | 2.98 | **16×** | **held** | **83** | **300** | **383** | **367** | **1.90** | **0.232 / 4.0%** |
| 1+3 return 2.5 + mean | 3.87 | 2.93 | 7.8× | held | 83 | 300 | 383 | 417 | 2.63 | 0.247 / 3.9% |
| 1+3 return 2.2 + mean (`calm`) | 3.67 | 2.89 | 6.9× | held | 83 | 300 | 383 | 467 | 2.21 | 0.266 / 3.6% |
| 2+3 ramp 2.2 + mean | off | 3.06 | 83× | LEFT | 117 | 467 | 583 | 200 | 2.43 | 0.095 / 16.4% |

Lane numbers are the **worst over 30, 60 and 144fps**; `off` means at least one lane left
the road. `corner`/`strt`/`chicane` are metres peak-to-peak; the milliseconds are through
the input path alone at 200 km/h with no car in the loop.

**The headline, on the lane the issue is written about — the 2.0g corner at 200 km/h:
7.67m of keyboard wander against 0.12m with a wheel becomes 0.36m. The ratio goes 61.9× →
3.0×.** At 30 and 144fps the same lane reads 0.46m and 1.88m against the old feel's 4.54m
and 21.63m.

**Four things the sweep found that were not the expected answers.**

1. **NO SINGLE CANDIDATE IS ENOUGH. Every one of the three, alone, still leaves the road**
   — slowing the return alone at 2.8 departs at 144fps, slowing the ramp makes the closed
   loop worse at every rate, and mean-lock alone departs at 144fps. The default is a
   COMBINATION and the sweep is what says so.
2. **A slow return does not cost the flick.** That was the expected cost and it is wrong:
   pressing the opposite key ramps straight through centre **at the rack rate** and never
   consults the return rate at all, so a full direction change is 367→383ms whether the
   return is 5.5 or 2.2. What a slow return actually costs is **letting go** — unwinding
   from full lock with no key down goes **183ms → 367ms**. That is the real handicap and
   it is the price of the fix.
3. **Slowing the RAMP is the one candidate that is simply worse.** It is charged on every
   input (turn-in 83→150ms, flick 367→733ms), it is the only family that puts the chicane
   through the 2.0m bar on its own, and it did not fix the closed loop at any rate.
4. **A faster machine gets MORE of the sawtooth, not less.** The frame's zero-order hold is
   a low-pass filter whose corner frequency *is* the frame rate, so 144fps is the worst
   column for almost every row (old feel: 4.54m at 30fps, 21.63m at 144). This is why the
   first draft of the sweep — 60fps only — produced a non-monotonic column in which a
   symmetric wheel was *worse* than the asymmetric one, and why every number above is a
   worst-of-three.

**What ships and how it is switched.** `src/input/SteeringFeel.ts` holds six named presets
— one per candidate in isolation, two combinations, and `classic`, which is byte-for-byte
what the game had. **The default is `settled` (rack 3.4, return 2.8, publish mean)** and it
is chosen on a stated rule: it is the slowest unwind that still holds the chicane inside
the 2.0m bar at all three frame rates. `calm` is one step further (return 2.2, better on
every corner, chicane 2.21) and is offered rather than defaulted for exactly that reason.
Settings → Driving → **Keyboard steering**, applied live, persisted, with the measurement
printed under it.

**The mean-lock mechanism, because it is the half that is not obvious.** `InputController`
integrates the wheel's trajectory across the frame as well as stepping it, and publishes
`area / span` instead of the end point. Two closed-form segment shapes (`rampIntegral`),
exact, nothing to tune, and `targetSteer` itself is unchanged — only the number handed
downstream moves. It is what fixes the deleted press: the 30ms press at 15fps ramps the
wheel up for 30ms and centres it for the remaining 37ms, so the value *at the end of the
frame* is exactly zero while the mean over the frame is not.

**Proved the instrument still catches a broken car.** `muRear × 0.80` on `STEER_FEEL=classic`
still gives **3 ok / 8 failed**, exactly as it did before this work. On the new default it
gives **5 ok / 6 failed** — still red, still failing all four vehicle checks and both §5
lane bars; the two that now pass are §4's frame-rate pair, which pass because the fix is
real and which a rear-grip break has no reason to touch.

**Proved the refactor is neutral.** `STEER_FEEL=classic npm run probe:handling` is
**byte-identical to the pre-change baseline on every number** — the six lanes, the fifteen
taps, the frame-rate table — with only the new chicane row and the new §6 added.

**Costs, honestly.** Unwinding from full lock by letting go is 2.0× slower (183→367ms). A
press is worth more than it was — an 80ms press at 200 km/h moves the car 1.57m against
1.15m — because the lock persists longer. `probe:framerate`'s off-line deviation improves
on nine of eleven manoeuvres (worst 9.15m → 7.56m) and gets worse on one already flagged
chaotic (21.41m → 25.92m at 15fps on the held 2Hz slalom). And **the 280 km/h straight does
not move at all** — see §7.

### The gearbox: one key press, locked in fourth for the session (issue #45)
The player pressed a digit while *"trying to run something on the careers page"* and drove
the rest of the session at **205 km/h in 4th of 8 at 15,000 rpm with every shift light red**,
unable to upshift or downshift. Two independent latches, either of which alone was enough:

- **`InputController.gearRequest` was a latch.** `4` set it; only `0` cleared it, and `0`
  appeared in no menu, on no screen and in no help text. The controls overlay listed
  fourteen keys and **not one of them was a gear**.
- **`VehiclePhysics.updateGearbox` read that latch as a LEVEL.** It compared the request
  against the current gear, shifted if they differed, and `return`ed. After the first shift
  `want === this.gear` forever, so it returned having done nothing and **the automatic block
  below it was unreachable for the rest of the session.** The arithmetic matches the
  screenshot exactly: 205 km/h ÷ 0.36m = 158.2 rad/s × 11.42 (4th) × 9.5493 = 17,253 rpm,
  clamped by `:1406` to the 15,000 redline.
- **The route in.** `input.attach` runs once at startup and releases only on teardown, so the
  window `keydown` listener is live on every menu and every career screen. The text-field
  guard above was **intact and was never the hole** — the digit was pressed with a *button*
  focused, where `isTextEntry` correctly returns false. `E` had the same reach and silently
  changed the ERS mode of a session that had not started.
- **Fixed four ways, deliberately overlapping.** The mode is split out of the number
  (`gearMode`, published as 0 unless manual, toggled by `G`, printed as `AUTO`/`MANUAL`
  under the gear disc); the physics reads the request as an **edge** against
  `servedGearRequest`; a **limiter backstop upshifts in BOTH modes**, because `gearRequest`
  is written by the AI, `RaceEngine` and a dozen harnesses as well as by the player; and an
  over-revving downshift is raised to the lowest gear that survives. Keys are now driving
  inputs only while a session is running.
- **Measured, `probe:gearbox`, 25 checks.** On `main`: **gear 4 of 8, 26.42s of 30.00s
  stranded at ≥98.5% of redline**. After: **gear 8, 0.15s stranded**, top speed within
  **0.0%** of a reference car in the same run whose driver never touched a key. A fixed
  "top speed ≥ 300 km/h" bar would have **passed the bug** — the rpm clamp means a car held
  in 4th still crawls to 300.1 km/h in thirty seconds — so the bar is a reference run driven
  in the same process, not a number.
- **Two of those numbers went DOWN and both are the rail being paid what it is owed.**
Portrait chase is 17 rather than 20 because the radio card in portrait has no fixed
plate and cannot be squeezed — it is as tall as its content, 214px measured — so the
floor there is the card rather than the squeeze. A landscape phone is 8 rather than 9
because the cue a short rail has to carry under a safety car is the neutralisation cue at
45px, not the pit cue at 30. Both were found by `shoot:panels`, which on the first version
of this work went from **2 rail failures to 107**, then 30, then 8, and finally to
**`rail: nothing overlaps anything, all viewports, all scenes` — zero, which is two
better than `main`.** The mirror failures stay at the pre-existing 2.

**Proved it can go red, twice.** Restoring the original early-return latch in
  `VehiclePhysics`: 6 of 25 red, §1 back to *"finished in gear 4, expected 8"* and
  *"26.42s stranded"*. Deleting `input.enabled = inSession` from `main.ts`: 1 red on the
  wiring check — added precisely because everything else in §7 tests the gate and nothing
  tested that anything closes it.

### Race rules
- **No DNF in qualifying.** Qualifying is a *Lap Time Classified Session*; Art. B2.4.3b
  gives the only three ways out of the classification and crashing is on none of them —
  and for the fastest driver in Q1 it could not be, because **they are the 107% reference.**
  `ordersBefore` demoted retired cars in every session, so the live tower was wrong too.
  Art. B4.3.2 (physical assistance → no further part in *that session*) is now modelled,
  and Art. B2.4.3a.v orders the no-time group.
- **The invisible car:** `placeGrid` placed only cars taking part, so the five knocked out
  of Q1 sat where `new CarEntry` leaves them — **world origin, `s` = 0.** At Bahrain that
  is 5.0m off the centreline at s=1948m, inside a 7.5m half-width: the exit of Turn 4.
  Silverstone's origin is 59m off the road, Monaco 10m, Spa 104m — **which is why only
  Bahrain produced the report.** Invisible because the renderer takes height from
  `elevationAt(car.s)` and `s` was 0, putting them 4m under the asphalt.
  Same bug caused the Q2 pit-lane deadlock (none of 15 runners left the pit lane in twelve
  minutes) and "no car scored any time".

### The invisible car came back, parked in the road — one bug, two issues (#74, #75)

> *"q3 there are 20 cars, q2 it should've been 15 but in the pitlane there were 20 cars
> and the leaderboard showed me as 20th place"* (#74)
> *"you didn't fix the phasing cars issue in the pit"* (#75)

**They were filed as two and they are one, and establishing that was the first result.**

The fix for the invisible car above parks a car that takes no part in a segment rather
than leaving it at the origin. Its comment says the car is put *"in its own box, under its
own garage"* and *"behind the pit wall"*. **The lateral it actually used was
`pitLane.lateralOffsetM` — the fast lane's centreline**, the line a car under the limiter
drives down and the line `updatePitLane` steers every released car onto. So the five cars
knocked out of Q1 stood in the middle of the road for the whole of Q2. That is the twenty
cars the player counted in a fifteen-car pit lane, and — because `sittingOut` is exactly
what keeps them out of `resolveContacts` — every runner released from a box further up the
lane drove **straight through one** on the way out. One placement, both reports.

**Measured before anything was changed.** New `probe:pitcrew` section, the real twenty-car
`pitLaneStart` grid, every pair of cars in the lane every fourth step against the engine's
own three-disc body:

| circuit | segment | cars in the lane | runners | worst body gap | overlapping samples |
|---|---|---|---|---|---|
| Monaco | Q1 | 20 | 20 | 2.24m | 0 |
| Monaco | Q2 | **20** | 15 | **0.00m** | **819** |
| Bahrain | Q1 | 20 | 20 | 7.23m | 0 |
| Bahrain | Q2 | **20** | 15 | **0.00m** | **675** |
| Monza | Q1 | 20 | 20 | 7.17m | 0 |
| Monza | Q2 | **20** | 15 | **0.00m** | **685** |

**Q1 is the control and it is clean.** The same twenty cars, the same lane, the same
releases — nobody parked — never come closer than 2.24m at Monaco, and a car body is 2.0m
wide. **Runner against runner was never the problem.** Every overlapping sample pairs a
`sittingOut=true` stopped car at 0.0m outboard with a moving runner at 0.0m outboard: both
on the fast lane's centreline.

**After: 15 in the lane, 15 runners, 0 overlaps, and the worst gap goes back to the Q1
control value on all three circuits** — Monaco 2.24m, Bahrain 7.26m, Monza 7.17m.

**The fix is that a garage is behind the frontage.** `parkSittingOut` places the car
`PIT_GARAGE_PARK_INSET_M` = 4.5m beyond `garageFace`, inside the bay the paddock already
builds there — `PIT_GARAGE_DEPTH_M` = 12.4m deep, with a floor, an opening and a back wall
— and sets `inPitLane = false` and `inPitBox = false`, because it is not in the pit lane
and it is not in a pit box. The depth moved from `Paddock.ts` into `PitGeometry.ts` so the
engine and the buildings cannot disagree about how deep a garage is, which is the same rule
`LANE_HALF_M` already states in that file. Nothing about collision changed: the honest
reason the car cannot be hit is still `sittingOut`.

**The second half of #74 is display-shaped and the fix is a regulation.** A driver who came
through Q1 was shown **P20 in a fifteen-car Q2**. `Hud.standingsCells` prints
`String(car.position)` and nothing else, and `car.position` is written by
`RaceEngine.updateStandings` over `engine.standings` — every entered car, always twenty,
because the same array is the race's classification. The only predicate that could tell it
five of those twenty were not in the session is `classificationTier`, the module whose own
comment says it is *"the whole of the 'sort to the back' rule, in one place, because it is
a REGULATION and not a display detail"* — and it could not: an eliminated car is neither
retired nor disqualified. It tied with every runner on tier, tied again on
`bestLapTime === 0` in a segment nobody had set a lap in yet, and a stable sort left the
field in **entry-list order**. A career rookie's entry is index 19 (`Career.grid()` is in
team order and a rookie starts at the weakest team), so the number beside their name was
20. `classificationTier` now demotes `sittingOut` below every car taking part, citing
Art. B2.4.3. **Player's worst position through a whole Q2: P20 → P15, at Bahrain and
Monaco.** `src/ui/Hud.ts` and `src/ui/TimingRow.ts` were not touched — they belong to
#17/#35/#76, and the boundary is written on #76.

**Why three green probes missed a bug this large, which is the §3.2 half.**

- **`probe:qualiboard` had the exclusion written into it, with a reason.** Its Q2 sweep
  reads `if (car.sittingOut || car.inPitLane) continue;`, above a comment saying *"the
  engine keeps those apart with `inPitBox` and the pit-wall test"*. Neither does. `inPitBox`
  takes the parked car **out** of `resolveContacts`, which is the opposite of keeping two
  cars apart, and the pit-wall test (`a.inPitLane !== b.inPitLane`) only separates a car in
  the lane from a car on the circuit. **The one place a runner and an absent car are ever
  near each other was the one place the probe deliberately did not look.** It also asserted
  `inPitLane && inPitBox` and printed *"all in their garages"* underneath — a claim about a
  lateral it never measured.
- **`probe:pitstop`, `probe:pitlimiter` and `probe:pitcrew` all measure an EMPTY pit lane.**
  All three open with `for (const car of engine.cars) if (car !== player) car.eliminated =
  true;`, and `audit:pitlane` photographs one serviced car. `probe:traffic` §1 does stage a
  queue and it hand-places four cars with `pitLaneStart: false`. **Nothing anywhere had ever
  run the twenty-car `pitLaneStart` grid every practice and qualifying session actually
  begins with.**
- **The knockout itself was never broken.** `probe:qualiboard` asserts 20/15/10 and
  `validate:qualifying` prints it, and both were right the whole time. What the player
  counted was fifteen runners plus five cars that should not have been there.

**The staged knockout is why it reproduces on three circuits instead of one.**
`probe:qualiboard`'s realistic path lets the seed decide who goes out, and `pitSlot` is the
car index, so at Bahrain, Monaco and Spa the five slowest were the weakest teams, which are
the last indices, which are the boxes furthest **up** the lane — and slot 0 is nearest the
exit, so no runner ever drove past one. Only Silverstone, where an Art. B4.3.2 withdrawal
landed on car index 4, produced a hit (55 samples inside touching distance, closest 0.0m).
`probe:pitcrew` eliminates a **scattered** set instead and reproduces it everywhere. A
seed-dependent bug that fires on one circuit in four is exactly the shape of thing this
project keeps shipping.

**Proved red three ways.**
- (a) Restoring the original `parkSittingOut` in full: `probe:pitcrew` **6 failures**, the
  675/685/819 overlapping samples and the 0.00m gaps back on all three circuits;
  `probe:qualiboard` **47 failures**, including *"SAN takes no part in the segment but is
  standing in the pit lane, 0.0m outboard of the fast lane's centreline"*, the Silverstone
  *"55 samples inside touching distance"*, and both circuits reading
  *"player's worst position P20 — OUTSIDE THE FIELD"*.
- (b) **The fake fix**: leaving the car on the lane centre and clearing `inPitLane` alone.
  This is the one the probe is designed against — pairs are chosen by asking the GROUND
  whether a car is between the pit wall and the garage frontage, never by the flag, because
  a fix that empties the pair set turns the probe green while the player still drives
  through the car. `probe:pitcrew` goes to **9 failures, three more than the untouched
  build**: the twenty-in-the-lane count and the 830/676/686 overlapping samples are still
  there, and on top of them *"inPitLane disagreed with where a stopped car was standing
  on 72000 samples"*. The pair set did not empty, because it was never chosen by the flag.
- (c) Removing the `sittingOut` branch from `classificationTier`: **4 failures, all of them
  in the position section and none anywhere else** — *"the player was shown P20 of a 15-car
  segment (first at t=1s, on 959 samples)"* at Bahrain and Monaco, plus 4795 car-samples of
  a car that takes no part being classified above one that does. Every pit-lane check stays
  green, which is what makes the two halves separable.

### A driver who does nothing stops the whole session (issue #83)

> *"Monza, practice and qualifying: with the player sitting idle in the first garage, 0 of
> 20 cars leave the pit lane after fifteen minutes."*

Filed alongside #74 and #75 on the reasonable theory that all three were one placement
fault. **They are not, and the measurement that separates them is that #83 reproduces in
PRACTICE.** A practice session has no `participants` list, so nobody is `sittingOut` and
there is nothing parked in the lane at all — the fault cannot be about where absentees are
put. Confirmed directly: with the #74/#75 fix already in place and the lane holding exactly
the right number of cars, the deadlock was still **0 of 19 on Monza, Monaco and Bahrain, in
practice and in qualifying**. Two bugs, not three.

**What it actually is: the AI holding station on a car doing 0 m/s, in a corridor it cannot
steer out of.** `buildPerception` already refuses to make a stopped car the car in front —
the comment on that guard describes this exact deadlock, because it was written for the
Q1-casualty version of it. It could not reach this one, for two independent reasons:

- its lateral clause asks whether the stopped car is **on the racing surface**, and a car in
  the pit lane is 12–16m off the centreline; and
- the `stuckTimer` it is built on **is pinned at zero for every car in the lane**.
  `checkStranded` opens with `if (speedMs >= STRANDED_SPEED_MS || car.inPitLane ||
  car.finished) { car.stuckTimer = 0; return; }` — right, because a car standing in the pit
  lane is not a car to send the marshals to, and fatal to any predicate built on that timer.

The first attempted fix added `other.inPitLane` to the existing clause and **changed
nothing, because the timer never ran**. That is worth recording: it typechecked, it read
correctly, and it was dead.

And the guard that does exist is keyed on `sittingOut`, which is a car that has been
**taken out of the session**. A player reading the setup screen is a full entrant who is
simply not being driven. Measured on the build the issue was filed against: car 1 sat **3m
from its box with the brake at 0.18 and the throttle shut for the whole session**, holding
station on a car doing 0 m/s, with everybody behind it holding station on that.

**Why it is a deadlock and not a delay: the pit lane is single file by construction.**
`updatePitLane` applies the lateral as a *displacement every step*, so whatever a driver
steers is undone on the next step — there is nothing down there to go round anything with.
That is also why `blockCar`, the "steer round it" picture, deliberately does **not** take
the new test.

**The fix is two things and both are load-bearing.**

- **A stopped car in the lane is not the car in front.** Read off the speed directly rather
  than off `stuckTimer`. It also covers a car stationary in its box being serviced, which
  was a candidate for `ahead` — `inPitBox` is only skipped from the *collision* picture —
  and is stopped for two and a half seconds of every stop with a queue behind it. Being
  dropped from `ahead` is not being ignored: the collision picture still carries it, with
  the 2.7m corridor filter, so a car genuinely stopped in the fast lane is still braked for.
- **A car that never pulls away is parked in its box.** `CarEntry.pulledAwayFromBox` latches
  the first time a released car asks for throttle or gets moving, and until it does the car
  is held on the working lane — where its paint and its crew are — instead of the fast lane.

**Both halves were needed and the intermediate states say why.** Holding *every* stationary
car in its box, rather than latching, moves the deadlock instead of fixing it: the car
behind the idle one then sits in its own box with the idle car nine metres up the **same
working lane**, unable to accelerate because of it and unable to pull out because it is not
accelerating. That is why it is a latch.

**And the placement at the start of a session was deliberately left alone**, having been
changed and reverted. Putting all twenty cars in the working lane at t=0 is measurably
worse: pit boxes are spaced 11m apart **along the centreline** while sitting 4m outboard of
it, so on Monaco's curved lane the gap between two adjacent parked cars closes from
**2.24m to 2.00m against a 2.0m car width** and two of them touch. Reverting the placement
and keeping the two rules above fixes #83 with Monaco back at 2.24m and no overlaps. The
box-spacing defect is real and is now in §7.

**Measured, `probe:pitcrew`, fifteen minutes of session, three circuits × two session
kinds: 0 of 19 → 19 of 19, with 0 cars left in the lane and the idle player alone in its
box at 4.0m outboard.**

**Proved red twice, one per half.** Removing the stopped-car test: **0 of 19 on all six
rows**. Removing the park-in-its-box latch: **0 of 19 on all six rows**, with the player
back at −0.0m outboard, i.e. on the fast lane's centreline.

`probe:traffic` §1 is the check that could have been broken by the first half — an AI
driving into a car stopped in the pit lane — and it is unchanged: **closest approach 2.59m
at Silverstone, 5.48m at Monza and Spa, 6.20m at Monaco, no contact.**

**On the merged tree `probe:pitcrew` goes 18 failures → 6, and every one of the 6 is
already failing on `main`.** They are one pre-existing Monza group — three pit-entry
approaches taking a speeding penalty at 80.6 km/h against an 80 limit, and `waylong` and
`nobrake` never getting their stop on a later lap — and they arrived with the render/fuel
work that landed on `main` while this branch was in flight, not with this branch. The
twelve that go green are the six #83 rows and the six #74/#75 rows. Nothing on this branch
fails that does not also fail on `main`.

**One thing this got wrong first and it is worth keeping.** `pulledAwayFromBox` was
originally declared `false` and that is the wrong default: a car that starts the session on
track has never been in a box, so it was treated as sitting in one and driven down the
WORKING lane — past every garage — on its way in for a stop. It defaults `true` now and
only `placeGrid`'s pit-lane start clears it. The wrong default also happened to mask three
of `main`'s six pre-existing Monza failures, which is the more useful half of the lesson: a
change that makes a known failure disappear for no stated reason is a change to be
suspicious of, not pleased about.

- Out-lap track limits: deleting a lap that was never going to be timed.
- **Stewards** built from the Driving Standards Guidelines (2026-02-26 v01) and ISC
  Appendix L: racing room (one car's width), corner priority at the apex (front axle
  alongside the mirror / ahead at the apex), leaving the track and gaining an advantage,
  causing a collision. Give-the-position-back as a remedy. Penalties served in the box with
  the crew standing off, or added at the flag and re-sorting the classification.

### A missed pit box was unrecoverable, and the crew were twenty-one copies of one man (#24)

Three things were asked for and two landed. **The paddock was cut and is named as cut**, at
the bottom of this section and again in §7.

**First: `probe:pitcrew` was RED on `main` and it is not in `TESTING.md`'s list — the fifth
time that has happened here.** Issue #24 recorded **six** failures. Re-measured on merged
`main` at `0c39917` on 2026-08-04, before anything was touched: **two**, and the issue's own
quote attributed the speeding penalty to `waylong` when it belongs to `nobrake`.

```
* Monza / nobrake: the car never got its stop on a later lap. A missed box has to be
                   recoverable by coming round again.
* Monza / nobrake: pit lane speeding penalty — drive-through: Speeding in the pit lane (80.6 km/h)
```

Twelve of the eighteen "arriving at the box" rows that were failing when #24 was filed had
been fixed by intervening merges and nobody re-ran it. **§8's rule again: a number that is
known to drift must be re-run before it is quoted.**

**They are two independent defects that chain, and the chain is the gameplay bug.** Traced
step by step at Monza rather than reasoned about:

```
PENALTY at step 2315: Speeding in the pit lane (80.6 km/h)
   visit 1  |v|=80.56  vx=79.85  slip=7.63deg   limiter=true
worst in lane   |v|=86.86  vx=80.09  slip=22.76deg  limiter=true
visits=2  pitStops=0  pitRequested=false  penalties=drive-through/served
```

- **The limiter and race control were not measuring the same speed.** `VehiclePhysics` caps
  the car's LONGITUDINAL speed; `RaceControlManager` judged the MAGNITUDE of its velocity.
  With 22.8 degrees of sideslip those differ by 6.8 km/h, and the drive-through was issued
  with the car doing 79.85 km/h down a lane limited to 80. A pit lane speed limit is a limit
  on how fast you go down the pit lane — it is measured between two loops in the road — so
  race control now judges forward speed. `PitLimiter.ts` already stated the principle this
  restores: *"if the game presses the button, the game owes the driver an entry that is not
  an instant penalty."*
- **And the player's automatic limiter had half a km/h of margin where the AI had two and a
  half.** `PitLimiter.ts` opens by naming three pieces of the simulation that "have to agree
  about it exactly", and `VehiclePhysics` — the first one named — was the one that did not
  read the rule: it capped at the posted limit itself while `AIVehicleController` targeted
  `pitLimiterSetpointMs`, two km/h under. The physics cap is now the setpoint. **Nothing
  changes for the AI**, whose own target is already below the cap; it only gives the player
  the margin the AI always had. Measured in the probe's own table: `nobrake` past the box
  reads **78 km/h at Monza where it read 80**, and **58 at Monaco where it read 60**.
- **Then: serving a drive-through discharged the tyre stop the driver still owed.** This is
  the substantive one and it is reachable without ever overshooting anything. The pit-exit
  path cleared `pitRequested` on `served || car.pitTransitOnly`, and a pending drive-through
  forces `pitTransitOnly` on the NEXT visit whatever the driver came in for. So: pick up a
  penalty while a stop is called, come round again as the code's own comment promises you
  can, and the second visit is spent serving the penalty and then wipes the stop you never
  got — no tyres, no message, and on a two-stop strategy the two-compound disqualification
  that the same block of code exists to prevent. **A transit discharges the PENALTY, not the
  STOP.** The clause is now `served` alone; the player is told *"Penalty served — you are
  still due in for tyres"*; and the pit wall's latch is deliberately still not cleared,
  because the car still owes a stop.

**`probe:pitcrew` 2 → 0. And the break verification found a hole in the probe, which is the
more useful half of this.**

Each fix was reverted on its own with the other two left in place, and **two of the three
runs came back GREEN**:

| reverted, alone | `probe:pitcrew` | |
|---|---|---|
| the physics cap back to the posted limit | **FAIL 1** — `Monza / nobrake: pit lane speeding penalty — drive-through: Speeding in the pit lane (80.6 km/h)` | the speeding half, reproduced exactly |
| the magnitude test in `checkPitLaneSpeed` | **PASS** | the setpoint alone absorbs it: the car holds 78 and never reaches the 80.5 bar |
| the recovery clause (`served \|\| car.pitTransitOnly`) | **PASS** | **the defect is UNREACHABLE** — nothing in the approach sweep issues a penalty any more, so `pitTransitOnly` is never true |
| **all three** | **FAIL 8** | `main`'s own two exactly, plus the six the new staged section adds |

**Two things follow and both are §3.2.**

**The speeding half is belt and braces, and the probe only proves one of the two.** The
margin is what the measurement demands: reverting it puts the drive-through straight back.
The forward-speed change passes on its own here and is kept anyway, because the diagnostic
shows the two quantities diverging by **6.8 km/h in the lane** (vx 80.09 against `speedKph`
86.86) and no setpoint can bound a gap that is not a speed the limiter controls. That is
stated as a judgement rather than as a measurement, which is what it is.

**The recovery fix had no failing test at all**, and that is the more useful finding. It is
only reachable through a penalty, and the same branch that fixes the speeding removes the
penalty — so reverting it alone left the probe green while the defect was still in the code.
So `probe:pitcrew` gained a section that **stages** the state rather than hoping a scenario
wanders into it: a drive-through pushed onto the car directly, on a driver who has also
called for tyres, on three circuits, asserting that the transit discharges the penalty, that
the driver is still owed the stop, and that they get it on the next visit. Reverting the
recovery clause against that section goes red — **6 failures**, two on each of Bahrain, Monza and Monaco: *"serving the drive-through cleared the tyre stop the driver had asked for and not yet had"* and *"the car never got its stop after serving the penalty"*. **A probe that a broken feature
passes is worse than no probe, and this one was, until it was asked properly.**

**Second: "the people are like legos", and this time it was measured before it was
changed.** The previous pit-stop agent rebuilt the TORSO — three chamfered boxes became
oval sections with ball shoulders and a wrapped visor — and reported in its own words that
this did not answer the complaint: *"all 21 are an identical build in flat team colour"*,
with per-person variety and one-knee-down poses explicitly not done. §7 carried a note
saying the line **may** already be stale and that **nobody had measured it**. It is measured
now.

`scripts/lib/crewGeom.ts` composes the same three things `PitCrew.update` composes every
frame — `crewPartGeometries`, `writeCrewMatrices`, `crewPartColours` — into the triangle
soup one figure puts on screen, and measures **that and nothing else**. It is not allowed to
ask the rig: comparing `CrewBuild` records would be asking the randomiser whether it is
random, which is the trap that took `probe:myteam` invariant 7 and `audit:livery`'s control
shot, and which #22 avoided in the 2D path by parsing the drawn polygons back out of the
markup.

**What a crew figure WAS, off its own triangles** (`CREW_LEGACY=1 npm run probe:pitcrew`,
which feeds all twenty-one the stock build and zeroes the two new pose fields — that
combination *is* the shipped figure):

| | shipped | now |
|---|---|---|
| distinct figures on screen | **1 of 21** | **21 of 21** |
| stature, standing | 1.66–1.66m, **spread 0.0cm** | 1.56–1.74m, **spread 17.7cm** |
| drawn surface per figure | 3.06–3.06 m², **ratio 1.00** | 2.58–3.51 m², **ratio 1.36** |
| down on one knee, `ready` | **0 of 21** | **21 of 21** (11 left, 10 right) |
| down on one knee, `gun` | **0 of 21** | **21 of 21** (11 left, 10 right) |
| left/right disagreement, `ready` | 0.060m | 0.513m |
| left/right disagreement, `stand` | 0.009m | 0.139m |
| chromaticities per figure | **1** (median) | 1–3 (median 2) |
| distinct colour layouts across the crew | **1** | **16** |

**11 anatomy checks fail on the shipped figure and 0 fail now.**

**Why "1 chromaticity" is the whole of the flat-colour complaint.** `vertexColors`
multiplies the baked per-vertex weight by the per-instance colour, and `PitCrew` wrote
`car.team.colour` into all 189 instance slots. A weight can only ever make a hue darker or
lighter, so five weights of one colour are five brightnesses of ONE hue — the boots, the
gloves and the visor were the team's colour too. That is a silhouette, not a kit. The
instance colour is now written **per part per person**, which is the same loop at the same
frequency with a different value in it.

**Three things carry a person, and none of them cost anything:**
- **stature and girth ride in the per-part instance MATRIX**, which was already written
  every frame. Stature scales the SKELETON, so a taller person's shoulders are further
  apart and their hands reach further; girth is a scale in each part's OWN frame, so it
  composes as T·R·S and cannot shear a limb.
- **kit rides in the per-part instance COLOUR**, already written once per team.
- **the kneeling side is one number in the pose.**

The one added cost is a **sixth instanced mesh**: the helmet came out of the torso, because
the torso's instance scale is how a heavier person is drawn and with the helmet inside it a
heavier person also got a bigger head — twelve per cent of a head is visible across a pit
lane. Nine draw calls for the whole working crew, up from eight.

**The kneel is SOLVED, and the first attempt at it failed in a way worth keeping.** A
posture asks for a magnitude (`kneel`), the person supplies the side, and `poseCrew` puts
the knee on the ground: the thigh's angle follows from `cos(hipPitch) = (hipY − kneeY) /
thigh` and the shin then runs back along the floor. The first version left the hips where
they were and asked the thigh to reach — `ready` sits with its hips 0.65m up and a thigh is
0.44m long, so the solver clamped on all twenty-one and left every knee 10cm in the air.
**The hips come down to the knee, not the other way round**; the support leg is then
re-solved so its foot is still flat on the ground.

**The measurement took two wrong instruments before it took a right one, and both are
recorded in the source.** Looking for the forward-most low point per side assumed the knee
is the front of a bent leg — true, except that a kneeling shin points BACKWARD. Mean leg
height then failed for a subtler reason: a folded leg and a standing leg have almost the
same mean height (0.238m against 0.248m) and merely have it in different places. What a
viewer actually sees is that one shin is lying along the floor pointing behind the figure,
which is a fore-aft measurement at ankle height and nothing else.

**Both figure paths are asserted to be the same person.** `CrewFigure`'s opening note has
always claimed *"a change to the proportions changes both, which is the whole point"* about
the merged (paddock) and instanced (pit lane) builds, and nothing checked it. The probe
builds one (posture, build) both ways and compares height, surface, asymmetry and colour
layout: **worst difference 0.0000**.

**Third: the paddock was CUT.** #24's third part — the garages having team-coloured kerbs
and pier faces and nothing more — is not done, and it is not started. The one thing it got
for free is that `Paddock.crewGeometry` now scatters the PERSON as well as the pose, so the
mechanics in the bays and the engineers on the pit wall are no longer one body at ten
slightly different angles. Everything else about the paddock is in §7, unchanged.

### A car stopped on the racing line — the worst bug in the simulation (#28)
`RaceEngine.checkBeached` was the **only** thing in the engine that ever cleared a
stationary car, and it was gated on `Math.abs(lateral) > halfWidth + 2` — the car had to
be **off** the road. A car stopped **on** the road was never retired, never recovered, and
raised no flag naming it. It stood there for the rest of the race, and the AI queued behind
it rather than passing it. `probe:blockage`, one car pinned to the racing line 90s into a
race, watched for 240s against a same-seed control:

| | field laps vs control | still moving at the end |
|---|---|---|
| Monza before | 14 / 42 (33%) | 0 of 16 |
| Monza after | 39 / 42 (**93%**) | **19 of 19** |
| Spa before | 23 / 35 (66%) | 9 of 17 |
| Spa after | 30 / 38 (**79%**) | **19 of 19** |
| Monaco before | 10 / 41 (24%) | 0 of 20 |
| Monaco after | 39 / 41 (**95%**) | **19 of 19** |

**Spa is why this needed three circuits.** Before the fix Spa recovered about half the
field where Monza and Monaco recovered nobody, so a single-circuit check at Spa would have
read as "mostly fine".

The fix is three things, all in the engine:
- `checkStranded` runs one stationary timer wherever the car is standing and applies the
  deadline the site earns — 12s on the racing surface, where the car is "wholly or partly
  blocking the track" (ISC Appendix H Art. 2.5.5b; Art. 26.1b / B1.8.4b), and the existing
  9s in the run-off. `RecoveryOperation` then plans the job from where the car is, which
  for a car on the road neutralises the race until the marshals are done.
- `updateIncidentFlags` finally does what its own comment always claimed — a yellow for a
  car "off the racing surface and slow, **or stationary on it**". The second half had never
  been written. A car on the road now gets **double** waved yellows, a message naming it,
  and counts toward `activeIncidents`, which is what deploys the VSC (Art. 56.1a / B5.12).
- The AI gets a third spatial picture (`AIPerception.blockage`) and an `AVOID` state. A
  stopped car is dropped from `ahead`/`behind` for exactly the reason `sittingOut` is:
  three separate mechanisms were holding station on it, including the neutralisation
  queue-gap rule, so **a field slowed down because somebody stopped then formed up behind
  the car that stopped, at zero.**

**The probe has a second mode because the first one could not tell.** With the AI's
avoidance deleted entirely and only the retirement left, the staged runs still read 93% /
91% / 95% — race control took the car away after twelve seconds and the field never had to
deal with it. The `[held]` mode holds the stationary clock between the "cars behind can see
it" and "race control acts" thresholds, which takes race control out and leaves the drivers
alone with the obstacle, and measures cars a minute past it: **Monza 3.3 with the avoidance
against 2.0 without, Monaco 3.3 against 0.0.** Spa does not discriminate — a car standing
in the braking zone for La Source is collected within seconds — and the probe says so
rather than quoting a rate off a four-second sample.

Side effects, all measured and all in the right direction. `probe:traffic` census over
eleven circuits, five laps, twenty cars: contacts **0.185 → 0.113 per car-lap** (COTA
1.21 → 0.24, Spa 0.62 → 0.53), at a cost of 8% of the overtakes (3040 → 2800).
`probe:attrition` five-lap survivors: **Spa 16.0 → 18.3**, Suzuka 18.7 → 19.3, the rest
20.0/20 unchanged — **and the Suzuka figure is stale: it measures 18.3 on merged `main` at
`8cde5ae` (2026-08-03), not 19.3.** Checked by A/B because the `race-lifecycle-fixes` branch
looked like it might have moved it; the whole table is **byte-identical on `main` and on that
branch** (20.0 / 18.3 / 20.0 / 20.0 / 18.3), so something between #28 and now took Suzuka down
a point and nobody re-ran it — and the new `STOPPED` column reads **0.0 on all five circuits**, so the
twelve-second timeout retires nobody in ordinary racing. And `probe:hudtext`, failing since
#5, now passes — see the corrected record in §4.

**What this did NOT fix, and it is #26.** At full distance (`probe:racelog`, 52 laps,
Silverstone, F3, P18, medium, 2 seeds) beaching fell **8.50 → 5.50 retirements a race** and
contacts **29.0 → 26.5**, but total retirements went **12.50 → 20.00**, because 10.50 a race
are now classified `Stopped on track`. Every one of them was measured happening **under a
VSC, late in the race, with clear road ahead** — they are the pre-existing neutralised-
limiter stall in §7, which this work found and localised but did not cause and did not fix.
**#26 stays open**, and its stated mechanism ("spinning off slowly and getting stuck") is
now disproved: at full distance the dominant mode is cars stopping dead behind a
neutralisation on an empty track.

**And that localisation was wrong too. The cars were running out of fuel — issue #10.**
See the section below.

### The standstill was an empty fuel tank, not the neutralised limiter (#10, #26)

Two issues in a row localised this to the wrong subsystem, and the correction is worth as
much as the fix. #26 said the field was "spinning off slowly and getting stuck"; #28
disproved that and said the cause was "in the neutralised limiter, not in recovery"; both
were reasoning from *where the cars stopped* rather than from *why they stopped*. The
instrumented trace settles it in one line — the state of a car doing 0.05 m/s under a VSC
at the #26 configuration:

```
vsc ai=FOLLOW thr=0.20 brk=0.00 gear=1 rpm=4000 trac=0.20
gripF=0.807 gripR=0.807 wearF=0.99 corner=29.3 line=39.9 cap=50 scale=0.50
```

The tyres are at 0.807 grip and 0.99 wear, the car's own cornering limit is 29.3 m/s, the
neutralised limit is asking for about 20 m/s, **the brake is at zero and the driver has the
throttle open.** Nothing is braking the car. `VehiclePhysics.step` makes no drive force at
all below 0.01 L of fuel, and an empty tank reproduces the trace on the bench: 20% throttle
from 3 m/s in first gear decays to 0.76 m/s in eight seconds and keeps going.

**Two defects, either of which alone would have been survivable.**

- **`peakFuelBurnLps` was 0.048 L/s, which is 129.6 kg/h against the 100 kg/h of FIA
  Technical Regulations Art. 5.1.4** — a power unit that could not be homologated, running
  a flow limiter that does not exist. The thermodynamics say the same thing: 0.02778 kg/s
  of fuel at ~42 MJ/kg is 1167 kW in against `icePowerW`'s 560 kW out, i.e. 48% thermal
  efficiency, which is what a modern F1 hybrid is quoted at; at 0.048 the same arithmetic
  gives 37%, which is a road car. The constant is read in exactly one place — the `burn`
  line — and never in the force or power path, so this cost nothing in performance and
  everything in reliability.
- **The tank was filled per KILOMETRE and is emptied per SECOND.** `raceLaps × lengthKm ×
  0.33 + 4` agrees with a per-second burn at exactly one lap time and the field does not
  run it: the AI is 1.4–1.6× the solved reference lap (§7's oldest open item) and a
  neutralisation adds seconds without adding metres. It also used the CHAMPIONSHIP distance
  whatever the session was, so a five-lap harness race started with a full Grand Prix of
  fuel — about eighty kilos of ballast on a car whose lap time the same harness measured.

**Measured by the rewritten `probe:neutral`, full distance, F3, medium, on `main` and after:**

| | Silverstone 52 laps | Monza 53 laps |
|---|---|---|
| fuel loaded | 105.1 → **131.0 L** | 105.3 → **123.5 L** |
| burnt | 2.85 → **2.16 L/lap** | 2.63 → **2.05 L/lap** |
| **tanks emptied** | **14 → 0** | **9 → 0** |
| **retired** | **20 of 20 → 11** | **20 of 20 → 13** |
| stalled under a neutralisation, clear road | 12 → **0** | 8 → **0** |
| car-seconds under 2.5 m/s, clear road, neutralised | 119 → **1** | 86 → **3** |
| car-seconds stationary, clear road, neutralised | 67 → **0** | 46 → **0** |

Mean a race across both: crawl **103 → 2** car-seconds, stationary **56 → 0**, stall
retirements **10.00 → 0.00**, tanks emptied **11.50 → 0.00**.

**Twenty of twenty cars retired from a full-distance race, at two circuits, and the
simulation called it `Stopped on track`.** That is issue #26's 10.5 retirements a race, and
it is why full-distance retirement counts have not been measuring attrition since #28
landed.

What landed:
- **`src/physics/FuelPlan.ts`** — the third member of the `PitLimiter` / `NeutralisedLimiter`
  family, and here for the same reason both of those are: several parts of the simulation
  have to agree about a limit the car is under. It owns the race fuel load, derived from the
  race's expected DURATION and the burn model rather than from a litres-per-kilometre
  constant, and `fuelPaceScale` — lift and coast, which is the single most common
  instruction on a team radio and which this codebase **already broadcast** (`RaceEngineer`
  files a `fuel` note when the margin goes negative) with nothing at all listening to it.
  The scale is linear in the shortfall because that is the burn model's own arithmetic: a
  lap at fraction `k` of pace takes `1/k` as long at a throttle that falls as `k²`, so the
  litres per lap fall as `k`.
- **An empty tank is retired as `Out of fuel`**, not `Stopped on track`. `probe:attrition`'s
  own classifier files it under MECH, which is correct. A retirement the simulation cannot
  name is a retirement somebody will mis-attribute, and this one was mis-attributed twice.
- **A floor in `NeutralisedLimiter`**, and it is honestly a guard rather than the fix: a
  neutralisation is a speed LIMIT and both articles are minimum TIMES (Art. 55.7 and 56.5 /
  B5.13.2b and B5.12.2b), so nothing in them can bring a car to rest. `scale` multiplies the
  car's own live grip-limited speed, so a car whose grip collapsed would be neutralised
  twice and could pass under `STRANDED_SPEED_MS`. Nothing was measured doing that; nothing
  should be able to.

**`probe:neutral` was rewritten because it could not report a failure.** §4 recorded it as
"40+ minutes of compute that cannot report a failure" and that was exact — it printed a
table and exited 0 whatever the table said. It now runs at FULL DISTANCE, which is not an
optimisation but the whole point: the old fuel load used the championship distance whatever
the session was, so **every probe in this repository that runs five or fourteen laps was
structurally incapable of seeing this**, and `probe:racelog` at full distance — the one that
could — read it as thirteen beachings and a path-tracking failure.

### The safety car is drawn from an interpolated pose (#54, second half)

`Renderer.syncSafetyCar` read `sc.s`/`sc.lateral` — raw 120Hz solver state — and **all three
of its drawn axes hang off that pair**, X and Z through `toWorld` and Y through
`bankedCarGroundY`. So the one vehicle everybody is looking at under a neutralisation was a
staircase while the twenty cars around it were smooth. #54 could not reach it because
`SafetyCar` is race-side code and listed it in §7; this is that entry closed.

`SafetyCar` now carries `prevS`/`prevLateral`/`renderS`/`renderLateral`, written in
`advance()` on the same step the plan pose is, and `updateSafetyCarPose` in
**`src/render/RenderPose.ts`** — the same module and the same rule the racing cars use —
fills the render pair. Measured by `probe:neutral`'s new third section, the real `SafetyCar`
on the real spline at 50 and 85 fps, worst per-frame second difference of its DRAWN height,
stepped → interpolated: **Spa 55.7mm → 3.8mm, COTA 44.9 → 2.4, Monaco 36.7 → 3.1, Red Bull
Ring 22.1 → 0.8, Interlagos 18.6 → 1.0, Zandvoort 11.9 → 1.1, Suzuka 8.0 → 0.4**, against
the same 20mm bound `probe:framerate` derives from the 3.00m node spacing. Bahrain, Jeddah,
Silverstone and Monza were already inside the bound stepped and stay inside it — they are
the flat ones, exactly as #54 found for the cars.

### AI
- `alongsideLeft`/`alongsideRight` were computed every step and **read by nothing.**
  Following distance was in *seconds* — at 80m/s a 0.6s preference is 48m and the car needs
  **107m** to stop, so the preference was satisfied all the way into the accident.
- **Contacts 1.263 → 0.130 per car-lap (−90%), and lap times got faster** (mean lap/reference
  1.597 → 1.433, retirements 4.47 → 2.33). Cars were losing more time being knocked about
  than avoidance costs them.
- Honest cost: overtakes roughly halved (632 → 293), though position changes rose 60 → 106.
- The AI pitted early not from worn tyres (0.965 of life) but from a **cheap stop under the
  safety car** — a test asking only `lapsOnSet > 6`.

### Weather
- Real water field over track nodes, per-car per-step surface state, the **fast line moving
  off the dry groove** (rubber under water is slick; the line dries first). Aquaplaning from
  Horne & Dreher NASA TN D-2056. Crossover measured two independent ways, agreeing to 0.008.
- Found a pre-existing bug driving **track temperature to −178°C** (`tempTarget` defined
  relative to the value being updated).

### The wet line was solved, drawn into the data, and pointed the wrong way (#42)

**The headline above was carried on a number that was zero, for two months, and this file
said so and nobody followed the sentence to its end.** §7 recorded `probe:weather`'s two
failures — *"on a soaked track the rubbered line measures grip 0.830 against 0.830 beside
it"* — as a known-failing pair. It is a suspiciously exact tie, and it was: **one value
being used for both sides of the comparison.**

**The mechanism, in one sentence.** `TrackSpline.solveWetLine` derives the wet line by
shifting the dry line away from the apex, and it took the direction from
`lineCurvature`'s sign under a comment asserting that `k > 0` is a left-hand turn —
but `signedCurvature` is `v1 × v2` in the (x, z) basis whose normal points to the
driver's LEFT, and in that pair a left-hander gives a NEGATIVE cross product, so
`k > 0` is a RIGHT-hander and the shift drove the wet line **into** the apex, deeper
into the rubber and straight into the corridor clamp.

Everything downstream then followed correctly from a wet line that was in the wrong
place. `TrackSurface.onLineFraction` measures how much of the rubbered groove a lateral
offset is on, and it read **1.000 at the wet line at the tightest corner of ten of the
eleven circuits** — so `waterAt` returned the ON-LINE water for the off-line sample and
`surfaceGripAt` multiplied it by the ON-LINE rubber. Both sides of the comparison were
the same point on the road.

**Measured on all eleven circuits, before and after, at each circuit's tightest corner:**

| | before | after |
|---|---|---|
| wet line moves | **toward the apex on all 11** | away from it on all 11 |
| how far it gets | 0.04m (Monaco) – 1.74m (Monza) | **2.47 – 2.65m**, the full `WET_LINE_SHIFT_M` |
| sitting exactly on the corridor clamp `±limit` | **9 of 11** | 0 of 11 |
| `onLineFraction` at the wet line | **1.000 on 10 of 11** (Monza 0.527) | **0.000 on all 11** |
| corner nodes where the wet line escapes the groove | 2–34% | 39–69% |
| calendar mean `lineAvoidance` at 0.95 soak | **0.0714** | **0.1610** |

And at Spa's tightest corner, which is what `probe:weather` §5 prints:

| water | grip on line | grip off line, before | grip off line, after | avoidance, before → after |
|---|---|---|---|---|
| 0.2 | 0.9661 | 0.9661 | **1.0000** | 0.000 → 0.171 |
| 0.6 | 0.8982 | 0.8982 | **1.0000** | 0.000 → 0.514 |
| 1.0 | 0.8303 | 0.8303 | **1.0000** | 0.000 → 0.857 |

Drying, seven minutes in: the off-line water was reported as **0.000** because it was
the line's own water being read; it is **0.401** now, and a car on mediums measures
**1.0000 on the line against 0.7787 beside it**, which is the second failing assertion
and the claim that makes the crossover to slicks a commitment.

**The fix is one sign** — `const dir = k > 0 ? -1 : k < 0 ? 1 : 0` in
`TrackSpline.solveWetLine` — plus the comment that had been asserting the opposite.
`TrackSpline` is not this branch's file (it is held for #37/#66/#86) and the diff is
confined to that one function, because there is no way to fix this from `Weather.ts`:
`TrackSurface` measures distance from `lineOffset` correctly and the water field is
correct; only the destination was wrong.

**How much of a race this changes, and the answer is NONE OF IT, for a reason that is
the larger finding.** The obvious next question was whether the wet line mattered to the
races `probe:racelog` and `probe:stewards` judge. Stepping a standalone `Weather` at 1 Hz
said yes, loudly — Silverstone seed 20260729 reaching 0.768 line water and 90% of the
race damp. **Then the fixed and unfixed `probe:racelog` full-distance runs came back
BYTE-IDENTICAL**, which cannot happen if the AI is steering to a different line, and
`probe:stewards` came back byte-identical too. Instrumenting the real `RaceEngine` settled
it: **peak line wetness 0.0000, 0.0% of steps damp, peak `lineAvoidance` offered to any
car 0.0000, on both seeds.** The standalone reading was an artefact of the step size, and
chasing that discrepancy is what found the item at the top of §7: **at `PHYSICS_DT` it
never rains, on any seed, at any circuit.**

So the honest scope of this fix is: **the model is now correct and the feature is now
reachable, and nothing in a race changes today because the sky never opens.** The two are
one piece of work and this branch did the half it was asked for. When the rain floor is
fixed, this is what stops the whole field being pinned to a strip of road with 17% less
grip and no alternative — which is the state it would have arrived in.

**What DOES work today, and it is the path the player and every screenshot uses:**
`?wet=0.8` in `main.ts` and `Weather.forceRain` in the probes both set the road wet
directly, and everything downstream of that — spray, the water field, the crossover, the
pit wall's call, and now the wet line — is live and measured.

**Proved it goes red.** With the sign put back and nothing else changed, `probe:weather`
exits 1 with **24 failures**: the two original ones, **and** the twenty-two new assertions
in §5b, which name the direction rather than the symptom — all eleven circuits print
`APEX`, ten of them `onLine(wet) = 1.000`, Monza 0.527.

**Two probe defects found on the way, both of the "a probe a broken feature passes" kind
(§3.2), and both fixed by adding rather than by relaxing — no threshold in this probe was
touched.**
- **§5 measured the symptom at one circuit.** It said 0.830 against 0.830 and named
  neither the direction nor the other ten circuits. **§5b is new**: it asserts, at every
  circuit's tightest corner, that the wet line is on the far side of the dry line **from
  the apex** — read off the dry line's own offset, so it does not depend on the curvature
  sign convention that caused the bug — and that `onLineFraction` there is ~0.
- **§6 passed a feature that was doing nothing, and the replacement for it was BUILT,
  MEASURED AND REMOVED.** §6 reads `|lateral − dryLine|`: 1.048m dry against 1.527m
  soaked, comfortably over its bar, on a build whose calendar mean `lineAvoidance` was
  0.0714 and whose two grip numbers were identical at ten of eleven tightest corners. A
  soaked car simply **tracks worse**, and sliding off the line and aiming off the line are
  the same number once an absolute value has been taken.
  The obvious fix — bucket the samples by track node and take the **paired signed** move,
  the same corners in both arms, projected onto the direction the wet line lies in — was
  written, run on both builds, and reads **+1.077m broken against −0.660m fixed.** Exactly
  backwards. The confound: a soaked field is much slower, and a slow car takes a **tighter**
  line than the dry racing line, which uses the whole corridor — the field sits about
  **0.7–1.1m nearer the apex when soaked** whatever the wet line is doing, and that swamps
  the shift the avoidance model produces. A measurement that ranks a broken build above a
  working one is worse than no measurement, so it was deleted rather than shipped, and the
  reasoning is recorded in `probeWeather.ts` above `runFor` so nobody rebuilds it.
  **§5b is the guard, and it is a better one:** it asserts the geometry directly and goes
  red in twenty-two places on the broken build.
  **What that confound also says, and it is an open item rather than a fixed one:** the
  wet-line move the AI actually makes is smaller than the effect of it simply going slower.
  §7.

### It had never rained, and the schedule underneath the bug was a 100% calendar (#97)

**The headline is that this game had never simulated a wet race**, on any seed, at any
circuit, in any session, since the weather model was written — and every probe was green,
because every probe reached the road through `Weather.forceRain`, which assigns `rainRate`
directly and skips the ramp. PROJECT.md §3.2 in its purest form: not a probe that would pass
a broken feature, an entire suite built on a bypass around the one path a player is ever on.

**The mechanism, in one line.** `Weather.update` damped `rainRate` toward its target and
then snapped anything under 0.01 to zero — *unconditionally*. `damp` is
`current + (target − current)·(1 − exp(−rate·dt))`, and from a dry sky at `PHYSICS_DT` one
step moves `rainRate` by at most **0.00024**. The floor put it straight back. Every step.
Forever. The fix is `&& this.targetRain < RAIN_FLOOR`: the floor exists so a *dying* drizzle
snaps to dry rather than asymptoting, and gating it on the target says exactly that and
nothing more.

**THE SECOND HALF IS WHY #42 LEFT IT, AND IT IS WORSE THAN THE ISSUE SAYS.** Fixing the
floor and leaving the schedule alone was measured on the real `Weather` at the real
`PHYSICS_DT`, 11 circuits × 60 seeds × 90 minutes:

| | sessions reaching damp or worse | of |
|---|---|---|
| `main`, as shipped | **0** | 660 |
| floor fixed, schedule untouched | **650 (98.5%)** | 660 |
| floor fixed, schedule calibrated | **98 (14.85%)** | 660 |

Jeddah, whose `rainChance` is **0.01**, came out at 97.5% in the middle row. The issue's 78%
figure was taken at 1 Hz, where the floor still catches about half the events on their way up
and therefore *flatters* the schedule. The cause is compounding: `rollNextIntensity` re-rolled
a **flat 0.35** every time an event landed, events land every 210–900s, and a 90-minute
session gets about ten independent rolls — `1 − 0.65^9.7 = 99.4%` — with the circuit consulted
exactly once, in the constructor, and never again.

**THE CALENDAR IT IS CALIBRATED TO, AND THE SOURCE.** A Grand Prix is wet about **one weekend
in seven**. Counted off the published F1 race classifications for 2022–2024, 68 races, the
ones in which any car ran a wet-weather tyre during the race itself are Monaco, Singapore and
Japan in 2022; Monaco and the Netherlands in 2023; Canada, Great Britain and Brazil in 2024 —
eight or nine of 68, 12–13%, and about 17% if "materially affected by rain" is the test
instead. So the honest figure is a **band, one race in six to one race in eight**, and the
model is fitted to the middle of it rather than to a false precision. The regulations' own
"wet race" (2026 Sporting Regs Art. B7.2.1 / 2025 Art. 41.1) is a Race Director's declaration
about the START of a race and is deliberately *not* what is counted.

**Both rolls are the circuit's own climate now**, scaled by two constants fitted together:
`rainChance × RAIN_ONSET_SCALE` once in the constructor, and `rainChance × RAIN_ARRIVAL_SCALE`
per scheduled event — so a long session is likelier to see rain than a short one, which is
why a wet Sunday can follow a dry Saturday. `def.rainChance` is the figure the game already
shows the player as **"Rain risk"** on the briefing and the strategy screen, so using anything
else would have put the number on screen at odds with the sky. **Neither change alters the
number or the order of draws taken from `rng`** — both were already single `chance()` calls in
those two places — so the stream stays aligned with itself.

**The calendar it produces**, 11 × 200 seeds = 2,200 sessions, **14.55%, one race in 6.9**:

| | | | |
|---|---|---|---|
| Jeddah 1.0% | Bahrain 0.5% | Monaco 9.5% | Monza 11.0% |
| COTA 11.5% | Silverstone 17.5% | Red Bull Ring 19.5% | Zandvoort 20.0% |
| Spa 21.5% | Suzuka 24.0% | Interlagos 24.0% | |

Roughly 55–60% of the wet sessions are raining when they start; the rest arrive.

**`probe:weather` §3c was the section that printed the diagnosis every run and asserted
nothing. It asserts now, in four directions**, and none of it touches `forceRain`:

- **REACHABLE** — the calendar's wet rate is not zero. This is #97 itself.
- **CALIBRATED** — it is between 1 in 8 and 1 in 6. The band is the *target*, not a ring
  drawn round the output.
- **STEP-FREE** — the answer at `PHYSICS_DT` equals the answer at 1 Hz. **This is the
  invariant #97 actually violated**, and the assertion that would have caught it the day it
  was written: a weather model whose calendar depends on the integrator's step size is wrong
  however plausible either number looks. Measured today: 98 and 98 of 660, exactly.
- **CLIMATE** — the desert circuits stay dry (0.0%) and the wet ones are wet (23.0%). A
  calendar mean cannot see a flat 0.35; this can.

**Proved red both ways.** Restoring the unconditional floor: exit 1, four failures, `0 of 660
sessions reached even damp`, and the step-free assertion reads `54 of 660 at 1Hz and 0 at
PHYSICS_DT`. Restoring the flat schedule with the floor fixed: exit 1, three failures,
`98.5% of sessions wet against a target of 12.5–16.7%` and `Bahrain and Jeddah run 97.5% of
sessions wet on a rainChance of 0.01–0.02`.

**The sweep runs `Weather` without a `TrackSpline`**, which is a cost decision with a
measurement behind it: the sky is independent of the track, `TrackSurface` already carries a
documented single-node path, and integrating two thousand nodes at 5 Hz is about fifty times
the cost of the sky. With the spline the sweep is ~20 minutes; without it, ~25 seconds. Over
the whole calendar at 40 seeds the wet rate is the **same 69 of 440 either way**, and Spa is
re-run *with* its real spline on every run so the equivalence is asserted rather than
remembered (18 of 60 against 18 of 60).

#### The re-baseline — every seeded number that moved, measured both ways on this tree

`src/race/Weather.ts` was swapped between `main`'s copy and this one and **nothing else
changed**, so every difference below is the rain and only the rain. Both arms ran on the same
machine within two hours of each other.

| probe | `main` | with rain | |
|---|---|---|---|
| `probe:racesweep` | **11 / 55** fail, mean lap/ref **1.3284** | **11 / 55**, mean **1.3327** | the eleven failing races are the *same eleven*, byte-identical messages |
| …mean finishers | 19.38 | 19.36 | |
| …mean retirements | 0.62 | 0.64 | |
| …mean overtakes | 261.51 | 262.15 | |
| …mean off-track | 39.89 | 40.24 | |
| …mean pit stops | 26.60 | 26.69 | |
| …mean spread | 30.98 | 31.29 | |
| `validate:race` | **2** fail (`monaco 150%`, `cota 145%`) | **2**, identical | 9 of the 11 circuit rows are byte-identical |
| `probe:racelog` quarter | **PASS** | **1 FAIL** — 15.63 contacts a race against a bar of 12.0, was 8.63 | see below |
| `probe:attrition` | PASS | PASS | Spa survivors 17.0 → 16.7 of 20 |
| `probe:strategy` | PASS | PASS | byte-identical — the Silverstone race it is calibrated on stays dry |
| `probe:framerate` | PASS, 3548 jump frames | PASS, **3548**, byte-identical | its own seed-54 race does not rain |
| `probe:weather` | PASS | PASS | §3c 0 of 660 → 98 of 660 |

**Only two circuits move anywhere, and they are the right two.** Checked directly rather than
inferred: at the seed those harnesses use, `Spa` reaches **0.796** peak water and `Interlagos`
**0.792**, both raining from the start; Monza and Silverstone at the same seed stay at
**0.000**. Spa's `rainChance` is 0.42 and Interlagos's 0.45 — the two wettest circuits on the
calendar. In `probe:racesweep` that is **2 of 55 races**, because the sweep runs five seeds
across eleven circuits and `Weather` seeds its Rng from the session seed alone, so a seed that
rains is the *same* seed at every circuit and only the wet circuits clear their own threshold.

#### And the thing the re-baseline found, which is bigger than the re-baseline

**A wet race is currently a bloodbath, and nothing in this project could have known that
because no race had ever been wet.** `probe:racelog`'s quarter-distance set is eight races; one
of them — **Spa, seed 20260729, eleven laps** — is now wet, and it alone takes the probe red:

| that one race | dry | wet |
|---|---|---|
| cars retired | **0** | **6 of 20** |
| car-to-car contacts | **3** | **59** |
| safety car / VSC periods | **0** | **5** |
| the player | finished P13 | **OUT, beached in the gravel, 4 contacts** |

The eight-race mean goes 8.63 → **15.63** contacts against a bar of 12.0, and 1.00 → 1.75
retirements against a bar of 3.0. **One race in eight does that.** This is the cost of making
rain reachable and it is reported rather than hidden: the wet grip model, the AI's wet pace and
the wet line are all live now for the first time, and the field cannot drive on them. It is
`src/ai/` and the tyre model, both held elsewhere, and **nobody is on it.** See §7.

### The crash and penalty rate, as the player feels it (#12)

*"there are too many accidents happened and way too many penalties being given out...
real f1 drivers don't crash that much they are a lot more careful but very competitive."*

Measured the way the issue asks for — **not** as a field average and **not** at the
harness's calibration difficulty, but one full-distance race at the configuration a new
player is actually given: **52 laps, Silverstone, F3, P18 on the grid, AI on medium, two
seeds.** `probe:racelog` at `RACELOG_LAPS=full`.

**The three player-side columns were already being computed and printed in the per-race
line, and nothing judged them.** That is the shape of half the defects in this project's
history, so they are asserted now, and **both bars are DERIVED from the field bars that
were already there rather than chosen**: a contact has two cars in it, so
`MAX_CONTACTS_PER_RACE` spread evenly over twenty cars is 2 × 12 / 20 = **1.20 a car**; and
`MAX_PENALISED_CARS_PER_RACE` of twenty carrying a badge is a 4/20 = **20%** chance that the
one carrying it is yours. If the field is inside its bound and one car in it is not, the
contacts and the badges are landing on one car — which is the report, and which no field
average can show.

| what the player sees, per race | measured | bar | |
|---|---|---|---|
| contacts they were in | **1.50** | 1.20 | **over** |
| penalties against them | **0.00** | — | |
| races they finish carrying a badge | **0%** | 20% | inside |
| races they retire from | **50%** | — | #26 |
| **safety car / VSC deployments** | **7.00** | — | **see below** |
| **share of the race neutralised** | **35.2%** | — | **see below** |

**The penalty half of #12 is answered, and the answer is that it is not too high.** Across
the whole field the race produces **3.00 penalties on 3.00 of twenty cars**, which is the
sport's own 1–3, and **every one of them came from the stewards' bench**: zero from track
limits, zero from the pit lane, zero from the safety-car delta, zero from the tyre rule.
The ladder that produced the 128-a-race Monza flood issues nothing at all now —
**2.0 sanctionable excursions a race, 0.002 a car-lap against a 0.075 bar, thirty-seven
times inside it.** And the driven car took **no penalty in either race**. Whatever the
player saw, it is not being reproduced at the configuration they play, and the honest
reading is that #16's safety-car delta fix and #2's ladder work already closed it.

**The crash half is real but small, and it is not a driving-standards problem.** 1.50
contacts a race against a 1.20 share is 25% over, on two races; the field number it comes
out of is **22.50 contacts a race against a bar of 12**, which is #26's second failing bar
and is being worked separately. None of them are on the opening lap (**0.00 of 22.50**) —
they are spread round the lap, worst at Woodcote (4.0) and Copse (3.5) — and the retirement
table underneath is **7.00 beached, 2.00 accident, 2.00 accident damage**. A field that
beaches seven times a race and touches each other twenty-two times is not a stewarding
problem and nothing in `Stewards.ts` or `DrivingStandards.ts` reaches it.

**What actually dominates the player's afternoon is neither, and nothing had ever counted
it: SEVEN safety-car or VSC deployments in one Grand Prix, and 35.2% of the race
neutralised.** A third of the race spent in a queue. Real Formula One averages well under
one safety car a race. It is downstream of the 11.50 retirements — every recovery is a
neutralisation — so it closes when #26 does, but it is very likely the thing the report was
actually describing, and it is now a column in `probe:racelog` instead of a thing nobody
measured.

### The pit wall and the pit request — one latch, two bugs (issue #32)
`PitWall.boxRequested` is a **latch**: it stands from the driver's "yes" on the radio until
the stop is served, and `RaceEngine.updatePitWall` mirrors it onto `car.pitRequested` every
physics step. Both bugs came from treating that latch as an *event*, and each one deletes
the driver's instruction in a different direction.

- **The wall cancelling a stop the driver called.** A static conjunction stood in for a
  falling edge — the wall is not asking, AND the driver has a request, AND the wall has no
  compound, AND the driver has picked one — which is exactly the state of a driver who
  pressed PIT and then chose a tyre. **Press PIT, pick hard, and the request was gone 8ms
  later, silently, before the car had moved.** `probe:pitstop` went **6 of 7 red — every
  case that names a compound** — and the one passing case (`want=null, repair='crew'`)
  differed in *both* variables, so the probe proved a stop was being lost and nothing about
  why. Isolated by `diag:pitchoice`, four arms over one drive: compound-only red,
  repair-only green, so the **wing choice was innocent**. Fixed in `84c721c`, diagnostic in
  `f512dc8`. Re-broken deliberately on this branch: the six cases go red with the issue's
  own wording, so the guard is load-bearing.
- **The wall reinstating a stop the driver cancelled.** `requestPit(car, false)` — the PIT
  button, the only way a player waves a stop off — wrote to `car.pitRequested` and to
  nothing else, so the mirror put the request **back on the next step, together with the
  wall's own tyre**, over the choice `clearPitOrder` had just wiped. `main.ts` logged
  *"Stay out, stay out"* on the team channel and **the car pitted anyway, on a compound
  nobody asked for.** `probe:pitstop` §6: request back after **0 steps → never**,
  compound written back **`intermediate` → `null`**, **1 stop → 0**. `requestPit` now
  releases the latch through `PitWall.withdraw()`.

The rule both fixes encode: **the PIT button is the driver's, and the wall does not get to
overrule it in either direction.**

### The retirement takeover, in qualifying (issues #33 and #16)

Asked **five times**, most recently with a screenshot: *"why is this shit back I
thought we said to not have this retirement bullshit??"* The race case had been
moved to the radio in #16; qualifying was **deliberately left on the full-screen
panel** because that panel had just been rewritten against the 2026 regulations
and its content was right. #33 records that as a routing error, and it is the
cleanest example in this project of *correct content in the wrong presentation
surviving four requests to remove it.*

**What went.** `.retire-overlay` — `inset: 0`, a radial scrim to 93% black,
`backdrop-filter: blur(2px)` — plus `clock.paused = true` and
`audio.setSuspended(true)` in the shell behind it. A blurred, world-stopping
takeover 2.6 seconds after an accident the player was in.

**What stayed, and where it went.** Every regulation string, all of it asserted
by `probe:qualiretire`: Art. B4.3.2 ("no further part in qualifying") is now
race control's ruling on the FIA strip *and* on the sheet; the provisional
`P20 of 20 in Q1`, `Q2: Outside the cut`, `Rest of qualifying: No further part`,
`Your best lap: No time set`, the worst-damage report and the corner it happened
at are all on a 360px corner sheet that opens on `Continue` and covers **25% of
a 1280×800 viewport with nothing behind it**. The principal speaks first on the
radio, unchanged.

**Race control no longer calls it a retirement.** `Hud.sayRetirement` gained an
optional `ruling` that overrides the official half only. `CAR 87 RETIRED` is
race language; qualifying is a Lap Time Classified Session and Art. B2.4.3b's
three routes out of the classification do not include an accident. The strip now
reads `CAR 87 — NO FURTHER PART` / `RECOVERED — ART. B4.3.2`. The race path
passes no `ruling` and is byte-for-byte unchanged.

**And the exit stopped truncating the session.** *"even tho I DNF doesn't mean
that the rest weren't able to get a time classification, just make the
simulation up or something, ykwim"* — `Skip to the result` called
`finishSession` on the spot, which ranks `engine.participants` on their best lap
**at that instant**. Measured, 720s Q1 at Bahrain, seed 4001, player retired at
t=90s: **0 of 20 cars had a lap time**, so `rankSegment` fell through to its
no-time ordering and the "classification" was garage release order. Step the
same engine on to the flag instead and **19 of 20 have a time** off 4–5 timed
laps each. `runOutToTheFlag` now steps the live engine, frame-sliced, with
nothing drawn — measured at **27x realtime on a machine at load average 29** —
and the button says what it does: `Run it out to the flag`.

**The engine was never the problem, and that is a finding.** The new
`probe:qualiboard` section (player stops at t=90s, Bahrain and Monaco) **passes
on `main` as written**: `19/19` of the other cars leave the pits and set a lap,
and the driver who stopped is classified P20 rather than deleted. Both halves of
the defect were in `main.ts`.

**A third bug the new probe found on its own: the principal's transmission was
being dropped in qualifying.** `Hud.raiseCard` opens with
`if (this.pitSheetOpen) return` — correctly, because *"the radio stuff is being
covered by the pit options"* is one of the reported complaints the HUD was built
to answer. But `updatePitPrompt` runs **after** `updateRetirement` in the frame
loop, so on the frame the accident was announced the sheet was still open from
the previous one and the radio card never appeared. It shows in qualifying and
not in a race because every practice and qualifying session starts in the garage
(`pitLaneStart`), so `pitDecisionPending` is true from the first frame and the
sheet is genuinely up when a driver goes off on their out-lap.
`retireOnTheRadio` now closes the sheet before anybody speaks, which is also
simply right: a car in the gravel has no stop to make, and
`pitDecisionPending` says so itself the moment `retired` is set.

**Proved red on today's build**, then proved the probe's own first draft was
worthless: the initial version used a fixed 9-second wait for the retirement to
appear, reached the assertions with **1.0s of session time on the clock** and
the panel not yet raised, and its two negatively-phrased checks ("nothing has
taken the screen over", "race control did not call it a retirement") **passed on
the very build it exists to fail.** It now polls the shell's own flag. Against
pristine `main` it reports 12 failures including *"CONTINUE is one of the corner
controls (found: [])"* and *"every car that was still running set a time (0 of
20)"*.

### A race that did not know it had ended, and a race classified before it did (#44, #56)

Filed as candidates for being **one** bug — "a session that does not know it has ended would
both let cars keep lapping and classify from mid-race" — and the first job was to find out.
**They are two bugs, in two modules, with preconditions that cannot both hold.**

| | #44 | #56 |
|---|---|---|
| fires | only **after** `raceControl.raceFinished` | only **before** it |
| lives in | `RaceEngine.onCrossLine` and the four retirement sites | `Game.retireOnTheRadio` in `main.ts` |
| symptom | a car scores laps the race no longer has | a race is scored before it has any |

The measurement that settles it: the engine fix alone — three edits, none of them outside
`src/race/RaceEngine.ts` — takes `probe:fieldsize` from **16 failures to 0** and
`probe:finish` §4 from **4 to 0**, and does not touch #56's path at all, because `Continue`
on the race bar goes on classifying a race that is on lap 1 of 8 whatever the engine does
about the flag. They are duals of each other, which is presumably why they read as one, and
nothing either fix touches is shared: `probe:fieldsize` and `probe:finish` never press a
button, and `probe:qualiretire` never reaches a chequered flag before the player stops.

**#44 — the step loop never read `car.finished`.** `onCrossLine` stamped it and then
nineteen other things went on treating the car as a competitor. It kept being driven at
racing pace, `completeLap` kept incrementing `car.lap` and pushing laps into `bestLapTime`,
`checkReliability`, the barrier write-off and the damage model kept being able to retire it —
for as long as `checkSessionEnd` held the session open, which is the **180-second backmarker
window**. At Monaco over six laps that is two extra laps, which is the probe's own report:
`NOR completed 8 laps of a 6-lap race`.

**And the window could not close early, because a lapped car could never finish.** The only
route to `car.finished` was `car.lap > laps` — a test a car a lap down never satisfies. So
`anyRunning` stayed true, the 180 seconds always ran in full, and the lapped cars were then
stamped in a batch by `finishSession` at one shared timestamp. Measured at Spa over six laps
before the fix: **10 of 18 classified finishers carried the session's own end time to the
microsecond.**

The fix is the regulation, in three parts:

- **A car that has taken the chequered flag is on the slowing-down lap** (2025 Art. 43.3 /
  2026 Art. B4.2.1), so `onCrossLine` returns before `completeLap`. No lap, no lap time.
- **The end-of-race signal is given at the Line "as soon as the leading car has covered the
  full race distance"** (Art. 57.1 / B5.14.1) and is shown to *every* car that reaches the
  Line after it — not only to the ones on the lead lap. A car a lap down takes the flag and
  is classified on what it covered (Art. 6.5 / B2.5.1). So the flag being out is what
  finishes a car now, and `car.lap > laps` is only what brings the flag out.
- **A classified finisher cannot become a DNF.** `checkStranded` had carried that rule since
  #10 and said so in a comment; `checkReliability`, the barrier write-off and the accident-
  damage roll had not. All three now do.

**Measured. `probe:fieldsize` 16 → 0**, with `finished=` unchanged on all nine rows
(19/20, 21/22, 24/24, 18/20, 20/22, 22/24, 19/20, 21/22, 23/24) and `laps=` going from
7 or 8 to **7 on every row** — 7 being `laps + 1`, the lap a car that completed six is on.
**`probe:finish` gained a §4** measuring the mechanism rather than the symptom: across five
races, **7 laps scored after the flag → 0** and **9 batch-stamped finishers → 0**. Two cars
also come back into the classification — Monaco **19 → 20** classified finishers, Spa
**18 → 19** — because each was a lapped car that had been racing on through the 180-second
window and was lost in it, and now takes the flag at its next crossing instead.

**§4 needed a scenario §1–3 does not have.** Three circuits at five laps from a standing
start laps nobody, and a car that is never a lap down is a car the batch-stamp assertion has
nothing to fire on. Monaco and Spa over six laps — `probe:fieldsize`'s own reproduction — are
added for §4 only; §1–3's configuration and its published numbers are untouched. §2 is
deliberately **not** applied there, because at six laps a *correct* simulation has classified
finishers who did not cover the distance, and asserting otherwise would be asserting that
lapping does not happen.

**Proved red twice, one break per half, and the two halves fail DIFFERENT assertions** —
which is the point of splitting §4 into four checks rather than one.

| break | §4a laps after the flag | §4d batch-stamped |
|---|---|---|
| restore `car.lap > laps` as the finish test, keep the slowing-down guard | green, 0 | **red — 10 of 18 at Spa** |
| remove the slowing-down guard, keep the flag test | **red — 5 laps over 3 circuits** | green, 0 |

**§4b and §4c did not fire on either broken tree, and that is stated rather than glossed.**
No car improved a best lap after the flag and none retired after it in these five short
races, so they are guards on a mechanism that existed — `checkReliability` had no `finished`
test at all — rather than reproductions of an observed event. A probe a broken feature passes
is worse than no probe; these two are honest about being unexercised.

**#56 — `Continue` classified a Grand Prix that was still being run.** The race branch of
`retireOnTheRadio` called `Game.finishSession` on the spot, which reads `engine.standings` and
hands it to `recordPlayerRound`. A player who retired on lap 4 of 57 published the running
order of lap 4 as the result of the round, and a career championship was scored from it.

**THE CAREER-DATA DECISION, WHICH IS WHY #33 DID NOT DO THIS.** The choice is between
recording a classification that is cheap and false, and paying wall-clock for one that is
true. It is taken in favour of the truth, and the reasoning is that the cheap option is not
*faster*, it is *wrong data*: championship points awarded on an order that never existed, to
nineteen cars that had not finished. A championship is the sum of what happened. The player's
own retirement is unaffected either way — running the race out does not un-retire them, and
`probe:qualiretire` asserts that — so what is being bought is the other nineteen results.
The user's words cover it directly: *"even tho I DNF doesn't mean that the rest weren't able
to get a time classification."*

**And the cost is real and is stated rather than buried.** A full-distance Silverstone Grand
Prix in this simulation is **8353 seconds of simulated time** (measured; a real one is about
5400, and the difference is the AI pace item, §7's oldest). At the **~27x realtime**
`runOutToTheFlag` was measured at for #33, running that out from lap 4 is about **five
minutes of wall clock**, not seconds. On this machine at load average 300+ the same race took
**1505 s at 6x realtime**, which is the honest worst case and also exactly the load warning in
§4. Mitigations, all of them already built: the run-out has a `Watch it instead` button that
puts the player back on the circuit, `Watch the race` beside `Continue` is the same race at
the same speed with the cameras on, and the progress bar now **tells the truth** — it used to
return `byClock` for a race, and a race has `durationS: 0`, so it sat at 0% for the whole
run-out.

**`runOutProgress` still refuses a race an early exit, and that is the decision, not an
omission.** An LTCS is classified on the best lap each driver set, so once everybody has one
the answer already exists and stopping early only declines to re-read it. A race is
classified on who covered the distance, so before the flag there is no state to read a result
from. Giving a race the qualifying exit would be #56 again wearing a progress bar. What the
race branch does get is a bar in laps, capped **below 1** until `engine.over` — because
`stepRunOut` stops on `progress >= 1`, and the leader completing the distance is not the end
of the race.

**`probe:qualiretire` §4's print became §5's assertions**, which is what issue #56 asked for
in as many words. It had printed the leader's lap against the race distance at the moment
`Continue` becomes available and deliberately not asserted on it. It now presses the button
and asserts on the ENGINE's state at the moment the classification screen appears: the race
reached its own end, the chequered flag came out, the winner covered the distance, at least
half the field did, every car is either a classified finisher or a retirement, and the player
is still retired. The print stays, because the lap the player stopped on is what makes the
assertions mean anything.

### Career
- **`SessionConfig.playerIndex` was hard-coded to `0`.** `Career.grid()` is the championship
  in *team order*, and a rookie starts at the weakest team, which sorts last — so the player's
  entry was index 19 of 20 and **the human was driving the strongest team's first car under
  that driver's name**, while their own record sat at the back being driven by the AI.
- `TIER_INFO.carPace` was declared, documented as scaling power and downforce, and **read by
  no code at all** — an F3 race was driven in a 1000hp F1 car. Now F2 +13.3%, F3 +19.6%
  against real ~13% and ~19%.
- The **weekend itself was never saved** — qualify, close the tab, gone.
- ~~Intro sequence and podium built. **The user has never seen either**~~ — **routed, and
  the routes are now held by `probe:smoke`'s required set.** See "Built, correct, and
  nobody could get to it" below. This entry stood in this file for months as a note; the
  thing that changed is that it is an assertion.
- Nell's story, *The long way in*, is under [Career stories — four guests](#career-stories--four-guests-neil-jet-nell-and-mara).

### The timing tower: four cars of twenty, and a board that skipped (issues #17, #76)

> *"why can I only see like 4 cars on the leaderboard, where is everyone and all the cars?"*
> *"also the leader board has 1st place and then 7-20th why not how the whole fucking
> leaderboard bro"*

Two mechanisms, both measured after LAYOUT, which is why nothing in this project had
caught either. Every existing check of this panel is a check of a pure function:
`probe:hudtext` asserts what `standingsCells` returns and `towerFit` can answer "twenty
rows" while the panel draws four, because the row count a player sees is decided after
the mirror band, the pit sheet and the media queries have had their say. **`probe:tower`
is a browser probe** — the real `Hud` over a real `RaceEngine` with the game's own
stylesheet, read with `getBoundingClientRect`.

**THE ROW COUNT WAS A RESERVATION, NOT A CAP.** `towerFit` subtracted the rail's WORST
case — a full-size radio plate and two live cues, 366px — on every frame of every
session, whether or not anybody was transmitting, and the mirror band came off on top of
that. Measured on the build the report came from, twenty cars in the field:

| viewport / camera | before | after |
|---|---|---|
| desktop 1400×900, chase | 20 | 20 |
| desktop 1400×900, cockpit | 9 | 15 |
| desktop 1920×1080, chase | 20 | 20 |
| desktop 1400×900, driver's eye | **5** | 11 |
| laptop 1280×800, chase | 15 | **20** |
| laptop 1280×800, cockpit | 5 | 11 |
| laptop 1280×800, driver's eye | **4** | 8 |
| portrait phone 390×844, chase | 12 | **17** |
| portrait phone 390×844, driver's eye | 12 | 8 (and the rail is intact) |
| landscape phone 844×390, chase | 7 | 8 |
| field of 22 / 24 cars, desktop | 20 / 20 | **22 / 24** |

The reservation is the rail's FLOOR now (`TOWER_RAIL_FLOOR_PX` — the smallest radio card
`sizeRadioCard` will draw before `fitRail` throws it away instead, plus the mask, plus the
gap), the panel's own chrome is MEASURED rather than modelled (the constant was wrong by up
to 9px, which is a car), and the rail's foot is derived per breakpoint from the same
conditions the media queries use. **That last one is a correction rather than a
preference**: reading the rail off the document gives the same numbers a frame late,
because the tower is laid out before the rail it is budgeted against, and one stale frame
sized a twenty-row tower against the chase camera's rail and drew it under a mirror band —
**19 new `shoot:panels` failures, every one in portrait with the glass in shot.**

**AND THE BOARD SKIPPED.** `towerWindow` dropped retired cars out of the middle of the
order and then pinned the leader above a window that had scrolled off them, so a board
could read P1, a rule, and P7–P20 with five cars gone from between two rows drawn
touching. Both halves were defensible alone. Both are gone: the rows are contiguous, and
`probe:tower` asserts the positions increment by exactly one.

**The row is the reference's row** (`reference/target/68.png`, annotated by the user in
`67.png`): position, team mark, three-letter code, gap, compound letter. `Leader` in
italic where the panel used to print `Interval` — a column heading standing in a row of
figures. `NO TIME` where it printed an em dash, which is the typography of an empty cell
rather than a statement about a car; `Out Lap`; and a `P` marker at the right-hand edge
for a car in the pit lane, which is how `69.png` marks eleven cars sitting in their
garages. **The figure is the gap to the LEADER**, not the interval to the car ahead —
the user's own annotation says *"the time between each driver from the leader"*, and the
column had been the other one, which is why it read +0.070, +1.704, +0.526 down the page
instead of increasing.

**A phone was laying the desktop template into a 176px panel.** `.hud-tower.is-timed`
outranks a media query on `.hud-tower`, so a portrait phone in qualifying put 220px of
fixed columns into a 164px row: **the row overran the panel by 61px and the driver-code
column measured ZERO** — every code on the board cut off entirely. In a race, on the
compact template, the code column was 11px and 20px of every code was cut. The panel is
200px in portrait now (the timing panel beside it gives up 24 and the pair spans the same
352 it did) and the code column measures 37.

**Two of those numbers went DOWN and both are the rail being paid what it is owed.**
Portrait chase is 17 rather than 20 because the radio card in portrait has no fixed
plate and cannot be squeezed — it is as tall as its content, 214px measured — so the
floor there is the card rather than the squeeze. A landscape phone is 8 rather than 9
because the cue a short rail has to carry under a safety car is the neutralisation cue at
45px, not the pit cue at 30. Both were found by `shoot:panels`, which on the first version
of this work went from **2 rail failures to 107**, then 30, then 8, and finally to
**`rail: nothing overlaps anything, all viewports, all scenes` — zero, which is two
better than `main`.** The mirror failures stay at the pre-existing 2.

**Proved it can go red, twice.** (a) Restoring `reserved = compact ? 260 : 500` and the
12/20 row ceilings: **11 failures**, naming *"laptop 1280x800/driver: 4 of 20 cars on the
board with 182px of unused rail beneath it"* and *"field of 22 produced 20 rows"*.
(b) Restoring the session-kind gate on the lap-time column: **8 failures**, *"17 of 17
drawn rows withhold a time that was set — OKO set 154.567, cell "2:34.567" at 0px wide"*.

### The same tower, copied rather than described (issue #76, the styling half)

> *"literally copy this."* … *"copy this!!! don't change shit from it. literally copy it
> jesus its not hard."*

The structure above was right and the picture was not, and the reason is that nothing had
ever been **measured off the reference**. `reference/target/68.png` is 676×1576. Its panel
edges are the luma step at x = 102 and x = 481, so W = 379px; its row pitch is the spacing
of the text bands of rows 1, 2 and 3 (y = 243, 306, 373), so 65px. Every column is the
horizontal extent of its own glyphs, thresholded at 90/255. **Those numbers are now in
`styles.css` beside the rules they produced, and `probe:tower` §5 asserts each of them
against the laid-out board as a fraction of the panel** — scale-free, because the
reference is a 379px board in a phone recording and ours is 212px on a desktop, and
pixels do not compare between the two.

| | reference | before | after |
|---|---|---|---|
| position, centre | 0.095 | 0.120 | **0.096** |
| team mark, centre | 0.241 | 0.213 | **0.244** |
| driver code, LEFT edge | 0.327 | 0.270 | **0.323** |
| gap, RIGHT edge | 0.885 | 0.757 | **0.883** |
| compound, centre | 0.954 | 0.800 | **0.960** |
| row pitch / panel width | 0.171 | 0.067 | **0.104** |
| panel width / frame width | 0.140–0.168 (in situ) | 0.214 | **0.151** |
| team mark / row height | 0.51 | **1.00** | **0.51** |
| gap figures vs code | same size | 10px vs 12.5px | **12px vs 12px** |
| lap line, centre | 0.500 | 0.846 | **0.500** |
| current lap vs total, weight | bold vs light | 900 vs 700 | **700 vs 400** |
| header word | the SESSION | the CIRCUIT | **the session** |
| header ground | lighter than the rows | none | **lighter** |
| fastest-lap badge | a circle | a 2px square | **50%** |
| face | F1's own (proprietary) | Archivo | **Titillium Web** |

What else changed and why: the **column header** (`P · DRIVER · BEST · GAP`) is gone
because no board in `reference/target/` has one and it cost 24 pixels, which is a car;
the **panel ground** is neutral `rgba(17,17,21,0.9)` rather than the navy plate, because
the reference's row area measures rgb(38,37,44); the **rows run edge to edge with square
corners**, because twenty rounded rows are twenty pills and the reference is one list;
the **panel's own player stripe** is not drawn, because every row now carries its own
livery bar in the same 3 pixels and the stripe stood on all twenty of them.

**THE ROW HEIGHT IS ELASTIC NOW, and that is the whole of the scale work.** `towerFit`
still counts rows at the row's FLOOR — anything else is #17 again — and `towerRowPx`
then spends the leftover budget on height. Every viewport keeps at least the rows it had;
four gained one, because deleting the column header took the desktop's modelled chrome
from 148 to a measured 125:

| viewport / camera | before | after | row height |
|---|---|---|---|
| desktop 1400×900, chase | 20 | 20 | 20 → **22px** |
| desktop 1400×900, cockpit | 15 | **16** | 20px |
| desktop 1400×900, driver's eye | 11 | **12** | 20px |
| laptop 1280×800, chase | 20 | 20 | 20px |
| laptop 1280×800, cockpit | 11 | **12** | 20px |
| laptop 1280×800, driver's eye | 8 | **9** | 20px |
| portrait 390×844, chase / cockpit / driver | 17 / 12 / 8 | 17 / 12 / 8 | 17px |
| landscape 844×390, chase / cockpit / driver | 8 / 7 / 5 | 8 / 7 / 5 | 17px |

**The elastic row found a real under-reservation, and the finding is worth more than the
pixel.** The first build grew the desktop row to 25px and `shoot:panels` reported one new
rail failure: *"desktop/radio: the radio card is not on screen in a 171px band"*. The
safety-car rail is a neutralisation cue (45), a pit cue (30), the gaps (16) and the card
at its minimum (104) — **223px against a floor that reserves 140** — and the old fixed
20px row had simply never spent the 251px of slack that hid it. So the COUNT reserves the
floor (a car beats a pixel of leading) and the SCALE reserves the rail's worst case (a
pixel of leading does not beat the radio): `TOWER_GROWTH_RESERVE_PX`. `shoot:panels` is
back to **9 rail + 2 mirror, byte-identical to the same tree before this branch.**

**The compact header is NOT the reference's two lines, deliberately.** Measured: the
two-line header is 16px taller, and on a portrait phone 16px is a car —
portrait/chase 17 → 16, portrait/driver 8 → 7, landscape/chase 8 → 7. A board that copies
the reference's header by dropping a driver off the bottom has not copied the reference,
so a compact viewport puts the mark and the lap on one line and the desktop keeps the two.

**Proved red on the pre-#76 board**: §5 reports **13 failures** on it, including *"the row
is 0.067 of the panel's width against the reference's 0.171"*, *"the code is set in
Archivo and not Titillium Web"*, *"the header's session word reads MONZA and the reference
says RACE"*, *"the lap line is centred at 0.846 and the reference centres it"*, *"the team
mark is 1.00 of the row and the reference has it at 0.51"* and *"the fastest-lap badge has
radius 2px and the reference draws a circle"*.

### The globe for picking a track
- **`src/ui/TrackGlobe.ts`** is on the page for a quick race. It is a flat canvas, not WebGL, and draws only while
  something turns. Main keeps one (`this.globe`), so that it flies from the circuit before to the one picked.
  A new circuit needs a line in `PLACES` there; without one it is only in the list below.
- The pins are for a mouse or a finger. The list below has every circuit, for the keyboard and a controller.
- The land is `public/assets/world/globe.json`, made by `scripts/buildGlobe.mjs`.

### The starting grid and the clean driving screen
- **`src/ui/StartingGrid.ts`** is the beat with `lineUp` in the show before a race (`PreRace.ts`, `GridShow.ts`): two
  drivers at a time in suit and helmet, from `driverPicture`, with the order filling in between them. They are
  painted one at a time during the beats before it (`prepare`).
- **`Hud.setClean`** (setting `cleanScreen`, on by default; Settings, View, Driving screen) is a stylesheet block
  for `.is-clean` at the end of `styles.css` and a dial, `RevDial.ts`. Tyres, damage and weather come up with the
  classes `tyre-news` and `car-news` or when it is not dry. The buttons come with the mouse. Phones and touch keep
  their own layout. The dial is in the corner and never in front of the car. `SHOOT_CLEAN=1 npm run shoot:panels`
  measures it; without that it measures the full screen.
- **A scene asks for its voices while it loads.** If the sound is asleep just then they all come back empty, so
  `ScenePlayer.voiceOf` asks again when it is somebody's turn.

### Career stories — four guests: Neil, Jet, Nell and Mara
Four stories of five scenes, each by somebody from outside the circle. They came from an experiment
in another chat, on an older version of the game, and were put together here.

| Story | Who | Words | Staging |
|---|---|---|---|
| Yours sincerely | `clerk` Neil, `nurse` Carol | `src/career/story/letters.ts` | `careerStaging.ts` |
| Not yet | `chauffeur` Jet | `jet.ts` | `roadTalk.ts`, `sets/van.ts`, `sets/countryside.ts` |
| The long way in | `simulator` Nell | `night.ts` | `nightDirection.ts` |
| Two clicks | `sparring` Mara | `clicks.ts` | `clicksScene.ts` |

- **One guest at a time** (`GUESTS` in `Events.ts`). Who comes first depends on where the player
  began (`GUEST_ORDER`), so that Nell or Mara is always the first, and never both in a row: they do
  the same job. After one has finished there are ten races of peace. While one is telling a story
  the others have less to say (`HUSH`). An owner only meets Jet.
- **The calendar is full.** `probe:story` allows somebody to talk at fewer than 75% of weekends and
  the game is at 74%. It also wants every scene seen once in 210 careers, whose answers are drawn by
  lot. A new scene takes the place of an old one: give the rare ones a better chance (`weight`),
  and never touch the numbers in the check.
- **`byRoad` is a condition**: the race is in a country that somebody could drive to from Britain.
  Carol drove, so she cannot turn up in Japan.
- **`src/story/careerStaging.ts`** says for each scene what light it is, whether they come in and
  go, what they hold, what is written on it, and from which words on a mood, a shot or a thing in the
  hand begins. A scene without an entry is played as it always was. A cue that no longer begins a
  sentence is silently not used.
- **The words decide the cuts, and the cuts decide the recordings.** `spokenBy` in
  `src/story/spokenLines.ts` asks whoever directs a scene for its pieces, so that what is recorded is
  what is shown. None of the four has a {name} or a {number} in a line, so all of it can be said.
  Change a word or a cue and record that line again (`tools/voice/README.md`).
- **Neil has more than three rooms**: the bus stop and the car park are `sets/roadside.ts`, along the
  same road as Jet's van. `tools/story/tidy.py` is what put the pens of the office into their pot.
- **Neil, Carol and Jet are built by `tools/people/cast.py`** (clothes in `outfits.py`; it needs the
  npm package `ara3d-data` 1.4.0, and Pillow inside Blender). Nell is the designer's rig with her own
  face and colours (`people/nell.ts`), and Mara is the player's (`people/venn.ts`), with black curls
  and no glasses so that nobody takes her for Nell. Portraits: `tools/people/flat.cjs`.
- **`probe:storyhands` plays all of them with every answer**, in the van and by the road too.

### The team radio — one radio, one switch, one voice (issue #21)

The audio chain was already the best-measured work on the project; it was
connected to nothing, and `main` had grown a second spoken radio beside it.

- **Two implementations, two off-switches, one `speechSynthesis`.** `Hud.RadioVoice`
  (live, driven from the typewriter, 🔊 pip, `localStorage['f1sim.radioVoice']`) beside
  `TeamRadio` (nothing called it). Both called `cancel()` on the same global singleton,
  so **whichever spoke second killed the other**, and the issue's opening complaint —
  *"whats this bullshit of holding the minimum every sector make the radios legit"* — was
  installed twice over. `RadioVoice` is deleted, the flag key is actively removed at
  startup so a stale value cannot be resurrected, and `GameSettings.teamRadioVoice` on the
  Audio tab is the only control the feature has.
- **The typewriter and the voice were two clocks, and the drift was arithmetic rather
  than jitter.** `Hud.speechRate` was 45 characters a second beside a voice measured at
  **16.8 c/s at rate 1.0** — about 20 c/s at the rate `RadioVoice` used. **2.2× too fast**,
  so a four-turn exchange finished on screen in ~5.7 s against ~12.3 s of speech and the
  card was showing a line the voice had not reached. That is exactly the report:
  *"it seems like whatever the message is saying is so different than what the voice is
  saying."* `speechRate`, `TYPE_TICK_MS` and the 66 ms `setInterval` are gone;
  `Hud.typeExchange` reveals on `RadioEvent.word`, which carries the character range the
  synthesiser says it has uttered. The reveal cannot drift from the voice because it *is*
  the voice.
- **`onstart` is not when the sound starts.** Measured on this machine: `onstart` leads
  the first audible word by **875–1947 ms** on the first utterance of a session and ~105 ms
  after it. `TeamRadio` emits `speech` on the first `boundary` for that reason — and the
  claim is now **asserted** rather than commented. `RadioEvent.atMs` timestamps every
  event; `probe:radio` requires `speech` and the first real `word` to land in the same task
  (bar 50 ms; measured **0 ms**). **Re-broken deliberately** by moving `markSpeechStarted`
  into `onstart`: the check goes red at **383 ms against a 50 ms bar**. Before the
  timestamps, every ordering check stayed green through that break.
- **The event stream is not the audio switch.** `speak()` returned `null` when disabled and
  disabled is the default, so a HUD on this clock would have shown **no card at all**.
  Events now always run; `enabled` governs only audibility. With the voice off the card
  types on the estimated schedule at the same pace — a new `SILENT` section of `probe:radio`
  measures the default configuration end to end (10 word events, all estimated, both turns
  ending, 221 ms between them).
- **The interrupt overlapped two squelches.** A higher-priority `speak` ran `stopActive()`
  → `close()` and then fell through to `pump()` on the same tick, so `RadioChain.open`'s
  `cancelScheduledValues(at)` wiped the key-up swell `close()` had just scheduled — the
  "kssht", which is the single most diagnostic sound in the effect — on the path a driver
  hears most, a safety car cutting off a strategy call. `finish` now arms `pumpNotBefore`
  and every caller is held behind it. Measured: **222 ms** between the interrupted `end`
  and the interrupter's `open`, against a 130 ms tail. The path had never been exercised.
- **ONE VOICE, AND MALE.** Asked twice, the second time with *"like i said"* in front of it.
  Four per-speaker preference lists resolved to **Daniel, Reed, Moira and Rishi** on macOS —
  four people, two of them women. There is one `MALE_VOICES` list now, resolved once,
  cached, shared by all four speakers, separated by rate and pitch alone. **There is no
  fallback**: the obvious one — "first voice not on the known-female list" — is precisely
  how a female voice gets in, and forcing the choice to `pool[0]` on this machine selects
  **Samantha**, with `probe:radio` going red naming her. So either a name off `MALE_VOICES`
  is present or **the radio does not speak and the card types in silence**.
- **The driver's own half is not spoken.** *"you don't need to be saying what the driver
  says ykwim?"* `voiced: false` on every driver turn. Not a skipped turn: it still emits
  `open`/`word`/`end` and still takes as long as saying it would (**1638 ms** for a
  25-character reply), because a card that flicks through one side of a conversation reads
  as a fault.
- **"why is it always the same message" — the pool was of size one.** Not a seeded RNG
  returning the same index and not queue crowding: `radioExchange` was a switch in which
  every branch returned one hard-coded array, with no selection of any kind. Both halves
  are fixed — `pickExchange` **rotates** rather than randomises, because uniform random over
  three variants repeats one time in three — and the pool goes **13 → 41 authored exchanges
  across 13 situations**. The retirement variants are the player's own three registers:
  concern, the call made apologetically, and consolation.
- **`probe:hudtext` now visits every variant** off a fixed seed rather than whichever one
  the cursor was on, and **`retired` is on its list for the first time**. Collapsing that
  pool back to one left the probe entirely green before — which is how the repetition
  survived a probe that already checked eleven other situations. Re-broken: *"radio moment
  retired has 1 authored variant(s) — the pit wall says the same words every time this
  happens."*
- **"i cant see any of the messages bruh" — and `shoot:panels` had been saying so for
  weeks.** Two causes, both fixed. (a) **Nineteen pixels.** A fixed 176px card plus a 45px
  neutralisation cue plus a 30px pit cue plus two 8px gaps is 267 pixels in a 248 pixel
  band, and `fitRail` is permitted to throw the radio card away — so the whole feature
  vanished, silently. `Hud.sizeRadioCard` now sizes the card to the room the rail actually
  has, floored at 104px and capped at the stylesheet's square, with the width following the
  height so it cannot become the letterbox the probe also fails. It also subtracts the
  rail's 28px top mask, which is what was fading the card's first line out and what the
  screenshot showed as "cut off in the corner". (b) **Parked, not destroyed.** The band's
  foot rises by up to a third of the viewport under the mirror cameras, so a card raised in
  a 348px band was measured a moment later in a ~70px one, evicted, and never seen again.
  Restoring it had been tried and withdrawn because the restore and the eviction raced;
  they cannot now, because the height is a *function* of the room the un-evictable children
  leave. **`shoot:panels`: 5 rail failures → 2**, and both remaining ones are pre-existing
  and unrelated (`hud-neutral-cue` clipped by 4px; `.hud-notices` over `mirror[R1]`).
- **The chain is built lazily.** `AudioEngine` was calling `radio.attach()` unconditionally
  — twelve nodes including six biquads, a 2× oversampled WaveShaper, a compressor, a
  looping noise source and an oscillator — in every session of every player, for a feature
  that is off by default. `attach` now takes the context and the bus; the chain is built on
  the first `setEnabled(true)` and kept after that.
- **Also**: `speakExchange` was dead code and is now what the HUD calls for every card;
  `isTransmitting`, `queueLength` and `attached` are deleted; the orphaned "Two seconds
  clears that" comment above a 4000 ms constant and the "limiter's −20 dB threshold" note
  against `LIMIT_THRESHOLD_DB = -8` are corrected.

**What is NOT covered.** **iOS Safari has not been tested.** WebKit requires user activation
before `speechSynthesis.speak()` and every call here is from a `setTimeout`, so
`TeamRadio.primeSpeech()` spends the Settings-toggle click on a silent utterance — written
from WebKit's documented rule and from the same pattern `main.ts` uses to unlock the
`AudioContext`, and run on nothing but Chrome/macOS. If it is wrong, the symptom is a
silent radio with a working card, which is the default experience anyway. Treat it as
unverified.

### Built, correct, and nobody could get to it (issues #13, #38, #25)

Three issues, one defect. **Work that exists, is right, and has no route into it** — the
pattern this file has recorded four separate times (`TIER_INFO.carPace` read by nothing,
`alongsideLeft/Right` computed and read by nothing, `speakExchange` dead, the intro and the
podium). What was different this time is that #62's rebuilt `probe:smoke` made it
*measurable*: it parses the `Screen` union out of `main.ts` itself and enforces a required
set of routes, so "you cannot get there" is a named failure rather than a note.

| | before | now |
|---|---|---|
| Opening titles | first-run only, behind a flag set on the player's very first load | main menu, Settings › This device, and `?intro=1` |
| Podium | only at the foot of a classification you had to drive a full race to reach | the rostrum after every simulated round, before the paddock; still inline on a driven race's classification |
| Press conference | **no import, no screen id, no button** — 540 lines whose only executor was `npm run shoot:people` | offered from the rostrum and from a driven career race's classification |
| Garage | **no import, no screen id, no button** — 236 lines, same | Paddock › Into the garage, with the real `CarStage` standing in the car-shaped hole it was drawn around |

- **Three new screen ids** — `podium`, `presser`, `garage` — because a screen id is what
  lets the probe name the thing that is missing. Measured, `SMOKE_FREE_S=0` at load average
  22: **32 of 32 required routes reached** (from 28 of 28) and **19 of 23 declared screen
  ids** (from 15 of 20). The four not reached are `racing`, `simulating`, `results` and
  `event` — all of which need a running session or a narrative draw, all of which are other
  probes' ground, and the probe prints them as such rather than counting them as holes.
- **The order is the real Sunday.** `Simulate Race` on the career hub used to go from the
  button straight to a narrative event, which is exactly why a player could run a whole
  season and never once have the podium screen built. It now goes chequered flag → rostrum
  → press room → paddock. The press room is **offered rather than imposed** on a driven
  race, because a mandatory screen between the flag and the paddock every round is a screen
  players learn to click through without reading.
- **The press room asks about the race that was just run** — the panel is the top three
  with the player substituted into third when they finished off the rostrum, and the
  questions branch on whether they won, placed or did not see the flag. **What it does not
  do is apply consequences.** `PressAnswer.effects` and `PressConferenceSpec.onAnswer`
  exist and nothing reads them back; a reputation model behind them is the publicist and
  the agencies that §7 records as not built. Routing the room is this work. Furnishing it
  is not, and it is still open.
- **Proved red by removing one route — and read the caveat.** Deleting the `Into the
  garage` button from `showPaddock` and leaving everything else in place, the walk reaches
  the paddock, cannot go on, and prints

  ```
  MISSING   Garage   [Paddock > Into the garage]
  ```

  which is the required-set check firing and naming the route. It is emitted on the same
  branch that pushes `REQUIRED "Garage" is UNREACHABLE: the route [Paddock > Into the
  garage] broke — a button on it is gone` onto the failure list, so observing it means the
  failure was recorded. **What was NOT observed is the failure list itself**, because both
  attempts at the broken run died before the end: the first to `probe:smoke`'s own
  crash-recovery bug at load average 40 (found by this, and fixed — see the bullet below),
  the second to a 120-second navigation timeout at load average **116**, which is a
  statement about the machine and not about the probe. A third attempt was not affordable:
  the box went to load 134–181 with other agents on it, which is §8's over-parallelising
  note happening in real time. **The second half of the proof — that the coverage block
  also reports `screen "garage" is in the required set and the walk never opened it` — is
  therefore read off the code path rather than off a run, and is flagged here as such
  rather than being written up as if it had been measured.**
- **`regress:exit` was reporting a working pause menu as six failures — and the pause menu
  was never the defect.** Full account under issue #25 in §7.
- **The same defect was in `probe:smoke`'s own crash recovery, one level up, and it was
  found by this work rather than reasoned about.** `noteCrash` was one `await boot()`, and
  `boot()` starts by calling `page.url()` and `page.evaluate` on the tab that has just
  died — so when the tab was genuinely gone rather than merely reloading, the recovery
  threw `Attempted to use detached Frame` **from inside the catch block handling the first
  crash**, and the exception escaped every handler. At load average 40 that killed the
  break-verification run *after* it had printed its finding and *before* it could print
  the failure list. The tab is now a factory, so a dead one is replaced by one carrying
  the same viewport, error collectors, dialog handler and storage seed; and the top-level
  catch calls `process.exit` rather than only setting `exitCode`, because the vite server
  and the browser are both created inside `main` and neither is closed on the error path —
  so a crashed run **hung** instead of failing, and had to be killed by hand. **A harness
  that turns a result into a stack trace is the shape of bug this whole branch is about.**

### People (issues #18, #22)
- **Every team principal was "Pit wall".** `Hud.PRINCIPALS` was a table keyed on the ten
  **invented** team ids the game shipped with (`apex`, `scuderia-rosso`, `meridian`);
  career mode replaces the grid with the real 2026 roster (`mclaren`, `ferrari`,
  `red-bull`), so *every lookup a career player could ever make* missed and fell through
  to `?? 'Pit wall'` — behind `principalSvg`, one fixed pictogram whose only per-team
  variable was the disc colour. The user's "why does it seem like the same person as the
  team principal for all the teams" was literally true, in both halves.
- `src/ui/people/` now holds a **parametric look model** (21 fields), a planar face
  painter, a figure, and a cast with a principal for **42 teams** across F1/F2/F3 plus the
  ten legacy ids, which never returns a shared fallback: an id it has never seen still
  produces a specific named person off a hash.
- `probe:people`, **537 checks**. Measured: closest pair on the F1 grid **0.520** against
  a 0.30 bar; closest pair among all 42 **0.183** (ferrari / scuderia-rosso, which are
  authored as analogues) against a 0.12 bar; mean look distance between two random
  strangers **0.835**; **0** near-identical pairs in 44,850; all 3,300 categorical
  combinations produce a drawable path with no `NaN`.
- **Proved it can go red, three ways.** (a) Pointing Mercedes' cast entry at McLaren's
  look overrides: closest F1 pair 0.520 → **0.170**, 1 of 537 failed, exit 1 — note that
  identical authored overrides still leave 0.170 of id-hashed residual, so the 0.30 bar
  sits above what a duplicate can reach. (b) Reverting the two Italian renames: 2 checks
  failed on name uniqueness. (c) Reverting the `StrategyScreen` import: 3 checks failed on
  the wiring section.
- **The two Italian renames in `Cast.ts` were a NAME clash, not a look-distance clash.**
  `ferrari` was `Elena Brambilla`, which is also the legacy `scuderia-rosso` principal;
  `racing-bulls` was `Nino Carbone`, also legacy `brava`. The recovery commit's guess
  offered both possibilities; the probe settles it. The renames were necessary, and the
  look parameters were never touched.
- **Wired.** `StrategyScreen.ts` — on the path to every race — now draws
  `principalDiscSvg`. Measured at the real on-screen size (`.strat-portrait` is 68px
  desktop, 52px phone): apex draws Marco Vidal, brava draws Nino Carbone, visibly two
  people. `Hud.principalOf` re-exports the cast; the string `'Pit wall'` no longer exists
  as a fallback anywhere in `src/`.
- **IP boundary confirmed clean.** Every face in `people/` is SVG generated from a hash of
  an id. There is not one image file, one photograph, or one per-driver look override in
  the module — `grep` for any real driver surname across `src/ui/people/`,
  `PressConference.ts`, `Podium.ts` and `GarageScene.ts` returns nothing. Principals and
  journalists are invented people from invented name pools, deliberately so, because the
  press-conference system puts sentences in their mouths.

### The body below the neck — issue #22, the half #18 did not do

**What #18 shipped, photographed before anything was changed.** `npm run shoot:people` on
`5ac0a09`:

| shot | what the figure was made of |
|---|---|
| `desktop-podium.png` | a torso, and ONE round-capped stroke of constant width starting inside the chest. A hand ellipse and a trophy at two independent hard-coded offsets near its end. The other arm an upper arm with nothing below the elbow, painted BEHIND the torso. No legs — the drawing stopped at y=560 |
| `desktop-garage.png` | four torsos with no arms. `standing` returned `{ behind: upper(-1) + upper(1), front: '' }`: two upper arms painted, then the torso painted over them in the same suit colour |
| `desktop-presser.png` | no hands anywhere, on the screen whose specification (`reference/target/81.png`) has six of them on a desk in the middle of the frame |
| `phone-presser.png` | 844×390, and the 21:9 room alone is 362 of the 390. The question and all three answers were below the fold |

**The body is a RIG now.** `src/ui/people/Body.ts`: joints, bones with a width at each
end, hands, feet, and a **grip frame per hand** that a held object is placed by. Pure
geometry — no markup, no DOM, so a probe can build ten thousand of them in node.
Proportion is the seven-and-a-half-head canon in multiples of *that person's own head
height*, so a slight driver and a heavy principal are one body plan at two sizes. A pose
is joint ANGLES; `seated` is **solved** against the desk height the scene is going to
draw, which is the whole fix for the six hidden hands. `Figure.ts` paints the rig and
paints nothing else: every shape below the neck is a bone, a hand, a foot or the torso
outline, emitted as an explicit polygon. Five poses — seated, standing, raised, folded,
walking — cover the press room, the podium, the garage and the paddock, and `figureArt`
returns a separate `overlay` layer for the parts that must be painted AFTER a scene's
furniture.

**`probe:people` is 576 → 3,615 checks — and the 537 this file has carried since #18 was
stale.** Measured rather than quoted: `git show main:scripts/probePeople.ts` run on this
tree reports **576 checks passed**, so the count had grown by 39 with some roster merge
and nobody re-ran it. The same species of stale entry this file records for
`validate:flags`, `probe:fieldsize` and `shoot:panels`. The pre-existing section is
**unchanged at 576** on the branch (3,615 − 3,016 anatomy − 23 desk/wiring = 576).

The 3,016 new checks are a different kind of assertion from the 576. Those were distance
between records, which is arithmetic, and every one of them passed on the build described
in the table above. A body is about
**shapes sharing area**: a hand overlaps the forearm it is on, a forearm overlaps its
upper arm, an upper arm overlaps the torso but is not buried in it, a held object's grip
is inside the hand, and every limb is a filled shape that measurably narrows from one end
to the other. All of it measured off the **markup** — `scripts/lib/figureGeom.ts` parses
the drawn polygons back out — because a probe that asks a rig whether it agrees with
itself is the probe this project keeps writing by accident.

**Proved red on the shipped body, not on a hypothetical.** `scripts/lib/legacyFigure.ts`
is `main`'s body verbatim at `5ac0a09`, tagged so the same instrument measures it.
`PEOPLE_LEGACY=1 npm run probe:people`: **276 of 1,471 checks FAILED** — 112 `standing`,
104 `raised`, 60 `seated`. The sentences are the §7 prose, as numbers:

```
arm-l-upper is a filled shape, not a stroke — fill="none" stroke-width="35.6"
held-trophy is drawn AROUND the grip, not above it — its own extent is
  y 44.4..102.7 against a grip at 111.4
draws arm-l-fore — no element carries that data-part                    ×32
draws hand-l / hand-r — no element carries that data-part               ×24
arm-l-upper can be seen — painted BEFORE the torso and only 24.8% of it
  is outside it (bar 30%)                                              ×40
```

`PEOPLE_BREAK=hands|detach|stick|bury|grip` damages the drawing five separate ways and
each goes red on the assertion it targets.

**And it caught one of its author's.** The first `walking` pose swung the near arm across
the body: `arm-l-fore can be seen — only 1.1% of it is outside the torso`, on all eight
builds. **The pose was fixed, not the bar** (§3.3).

**The three scene fixes, each with its mechanism.**
- *Press room.* The desk is painted between `markup` and `overlay`, and each panellist is
  translated so **their own** `rig.deskY` lands on the room's `DESK_Y`. It used to be a
  hard-coded `205 + 124 * 0.62` in the scene against a figure placing its hands off its
  own head height: the two agreed for exactly one build.
- *Podium.* Both arms up, legs, cut below the knee. `reference/target/82.png` is a
  full-body shot and cutting at the waist made a skittle of them.
- *Garage.* The crew and the principal stand on the floor by `rig.floorY` rather than by a
  fixed 560-unit box, in three poses, cropped by the bench at the thigh.
- *Landscape phone.* `people.css` puts the room and the conversation side by side under
  `(orientation: landscape) and (max-height: 520px)`. The room takes 42% of the width;
  the question and three answers fit in the other 58%.

**What it costs, measured rather than assumed.** The body markup per figure went from
**~1.2KB to ~36KB** (`seated` 1,183 → 24,467; `standing` 590 → 35,649; `raised` 1,222 →
36,067 bytes), and a whole figure including its head defs is ~37KB, built in **2.5–3.5ms**
in node. So a three-person press room is about 78KB of inline SVG and the garage about
150KB, painted **once**, with no filter, no animation, no timer and no second GL context —
`probe:menucost`'s subject is untouched. That is a thirty-fold increase and it is
deliberate: a limb is a sampled polygon rather than a stroke precisely so that what the
probe measures is what the renderer fills. **The single biggest line item is that every
limb's `clipPath` carries a second copy of its own polygon**; `<clipPath><use href="#id"/>`
would roughly halve the whole figure, and it is **recorded rather than done** because
`<use>` inside `<clipPath>` has a history of misbehaving in iOS Safari, which this game
ships to.

**Two things the new sheet is for.** `SHOOT_PEOPLE=bodies` is five poses, the extremes of
build and height, and ten crew at the 62px the garage actually draws them at.
`SHOOT_PEOPLE=compare` is the shipped body beside the rig at one scale, drawn from the
same fixture the probe measures — so the picture and the 276 failures cannot drift apart.
Both in `docs/people/`.

**`probe:smoke` was NOT measurable while this was built, and no number from it is quoted
anywhere in this entry.** The load average on this machine went 9 → 42 → 141 → 362 → 448
during the attempt as other agents worked, and the run died on
`TimeoutError: Navigation timeout of 120000 ms exceeded` after four screens, having spent
**305 seconds on the first-run flow alone**. That is §8's documented failure mode
verbatim: *under load, probes do not fail, they TIME OUT.* Its required set holds the
presser, the podium and the garage since #13/#38, so **it has to be run on a quiet machine
before this merges.** What can be said honestly is narrower: this branch changes the SVG
each of those three screens draws and touches none of their routes, screen ids or
headings, and `typecheck`, `probe:frontdoor`, `probe:people` and `shoot:people` all
exercise the same modules without an exception.

**IP boundary, re-confirmed for the body.** Sponsor blocks on the suits are **blank
rectangles**: the rhythm of light blocks on a coloured suit is what reads at these sizes,
not the words in them, and `reference/target/81.png` is covered in real wordmarks that §3
permits none of. `src/ui/people/` is **seven files, all `.ts` and `.css`, zero assets** —
no image, no photograph, no traced outline. Grepping the twenty real 2026 surnames across
`src/ui/people/`, `Podium.ts`, `PressConference.ts` and `GarageScene.ts` returns **exactly
one hit and it is a doc comment**: `PressConference.ts:88`, `/** "Chassis morale", "Fan
rating", "Rivalry with Norris". */`, three example labels for a `PressEffect`. There is no
per-driver look override anywhere. Every face and every body comes out of a hash of an id,
which is what lets a real driver's **name** sit beside a generated face without the face
becoming an approximation of that person — and that separation is deliberate, because the
press-conference system puts sentences in these people's mouths.

### My Team (issue #23, landed on merged `main` 2026-08-03)

The mode the user asked for in their own words: *"You act as both the team owner and the
lead driver. You design the car livery, sign sponsors, choose an engine supplier, hire a
teammate, and build a racing empire from the ground up."* Budget, a cost cap, a factory
with three departments, an engine contract, a second driver, a livery editor, a newsroom.

**The chain is `WorldTeam.upgrades` → `performanceOf` → `specForTeam` →
`getTeam().performance`, and `TeamPerformance` is still the only channel.** `VehicleSpec.ts`
is unmodified and `MyTeam.ts` imports nothing from `physics/` or `render/`. Every
commission moves a field the simulation integrates: one concept project each moved
`clBase 3.128 → 3.231`, `icePowerW 556644 → 570998`, `baseMu 1.6405 → 1.6927`.

**What the merge nearly shipped.** The branch was cut before `ProfileStore` existed and
founded careers by writing straight to `SaveManager`. On merged `main` that saves the
bytes and files them under nobody: **a My Team career would have been absent from
"Continue" and from the driver rack the moment you left the tab.** Re-plumbed by hand
through `ProfileStore.saveCareer`; `main.ts` now makes no direct career write at all.
`shoot:myteam` asserts it end-to-end and **goes red when the one-line textual resolution is
restored** — three failures per viewport, "it was saved to disk and filed under nobody".

**Three probes that could not fail, all found and fixed:**
- **`probe:myteam` invariant 7 passed on a build with the factory disconnected from the
  car.** `startProject` drew its quality-control roll from the world's RNG stream, so a
  developing career and an idle one stopped racing the same championship and the check was
  measuring RNG divergence. With upgrades hard-disabled it read "1.0 constructors' points
  against 0.3" and **passed**. `Career.factoryRng` is now a separate stream: 3.4 vs 0.3
  working, **0.3 vs 0.3 and RED** with the same break. Cost: `probe:news` moved
  5595 → 5525 stories, attributed by reverting that single line and getting 5595 back.
- **`probe:news` checked a superset it hardcoded itself.** `Decision.screen` declared
  `'market'` and `'livery'`; `openDecisions` emitted neither, and both had a button label
  and a route wired up for a decision that could not exist. `DECISION_SCREENS` is now a
  runtime constant the union derives from, the probe reads it instead of restating it, and
  asserts every entry was **actually emitted** across 100 career-years. `'market'` gained
  the team-mate-out-of-contract decision its own doc comment had always promised;
  `'livery'` was deleted.
- **`audit:livery` could not go red.** It commented that its control shot "must be
  identical to `audit:car`'s `day-high--hero`" and never compared them. It now sha256s all
  three views and fails on a difference — proved by repainting the default livery and
  watching all three go red.

**Two real bugs the new coverage found:**
- **The cost cap could be crossed without a confirmation.** `upgradeFacility` charged the
  new level's upkeep to `ledger.facilityUsd` *after* the gate had approved the capital cost
  alone. Approved at $28.0M of headroom, spent $31.4M: **$138.4M against a $135.0M cap.**
  Now gated on `cost + extraUpkeep`.
- **The cap fine left no ledger trace**, and neither it nor the prize was inside any
  measurement window — both land inside `endSeason`, after invariant 2 closes and before
  the ledger is emptied. `Ledger.fineUsd` added, `TeamSeasonReport.closingLedger` carries
  the books across the audit, and the whole season now reconciles including the settle.

**Dead code removed** (the pattern that shipped twice before as `TIER_INFO.carPace` and
`alongsideLeft/Right`): `Career.renameTeam`, no callers; and `engineBreakFeeUsd`, which had
no callers while `signPowerUnit` inlined the same formula **with a different one** —
`Math.max(1, yearsLeft)` against raw `yearsLeft`. The exported copy was the wrong one: it
charges 45% of a season for tearing up a contract that has already expired.

`probe:save` gained a My Team case — 21 named fields and all 8 ledger lines, proved red by
dropping `ledger` from the encoder — and `SaveCodec.backfill` now defends the My Team
block, because one missing ledger line turns the cost cap into `NaN`, which compares false
against every threshold and so stops binding silently rather than throwing.

### Driver ratings, and the six screens that read them (issue #77)

> *"every image that I attached, i want that to that quality, the way that is, the way it
> looks, everything that I showed you and shared with you I want you to do it that way."*

Six frames — `reference/target/83.png`, `84`, `85`, `86`, `87`, `88` — and every one of
them is a **view onto a driver rating**, of which this game had none. So the order was
the model, then the market that prices it, then contracts, then the decorative half.
Building the panels first would have produced six beautiful screens with nothing true in
them, which is #13's trap (the podium, built and unreachable for weeks) and #62's (a
probe reporting "every screen renders" having walked fourteen livery buttons).

**`src/career/DriverRatings.ts` — a PURE PROJECTION, and that is the load-bearing
decision.** A rating is a function of the `WorldDriver` record the simulation already
races. Nothing is stored per driver, for anybody, ever. Sixty drivers with a stored
rating each is sixty chances for the stored number and the raced number to disagree, and
they would disagree the first time the off-season moved somebody's attributes. What IS
in the save (`state.ratings`) is the four things a projection genuinely cannot recover:
the rating at the last reveal, the rating after each past weekend, the goal the team set
at signing, and the lifetime counters the accolades count.

| shown | built from | who else reads that |
|---|---|---|
| `PAC` Pace | `skill` | `simulateRound` weight 0.36, `AIVehicleController` |
| `RAC` Racecraft | `racecraft` | wheel-to-wheel, `Stewards` |
| `AWA` Awareness | `tyreManagement`, less over-driving (`1 - aggression`) | `simulateRound` 0.04, `TrafficAwareness` |
| `FOC` Focus | `consistency` and `wetSkill`, less `narrative.pressure` | the race-day spread, the driver-error retirement term |
| `EXP` Experience | race starts, saturating | `valuation`, `prefersExperience` |

**It moves with results.** `Career.recordPlayerRound` applies a bounded per-weekend move:
pace against what the CAR was worth (a P12 in the worst car is a better weekend than a P6
in the best, and a model rewarding the P6 rates the seat), racecraft against the other
side of the garage, awareness for finishing, focus for delivering the result the car had
in it.

**`probe:ratings` — 3,436 checks, node only, not load sensitive.** Every input and every
seed is stated, so it says the same thing on a busy machine.

| section | what it measured |
|---|---|
| 1 | 75 drivers rated 52..93; RTG is the documented weighted mean of its own parts; five 99s make 99, which is the one arithmetic fact `86.png` pins down |
| 2 | a season of wins rates **64**, a season of last places **61**, a season of retirements **59**, and a career that never raced is **unmoved** |
| 3 | between two drivers **in the same car**, the higher-rated one finished ahead **69.3%** of 11,600 team-mate pairs over 1,200 simulated races |
| 4 | caps bind over **340 race starts** of nothing but wins |
| 5 | the market, the accolades and the recognition split are total — no NaN, the split always sums to 100, two unrated drivers do not divide by zero |
| 6 | **no file in `src/ui/` reads a raw driver attribute** |

**Section 3 is what stops the weighting being arbitrary.** RTG is not F1 Manager's formula
and the file says so rather than pretending: their three worked examples do not fit one
convex combination (`88.png` has Lawson at **93** from 49/83/78/87/98, which no weighted
mean of those five can reach). What ours can be held to is that it *predicts this
simulation*, controlled for the car, and that is measured rather than asserted.

**Section 6 found four real violations on this branch's own base.** `Paddock.ts:269`,
`TeamCreate.ts:226`, `TeamHQ.ts:486` and `TeamHQ.ts:508` — three of them printing
`skill x 100` under a column headed "Pace", none of them agreeing with each other, all
four a second rating that nothing kept in step with the first. This is
`TIER_INFO.carPace` and the pit panel's four derivations of one fact, in a third place.
All four now read the model.

**And it found three defects in its own author's model**, each fixed and each documented
at the line rather than quietly:
- **A cap that followed its own subject.** `capsFor` was `current + headroom`, which is a
  rolling window, not a ceiling: 340 starts of winning finished "at the cap" with the cap
  26 points higher than it began. A cap that cannot bind is a progress bar that cannot
  fill.
- **A focus rule that punished improvement.** Focus was measured against the driver's own
  recent ratings and rewarded a flat line, so a driver who was genuinely getting better
  registered as inconsistent every round: 340 wins finished with **FOC at 17**, from 64.
- **A pressure penalty written back into its own source.** `playerAsWorldDriver` bakes the
  pressure erosion into `consistency`, correctly, because that is the record the
  simulation races. `applyRoundToRatings` read that copy and wrote the moved record BACK
  to the profile, so the penalty was re-applied and stored every round. Same species as
  `narrative.departmentMorale` — a mirror written back into what it mirrors.

**Proved red two ways, both genuine runtime breaks.** `RATINGS_BREAK=static` puts the
driver back after every weekend — every counter still moves, every chart point is still
appended, the rating never changes — and takes section 2 to **6 failures**, headed *"a
season of wins rates 60 and a season of retirements rates 60"*. `RATINGS_BREAK=weights`
moves the whole overall onto experience and takes section 3 to *"the higher-rated
team-mate finished ahead only 59.3% of the time"*, **5 failures**. Section 4's cap has
**no** break switch and that is stated rather than faked: `applyMove` is the only writer
of a driver attribute in the model, so the only way to break the ceiling is to edit that
function, and a switch that edited it would be testing the switch.

**The save.** `SAVE_MINOR` 5 -> 6, `state.ratings` additive, `SaveCodec.backfill` defends
every field — the My Team block's treatment, for the My Team block's reason. A missing
counter is not a crash; it is an accolade bar of `NaN%` width, which CSS silently draws
at zero, so the screen tells somebody with eighty-six race starts that they have none and
never throws. `probe:save` gained the case. **Proved red by dropping the per-field
loop — 1 failure — and by dropping the whole function, 4.**

**The screens.** `src/ui/DriverDetails.ts` (one screen id, six sub-tabs — Contracts,
Accolades, Rivals, Recognition, Driver Ratings Graph, Driver Rating Comparison),
`src/ui/DriverMarketScreen.ts` and `src/ui/RatingsReveal.ts`, over `src/ui/driver.css`.
**All nine routes are in `probe:smoke`'s required set on the day they were written**,
which is the difference between this and every screen #13, #38 and #62 had to rescue.

**The old My Team driver market is REPLACED, not duplicated.** It was a `timingBoard` of
twelve rows printing `skill x 100`, and it was not `88.png`. Building the reference's
table beside it would have left the game with two driver markets disagreeing about what a
driver is worth. There is one now, at its own screen id, doing both jobs: a driver career
opens it to see where they stand, a My Team career signs the second car from it.

**Two unreachable methods are now reachable.** Section 7 recorded `Career.spendPrepSlot`
and `Career.declareRivalry` as built, documented and reachable from nowhere. The Rivals
tab has a **Declare** button and Recognition has *A morning at the factory*, which spends
a preparation slot through the existing method rather than reimplementing morale for a
fifth time.

**What is deliberately NOT reproduced from the reference, stated rather than substituted
quietly** — `reference/target/INDEX.md` asks for exactly this:
- **The flags.** `85.png`'s x-axis and `88.png`'s driver column are national flags; this
  game draws `nationPlateSvg`, three letters on the country's two colours. That decision
  is already made and argued in `DriverPortrait.ts` and is not re-litigated here.
- **The faces.** Every driver in the six frames is a likeness of a real person. Section 3
  permits real names as data and no reproduced likeness, so the figure is `figureSvg` —
  #22's body, the same one that stands on the podium. A real name sits beside a generated
  face and the face approximates nobody.
- **The overall's arithmetic**, for the reason under section 3 above.

**`probe:people` went 3,615 -> 3,623 and that is not a regression — it is the same guard
over four more files.** Sections 2 and 3 of that probe read every `.ts` under `src/` and
assert two things about each; this branch adds four source files, so it adds eight
checks. 0 failures either way, and the base was re-measured at 3,615 on this tree rather
than quoted.

### Tooling
- **`scripts/` is now typechecked.** `tsconfig.scripts.json` covers `scripts` and `audit`
  as a *separate* project — separate so `@types/node` cannot leak into `src/` and let
  browser code reach for `process`, `fs` and `Buffer` and still compile. Wired into both
  `npm run typecheck` and `npm run build`. **Proved it can fail** rather than assumed: a
  planted `const x: number = "string"` in `scripts/probeGamepad.ts` produced
  `TS2322 … Found 1 error` and a non-zero exit. The gap that let committed merge-conflict
  markers ship inside an audit script is closed; `check:conflicts` is no longer the only
  guard. (Issue #7, closed 2026-08-03.)
- **The `probe:hudtext` diagnosis in this document was wrong.** It was recorded here and in
  issue #5 as "an engine call site that never fires (`RaceEngine.ts` ~2525)". Issue #28
  establishes that the call site is working code: the probe builds a race with
  `playerIndex: 0` and never writes `engine.playerControls`, so its player car parks on the
  grid, the stopped-car bug freezes the whole field, and nothing happens that would file a
  bulletin. **An agent sent to that call site will find nothing wrong.** Confirmation that
  fixing #28 turns the probe green is pending on the #28 branch.
- **Two probes were passing a broken feature, and one of them still would be.** `probe:banking`
  computed the asphalt height as `elevation + bankHeight(lat) + ROAD_SURFACE_Y` and compared it
  against `bankedCarGroundY` — both sides of that comparison are the placement rule, so it was
  green with the banking taken out of the road *mesh*, green with every car placed by the flat
  rule, and green with `bankHeight` stubbed to return zero. It now raycasts the drawn triangles,
  reads the drawn cross-slope against the surveyed banking datum, and forbids the flat rule
  outside `TrackMesh.ts`; all three breaks were performed and all three now report. **When an
  item in §7 is closed, check the probe named in it can still fail** — a fix that lands with a
  tautological probe is a fix nothing is holding.

### The effects on and around the car — issues #11, #34, #19

Four separate defects, one subsystem, and **the thing that found three of them was building
the measurement first**. §3.1 and §3.2 both, in one piece of work: every one of the four had
already been "fixed" in a comment, and the comments were describing intentions.

**`probe:effects` — 77 checks, five sections, 11 circuits.** It exists because the complaint in #11 is
*"sparks don't fly until like the car is braking so idk why they are CONSTANTLY flying"*
and *"f1 cars don't leave marks unless they lock up"*. Both are claims about an effect
firing WHEN IT SHOULD NOT, and a probe that asserts "sparks were drawn" passes **more
comfortably on the broken build than on the fixed one** — the broken build drew them on
every straight of every lap. So `EffectsDirector` now publishes, per car per frame, the
emission counts AND the physics state that was supposed to have caused them (`FxFrame`),
and every section asserts in both directions.

**1. Sparks were still constant on three circuits, and the trigger was measuring the wrong
thing.** Moving the trigger onto `plankLoad` (already on `main`) took the duty cycle from
"every frame above 160 km/h" to 1.2–15.4% of a lap, and on eight circuits that was the end
of it. `probe:effects` found the other three:

| | longest unbroken shower | duty | duty above 200 km/h | sparks/lap |
|---|---|---|---|---|
| Suzuka, before | **10.35s** | 0.154 | 0.440 | 1018.8 |
| Zandvoort, before | 7.45s | 0.120 | 0.421 | 750.2 |
| COTA, before | 6.13s | 0.028 | 0.114 | 222.8 |
| Suzuka, after | **3.40s** | 0.111 | 0.317 | 688.8 |
| Zandvoort, after | 3.38s | 0.105 | 0.368 | 595.2 |
| COTA, after | 1.98s | 0.021 | 0.084 | 148.6 |
| Bahrain, before / after | 0.03s / 0.12s | 0.027 / 0.026 | 0.083 / 0.079 | 166.8 / 157.4 |

The whole calendar, after: longest shower **0.03s (Jeddah) to 3.40s (Suzuka)**, duty
**0.006 (Spa) to 0.111 (Suzuka)**, duty above 200 km/h **0.014 to 0.368**, sparks per lap
**43 to 689**. **77 ok / 0 failed.**

A ten-second unbroken shower is a car with a permanent flame under it, and *"they are
constantly flying"* was still literally true at Suzuka. **The cause was not a bug in
`plankLoad`.** Measured over three laps (`scripts/diagPlank.ts`): the plank is in contact
for **23.1% of a Suzuka lap with a non-zero median load of 0.50**, against **7.2% and
0.107 at Monza**. Suzuka's esses genuinely hold a 2026 car's floor down for seconds at a
time and the ride-height model is right about that.

What was wrong was treating CONTACT as the thing that strikes a spark. It is not: a skid
block already down under steady load is *polishing* the road — that is what the
mirror-smooth strip through a fast corner is — and the sparks come off it as it BITES. So
the trigger is now the load's rise above its own 1.4s mean, not its level. A steady drag
settles to 15% of the load and falls under the gate; a strike from 0.2 to 1.0 gives 0.83
and throws everything the emitter has. **The time constant is the whole number**: at 0.3s
it tracks the strike itself and the longest shower on the entire calendar collapsed to
**0.02s — a single frame**, a strobe rather than a shower. At 1.4s the variation the esses
work on still reads as a bite and a genuinely constant load washes out inside three
seconds. It is applied as `1 - exp(-dt/tau)`, so it is the same at 30 and 144fps.
The emission RATE went 90 → 200 with it and is labelled as what it is: a look parameter
that says how much, never whether.

**2. Rubber. Already correct, and now measured rather than asserted.** Field-wide, three
laps, twenty cars, eleven circuits: **26.9–56.6 quads per car-lap**, **zero quads laid by
any tyre that was neither locked nor spinning**, and — the assertion the broken build
cannot pass — **the quietest car in every field of twenty laid 0.0 quads a lap**, i.e.
somebody gets round without marking. Against a broken build painting continuously at
`4 × length / 0.28m`, which is about **60,000 quads a lap at Spa**. And the other
direction, because "does not fire" is satisfied perfectly by a deleted emitter: a staged
full-brake stop from 200 km/h through the real physics produces **peak lock-up 1.000 and
544 quads**.

**3. The purple, measured off the shader rather than off a screenshot.** Both terms that
made it are gone on `main` and this is what holds them there: **0 single-channel fetches of
the frame buffer** in the grade shader (a chromatic split is the only reason anything ever
reads one channel of a frame), and the radial blur's worst-case tap spacing is **1.36 px on
a 1920px frame** against a 3 px bar — taps that far apart merge into a smear; the artefact
was **9.3 px**, which is eight copies of a car. `FX_BREAK=chroma` and `FX_BREAK=blur`
re-introduce each from the probe side.

**4. #19's brake light does not exist and must not be built.** *"Brake lights do not
respond to braking."* They cannot: the phrase "brake light" appears nowhere in the 2025 or
2026 Technical or Sporting Regulations, and reference `90.png` — Bahrain at night, on
slicks — has no lamp lit on either car in the frame. What the report is actually looking at
is real, though, and it was **backwards in the code**: `Renderer.syncCars` lit the lamps
from the tyre and applied a free-running 2Hz sine **whenever they were on**, so a wet lap
pulsed for its whole length and braking did nothing. The real unit is the other way round —
steady when switched on, flashing while the MGU-K is recovering, which happens under
braking. `ersHarvestW` was being computed every physics step and **read by nothing**.

`src/render/RearLight.ts` now owns the rule, with no THREE and no renderer state so the
probe drives the real thing: on for intermediate or wet tyres (**Sporting B1.5.5(a)**, 2025
Art. 26.11), on when the Race Director declares low visibility (reference `77.png`; Event
Notes, not an article, and said so), steady at level 1, flashing at 4Hz above a third of
MGU-K peak. Measured: **0 rising edges a second when merely on** (it was 2 a second), **4
when flashing**, dry-and-braking **off**, recovered wreck **off**.

**5. Three rain lights were plain red quads AND two of them were genuinely floating — the
two halves of #34 are the same object.** The endplate pair were `PlaneGeometry(0.072,
0.030)` at x = ±0.414, z = −2.428. The endplate they are supposed to be inside has a
half-width of **0.010** at its last station: a **20mm-thick plate carrying a 72mm lens**,
so 26mm of it hung in clear air on each side, **8mm behind the trailing edge, touching
nothing**. C14.3.3 puts them within the endplate BODY. They are 30 × 50 × 14mm lenses now,
recessed 4mm proud of a **rain-light pod** lofted out of the plate's trailing edge; the
central one is 56 × 24 × 12mm recessed into the crash-structure moulding with 8mm of carbon
bezel round it. Depth comes from `roundedBar`; the falloff is **vertex colour**, so one
material still switches all three — one circuit, as on the car — and no shader is involved.

**And `probe:carrig` could not see any of it.** The lenses were built inside `buildCar` and
existed nowhere else, which is exactly the blind spot issue #47 lost the over-wheel cover
in. `REAR_LAMPS` is now one table read by both `buildCar` and `carPartsForProbe`, so the rig
probe holds them to the same rule as everything else: **146 parts, all intersecting the
part they are bolted to, 1 cluster** (was 141).

**6. Per-team wing actuation was built, probed, and reached nobody.** *"Ferrari opens up
differently than Mercedes does which is different than Red Bull etc."* Four archetypes
existed with the 2026 articles sourced against them, and `probe:activeaero` measured all
four. `TEAM_ACTUATION` was keyed on `apex`, `scuderia-rosso`, `meridian`, `albion`,
`aurora`, `vantage`, `northstar`, `lumen`, `kestrel`, `brava` — **the fictional grid this
project carried before the real roster landed in `src/data/roster/`** — so
`actuationForTeam('ferrari')` matched nothing and fell through to `?? 'central'`, **eleven
times out of eleven**. Every car on the grid ran the same wing.

`probe:activeaero` could not catch it because it iterates `ACTUATION`: that answers "are
there four solutions", not "does any car run one". `probe:effects` §5 asks
`actuationForTeam` for every id in the real roster: **11 teams, 4 distinct solutions,
largest group 3**, and every archetype has at least one team. `FX_BREAK=teams` forces the
old answer and takes the section red.

**The regression set, run on this branch at load average 17–23** (several other agents'
headless Chromes were on the machine throughout): `typecheck` both projects **clean**;
`probe:effects` **77 ok / 0 failed**; `probe:carrig` **146 parts in 1 cluster**, all bolted,
up from 141 because the three lenses and two pods are new parts it can see;
`probe:activeaero` **exit 0**; `probe:debris` **exit 0**; `validate:world` **exit 0**;
`probe:weather` **2 failures, the known #42 dry-line pair, confirmed identical and not
added to**; `probe:grain` **132 ok / 0 failed**; `probe:graphics` **72 ok / 0 failed**.
**`probe:renderperf` was skipped and the reason is the load average**, which
PROJECT.md's own rule puts three times over the threshold at which its numbers mean
anything.

### #9 re-measured on merged `main`, three years after the last time anybody did

*"Cars judder: no interpolation between physics steps."* Three separate pieces of work
claim to have answered it — #9 built `updateRenderPoses`, #54 found the height was still
stepped, #10 found the safety car was still stepped in all three axes — and **nobody had
re-run the original measurement on the merged tree.** An issue that three fixes have been
aimed at is exactly the kind that stays open because everybody assumes somebody else
closed it. Run on this branch's base, which is `main`:

| what juddered | probe | stepped | interpolated | bound |
|---|---|---|---|---|
| a car in PLAN — #9's own complaint | `probe:framerate` RENDER SMOOTHNESS | **200.0%** drawn-step spread at 120fps, **2.00× consecutive-frame jump** | **0.0%** at every steady rate 19–120fps, `rmsErr` **0.0000** | — |
| the world's HEIGHT — #54 | `probe:framerate` WORLD SMOOTHNESS | **125.1mm** worst per-frame second difference (spa chase 85fps) | **12.0mm** worst (zandvoort driver 50fps) | 20mm, derived from the 3.00m polyline the road is stored as |
| the SAFETY CAR — #10 | `probe:neutral` | **55.7mm** worst (spa 50fps) | **3.8mm** worst | 20mm, 22 rows, all clear |

`probe:framerate` exits 0 with *"PASS — the drawn world is a continuous function of time
vertically as well as in plan"*; `probe:neutral` exits 0 with *"Neutralisation
validated"*. Every circuit, both frame rates, all three axes. **#9 is closed on the
numbers.**

Two residues are printed rather than swallowed and neither is #9. The two non-zero
interpolated rows in the plan table are each **one frame of hundreds** and are traced:
144fps loses frame 2, because the clock latches its origin on the first advance and the
first interval has no previous state to interpolate from; 15fps loses frame 18, where the
rate is exactly the eight-step ceiling and the accumulator is discarded — that is
mechanism C, the simulation genuinely stopping, and interpolation can draw a stall
smoothly but cannot un-stall it. Bahrain measures 4.2mm stepped and 4.2mm interpolated in
the height table and that is correct: it is flat, and there is no gradient for a staircase
to be a staircase OF. **Do not verify #9 at Bahrain or Monza.**

### The halo is PAINTED now, and the metric that was obviously right was wrong (issue #34)

> *"the halo is also floating atp?"*

**It is not floating and it never was, and §7 said so in advance.** `probe:carrig`'s
bolted-joint section is volumetric with no tolerance in it — a genuine joint measures
zero, not "within 10mm" — and the hoop, the pillar, the pillar root and both mounts are
inside it at **146 parts in one cluster**, unchanged before and after this work. What the
eye reads as a detached part is a **missing edge**: the whole assembly took the `trim`
swatch at `0x1e222a`, and against a night sky, a dark grandstand or a shaded pit straight
a near-black tube has nothing to be attached BY.

**Both reference frames disagree with the black arc, and they settle three questions
rather than one.** `76.png` — the Zandvoort onboard the user called *"the best image"* —
enlarged around the crown shows (a) the band is the **team's own colour**, (b) it covers
the **upper part of the section only**, with the underside black, and (c) **the forward
pillar is not painted**. `90.png` has an Aston's halo in the car's own green. In this
project's data model both are the same rule: Mercedes' `colour` is the teal and Aston's
is the green, so **the halo takes `spec.colour`**.

- **A thirteenth swatch, and the atlas grew a row for it.** `Livery.ts` repaints twelve
  flat swatches AFTER `stampBrand` lays down a supplied `livery.png`, deliberately, so an
  author's atlas cannot recolour a wishbone or a visor. `halo` is the thirteenth and goes
  in the same loop, so that ordering is untouched — and `probe:assets` still measures
  **37 ok / 0 failed**, byte-identity intact. Twelve names fitted a 6×2 grid exactly, so
  the grid went to 6×3 rather than the region growing downward into the airbox panel at
  v = 0.20. **`halo` sits immediately after `trim` and that adjacency is load-bearing**:
  the hoop is ONE tube carrying TWO swatches, so the triangles across the paint line have
  a vertex in each cell and the rasteriser interpolates between the two cell centres.
  Neighbouring cells make that a hard edge between two flat fills; anywhere else on the
  sheet and the paint line acquires a band of tyre black and rim silver in the middle.
- **The split is read off the NORMAL, not off the section parameter.** `TubeGeometry`
  lays its rings on a Frenet frame whose phase follows the curve, so "a quarter of the way
  round the section" is not reliably the top of anything on a hoop that climbs 200mm.
  `setFlatUVSplit` takes the y of the outward unit normal. `HALO_PAINT_MIN_NY = 0.40`,
  and it is measured off `76.png` rather than chosen: the section is an ellipse
  `HALO_SQUASH` (0.78) as deep as it is wide, whose normal at t degrees off horizontal has
  `n_y = sin t / sqrt(0.78² cos² t + sin² t)`, so 0.40 is t = 19° and the painted arc is
  **142° of the section's 360 — 39 per cent of its perimeter**, which is the reference's
  band. **No geometry moved**: `HALO_PATH`, `HALO_R`, `HALO_SQUASH` and `HALO_PILLAR` are
  what `probe:framing` projects and none of them is touched.
- **One team of eleven does not get its body colour, and the floor it fails is derived.**
  The hardware black being replaced is `0x1e222a`, relative luminance **0.132**; a paint
  darker than the bare part it goes over is not a paint. Cadillac's `0x1c1c28` is
  **0.113** and takes its own gold accent. Every other body colour is above the floor,
  Ferrari's `0xe8002d` at 0.206 and Audi's `0xbb0a30` at 0.198 included, and keeps it.
- **`probe:halo`, and the reason it is a new probe rather than a line in an old one.**
  Eight harnesses already photograph this object and not one could have caught this.
  `probe:carrig` asks whether parts touch. `probe:framing` asks where the hoop lands.
  `probe:grade` measures four statistics over a whole region and a 1.4m arc is about 1%
  of the frame. `audit:car` writes a PNG for a human to look at, which is §3.1's
  definition of not measuring. The crown is found in a finished frame **by its own swatch
  UV** — an unlit mask over a black scene, so it is occlusion correct and there is no
  second copy of where the halo is — and the world behind it is what is left near it and
  outside the car's own silhouette.

**THE METRIC THAT WAS OBVIOUSLY RIGHT WAS WRONG, and this is the part worth keeping.**
The complaint is *"segments of it disappear"*, which is a statement about the EDGE, so the
first version of the probe walked the crown's outline and bounded the fraction of it with
no luma step across it. Both arms, 44 configurations each:

| | fixed | with #34 put back |
|---|---|---|
| fraction of outline with no visible step, mean | **2.3%** | **6.6%** |
| worst configuration | 26.3% (monaco day driver) | 33.8% (interlagos day cockpit) |
| configurations over a 20% bar | **1 of 44** | **4 of 44** |
| halo's own luma, lowest of 44 | **81.2** | 1.6 |
| halo's own luma, highest of 44 | 183.0 | **70.3** |

The means separate by 2.9× and **no row-wise bar separates them at all.** The row that
settles it is `monaco day driver`: painted, it measures 26.3% with the halo at luma 82.6
against a background of 72.4; unpainted, **7.7%** with the halo at 13.8 against 83.8.
Monaco in daylight is a mid-grey city, an orange halo lands on the same luma as the
buildings behind it, and **a black halo has a stronger luma edge there than a painted
one**. That is a true measurement and it is not a defect — what makes a painted halo read
on that frame is hue, and luma is blind to hue by construction. **A bar set to make that
table pass would have been a bar fitted to the answer.**

**THE SECOND METRIC WAS ALSO WRONG, AND SECTION 3 IS WHAT FOUND OUT.** The obvious repair
is to assert the defect as §7 stated it — *"painted `trim` `0x1e222a`, luma 34/255"* — as
an absolute floor on the halo's rendered luma. It separates the two arms perfectly: broken
1.6..70.3, fixed 81.2..183.0, and 75 sits in the 10.9-level gap. It is still wrong,
because **all 44 of those rows are the same car.** Moving the camera to nine other cars on
the same grid found three painted exactly as the reference says that draw at **57.6, 51.5
and 44.0** — a purple, a navy and a dark red. A dark car has a dark halo; `90.png`'s Aston
is one. A floor set off the brightest livery on the grid is not a stricter probe, it is a
probe demanding that three liveries be bleached to satisfy an instrument.

**WHAT SHIPS IS THE PAIRED DIFFERENCE.** The frame is drawn twice in one session — once as
it ships, once with the halo cell of the REAL atlas overwritten by the REAL trim cell,
colour and surface map both — and the halo's luma is read from each. Livery, circuit,
ambience, exposure, tone curve and camera are identical between the arms by construction,
so what is left is the paint, and on a build carrying #34 the two texels are the same texel
and the lift is **0.0 exactly**. The bound is **3 display levels and is a NOISE FLOOR
rather than a quality bar**, and the probe says so at length: 20 was tried and the three
dark liveries fail it while being correct, so they are counted and printed as a residual
instead of being buried under a bar fitted to the answer (§3.3). The replacement colour is
read out of the trim cell rather than restated, so a probe that outlives a change to
`0x1e222a` cannot keep passing against a stale constant.

**PROVED IT GOES RED.** `HALO_BREAK=1` — which is `?haloUnpainted=1`, so it drives the real
`swatchColour` rather than the probe's own repaint — over the same 52 measurements:
**lift −0.1 .. 0.1**, `52 of 52` red, exit 1, with the halo's absolute luma back down to
**2.3 .. 70.4**. The ±0.1 is the whole numerical noise budget of the paired arm, measured
rather than assumed, and it is what the 3-level bound has under it.

**The run that ships**: `44 ok / 0 failed, plus 8 ok / 0 failed across teams`, exit 0.
Lift over 52 measurements **7.9 .. 140.9**; absolute halo luma **81.1 .. 183.0** over the
44 in-frame rows; the reported edge fraction mean **3.2%**, worst 18.7% at
`jeddah night driver`; **2 of 52 lift by under 20** and are named in §7. Taken at a load
average of 300+ on a ten-core box, which §8 puts far past the point where a number means
anything — but every quantity here is a deterministic render read back in the same frame,
not a stopwatch, so the only load-sensitive input is the resolution scaler and the run
prints what it settled on per circuit (1.00 on eight, 0.95 on two, 0.89 at Interlagos).

**Two holes found and closed while measuring, both of the kind that do not announce
themselves.**

- **The first mask was measuring the paddock.** Built out of the shell's own material
  class with the colour set to black — which is what `probe:grain` does for the road — it
  was not black: a physically-based material still carries the dielectric Fresnel term, so
  under Bahrain's night rig it reflected about four per cent of a bright environment back
  over the mask's 110-level threshold on every up-facing surface in frame. It reported a
  "crown" of **368,725 px where the same camera in daylight saw 89,396**. The mask is now
  built from the one unlit material class in the scene, found by duck-typing
  `isMeshBasicMaterial` because a production bundle has no class names left, and the
  render is bracketed by a save/restore of `scene.background`, `autoClear` and the render
  target — all three of which the real frame leaves in a state that would ruin a mask
  silently.
- **The camera sat behind ONE car for all 44 rows.** A bound met by the brightest livery
  on the grid says nothing about the darkest, so section 3 moves the camera to nine other
  teams' cars in the same session and asserts the same bound, and section 1 checks the
  paint rule for all eleven teams in node.

**Regression set on this branch.** `typecheck` both projects clean; `probe:carrig`
**146 parts in 1 cluster**, all bolted, unchanged — as predicted, it is green through both
the broken and the fixed halo, which is exactly why `probe:halo` had to exist.

### The race-control strip, element by element against `77.png` (issue #15)

> *"this doesn't look good, I showed you an image of the FIA, you should replicate that
> font and color and completely."*

**Three passes had settled this by eye and each believed it had copied the reference** — a
rounded card with a yellow edge, then a navy strip, then a navy strip with a prefix. §7
carried the full difference list, measured by the #34 agent, who could not fix it because
`Hud.ts` was held. The list is now done and there is a probe under it.

**The reference, decoded rather than described.** `reference/target/77.png` is 1200×673 and
the strip is x 336..863, y 53..137 — 528 × 84. Its edges are the hue and luma steps on a
clean row above the type (y = 60) and a clean column inside the left block (x = 345), and
every number below comes out of `scripts/lib/png.ts` on **every run of the probe**, not out
of this file:

| | `77.png` | ours, after |
|---|---|---|
| flag block | **0.095** of the strip's width, red `#d11b15`, device near-black ON it | 0.097 |
| mark block | 0.097, black, roundel white | 0.097 (ends 0.193 vs 0.192) |
| message | 0.710, ground `#1f1f21` — a NEUTRAL near-black | ends 0.903 vs 0.907, ground `#1f1f21` |
| numeral block | 0.095, red `#d31b14` | 0.095, `#d21b14` |
| headline | the flag state in that red, 2 lines, cap 0.149 of the strip | `#d21b14`, hue 2° against the reference's 3° |
| instructions | `#ffffff`, ONE PER LINE, cap 0.131 | `#ffffff`, one element per field |
| the prefix | none | none |

**`.hud-control.tone-urgent` HAD NO STYLING AT ALL**, which is the one item on §7's list
that is a defect rather than a styling gap: a red flag and a track-limits note were the same
graphic. One custom property, `--strip`, now carries the tone into the flag block, the
numeral block and the headline together — the reference's red for `urgent`, the signal
palette for `warn` and `info`, which is what a broadcast does because the strip is the
flag's colour.

**THE NUMERAL IS NOT WHITE, AND THIS FILE SAID IT WAS.** §7's table and `TESTING.md` both
recorded *"a large white numeral"*. The block's own histogram is **3,531px of red against
62px of near-black**, and the brightest pixel anywhere in it is `#c32426`. The probe derives
the direction from the frame on every run, so it cannot inherit that mistake. **§8's rule
about re-running a number before quoting it applies to numbers read off a picture too.**

**`probe:hudstrip`, and why it is a browser probe.** `probe:hudtext` checks what
`raceControlCard` RETURNS and passed for the entire life of #15, because **not one of the
seven differences is a difference in the words**. `shoot:panels` checks that the card
overlaps nothing, and a card in the wrong colour overlaps nothing. Six sections, 46
assertions, three frame shapes, on the model of `probe:tower` §5 against `68.png`.

**§4 IS A PAIRED ARM, after `probe:halo`.** The obvious test for "does `tone-urgent` style
anything" is to grep the stylesheet for the selector, and that tests the instrument: a
selector can exist and resolve to the same computed value, a rule can be overridden by a
media query, a custom property can fail to cascade into a child. So the probe raises **the
same message at three severities in one page** and asserts the RESOLVED colours differ. On a
build carrying #15 all three resolve to one string and the section is 0 for 3.

**PROVED RED FOUR WAYS**, each putting one row of §7's table back in the page:

| | failures | what it named |
|---|---|---|
| `HUDSTRIP_BREAK=prefix` | **1** | `the strip reads "RACE CONTROL: RED FLAG RACE SUSPENDED…"` |
| `HUDSTRIP_BREAK=ground` | **1** | `the message ground is #0a1738 and the reference's is #1e1e20` |
| `HUDSTRIP_BREAK=tone` | **8** | three colour rows plus all four paired-arm comparisons |
| `HUDSTRIP_BREAK=seq` | **9** | the block, its edge, and every frame shape |

**Two things the probe found that nobody had listed.** Two media queries padded
`.hud-control` ITSELF rather than its body, which insets the four butted blocks from the
plate's own edge — measured at **0.127 of the strip against the reference's 0.095** on a
landscape phone, which is 9px of padding on a 284px strip. Invisible while the plate had
exactly one child with its own padding; structural once it has four. And the instruction
type there was **0.77 of the headline against the reference's 0.92** — the instructions had
become a footnote on the one frame shape with the least room to read them on.

**Green:** `probe:hudstrip` 46/0 · `probe:hudtext` PASS (and three new assertions in it:
the split lines, no separator, no prefix) · `shoot:panels` **0 rail + 0 mirror**, unchanged
· `typecheck` · `build`.

### The front wing is PAINTED, and the fix the issue named was the smaller half (issue #8)

> *"the front wing and the front is so big versus the back wing is super tiny."*

**AND IT IS NOT BIG.** `probe:carrig` and the Appendix 1 block in `CarMesh.ts` both say so:
1950mm of span and 689mm of chord are the regulation numbers and the plate's outer skin sits
at 975mm, which is the wing's own limit. The issue's second paragraph is the real complaint
— *"The problem is mass, not size: three of four elements plus a 660×410mm endplate each
side are near-black, so from above it is the largest dark object on the car."*

**One swatch, no vertex moved**, which is #34's method exactly. `wingpaint` is inserted
after `carbon` in `SWATCH_ORDER` and the grid stays 6×3 — the third row #34 added had five
free cells and this took one, which is the whole point of having grown it to a round number.
**Two adjacencies in that list are now load-bearing**: `trim`+`halo` (they move from indices
3,4 to 4,5 and are still neighbours in row 0) and `carbon`+`wingpaint`, for the same reason
— both users of `wingpaint` are one shell carrying two swatches, so triangles straddle the
paint line and the rasteriser interpolates between the two cell centres.

**It is also why the elements do not simply take `body`**, which is what `wingpaint` resolves
to for nine teams of eleven: `body` is at index 0 and `carbon` at 2, so a straddling triangle
would interpolate straight through `accent` and every element's paint line would acquire a
band of the team's flash colour down the middle of it.

**What it paints, read off `reference/target/90.png`** — the Bahrain night frame whose Aston
front wing fills the bottom-left corner at 660×244 pixels, enlarged 3× and 7×:

- **the OUTER face of each endplate**, the inner face staying carbon. The frame looks down on
  the wing from above and inboard, so what it shows of the left plate is precisely the face
  that is NOT painted, and it is bare near-black over its whole area.
- **the UPPER surface of elements 1–3**, the undersides and slot gaps staying carbon. Every
  element's upper surface in that frame is the car's own green.
- **not** the footplate, the flick, the strakes or the nose-to-wing fairing. Element 4 keeps
  `body` and the diveplane keeps `accent`; both were already right.

`setFlatUVSplitX` is the endplate's half — `setFlatUVSplit`'s sibling, split about the car's
CENTRELINE instead of the horizon. It is a second function rather than a parameter because
"outward" has no absolute meaning in x: it is −x on the left plate and +x on the right, so
the caller has to name the side. The floor is on |n·x̂| rather than a sign test, so the
wrapped edge of the plate stays carbon — a sign test paints up to a zero-width line and puts
a hard colour seam on the plate's own silhouette.

**THE ISSUE'S OWN SUGGESTED FIX IS NOT ENOUGH, AND MEASURING IT IS WHAT SHOWED THAT.** This
file and the issue both said *"the honest fix is livery on the endplate outer face"*. That
was done first, and then `probe:frontwing` measured how much of that face a player ever sees,
on a 1280×720 frame:

| camera | front wing in frame | of it, painted |
|---|---|---|
| `chase` — the player's DEFAULT | **339px, 0.037% of the frame** | **0** |
| `tv` | 152px | 0 |
| `trackside` | 130px | 40.6% |
| `drone` | **20,138px, 2.19%** | **55.8%** |

The outer face points sideways at the front axle and almost every lens in this game is
behind or beside the car. **A fix nobody can see is not a fix.** What a player looks down on
is the elements — which is what the issue actually says, *"from above"* — so the elements are
painted too, and `drone` is where the pass is measured because `drone` is the elevated lens.

**The metric is a PAIRED ARM**: the same frame twice in one session, the `wingpaint` cell of
the REAL atlas overwritten by the REAL `carbon` cell in colour map AND surface map, the
replacement read out of that cell rather than restated. **The bound is 3 display levels and
it has never been moved.** What moved twice is *what is measured*, and a measurement forced
it both times.

**THE INSTRUMENT WAS WRONG FIRST, and the break arm is what found it.** `Renderer.render`
calls `director.update` every frame and `drone`, `tv` and `trackside` are all time-based, so
the eight settling frames between the two reads MOVED THE LENS. On the broken arm, where the
true lift is zero by construction, luma came back **4.1..5.7 instead of 0** — most of the
way to the fixed arm's 6.6. Chroma was clean at −4.2..+2.6, because a small camera move
changes shading far more than it changes hue. **The fix is to freeze the director for the
pair, not to raise the luma bar to 6** (§3.3). With it frozen the broken arm reads **0.0
exactly** on every row and every channel.

**AND THEN THE FIRST FULL SWEEP FAILED ELEVEN ASSERTIONS, EVERY ONE OF THEM A LUMA FIGURE
ON A PART IN SHADOW.** The row that settles it: `interlagos day drone` draws **23,279 pixels
of front wing at a mean luma of 5.8, against 2.9 with the paint taken away** — the paint
DOUBLES the brightness of the part and fails a three-level absolute floor, because three
levels out of 255 is a large fraction of five. `probe:halo` never meets this, because a halo
is up in the light against the sky and a front wing is at ground level inside the car's own
shadow.

**So CHROMA is asserted and LUMA is reported, and that is a measurement rather than a
loosened bound.** What changed is that a NEUTRAL — carbon `#0f1115`, chroma 6 — became a
team's HUE. Whether that raises chroma depends only on whether a hue arrived, which is the
thing under test; whether it raises luma depends on how light that team's colour is and how
much light is on the part, and **#34 already established by measurement that a dark livery
legitimately produces dark paint** — which is exactly why `probe:halo` reports Kestrel at
15.5 and Brava at 8.1 as residuals rather than failures. A luma bar here would be a bar on
the roster and on the lighting. **This is the mirror image of #34's own finding**: that pass
learnt luma is blind to hue and could not see a paint that was there; this one learnt luma
is confounded by exposure and calls a paint that IS there absent. Both times the answer was
to measure the channel carrying the signal.

**And it asserts on the PAINTED SURFACES**, which is the region `probe:halo` asserts on too
— its crown, not the whole car. The whole assembly's lift and the fraction of it that is
paint are printed beside every row, so a fix that lit up its own mask and left the object as
dark as it was is still visible to a reader.

**The run that ships.** 11 circuits × day/night × 4 cameras: **34 of 88 rows measured**, the
other 54 having too little of the wing or of the paint in frame and every one of them named.
**Chroma lift 22.2 .. 139.6, median 74.5**; luma lift 2.9 .. 46.5, median 19.5, reported.
All eleven teams on one grid from `drone`: **35.2–58.2% of the wing's visible pixels are now
paint**, chroma lift **10.6 .. 111.6**.

**PROVED RED.** `WING_BREAK=1` is `?wingUnpainted=1` — the real `swatchColour` path, not the
probe's own repaint — and it takes every measured row and all eleven team rows to **0.0
exactly**, exit 1.

**Regression set.** `probe:carrig` **146 parts in 1 cluster**, unchanged — as with the halo
it is green through both the painted and the unpainted wing, which is exactly why a new
probe was needed. `probe:assets` **37 ok / 0 failed**, byte-identity intact: the swatch loop
still runs AFTER `stampBrand`, so a supplied `livery.png` cannot recolour a wishbone, a
visor or now a wing element. `probe:halo` **44 ok / 0 failed plus 8 ok / 0 failed across
teams** — the target number, and it matters here because `wingpaint` moves the `halo` cell
from index 4 to 5; the `trim`+`halo` adjacency is preserved and the probe reads
`swatchUV('halo')` at run time, so it followed. `audit:livery` **OK**, all three control
shots sha-matching `audit:car` (`00553a7f` / `293f4f18` / `6beb73e6`) — which is a flake
that did not fire rather than a fix, and §7's warm-up defect is still there.

---

---

## 7. What was still wrong on 4 August 2026 (today's list is 0.6)

### In flight on 4 August (none of it is running now)
| Area | What |
|---|---|
| Pit stop | Crew, choreography, release light, the barrier/overshoot bug, crew quality as a career parameter |
| Front end | First-run, profiles, menu, settings, the whole visual language, making cinematics reachable. **It now has automated coverage for the first time — `probe:smoke`, issue #62. Everything merged before that was merged with a probe that had never opened any of it.** |
| Graphics tiers | Three tiers, four switches, an adaptive `auto` and `probe:graphics` **landed** (§6, issue #29); the one-way latch that made `auto` a ratchet **fixed and probed** (§6, issue #73). What remains: the menu's second GL context is still `high`-only (`Renderer.menuQuality`); what shadows actually cost is still unmeasured; the demotion notice names the route to the Video tab in text rather than offering a button, because a button would have to reach into `main.ts`'s screen router — see below |
| Graphics tiers | Three tiers, four switches, an adaptive `auto` and `probe:graphics` **landed** (§6, issue #29). The near-field road grain (#48) **landed** with it — `probe:grain`, 132 configurations, and the surface-detail normal map is band-limited by construction now. What remains: the menu's second GL context is still `high`-only (`Renderer.menuQuality`); what shadows actually cost is still unmeasured |
| Radio/HUD | FIA banner, VSC/SC endings, post-session boards, tower row count, damage panel, tyre block to the right. **The retirement flow, the radio card and per-team principals have all landed — see §6. So has the mirror keep-out (#49/#50/#31): `MIRROR_PANES` re-derived against a camera that rides the car, `probe:framing` 113 → 5, `shoot:panels` 9+2 → 0+0.** The FIA banner (#15) has **LANDED** — see §6, "The race-control strip, element by element": no prefix, the flag state in the reference's red, the numeral block, and `tone-urgent` styled at last, with `probe:hudstrip` measuring it against a `77.png` that is decoded on every run. What remains on that panel is the DECISION variant, which `77.png` carries no example of |
| Radio content | **The writing pool, issue #61.** #21 took 13 authored exchanges to 41 and built the rotation that stops them repeating, but the pool is still small for a race distance and only the *situations the game already models* have lines at all. *"make the radios legit and smart think of it like a genuine interaction"* is a content model, not a string count |
| Safety car | **All of #10 has landed — see §6.** The vehicle exists and leads the field, `validate:flags` passes, the lap counter advances (`regress:laps` asserts it in both directions), `probe:neutralsteer` reads 0 reversals and 0 pedal jumps, and the safety car is now drawn from an interpolated pose. What the work found instead was the fuel model, and that is in §6 too |
| Race authenticity | ~~Sparks/skid marks/brake lights/DRS flaps~~ **landed — #11, #34, #19, see §6.** Remaining divots. **Car jitter (#9) is CLOSED — re-measured on merged `main` in all three axes, see §6. The world juddering vertically (#54) landed with it.** The halo's paint, the other half of #34, has landed too |
| Crash & penalty rate | Measure it the way the player experiences it, then close whichever gap is real |
| People graphics | Parametric characters and per-team principals **landed** (§6). Press conference and garage are **routed and held by `probe:smoke` — #38 closed**. **Bodies below the neck have landed too — issue #22, see §6**: a rig, five poses, hands, legs, held objects, and 3,016 new checks in `probe:people` that read the drawn polygons back. What is still missing is the press room's **consequences** — `onAnswer` and the `effects` lists are display-only and nothing in the career reads an answer back. That is the publicist/agencies layer and it is not built |
| Race authenticity | ~~Sparks/skid marks/brake lights/DRS flaps~~ **landed — #11, #34, #19, see §6.** Remaining divots. **Car jitter (#9) and the world juddering vertically (#54) have both landed — see §6** |
| Crash & penalty rate | **#12's crash half is CLOSED and its penalty half was never open — see §6, "The damage cascade".** Re-measured on merged `main` at `ae6c981`, the player was in **3.00 contacts a race** against a derived bar of 1.20 (not the 1.50 recorded here, which was stale) and carried a badge in 13% of races against a 20% bar. After the cascade work: **0.25 contacts and 0% badges — both pass.** `probe:stewards` went from 9.7 penalties implied for a Grand Prix to 2.7, against a bar of 8, with no threshold touched. **The penalty half was never the problem and this file said so; what was wrong is that it said "all from the stewards' bench, none from pit lane" and that is false — 10 of 23 penalties at full distance are `Speeding in the pit lane` drive-throughs, 1.25 a race, which nobody has looked at.** What still dominates the player's race is neither: **5.38 SC/VSC deployments and 31.3% of it neutralised**, and that does NOT close when #26 does — the cascade work halved the retirements and the neutralised share went up |
| People graphics | Parametric characters and per-team principals **landed** (§6). Press conference and garage are **routed and held by `probe:smoke` — #38 closed**; the press room's answers still have no consequences. Bodies below the neck unfinished |
| Career/story | Sponsors, press conferences, the agencies — the rest of the world. **My Team, the facility, the livery editor and the newsroom have landed; so have the driver ratings model and #77's six management screens — see §6.** Rivalries are declarable from a screen now. What is left is the layer that TALKS to the player: sponsors as a system, and a press room whose answers have consequences |

### `probe:smoke` had never opened the front end it claimed to cover — issue #62

The probe whose own header said *"the menus, the career screens and the settings pages had
no automated coverage whatsoever"* reported

```
15 screens walked
PASS — every reachable front-end screen renders and throws nothing.
```

having opened **the first-run driver screen and thirteen helmet colours**.
`grep -icE "setting|driver|career|garage|paddock"` over a full run's log returned **0**.
Every front-end change merged since it was written had counted it as cover, and at its
default depth it spent **over half an hour** re-photographing that one screen in
permutations — `Dark > Gold`, `Plain > Starburst`, and so on to ~197 of them. This is
PROJECT.md §3.2 in its worst form: not a probe that *would* pass a broken feature, a probe
that never looks at the code under test.

**Three causes, and each needed its own fix.**

- **It booted with EMPTY storage**, so it started *inside* the first-run flow rather than on
  the front page. There is one button out of that flow and every other button on it repaints
  a helmet. It is also why `Continue` and `Team HQ` were unreachable in principle — both are
  conditional on a saved career, and an empty browser has none. The walk now makes a driver
  and two careers **through the real buttons**, captures the storage they leave, and restores
  it before every later boot, so the walk starts on the front page of an established install.
- **It de-duplicated screens by NAME** — the label of the button that led to them. Identity
  is now what a screen *is*: the shell's own `Screen` id, plus the headings the page prints,
  plus the SET of buttons on it. The button that was clicked appears nowhere in the key.
  Thirteen colours collapse to one; the eight settings tabs stay eight; the five screens that
  all report `team-hq` (factory, paint shop, engine deal, driver market, preparation) stay
  five, because the heading separates them. **Asserted, not assumed:** the walk clicks all 61
  controls on the driver screen and fails if any one of them reads as a different screen.
- **Nothing said which screens it was supposed to reach**, so reaching none was
  indistinguishable from a pass. There is now a **required set of 28 routes**, each of which
  must open *and land on the screen id and heading it names* — the three `team-hq` rooms
  would otherwise all pass by falling back to the factory.

**Measured on merged `main`, same machine, same software rasteriser:**

| | old | new |
|---|---|---|
| distinct screens | **15**, of which 14 are one screen | **35** |
| screen ids reached, of 20 declared | **2** (`driver-create`, `menu`) | **15** |
| Settings / drivers / career / paddock / Team HQ | none | all |
| wall clock, default depth | **≥33.6 min** — 174 of its ~197 screens in 2015s before it was stopped to free the machine | **11.1 min** (665s, 53 cold boots) |
| wall clock at `SMOKE_DEPTH=1`, the issue's own configuration | 97s for 15 screens | — |
| the part that can go red, alone (`SMOKE_FREE_S=0`) | n/a | **240s** at load average 5 — and **567s** at load 48, which is the honest caveat on every figure in this table |

**Proved it goes red, and the contrast is the artefact.** `buildSettingsScreen` was made to
throw on entry — a screen the old crawl had never opened. The old probe: `15 screens walked`
/ `PASS — every reachable front-end screen renders and throws nothing`, **exit 0, 97s**. The
new probe on the same build: **exit 1**, twelve failures, naming the throw
(`"settings · Settings" threw: uncaught: TypeError`), all eight tabs and the controller page
as `UNREACHABLE`, and `screen "controller" is in the required set and the walk never opened
it`.

**What the walk found now that it looks:** nothing that throws. Thirty-five screens, zero
uncaught exceptions, zero `console.error`, no blank screens. It also **corroborates #38
independently** — `PressConference.ts` and `GarageScene.ts` have no import, no screen id and
no button in `src/main.ts`, so no walk of the front end can reach them — and it prints the
five declared screen ids it does **not** reach and why: `intro` (deliberately skipped,
`regress:career` clicks the real skip button), and `simulating`, `racing`, `results` and
`event`, which all require a session to be launched. That is other probes' ground
(`probe:framing`, `probe:hudtext`, `shoot:panels`, `probe:qualiretire`) and the boundary is
stated rather than silently crossed. **The retirement flow is on the same list**: it needs an
accident, and `probe:qualiretire` stages one.

### Sixteen half-metals are still in the scene — two of the eighteen are now fixed (#36)

The metalness audit that produced §6's wheel-corner table covered **every material in
`src/render/`** — 38 `MeshStandardMaterial` sites across twelve files. The car's own
materials are fixed. **The world's are not, and every one of them is listed here so that
nobody has to re-derive the list.** Metalness is a switch: anything strictly between about
0.05 and 0.95 is a material that does not exist, deleting that fraction of the diffuse term
and tinting that fraction of the specular with the surface's own hue.

| file | material | roughness | metalness | what it should be |
|---|---|---|---|---|
| ~~`Paddock.ts` **glazing**~~ | ~~0.14 / **0.70**~~ | | **DONE** | **0.02.** Was the worst one on the list. See §6 |
| ~~`SafetyCarMesh.ts` **body**~~ | ~~0.38 / **0.35**~~ | | **DONE** | **0.02.** §6's *"painted bodywork at metalness 0.26"* verbatim. See §6 |
| `Paddock.ts` | structures | 0.78 | 0.10 | 0 (clad concrete/steel, painted) |
| `Paddock.ts` | grandstands | 0.80 | 0.06 | 0 |
| `SafetyCarMesh.ts` | wheels | 0.85 | 0.15 | 0 (rubber dominates the merged tyre+rim) |
| `TrackMesh.ts` | gantry posts | 0.60 | 0.35 | 0 (painted steel) |
| `TrackMesh.ts` | catch fence | 0.75 | 0.25 | 0 (PVC-coated wire — the colour `0x2f4a38` IS the coating) |
| `TrackMesh.ts` | gantry beam | 0.50 | 0.20 | 0 |
| `TrackMesh.ts` | buildings | 0.70 | 0.10 | 0 |
| `TrackMesh.ts` | stands, billboards, marker boards | 0.55–0.75 | 0.05 | at the Fresnel floor; defensible |
| `MarshalPost.ts` | post | 0.85 | 0.20 | 0 (painted steel) |
| `PitCrew.ts` | **tools** | 0.34 | **0.55** | **1** — a wheel gun and a jack really are metal, and the albedo would have to rise with it |
| `PitCrew.ts` | kit | 0.62 | 0.04 | floor; fine |
| `Wreckage.ts` | shards | 0.38 | 0.18 | 0 — its own comment says *"lacquered carbon, not matte plastic"*, and lacquered carbon is 0.02 on this car |
| `SurfaceDetail.ts` | asphalt | 0.58 | 0.05 | floor; defensible |
| `SurfaceDetail.ts` | kerb, wall | 0.55/0.80 | 0.02/0.04 | floor; fine |
| `PitBoxMarker.ts` | paint | 0.45–0.55 | 0.03–0.05 | floor; fine |
| `ChamferKit.ts` | `structureMaterial` **default** | 0.72 | 0.12 | **unreachable** — all four callers pass an explicit value, so the default is dead. A documentation hazard rather than a rendering one, and the next caller who omits `opts` inherits a half-metal. |

**The two worst are done** — the safety car's paint and the paddock's glazing, the pair
this entry named as "worth doing on their own and should be done together". See §6.

**WHO OWNS THE REST, RE-CHECKED 2026-08-03 RATHER THAN COPIED FORWARD — and the answer
has changed, because every branch this entry was waiting on has since landed.** The
original note read *"`TrackMesh.ts` and `SurfaceDetail.ts` are held by #48; `PitCrew.ts`
belongs to the pit-stop work in flight"*. **#48 merged as PR #81 and the pit-stop
choreography merged as `f07f6b8`.** So:

| file | material | metalness | owner |
|---|---|---|---|
| `PitCrew.ts` | **tools** | **0.55** | **UNOWNED** — pit-stop work landed. The biggest one left, and the only one on the list that should go UP: a wheel gun and a jack really are metal, so this is the `#85` tyre-corner case and **the albedo has to rise with it** or it comes out darker than the dielectric it replaced |
| `TrackMesh.ts` | **gantry posts** | **0.35** | **UNOWNED** — #48 landed |
| `TrackMesh.ts` | **catch fence** | **0.25** | **UNOWNED** — #48 landed. The colour `0x2f4a38` IS the PVC coating |
| `TrackMesh.ts` | gantry beam | 0.20 | **UNOWNED** — #48 landed |
| `TrackMesh.ts` | buildings | 0.10 | **UNOWNED** — #48 landed |
| `SurfaceDetail.ts` | asphalt / kerb / wall | 0.05 / 0.02 / 0.04 | **UNOWNED** — #48 landed. At the Fresnel floor; defensible, no work needed |
| `MarshalPost.ts` | **post** | **0.20** | **UNOWNED**, and always was |
| `Wreckage.ts` | **shards** | **0.18** | **UNOWNED**, and always was. Its own comment says *"lacquered carbon, not matte plastic"*, and lacquered carbon is 0.02 on this car |
| `SafetyCarMesh.ts` | wheels | 0.15 | **UNOWNED** — deliberately left by this pass, which was scoped to the body |
| `Paddock.ts` | structures / grandstands | 0.10 / 0.06 | **UNOWNED** — deliberately left by this pass |
| `ChamferKit.ts` | `structureMaterial` default | 0.12 | **UNOWNED** — unreachable, a documentation hazard rather than a rendering one |

**So every one of the sixteen is unowned.** Nothing is blocked on anybody. The three worth
doing next, in order of how wrong they are: `PitCrew.ts` tools at 0.55, `TrackMesh.ts`
gantry posts at 0.35, and `TrackMesh.ts` catch fence at 0.25. All of them need the albedo
moved at the same time — see §6 on why switching metalness without moving the base colour
makes a correct change look like a regression, and note that the direction of the albedo
correction depends on which way the metalness goes.

**And nothing in `scripts/` photographs the safety car, which is why its bodywork survived
five audits.** `audit:circuits` shoots cars on the racing line, `audit:car` shoots the
Formula 1 car in a garage rig, and `Renderer.syncSafetyCar` only draws the safety car while
a neutralisation is running — so the one vehicle the whole field queues behind had no
picture anywhere in this repository. `npm run shoot:safetycar` now exists and is
deliberately small. **`audit:pitlane`'s five stations still do not frame the pit building's
glazing band**, so the paddock correction was verified by arithmetic and on the garage
monitors rather than on the windows themselves. Recorded rather than done.

### ~~`shoot:panels`: the rail is NINE, not zero, and this file said zero~~ — FIXED

**Was 9 rail + 2 mirror on merged `main`; 0 + 0 on the `framing-keepouts` tree.** Kept here
rather than deleted because the count had been recorded as 2 + 2 for hours (the harness prints
a count and then a de-duplicated list, and the list was read as the count) and because both
halves turned out to be arithmetic that was already in the failure message:

- the 9 rail deduplicate to `phone/clear: overlap .hud-pit-cue x .hud-carstate by 138x12px`.
  **138 is the tyre panel's own width; 12 is 92 − 80.** The panel on a landscape phone is 86
  tall and sits 6 up, so its top edge is 92, and the rail's foot was written at 80 under a
  comment saying it reached "down to the top of the tyre panel". It reached twelve pixels
  into it. Also confirmed pre-existing at the time by `git checkout 3f229b7 -- src/`, which
  gave the same 9 + 2.
- the 2 mirror are `phone/pit-choice/cockpit: .hud-notices over mirror[R1] by 26x72px`.
  **26 is 220 − 194** — a 176px pit sheet plus a 44px slide, put into a corridor between the
  panes that was 227 wide when 176 was chosen and 194 by the time it was measured.

See §6, "The onboard camera rode the MIRROR IMAGE of the car".

### `audit:livery` had a BLACK FRAME in it on `main`, underneath the flake

The entry below describes a `hero` shot that is not reproducible. That is real and is
confirmed — three consecutive runs on the fixed tree gave three *different* `hero` hashes
(`bcdf59e9`, `15aebc66`, `be1b1844`) — but it was hiding something worse.

On merged `main` with `public/assets/` present, `audit:livery` reports **3 failures**, and
`control--top` comes back as **`f4cb2a36a4c1`**. That is the blank-frame hash from the §6
entry above: the captured sky's six overflowing texels turn the environment map to NaN part
way through the run and the shot is **black**. An audit harness was writing black PNGs into
`audit-out/` and reporting them as a livery difference.

With the clamp: **3 failures → 1 or 2**, `control--top` stable at `bd0a466e`, and no black
frame.

**RE-MEASURED 2026-08-03 AND THIS ENTRY WAS WRONG ABOUT WHICH VIEW.** It said
*"`control--side` is stably mismatched at `6e0b172a50bd` against `audit:car`'s
`47f6bbf0a014`"*. On merged `main` today, with `src/` checked out at `8cde5ae` into a
worktree and both harnesses re-run: **`control--side` MATCHES** at `6deaddd7`, `top`
matches at `7ba58340`, and the **one** failure is **`control--hero`**, `b27ff0d1798b`
against `c4ba2fb1a3b9`. Same shape on the `halo-paint-and-banner` branch, three consecutive
runs, all identical: side matches at `1332b92e`, top at `cad1ea19`, hero mismatched at
`05d1a4e88b58` against `98183f99a09a`. So:

- **The stable mismatch is `hero`, not `side`.** Whatever fixed `side` is somewhere in the
  merges since this was written and nobody re-ran the harness — the same species of stale
  entry this file records for `validate:flags`, `probe:fieldsize` and `shoot:panels`.
- **`hero` is now STABLE rather than flaky**, which contradicts the entry below it as well:
  three consecutive runs on one tree give one hash, not three. Either the flake is gone or
  it needs load to appear, and these runs were taken at load 55–330, so it is not simply
  "under load".
- **1 failure on both trees, and the paint work moved every hash without moving the
  pattern**, which is what a change to the swatch grid should do: both harnesses read the
  same `Livery.ts`, so a layout change moves them together.

**Still nobody's, and still undiagnosed — but it is one view and the name of that view has
changed.** Check it by running it, and if it says `side` again, that is new information.

### `audit:livery`'s control shot is not reliably reproducible, and the failure is silent

Found while running the regression set for #36, and it is a probe defect rather than a
rendering one. `audit:livery` asserts that its `control` build — no design, identical
options to `audit:car`'s `day-high` — is BYTE-IDENTICAL to `audit:car`'s shot, on `hero`,
`side` and `top`. On one run it failed on `hero` alone:
`bcdf59e974d3 vs 15aebc66fcb0`, with `side` and `top` byte-identical.

**Three measurements say it is not a repaint.** (a) A material change moves every view; two
of three were identical. (b) The difference image is **the whole car body with the ground
plane and the contact shadow untouched**, which is the signature of an asset the shell's
material takes and the ground's does not — the detail normal map — rather than of a
constant. 147,204 px, mean delta 39. (c) **It did not reproduce**: an immediate re-run gave
`control--hero == 15aebc66`, and a direct test of `audit/car.html` (build, shoot `hero`,
wait 4s, shoot again, rebuild, shoot again) returns `15aebc66` all three times.

So the first shot a page takes can differ from every shot after it, under load, and neither
harness warms up. `probe:assets` does warm up, for exactly this reason and having found it
independently: `CarMesh` starts the carbon-weave `TextureLoader` inside `buildCar` and
nothing waits for it. **The risk is that `audit:livery`'s one real assertion — the guarantee
that the existing 2026 grid has not been repainted — reads as a false alarm often enough to
be ignored.** The fix is a warm-up build in both harnesses; not done here because both are
shared files and the run that matters passed. **Nobody is on this.**

### Measured, deferred, and still true
- **The tier-demotion notice tells the player the route to the Video tab; it does not offer
  a button.** The renderer owns a self-contained banner (issue #73, §6) that reads *"Set it
  in Menu ▸ Settings ▸ Video"*. That route works today with no wiring, and it was chosen
  over a button because a button has to reach the app shell's screen router, which lives in
  `main.ts` — a file three other issues (#25/#13/#38) were open in at the time. Wiring
  `Renderer.onTierNotice` into the HUD's own notice column, or adding a real button, is a
  small follow-up for whoever owns that file next; the hook exists and assigning to it
  replaces the default presenter entirely.
- **`auto` still cannot get back a tier it has latched without the player asking.** By
  design (a second failure is a verdict, and retrying costs a full-scene shader recompile),
  but it means a device that was *genuinely* throttled twice — a phone that got hot and then
  cooled down — stays reduced for the rest of the page load. A thermal-recovery relax, on
  the model of the resolution scaler's `CEILING_RELAX_S`, is the obvious extension and is
  **not built**. Nobody has measured how often that case actually occurs.

- **The photographed asphalt is bound to nothing, and its NORMAL map should stay that way.**
  `public/assets/materials/asphalt/` holds ambientCG Asphalt033 (CC0, 2K, five maps) and
  `grep -rn "assets/materials" src/` returns nothing: no loader exists yet. Measured while
  working #48, the material's normal map carries an RMS slope of **18.2°** with **93% of
  that energy below 4mm** and 1.1% above 16mm — it is the exact defect #48 is about, at
  greater amplitude, and no mip chain fixes it because mip-mapping averages normals and the
  specular lobe does not follow. **Its colour and roughness maps are worth having** and
  would be pure gain: they mip-filter correctly, they are real aggregate rather than value
  noise, and the road's albedo is the half of the surface that was never the problem. What
  stops it being done here is scope — it needs the asset-slot loader (#36) so that deleting
  the directory is still byte-identical, a decision about 12MB of JPEG on a page that
  currently downloads nothing, and a look review of a road whose colour has been tuned by
  hand for a year. **Nobody has bound it and nobody has looked at it in the engine.**
- **The low pass in `SurfaceDetail.makeGrain` is shared by every surface. It is measured
  now — on the MAP — and the residual is PAINT (issue #86).** `probe:kerbs` gained a
  SURFACE RELIEF section: facet slope in degrees RMS off the real `makeGrain(256)` texture
  and each surface's own tiling scale and `normalStrength`, floored at 1.0° for anything
  meant to read as a granular material and capped at 1.5° below the resolvable limit, proved
  red in both directions. Asphalt 1.86°, kerb 1.27°, run-off 3.86°, grass 3.66°, **paint
  0.66°.** Full table and the derivations in §6. Two things are left:
  - ~~**Paint is exempt from the floor by a stated property of the object**, and whether a
    white line should read as a film or as painted aggregate has not been looked at~~ —
    **DECIDED, 2026-08-04: smooth paint is correct, `paint.normalStrength` stays at 0.15,
    and #86's look half is closed.** Measured off `reference/target/90.png` rather than
    argued: relative high-frequency luma modulation on colour-classified, edge-eroded
    regions reads near asphalt **5.62%**, kerb white paint **2.83%**, kerb red paint
    **1.80%** — so the specification's own painted kerb blocks carry **0.32–0.50 of the
    asphalt's fine relief**, and ours is 0.66/1.86 = **0.357**, inside that range. The
    exemption is now from the FLOOR only: paint carries a **ceiling** instead
    (`PAINT_RELIEF_CEILING = 0.50`, read off the reference), proved red at
    `normalStrength` 0.30. Full derivation and the reason `76.png` could not be used in §6.
  - **`probe:grain` still masks to `ROAD_MESH_NAME` alone.** What `probe:kerbs` measures is
    the map; what a FRAME draws of it — through `detailResolve`, which fades a band out with
    distance — is a screen-space question, and the kerb mask that would answer it **is not
    built**. Nobody is on it.
- **The post chain is what makes the picture, and it is also most of the frame.** Issue #29
  established the first half by measurement (§6). The second half is the reason `medium`
  exists and the reason it is not simply switched on for everyone. Paired A/B on an Apple
  M5, toggled inside one session so drift cancels — **but the machine's load average was
  17–52 on ten cores for the whole measurement window, so the absolute milliseconds are
  inflated and only the ratios should be read**:

  | factor, at DESKTOP 1600×1000 @ dpr 2 | Bahrain | Monaco | Spa |
  |---|---|---|---|
  | post chain on ÷ off | 1.5× *(spread 1.2–12.4 — unusable)* | **4.3×** (+21.4ms) | **5.1×** (+22.7ms) |
  | MSAA 4x ÷ 1x on the scene target | 2.7× (+15.7ms) | 2.6× (+17.1ms) | 2.8× (+17.6ms) |
  | shadow cascade re-render | 1.02× (+0.78ms) | 1.01× (+0.21ms) | 1.02× (+0.77ms) |
  | resolution 1.00 ÷ 0.75 | 3.5× | 3.5× | 3.6× |

  Three things follow. **(a)** The post chain is the most expensive item and its cost is very
  nearly linear in pixels — the same factor at phone geometry is 1.7–2.1× rather than
  4.3–5.1× (§6). Any budget derived from a desktop measurement overstates a phone's by about
  three times, which is why `PERF_VIEWPORT` now exists and why the tier decision above was
  taken at phone geometry. **(b)** The shadow cascade's *re-render* is free — 1–2% — so the
  expensive part of shadows is the per-material sampling and the extra shader variant, which
  this factor does not isolate and **nobody has measured**. `high` is defined on the
  assumption that shadows are expensive and **that assumption is currently unbacked.**
  **(c)** Resolution remains the best lever by a distance, which is why the tier only moves
  after the resolution scaler has run out of room.
- **The absolute frame times in this project have not been measured on a quiet machine in a
  long time.** Every run for issue #29 was taken at load average 17–52 on a ten-core box
  with other agents on it. Paired mode cancels drift that is *additive*; contention is
  *multiplicative*, so it inflates both arms and therefore the delta. Ratios survive it.
  **Anyone re-deriving a budget from a number in this document should re-measure at load
  under 8 first.**
- **AI pace — the oldest open item, and "1.43× reference" was never one number.** Still
  open, but it is now split, and the split changes what work is left. Full breakdown under
  "The AI pace gap is three deficits" below and in §6. Headline, re-measured on `main`
  2026-08-03: the sweep's mean is **1.3131**, not 1.43; the reference lap is **unreachable
  by 7.5%** by any driver in this vehicle model; a single car alone on an empty circuit laps
  at **1.2531**; and the part `src/ai/` actually owns is **1.1658**. `FuelPlan
  .RACE_PACE_VS_REFERENCE` is still 1.50 and is still the one named constant that comes down
  when the pace item does. `validate:race`'s Monaco assertion now reads **150%** — it said
  152% here for a while and nobody had re-run it, so check it rather than quoting it.
- **#26 — the cascade is closed at two of its three links, and the issue STAYS OPEN. What is
  left is not the cascade.** See §6 for the full before/after. `probe:racelog` at
  `RACELOG_LAPS=full` on the `damage-cascade` branch, 4 circuits × 2 seeds:
  **6.75 retirements (bar 3.0) and 13.88 contacts (bar 12.0)**, from 10.13 and 26.88 on
  merged `main` at `ae6c981`. Two failures, from three: **the player's own contact bar now
  passes**, 3.00 → 0.25 against a derived 1.20, which is #12's crash half.

  **What is left, and it is a DIFFERENT problem with its own measurement.** The cascade was
  contact → permanent damage → a car that cannot hold the road → an excursion nobody was
  near. Retirements already under 0.40 on a component went **15 of 26 → 0 of 15**, and
  `Beached in the gravel` went **9.50 → 2.00 a race**. But:

  | | |
  |---|---|
  | excursions a race | **183.5 → 205.0** — the field leaves the road exactly as often |
  | of which rejoined | 94% → **98%** |
  | retirements that were an undamaged car on good tyres with nobody near it | 4 of 26 → **8 of 15** |

  So **more than half of what remains is a car that simply left the road while healthy**,
  which is not this issue's mechanism at all — it is AI path-tracking and commitment, #1 and
  #30's ground, and it was deliberately not entered. The healthy band still leaves the road
  at 0.62–0.65 per 1000 car-seconds, which over a Grand Prix is around a hundred excursions
  a race before anything is damaged at all. **Nobody should attack the retirement bar again
  from the damage model; the next move is the excursion rate.**

  **And the contact bar is now within 16% of its bound** (13.88 against 12.0). The locations
  say where: `straight @600m` 1.5 a race, `straight @3900m` 1.4, `straight @2900m` 1.1 —
  **contacts on STRAIGHTS, not into corners**, and 0.00 of them on the opening lap. Two cars
  running side by side down a straight have `RACING_ROOM_M` = 0.55m of margin beyond
  contact, and the controller's own lateral wander is not obviously smaller than that. That
  is a specific, cheap thing to measure next and it was not measured here.

  **Neutralisations did NOT fall with contacts, and that was predicted the other way.**
  23.9% → **31.3%** of the race neutralised on a flat deployment count (5.50 → 5.38). The
  beachings that vanished were push-recoveries; the retirements that remain are `Accident`
  and `Accident damage`, which need a crane and a debris sweep. So the race is interrupted
  slightly less often and for noticeably longer. §5 of TESTING.md carries this as a
  user-visible fault and it does not close with #26 after all.

- **#26 — the third cause, named and measured. Superseded by the entry above; kept because
  its refutations still stand.** `probe:racelog` at the issue's own configuration (52 laps, Silverstone,
  F3, P18, medium, 2 seeds) measured on merged `main` at `8cde5ae`: **11.50 retirements and
  22.50 contacts a race**, against bars of 3.0 and 12.0. (The 21.00 contacts this file and
  the issue both quote is stale by one merge — **run it before quoting it**.) The cause
  table is 7.00 beached, 2.00 accident, 2.00 accident damage, 0.50 mechanical.

  **What is NOT the cause, and all three are now measured rather than argued.** The new
  `diag:attrition` (`scripts/diagRaceAttrition.ts`) takes the state of every car that
  retires — at the moment it stops, twenty seconds earlier, and at `lastRacing`, the most
  recent sample with the car on the road and above 15 m/s — plus the field's health, tyres
  and contacts by tenth of the race. One full race at #26's own configuration:

  | | |
  |---|---|
  | beached cars touched by another car in the previous 10s | **0 of 11** |
  | retirements on rear tyres below 0.85 grip | **0 of 15** |
  | retirements with under 2 litres of fuel (#10's mechanism) | **0 of 15** |
  | beached cars already off the road before they stopped | **11 of 11** |
  | pit stops, mean over the survivors | 1.40 (min 1, max 2) |

  So it is **not contact**, **not tyres**, and **not fuel** — #10's fix holds. Cars leave
  the road on their own, and none of the three previously-named mechanisms is putting them
  there.

  **THE THIRD CAUSE IS A DAMAGE CASCADE, AND ITS LAG IS WHY THREE INVESTIGATIONS MISSED IT.**
  Every previous attempt looked at the car at the moment it stopped. So did the first version
  of this instrument, and it was wrong for a reason worth keeping: a car is retired
  `BEACHED_RETIRE_S` = **nine seconds** after it stops, so a sample three seconds before the
  retirement is six seconds *into* the excursion — it reports a stationary car in the gravel,
  which is what the retirement already said. `lastRacing` needs no chosen interval and it
  changes the answer:

  | at `lastRacing` — on the road, above 15 m/s | |
  |---|---|
  | already carrying a component below **0.70** health | **11 of 15** |
  | already below **0.40** on some component | 4 of 15 |
  | an undamaged car on good tyres with fuel and nobody near it | **4 of 15** |

  And the field-wide curve is monotonic. Worst component, field mean, by tenth of the race:
  **0.94, 0.92, 0.86, 0.83, 0.70, 0.68, 0.64, 0.65, 0.75, 0.59** — the late rise is the
  damaged cars retiring out of the sample. Cars below 0.70, by tenth: **1, 1, 3, 4, 9, 9, 6,
  5, 3, 4.**

  **The lag is the whole thing.** Contacts peak in the FIFTH tenth of the race (11 of the
  29); retirements peak in the sixth and seventh (4 and 3). Not one beached car had been
  touched by another car in the previous ten seconds — and eleven of them were driving a car
  that a contact had already broken, laps earlier. The worst component is
  `suspFL`/`suspFR`/`floor` in most rows, which a pit stop explicitly does **not** repair
  ("not parts anyone changes in three seconds", and that is correct). So:

  > **contact → permanent damage → a car that cannot hold the road → an excursion nobody
  > was near → `Beached in the gravel`.**

  Which means 11.50 retirements and 22.50 contacts are **not two failures, they are one**,
  and the retirement bar is downstream of the contact bar. It also explains the distance
  dependence exactly: at quarter distance the cascade has no laps to run in, which is why
  that run passes and why nothing measured at five or fourteen laps has ever seen this — the
  same structural blindness §6 records for the fuel bug.

  **And there is a second-order effect worth writing down before anybody re-derives it.**
  `applyWear` is per SECOND and its comment says it is "sized so a full race
  distance driven hard costs a few percent" — but a full-distance Silverstone race in this
  simulation is **8353 seconds** (measured, §6) against a real one's ~5400. So a "full race
  distance" here is **55% more wear-seconds than the constant was sized for**, and that
  inflation is the AI pace item (#1) arriving somewhere nobody was looking for it. Anybody
  re-calibrating the wear rates has to decide whether they are calibrating against the sport's
  race duration or against this simulation's, and the two are not the same number.

  **Not fixed here, and the next person has a choice rather than a bug to find.** The cascade
  has three links and each is a different owner: the CONTACT RATE (`src/ai/`,
  `TrafficAwareness`), how much permanent damage a contact does and how much of it a stop can
  undo (`src/physics/DamageModel.ts`, `RaceEngine.applyContactDamage`), and how little it
  takes for a damaged car to be retired rather than to limp home (`checkStranded`'s nine
  seconds, and the fact that nothing in the AI tries to rejoin from a gravel trap). This
  branch's ground is the session lifecycle; changing any of the three without its own
  before/after across the whole suite is exactly what §3 exists to prevent, and the reason to
  say so rather than to reach is that this issue has already been closed twice on a mechanism
  that turned out to be the wrong one.

  **And #44 is ruled out as a contributor, by measurement.** Cars racing past the chequered
  flag was the obvious suspect and it contributes nothing: `probe:racelog` at full distance
  is **byte-identical before and after the #44 fix** — 11.50 / 22.50, the same cause table,
  the same contact locations. Two clean A/B runs.
- **#26, re-measured 2026-08-03 on the `weather-and-penalties` branch and unchanged:**
  `probe:racelog` at `RACELOG_LAPS=full`, Silverstone, F3, P18, medium, 2 seeds reads
  **11.50 retired, 22.50 contacts** (the entry below says 21.00 — two races, so treat the
  difference as noise) and now also **7.00 SC/VSC deployments and 35.2% of the race
  neutralised**, which is new instrumentation and is the largest thing in the player's race.
  The two failing bars are unchanged. A third failing bar has been added and it is the
  player's own: **1.50 contacts a race against a derived share of 1.20.** See §6, #12.
- **#26 is not closed by #10 and the honest position is that it is now MEASURABLE rather
  than answered.** `probe:racelog` at the issue's own configuration (52 laps, Silverstone,
  F3, P18, medium, 2 seeds): retirements **20.00 → 11.50** a race, contacts **26.50 →
  21.00**, and **`Stopped on track` has gone from 10.50 a race to zero** — it does not
  appear in the cause table at all. What is left is 6.50 beached, 3.50 accident and 1.50
  accident damage, which is the question #26 was originally asking and could not be asked
  while the fuel artefact was on top of it. The probe still fails its own two headline bars
  (`11.50 cars retire per race — a Grand Prix loses one or two`, `21.00 car-to-car contacts
  a race`) and **that is the live part of #26.** The player still retires from 100% of
  full-distance races, now by beaching rather than by stopping.
- ~~**IT HAS NEVER RAINED IN THIS GAME. NOT ONCE, ON ANY SEED, AT ANY CIRCUIT.**~~ —
  **FIXED, issue #97, and the schedule underneath it with it. See §6.** The floor in
  `Weather.update` was applied unconditionally, so it caught rain on the way UP as well as on
  the way down, and at `PHYSICS_DT` one step moves `rainRate` from zero by at most 0.00024.
  It is gated on `targetRain` now, which is what "a dying drizzle should snap to dry" always
  meant. **Fixing it alone would have been a different bug**: measured on the real `Weather`
  at the real `PHYSICS_DT`, 11 circuits x 60 seeds x 90 minutes, the floor on its own puts
  **650 of 660 sessions (98.5%)** into rain, Jeddah at `rainChance` 0.01 included at 97.5%,
  because `rollNextIntensity` re-rolled a flat 0.35 every 210-900s and a 90-minute session
  gets ten of them. Both rolls are the circuit's own climate now, scaled: **14.55% of
  sessions wet over 2,200, one race in 6.9**, against a target of one in six to one in eight
  counted off 2022-2024 race classifications. `probe:weather` §3c **asserts** it in four
  directions and is proved red both ways. What is NOT done and is worth knowing:
  - **`main.ts`'s `Simulate Race` button still rolls `Math.random() < circuit.rainChance`
    directly** (line ~2024), so a career round the player simulates rather than drives is wet
    at the raw calendar mean of **25.7%** while a driven session is wet at 14.6%. One line, in
    a file held by the front-end work, and it wants the same scale applied or the two paths
    disagree by 11 points. **Nobody is on it.**
  - The `Rain risk` percentage the briefing and the strategy screen print is `rainChance`
    itself, which is now a **relative** weight rather than the probability of a wet session.
    It reads high by about 3x. Not touched — the screens are `main.ts` and
    `StrategyScreen.ts`.
- **A WET RACE IS A BLOODBATH, and this is what making the rain reachable exposed.** Nothing
  in this project could have known: no race had ever been wet. `probe:racelog`'s
  quarter-distance set is eight races and exactly one of them — **Spa, seed 20260729, eleven
  laps** — now rains. That one race goes from **0 retirements to 6 of 20**, from **3
  car-to-car contacts to 59**, from **0 safety-car periods to 5**, and the player from P13
  finished to **out, beached in the gravel**. The eight-race mean goes 8.63 → **15.63**
  contacts against a bar of 12.0, which takes `probe:racelog` from PASS to one failure; the
  retirement mean, 1.00 → 1.75, still passes its bar of 3.0. **The probe is red for a real
  reason and the bar was not touched.** The wet grip model, the AI's wet pace multiplier and
  #42's wet racing line are all being exercised for the first time and the field cannot drive
  on them. It is `src/ai/` and the tyre model, both held by other work, and it is the obvious
  next piece: **rain is now reachable and the cars cannot handle it.** Nobody is on it.
- **`probe:stewards` IS RED ON `main` AND THIS FILE HAS NEVER SAID SO** — and the number
  it quotes for the bench, in the entry above and in issue #26, is stale. Measured
  2026-08-03 on a clean `main` (the branch's `TrackSpline` copied out, `git checkout --`,
  run, restored) and again on the `weather-and-penalties` branch: **identical output, one
  failure, `even the optimistic end of the full-distance estimate is 9.7 penalties`**
  against a `gpHi <= 8` bar. The sweep reads 46 incidents noted, 39 no further action, 0
  positions ordered back, **7 penalties over 11 races** (5 forcing another driver off the
  track, 2 causing a collision), 5 distinct cars, **0 against the driven car**, and
  **6.5 implied for a 57-lap Grand Prix (3.4–9.7) on 5 events.** #26 records that figure as
  **2.9**. **That is the fourth probe in this project found red without anybody noticing**,
  after `probe:fieldsize`, `shoot:frontend` and `validate:race`. **Do not raise the bar.**
  The estimator is what fails, and the probe's own comment predicts this: it extrapolates
  from a handful of events over 44 race-laps and it says out loud that the figure "can read
  3.0 one week and 0.4 the next with nothing having changed". The DIRECT measurement at the
  distance the player plays contradicts it — see the #12 entry below — so the honest
  reading is an unstable estimator rather than a bench that has started over-penalising, and
  the way to settle it is the probe's own prescription, `STEWARDS_LAPS=20
  STEWARDS_SEEDS=1,2,3`.
- **`Stewards.FIELD_STEER` is written on every sample, exposed on `Snapshot.steer`, and
  read by NOTHING.** `grep -n "FIELD_STEER\|\.steer" src/race/Stewards.ts` returns the
  write, the read into the snapshot, and the constant. Third instance of this shape in the
  project after `TIER_INFO.carPace` and `alongsideLeft`/`alongsideRight`. It is not
  harmless dead weight: it is exactly the evidence that would separate a driver who
  **steered** into the space beside them from one who **slid** into it, and
  `scanForCrowding` — which produces 5 of the 7 penalties in a season sweep — currently
  cannot tell those apart, because it tests lateral displacement only. Whether that is
  actually over-firing is **not established** and was not investigated far enough to say.
  **Nobody is on this.**
- **Stewards under-detect**: 0.4–1.6 penalties per race against a real 1–3. Cause located —
  most contact never reaches a guideline; braking-zone incidents need the subjective limbs of
  the rules, which are deliberately not modelled.
- ~~**Suzuka's crossover draws two roads on top of each other.**~~ **Fixed, #37.** The two
  legs are 7.92m apart now against 0.25m at the nodes and 0.159m on the drawn asphalt, which
  is the clearance the real overpass has; `probe:banking`'s two-surface counts go 12 → 0 in
  §1 and 395 → 0 in §2. It cost 2.8% of gradient on the drop from Dunlop into Degner and
  **nothing at all in the speed solver** — `validate:tracks` reports Suzuka at 1:29.148,
  +1.1%, before and after to the millisecond, because the solver reads curvature and banking
  and does not read elevation. See §6. **A driven lap will differ** (grade forces do read
  elevation) and `probe:racesweep` has not been re-run.
- **`car.s` advances further than the car travels. Issue #66 — an order of magnitude
  better, and NOT closed.** The mechanism is found and fixed: `TrackSpline.project` read
  `s` off the NEAREST node's own tangent line, so the choice of node stepped and `s` jumped
  with it. It is a blend of both nodes now, continuous across every node by construction and
  exact to first order in the curvature — see §6. Measured on this branch, frames per lap at
  50fps outside the geometric envelope and the worst excess:

  | circuit | before | after | | circuit | before | after |
  |---|---|---|---|---|---|---|
  | Monza | 475 / **+1.44m** | 347 / +0.14m | | Zandvoort | 623 / +0.59m | 147 / +0.08m |
  | Monaco | 451 / **+1.35m** | 264 / +0.11m | | Silverstone | 572 / +0.55m | **63** / +0.04m |
  | Red Bull Ring | 485 / **+1.14m** | 218 / +0.09m | | Interlagos | 603 / +0.54m | 263 / +0.05m |
  | Bahrain | 625 / +0.89m | 307 / +0.09m | | COTA | 655 / +0.48m | 159 / +0.05m |
  | Spa | 463 / +0.70m | **59** / +0.05m | | Suzuka | 640 / +0.47m | **49** / +0.06m |
  | Jeddah | 261 / +0.44m | 279 / +0.10m | | | | |

  **The "before" column is not the one this file used to carry** — it said Monza 602 /
  +1.30m and the re-measurement says 475 / +1.44m. §4's rule again: run it before quoting
  it.

  ~~**What is left is second order and part of it is the instrument.**~~ — **WRONG, and
  measured wrong on 2026-08-04. What is left is the RULER, and it is not in `project()`.**
  The blend's own second-order error is `|ds − h·x| ≤ 0.016·k²·h³`, which at 3m nodes and the
  tightest radius on the calendar is **under a millimetre** — a thousand times too small to
  be what the probe counts. The real cause: `TrackSpline`'s constructor writes
  `dist[i] = i · def.lengthM / count`, a uniform ruler, and `easeCentrelineKinks()` then moves
  nodes by up to 10.4m at Monaco **without recomputing it**. Monaco's tightest node gap is
  **2.247m carrying 3.001m of `s` — +33.6%, at s=330m**, and the worst jump the probe records
  at Monaco is +0.11m at **s=328m**. COTA 2.792m at s=3428m against a jump at s=3429m; Monza
  2.928m at s=618m against a jump at s=615m. **The three circuits with a ruler error have
  their worst jump at the same metre.** Full table in §6.
  **And the count was never one number.** Of 3548 jump frames on the calendar, **1883 are
  the WRONG SIGN for #66** — `s` advancing *less* than the envelope's floor, which is what a
  car sliding sideways does, because `plan` is ground covered and not advance along the lap;
  **1577 of those 1883 are inside the floor once the frame's own lateral movement is taken
  out of `plan`**, and the probe's flat 20mm slack for it is exactly 1 m/s of slip at 50fps.
  **The honest size of #66 is the 1665 over-runs.** Of the whole 3548: 553 the ruler, 274 the
  envelope's own node-snapped curvature, and **1256 outside all three with no mechanism at
  all.** `probe:framerate` prints this attribution every run and asserts none of it — no
  tolerance was moved and the count is the count it has always been.
  **Not fixed here.** Both fixes are constructor work — re-space the centreline after the
  easing, or make `dist` the polyline's cumulative length, which breaks every
  `(s / length) · count` lookup in the file — and `TrackSpline.ts` was held to `project()` on
  the branch that found this, with the pace agent in the same file. Either one moves node
  positions or `s` on four circuits and re-baselines every seeded race. `probe:framerate`
  prints the ruler per circuit on every run now and reports how many jump frames it accounts
  for. **The counts are still in the hundreds and #66 stays open. Nobody is on the fix.**
- **`npm run build` FAILS on `main`, and it is one character in a comment.**
  `src/ui/styles.css:162` contains the literal ``dist/assets/fonts/titillium*/`` inside a
  `/* … */` block, and `*/` closes the comment — everything after it is parsed as CSS and
  `lightningcss` rejects it with `Invalid empty selector`. Confirmed by running
  `lightningcss.transform` on each stylesheet in `src/ui/` separately: six pass,
  `styles.css` fails. Present at `8cde5ae`, which is `main`'s tip; the branch that found it
  touches no CSS, no HTML and no build config. **It takes `probe:grain` with it** — that
  probe does a real `vite build` before it opens a browser — so the "132 / 0" this file
  records for `probe:grain` **cannot be verified today**. `src/ui/styles.css` is the
  timing-board work's ground (#76) and was deliberately not touched from here. **Nobody is
  on this and it blocks shipping.**
- ~~EVERY CAR IS DRAWN LEVEL WITH THE WORLD~~ and ~~the pitch is applied about the WORLD x
  axis~~ — **both fixed by #71**, see §6. What is LEFT of them is one span: **Monaco s=336,
  where the centreline radius is 9.2m on a 10m-wide road** — the tightest span on the
  calendar, and the one §6 already names as the fold margin's worst case. `probe:crashrest`
  §4 still fails there and it is **10.7mm over now, down from 43.6mm**, on a bound that came
  DOWN rather than being widened: the bound is the mesh's own error plus 10mm, and the
  mesh's own error at Monaco went from 51.6mm to 1.5mm with the road-surface work. **The
  worst any tyre is buried anywhere on the calendar is 11.3mm against 79.7mm**, so this is
  no longer a road-mesh defect — the mesh is right to a millimetre and what is left is a
  rigid 3.6m plate on a 9.2m radius. **Nobody is on the remaining span.**
- ~~**THE DRAWN ROAD IS NOT THE SURFACE CARS ARE PLACED ON, between node rows — up to 113mm,
  and `probe:banking` structurally cannot see it.**~~ **Fixed, and the probe can see it now.**
  `probe:banking` §2 samples between the rows and between the edges, and the road sweep
  sub-divides ACROSS its width with a per-node-row column count, zipped so that no
  T-junction is created. **Spa 85.7 → 1.5mm, COTA 82.7 → 1.4, Monaco 78.7 → 1.6, Zandvoort
  56.8 → 0.7, Red Bull Ring 52.4 → 0.8, Suzuka 23.4 → 0.7, Interlagos 19.5 → 0.5, Bahrain
  7.6 → 0.7, Monza 5.6 → 0.7, Silverstone 1.2 → 0.4, Jeddah 0.6 → 0.3**, bound 2mm, and a
  denser sweep than the probe's own agrees (worst 88.9 → 1.8mm). Full account in §6,
  including why the 113.5mm this entry quoted at Suzuka was **#37 and not the fan**, and
  what the extra triangles cost. `probe:crashrest` §4's bound is still that floor plus 10mm
  and the floor is now single millimetres, so the bound has tightened by about fifty
  millimetres on the four worst circuits without a line of it being edited.
- **A car standing OFF the road is placed on the road's plane, and mostly that is fine.**
  Checked while working #58 because it was the obvious candidate for "a crashed car is on a
  different placement path", and **it is not**: the run-off strip is swept at
  `elevation + bankHeight`, which is the same surface `bankedCarGroundY` returns, so within
  the laterals a car can actually reach (bounded by `world.containment`) the car origin is
  within **42mm at Monza, 43mm at Spa, 39mm at Monaco and 310mm at Zandvoort** of the
  topmost drawn surface under it — the Zandvoort figure being the banking runout, where
  `bankHeight`'s exponential taper and the mesh's own taper disagree. An earlier sampling of
  this that ignored the containment line reported errors of **1.5m at Spa and 5.1m at
  Monaco**; those laterals are behind the barriers and no car can be there, and the numbers
  are recorded here only so nobody re-derives them and files a bug that is not one.
- ~~The safety car is drawn from stepped state in all three axes.~~ **Fixed by #10** —
  `SafetyCar` carries the render pair and `probe:neutral` measures it on eleven circuits.
  §6.
- ~~**The front wing still reads heavy**~~ — **PAINTED, #8. See §6.** Dimensions were never
  the problem and `probe:carrig` is unchanged at 146 parts in 1 cluster. What this line
  called "the honest fix" — livery on the endplate — turned out to be **half** of it and
  the smaller half: `probe:frontwing` measured the endplate's outer face at **0 pixels from
  `chase`, 0 from `tv`** on a 1280×720 frame. The elements' upper surfaces are painted too,
  which is what `90.png` shows and what a player actually looks down on.
- ~~`validate:flags` — safety-car form-up.~~ **Passes. See §4** — it had already been passing
  before #10 started and nobody had re-run it.
- **`validate:race` fails one assertion, and it is pre-existing: `monaco: fastest lap 152%
  of reference — AI is far too slow`, bar 145%.** Measured on a clean export of `main` on
  2026-08-03 (152%) and on the #10 branch (150%), so the branch improves it slightly and
  neither passes. This is the AI-pace item above wearing a different hat, and it had **not
  previously been recorded as known-failing** — the second probe in two days found red
  without anybody noticing (the first was `probe:fieldsize`, #44). The Spa spread assertion
  that §7 warns about is NOT the one failing: it read +25.4s on `main` and +38.0s on the
  branch against a 70s bar. **Do not raise the 145% bar.**
- ~~**`probe:weather`: the dry line has no grip advantage.**~~ **FIXED — #42, see §6.**
  One sign in `TrackSpline.solveWetLine` sent the wet line into the apex instead of out of
  it, so it never left the rubber groove and `TrackSurface` returned the on-line water and
  the on-line rubber for both sides of the comparison. Grip off the line at Spa's tightest
  corner, soaked: **0.830 → 1.000** against 0.830 on it. Calendar mean `lineAvoidance` at
  0.95 soak **0.0714 → 0.1610**.
  **What is NOT closed by it, and it is a different subsystem.** The grip is there and the
  wet line is in the right place; whether twenty AI drivers reach for it hard enough is a
  question about `AIVehicleController.updateLineAvoidance`'s damping and its
  `driver.wetSkill` willingness term, and `probe:weather` §6 now measures it as a paired,
  signed, per-node move rather than as an absolute deviation that a dead feature could
  pass. See §6. **Nobody is on the AI half.**
- **The spoken radio is UNVERIFIED ON iOS SAFARI**, which is a stated target platform.
  WebKit requires user activation before `speechSynthesis.speak()` and every call in
  `TeamRadio` is from a `setTimeout`. `primeSpeech()` spends the Settings-toggle click on a
  silent utterance to unlock the engine — written from WebKit's documented rule and from
  the same pattern `main.ts` uses for the `AudioContext`, and **run on nothing but
  Chrome/macOS**. Nobody has put it on a phone. The failure mode if it is wrong is a silent
  radio with a working card, which is the default configuration anyway, so it is a low-cost
  gap — but it is a gap and it is not a claim.
- **On a platform with no voice on `MALE_VOICES`, the radio does not speak at all.**
  Deliberate — see §6 — but it means the feature is silently unavailable on any platform
  whose male voices are named something not on that list, and nobody has enumerated
  Android's or Windows' full sets on real hardware. `probe:radio` fails loudly with
  `certainty: 'none'` when it happens, and the fix is one line in the list.
- **`diag:pitchoice` is a diagnostic, not a probe.** It prints a table and always exits 0 —
  it cannot fail CI. That is correct for what it is (it answers *which of four arms*, not
  *is this right*), but do not count it as cover. The cover for issue #32 is
  `probe:pitstop` §1 and §6.
- **`probe:framing` now fails 56 assertions, and all 56 are new and true.** Correcting the
  probe's settling time from 20 frames to 2 seconds (§6) opened every onboard lens to where
  it actually sits in play, and that moved the picture:
  - **54 are `MIRROR_PANES` keep-out escapes** in `src/ui/Hud.ts`, on all eleven circuits
    in all three onboard modes. A wider lens carries a pane that sits below centre *up* the
    frame by 1–2 points, and the keep-out rectangles were measured against the narrow lens
    — the same rectangle 7f1f3da widened for banking. The HUD is laid out against it, and
    `shoot:panels` is laid out against the HUD, so this belongs to the HUD owner. **Not a
    reason to move the rectangle without re-running `shoot:panels`.**
  - **1 is a real framing defect:** at Suzuka on 16:9 the cockpit camera's left halo rail
    leaves through the **side** of the frame at 87% of frame height — the "black pipe
    running off the edge of the screen" complaint. Only a settled lens shows it. It is also
    the case that would have been *concealed* had the rails-exit threshold been moved from
    the bottom eighth to the bottom fifth, which is why it was not moved.
  - **1 is a driver's-eye pane reading 22.5% of frame width at Monaco** against a 22.0
    bound. A band question, not a geometry question, but it has not been re-derived.
- ~~A RACE that the player retires from is classified from where it stood.~~ **Fixed,
  issue #56 — see §6, "A race that did not know it had ended".** `Continue` on the race
  corner bar now runs the race out to the flag before classifying it, which is a
  career-data decision taken in favour of correct data over wall clock and argued in §6.
  **What is NOT reached, and it is the honest residual: the cost.** A full-distance
  Silverstone Grand Prix is 8353 s of simulated time, which is about five minutes of wall
  clock at the 27x realtime `runOutToTheFlag` was measured at, and twenty-five on a loaded
  machine. The player is never trapped — `Watch it instead` cancels back to the circuit and
  `Watch the race` is offered beside `Continue` — but nobody has built the obvious third
  option, which is to let the remainder run while the player is somewhere else in the
  paddock and post the result when it lands. **Nobody is on that.**
- ~~**`probe:framing` now fails 56 assertions, and all 56 are new and true.**~~ **FIXED, and
  the diagnosis in this entry was half right.** Kept because the half that was wrong is
  instructive. Correcting the probe's settling time from 20 frames to 2 seconds (§6) did open
  every onboard lens to where it sits in play, and that did move the picture — but the 54
  keep-out escapes it attributed to "a wider lens carrying a pane up the frame by 1–2 points"
  were **99 by the time anybody measured them again**, and the cause was not the lens. The
  camera was riding the MIRROR IMAGE of the chassis, `2 x rigPitch` out, so a pane's position
  in the frame depended on the GRADIENT and moved by up to 22 points. The Suzuka rail was
  right in kind and wrong in circuit: on merged `main` it was Bahrain, COTA and Interlagos.
  Both are §6, "The onboard camera rode the MIRROR IMAGE of the car" (#49/#50/#31). The
  driver's-eye pane-width band question is the one part of this entry that is still open —
  3 rows at 22.2–22.4 per cent against a 22.0 bound, and **it has still not been re-derived.**
- **A RACE that the player retires from is still classified from where it stood.
  Issue #56.** Found while fixing the same defect in qualifying (§6) and
  **deliberately not fixed there**. `Continue` on the race corner bar calls `finishSession`
  immediately, which records `engine.standings` for a race that is still being
  run — measured by `probe:qualiretire`, which prints the leader's lap against
  the race distance at that moment and does not assert on it. It is the same
  species of mistake as the qualifying truncation and the user's words cover it
  just as well, but it feeds `recordPlayerRound` and a career championship, so
  changing it is a career-data decision rather than a presentation one. The
  machinery to fix it exists — `Game.runOutToTheFlag` — and `runOutProgress`
  already declines to give a race an early exit, so a race would have to be run
  in full. **Nobody is on this.**
- **`regress:exit` (issue #25): the pause menu works. The harness was the bug, it
  reproduces on demand, and the six failures in the issue are ONE cascade with a
  stopwatch at the bottom of it. Closed.**

  The previous entry here left #25 open against a robustness problem it could not
  reproduce — 16 of 16 twice on a quiet box, one death on warm-up navigation at load 29.
  Five consecutive runs on 2026-08-03 settle it. **The distribution, in order:**

  | run | load average at start | outcome |
  |---|---|---|
  | 1 | 6.4 | **16 of 16** |
  | 2 | 8.9 | **16 of 16** |
  | 3 | 8.7 | died: `TypeError: Cannot read properties of undefined (reading 'screen')` |
  | 4 | 10.8 | died: `Execution context was destroyed, most likely because of a navigation` |
  | 5 | **27.6** | **the issue, verbatim: 6 failures, same wording, same order** |

  **Two independent harness defects, and neither of them is in `src/`.**

  **(a) The dev server was watching the files.** It spawned `npx vite` with the project's
  ordinary configuration, so HMR was live: runs 3 and 4 died because `src/main.ts` was
  edited *while they were running*, which full-reloaded the page under the test. They died
  on an **uncaught exception with no assertion output and exit 1** — indistinguishable, in
  a log, from a genuine regression. That is the mechanism most likely to have produced the
  original report. `probe:smoke` has built its server with `hmr: false, watch: null` since
  #62; this one now does the same, in-process, which also disposes of the free-port dance
  and the "vite did not start in 60s" timeout.

  **(b) Every wait was a fixed sleep sized for a quiet machine.** The probe drives Chrome
  under swiftshader, where a frame of this game costs a large fraction of a second, and a
  keyboard event is consumed on a frame boundary. Run 5 measured **the page painting 1
  frame per ~1.5s**; the harness waited 3000ms after `Escape` and asserted. So the key had
  not been through a frame — **not paused → no overlay → no Resume button → the click found
  nothing → the clock never stopped.** All six failures, from one missed frame. The issue's
  own `0.0666… → 0.0666…` is the same signature one notch worse: 0.0666s is exactly eight
  120Hz steps, i.e. **one frame in the whole sample window.**

  **The fix waits for the state it is about to assert on**, up to a deadline derived from
  the frame period the harness *measures* on the machine it is running on (`40 × frameMs`,
  floored at 8s, capped at 120s). **Nothing was loosened**: every assertion is the
  assertion it always was, and a build where Resume genuinely does not work still fails —
  at the deadline instead of instantly. One check got **stricter**: `paused time really
  stands still` used to sleep 1500ms and compare two clock readings, which at one frame a
  second is *less than one frame*, so it would have passed a build that had stopped
  painting altogether — the exact hang this regression exists to rule out. It now counts
  the frames the page painted during the window and requires several of them beside a
  clock that did not move. **17 assertions, up from 16.** The run also prints the frame
  rate it measured, so a log says what the machine was doing.

  **The pause menu itself was not touched.** `src/ui/PauseMenu.ts` and `Game.setPaused` are
  unmodified on this branch.
- **`probe:qualiretire` needs a quiet machine**, and unlike `regress:exit` it has *not*
  been rebuilt. It boots a dev server and drives Chrome under swiftshader, where the
  simulation runs at roughly a tenth of realtime, so the retirement delay alone is 20–40s
  of wall clock and the whole probe is minutes. **It is a `.mjs` of the same lineage as
  `regress:exit` was, so assume it has the same two defects — a watching dev server and
  fixed sleeps — until somebody looks.** Same for `regress:career`. **Nobody is on this.**

  **Both defects observed directly on 2026-08-03 while landing #56, and they are worth
  recording because they look exactly like real failures.** First attempt, load average ~50:
  died outright on `page.goto: Timeout 120000ms exceeded` before a single assertion ran.
  Second attempt, load ~38: reached the end and reported **2 failures, both in the QUALIFYING
  half and both carrying the signature**:
  - *"the principal asked after the driver before anything else"* — and the string it printed
    is the radio card **caught mid-typewriter**, the same fragment repeated four times
    (`HalvorsenRadioYESNO Halvorsen…"That…"That is…"That is our…`). That is a screen read
    while it was still animating, not a missing line.
  - *"the other nineteen are still running (0.10 -> 0.10)"* — a session-clock delta of
    **exactly zero** over the sample window, which is #25's own signature one notch worse than
    the `0.0666… → 0.0666…` quoted elsewhere in this file: not one frame was painted in it.

  Neither is in the race half, which this branch's §5 added and which reported **8 of 8 ok**
  in the same run. **They have NOT been confirmed on a quiet machine**, and this file does not
  claim they are pre-existing — only that they are the shape the entry above predicts.
- ~~`probe:fieldsize`: cars finish 8 laps of a 6-lap race.~~ **Fixed, issue #44 — see §6, "A
  race that did not know it had ended".** The count in this file was wrong three times
  running (23, then 14, then 14 again) because it moves with any change to how a race runs;
  it measured **16 on merged `main` at `8cde5ae`** and is now **0**. The lesson stands and is
  the one this file keeps repeating: *the set of cars that runs past the flag shifts, so the
  count is not a score* — and the corollary nobody applied, that a number which drifts under
  unrelated merges is a number to re-measure rather than to quote.
- **`eliminatedInPhase` is wrong for everybody knocked out more than one segment ago.**
  `RaceEngine` writes `car.eliminatedInPhase = (config.qualifyingPhase ?? 1) - 1` for every
  non-participant, so in the **Q3** engine all ten already-out cars report `2` — including
  the five knocked out of Q1. Two things follow: the Q3 results board tags the Q1 casualties
  **"Q2"** (`main.ts` `'Q' + car.eliminatedInPhase`), and `qualifyingBoardOrder`'s
  `alreadyOut` sort is `b.eliminatedInPhase - a.eliminatedInPhase`, which becomes a total
  tie, so that block falls back to entry-list order while the caption above it claims
  **"Already out — grid slots 11–20"**. Found while mapping #74 and **deliberately not
  fixed there**: it is a results-board label, not the live number the player reported, and
  the correct phase has to come from the app shell's own accumulated knockout record rather
  than from the engine's guess. Noted on #76. **Nobody is on this.**
- **Pit boxes are spaced 11m apart along the CENTRELINE, but the cars parked in them sit 4m
  outboard of it, so on a curved pit lane the spacing compresses.** Found while fixing #83
  by moving the pit-lane-start placement into the working lane, which is where the boxes
  are: at Monaco the closest body-to-body approach between two adjacent parked cars went
  from **2.24m to 2.00m against a 2.0m car width** and `probe:pitcrew` reported a touch.
  `PitGeometry.boxS` returns a lap distance and is what the paint, the garages, the crews
  and the race engine all lay out from, so correcting it means converting a spacing measured
  at the garage frontage into centreline distance — which needs the local curvature, and
  `pitLaneGeometry` is given only the `TrackDefinition` and the lap length, not the spline.
  The placement change was reverted rather than shipped, so **nothing regressed and nothing
  is fixed**; Monaco's margin between two parked cars is 0.24m on the lane centre today and
  0.00m four metres outboard. Blast radius is `TrackMesh.ts` (held by #48), `Paddock.ts`,
  `PitBoxMarker.ts`, `PitCrew.ts` and `RaceEngine`. **Nobody is on this.**
- **A car pulls into its pit box from 34m out, crossing the working lane in front of up to
  three other boxes** (`PIT_BOX_PULL_IN_M = 34`, `PIT_GARAGE_SPACING_M = 11`). A car
  already stopped in one of those boxes is `inPitBox`, which `resolveContacts` skips
  deliberately so a crew can work without cars shoving each other. So two cars CAN share
  ground in the working lane during a stop, and the working lane is 4.0m wide against two
  2.0m cars — it physically cannot hold two abreast. **Measured and it does not currently
  happen:** `probe:pitcrew`'s new section runs full Q1 and Q2 segments on Monaco, Bahrain
  and Monza and finds 0 overlapping samples with a worst gap of 2.24m at Monaco, so nothing
  in a qualifying segment exercises it today. It is written down because it is a mechanism
  the measurement does not disprove for a RACE, where twenty cars stop in twenty boxes, and
  the probe that would catch it now exists and would need a race staged through it.
  **Nobody is on this.**

### Landed with My Team but deliberately not built
- **Sponsors are not a system.** `commercialIncomePerRound` is the team's baseline revenue
  and is labelled as such in the code. Named brands with minimum fan ratings, signing
  bonuses, contract objectives and their names painted down the car are Layer 4 of
  `docs/CAREER_MODE.md` and do not exist. The user asked for sponsors by name.
- **No press conferences, publicist, marketer, PA, manager or agencies.** The newsroom
  generates true statements about things that happened; nobody speaks to the player.
- **A team-mate's contract can run out and be re-signed, but there is no wider transfer
  negotiation** — no offers to the player, no rival teams bidding for their seat.
- ~~`Career.spendPrepSlot` is reachable now, but the preparation screen is the only place
  the narrative layer is touched by the player.~~ **`Career.declareRivalry` is reachable
  too, as of #77** — Driver Details, Rivals, Declare — and Recognition spends a
  preparation slot through `spendPrepSlot` rather than reimplementing it. What is still
  true is that nothing SPEAKS to the player: `PressConference.onAnswer` and the `effects`
  lists remain display-only.
- **A driver market exists and is not a negotiation.** #77 built the market table, the
  valuation, the acclaim figure and the buyout, and every one of them reads the ratings
  model. What it does not do is bid: no rival team offers the player a seat, no agent
  negotiates, and `buyoutUsd` is priced but nobody can pay it. The screen is honest about
  this — there is no button that pretends otherwise.

### The swerving (#46): it is the INPUT PATH, not the gearbox (#45) and not the car
Reported in the same message as #45 — *"additionally, the car is swerving a lot I thought
this was fixed al?"* — so the first job was to find out whether it was one bug or two.
Two candidates were eliminated by measurement; the third is now located and **unfixed**.

- **The frame-rate steering fix has not regressed.** `probe:framerate`, the `catch gentle`
  case, on `main` today: peak steer input **0.6133 .. 0.6704 across 15–144fps, 9.3% spread**,
  off-line deviation at 15fps **0.132m**. §6 records the post-fix numbers as 9.3% and 0.13m.
  Identical. This was the cheapest candidate to check because it is the only one with a
  recorded before/after, and it is clean.
- **The gearbox lock does not cause the swerve.** `probe:gearbox` §9 flies the identical 2Hz
  pulsed slalom, 220 km/h entry, 6.0s, twice — once in automatic, once with `physics.gear`
  pinned to 4 every solver step (constructed directly, so the comparison survives the #45
  fix instead of quietly becoming two identical runs). Automatic **8.685m** lateral, peak
  rear slip 1.39°, peak yaw 0.4385 rad/s. Pinned in 4th: **7.572m**, 1.59°, 0.4797 rad/s —
  a **0.872×** lateral excursion ratio. The stranded car yaws about 9% harder and wanders
  **less**, not more. #45 is not what the player was feeling when they said "swerving".
- ~~**Cars come to a standstill under a VSC on completely clear track**, and the cause is in
  the neutralised limiter.~~ **The standstill is real and the localisation was wrong twice
  over: the cars were running out of fuel.** Fixed by #10; the trace, the two defects and
  the before/after are in §6. It is worth keeping the wrong answers on the record, because
  both were reached by careful people from real measurements: #26 read thirteen beachings
  and inferred a path-tracking failure, #28 disproved that and inferred a neutralised-limiter
  stall, and both were reasoning from *where the cars stopped* rather than from *why*. The
  question that settled it in one line was "what are the controls doing" — brake at zero,
  throttle open, and the car slowing down.
- **`validate:race` Spa spread is a one-seed sample of a high-variance quantity.** The
  assertion is `slowestCarBest - fastestLap < 70s` on seed 20260729, and at Spa that is
  dominated by how much of a five-lap race happens to be neutralised. Measured over five
  seeds: **74.4s mean and 2 of 5 seeds over the bar on pre-#28 `main`, 52.8s and 1 of 5
  after.** An intermediate build of #28 failed it at +118s on the sampled seed while being
  better on the mean; the landed build reads +25.4s. **If it ever goes red, do not raise
  the bar** — make it a distribution.

### ~~The halo IS attached, and what is wrong with it is paint~~ — PAINTED (issue #34)

**Done. See §6, "The halo is PAINTED now".** The crown of the hoop takes a thirteenth
swatch in the team's own colour, the pillar and the mounts stay black as `76.png` shows,
`probe:halo` measures it on 11 circuits × day/night × two onboard cameras and behind ten
different teams' cars, and `?haloUnpainted=1` puts the defect back and takes it red. The
entry below is left as it was written because its prediction was exactly right — *"whoever
takes it should note that `probe:carrig` will stay green through both the broken and the
fixed version"* — and that is the whole reason a new probe was needed.

**What did NOT come with it**, and neither is a defect of this work:
- **Luma is blind to hue, and one frame proves it.** `monaco day driver` measures 26.3% of
  the halo's outline with no luma step across it PAINTED against 7.7% unpainted, because
  an orange halo lands on the same luma as a mid-grey city. A metric that can see the
  difference needs a colour-difference measure (CIEDE2000 over the same boundary walk),
  and `probe:halo` measures luma. Reported in full in §6 rather than tuned away.
- **The mirror stalks are still `trim`.** `76.png` enlarged has team colour on the stalk
  and the housing edge too. Out of scope for a pass about the halo, and nobody is on it.

---

### The original entry, kept for the prediction it got right (issue #34)

*"The halo seems to be partially off."* Established rather than guessed, which is what the
issue asked for. **It is geometrically attached and there is no gap to close**:
`probe:carrig`'s bolted-joint section is a volumetric test with no tolerance in it —
"genuine joints measure zero" — and the hoop, the pillar, the pillar root and both mounts
are all inside it at **146 parts in 1 cluster**. The driver's-eye frame in
`audit-out/car/now/day-high--driverEye.png` shows the hoop as one continuous arc.

What makes it read as detached is that it has **no silhouette against a dark background**.
The halo is painted from the `trim` swatch: `0x1e222a`, luma 34/255, roughness 0.42,
metalness 0.02 — near-black, deliberately, because that swatch is shared with the painted
suspension and driving it from the design's trim colour turned every wishbone into a white
rod (the reasoning is in `Livery.ts` and it is right about the wishbones). Against a night
sky, a dark grandstand or a shaded pit straight the tube has nothing to separate it from
what is behind it and segments of it disappear.

Both reference frames disagree with that. **`76.png`** — the Zandvoort onboard the user
called *"the best image"* — has a Mercedes halo with a **bright teal top edge running the
whole way round the hoop**, and **`90.png`**'s Aston has the halo in the car's own green.
Every real car paints it, and that painted top edge is precisely what makes it read as part
of the body rather than as a black arc floating over the cockpit.

**Deliberately not fixed here.** The change is a swatch assignment — a halo swatch split
out of `trim`, or the halo taking `body`/`accent` — and `src/render/Livery.ts` plus
`CarMesh.ts`'s **materials** were held by another agent for the brand-override repair while
this was in flight. Touching them would have been a merge conflict on the file this
project's whole livery system lives in. **Nobody is on this**, and whoever takes it should
note that `probe:carrig` will stay green through both the broken and the fixed version,
because it is not a geometry question.

### ~~The race-control strip against `77.png`, listed rather than fixed~~ — DONE (issue #15)

**Done. See §6, "The race-control strip, element by element".** Every row of the table
below is fixed and `probe:hudstrip` measures it against `77.png`, decoding the reference on
every run rather than trusting the numbers in this file. The original list is kept because
it is a good example of a defect being fully characterised by one agent and fixed by
another, and because **one row of it was wrong**: the numeral is BLACK on the red block, not
white. The block histograms 3,531px of red against 62px of near-black ink and its brightest
pixel is `#c32426`. §4's rule about re-running a number before quoting it applies to numbers
read off a picture too.

| | `77.png` | ours BEFORE (`pushControlCard`, `.hud-control`) |
|---|---|---|
| left mark block | **red**, carrying TWO devices — crossed flags and the roundel | `#061029` near-black navy, 38px, one 22×22 device |
| body ground | near-black | navy `#0a1738` |
| headline | the flag state, **red**, heavy, uppercase, wrapping to two lines | `RACE CONTROL: ` in bold then the text, **white**, one line |
| the prefix | **there is none** — the reference opens on the message | every bulletin opens `RACE CONTROL:` |
| instructions | white, lighter, uppercase, **one per line** (`DO NOT EXCEED DELTA PACE` / `- NO OVERTAKING`) | one `.control-detail` line, fields joined with ` · ` |
| right block | **red**, a large ~~white~~ **BLACK** numeral — the message's number in the sequence | **absent** |
| severity | a red flag is red | **nothing.** `grep 'hud-control.tone'` over `styles.css` returns NOTHING: `tone-urgent`, `tone-warn` and `tone-info` are set on the element by `pushControlCard` and styled only for `.hud-alert`, `.hud-radiocard` and `.strat-card`. A critical bulletin is drawn exactly like an informational one |

**What is NOT done**, and neither is a defect of this work:

- **The DECISION variant is untouched.** `pushControlCard`'s `is-penalty` branch keeps its
  segmented form — badge, sentence in red, driver, `!` end cap — because `77.png` is a
  red-flag frame and carries no penalty banner, so there is nothing to measure it against.
  It shares the strip's mark block and its red, so the two read as one system, and that is
  as far as the reference supports going. **Nobody is on it.**
- **The strip's own width is ours, not the reference's.** `77.png`'s strip is 528 of 1200
  frame pixels — 44% of the frame width — and `.hud-controls` is `min(420px, 100vw - 720px)`,
  which on a 1400px desktop is 30%. The reference's 44% would put the strip through the
  running order on the left and the sector panel on the right, both of which this HUD has
  and that broadcast frame arranges differently. `probe:hudstrip` measures every block as a
  fraction of the STRIP for exactly this reason, and the strip's fraction of the FRAME is
  reported and not asserted.

### The halo is painted, but a dark livery still gets a dark halo (issue #34)

Measured, reported, and left as a decision for the user rather than tuned. `probe:halo`
draws the same frame twice — once as it ships and once with the halo cell of the atlas
overwritten by the trim cell — and the difference is the paint. Over 52 measurements the
lift runs **7.9 to 140.9 display levels**, and **2 of the 52 are under 20**: `#0e3b5c` at
15.5 and `#7a1020` at 7.9, a navy and a dark red. In a daylight frame `#6b2d8f` joins them
at 12.7 and the other two fall to 4.7 and 8.1. Their halos are nearly as dark as the black
they replaced **because their bodies are**.

That is not obviously wrong — `90.png` is a dark green halo on a dark green car — and the
probe's bound is deliberately a noise floor rather than a bar set above those three,
because a bar set above them is a bar demanding that three liveries be bleached. The real
question is a look decision: **a black-liveried car in the reference takes its ACCENT, not
its body** — `76.png` is a black Mercedes with a teal hoop — and `haloColour`'s floor
(relative luminance 0.15, from the hardware black's own 0.132) currently moves only
Cadillac. Raising it to catch Ferrari's 0.206 and Audi's 0.198 would give them cream and
silver halos, which is a bigger change than it sounds. **The user should look at a dark
car and say.** Nobody is on this.

Also measured and not fixed: **`monaco day driver` has LESS luma contrast painted than
unpainted** — 26.3% of the outline with no step against 7.7% — because an orange halo lands
on the same luma as a mid-grey city. Luma is blind to hue by construction. Seeing that
difference needs a colour-difference metric (CIEDE2000 over the same boundary walk) and
`probe:halo` measures luma. Full table in §6.

### Sparks at Suzuka and Zandvoort are still a 3.4-second shower

`probe:effects` bounds the longest unbroken shower at 4.0s and the two worst circuits now
measure **3.40s** and **3.38s**, down from 10.35s and 7.45s. That is inside the bar with
0.6s of room and it is not comfortable. The remaining length is real contact — the plank is
down for 23.1% of a Suzuka lap at a non-zero median load of 0.50 — so shortening it further
means either a claim about the ride-height model, which is `src/physics/` and was not
touched here, or tuning `PLANK_MEAN_TAU_S` until the number is prettier, which is the thing
§3.3 forbids. **Reported with the measurement rather than tuned away.**

### #19 asked for a brake light and there is no such part

Recorded here because the next person to read the issue will have the same instinct. A
Formula 1 car has no brake light; the phrase appears in neither regulation set; and the
reference night frame `90.png` shows two cars on slicks under floodlights with nothing lit
on either. What landed instead is the mechanism a viewer is actually looking at — the rear
lamp flashing under MGU-K recovery, which happens under braking — plus the brake-disc glow
that was already there. **If the user wants a literal brake light anyway, that is a
deliberate departure from the regulations and they should be the one to ask for it.**

### The car has no over-wheel winglet, and putting one back needs the corner redesigned
Issue #47 closed by **removing** the 2022-style blade above each front tyre rather than
bolting it on, because it cannot be bolted on: the two upper wishbone legs block
[−29.0°, −7.0°] and [+4.3°, +25.9°] about the hub axis and a support swept through ±24.1°
of lock needs 48.1° of clear angle, at every radius. Full arithmetic in §6. **The car
therefore reads slightly pre-2022 from a three-quarter view**, which is the exact thing
§6's original entry added the winglet to fix — so this is a real regression in fidelity
traded for a real fix in assembly, deliberately and with the numbers written down.

What would actually solve it: a support with an aperture around the wishbone (which is how
the real part does it), which needs a loft primitive that can cut a hole, or a corner where
the upper wishbone's outboard end sits high enough that a support can pass under it. Both
are corner redesigns, not numbers. **Nobody is on this**, and it should not be reattempted
without `probe:carrig`'s steering-lock section watching, because a straight-ahead
measurement passes every version of it that is wrong.
- **The probes can now fail, and what they say is that the CAR is not the problem.** The
  four handling probes all exited 0 while the player could see the car swerving, and two of
  the four had no assertions at all. That is fixed — §6, "The handling probes could not
  fail" — and with the instruments able to go red, every open-loop measurement of the
  vehicle still passes: nothing spins under a steady input, turn-in is 0.025–0.083s against
  a 0.35s bar, the front axle saturates first at 90/150/220/300 km/h, and a lift at the
  limit settles at 3.4–3.7° of sideslip. What fails is the closed loop through the keyboard:
  **the same driver holding the same 2.0g corner at 200 km/h wanders 7.67m through the keys
  and 0.12m with a wheel — 62×** — because the wheel springs back to centre at 5.5 units/s
  against a 3.4 units/s ramp, so a steady mid-corner lock is a 0–0.71 sawtooth where 0.253
  was wanted. **The swerve is the input path.**
- ~~**What has NOT been done about it**~~ — **the three candidates have now been measured
  and one of them ships as the default.** See §6, "Three candidates for the swerve".
  `probe:handling` **7 ok / 4 failed → 10 ok / 1 failed**. **What is still open is the
  remaining failure**, and it is two lanes:
  - **the 280 km/h STRAIGHT, 2.6–3.3m of wander in every one of the fifteen configurations
    swept and at all three frame rates.** No candidate moves it and none of them is close;
    the wheel arm holds 0.02–0.11m on the same lane. This is a floor the return rate, the
    rack rate and the publish mode are all irrelevant to, and it has not been diagnosed.
    The prime suspect is the driver model rather than the car — `LOCK_BAND = 0.015` in
    `keyboardRig.ts` is a deadband the KEYBOARD arm has and the wheel arm does not, and
    0.015 of lock at 280 km/h is worth about 0.38g — but that is a hypothesis and nobody
    has measured it. **Do not touch it without checking the wheel arm first.**
  - **the 2.6g/280 km/h corner at 4.83m.** The old feel left the road here entirely; the
    default now holds it at every frame rate but still wanders more than a car's width.
- ~~**Also still open: the 30ms press that is worth nothing at 15fps.**~~ **Fixed**, by the
  mean-lock half of the default: **0.000m → 0.232m at 15fps**, frame spread **dead/182% →
  4.0%** against a 15% bar, and `probe:framerate`'s edge section goes from *"AND SOME
  PRESSES ARE STILL LOST"* to *"no press is ever lost"*. See §6.
- **Still unexamined:** the track-surface and centreline work that landed 2026-08-03
  (`TrackMesh.ts`, `TrackSpline.ts`) has not been tied to the swerve either way; #54's
  un-interpolated heights are somebody else's branch; and nothing here has been driven on a
  real circuit at race pace in traffic, which is the one thing the user actually does.
- **`probe:racingline` section 3 is now asserted and three circuits fail.** Monaco 1.042 at
  s=408m, Zandvoort 1.032 at s=3137m and COTA 1.032 at s=4995m ask a driver in the loop for
  102–104% of the grip his car has **while the road ahead is still reading GREEN**. Spa
  1.017, Suzuka 1.012 and Interlagos 1.001 also exceed the limit but had already turned
  amber, so the driver was warned; those are reported and not asserted. This is the user's
  *"if the racing line is green how did i go off the track?"* and it is a live bug in
  `src/render/RacingLine.ts`. **PARTLY DIAGNOSED AND PARTLY FIXED — see "The AI pace gap is
  three deficits" below.** The cause of most of it was `capabilityOf` handing the overlay
  `baseMu * tyre`, which is 28.7% more grip than the vehicle model produces; that is
  corrected. **The residual is still live and the probe now names four circuits rather than
  three**, because it also stopped flying a car that could brake 28% harder than a real one.
  ~~**Nobody is on the residual.**~~ **CLOSED, and it was never the display** — the four were
  a hole in the probe's own colour classifier, which scored a road drawn (1.00, 0.41) as
  GREEN and then flew its driver into the corner on the strength of it. 4 → 0, with a sweep
  proving no band edge moved. See §6, "The four green lies".

### The AI pace gap is three deficits, and only one of them is the AI (issues #1 and #30)

**Neither issue is closed.** What changed is that "1.43× reference" has been split into
parts that can be attributed, and two of the three parts are not in `src/ai/` at all.

**First, the number itself had moved and nobody had re-run it.** Re-baselined on merged
`main` (3f229b7), 55 races, 11 circuits × 5 seeds — **and re-baselined AGAIN on `ae6c981`
(2026-08-04), because the count held at 11/55 while the mean did not:**

| | issue #30 as filed | `main`, 2026-08-03 | `main` `ae6c981`, 2026-08-04 |
|---|---|---|---|
| races failing | 13 / 55 | **11 / 55** | **11 / 55** |
| mean lap/reference | 1.3662 | **1.3131** | **1.3284** |
| Monaco fastest | 151–175% | **148–150%** | **148–150%** |
| Monaco off-track | 107–123 | **mean 27.0, worst 28** | **mean 27.0, worst 28** |
| Silverstone | 152%, 171% | **passes on all five seeds** | **1 of 5 fails, at 160%** |
| mean off-track | — | 40.65 | 39.89 |
| mean retirements | — | 0.84 | 0.62 |

**Read that third column as the warning it is.** The headline count is identical and three of
the rows underneath it are not: the mean is 1.5 points worse, Silverstone has come back on
one seed, and the failure list has picked up three SPREAD failures (Spa 177.9s, Suzuka
150.7s, COTA 103.8s) that the 2026-08-03 run did not have. **A count that has not moved is
not evidence that nothing has moved** — this is the `probe:fieldsize` lesson in §8 with a
different probe, and it is why the 2026-08-03 table's own warning about PR #89 not having
been re-run against it was the right instinct.

So **the off-track half of #30 is gone** and **Silverstone is gone**, both from work that
landed the same day and neither claimed by anybody: #10 (fuel), #4 (centreline easing) and
the `aeroBalanceFront` 0.435 → 0.40 change, whose own comment in `VehicleSpec.ts` records
`1.507 → 1.444` and is the largest single contributor. What is left of #30 is Monaco's
**pace**, at 148–150% against a 145% bar — marginal now, where it was not.

**Second: `probe:racesweep` prints a per-circuit table now.** Its failure list said
`monaco: 113 off-track excursions` at 113 and said nothing at all at 89, so *"Monaco stopped
failing"* and *"Monaco is fine"* were the same output — and the difference between them is
the entire question #30 asks. A sweep whose only per-circuit reporting is its own assertions
can tell you something is broken and can never tell you whether it improved.

**The table, measured at `f40b641`** — and it is stamped with the commit deliberately,
because **PR #89 has since landed in `src/race/` and this has NOT been re-run against it**:

```
  circuit        lap/ref  worst   off-track  worst   spread  retire  finish
  bahrain        1.283  1.290       32.2     36     18.7    0.20   19.80
  jeddah         1.312  1.361       26.8     29     67.1    1.40   18.60
  monaco         1.490  1.501       27.0     28     32.3    0.80   19.20
  silverstone    1.312  1.388       57.6     84     20.0    0.40   19.60
  redbullring    1.259  1.263       40.0     47     17.2    0.00   20.00
  spa            1.315  1.335       56.4     89     96.2    1.60   18.40
  zandvoort      1.311  1.317       34.8     40     24.2    0.40   19.60
  monza          1.252  1.419       44.0     51     31.0    1.00   19.00
  suzuka         1.258  1.303       40.6     60     55.7    1.40   19.00
  cota           1.347  1.395       56.2     91     41.5    2.00   18.00
  interlagos     1.307  1.313       31.6     35     14.1    0.00   20.00
```

**Two things in it that the failure list could never have shown, and both matter.**

- **Monaco's excursions are 27.0 mean / 28 worst, against the 107–123 the issue was filed
  on.** That is not "under the bar", it is a quarter of what it was, and it is the number
  that says the off-track half of #30 is genuinely fixed rather than marginally passing.
- **THE EXCURSIONS DID NOT GO AWAY, THEY MOVED.** COTA is at **91 worst** (the one
  off-track failure in the sweep), Spa at **89** and Silverstone at **84** — all three
  sitting on the 90 bar, none of them named in #30, and none of them visible in any run
  before this table existed. Monaco was never the general case; it was the circuit that
  happened to be over the line first. **Nobody is on this.**

**Monaco's `lap/ref` reads 1.490 here and its failures read 148–150%, and both are right.**
The column is the mean over five seeds of the FASTEST lap in the field; the failure line is
per seed. They agree — but note that Monaco's mean is the only one on the calendar above
1.45, so it is the only circuit failing pace on every seed rather than on some.

**Third, and this is the finding: the reference lap is not reachable, and nothing had ever
checked.** `scripts/diagAiPace.ts`, all eleven circuits:

| | mean | what it is | on this branch |
|---|---|---|---|
| ACHV / REF | **1.0745** | the floor. Nobody can drive faster than this. | 1.0745, unchanged |
| SOLO / ACHV | **1.1658** | the controller — the only part `src/ai/` owns | **1.1761** |
| SOLO / REF | 1.2531 | one car, empty circuit | 1.2642 |
| RACE / REF | 1.3131 | twenty cars, from the sweep | 1.3351 |

The 2026-08-04 control run on `ae6c981` reproduces the first column's SOLO/ACHV as **1.1659**,
so that figure is still good. **The fourth column is worse on purpose and the reason is
below** — see "Where it actually goes is corner exit and the traction limit".

`REFERENCE_CAR.mu` is 1.86, fitted by `npm run calibrate` against real pole times through a
**point-mass closed form**. `VehicleSpec.baseMu` is 1.70 and is a **magic-formula
coefficient, not an achievable friction coefficient**. Four places evaluate
`mu * (m*g + cl*v^2)` and read `mu` off one or the other as though it were the lateral
acceleration the car will produce: `solveSpeedProfile`, `corneringSpeedForCar`,
`brakingDecelForCar` and `AIVehicleController.corneringSpeedLimitMs`.

**`npm run probe:envelope` measures what the vehicle model actually produces** — the real
`VehiclePhysics`, real `PHYSICS_DT`, no controller, a steering sweep at five speeds on
eleven circuits with two cars: **0.7770 of the closed form, range 0.730..0.813 over 110
samples.** Braking measures 0.739 of the same form. It is flat across speed, downforce, tyre
and team, which is what makes one scalar the right shape for it — and the probe fails if it
stops being flat, because then it is not.

That is `ACHIEVABLE_GRIP_FRACTION` in `VehicleSpec.ts`. **Proved red for free on its first
run**: the value written into it by hand off one circuit was 0.858, and the probe failed it
and named 0.7770.

**Deliberately NOT applied inside `solveSpeedProfile`.** `REFERENCE_CAR.mu` is not a physical
claim about any car — it is a parameter fitted so the solved lap lands on real pole times,
and moving it re-bases every lap-time assertion in the suite at once. The gap is measured
rather than papered over.

**Applied to the racing-line overlay, which was the visible victim.** `capabilityOf` handed
the display `baseMu * tyre` and the display colours GREEN against it, so it was promising
28.7% more grip than the car has. That is the user's *"if the racing line is green how did i
go off the track?"*. `rawCapabilityOf` is the uncorrected form and exists for exactly one
caller — `probe:envelope` — because measuring the correction against the corrected number
reads 1.000 by construction, which is §3.2 with the arithmetic hidden inside a division.

**`probe:racingline` could not have seen that fix, and that is its own finding.** Its
`capabilityFor` was a **transcription** of `capabilityOf`'s four lines rather than a call to
it. The probe and the game had stopped sharing the code under test: a fix to the real rule
could not move a single number and a defect introduced into it could not fail a single
assertion. It calls the shipped function now.

**And the probe got stricter rather than the display getting worse — 3 failures → 4.**
Correcting `capabilityOf` corrects the car the probe FLIES as well as the ribbon it flies
at, and the flown car had been braking 28% harder than a real one, which was flattering the
display. Controlled run, same fixed probe with the correction switched off: Monaco 1.042,
Zandvoort 1.032, COTA 1.032 — the three §7 has always recorded. With it on: Bahrain 1.049,
Monaco 1.066, COTA 1.031, Interlagos 1.028, and **Zandvoort goes from 1.032 GREEN to 0.921
AMBER** — the only circuit that moves from failing to passing. (Silverstone is 0.964 → 0.981
and was passing either way; do not read it as a gain.) **The
load column is not comparable between the two runs** — its denominator changed meaning — so
what is comparable is the colour at the moment of exceedance, and on an honest car four
circuits still read GREEN past the limit. That residual is a real, live bug and it is in the
colouring rule rather than in the capability. **Nobody is on it.**

**#1 AND #30 ARE NOT ONE PROBLEM, and that is measured.** A single car alone on an empty
circuit goes off track **zero times on all eleven circuits** while lapping at 125% of
reference. So #30's excursion count needs twenty cars and #1's pace gap does not:

- the **pace** half of #30 is #1 amplified by Monaco's geometry — Monaco's floor is
  **111.5%** against Monza's 104.5%, the worst on the calendar, and its controller cost is
  **28 points against Monza's 14**;
- the **off-track** half is a different mechanism that only exists in traffic, and it is now
  under its bar anyway.

**What was NOT reached, and it is most of the remaining gap.** `SOLO/ACHV = 1.1658` is the
16.6% that is genuinely the controller's, and it is not fixed. What is known about it:

- **It is not the commitment scale.** `npx tsx scripts/tuneAI.ts commitment` sweeps
  `AI_TUNING.commitmentScale` from 0.90 to 1.00 and the mean moves only **124.0% → 118.3%**,
  about six of the twenty-five points — and at 0.96 and 1.00 **Monaco stops setting a lap at
  all**, which says the controller there is already at the edge of what it can track.
- **It is not the AI aiming low.** `scripts/diagPaceProfile.ts` publishes the controller's
  real `speedTargetAt` (a new write-only `lastTargetSpeedMs`, so a harness reads the real
  rule rather than a copy) and splits the deficit into "asked for less than the reference"
  and "asked and did not get it". The AI asks for **91–100%** of the reference everywhere
  and achieves **57–94%**. Roughly two thirds of the loss is the second kind.
- **The braking-zone deficit is a symptom, not a cause.** `scripts/diagBrakingZone.ts` traces
  it: the car is slow in the braking zones because it arrives slow, and its pedal application
  is correct for the speed it is doing. Do not go and make the AI brake later.
- ~~**Where it actually goes is corner exit and the traction limit**, and that is where the
  next agent should start.~~ **FOLLOWED, AND IT DID NOT PAY. This is the important entry on
  the page and it is a negative result.**

  The lead was right and there was a real defect at the end of it:
  `tractionLimitFraction`'s denominator was re-derived rather than shared, credited the car
  with full `ersPowerW` whatever the deployment mode was doing, and measured **1.088× the
  force the drivetrain really makes** over corner exits on all eleven circuits. That is
  fixed, asserted by `probe:envelope` §2, and described in §6.

  **It bought no lap time, because `AI_TUNING.throttleShare` had already spent it.** The
  error was not a constant: it was 1.212 in `harvest`, 1.084 in `balanced`, 1.025 in `push`
  and 0.998 in `overtake`, so a nominal share of 1.03 was a real throttle discipline
  wandering between 0.85 and 1.03 of the axle's true limit **as a side effect of which ERS
  mode the car was in**. Correcting the denominator leaves 1.03 meaning what it says, and the
  field 3% past its traction limit costs races:

  | | `main` | fixed denominator, share 1.03 | fixed denominator, share **0.95** |
  |---|---|---|---|
  | races failing | 11 / 55 | **14 / 55** | **10 / 55** |
  | mean lap/reference | 1.3284 | 1.3382 | 1.3351 |
  | worst off-track, Spa | 73 | **96, 106** (over the bar) | 70 |
  | mean retirements | 0.62 | 1.02 | 0.73 |
  | mean spread | 30.98 | 32.92 | **26.40** |
  | **mean SOLO/ACHV** | **1.1659** | **1.1599** | **1.1761** |

  0.95 ships, because it is below `main` on the suite's own arbiter and cuts spread by 15%.

  **It is not free and Spa pays for it.** `spa` goes 1.309 → **1.501** lap/ref and supplies
  three of the ten remaining sweep failures, and `validate:race` goes **2 failures → 3** —
  `main` fails Monaco 150% and COTA 145%, this branch fails Monaco 150%, Spa 154% and an
  81.1s Spa spread. **The mechanism is known and it is the same coupling**: 0.95 is *more*
  aggressive than `main` was while harvesting (0.85 → 0.95) and *less* while attacking
  (1.032 → 0.95), and Spa is the circuit with the most overtaking and the longest
  accelerations out of medium-speed corners. That is the strongest single piece of evidence
  for making the share ERS-aware rather than flat, which is the follow-up below.

  **And SOLO/ACHV goes the WRONG WAY, and #1's 16.6% is not reduced by any of this.**
  Interpolating the two measured points puts share 1.00 at SOLO/ACHV 1.166 and roughly
  12/55 — which is `main` on both axes. **The pace/stability trade along that constant is
  close to flat, and `main` was already sitting near the efficient point *because* the ERS
  coupling was doing a crude version of it.**

  Two things follow, and the next agent should have both before starting:
  - **`tuneAI.ts throttle` cannot choose this value and will tell you it can.** It flies ONE
    car and reports 11/11 clean, **zero** excursions, monotonically faster, at every value
    from 0.85 to 1.10. The whole cost is in traffic. This is #1 and #30 being different
    problems, stated by the instrument that gets it wrong.
  - **The coupling that was removed was accidentally the right SHAPE** — more throttle while
    deploying onto a straight, less under a neutralisation. Making that explicit, as a share
    that varies with ERS mode or with whether the corner is opening out, is the first thing
    to try. It is new behaviour in `src/ai/AIVehicleController.ts` and needs its own sweep
    budget: about 25 minutes of wall clock per candidate value, and a single car cannot
    stand in for it.

`probe:grade` went from **6 ok / 10 failed** to ****12 ok / 4 failed**** against
`reference/target/`. What is left is not tuning, and the measurements say what it is.

- **The scene's DYNAMIC RANGE is the residual, and a grade cannot manufacture range.**
  `76.png` holds a median of 81 *with* an RMS contrast of 57.1 — a dark median under a wide
  spread. Every exposure our renderer can be set to trades one for the other: at the level
  that puts our median near the reference's, our spread falls to 34–40, and at the level that
  holds the spread the median is 50 too high. The exposure sweep is in the PR and it is
  monotone in both directions. **What our world lacks is deep shadow and specular highlight,
  not a curve.** The candidates, in the order a measurement should attack them: ambient fill
  (a hemisphere light, an environment probe, a fill light and a rim light all lifting every
  surface that faces away from the key), the exponential fog, and the very large untextured
  surfaces — the run-off, the barrier faces and the terrain — that occupy a third of the
  frame and return one flat value each. **Nobody is on this.**
- **Monza's frame is 50 code values brighter than Zandvoort's under identical settings**
  (147 against 136 before the final grade; 202 against 166 on `main`), while the two
  reference frames differ by 8. So there is a per-circuit brightness variation of about 1.4×
  that no global exposure can serve, and it has not been diagnosed. The exposure is set from
  Zandvoort because the user named `76.png` "the best image", and **Monza's residual is
  reported rather than averaged away**. Prime suspect is how much sky each frame contains
  against how much shadowed geometry, which would make it a framing artefact of the probe's
  window rather than a renderer defect — but that is a hypothesis and nobody has measured it.
- **The near-field high-frequency detail is a third to a sixth of the reference's, and it is
  not this work's ground.** Mean absolute Laplacian over the compared band: Zandvoort
  **10.3 against `76.png`'s 20.8**, Bahrain's floodlit road **3.3 against `90.png`'s 19.7**.
  The night road is the extreme case — a six-fold deficit — and it is the asphalt carrying
  essentially no texture. That is issue #48's ground (`TrackMesh.ts` / `SurfaceDetail.ts`)
  and the `materials/asphalt` set that `scripts/fetchAssets.ts` now pulls is explicitly the
  #48 agent's to bind. **Recorded here so the number exists, not claimed as closed.**
- **`materials/concrete`, `materials/grass` and `materials/gravel` are fetched and NOT
  BOUND.** They are trackside and therefore in scope, and they are exactly what would fix the
  "huge untextured surfaces" item above, but the surfaces that want them — the run-off, the
  verge and the barrier faces — are all built in `TrackMesh.ts`, which the road-surface work
  holds. Binding them from a second file would have produced two materials for one surface.
  The honest state is: **the assets are on disk, the surfaces that need them are in somebody
  else's file, and the two have not been introduced.**
- **The trackside inventory is better than the brief assumed, and the gap is specific.** An
  audit of what the renderer actually draws found grandstands with real per-person crowd
  geometry and roofs, a continuous advertising hoarding ribbon with twelve invented sponsors,
  chain-link catch fencing with a measured shimmer fix, marshal posts with live FIA panels, a
  start/finish gantry, braking boards, trees and a fully detailed pit building with a media
  centre. What is genuinely absent, measured against the reference frames: **TecPro barriers
  and tyre walls; marshals as people; catch fencing on street circuits** (skipped entirely,
  so Monaco and Jeddah have bare walls); **palm trees or any vegetation variety beyond one
  cone-and-cylinder**; **DRS, sector and timing gantries** (there is exactly one gantry per
  circuit); and **crowd variety between stands** — every trackside stand on a circuit is one
  instanced geometry off one seed, so it is literally the same crowd repeated.
- **`dusk` is not fitted and cannot be.** No circuit in `src/data/tracks/circuits.ts` uses
  it — all eleven are `day` or `night` — so there is nothing to shoot, and there is no dusk
  frame in `reference/target/`. Its grade is the day grade with the toe eased, on stated
  reasoning, and it is labelled a guess in the source.
- **Frame time was NOT measured on a quiet machine, and no absolute number from this work
  should be quoted.** Load average was 36–71 for most of the session and **203 during the
  final shoot**. What the changes can cost is bounded by inspection and stated as such: the
  grade is ~15 ALU operations inside a full-screen pass that was already running; the HDRI is
  a one-off download and PMREM filter with no per-frame cost, because a filtered cubemap
  costs the same to sample whatever produced it; the masts are three draw calls and about
  6,200 triangles at two circuits. `PERF_PAIR=gradelook` was added to `probe:renderperf` to
  isolate the grade block from the pass around it, and **one** paired run was taken, at
  Bahrain, at load average 205: **grade on 36.12ms, grade off 35.97ms, paired delta +0.37ms
  over 12 cycles, spread −0.63..0.98.** The spread straddles zero, so the honest reading is
  that the grade block's cost is **not distinguishable from zero** — and the 36ms absolute is
  a measurement of this machine's contention, not of the renderer, and must not be quoted as
  a frame time. **Nothing else was measured**: no viewport sweep, no phone geometry, no
  whole-frame before/after, and no second circuit.
- **`probe:graphics` PASSES: 72 ok / 0 failed** — but it took two attempts, and the first one
  is the load-fragility §7 already records rather than anything about the change. That run
  reached 52 ok / 0 failed and then died on a puppeteer navigation
  (`Execution context was destroyed, most likely because of a navigation`) at load average
  205; re-run at load 72-110 it completed clean. **Note the count: §6 above says "67 checks"
  and the probe now runs 72**, so that figure is stale by five rather than anything having
  regressed. Its section 6, the eleven-circuit sweep, is skipped by default and needs
  `GFX_CIRCUITS=1`; it was not run.

### Reported by the user and not yet addressed
- **Lap times of cars that have completed a lap, in a RACE. Issue #35, still open, and
  now with a number on it.** *"why are you waiting on me to display their times?"* The
  LTCS half is answered and measured: `probe:tower` puts the player in their garage with
  zero laps while nineteen rivals run, and **19 of 19 rivals' times are drawn** on a
  practice and a qualifying board on a desktop. The RACE half is not, and it is a
  conflict between two of the user's own instructions rather than a bug nobody has
  found: measured at Monza with the player retired on the grid, **17 rivals had set a
  time and 17 of 17 race rows drew a cell 0px wide with the right string inside it** —
  and the race board in `reference/target/68.png`, which the user said *"copy this!!!
  don't change shit from it"* about, has no lap-time column in it at all. A column was
  built, measured and taken back out. **The user has to arbitrate**; `probe:tower` §1
  prints the number every run under `REPORTED (#35, open)`.
- **The visual copy of the reference board — issue #76. Landed, and here is exactly what
  did NOT come with it.** The header, the type, the column positions, the row scale, the
  colour of the ground, the size relationships and the fastest-lap badge are all measured
  against `reference/target/68.png` now and asserted by `probe:tower` §5 — see §6. Three
  things are still not the reference and will not become the reference without a decision
  the user has to make:
  - **The row is 0.104 of the panel's width against the reference's 0.171** — 61% of it,
    up from 0.067 (39%). It cannot go further while the board carries twenty cars: twenty
    rows at the reference's own ratio on a 212px panel is **725 pixels of running order,
    and a 900px viewport that also has to carry a notice rail has about 580.** The
    reference board has nothing under it. Growing the row past this costs either a car
    (issue #17, reported) or the radio card (measured — see `TOWER_GROWTH_RESERVE_PX`).
  - **The typeface is Titillium Web, not F1's own.** `Formula1 Display` is proprietary and
    `scripts/fetchAssets.ts` deliberately does not fetch it. Titillium is the closest OFL
    relative and it is visibly not the same face.
  - **The mark is `F1SIM`, not the F1 logo**, which is a registered trademark. The header
    reads `F1SIM RACE` where the reference reads `F1 RACE`.
  Side-by-side pictures of our own board, before and after, at one scale, are in
  `docs/board/`; the board's own portraits are written to `hud-out/tower/` by
  `probe:tower` every run.
- **A stationary player in the first garage stops the entire field leaving the pit lane.**
  Found while building `probe:tower`'s scenario and measured on its own: an idle player at
  index 0 in practice or qualifying at Monza leaves **0 of 20 cars out of the pit lane
  after fifteen minutes**, in both session kinds; moving the player to the last box lets
  the other nineteen out and 19 of them set times inside five minutes. This is the same
  "the AI will not pass a stationary car" family as #28, in the pit lane, and
  `probe:hudtext` has a comment about it that predates this measurement. **Nobody is on
  this**, and it belongs to the AI rather than to the HUD.
- ~~The pit crew currently reads as blocky figures — the exact thing the user rejected
  ("forget about the lego people"). Nobody has measured it.~~ **MEASURED, and fixed —
  issue #24, see §6.** The old entry was right to be suspicious of itself: the limbs were
  already capsules and the torso had already been rebuilt as oval sections, and the
  complaint was still true for a different reason. Off the drawn triangles, the twenty-one
  crew were **1 distinct figure of 21**, at **0.0cm of stature spread**, a **1.00× surface
  ratio**, **0 of 21** down on one knee and **1 colour layout** across the whole crew.
  They are now 21 of 21, 17.7cm, 1.36×, 21 of 21 (11 left knees, 10 right) and 16 layouts;
  `CREW_LEGACY=1 npm run probe:pitcrew` still fails **11** anatomy checks against the
  shipped figure, which is what stops it coming back.
  **What is honestly NOT done in the 3D crew:**
  - **Nobody's head turns.** The helmet is its own instanced part now, which is what a
    shoulder-line rotation would need, and it is not wired to one. Same gap as the 2D
    body's below, and now the same one sentence away from being closable.
  - **The figure draws 1.66m to the top of the helmet, standing, where `BONE`'s own
    comment says "A 1.78m figure".** Found by the new probe and reported rather than
    corrected: the crew stations, the hub reach, the jack handle's length and the wheel
    height are all authored against the smaller figure, so scaling it is a re-authoring
    job across `PitStopChoreography` and `PitCrew`, not a constant. The build spread is
    centred on what the geometry actually is.
  - **The kit's variety is a team colour plus two neutrals.** No sponsor blocks, no
    numbers, no per-team second colour. `reference/target/89.png` has all three, and §3's
    IP boundary is why the wordmarks in it are not reproduced — but the geometric
    variation is not blocked by that and is simply not done.
- **The PADDOCK is the third part of #24 and it was CUT.** Stated here rather than left to
  be discovered. The previous pit-stop agent named it the least complete item and nothing
  in this pass changed that: the frozen hundred-and-ten crew are gone, the garages have
  team-coloured kerbs and pier faces, and there is nothing else in a bay — no equipment on
  the floor, no team signage above the opening, no depth into the garage that reads as a
  garage rather than as a recess. The one thing it did get, free, is that
  `Paddock.crewGeometry` now scatters the PERSON as well as the pose, so the mechanics in
  the bays and the engineers on the pit wall stand are twenty-odd different people instead
  of one body at slightly different angles — that came with `CrewFigure` and cost nothing.
  **Nobody is on the rest of it, and #24 is left open for it.**
- ~~**`PressConference.ts` and `GarageScene.ts` are unreachable.**~~ **Routed — issue #38,
  closed.** Both have a screen id, a route and a button; `probe:smoke`'s required set holds
  them. See §6. **What #38 asked for and did NOT get: consequences.** The press room's
  `onAnswer` hook and its `effects` lists are display-only — nothing in the career reads an
  answer back. That is the publicist/agencies layer below, and it is still not built.
- ~~**The figures are flat-vector illustrated people, not blocky — but the bodies are
  unfinished.**~~ **Done — issue #22, see §6.** The three defects this entry named are
  measured gone: the podium's stick arm is a two-bone chain with a hand on it and both
  arms are up, the garage crew have arms, and the press desk has six hands on it. The
  landscape phone lays the room and the conversation out side by side instead of pushing
  the answers below the fold. `PEOPLE_LEGACY=1 npm run probe:people` still measures the
  old body and still fails 276 of 1,471, which is what stops this coming back.
  **What is honestly NOT done below the neck:**
  - **The head does not turn with the body.** `PersonLook.turn` slides the features and
    the body is drawn dead front-on in every pose, so a row of people all face the camera
    from the neck down. On a three-person panel that reads as a line-up. The rig would
    take a shoulder-line rotation to fix and it was not attempted.
  - **There is no applause pose.** `reference/target/82.png` has second and third
    clapping with their hands apart; the pose written for it draws the hands meeting and
    overlapping, so it was **renamed `folded`** rather than left carrying a name for what
    it was meant to do — a name that describes an intention is how this project acquires
    load-bearing fiction (§3). It earns its place as the crossed-arm press-shot stance
    `reference/target/70.png` wants. Real applause is a sixth pose and is not built.
  - **Nothing is animated.** These are static SVGs. A podium that does not move is a
    photograph of a podium.
  - **The 3D pit crew (`src/render/CrewFigure.ts`, `PitCrew.ts`) is untouched by all of
    this and is a different rendering path** — see the entry above. #22's work is 2D SVG
    for UI screens and it does not reach the pit lane. **The 3D path was done separately
    under #24** (§6) and it shares nothing with this one but the idea: a rig, a pose, and
    a probe that reads the drawing rather than the rig. The two were checked for reuse and
    there is none — `Body.ts` emits SVG polygons for a 2D scene and `CrewFigure.ts` emits
    `BufferGeometry` for an instanced 3D one.

---

## 8. Process — what has and has not worked

**Worked:**
- Parallel agents with tight, measured briefs, each owning a file boundary.
- Making agents build a probe *before* fixing, and verifying the probe fails on a broken feature.
- Merging into `main` and re-verifying there rather than trusting branch reports.
- Agents that reverted their own work when the measurement did not support it.

**Did not work, and cost real time:**
- **Over-parallelising.** Nine agents on one machine took load average to 36–218. Every
  headless sweep runs Chrome under software rendering; a 2-minute probe becomes 20+ minutes.
  Agents are not stuck, they are queuing. **Keep concurrency to about 4–5.**

  **Re-learned the hard way on 2026-08-03, three times in one day, and the third time is
  the one that matters.** With seven agents the load average reached **209**, and at that
  point the failure is not slowness — it is that *measurement stops being possible*:
  - `regress:exit` produced **issue #25's exact six failures at load 27.6 and 16/16 at load
    6–9, on the same commit.** A whole issue existed because a probe was measuring the
    machine. Two more of its runs died outright.
  - The `probe:smoke` coverage work lost a 25-minute run and a second run to a 120s
    navigation timeout, so its break test could never print its failure list.
  - The asset-loader probe hit a 200 response with a valid PNG *and* an `onerror`, with a
    manual load of the same URL succeeding seconds later.
  - My own verification of a merge died with `TimeoutError` — on the merge that fixed the
    harness defect causing exactly that.

  **The distinction that costs the time: under load, probes do not fail, they TIME OUT**,
  and a timeout reads like a failure. Any red result taken above load ~8 must be re-run
  before it is believed, and any *green* one is equally suspect if it was a sweep that
  should have taken minutes and returned instantly.

  **And there is a third case neither caveat covers — a green that took far LONGER than it
  should.** The #22 agent's `probe:smoke` took three attempts: the first died on a 120s
  navigation timeout at load 268–448, after 305 seconds on the first-run flow alone. The
  one that passed ran **2307s against the 665s §7 records for this probe** — three and a
  half times as long — booting Chrome 32 cold times and opening **32 of 32 required
  routes** with zero throws. That is not a suspect green: a timeout-flavoured false pass
  returns *early*, not late. **Read the wall clock and the work done, not just the exit
  code.**

  Also: the machine is not yours alone. On this box the user's own Chrome accounted for
  **84 of 94 Chrome processes** — so agent count is the part you control, not the whole
  of the load. Check `uptime` before quoting any number, and say plainly when a
  measurement was skipped rather than quoting one taken under load.
- **Quoting a known-failing count instead of running it. `probe:fieldsize` was written down
  as 23, then as 14, then as 14 again, and it was 16.** Three successive entries in §4, each
  one written by somebody correcting the previous one, and none of them measured on the tree
  they were written against. The entry itself said *"the count moves with any change to how a
  race runs — do not read the count as a score"*, which is true and was exactly the reason to
  re-measure rather than the reason not to. **A number that is known to drift is a number
  that must be re-run before it is quoted**, and this file now says that at the entry as well
  as here. Same species as `validate:flags` (recorded as the last known-failing probe for
  longer than it was true) and `shoot:panels` (a de-duplicated list read as its own count).
- **Blaming the load for something that was a real bug.** The list above is right and the
  rule is right, and on 2026-08-03 it also swallowed a genuine defect for two rewrites.
  *"The asset-loader probe hit a 200 response carrying a valid PNG and an `onerror`"* is on
  that list as a load artefact. **It was not.** Vite scans `public/` once at server start
  and its static middleware skips anything not in that Set; every harness in `scripts/`
  passes `watch: null`, so **a file written into `public/` while such a server is running is
  invisible to it and the SPA html fallback answers with `index.html`, 200,
  `Content-Type: text/html`.** Any probe that creates a file under `public/` at runtime has
  this, and it presents as a corrupt asset. Fixed for `public/brand/` by serving it from the
  plugin (see §6, issue #36). **A symptom that matches the load excuse is not evidence for
  it — make the failing component say WHY before accepting the environment as the cause.**
- **Nothing in this project ever ran `npm run build`, and it had been failing on `main`.**
  Found on 2026-08-03 by a probe that builds the site before driving it. A comment in
  `src/ui/styles.css` contained `dist/assets/fonts/titillium*/`, and `*` followed by `/`
  CLOSES a CSS comment: six lines of prose then parsed as CSS and `lightningcss` rejected
  the file with `Invalid empty selector`. Confirmed pre-existing by stashing the branch and
  building a clean `main`. **`vite dev` does not minify and a browser error-recovers over
  the garbage silently**, so the game looked perfect and the only thing that was broken was
  shipping it — on a project whose stated end goal is to be publishable. It also took
  `probe:grain`, `probe:sharpness`, `probe:graphics`, `probe:autotier` and every other
  build-then-drive probe offline, and none of them said why, because the useful line is at
  the TOP of a thirty-line bundler stack. **`npm run build` is not covered by
  `npm run typecheck` and never was. Run it.**
- **Trusting screenshots.** Repeatedly wrong.
- **Verifying on one circuit.** Repeatedly wrong.
- Truncating a search meant to prove absence (`grep | head -12`, importer on line 13).
- Deleting a branch one commit before its tip.
- **An agent switched the shared `~/Desktop/f1` checkout off `main`, and the
  next two merges went to the wrong branch.** On 2026-08-03 the AI-pace agent's worktree
  was somehow bound to the main checkout; it pushed one commit straight to `main` (docs
  only, and it disclosed this unprompted, which is the only reason it was caught quickly)
  and left `HEAD` on its own branch. **The next merge — PR #89, a nine-file engine
  change — landed on `ai-pace` instead of `main`, and `git push origin main` cheerfully
  reported "Everything up-to-date".** That is the tell: a push that claims nothing to do
  right after a merge that reported eight files changed. Recovered by re-merging onto
  `main` and deleting the stray branch.
  **Rule: `git rev-parse --abbrev-ref HEAD` before every merge, and read the branch name
  in the `git push` output rather than the word "main" in the command you typed.**
- **Writing "this does NOT close #N" in a commit message closes #N.** GitHub's keyword
  parser reads `close #35` straight out of a sentence asserting the opposite, and it does
  not care about the negation in front of it. On 2026-08-03 this silently closed **two
  issues that agents had deliberately kept open** and documented at length as unfinished:
  #35 (rival lap times withheld from the live tower — a *different* mechanism from the
  DNF-truncation bug that was fixed) and #22 (people bodies below the neck: podium arms
  are stick rectangles, the garage crew are armless torsos). Both were reopened.
  **Never put `close`, `closes`, `fixed` or `resolves` adjacent to an issue number unless
  you mean it** — say "left open: #35" or "#35 is a separate mechanism" instead. And when
  a merge lands, check `gh issue list --state closed` against what you intended to close;
  an issue wrongly marked done is how a known bug gets forgotten, which is exactly the
  failure this file exists to prevent.
- Completion notifications not always arriving — an agent finished and sat idle while
  counted as in-flight. **Check branch state directly rather than waiting.**
- **Killed agents leave their work on anonymous branches and nobody ever looks.** On
  2026-08-03 a sweep of `git worktree list` found `worktree-agent-aea9aeb446049f08b`
  holding ~4,000 lines of finished people-graphics work (issues #22 and #18) that had
  never been merged, **plus 299 lines of uncommitted probe** in its working tree — the
  single hardest artefact to reconstruct, one `git worktree remove` from being gone.
  A second branch held the full-distance retirement finding that issue #26 is built on.
  Neither branch was named for its work, so `git branch -a` gave no clue either carried
  anything. **Two rules out of this:** name the branch for the work, never
  `worktree-agent-<hash>`; and before removing any worktree, run
  `git status --porcelain` in it and read what comes back.

---

## 9. Reference material on disk

All under `reference/`, **gitignored** (~105MB+), so on the owner's Mac only and never in a fresh clone:

| Directory | What |
|---|---|
| `monoposto/` | 286 frames of Monoposto gameplay |
| `monoposto_ui/` | 110 frames: opening cinematic, main menu, every settings page |
| `real_f1/` | Real F1 photographs (all external views — **no driver's-eye onboard**) |
| `race_clip/` | (if present) frames from the user's own race recordings |

Regenerate with:
`ffmpeg -i <recording> -vf "fps=2,scale=1280:-1" -q:v 3 reference/<name>/f_%04d.jpg`

**Known gap:** there is no genuine F1 driver's-eye onboard still on disk, so the driver's-eye
camera targets are derived from the car's own geometry rather than measured from a frame.

---

## 10. If you are picking this up cold (as written in August; use section 0)

1. Read this file. Then **`TESTING.md`** — it carries every known-failing number, and those
   are re-measured rather than carried forward. Then `docs/CAREER_MODE.md`.
2. `git log --oneline -30` and `npm run` to see the probe list.
3. Check what is running: `git worktree list` and `git branch -a`.
4. Start the dev server and **look at the game** before changing anything.
5. Before claiming anything is fixed, run the probe that proves it, on merged `main`.
6. The user is testing continuously. Expect screenshots. Treat them as bug reports from a
   reliable reporter, because that is what they have been.
7. (Out of date, see 0.3.) **Do not hand them things to try piecemeal.** Their instruction then: *"finish
   everything up first though and I will test it out once you've shipped the final product
   and i don't want to test it out if you haven't shipped it completely."*

### Where it stood on 2026-08-04

`main` is clean, pushed, `typecheck` and `build` both pass. **55 issues closed, 42 PRs
merged**, every one re-verified on merged `main` rather than trusted from its branch.

**Four bugs open**, all with their mechanism already measured — read the issue before
re-deriving anything:
- **#26 / #12 residual** — retirements 6.75 against a bar of 3.0. More than half of what
  remains (8 of 15) is a *healthy* car that simply left the road, i.e. #1/#30's
  path-tracking, not damage.
- **#66** — `car.s` over-runs. The cause is **the ruler**: `dist[i] = i·lengthM/count` is
  uniform and `easeCentrelineKinks()` moves nodes without recomputing it. Monaco's
  tightest gap is 2.247m carrying 3.001m of `s`. Constructor work.
- **#103** — `throttleShare` is a constant where the physics wants an ERS-aware function.
  The old limit was correct in exactly one of eight ERS states.
- **#105** — a wet Spa produces **59 contacts against a dry 3**. Latent, exposed by #97
  making rain reachable for the first time. Nothing had ever been wet.

**Six features open:** #14 UI standard · #20 first run/profiles · #23 the career world
(sponsors, press, rivalries, agencies — `spendPrepSlot` and `declareRivalry` exist and are
unreachable) · #24's paddock and crew faces · #61 radio writing pool · #67 the over-wheel
winglet · #76's remaining artwork (the slot resolves; only the files are missing).

**The reference set is the visual specification** and lives in `reference/target/` with an
`INDEX.md` — 24 images the user supplied, with *"every image that I attached, i want that
to that quality."* Open them with the Read tool; do not work from a description.

---

## 11. Working practice — issues, branches, PRs, review

At the user's request (*"make sure you keep committed, doing issues, prs, code reviews
everything"*), work is tracked on GitHub rather than only in this file.

**Repo:** https://github.com/Preet37/F1Sim

- **Issues** are the backlog. Every outstanding item in §7 has one. Labels:
  `bug`, `feature`, `rendering`, `simulation`, `ui`, `career`, `qa`, `blocked`.
- **Branches**: one per piece of work, named for the work (`fix-corner-cliff`,
  `pit-stop-choreography`), cut from `main`.
- **Pull requests**: every branch opens a PR that references the issue it closes. The PR
  body states what was measured, before and after, and what was *not* done.
- **Review before merge.** The reviewer's job is not to read every line — it is to check
  the three things that have actually gone wrong on this project:
  1. Was it verified on merged `main`, or only on the branch?
  2. Does a probe exist that a *broken* version of this would fail?
  3. Was any tolerance loosened to make something pass?
- **Merge to `main`** only after the suite passes on the merged tree, not on the branch.

The full probe suite is the CI. There is no hosted CI runner; the equivalent is running
the probes listed in §4 on the merged tree before pushing.
