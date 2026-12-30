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

## What they want from the story

Everything the owner has said in the chat about the story, characters, dialogue, voices and scenes, 27 to 30 December
2026. Quotes are as typed or dictated. Where they gave no reason, none is given here.

**The short version, in their words.** *"Imagine yourself as the F1 driver, what's going on, what's happening, right?
Like you have to do it like that."* And of commentary: *"this enthusiasm, this energy, it's not just like random nonsense."*

### What they liked

- 28 December, early: *"The renders are fantastic. The story looks great."* In the same message: *"It looks like they're
  just babbling, like, without actually the storyline."*
- *"The film is better."* This was the remade trailer, built around the story.
- After the whole story: *"not bad but uhh we need more ykwim. like its aight rn"*.
- *"Keep the new voices"* (29 December), about the livelier recordings.
- The podium: *"saw the podium for the first time. It was good."* What they disliked about it comes right after; see Scenes.
- The race engineer already says their name, and they want the commentators to do the same.
- 30 December, of our pictures: *"I guess you've seemed to gotten walking down"*, and of three later ones, *"is all right"*.

### The story

| They said | So they want |
|---|---|
| *"the career story is ass"*, *"that game play is utter shit like that needs to be improved a lotttt"* (of the first trailer, 27 December) | A better career story. They had asked before: *"the storyline needs to improve as welll"* |
| *"It doesn't seem very connected at some point. It just hopping. It's not like a legit storyline."* (after chapters 1 to 5) | Chapters that lead into each other |
| *"I don't understand some of the storyline. Maybe I would want to know more."* | A story that can be followed. They did not say which parts |
| *"it seems like the storyline is pre-built for a particular person and not for the user. [...] if I'm the user, the storyline is built around me, right?"* | It is about the player |
| *"Does the storyline happen just for like the chapters, or is it like based off of your career as well?"* | A question. They have not said more |
| *"we need more"* | More of it, after reading to the end |
| *"Maybe at some point we should also introduce story line for media and stuff"*; later *"post race conference?, trophy ceremony? soicla media?"* | Press, podium and social media as part of it |
| *"Is the storyline great? Does it make sense? As a user, would I want to keep playing it?"* | The questions to ask of every change |

A prompt they pasted on 28 December (*"here is a good prompt"*) also asks for voiced department heads, a climb from Formula 3
to Formula 2 to F1, and press answers that change team morale, sponsor money and fans.

### Characters

- *"all characters and profiles need more development"*. They did not say which first.
- They must look human. Of the early team page: *"the drivers look ugly. [...] They don't look real humans, right?"* "Blocky"
  is a word they come back to.
- **The player's own face:** *"the user can choose how they look like etc etc and it renders that into their career stories"*.
  They called this low priority.
- **Ruth** is the only character they criticised by name: *"like Ruth, for example, don't like her talking. The voice, it
  sounds very monotonous and very robotic still."*
- *"he is porunced as her? all the time"*. That was the voice saying the word "he" like "her". Fixed the same day.
- **Background people:** *"There's also a lot of like same faces and the audience members. Like there's no emotion, not well
  blended, I guess."*

### Voices and mouths

- First there were none: *"I didn't hear voice at all for anything."*
- Then they were flat: *"so robotic and monotonous"*, and a day later *"monotonous and rough and shitty. and its like robotic
  almost like there is no swing or energy or change in voice or tone"*. They asked for more study of this.
- They allowed up to 70 MB for voices, and said their surname may be recorded.
- **Lips**, raised three times. 28 December: *"The mouths don't move in sync w what it's saying"*, then *"they're just
  consistently moving up and down, even when the voice is happening"*. 30 December: *"the teeth, the lip sync does not work. [...]
  I don't know how much better you can make it, to be honest, but it looks pretty bad still."*

### Radio and commentary

- **A connection between people.** *"race engineer commenting to the driver, or the driver saying stuff back, or the general f1
  commentary [...] needs to feel real rn it feels very mid because there is just no connection."*
- **Radio about the race.** Who is in the pits, whom to pit behind, how the strategy changes and how the team is doing against
  others; what the driver says, and *"how does the. team respond to that?"*
- **No repeats.** *"its the same comentary and same things from the race engineers over and over."*
- **Their name, not a number.** *"why wont the commentators say my name?"*, and again on 30 December: *"they always address me as
  number 3 card [...] Instead of my name, they address everyone else with their name. So my race engineer says my name. Why
  can't the commentators? First name, last name doesn't really matter, right?"*
- **Easy to hear.** *"commentary is very hard to hear tbh like i think some stuff is spoken but its reallly blunt"*. They also asked for
  its subtitles at the top.
- **Energy, about what is happening now.** *"the commentary is still kind of dull, right?"* Their own example of a hot lap: *"we're now on
  board with this car or with this driver. They've done the fastest in this sector. [...] They're 3/10 down from this driver.
  And oh, what a drive! That's pole position"*. In a race: who is gaining lap by lap, who has better tyres or must look after
  them, when the team should change strategy. *"Same thing for all of the people, like the race engineer"*, in qualifying and sprints too.

