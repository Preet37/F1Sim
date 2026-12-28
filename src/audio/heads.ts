import type { CastId } from '../story/types';
import { AT_THE_FACTORY } from './career';
import type { StoryVoices } from './Speak';

/** The people who run the factory, out loud. A line with no recording is only read. */
export interface FactoryVoices {
  say(voice: string, text: string): void;
  stop(): void;
}

export function factoryVoices(people: StoryVoices): FactoryVoices {
  let turn = 0;
  return {
    say(voice, text) {
      const mine = ++turn;
      people.stop();
      void people.talk(AT_THE_FACTORY, 'designer', voice)({ who: voice as CastId, text }).then((spoken) => {
        // Somebody else may have been asked while this was being fetched.
        if (mine === turn) spoken?.play();
      });
    },
    stop() { turn++; people.stop(); },
  };
}
