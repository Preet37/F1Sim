# Handover

For an agent that has never seen the chat behind this project. It covers 26 to 30 December 2026. Words in
*"quotes"* are the owner's own. Section 0 of `PROJECT.md` has the working detail: commands, check results,
how to finish the voices.

**In one paragraph.** F1Sim is a Formula 1 game in the browser (TypeScript, three.js, Vite). The owner had
a game they could not play properly, and asked for it to be rebuilt. It now has eleven circuits, a career, a team to run,
a sixteen-chapter voiced story, pit stops, weather and damage. They play it on a Mac, tell you what is
wrong, and decide what gets merged. The job is to keep making it better by that.

## What they care about most

In their words, the night they first left it running: *"what matters to me the most is the user experience, what
do they see when they play the game, the story line, the physics, the game style, the opponents, everything in that
realm"*.

From what they came back to again and again, in this order:

1. **It has to work when they play it.** The first verdict was *"the car doesnt move as it is and nothing works
   at all"*. Checks had passed. Play it like a new player, from the menu, before you say it is done.
2. **It has to look finished.** *"there's a lot of, unfinished, unpolished stuff"*. "Blocky" is the word they use
   most. They compare with F1 25 and Monoposto.
3. **People have to seem alive.** Voices with *"swing or energy"*, mouths in time, hands that hold things, nobody
   walking through anybody.
4. **It has to be like real F1, down to small things.** The driver should press the button on the wheel when the
   mode changes: *"thats what makes it real like even the smallest stuff like that"*.
5. **Nothing in front of the car.** *"I don't think we should ever be cluttering the car."*
6. **They want to see it.** Pictures, short plain answers, and the truth about what is not done. They are learning, and
   like to hear how things work.
7. **Keep going.** *"Why are you stopping here? Keep working overnight."*

## What they asked for

| Asked | State on 30 December |
|---|---|
| Rebuild it so that it can be played and feels like F1; better engine sound; the car from their film | Done, in `main` |
| Eleven graphics techniques, then nine more (reflections, volumetric smoke, god rays, motion blur and others) | Done, at High quality |
| A way to start a race, pit, and understand the battery | Done |
| Better menus, faces and pit crew | Done. People are still the weakest part up close |
| A trailer with music | The first, 1080p, was disliked. The remake, 90 seconds at 720p, was sent; its 1080p version never was |
| Engineer, driver and commentators who talk | Done. Livelier voices are in for the story and radio; **commentary, names and career are still being recorded** |
| A real-looking safety car | Done, with invented branding |
| Choose the driver's face; strategy news from the pit wall | Done |
| Phone controls by tilting | Built. Never tried on a real phone |
| A media storyline, a longer story, one that is about the player | Done: reporters, posts, sixteen chapters |
| Real steering wheel, hands, helmet view, pit stops | Done |
| A 54-point design list (28 December) | Mostly done. **Not there:** red flags, jump starts, formation lap, clutch start, track builder |
| Rivals who are not always faster; no reset after going off; pit entry and exit; gravel; signs | Done |
| A show before the race, and thumbs that press the buttons | Done. The show is voiced |
| Arcs for cars close by, slipstream, room to pass, damage with causes, sparks from the floor | Done |
| Why it freezes | One cause found and fixed. They have not yet said whether it is gone |
| More graphics polish and the missing car sounds | Done, in `main` |
| The keyboard wander at high speed | Smoothing the keys had made it four times worse. Undone on `claude/hopeful-wright-klsm10`, not merged yet: 3.2 m at 280 km/h, still over the 2 m limit |

Never explained: *"there was somehow a slip at the last corner of the first rcae"*. Mentioned once and not built:
Madring as a circuit.

## What they changed their mind about

The right-hand side is what counts.