### Scenes

- **Before the race.** *"HELLO EVERYONE welcome to Madring our raceers here [...] the weather [...] today is going to be exiciting because
  [...] and then obv skip if need be."* On hearing it could be built: *"yeah build pre race show"*.
  They also asked where to find it: *"is that like during the actual rcae or liek in career?"*
- **The opening.** *"rendering small teaser video would be sick?"*, in place of the old teaser, which was *"bum"*.
- **Podium.** *"The champagne, that ceremony itself, the podium ceremony, is not done well."* They asked us to study real ceremonies,
  *"YouTube videos, clips, regular F1 clips"*, and do it better.
- **Press.** Four things on 30 December:
  - The reporter was cut off: *"he said where he's from, and then like his question just wasn't stated."*
  - Their own answer was silent: *"It doesn't say anything from mine. It just pans to my face, and then that's it."*
  - The scene itself: *"like your scene is so bad."*
  - The press right after a race and press conferences through the weekend are *"so different from each other, and so we need to simulate that."*
- **Walking.** First *"they like walk through each other. They walk to the desk"*; later *"the way their joints move, limbs move, it's bad."*
- **Hands**, raised again and again:
  - Through things: *"If you're holding a box of chocolates or biscuits, your hand's not supposed to go through"*.
  - On the podium: *"everyone is like lifting behind them and then lifting up the trophy. [...] it's not like a regular human hand."*
  - *"No hand ever turns inside out from the bottom"*, and *"No arms go behind the driver's head like that. It's always in front"*.
  - In the background too: *"The person that's holding the camera, his hands are backwards."* Of
    corrected ones: *"It's still kind of iffy."*
- **Things people hold.** *"the paper email or wtv that keeps getting shared has one note"*.
- *"the little things in the scenes"*: *"I would want to see all that get polished"*.

### Before and now, subject by subject

"Now" is their latest word on it. Work done since then is in the last column, and **they have not judged that part yet**.

| | What they did not like before | What they like now | Still wrong for them, or not yet judged |
|---|---|---|---|
| **The renders** | Before 26 December: *"the graphics are utter dogshit."* 27 December: *"everything looks shit as fuck"* (they were partly running the old game), then of people and menus: *"the drivers look ugly"*, *"The pit wall looks ugly."* | 27 December: *"its so much fucking better holy shittt"*, and *"the car looks great, by the way. That's the only thing that looks great, by the way."* 28 December, on the first build with the 3D world and story rooms: *"The renders are fantastic."* | They never said which render, or why. On the same day: *"really grainy"* looking ahead (fixed), *"Everything is still blocky"*, and *"there's a lot of, unfinished, unpolished stuff"* |
| **The voices** | None at all, then *"so robotic and monotonous"*. First model: the same tune on every line | *"Keep the new voices"*, after a sample of twelve story lines, old against new. That is all they said. What they had asked for was *"swing or energy or change in voice or tone"* | The story and radio have the new voices. Commentary, names and career talk are still being recorded, and commentary was *"still kind of dull"* on 30 December |
| **The podium** | Before 26 December they had not seen one: *"I have yet to see the in game renders at all about the podiums"*. 28 December: *"the podium, like your hands are going through things"* | *"saw the podium for the first time. It was good."* No detail on what was good | In the same message: arms that lift from behind, the champagne, *"the podium ceremony, is not done well"*, *"that was really bad"*. Rebuilt since: walking on, standing still for the anthem and flags, a handed-over cup, the lift, the champagne. They then found hands curling backwards in those pictures; fixed. No verdict on the whole |
| **The story** | Before 26 December: *"it's jittery. It's not clear what's going on, what you're supposed to do, or how it works."* December: *"the career story is ass"* | *"The story looks great"* (its look, first eight chapters), *"I think the storyline is all right"*, *"not bad"* at the end | *"we need more"*. There are sixteen chapters now. They have not said what they think of nine to sixteen |
| **The film** | *"this trialer is asss cheeks"*: like pictures put together, choppy, blocky, no commentary, *"the same clips over and over"* | *"The film is better."* | *"The quality of the game is not."* |
| **Walking** | People through each other and into the desk; joints that move wrong | *"I guess you've seemed to gotten walking down"* | |
| **Hands** | Through a biscuit box, curled behind the back, behind the head, backwards on a camera | *"It seems that you got the cameras right"* | Phones: *"Who in the world holds their phone like that? Like, it's in such a weird, jointed position. Both the male and the female."* |
| **The pit crew** | *"what is all this?"* (blocky people, 27 December); *"Just your pit stopping in our game is really bad still."* | Nothing said yet | 30 December, with eight photos: *"the pit stop is not exactly how an F1 pit stop looks like"*. They want two to four seconds standing still, and the right people round the car |
| **Crowd and press** | *"a lot of like same faces"*, *"no emotion"* | Nothing said yet | Twelve different people since |
| **Lips and teeth** | *"consistently moving up and down, even when the voice is happening"* | Nothing yet | *"it looks pretty bad still"*. Reworked since |

