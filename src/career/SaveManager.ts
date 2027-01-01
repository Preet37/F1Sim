import type { CareerState } from './CareerState';
import { decode, encode, type LoadResult } from './SaveCodec';
import {
  DEFAULT_AI_DIFFICULTY, toDifficultyId, type AIDifficultyId,
} from '../ai/AIVehicleController';
import {
  DEFAULT_GAMEPAD_SETTINGS, normaliseGamepadSettings, type GamepadSettings,
} from '../input/GamepadProfile';
import {
  aidPreset, DEFAULT_AID_PRESET, normaliseAidOverrides, type AidOverrides, type AidPresetId,
} from '../physics/DriverAids';
import { DEFAULT_VOICES, type VoiceSettings } from '../audio/voiceSettings';
import { DEFAULT_STEERING_FEEL, steeringFeel } from '../input/SteeringFeel';
import type { TouchSteering } from '../input/TouchPads';
import type { WeekendOptions } from '../race/WeekendFormat';
import { CAREER_WEEKEND } from './Weekend';
import {
  DEFAULT_GRAPHICS, normaliseGraphics, normaliseTier,
  type GraphicsSettings, type QualityTier,
} from '../render/QualityTiers';

/**
 * Local persistence.
 *
 * Careers are stored as JSON in localStorage. No server, no account, no network
 * call — the save is on the device, which is what the design asked for and also
 * means the game works offline on a phone in a tunnel.
 *
 * Two things this handles that a naive `JSON.stringify` into localStorage does not:
 *
 *  1. VERSIONING. A save written by an older build must either migrate or be
 *     rejected cleanly. Silently loading a save whose shape has changed produces
 *     undefined fields deep inside the career and corrupts it slowly.
 *
 *  2. QUOTA AND PRIVATE BROWSING. localStorage throws on write in Safari private
 *     mode and when the quota is exceeded. Every access is guarded, and the game
 *     degrades to an in-memory career rather than crashing mid-season.
 */

const STORAGE_PREFIX = 'f1sim.career.';
/** Two earlier copies of each career, newest first. */
const BACKUP_SUFFIXES = ['.backup1', '.backup2'] as const;
const INDEX_KEY = 'f1sim.saves';
const SETTINGS_KEY = 'f1sim.settings';
/**
 * Re-exported so callers do not need to know that versioning lives in the codec.
 * See `src/career/SaveCodec.ts` for what a version actually means here.
 */
export { SAVE_VERSION as CURRENT_SAVE_VERSION } from './CareerState';

/** A load that came from a backup says so, because the player has lost a little. */
export type CareerLoad = LoadResult & { recovered?: true };

export interface SaveSlotInfo {
  id: string;
  driverName: string;
  tier: string;
  seasonYear: number;
  round: number;
  savedAt: string;
}

