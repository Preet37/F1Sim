# New stories from a different chat

Four finished stories for the driver career. The owner played all four and wants all four in the game, with a few small edits. Each folder has the script, the code, pictures, and what the owner said.

## Where they come from

An experiment in the owner's Huddle chat: four AI runs got the same short brief, each on its own copy of this game. Two of them also got the notes from the F1 chat (`HANDOVER.md`).

The brief: a new person who turns up during a season, five scenes the player talks through, an ending that depends on what the player said, something the owner would actually care about. Then: stage all five in 3D.

| Story | Made by | Had the F1 chat's notes |
|---|---|---|
| Neil | Claude Opus 5.6 | No |
| Jet | Claude Opus 5.6 | Yes |
| Nell | GPT-6.3 Astra | No |
| Mara | GPT-6.3 Astra | Yes |

The owner judged them on: could I follow it, did I care, does it fit the game. Neil and Jet came out clearly ahead. None is directly about the racing. The owner likes them as backstory that grows the player as a person.

## Putting them in

- Every `code.patch` was made against commit `db7dc3b`. `git apply --3way` puts it on newer code and marks the clashes.
- Each one alone clashes with main in 3 to 6 files, mostly `ScenePlayer.ts`, `careerTalk.ts`, `people/index.ts`, `people/hands.ts` and `story/types.ts`. All four also add to the same story lists.
- `probe:story` allows a conversation on at most 75% of weekends. Jet alone comes just under that. Spread the four over seasons or careers, and do not loosen the check.
- In 48 simulated careers of three seasons, Neil started in 46, Jet in 44, Nell in 9 and Mara in 6. Nell and Mara are easy to miss.
- Nell and Mara are both simulator drivers with red hair and glasses. Better not both in one career, or make them look different.
- None of the four has recorded voices.

Checked on each one alone: `probe:story`, `probe:storypeople` and `typecheck` pass, and each played through in the real game without errors. Not checked: all four together.

Once they are in the game, this folder can go.