### What the story is

It is called **Nineteen Letters**: sixteen chapters in two seasons, mostly a scene, then a drive at the moment that matters, then a scene that
changes with how the drive went. The player picks a name, a face and a voice; on the radio they are "Nineteen". All of the people in it
are invented. This is separate from career mode, which has its own scenes, press and posts.

**First season, chapters 1 to 8.** At eleven, you wrote nineteen letters to racing teams. Three wrote back, all no. Years later you are the reserve
driver at Kestrel, a small team that is nearly broke. The regular driver breaks a wrist on a bicycle and you start last at Silverstone in car
nineteen. Ruth, who owns the team, has kept your letter. If the team is not eighth at the end of the year, it closes, and sixty-one people lose their jobs.

1. *Forty minutes*, Silverstone. Your first start. Ruth tells you the secret.
2. *The same car*, Austria. Told to stay behind your teammate Ivan. Do you?
3. *Rory*, Monaco. Your rival since karting is behind you on new tyres.
4. *Biscuits*, Spa. Walt, who taught you to drive, says that his knee knows about the rain. Ivan crashes and asks you to wave to his daughter for him.
5. *Very nice shoes*, Monza. Dominic, Rory's manager, offers you a better team, and tells a newspaper that yours is dying.
6. *Forty letters and a train*, Suzuka. Your engineer, Owen, admits that he wrote the reply that got your name wrong. You nurse a broken engine home.
7. *One lap*, Bahrain. Walt's kart track is sold. One qualifying lap.
8. *The last corner*, Jeddah. The race for eighth. Then a letter comes from another eleven-year-old.

**Second season, chapters 9 to 16.** Dominic has bought the team and does not want it to win: a line on page forty-one of the contract gives it back
to Ruth for one pound if it does. Slow stops, odd orders and a taped-over radio are all his. Owen refuses to lie to you and is sacked. Walt falls ill. It
turns out that Rory had secretly left you his tyres when you were children. You win and are disqualified for a kilo of missing lead. The last race is at Interlagos, in the
rain, with Ivan in the lead, and he will not move over. The outcome depends on the drive.

**How it looks and sounds.** Garages, motorhomes, a harbour, a hospital room, a kart shed; day, dusk and night. Short, dry, kind lines, with
jokes that come back later: tea, shoes, a toolbox, a hand held up, "is it still car shaped?". The people talk like this:

> Owen: "It is a message. I am only the postman."
>
> Ruth: "This is Ruth. Get off my radio."

The owner has never commented on the plot, on a chapter by name, on the jokes, or on any character except Ruth's voice. **Ask before you assume that they like
or dislike any of these.**

### What sort of person you are working for

They asked for this. It comes only from how they have worked here, not from anything about their life.

- **They judge by eye, and quickly.** They look at a picture and name what is off: a wrist, a wheel in the ground, an arc that says 2.4 m to the wrong
  side. They describe what they see and leave the cause to you: *"I don't know how else to say it, to be honest."*
- **They care about small true things.** *"it's like little things, but what I'm trying to say here is just like little details of attention"*. The thumb
  on the button, the logo that may be fake on a safety car that must be right.
- **Real life is the measure.** When something is wrong they send photos of the real thing, eight at a time.
- **They think like a player.** *"imagine if you were playing this game"*, *"As a user, would I want to keep playing it?"*, *"Imagine yourself as the F1 driver"*.
- **They are blunt about the work and generous when it is good**, often in one message: *"this game is somuch more fun to play rn than it was before this is sm better, needs to be improved
  tho"*. Praise is short, with the next fault right behind it. Take both as meant.
- **They are open about not knowing**, and want to learn: *"im just asking as a user thats learning i find that to be very interesting"*. Explain simply, without talking down.
- **They trust you with the decisions** and want momentum: *"I give you all thwe approvals you need"*, *"Why are you stopping here?"* Merging is the exception; they say when.
- **They think big and add as they go.** Several requests in a message, many of them spoken rather than typed. A half-finished sentence often holds a real request.
- **They notice when a claim does not match their screen:** *"thats not what I see so thats not trueee"*. Never say done for something you have only measured.
- **They change their mind when they see something better**, and say so plainly.

### How they want it worked on

*"like you just gotta keep testing it, making sure it's good."* They judge by the pictures you send, one by one, so look at every
hand, face and mouth in them first.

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
| Eight photos and a chart of real pit stops (30 December) | Who stands where: three at each wheel, a jack at each end, two steadying the middle, two at the front wing, a spare jack, the one who lets the car go | Being worked on |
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
