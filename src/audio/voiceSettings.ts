/** Who the player wants to hear. Kept with the rest of the settings. */
export interface VoiceSettings {
  /** The radio out loud. The card is there either way. */
  radio: boolean;
  driver: 'man' | 'woman' | 'off';
  commentary: boolean;
  /** The commentary in writing. It was `subtitles`, and off, until people said they could not hear it. */
  captions: boolean;
  /** What the commentators call the player. */
  called: 'name' | 'number';
}

export const DEFAULT_VOICES: Readonly<VoiceSettings> = {
  radio: true, driver: 'man', commentary: true, captions: true, called: 'name',
};
