# F1 Sim

A Formula 1 game that runs in your browser. Eleven real circuits, twenty cars that race
you with the same physics you have, a career from Formula 3 to Formula 1, a team of your
own to run, and a story about a small team and the only seat left.

There is nothing to install for the player and no account to make. Everything is kept on
your own device.

![The first thing you see: a short film of the grid at Silverstone](docs/images/opening.jpg)

![The start of a race at Silverstone](docs/images/start.jpg)

## Play it

You need [Node.js](https://nodejs.org) 20.19 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open <http://localhost:5190>. The first start asks who is driving and shows you the
controls.

| Key | What it does |
|---|---|
| `↑` or `W` | Accelerate |
| `↓`, `S` or `Space` | Brake. Keep holding it once you have stopped and the car reverses |
| `←` `→` or `A` `D` | Steer |
| hold `Shift` | Full power. Within a second of the car in front you have Override, and it is worth most then. In Formula 2 and 3 it is DRS |
| `E`, hold `Q` | Battery: how hard it pushes, and full power |
| `L` | Come into the pits, or wave it off |
| `X`, `Y`, `N` | Ask your engineer how it is going; answer yes; answer no |
| `C`, hold `V` | Change camera; look back |
| `G` | Automatic or manual gears |
| `H` | The full list |

A gamepad or a wheel works when you plug it in, and the list changes to show its buttons.

### On a phone

Hold it sideways and turn it like a steering wheel. The brake is under your left thumb and the
accelerator under your right. Keep holding the brake once you have stopped and the car goes
backwards. Nothing on the screen stands in front of your car.

![A race on a phone](docs/images/phone.jpg)

A phone only tells a page how it is being held when the address starts with `https`, so open the
game from a web host and not from your own computer's address. Anywhere else, and if you would
rather not tilt, there is a thumb stick on the left with both pedals on the right.

## What you can play

![The main menu](docs/images/menu.jpg)

### Nineteen Letters, the story

A small team, an old letter, and the only seat left. Sixteen chapters over two seasons. Each one is a scene,
then a piece of a race you drive yourself, then what came of it. The people are acted out in
3D rooms with voices and music, they remember what you said to them, and how the race goes
changes what happens next. After every chapter there is the front page of the local paper, and it
is about what you did.

| | |
|---|---|
| ![The first eight chapters](docs/images/story-menu.jpg) | ![The front page after a chapter](docs/images/story-paper.jpg) |
| ![The Kestrel garage](docs/images/story-garage.jpg) | ![Owen, the race engineer](docs/images/story-owen.jpg) |

### Career

Sign for a Formula 3 team, earn Formula 2, and get to Formula 1. You have practice jobs to
do, a qualifying hour, a sprint on some weekends, and a race. Between races people talk to
you: your engineer, your team boss, your rivals, a journalist. They keep count of what you
promised. You choose where you come from (a kart club, a late start, a job as a mechanic or a
simulator at home), and that decides what your first season is about.

![The career page before a race at Silverstone](docs/images/career.jpg)

After a race that gives them something to ask, three reporters wait for you at a rail in the
paddock.

![Three reporters, three microphones and you](docs/images/press.jpg)

What you tell them comes back. A question can quote what you said three weeks ago, the
commentators bring it up during the next race, your team reads the papers, and in a bad season
a film crew turns up and cuts your own races and your own words together.

![A film somebody made out of your season](docs/images/film.jpg)

And there is a phone. Eight people write about your races: a man who only watches pit
stops, a nan with a fan club, a school class. Before the next race you can post one thing
yourself, and they answer.

![What people wrote after the race, and what you posted back](docs/images/posts.jpg)

### My Team

Own the team and drive for it. You choose the colours, buy an engine, hire a second driver,
sign sponsors, develop the car, and answer to a board.

### Quick Race

Any circuit, any session, straight to the grid: a short race, free practice, qualifying, a
Grand Prix, or a whole weekend. You can set the distance, the weather and how hard the
others race.

![Choosing a circuit and a session](docs/images/quick.jpg)

### Driving School

An empty circuit and ten short lessons: getting out of the garage, braking, the battery,
Override, and a full pit stop.

![The first lesson](docs/images/school.jpg)

### Paddock and Drivers

Every team, what its car is good at, and the people who run it. Several people can share
one computer, each with their own driver.

![A team in the paddock](docs/images/paddock.jpg)

## You

Pick your name, number and helmet, and the face under it. That face is in the career, in
the story and on the podium. If you would rather stay a mystery, choose "Helmet on".

![Choosing a face](docs/images/face.jpg)

## How the racing works

### How fast the others are

They drive at your pace. After a clean lap the game compares it with the middle of the field
and moves the field towards you, by lap time only: a place you win is yours, and nobody slows
down to be caught. What it learns in practice counts in the race. To choose a level yourself,
move the slider in Settings, Opposition.

### If you go off

Nobody puts you back. Drive out if you can: brake until you stop, keep holding, and the car
reverses. If it is stuck, call the marshals from the pause menu. They push the car to the edge
of the road, and it takes them a while.

### Tyres

Soft tyres are quick and go off early. Hard tyres are slower and last. All of them get
slower as they wear, and past a point they fall away fast. How far a set goes depends on the
circuit: at full distance a set of mediums is good for about 26 laps of Bahrain and 46 of
Monaco. In a shorter race tyres wear faster, so there is still a decision to make.

### Strategy and pit stops

You start with a plan, and the pit wall changes it while you race. Your engineer tells you
who has stopped, who is about to, and where you would come out. You can say yes or no. The
timing tower shows which cars are in the pits.

In the pit lane you keep to the limit, stop on your marks, and a crew of people changes the
wheels. A broken front wing can be changed too, which takes longer.

![A crew changing the wheels](docs/images/pit.jpg)

### The other drivers

Every other car is driven through the same physics as yours, with the same pedals and wheel.
They have no extra grip and nobody slows down to wait for you. They attack, defend, make
mistakes, and look after their tyres better or worse depending on who they are. How good they
are is a slider from Beginner to Elite.

![Two cars side by side into a corner](docs/images/wheel.jpg)

### Damage, flags and the safety car

Hit something and the part you hit breaks, and the car drives like it. A stopped car brings
out yellow flags, then a virtual or a real safety car if it cannot be moved in time. The
stewards look at contact and at cutting corners, and mostly decide to do nothing.

![The safety car in front of the field](docs/images/safety.jpg)

### Weather

Rain can come at any time. It soaks the road, throws up spray, and makes slick tyres
useless. When it stops, the road dries again.

![Three cars at Spa in the rain](docs/images/rain.jpg)

### Voices

Your engineer Owen talks to you and your driver answers, as a man or as a woman. Two
commentators call the race. The driving lesson, every line of the story and everybody who
talks to you in the career are spoken too.
All of it can be turned down or off in Settings.

### Cameras, ghost and replay

Behind the car, the driver's eyes, the cockpit, above the airbox, and television views. In
practice and qualifying a ghost of your best lap runs ahead of you. When something happens
you can watch the last 30 seconds again from several cameras.

| | |
|---|---|
| ![Behind the car at Spa](docs/images/spa.jpg) | ![Behind the car at Jeddah](docs/images/jeddah.jpg) |

### The podium

Finish in the first three and you stand on it.

![The podium](docs/images/podium.jpg)

## Going straight to something

Add this to the address to skip the menus:

```
/?circuit=monza&session=race&laps=5
/?circuit=spa&session=race&laps=10&wet=0.8
/?circuit=silverstone&session=practice
/?story=3
```

## For developers

- [How it works](docs/HOW_IT_WORKS.md): the physics, the drivers, the graphics, and the bugs
  worth knowing about.
- [Career mode](docs/CAREER_MODE.md): how the seasons, money and people fit together.
- [The game plan](GAME_PLAN.md): every problem found, with what was done about it.
- [Open issues](https://github.com/Preet37/F1Sim/issues): what is still wrong.

```bash
npm run build
```

makes the version to put on a website, in `dist/`. The race runs without a screen, so most of
it is tested by scripts that drive whole races:

```bash
npm run validate
```

The other checks are listed in `package.json` under `probe:`.

## Licence

Code is provided as-is for personal use.

**Names, not marks.** Career mode uses the real 2026 Formula 1, Formula 2 and
Formula 3 entry lists — team names, driver names, car numbers, nationalities and
power-unit allocations. It reproduces **no** trademarked material: no team logo,
badge or wordmark, no sponsor artwork, no driver likeness. Teams are identified
the way a broadcast timing screen identifies them, by their real colours and by
the geometric team marks this project generates. Sponsors on the cars are
fictional and stay fictional, because a wordmark painted down a sidepod is
reproduction rather than reference.

All of it lives in `src/data/roster/`, behind generic `Team`, `Driver` and
`PowerUnit` interfaces. Nothing else in the codebase names a real team or driver,
so replacing the whole roster with a fictional grid — the original ten invented
teams are still in `src/data/teams.ts` and are what Quick Race and every
validation harness measure — is one module and one import. Driver ability ratings
are this project's own estimates and come from no source.

Circuit centreline traces in
`data/circuits/` are vendored from bacinger/f1-circuits under the MIT licence —
see `data/circuits/LICENSE-f1-circuits.md`.

Everything that was not made here is listed in [LICENSES.md](LICENSES.md).
