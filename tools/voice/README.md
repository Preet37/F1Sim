# Voices

Everybody who talks in the game is recorded here, by a speech model that runs on an ordinary
computer. Nobody listens to the lines one by one and nobody edits sound: the words are in the
game's own source, and this turns them into files.

## Setting it up

    python3 -m venv ve && ve/bin/pip install -r tools/voice/requirements.txt

Then download the model and its voices, the two files named under Voices in `LICENSES.md`, and keep
them outside the repository.

## Recording

    ve/bin/python tools/voice/record.py --model model.onnx --voices voices.bin
    npm run probe:voice -- --files

This makes only what has changed since the last time, writes `public/assets/voice/*.bin`, and tells
the game about them in `src/audio/packs.ts`. A line counts as changed when its words, its voice, its
delivery or the way they are pronounced did. `recorded.json` remembers what is in the packs, so this
works in a fresh clone too, without recording everything again.

| | |
|---|---|
| `--only radio,at-*` | some packs, by name |
| `--share 0/2` and `--share 1/2`, with `--no-pack` | half the work each, for two at once. Then `--pack-only` |
| `--loose out/` | every line as an ogg of its own as well, to listen to |
| `--threads 4` | how much of the computer to use |

The voice itself is kept in `.cache/raw`, so making the files smaller or bigger (`kbps` in `cast.ts`)
takes minutes and not hours.

A line that has been changed and not been recorded again is not played with the old words. The game
picks another one, or shows it as text.

## Acting

Two models speak in the game. The older one, above, reads. The other acts: it hears a clip of ten
seconds of a person in a mood, in `refs/`, and says the line the way that clip was said. `ACTED` in
`cast.ts` has who is acted and in which files, and `acted` in a voice has which clip each style is
played after. An acted line is made in two steps, and only the second needs nothing but this folder:

    ve/bin/python tools/voice/record.py --script story.json     # the lines nobody has acted yet
    qw/bin/python tools/voice/act/plan.py story.json plan.json ivan,hanne
    qw/bin/python tools/voice/act/speak.py plan.json tools/voice/.cache/acted
    ve/bin/python tools/voice/record.py --only 'story-*'         # cuts, mouths, packs

`speak.py` makes four takes of a line and keeps one: the words have to be right to somebody who only
hears them, it has to be the same person, nothing may click or be cut off, no silence is longer than
three quarters of a second, and of what is left the liveliest wins. It takes about three to five
seconds for each second of speech on two threads, needs 5 GB, and goes on where it stopped.

| `act/` | |
|---|---|
| `people.py`, `design.py` | who everybody is, in words, and the model that invents a clip from that |
| `same.py` | gives all the clips of one person one voice, because the inventor makes a new one each time |
| `alive.py` | how much a line moves in pitch, loudness and tempo, and whether it is broken |
| `align.py` | when every sound is said, for the mouth and the cuts |
| `words.py`, `ear.py` | what was heard, and whether that is what was written |
| `turbo.py`, `convert.py` | the model that speaks, and what makes its weights ready |
| `where.py` | where the models are |

**To have something said again**, add one to its number in `act/again.json`: under `clips` for everything
that is played after a clip, which is needed when the clip changes, and under `lines` for one line, by
its `id` in what `--script` writes.

## Where the words are

| What | Where |
|---|---|
| Engineer and driver | `src/audio/script/radio.ts` |
| A lap in qualifying and the laps of a fight | `src/audio/script/live.ts` for the radio, `src/commentary/script/live.ts` for the commentators |
| The two commentators | `src/commentary/script/race.ts`, and what the player told the press in `told.ts` |
| Names, numbers, corners, parts | `src/audio/names.ts`, `src/audio/said.ts` |
| The story | `src/story/script/` |
| Conversations in a career | `src/career/story/`, who has which voice in `src/audio/career.ts` |
| Who sounds like what | `src/audio/cast.ts` |
| Words that need help | `say.txt`: a word and its sounds |

`lines.ts` collects all of them. `npm run probe:commentary -- --missing`
lists what has no recording yet. Until it has one, a line is not chosen by the commentators, and on
the radio it does not take the place of one that has. **To add a source**, call `add({ pack, voice, style, parts })` in it
once for each line. `parts` is the whole sentence; a part with a `clip` name is kept, a part without
one is only spoken so that the others are in the middle of a sentence. `clipOf(voice, style, text)`
makes the name, and the game finds the recording with the same call.

**A scene of a career** is found by itself: write it, record `--only talk-*`, and it is spoken. It is
spoken from beginning to end or not at all, so a text or a reply with a `{word}` in it stays silent.
Say "your rival" and put the word in `facts`. Somebody new also needs a line in `VOICES` and one in
`FILES`, in `src/audio/career.ts`.

**To add a voice**, add it to `CAST` in `src/audio/cast.ts`: a mix of the model's reference voices, an
accent, and one entry for each way it can speak. Every mix in there is different, so no two people
sound the same.

## A list of your own

For lines that are not in the game yet, or to try something out:

    [
      { "id": "hello", "voice": "owen", "style": "warm", "text": "Good morning. Sit down." },
      { "id": "hurry", "voice": "ruth", "style": "hard", "speed": 1.1, "text": "The bank rings at nine." }
    ]

    ve/bin/python tools/voice/record.py --model ... --voices ... --list mine.json --pack test --out /tmp/voices --loose /tmp/voices/ogg

`speed` is a factor on the style's own. Voices and styles are the ones in `cast.ts`.

## How a sentence with a name in it is made

"Gap to {who}, {gap}." is spoken once with a stand-in name and cut at the holes. Every name is spoken
inside a sentence of its own and cut out of that, once for the middle of a sentence and once for the
end, calm and excited. So both sides of every join come from somebody in the middle of saying
something. The model says how long every sound lasts, which is where the cuts, the times of the words
and the shapes of the mouth come from.

## In the game

```ts
const bank = audio.voices;                                  // src/audio/VoiceBank.ts
await bank.load('radio');                                   // once; false when there is no file
const take = await bank.prepare([{ clip, text, pause: 0 }]); // decodes it, ahead of time
const playing = bank.play(take, chain.voice, atSeconds);     // RadioChain, BroadcastChain or RoomChain
bank.getLevel();                                            // how loud whoever is talking is now, 0 to 1
await bank.envelope(clip);                                  // the same for a whole clip, 60 a second
```

A scene uses `StoryVoices` in `src/audio/Speak.ts`, which finds a line by who says it and the words:

```ts
const voices = new StoryVoices(audio.voices);
audio.host(voices);
voices.you = 'f';                    // which of the two drivers
await voices.ready('eight');         // fetches a chapter, by its id
const line = await voices.speak(l);  // null when there is no recording
const heard = line.play({ radio: false });
line.mouthAt(heard.at());            // { open, wide, round, closed, teeth }, 0 to 1
```

A conversation of a career is asked for as a whole, by its scene, who is speaking and who is on the
screen. The answer is a `speak` for `ScenePlayer` that says all of it or nothing:

```ts
const speak = voices.talk(moment.event.id, moment.speaker.id, actorOf(moment));
```

## The file

`F1VX`, the length of the table (uint32, little end first), the table as JSON, then one sound after another, each an Ogg file with Opus in it. `ffmpeg` makes them.
`clips[id] = [offset, bytes, ms, pre, words, mouth]`: `pre` is where the first loud sample is in
milliseconds, `words` when each word after the first starts in hundredths of a second, and `mouth` a
letter for a shape and a base-36 digit for how many fortieths of a second it lasts.