export interface GameSettings {
  masterVolume: number;
  cameraMode: string;
  speedSensitiveSteering: boolean;
  /** Which set of driving aids the car runs. See `physics/DriverAids`. */
  aids: AidPresetId;
  /** Single aids the player has set differently from that preset. */
  aidOverrides: AidOverrides;
  /**
   * Which keyboard steering feel is in use — a `SteeringFeelId`.
   *
   * Stored as a plain string rather than as the union so that a save written by
   * a build offering a preset this one does not have loads instead of throwing;
   * `steeringFeel()` falls back to the default on anything it does not know.
   * See `src/input/SteeringFeel.ts` and issue #46.
   */
  steeringFeel: string;
  /**
   * How a touchscreen steers. Null until the player has been asked, and played as
   * turning the phone. Files from before hold `tiltSteering`, which was off because
   * it came that way and not because anybody chose it, so it is not read.
   */
  touchSteering: TouchSteering | null;
  /**
   * The render tier, or `auto` to let the device be measured.
   *
   * `medium` is new (issue #29). Two tiers could not express a phone: `low`
   * meant no post chain, no shadows, no MSAA and reduced geometry all at once,
   * and every touch-primary device landed on it. A save written by an older
   * build holds only `auto`, `low` or `high` and all three are still valid, so
   * there is no migration — `normaliseTier` coerces anything else to `auto`.
   */
  quality: 'auto' | QualityTier;
  /**
   * Per-feature overrides on top of the tier.
   *
   * Separate from `quality` because the four expensive things do not scale
   * together and a tier is only a guess at which of them a device can afford.
   * See `src/render/QualityTiers.ts`.
   */
  graphics: GraphicsSettings;
  /** The player changes gear, not the car. */
  manualGears: boolean;
  /** The player opens and shuts the wings of a 2026 car, not the car. */
  manualWings: boolean;
  /** Draw the optimal line on the track, coloured by approach speed. */
  racingLine: boolean;
  /** How many metres there are to the cars around, the slipstream, and the way past. */
  nearCars: boolean;
  /** Two people and a camera on the grid before a race. */
  raceShow: boolean;
  /** One slow lap before the lights. */
  formationLap: boolean;
  /** Your best lap driving along with you, in practice and qualifying. */
  ghostCar: boolean;
  /**
   * How hard the AI field is to race against.
   *
   * Was a bare number that nothing read, so every field was the same field. It
   * is now a named level, and `toDifficultyId` maps an old numeric save onto
   * the nearest one so a career in progress keeps roughly the opposition it was
   * being played against.
   */
  aiDifficulty: AIDifficultyId;
  /** That level follows the player's own lap times. */
  matchPace: boolean;
  /**
   * Controller bindings, calibration and tuning, keyed by device.
   *
   * Per-device rather than global because a calibration is a property of the
   * hardware, not of the player: the wheel's throttle rests at +1 and the pad's
   * rests at 0, and a single shared profile would mean plugging one in silently
   * destroyed the other's setup.
   */
  gamepad: GamepadSettings;
  /**
   * How long a race weekend runs.
   *
   * Kept in settings rather than in the career save because it is a preference
   * about the player's evening, not a fact about their championship — someone
   * who has half an hour tonight and three hours on Sunday wants the same career
   * at two different lengths, and re-picking it at every round would be the
   * thing they complain about next.
   */
  weekend: WeekendOptions;
  /**
   * Whether the opening sequence has been played.
   *
   * A SETTING RATHER THAN A CAREER FIELD, because it is a fact about this
   * browser and not about any championship: somebody with three careers should
   * not be shown the opening three times, and deleting a career should not
   * bring it back. Written the moment the sequence starts, not when it
   * finishes — see `Main.playIntro`.
   */
  introSeen: boolean;
  /** Which opening film was last shown here. A new film is shown once to everybody. */
  filmSeen: string;
  /** Who the player is in a quick race: a driver id from `data/teams`, picked in the paddock. Empty is themselves. */
  quickDriver: string;
  /** The list of keys has been shown once. It is on H after that. */
  helpSeen: boolean;
  /** How big everything drawn over the race is. 1 is the designed size, 0 follows the screen. */
  hudScale: number;
  /** Drive with a dial and a few cars, and the rest only when it has news. See `Hud.setClean`. */
  cleanScreen: boolean;
  /**
   * Who talks during a session. See `src/commentary/RaceVoices.ts`.
   *
   * Everything is on except the words along the bottom. There used to be a
   * `teamRadioVoice` here, off by default, for a browser reading the radio out like a
   * train station. Files that still have it are left as they are: these are people, and
   * a "no" to the machine was not a "no" to them.
   */
  voices: VoiceSettings;
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.7,
  cameraMode: 'chase',
  speedSensitiveSteering: true,
  aids: DEFAULT_AID_PRESET,
  aidOverrides: {},
  steeringFeel: DEFAULT_STEERING_FEEL,
  touchSteering: null,
  // AUTO, and it stays auto. A first run must not be made worse for anybody:
  // auto now starts a phone at `medium` rather than pinning it at `low`, and
  // measures from there.
  quality: 'auto',
  graphics: { ...DEFAULT_GRAPHICS },
  manualGears: false,
  manualWings: false,
  racingLine: true,
  nearCars: true,
  raceShow: true,
  formationLap: true,
  ghostCar: true,
  aiDifficulty: DEFAULT_AI_DIFFICULTY,
  matchPace: true,
  introSeen: false,
  filmSeen: '',
  quickDriver: '',
  helpSeen: false,
  hudScale: 0,
  cleanScreen: true,
  voices: { ...DEFAULT_VOICES },
  // Copied rather than shared: DEFAULT_SETTINGS is spread into a live settings
  // object, and a shared `profiles` map would let one career's controller
  // configuration leak into the defaults every other one starts from.
  gamepad: { ...DEFAULT_GAMEPAD_SETTINGS, profiles: {} },
  weekend: { ...CAREER_WEEKEND },
};

/** True when localStorage is usable. Probed once. */
let storageAvailable: boolean | null = null;

function hasStorage(): boolean {
  if (storageAvailable !== null) return storageAvailable;
  try {
    const probe = '__f1sim_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    storageAvailable = true;
  } catch {
    // Safari private browsing, a disabled-storage policy, or a full quota.
    storageAvailable = false;
  }
  return storageAvailable;
}