| Before | Now |
|---|---|
| Do not show it until everything is finished (August) | They test all the time and merge small pieces |
| No real names, then real teams and drivers | Real 2026 names in the career, as data only. No real logos, sponsors or faces. Real drivers keep their helmets on and are given no words |
| A real Mercedes safety car | *"u can just add bullshit logos bro but safety car features u needa add right"* |
| The first trailer, cut fast like the F1 26 one they sent | *"nah this trialer is asss cheeks"*. Remade around the story: *"The film is better"* |
| The 2D opening titles | A short rendered film |
| Car brakes and steers by itself | Only for those who choose it |
| A reverse button | Hold the brake once stopped |
| Put back on the track after going off | *"not like real f1"*: drive out, or call the marshals |
| Eight chapters | *"we need more"*: sixteen |
| Arcs from outside, a small map from inside | Arcs in every view: *"I like the first image you shared not the second one"* |
| Big arcs in fixed places | Small ones that follow the real car and go away when nobody is near |
| Voices up to 65 MB | 68, then 70 |
| *"Wait for the radio"* before merging | *"Merge 113 now"*, a few hours later |
| A smaller AI model for everything, one night | They switched back the next day. The long prompt about "Huddle" was only an example of how detailed to be; it is another product |

## What was tried and dropped

Do not repeat these without a new idea.

- **Steering by trial and error.** Eighteen mixes of rate, return and lock gave anything from 1 to 14 m of wander,
  with no pattern. One that passes may only be lucky: test it from many starting points.
- **More overtaking by pulling out later**, and **more contact by letting drivers misjudge braking.** Neither showed
  beyond noise.
- **Drawn people** in the menus. They never looked human. Pictures of 3D people replaced them.
- **Dirt in blotches** on the road and kerbs. It reads as a fault. Wear must run along the road.
- **Changing graphics quality on the spot.** It froze the picture for three seconds. Everything is prepared while loading now.
- **A flame on every downshift.** It was taken for sparks in the wrong place.
- **The first voice model** (Kokoro): the same tune on every line. Qwen now invents a clip of each person, and Chatterbox
  Turbo speaks after it.
- **Skipping hidden objects (occlusion culling)** and **baked light on circuits.** Open tracks hide little, and weather
  moves the light.
- **Loading the career later.** Saves a fraction of a second and can fail.

## What their screenshots showed

The pictures are not here on purpose: the repository is public, and some show their browser.

| Picture | What it showed | What came of it |
|---|---|---|
| Menu with a blue and yellow car, address ending in 5173 (sent twice, 27 December) | **They were running the old game.** First their folder had not updated; the second time old files in `film/` had stopped the update | The game opens on 5190 and shows its version top right. Ask for that first whenever "nothing changed" |
| Behind the car at Silverstone | The air behind the wing wobbled like glass | Turned down |
| The pit lane from the car, twice | Grass through the tarmac, blocky grey and green people, a black post in the way, pictures spilling out of the mirrors | Fixed |
| Settings and the session list | Dark, empty pages with tiny grey capitals | Menus rebuilt |
| Their own pit stop | Smooth plastic crew, tools floating beside their hands | New crew |
| Behind the safety car at Bahrain | A plain white box | New car |
| Eight photos of real safety cars | What it should look like: light bar, wing, stance | Used for the shape, not the logos |
| A race start on a phone | The damage diagram and buttons on top of the car | Moved off it |
| Two F1 steering wheels, F1 24 and 25, an Alpine from behind, a McLaren close up | **The quality they want:** dense wheel, readable bodywork, worn kerbs, sparks at road level | Wheel, hands, sparks and kerbs redone; still the yardstick |
| Bahrain, stopped in the gravel | A stopped car could never pull away | It can now |
| Second in qualifying | They then started the sprint 13th. F3 reverses the first twelve, so it should have been 11th; and "car 13" was their own, renumbered without a word | The number stays; the show explains the grid |
| A Tesla screen with arcs round the car | What they meant by *"the red bumps"* | The arcs |
| Four of our own arc pictures | A label said 2.4 m to the side of a car that was ahead | Arcs sit where the car is |

## Rules that hold

- Merge only when they say so, each time. Never force-push. Never loosen a check to make it pass.
- The repository is public: no secrets, personal details or screenshots of theirs. New assets go in `LICENSES.md`.
- One engineer, Owen, with one male voice. No imitation of real commentators.
- Nobody here has heard the sound, used a real graphics card or held a phone. Say so when it matters.
- They write several requests at once. Answer every one, also those you could not solve.

## Next

1. Finish the voices: `PROJECT.md` 0.2. The recordings so far exist only on the machine that is making them.
2. Ask how the steering, the freeze and the new sounds are on their computer.
3. Look at the pit lane, podium and story rooms at every quality level.
4. Overtaking, then the missing race rules above.