/** In-memory fallback so a career still works without storage. */
const memory = new Map<string, string>();

function readRaw(key: string): string | null {
  if (hasStorage()) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  }
  return memory.get(key) ?? null;
}

function writeRaw(key: string, value: string): boolean {
  memory.set(key, value);
  if (!hasStorage()) return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Quota exceeded. The in-memory copy above keeps this session working.
    return false;
  }
}

function removeRaw(key: string): void {
  memory.delete(key);
  if (!hasStorage()) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing useful to do; the in-memory copy is already gone.
  }
}

/** Where in the championship a career is. A backup is kept for each new place. */
const placeOf = (state: CareerState): string =>
  (state.season?.year ?? 0) + '/' + (state.season?.tiers?.[state.tier]?.round ?? 0);

export class SaveManager {
  /** Where each career was at its last save, so most saves skip reading it back. */
  private readonly lastPlace = new Map<string, string>();

  /** True when saves are only in memory and will be lost on reload. */
  get isEphemeral(): boolean {
    return !hasStorage();
  }

  listSaves(): SaveSlotInfo[] {
    const raw = readRaw(INDEX_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as SaveSlotInfo[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private writeIndex(list: SaveSlotInfo[]): void {
    writeRaw(INDEX_KEY, JSON.stringify(list));
  }

  /** Writes a career and updates the index. Returns false if only in memory. */
  save(id: string, state: CareerState): boolean {
    // Storage that was refused earlier may have been allowed since.
    if (storageAvailable === false) storageAvailable = null;
    this.keepBackup(id, state);
    const text = encode(state);
    let ok = writeRaw(STORAGE_PREFIX + id, text);
    // The career itself matters more than its copies: give up the oldest first.
    for (const suffix of [...BACKUP_SUFFIXES].reverse()) {
      if (ok || !hasStorage()) break;
      removeRaw(STORAGE_PREFIX + id + suffix);
      ok = writeRaw(STORAGE_PREFIX + id, text);
    }

    const info: SaveSlotInfo = {
      id,
      driverName: state.player.firstName + ' ' + state.player.lastName,
      tier: state.tier,
      seasonYear: state.season?.year ?? 0,
      round: state.season?.tiers?.[state.tier]?.round ?? 0,
      savedAt: new Date().toISOString(),
    };

    const list = this.listSaves().filter((s) => s.id !== id);
    list.unshift(info);
    // Keep the index small; a handful of careers is plenty and the quota is not.
    this.writeIndex(list.slice(0, 12));
    return ok;
  }

  /**
   * Keeps the last save of the round that has just been left.
   *
   * Only when the round changes: a copy per save would hold the same ten
   * minutes twice. And only when that save opens, so damage never replaces a
   * good backup.
   */
  private keepBackup(id: string, state: CareerState): void {
    const place = placeOf(state);
    if (this.lastPlace.get(id) === place) return;
    this.lastPlace.set(id, place);
    const key = STORAGE_PREFIX + id;
    const last = readRaw(key);
    const was = decode(last);
    if (!last || !was.ok || placeOf(was.state) === place) return;
    const older = readRaw(key + BACKUP_SUFFIXES[0]);
    if (older) writeRaw(key + BACKUP_SUFFIXES[1], older);
    writeRaw(key + BACKUP_SUFFIXES[0], last);
  }

  /**
   * Loads a career, with the reason attached when it cannot be loaded.
   *
   * A damaged save falls back to its newest backup that opens. One from a newer
   * build does not: it is whole, and an older copy would throw progress away.
   *
   * The reason matters. "This save was written by a newer build" and "this file
   * is not a save at all" want completely different things said to the player,
   * and the previous version of this returned `null` for both — so the only
   * message the game could show was the unhelpful one.
   */
  loadResult(id: string): CareerLoad {
    const main = decode(readRaw(STORAGE_PREFIX + id));
    if (main.ok || main.reason === 'from-the-future') return main;
    const copy = this.loadBackup(id);
    return copy ? { ok: true, state: copy, recovered: true } : main;
  }

  /** The newest backup that opens, or null. */
  loadBackup(id: string): CareerState | null {
    for (const suffix of BACKUP_SUFFIXES) {
      const copy = decode(readRaw(STORAGE_PREFIX + id + suffix));
      if (copy.ok) return copy.state;
    }
    return null;
  }

  /** Loads a career, or null. The convenience form, for callers with nothing to say. */
  load(id: string): CareerState | null {
    const r = this.loadResult(id);
    return r.ok ? r.state : null;
  }

  deleteSave(id: string): void {
    this.lastPlace.delete(id);
    removeRaw(STORAGE_PREFIX + id);
    for (const suffix of BACKUP_SUFFIXES) removeRaw(STORAGE_PREFIX + id + suffix);
    this.writeIndex(this.listSaves().filter((s) => s.id !== id));
  }

  /** Most recently saved career, for a Continue button. */
  mostRecent(): SaveSlotInfo | null {
    const list = this.listSaves();
    return list.length > 0 ? list[0] : null;
  }

  loadSettings(): GameSettings {
    const raw = readRaw(SETTINGS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SETTINGS,
        aidOverrides: {},
        gamepad: { ...DEFAULT_GAMEPAD_SETTINGS, profiles: {} },
        graphics: { ...DEFAULT_GRAPHICS },
        voices: { ...DEFAULT_VOICES },
      };
    }
    try {
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      // Merged over the defaults so a setting added in a later build gets a
      // sensible value instead of undefined.
      const merged = { ...DEFAULT_SETTINGS, ...parsed };
      // The difficulty used to be stored as a bare number. Coerce whatever is
      // on disk to a valid level rather than letting a stale 0.85 reach the AI
      // and index the difficulty table with a miss.
      merged.aiDifficulty = toDifficultyId(parsed.aiDifficulty as unknown);
      // From before the field came to meet the player. Whoever never touched the slider
      // was on Medium, which was too fast for most. A level somebody chose is theirs.
      if (typeof parsed.matchPace !== 'boolean') {
        merged.matchPace = parsed.aiDifficulty === undefined || parsed.aiDifficulty === 'medium';
        if (merged.matchPace) merged.aiDifficulty = DEFAULT_AI_DIFFICULTY;
      }
      // Same reasoning for the steering feel. The shallow merge above only
      // covers a MISSING key; a key holding a preset this build does not have —
      // a save from a later build, or a hand-edited one — survives it. The
      // input layer already falls back safely, but the settings screen would
      // then show a list with nothing selected, which is a player who cannot
      // see what their car is doing. Coerced to a real id here so the screen,
      // the save and the controller all agree.
      merged.steeringFeel = steeringFeel(parsed.steeringFeel).id;
      merged.touchSteering = parsed.touchSteering === 'turn' || parsed.touchSteering === 'stick' ? parsed.touchSteering : null;
      merged.aids = aidPreset(parsed.aids).id;
      merged.aidOverrides = normaliseAidOverrides(merged.aids, parsed.aidOverrides);
      // The controller configuration is nested, so the shallow merge above
      // would hand back whatever shape happened to be on disk — including a
      // profile from an older build with a missing field, or a hand-edited one
      // with a NaN deadzone. A NaN reaching the steering maths produces a car
      // that will not turn and gives the player no way to find out why.
      merged.gamepad = normaliseGamepadSettings(parsed.gamepad);
      // Same reasoning for the weekend options: a save written before they
      // existed has no `weekend` key at all, and one written by a build with
      // fewer fields in it would leave the new ones undefined — which reaches
      // `raceLapsFor` as NaN and produces a race of NaN laps.
      merged.weekend = { ...CAREER_WEEKEND, ...(parsed.weekend ?? {}) };
      merged.voices = { ...DEFAULT_VOICES, ...(parsed.voices ?? {}) };
      // And again for graphics, for the same reason and one more: this one
      // reaches `setPixelRatio`. A `resolution` of `null` or `NaN` from a save
      // written by hand or by a build that stored it differently produces a
      // zero-by-zero drawing buffer — a black screen with no console error and
      // nothing on screen to say which setting did it.
      merged.graphics = normaliseGraphics(parsed.graphics);
      // The tier gained `medium`; a value from the future, or a hand-edited
      // one, falls back to `auto` rather than reaching `TIER_PROFILES` as a
      // key that is not there and returning `undefined` for every feature.
      merged.quality = normaliseTier(parsed.quality);
      return merged;
    } catch {
      return {
        ...DEFAULT_SETTINGS,
        gamepad: { ...DEFAULT_GAMEPAD_SETTINGS, profiles: {} },
        weekend: { ...CAREER_WEEKEND },
        graphics: { ...DEFAULT_GRAPHICS },
        voices: { ...DEFAULT_VOICES },
      };
    }
  }

  saveSettings(settings: GameSettings): void {
    writeRaw(SETTINGS_KEY, JSON.stringify(settings));
  }

  /** Exports a career as a downloadable JSON string. */
  exportSave(state: CareerState): string {
    return JSON.stringify(JSON.parse(encode(state)), null, 2);
  }

  /** Reads a career from a file's text, with the reason when it is not one. */
  importSave(text: string): LoadResult {
    return decode(text);
  }
}
