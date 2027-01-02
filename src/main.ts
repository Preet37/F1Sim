import { nearby } from './race/Nearby';
import {
  AID_PRESET_IDS, AID_PRESETS, aidPreset, resolveAids, type AidPresetId, type DriverAids,
} from './physics/DriverAids';
import './ui/styles.css';

import { SimClock } from './core/SimClock';
import { formatLapTime, clamp } from './core/MathUtils';
import { RaceEngine, type SessionConfig, type SessionKind } from './race/RaceEngine';
import type { CarEntry } from './race/CarEntry';
import { bandOf, COMPONENT_IDS, COMPONENT_NAMES } from './race/DamageModel';
import {
  isOnlySession, qualifyingBoardOrder, rankSegment, resolveSegment, resultGapCell,
  type SegmentEntrant,
} from './race/Classification';
import { CIRCUITS, getCircuit } from './data/tracks/circuits';
import { TEAMS, clearGrid, getDriver, getTeam, DRIVERS, type Driver, type Team } from './data/teams';
import { Renderer } from './render/Renderer';
import {
  RESOLUTION_CHOICES, TIER_LABEL, normaliseTier,
  type GraphicsPref, type QualityTier,
} from './render/QualityTiers';
import { CarStage } from './render/CarStage';
import type { Listener } from './audio/EngineSound';
import { CAMERA_LABELS, CAMERA_MODES, isOnboardMode, type CameraMode } from './render/CameraDirector';
import { setRubberLine } from './render/SurfaceDetail';
import { canFillScreen, fillsScreen, keepOffline, StayAwake, toggleFullScreen } from './render/Screen';
import { FinishSequence } from './render/FinishSequence';
import { TrackGlobe } from './ui/TrackGlobe';
import { StartingGrid } from './ui/StartingGrid';
import { GridShow } from './render/GridShow';
import { GridCut } from './ui/GridCut';
import { preRace, seasonFacts } from './commentary/PreRace';
import { PhotoMode } from './render/PhotoMode';
import { Replay } from './race/Replay';
import { GhostRun, loadGhost, saveGhost, type GhostPose } from './race/GhostLap';
import { ReplayScreen } from './ui/ReplayScreen';
import { applySafeColours, FOV_RANGE, loadComfort, saveComfort, type ComfortLevels } from './render/Comfort';
import { photoProgress, photoSetCount, preloadPhotoMaterials } from './render/PhotoMaterials';
import { InputController, pitBindingHints } from './input/InputController';
import {
  applySteeringFeel, STEERING_FEELS, STEERING_FEEL_IDS, type SteeringFeelId,
} from './input/SteeringFeel';
import {
  describeButton, unboundButton, type ButtonAction,
} from './input/GamepadProfile';
import { currentLap, Hud } from './ui/Hud';
import {
  cutLine, qualifyingStrip, timingBoard, timingRow, type TimingRowSpec,
} from './ui/TimingRow';
import { Career, type SeasonOutcome, type TeamSeasonReport } from './career/Career';
import { TIER_CAR, findDriver, findTeam } from './career/World';
import { REAL_ROSTER, type TierId } from './data/roster';
import { sortedStandings, type RoundResult } from './career/Season';
import type { StoryMoment } from './career/Events';
import { pressQuestions, pressWaits } from './career/PressRoom';
import type { SeatOffer } from './career/Goals';
import { buildCareerOver, buildSeasonEnd } from './ui/SeasonEnd';
import { money, buildStory, PLACE_NAME, placeOf, buildGoals, buildGoalResults, buildOffers, buildRival } from './ui/CareerStory';
import { ask, tell } from './ui/Dialog';
import { needsWorldRebuild } from './career/SaveCodec';
import { playerIndexIn } from './career/Seat';
import { buildCareerCreate, type CreatedIdentity } from './ui/CareerCreate';
import { buildTeamCreate, type TeamCreateHandle } from './ui/TeamCreate';
import { buildLiveryEditor, type LiveryEditorHandle } from './ui/LiveryEditor';
import { factoryView } from './ui/FactoryView';
import { factoryVoices } from './audio/heads';
import { engineDeal, mountTeamHQ, type HqTab } from './ui/TeamHQ';
import { nth, usd } from './ui/teamKit';
import { buildStandings } from './ui/Standings';
import { buildDriverDetails, DETAIL_TABS, type DetailTab } from './ui/DriverDetails';
import { buildPeople, buildPerson, neighbours, personTitle, teamLight } from './ui/PeopleScreen';
import { anyFace, buildDriverView, buildFacePicker } from './ui/FacePicker';
import type { DriverFace } from './story/people/driver';
import { driverPicture } from './ui/people/Portrait';
import { buildDriverMarket, type MarketPool } from './ui/DriverMarketScreen';
import { buildRatingsReveal } from './ui/RatingsReveal';
import type { MarketSort } from './career/DriverRatings';
import { decisionList, newsFeed } from './ui/Briefing';
import { phonePage, phoneTile } from './ui/Phone';
import { askedBy, atTheRail, lastWord, type RailQuestion } from './career/AtTheRail';
import { onThursday, thursdayQuestions } from './career/MediaDay';
import { keepWatched } from './career/Feed';
import { toldBefore } from './career/OnAir';
import type { Tone } from './career/Said';
import { RaceNotes } from './career/RaceNotes';
import { buildPreparation } from './ui/Preparation';
import { clearLiveryDesigns, registerLiveryDesign } from './render/Livery';
import { coerceDesign } from './render/LiveryDesign';
import { isEngineFailure } from './career/Engines';
import { playerHelmet, type SessionUnderWay, type WeekendProgress } from './career/CareerState';
import { DrivingSchool } from './ui/DrivingSchool';
import { MenuNav, pressable } from './ui/MenuNav';
import { straightsWithWings } from './track/StraightZones';
import { KEYBOARD, padControls, touchControls, type ControlList } from './input/controls';
import { buildPodium } from './ui/Podium';
import { playPodium, type PodiumGuest } from './podium/PodiumScene';
import { playFilm } from './ui/FilmReel';
import { buildPressConference, type PressQuestion } from './ui/PressConference';
import { buildGarage } from './ui/GarageScene';
import { buildCrewChief, type CrewChiefScreen } from './ui/CrewChief';
import { IntroSequence, openingBeats } from './ui/IntroSequence';
import { OpeningFilm } from './ui/OpeningFilm';
import { SaveManager, type GameSettings } from './career/SaveManager';
import {
  WEEKEND_PRESETS, aboutTime, championshipLaps, presetOf, qualifyingPlan, weekendContents, weekendLine,
  weekendMinutes, weekendPlan,
} from './career/Weekend';
import { championshipGrid, roundPoints, sprintGrid, sprintPoints, type SprintResult } from './career/Season';
import { prepareCars, updatePlayerGrip } from './career/OnTrack';
import { jobLaps, JOB_IDS } from './career/PracticeJobs';
import { PracticeCard, practiceJobs } from './ui/PracticeCard';
import { AudioEngine } from './audio/AudioEngine';
import { MIX_ROWS, loadMix, saveMix } from './audio/Mix';
import { ENGINEER_NAME } from './audio/people';
import type { VoiceSettings } from './audio/voiceSettings';
import { RaceVoices } from './commentary/RaceVoices';
import { StoryVoices } from './audio/Speak';
import type { Speak } from './story/contracts';
import type { TrackDefinition } from './data/tracks/TrackDefinition';
import { buildDriverPage } from './ui/DriverPage';
import { buildPaddock, PADDOCK_ORDER, type PaddockHandle } from './ui/Paddock';
import { circuitSvg, circuitLoadingArt } from './ui/CircuitArt';
import { buildSetupScreen, defaultSetupFor, setupSummary, TYRE_NOTE } from './ui/SetupScreen';
import { buildStrategyScreen } from './ui/StrategyScreen';
import { applyPlanToCar, carriesSecondCompoundRule, plannedStrategy, startingCompound, stintLife } from './race/Strategy';
import { driversForTeam } from './data/teams';
import { buildControllerScreen, type ControllerScreenHandle } from './ui/ControllerScreen';
import { applySetup, specForTeam, type CarSetup } from './physics/VehicleSpec';
import { DRY_COMPOUNDS, WET_COMPOUNDS, getCompound, type CompoundId } from './data/tires';
import {
  PRACTICE_SEGMENTS, RACE_DISTANCES, SESSION_LENGTHS,
  practiceSegmentsFor, raceLapsFor,
} from './race/WeekendFormat';
import { HeadlessSession } from './race/SessionSimulator';
import { aiLevelMark, aiLevelOf } from './ai/AIVehicleController';
import { PauseMenu } from './ui/PauseMenu';
import { STORY_TITLE } from './story/index';
import { actorOf, playCareerTalk } from './story/careerTalk';
import { hasActor } from './story/people';
import { effectNotes } from './story/pressScene';
import { playPress } from './story/pressTalk';
import { stagedScenes, type SceneOptions } from './story/ScenePlayer';
import { StoryMode, type StoryHost } from './story/StoryMode';
import { talkAnswer } from './audio/spoken';
import type { StoryRun } from './story/StoryRun';
import { PitStopPrompt } from './ui/PitStopPrompt';
import { clearPitOrder } from './race/PitStop';
import { ProfileStore } from './profile/ProfileStore';
import { buildMainMenu, MENU_ICONS, type MenuTile } from './ui/MainMenu';
import { buildDriversScreen } from './ui/DriversScreen';
import { defaultHelmet, helmetForDriver } from './career/Identity';
import { framed } from './ui/profileKit';
import { DRIVER_STORIES } from './data/gridStories';
import { buildSettingsScreen, type SettingsTab, type SettingsTabId } from './ui/SettingsScreen';
import { applyIdentityColours, rigColours } from './ui/frontendKit';
import { radio } from './audio/radioLines';

/** Short, wide and forgiving, with one long straight to learn the brakes on. */
const SCHOOL_CIRCUIT = 'redbullring';
/** The film the game opens with, in `public/`. Empty: there is none, and the titles are drawn instead. */
const OPENING_FILM: string = 'assets/film/opening.mp4';
/** Another word here, and everybody sees the film once more. */
const OPENING_FILM_CUT = 'grid-1';
/** The seat a quick race gives the player when they race as themselves: the teal car from the film. */
const QUICK_SEAT = 'j-lindqvist';

/**
 * Application shell: screens, the game loop, and the wiring between the
 * simulation, the renderer, the input layer and the career.
 *
 * The loop is the important part. Physics advances in fixed 120Hz steps driven by
 * an accumulator, and rendering happens once per animation frame at whatever rate
 * the display gives. That separation is why a lap time is the same on a 60Hz phone
 * and a 144Hz monitor — without it, the simulation's behaviour would depend on the
 * hardware and lap records would be meaningless.
 */

/** Second goes at qualifying and the race in one championship weekend. */
const RESTARTS_PER_WEEKEND = 2;

type Screen =
  | 'menu'
  | 'intro'
  | 'career-create'
  | 'career-hub'
  | 'team-create'
  | 'team-hq'
  | 'session-select'
  | 'setup'
  | 'strategy'
  | 'briefing'
  | 'simulating'
  | 'paddock'
  | 'grid-driver'
  | 'racing'
  | 'results'
  // The three set-piece scenes. Every one of them was built, was correct, and
  // had no import, no screen id and no button anywhere in this file — issues
  // #13 and #38. A screen id is what lets `probe:smoke` name them in its
  // required set, which is what stops them going quietly unreachable again.
  | 'podium'
  | 'presser'
  | 'garage'
  // The pit stop, from outside, with the clock handed to the player. A screen
  // id for the same reason the three above have one: it is what lets
  // `probe:smoke` name it in its required set and notice the day the route to
  // it breaks. `PitStopChoreography` and `PitCrew` spent months fully built and
  // effectively unseen; an id is the cheapest guard against that recurring.
  | 'crew-chief'
  | 'event'
  | 'standings'
  // The three screens of issue #77. Every one is a view onto
  // `src/career/DriverRatings.ts`, and every one is in `probe:smoke`'s
  // required set — which is what stops them going the way of the podium.
  | 'driver-details'
  | 'people'
  | 'person'
  | 'driver-market'
  | 'ratings'
  | 'settings'
  | 'controller'
  | 'drivers'
  | 'driver-create';

/** The build, as the front page prints it. */
declare const __BUILD__: string | undefined;
/** Shown on the menu, so an old copy in another tab can be told apart from this one. */
const VERSION = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

/** Laps in the quick-race screen's first row: long enough to race, short enough to finish. */
const SHORT_RACE_LAPS = 5;

class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly loading: HTMLElement;
  private readonly loadingText: HTMLElement;
  private readonly loadingArt: HTMLElement;

  private renderer!: Renderer;
  private readonly input = new InputController();
  private readonly clock = new SimClock();
  private readonly saves = new SaveManager();
  /**
   * WHO IS PLAYING. The only thing on this shell that answers that.
   *
   * Every screen asks this object rather than reading storage, which is what
   * makes an account possible later without touching a screen. It wraps
   * `saves` for careers, so a career is never written through one path and
   * indexed through another. See `src/profile/ProfileStore.ts`.
   */
  private readonly profiles = new ProfileStore({ saves: this.saves });
  private readonly audio = new AudioEngine();
  /** The balance between the parts of the sound. Kept on this device. */
  private readonly mix = loadMix();
  private readonly awake = new StayAwake();
  private readonly comfort = loadComfort();
  private hud!: Hud;
  private voices!: RaceVoices;

  private engine: RaceEngine | null = null;
  private career: Career | null = null;
  /**
   * A paint shop or team-creation screen currently on the page.
   *
   * It owns its own GL context, so it has to be released on the way out of the
   * screen exactly the way `this.stage` is. `page()` is the choke point every
   * screen build passes through, so that is where it is torn down.
   */
  private paintShop: { dispose(): void } | null = null;
  /** The opening sequence, while it is on screen. */
  private intro: { dispose(): void } | null = null;
  private careerId = 'slot1';
  private settings: GameSettings;

  private screen: Screen = 'menu';
  private screenRoot!: HTMLElement;

  /**
   * Which settings tab is open.
   *
   * On the shell rather than inside the screen because the screen is rebuilt
   * from scratch after every change — that is how a toggle repaints — and a
   * tab held inside it would snap back to the first one every time anybody
   * touched a switch.
   */
  private settingsTab: SettingsTabId = 'driving';
  /**
   * What the last graphics change could NOT apply on the spot. Video tab only.
   *
   * Held across the repaint because the screen is rebuilt from scratch after
   * every change, so the answer `setGraphics` gave would otherwise be gone
   * before it could be read.
   */
  private pendingVideo: { needsReload: boolean; needsNewSession: boolean } | null = null;

  /**
   * The car standing on the reveal stage behind a menu, or null.
   *
   * Owned here rather than by the screens that show it, because this is the
   * only object that knows when a screen is being torn down, and a second
   * WebGL context is the one resource in this application that absolutely
   * must not be leaked. Browsers cap live contexts — Chrome at sixteen — and
   * silently kill the OLDEST when the cap is passed, which would take out the
   * one running the race rather than the one that leaked. So there is exactly
   * one choke point: `page()` disposes any stage before it rebuilds a screen,
   * and `setScreen` disposes it again on the way into a session. Both are
   * idempotent, and every screen in the game passes through both.
   */
  private stage: CarStage | null = null;

  /** Session queue for a race weekend. */
  private weekend: SessionConfig[] = [];
  private weekendIndex = 0;
  /** Circuit chosen for a one-off session outside career mode. */
  // A daytime circuit first: Bahrain, round one, is a night race.
  private quickCircuitId = 'silverstone';
  private globe: TrackGlobe | null = null;
  private takeCircuit: ((id: string) => void) | null = null;

  /**
   * The player's car setup, and the circuit it was chosen for.
   *
   * Null means "use whatever the engineers would set", which is what the AI
   * gets. It is cleared when the player moves to a different circuit, because a
   * Monaco wing level at Monza is not a choice anyone meant to make.
   */
  private playerSetup: CarSetup | null = null;
  private playerSetupCircuitId = '';
  private playerCompound: CompoundId | null = null;
  /**
   * The tyre plan chosen on the strategy screen, by driver id — the player's
   * car and their team-mate's.
   *
   * Kept on `Main` rather than on the engine for the same reason the setup is:
   * the engine does not exist yet when the choice is made, and it is rebuilt
   * for every session. `applyPlayerSetup` is the single funnel that writes all
   * of it onto real cars.
   */
  private playerStrategy: Record<string, string> = {};
  private playerStrategyCircuitId = '';

  private rafHandle = 0;
  /** Controls card starts visible each session, then fades out. */
  private nav!: MenuNav;
  /** The driving school, while somebody is in it. */
  private school: DrivingSchool | null = null;
  /** The engineer's jobs, while a championship practice is being driven. */
  private practice: PracticeCard | null = null;
  private helpVisible = false;
  /** Where Back goes from Settings: into a paused session, or undefined for the menus. */
  private settingsBack: (() => void) | undefined;
  private helpShownAt = 0;

  /**
   * The controller page, while it is open.
   *
   * It has to be driven from the game loop rather than from a timer of its own:
   * its bars show what the device is reporting, and a second clock would drift
   * against the one the input layer samples on, so the bars would visibly lag
   * the hands moving the control.
   */
  private controllerScreen: ControllerScreenHandle | null = null;

  /** The pause menu, and the pit stop sheet. Both live over the racing screen. */
  private pauseMenu!: PauseMenu;
  private pitPrompt!: PitStopPrompt;
  /**
   * The session currently being simulated instead of driven, or null.
   *
   * Held on the game rather than inside `skipSession` because the loop drives
   * it: a skip is stepped in wall-clock slices between animation frames so the
   * progress bar can actually paint, and a promise chain that owns its own
   * `setTimeout` would keep running after the player navigated away.
   */
  private skipping: {
    session: HeadlessSession;
    /** Which entry of `this.weekend` is being simulated. */
    index: number;
    label: HTMLElement;
    bar: HTMLElement;
    detail: HTMLElement;
    startedAt: number;
    cancelled: boolean;
    /**
     * True when the player is WATCHING rather than skipping.
     *
     * Same simulation, different thing to have happened. A skip is a session
     * the player declined; this is a session they are not allowed to drive —
     * knocked out, or barred by Art. B4.3.2 — and it is the only way they get
     * to see it at all. Calling it "Simulating" in that case is what produced
     * "Q3 was then simulated like I didn't even get to race": the player had
     * just pressed a button that said WATCH.
     */
    watching: boolean;
  } | null = null;

  /**
   * A session the player has stopped in, being run out to its flag.
   *
   * The sibling of `skipping`, and deliberately not the same thing. A skip
   * builds a fresh `HeadlessSession` because there is nothing to carry over;
   * this one steps THE LIVE ENGINE, because half the session has already
   * happened and the times already on the board are the ones that count.
   */
  private runningOut: {
    label: HTMLElement;
    bar: HTMLElement;
    detail: HTMLElement;
    startedAt: number;
    /** Session time when the player stopped, for the progress bar's origin. */
    /** How much was already decided when the player stopped. */
    fromShare: number;
    then: () => void;
    cancelled: boolean;
  } | null = null;

  constructor() {
    this.canvas = document.getElementById('view') as HTMLCanvasElement;
    this.loading = document.getElementById('loading') as HTMLElement;
    this.loadingText = document.getElementById('loading-text') as HTMLElement;
    this.loadingArt = document.getElementById('loading-art') as HTMLElement;
    this.settings = this.saves.loadSettings();
    // An old on/off flag for the radio, kept outside the settings. `settings.voices` has it now.
    try { localStorage.removeItem('f1sim.radioVoice'); } catch { /* private mode */ }
  }

  async start(): Promise<void> {
    // ?quality=low|medium|high overrides both the saved setting and detection.
    // Needed for headless verification, where the software rasteriser cannot
    // afford the shadow pass, and useful for anyone whose device is misdetected.
    // `?post=`, `?shadows=`, `?msaa=` and `?res=` do the same for the
    // individual switches, which is what `probe:graphics` drives.
    const qs = new URLSearchParams(window.location.search);
    const forced = normaliseTier(qs.get('quality'));
    const pref = (k: string): GraphicsPref => {
      const v = qs.get(k);
      return v === 'on' || v === '1' ? 'on' : v === 'off' || v === '0' ? 'off' : 'auto';
    };
    const res = Number(qs.get('res'));

    this.renderer = new Renderer({
      canvas: this.canvas,
      // A query tier beats the saved one; `auto` in both means auto.
      quality: qs.has('quality') ? forced : this.settings.quality,
      graphics: {
        post: qs.has('post') ? pref('post') : this.settings.graphics.post,
        shadows: qs.has('shadows') ? pref('shadows') : this.settings.graphics.shadows,
        msaa: qs.has('msaa') ? pref('msaa') : this.settings.graphics.msaa,
        resolution: Number.isFinite(res) && res > 0 ? res : this.settings.graphics.resolution,
      },
    });
    /**
     * The captured CC0 material sets, started as early as there is a GL context
     * to ask for an anisotropy limit.
     *
     * Started here and AWAITED at the top of `startSession`, which is the only
     * place it matters: `SurfaceDetail.apply` decides which GLSL to compile
     * from whether these have resolved, and a track built before they land
     * compiles the untextured program and keeps it for the session. Kicking it
     * off at boot means that by the time anybody has walked the menus to a
     * session it has almost always already finished, and the await costs
     * nothing.
     *
     * `void` rather than awaited here: the menu does not need it, and blocking
     * the first paint on 40MB of JPEG to texture a road nobody is looking at
     * yet would be the wrong trade in the one place this project has been
     * strictest about — see `IntroSequence`, "the one thing an opening sequence
     * must never do is make somebody wait to be allowed to start".
     *
     * `?photo=off` skips the load entirely, which is the DELETED-DIRECTORY arm
     * without deleting a directory. `probe:materials` shoots the same frame
     * with and without it and asserts that the two differ on the road and are
     * identical on the sky — the same shape of proof `probe:assets` uses for
     * the badge slots, and the only way to know the override is a branch that
     * is not taken rather than a code path that happens to look similar.
     */
    if (new URLSearchParams(window.location.search).get('photo') !== 'off') {
      void preloadPhotoMaterials(
        this.renderer.renderer.capabilities.getMaxAnisotropy(), this.renderer.quality === 'low');
    }

    // The adaptive pass moves the tier during a session, so the Video tab has
    // to be told rather than assumed — otherwise the "Running now" readout is
    // stale exactly when it is most interesting.
    this.renderer.onQualityChange = () => {
      if (this.screen === 'settings') this.drawSettings();
    };

    // ONE RADIO. The HUD's typewriter and the spoken voice are the same object,
    // so the words on the card and the words in the air cannot drift apart and
    // there is only one thing to switch off. `AudioEngine` owns it because it
    // owns the mix the transmission ducks; the HUD is the only listener.
    this.hud = new Hud(document.getElementById('app') as HTMLElement, this.audio.radio);
    this.voices = new RaceVoices(this.audio, this.hud);
    this.voices.set(this.settings.voices);
    this.hud.setVisible(false);
    this.hud.onCameraPressed = () => this.cycleCamera();
    // The pit call is a latch on the CAR, not a value written into the
    // perception buffer. The engine rebuilds that buffer from the strategy on
    // every physics step, and the strategy has no opinion about the player, so
    // a request written there was erased within eight milliseconds — the player
    // could never pit at all, on any lap, in any session.
    this.hud.setScale(this.settings.hudScale);
    this.hud.setClean(this.settings.cleanScreen);
    this.hud.onPitPressed = () => this.togglePitRequest();
    this.hud.onMenuPressed = () => this.openPauseMenu();
    this.hud.onDrsHeld = (held) => this.input.touchDrs(held);
    this.hud.onBatteryPressed = () => this.input.cycleErsMode();
    this.hud.onRadioAnswered = () => this.pressWheel('OK');
    this.renderer.setComfort(this.comfort);
    applySafeColours(this.comfort.safeColours);
    // A graphics card that resets takes the picture and not the race.
    this.renderer.onContextLost = () => { if (this.screen === 'racing' && !this.clock.paused) this.setPaused(true); };
    this.renderer.onImpact = (x, z, severity, own) => {
      this.audio.impactAt(this.listener(), x, z, severity, own);
    };

    const app = document.getElementById('app') as HTMLElement;
    this.pauseMenu = new PauseMenu(app);
    // Into the HUD's notice rail, not over it. The rail lays its children out;
    // the shell owns what the sheet DOES, because the sheet mutates the car and
    // that is not the instrument cluster's business.
    this.pitPrompt = new PitStopPrompt(this.hud.pitSlot);
    this.pitPrompt.onCancel = () => {
      if (this.engine?.playerCar?.pitRequested) this.togglePitRequest();
    };

    this.screenRoot = document.createElement('div');
    this.screenRoot.className = 'screen';
    (document.getElementById('app') as HTMLElement).appendChild(this.screenRoot);

    this.nav = new MenuNav({
      // Out of the race, the only things to press are the ones that ask what next.
      screen: () => this.replayScreen?.root ?? this.retireStatus ?? this.retireOverlay ?? this.screenRoot,
      // The titles take any button at all, and so does the controller page
      // while it waits for the one to use.
      active: () => !this.building && ((this.screen !== 'racing' && this.screen !== 'intro' && !this.controllerScreen?.binding)
        || document.querySelector('.dialog-veil, .moment-over') !== null || this.pauseMenu.visible
        || (this.retireOverlay !== null && !this.photo) || this.replayScreen !== null),
      stickBusy: () => this.controllerScreen?.calibrating ?? false,
      onPad: () => { this.input.lastSource = 'gamepad'; },
    });

    // Audio cannot be created before a user gesture — every browser blocks it,
    // and on iOS a context built outside one stays silently suspended forever
    // rather than throwing. So the first touch, click or keypress anywhere
    // brings it up, and it only ever needs to happen once.
    const unlockAudio = () => {
      void this.audio.start().then(() => {
        this.audio.setVolume(this.settings.masterVolume);
        this.audio.setEnabled(this.settings.masterVolume > 0);
        this.audio.setMix(this.mix);
        this.audio.setInMenus(this.screen !== 'racing');
      });
    };
    // `touchend` and `click` as well as the press: a phone does not count a touch
    // that has only just landed as permission. They stay for good: a computer that slept, or
    // whose headphones were changed, can leave the sound asleep in the middle of a game.
    const gestures = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
    const wakeAudio = (): void => {
      if (!this.audio.running) unlockAudio();
    };
    for (const g of gestures) window.addEventListener(g, wakeAudio);

    // Buttons answer. Everything that is a button, in one place.
    document.addEventListener('click', (e) => {
      const pressed = (e.target as HTMLElement | null)?.closest?.('button, .card');
      if (!pressed) return;
      if (pressed.matches('.navback, [data-back]')) this.audio.playUiBack();
      else this.audio.playUiConfirm();
    });
    // Moving about with the keys or a pad is heard as well as seen.
    document.addEventListener('focusin', (e) => {
      if ((e.target as HTMLElement | null)?.matches?.('button:focus-visible, .card:focus-visible')) this.audio.playUiFocus();
    });

    // One key for quiet, everywhere: a doorbell does not wait for a menu.
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() !== 'm' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as Element | null)?.matches?.('input, textarea, select, [contenteditable]')) return;
      const off = this.audio.toggleMute();
      this.renderer.say(off ? 'Sound off' : 'Sound on', off ? 'M brings it back.' : 'M turns it off.');
    });

    // Backgrounding the tab should not leave an engine screaming in a tab the
    // player has navigated away from.
    document.addEventListener('visibilitychange', () => {
      // Nobody is driving a tab nobody can see. The race waits.
      if (document.hidden && this.screen === 'racing' && !this.clock.paused) this.setPaused(true);
      this.syncAudio();
    });
    // The same when another window takes the keyboard and keeps it.
    window.addEventListener('blur', () => window.setTimeout(() => {
      if (!document.hasFocus() && this.screen === 'racing' && !this.clock.paused) this.setPaused(true);
    }, 500));

    this.input.attach(this.canvas);
    this.applyAids();
    applySteeringFeel(this.input.config, this.settings.steeringFeel);
    this.input.touchSteering = this.settings.touchSteering ?? 'turn';
    // An iPhone forgets that it was allowed when the browser is closed, and shows
    // its question only from inside a tap. The first one in a menu does, for
    // somebody who has already chosen this; `askHowToSteer` is for the rest.
    window.addEventListener('click', () => {
      if (this.screen === 'racing' || !this.input.tiltNeedsAsking || this.settings.touchSteering !== 'turn') return;
      void this.allowTurning();
    }, true);

    // Shared by reference on purpose: the controller screen edits this object
    // and the input layer reads it every frame, so a change on the screen is
    // live on the next poll with no apply step in between.
    this.input.gamepadSettings = this.settings.gamepad;
    this.input.gamepads.preferredSignature = this.settings.gamepad.activeSignature;
    // A device appearing or disappearing changes what Settings should say about
    // it, so redraw if the player happens to be looking at that page.
    this.input.gamepads.onDevicesChanged = () => {
      if (this.screen === 'settings') this.drawSettings();
    };

    window.addEventListener('resize', () => {
      this.renderer.resize();
      this.hud.setScale(this.settings.hudScale);
    });
    // iOS fires orientationchange before the viewport has settled.
    window.addEventListener('orientationchange', () => {
      window.setTimeout(() => this.renderer.resize(), 240);
    });

    this.setLoading(false);

    // Deep link, e.g. ?circuit=monza&session=race&laps=3
    //
    // Exists so a session can be launched without navigating the menus, which is
    // what makes automated and headless verification of the actual racing possible
    // — screenshotting the menu proves very little.
    // ...or ?story=3, which `StoryMode` reads for itself.
    const deepLink = this.parseDeepLink();
    if (this.story.openFromAddress(new URLSearchParams(window.location.search))) {
      // The story has it from here.
    } else if (deepLink) {
      this.quickCircuitId = deepLink.circuitId;
      this.weekend = [deepLink.config];
      this.weekendIndex = 0;
      // A deep link is used for headless verification and to jump straight into a
      // session, so it goes past the garage briefing rather than through it.
      this.launchSession(deepLink.circuitId);
    } else {
      this.openFrontDoor();
    }

    this.loop(performance.now());
  }

  /** Reads ?circuit=&session=&laps= from the URL, if present and valid. */
  private parseDeepLink(): { circuitId: string; config: SessionConfig } | null {
    const q = new URLSearchParams(window.location.search);
    const circuitId = q.get('circuit');
    if (!circuitId) return null;
    if (!CIRCUITS.some((c) => c.id === circuitId)) return null;

    const kindParam = (q.get('session') ?? 'race').toLowerCase();
    const kind: SessionKind =
      kindParam === 'practice' ? 'practice' :
      kindParam === 'qualifying' ? 'qualifying' : 'race';

    const def = getCircuit(circuitId);
    const laps = kind === 'race'
      ? clamp(Number(q.get('laps') ?? def.raceLaps) || def.raceLaps, 1, 100)
      : 0;
    const durationS = kind === 'race' ? 0 : clamp(Number(q.get('duration') ?? 600) || 600, 30, 5400);

    const name = kind === 'race' ? 'Grand Prix' : kind === 'qualifying' ? 'Qualifying' : 'Free Practice';
    const seedParam = Number(q.get('seed'));
    const config: SessionConfig = {
      kind, name, durationS, laps,
      playerIndex: playerIndexIn(this.quickField(), this.quickSeat.id),
      standingStart: kind === 'race' && q.get('rolling') !== '1',
      // A deep link is used for headless verification and for jumping straight
      // into a session; honour the same garage-start rule as the menus, but let
      // ?pit=0 skip the out-lap when a test wants the car on track immediately.
      pitLaneStart: kind !== 'race' && q.get('pit') !== '0',
      seed: Number.isFinite(seedParam) && seedParam !== 0 ? seedParam : (Math.random() * 0x7fffffff) | 0,
    };
    return { circuitId, config };
  }

  /** Cycles the camera and persists the choice. Used by both the key and the button. */
  private cycleCamera(): void {
    const mode = this.renderer.director.cycleMode();
    this.settings.cameraMode = mode;
    this.saves.saveSettings(this.settings);
    this.hud.setCameraLabel(this.renderer.director.modeLabel);
    this.hud.setCameraMode(mode);
  }

  /**
   * The loading screen.
   *
   * When the circuit is known it draws itself while the session is built —
   * the surveyed outline the physics is about to run on, traced by a red line
   * over a kerb-striped bar. A spinner says "wait"; this says what you are
   * waiting for, which is a lap of Suzuka.
   */
  private setLoading(on: boolean, text = 'BUILDING CIRCUIT', circuitId?: string): void {
    this.loadingText.textContent = text;
    this.loadingArt.replaceChildren();
    if (on && circuitId) {
      const art = circuitLoadingArt(getCircuit(circuitId));
      this.loadingArt.appendChild(art);
      // The dash length has to be the path's own length or the trace either
      // stops short or finishes early. It is only measurable once the element
      // is in the document, which is why it happens here and not in CircuitArt.
      const draw = art.querySelector('.ca-draw') as SVGPathElement | null;
      if (draw && typeof draw.getTotalLength === 'function') {
        const len = draw.getTotalLength();
        draw.style.setProperty('--lap-length', String(len));
        draw.style.strokeDasharray = String(len);
      }
    }
    this.loading.classList.toggle('hidden', !on);
  }

  // =======================================================================
  // Screens
  // =======================================================================

  private setScreen(s: Screen): void {
    // Leaving the controller page releases the input layer, which that page
    // holds suspended while a binding or calibration is in progress. Without
    // this, walking away mid-bind would leave the gamepad dead until reload.
    if (this.screen === 'controller' && s !== 'controller') {
      this.controllerScreen?.dispose();
      this.controllerScreen = null;
    }
    // Same reasoning for the opening sequence: it owns a GL context and a
    // frame loop, and anything that navigates away from it — a deep link, a
    // reload of the screen, an error — has to take them back.
    if (this.screen === 'intro' && s !== 'intro') {
      this.intro?.dispose();
      this.intro = null;
    }
    // Whoever was talking on the page of a conversation is no longer there.
    if (this.screen === 'event') this.storyVoices?.hush();
    this.screen = s;
    if (s !== 'racing') this.gridCut?.update(null, false, 0);
    const inSession = s === 'racing';
    // The commentators may finish over the results. Any other screen has nothing to do with them.
    if (!inSession && this.scored !== this.engine) {
      if (this.engine) this.voices.hush(); else this.voices.leave();
    }
    // Settings opened from the pause menu is a visit: the lesson, the practice
    // job and the bar after a crash are all still wanted on the way back.
    const left = !inSession && !this.visiting;
    this.screenRoot.parentElement?.classList.toggle('visiting', this.visiting);
    if (left) { this.school?.dispose(); this.school = null; this.practice?.dispose(); this.practice = null; }
    this.screenRoot.classList.toggle('hidden', inSession);
    this.hud.setVisible(inSession);
    // Keys are driving inputs only while there is a car to drive. `attach` runs
    // once at startup and its window listener is live on every screen, so
    // without this a digit pressed on the career page selected a gear and an `E`
    // changed the ERS mode, silently, for the session that had not started yet.
    // That is the route by which issue #45 was reached — "trying to run
    // something on the careers page". Everything this object produces is already
    // read only while `screen === 'racing'`, so nothing else changes.
    this.input.enabled = inSession;
    // The pause menu belongs to the track and to nothing else. Leaving without
    // clearing it would strand a modal over the menus.
    if (!inSession && this.pauseMenu?.visible) {
      this.pauseMenu.hide();
      this.clock.paused = false;
      this.input.menuOpen = false;
    }
    // The retirement controls belong to the track for the same reason. They no
    // longer pause the clock, but `dismissRetirement` still puts it back to
    // running, which is the state a screen change has to leave behind.
    if (left && (this.retireOverlay || this.retireStatus)) this.dismissRetirement();
    // Leaving the track cuts the car but keeps the context alive, so returning
    // to a session does not have to rebuild the whole graph.
    // A stage rendering behind a hidden menu is a GL context and a render loop
    // burning frames the player cannot see, while the race needs every one.
    if (inSession) this.disposeStage();
    this.audio.setInMenus(!inSession);
    this.awake.set(inSession);
    if (!inSession) {
      this.audio.silenceCar();
      // A rumble effect outlives the frame that started it, so a controller
      // left buzzing on the results screen is a real possibility.
      this.input.stopForceFeedback();
    }
  }

  /**
   * Stands a car on the reveal stage behind the current screen.
   *
   * `mode` is where the car goes, not how it is drawn: `right` puts it in the
   * right-hand two thirds with the interface beside it, `full` gives it the
   * whole frame with the interface floating over it. The box is a CSS one and
   * the camera frames the car to whatever box it is given, so a phone in
   * portrait — where the same class resolves to a band across the top — needs
   * no second code path here.
   *
   * Returns the stage so a screen can re-fit a different livery on it, which
   * is what walking the paddock does: rebuilding the whole stage per press
   * would take and drop a GL context ten times while somebody browses.
   */
  private mountStage(
    mode: 'right' | 'full' | 'panel' | 'hero',
    livery: { colour: number; accent: number; number?: number; code?: string; wing?: string },
    into?: HTMLElement,
    /**
     * The light rig behind the car — the player's own helmet colours. Omitted
     * on the working screens, where a room full of coloured light would be
     * decoration standing next to a page of figures.
     */
    room?: { streaks?: readonly number[] },
  ): CarStage | null {
    this.disposeStage();
    // The stage is a luxury, not a feature: if anything about it fails —
    // a refused context, a driver that will not allocate the shadow map — the
    // menus have to carry on exactly as they did without it.
    try {
      const stage = new CarStage({
        ...livery,
        quality: this.renderer.menuQuality,
        // A car turning on the spot forever is precisely the continuous
        // motion this setting exists to switch off. Parked at the three-
        // quarter angle instead, and the render loop never starts.
        still: matchMedia('(prefers-reduced-motion: reduce)').matches,
        streaks: room?.streaks,
        // Beside the menu on a wide screen, above it on a narrow one.
        shift: () => {
          const wide = window.innerWidth > 720;
          if (mode === 'hero') return wide ? { x: 0.14, y: 0.02 } : { x: 0, y: 0.2 };
          // Clear of the team's name and the line under it.
          if (mode === 'full') return wide ? { x: 0.17, y: 0.1 } : { x: 0, y: 0 };
          // A bay on the page has its label in the left-hand corner.
          return wide ? { x: 0.07, y: 0 } : { x: 0, y: 0 };
        },
      });
      // `panel` stands the car inside a box on the page — a garage bay in the
      // flow of a dense screen. The other two hang it behind the whole screen.
      // Same canvas and same camera either way; only the box differs.
      const host = this.el('div', 'stage stage-' + mode, into ?? this.screenRoot);
      if (!into) {
        // Placed behind the page, which `page()` has already appended.
        this.screenRoot.insertBefore(host, this.screenRoot.firstChild);
        this.screenRoot.classList.add('lit');
      }
      stage.mount(host);
      this.el('div', 'stage-veil', host);
      this.stage = stage;
      return stage;
    } catch (err) {
      console.warn('Car stage unavailable; menus continue without it.', err);
      this.stage = null;
      return null;
    }
  }

  /** Releases the stage's context, loop and observer. Safe to call any time. */
  private disposeStage(): void {
    this.stage?.dispose();
    this.stage = null;
    // The pit stop stage owns a SECOND GL context, so it has to go the moment
    // the screen does. A browser hands out a small, fixed number of contexts
    // and silently drops the oldest when it runs out — which presents as the
    // main race canvas going black several screens later, a long way from the
    // menu that leaked.
    this.crewChief?.dispose();
    this.crewChief = null;
  }

  private crewChief: CrewChiefScreen | null = null;

  /**
   * CREW CHIEF — the pit stop, studied.
   *
   * Reached from the garage, which is where a crew is between stops, and held
   * in `probe:smoke`'s required set by the route [Paddock > Into the garage >
   * Watch a pit stop].
   *
   * Everything on it comes out of `PitStopChoreography` and `PitCrew`: the same
   * resolve, the same twenty-one people, the same per-corner gating. The team's
   * own `pitCrewTimeS` is passed in, so a top team's stop on this screen really
   * is faster than a backmarker's by the amount the career says it is, and a
   * crew upgrade bought in Team HQ shows up here without anything being wired
   * to make it.
   */
  private showCrewChief(teamId: string): void {
    this.setScreen('crew-chief');
    const team = getTeam(teamId);
    const drivers = DRIVERS.filter((d) => d.teamId === team.id)
      .sort((a, b) => a.raceNumber - b.raceNumber);
    const { body, actions } = this.page({
      tab: 'Paddock',
      where: 'Crew chief',
      title: 'The stop',
      sub: 'Twenty-three people, four wheels, about two seconds. '
        + 'Slow it down and watch who is waiting for whom.',
      back: () => this.showGarage(team.id),
    });

    this.crewChief = buildCrewChief(body, {
      teamId: team.id,
      teamName: team.name,
      colour: team.colour,
      accent: team.accent,
      number: drivers[0]?.raceNumber,
      code: drivers[0]?.code,
      crewTimeS: team.performance.pitCrewTimeS,
      quality: this.renderer.menuQuality,
    });

    this.spacer(actions);
    this.button('Back to the garage', actions, () => this.showGarage(team.id), 'btn primary');
  }

  private el(tag: string, cls: string, parent: HTMLElement, text = ''): HTMLElement {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text) d.textContent = text;
    parent.appendChild(d);
    return d;
  }

  private button(label: string, parent: HTMLElement, onClick: () => void, cls = 'btn'): HTMLElement {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', onClick);
    parent.appendChild(b);
    return b;
  }

  /**
   * The chassis every screen is built on.
   *
   * A header carrying the breadcrumb tab, the title and a short column of
   * figures; a scrolling body; and an action bar pinned to the bottom edge. The
   * point of pinning the action bar is not decoration: "Race Weekend" used to
   * sit at the end of a page that ran past the fold on a laptop and a thousand
   * pixels past it on a phone, so the one thing the screen existed to offer was
   * the one thing you had to go looking for.
   *
   * Going back is a chevron in the top-left corner, in the same place on every
   * screen, rather than a grey button of the same size and colour as four
   * others in a row at the bottom.
   */
  private page(opts: {
    tab?: string;
    title?: string;
    titleHtml?: string;
    sub?: string;
    back?: () => void;
    meta?: [string, string][];
    /** Where you are, for the status rail. Defaults to the screen's own tab. */
    where?: string;
    /**
     * The sector rule under the header.
     *
     * Three segments whose widths are the real proportions of something: a
     * circuit's two sector splits, a season's rounds, a weekend's sessions.
     * `at` is how far through we are, 0-3. Omitted on screens where there is
     * genuinely nothing to proportion, in which case no rule is drawn — a
     * decorative one would be exactly the stripe this replaced.
     */
    rule?: { parts: number[]; at?: number; best?: boolean };
    /** What this screen is, where its title changes while you are on it. */
    key?: string;
  }): { body: HTMLElement; actions: HTMLElement } {
    // Clearing `innerHTML` would orphan the stage's canvas while its GL
    // context, its render loop and its resize observer all carried on. This is
    // the choke point every screen build passes through, so it is where the
    // stage is released.
    this.disposeStage();
    this.paintShop?.dispose();
    this.paintShop = null;
    this.keepPlace(opts.key ?? (opts.where ?? opts.tab ?? '') + '|' + (opts.title ?? ''));
    this.nav.sideways = null;
    this.screenRoot.innerHTML = '';
    this.screenRoot.classList.remove('lit');
    // The front of house corrects three of this chassis's decisions — it does
    // not scroll, it does not print the wordmark twice, and its car stands in
    // a band rather than over the whole frame. Both classes are cleared here
    // and set by the screens that want them, so no working screen can inherit
    // them by being built after one.
    this.screenRoot.classList.remove('frontdoor', 'is-menu');
    const page = this.el('div', 'page', this.screenRoot);

    this.statusRail(page, opts.where ?? opts.tab ?? '');

    if (opts.tab || opts.title || opts.back) {
      const bar = this.el('div', 'topbar', page);

      if (opts.back) {
        const back = document.createElement('button');
        back.className = 'navback';
        back.type = 'button';
        back.setAttribute('aria-label', 'Back');
        back.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" ' +
          'stroke-linecap="square"><path d="M15 4 L7 12 L15 20"/></svg>';
        back.addEventListener('click', opts.back);
        bar.appendChild(back);
      } else {
        // Keeps the title column in the same place whether or not there is a
        // way back, so the title does not jump sideways between screens.
        this.el('div', 'navback-gap', bar);
      }

      const titles = this.el('div', 'topbar-titles', bar);
      if (opts.tab) this.el('div', 'tab', titles, opts.tab);
      if (opts.title || opts.titleHtml) {
        const t = this.el('h1', 'page-title', titles);
        if (opts.titleHtml) t.innerHTML = opts.titleHtml;
        else t.textContent = opts.title ?? '';
      }
      if (opts.sub) this.el('div', 'page-sub', titles, opts.sub);

      const meta = this.el('div', 'topbar-meta', bar);
      for (const [label, value] of opts.meta ?? []) {
        // A phone has no room for these figures, except the one you are spending.
        const item = this.el('div', 'meta-item' + (label === 'In the bank' ? ' keep' : ''), meta);
        this.el('div', 'meta-label', item, label);
        this.el('div', 'meta-value', item, value);
      }

    }

    if (opts.rule) this.sectorRule(page, opts.rule);

    const body = this.el('div', 'page-body', page);
    const actions = this.el('div', 'actionbar', page);
    this.paintSaveTrouble();
    return { body, actions };
  }

  private pageKey = '';

  /**
   * Redrawing the screen somebody is on must not move it under them.
   *
   * Changing one setting rebuilds the page. The list used to jump back to the
   * top, the keyboard lost the button it was on, and the whole screen slid in
   * again as though a new one had opened.
   */
  private keepPlace(key: string): void {
    const same = key === this.pageKey;
    this.pageKey = key;
    this.screenRoot.classList.toggle('still', same);
    if (!same) return;
    const all = (): HTMLElement[] => [this.screenRoot, ...this.screenRoot.querySelectorAll<HTMLElement>('*')];
    const tag = (e: Element): string => e.tagName + '.' + (e.getAttribute('class') ?? '').split(' ')[0];
    const scrolled = all().filter((e) => e.scrollTop > 0).map((e) => [tag(e), e.scrollTop] as const);
    const controls = (): HTMLElement[] => [...this.screenRoot.querySelectorAll<HTMLElement>('button, input, select, [tabindex="0"]')];
    const focused = controls().indexOf(document.activeElement as HTMLElement);
    queueMicrotask(() => {
      const now = all();
      for (const [t, y] of scrolled) {
        const e = now.find((x) => tag(x) === t);
        if (e) e.scrollTop = y;
      }
      if (focused >= 0) controls()[focused]?.focus({ preventScroll: true });
    });
  }

  /**
   * The strip along the top of every screen.
   *
   * A timing monitor tells you what it is showing and whether it is showing it
   * now, before it shows you anything. The right-hand end reads the state of
   * the career, so the answer to "where am I in this game" is on every screen
   * rather than only on the hub.
   */
  private statusRail(page: HTMLElement, where: string): void {
    const rail = this.el('div', 'statusrail', page);
    const mark = this.el('div', 'statusrail-mark', rail);
    mark.innerHTML = 'F1<b>SIM</b>';

    if (where) {
      this.el('div', 'statusrail-sep s1', rail, '/');
      this.el('div', 'statusrail-where', rail, where);
    }

    this.el('div', 'statusrail-spacer', rail);

    const career = this.career;
    if (career) {
      this.el('div', 'statusrail-state', rail,
        TIER_CAR[career.tier].shortName +
        ' · Race ' + Math.min(career.round + 1, career.calendar.length) +
        ' of ' + career.calendar.length + (career.round > 0 ? ' · P' + career.championshipPosition : ''));
    }
  }

  /**
   * The sector rule: three segments in the slot the kerb rule used to hold.
   *
   * The difference is that these have widths. A circuit's segments are its
   * actual sector splits, so Monaco's rule and Spa's rule are different
   * shapes, and the proportions are the ones the timing panel will score in
   * during the session. Nothing here is drawn unless a real number set it.
   */
  private sectorRule(page: HTMLElement, rule: { parts: number[]; at?: number; best?: boolean }): void {
    const el = this.el('div', 'sectorrule', page);
    const total = rule.parts.reduce((a, b) => a + b, 0) || 1;
    for (const [i, part] of rule.parts.entries()) {
      if (part <= 0) continue;
      const seg = this.el('span', '', el);
      seg.style.flex = String(part / total);
      const at = rule.at ?? 0;
      if (i < at) seg.className = rule.best ? 'best' : 'done';
      else if (i === at) seg.className = 'live';
    }
  }

  /** The three sector proportions of a circuit, as the rule wants them. */
  private circuitRule(def: ReturnType<typeof getCircuit>, at = 0): { parts: number[]; at: number } {
    return {
      parts: [
        def.sector1EndS,
        def.sector2EndS - def.sector1EndS,
        def.lengthM - def.sector2EndS,
      ],
      at,
    };
  }

  /**
   * The timing row, the board it sits in, and the cut line across it.
   *
   * The implementations moved to `src/ui/TimingRow.ts` so the panel harness
   * can photograph the REAL row rather than a reproduction of it — see the
   * note at the head of that file. These stay as methods because every screen
   * in here calls them as ones, and a screen is not the place to be reminded
   * where a helper lives.
   */
  private trow(parent: HTMLElement, r: TimingRowSpec): HTMLElement {
    return timingRow(parent, r);
  }

  private board(parent: HTMLElement, cols: string[]): HTMLElement {
    return timingBoard(parent, cols);
  }

  private cutLine(parent: HTMLElement, label: string, past = false): HTMLElement {
    return cutLine(parent, label, past);
  }

  /** Pushes everything added after it to the right-hand end of the action bar. */
  private spacer(actions: HTMLElement): void {
    this.el('div', 'actionbar-spacer', actions);
  }

  /**
   * A circuit as a card: its own surveyed outline, then the three numbers that
   * decide whether you want to drive it.
   *
   * The map is the point. Eleven cards reading "5.807 km · 53 laps" are eleven
   * rows of a table; eleven outlines are eleven circuits, and the figure-of-
   * eight is recognisable from across the room.
   */
  private circuitCard(
    parent: HTMLElement,
    def: ReturnType<typeof getCircuit>,
    opts: { selected?: boolean; onClick?: () => void; round?: number; index?: number } = {},
  ): HTMLElement {
    const card = this.el('div', 'circuit-card' + (opts.selected ? ' selected' : ''), parent);
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    if (opts.index !== undefined) card.style.setProperty('--i', String(opts.index));

    card.innerHTML =
      '<div class="cc-map">' +
      (opts.round !== undefined
        ? '<span class="cc-round">R' + String(opts.round).padStart(2, '0') + '</span>'
        : '') +
      '<span class="cc-code">' + escapeHtml(def.countryCode) + '</span>' +
      circuitSvg(def) +
      '</div>' +
      '<div class="cc-body">' +
      '<div class="cc-name">' + escapeHtml(def.name) + '</div>' +
      '<div class="cc-where">' + escapeHtml(def.city + ', ' + def.country) + '</div>' +
      '<div class="cc-strip">' +
      '<div class="cc-cell"><div class="cc-cell-label">Length</div>' +
      '<div class="cc-cell-value">' + (def.lengthM / 1000).toFixed(3) + ' km</div></div>' +
      '<div class="cc-cell"><div class="cc-cell-label">Laps</div>' +
      '<div class="cc-cell-value">' + def.raceLaps + '</div></div>' +
      '<div class="cc-cell"><div class="cc-cell-label">Real-life pole</div>' +
      '<div class="cc-cell-value record">' + formatLapTime(def.referencePoleTimeS) + '</div></div>' +
      '</div></div>';

    if (opts.onClick) {
      pressable(card, opts.onClick);
    }
    return card;
  }

  // =======================================================================
  // The front door
  // =======================================================================

  /**
   * WHAT SOMEBODY SEES WHEN THEY OPEN THIS FOR THE FIRST TIME.
   *
   * Three states, and every one of them was broken before:
   *
   *   NOBODY HAS EVER PLAYED HERE. The titles run, and then the game asks who
   *     is driving. It does not open on a menu that greets a stranger by a
   *     name it does not have, and it does not open on a form with a wordmark
   *     over it. This is the path that had no code at all: the game simply
   *     showed the menu, and the menu showed whatever name happened to be in
   *     the most recent career.
   *
   *   A DRIVER EXISTS AND HAS NOT SEEN THE TITLES. They run once, for them.
   *     The flag used to be one per browser, set in 2026 and never cleared, so
   *     every driver made afterwards on this machine was skipped past the one
   *     piece of cinema in the game — which is exactly what happened, and why
   *     the person who commissioned it had never seen it.
   *
   *   A DRIVER EXISTS AND HAS SEEN THEM. Straight to the menu.
   *
   * `?intro=0` suppresses the sequence, for a harness booting the MENU rather
   * than a session. `?fresh=1` clears the whole front end, which is how the
   * first-run path is tested without hand-emptying storage.
   */
  private openFrontDoor(): void {
    const q = new URLSearchParams(window.location.search);
    if (q.get('fresh') === '1') this.profiles.removeAll();

    const allowIntro = q.get('intro') !== '0';
    const profile = this.profiles.active;

    if (!profile) {
      // Nobody. Titles, then the one question the game has to ask.
      if (allowIntro) this.playIntro(() => this.showDriverCreate({ firstRun: true }));
      else this.showDriverCreate({ firstRun: true });
      return;
    }
    if (allowIntro && (!profile.introSeen || (OPENING_FILM && this.settings.filmSeen !== OPENING_FILM_CUT))) {
      this.playIntro(() => this.showMenu());
      return;
    }
    this.showMenu();
  }

  /**
   * Plays the opening sequence.
   *
   * The flag is written the moment it STARTS rather than when it ends, so a
   * player who skips it, closes the tab, or reloads mid-sequence is never shown
   * it a second time. Being made to sit through — or skip past — an opening
   * twice is the specific thing that makes people resent them.
   *
   * It is also replayable from the menu, from the drivers rack, and by URL,
   * because an opening that can only ever be seen once is an opening most of
   * the people it was made for will never see at all.
   */
  private playIntro(after: () => void, asked = false): void {
    this.settings.introSeen = true;
    if (OPENING_FILM) this.settings.filmSeen = OPENING_FILM_CUT;
    this.saves.saveSettings(this.settings);
    const active = this.profiles.active;
    if (active) this.profiles.noteIntroSeen(active.id);

    this.setScreen('intro');
    // The menu leaves a car stage of its own behind it, and two GL contexts for
    // two cars is one more than any browser should be asked for.
    this.disposeStage();
    this.screenRoot.innerHTML = '';

    const done = (): void => {
      this.intro = null;
      after();
    };
    const film = OPENING_FILM && !matchMedia('(prefers-reduced-motion: reduce)').matches
      && !new URLSearchParams(window.location.search).has('introslow');
    if (film) {
      this.audio.setInMenus(false);
      this.intro = new OpeningFilm({
        host: document.getElementById('app') as HTMLElement, src: import.meta.env.BASE_URL + OPENING_FILM,
        still: import.meta.env.BASE_URL + OPENING_FILM.replace(/\.\w+$/, '.webp'),
        volume: this.audio.silenced ? 0 : this.settings.masterVolume, asked,
        onDone: done, onFail: () => this.playTitles(done),
      });
      return;
    }
    this.playTitles(done);
  }

  /** The titles drawn by the game itself: where there is no film, or it cannot be played. */
  private playTitles(done: () => void): void {
    const f1 = REAL_ROSTER.tiers.F1.teams;
    const f3 = REAL_ROSTER.tiers.F3.teams;
    // The last car standing in the light is the one they are actually given.
    const rookie = f3[f3.length - 1];
    this.intro = new IntroSequence({
      host: document.getElementById('app') as HTMLElement,
      beats: openingBeats(
        { colour: rookie.colour, accent: rookie.accent, code: rookie.code },
        f1.map((t) => ({ colour: t.colour, accent: t.accent, code: t.code })),
      ),
      durationS: 16.5,
      // `?introslow=6` stretches the sequence so the screenshot harness can
      // catch a frame of it. See `IntroOptions.timeScale`.
      timeScale: Number(
        new URLSearchParams(window.location.search).get('introslow')) || 1,
      quality: this.renderer.menuQuality,
      // The rig behind the car in the rain is the player's own colours when
      // there is a player, and cold sodium when there is not — which is what a
      // first run looks like, because there is nobody to light it for yet.
      streaks: rigColours(this.profiles.active?.helmet ?? null),
      onDone: done,
    });
  }

  /**
   * The front page. See `src/ui/MainMenu.ts` for what it is and why.
   *
   * What stays here is what the shell owns: the car standing behind it, the
   * figures read out of the save, and where every button goes.
   */
  private showMenu(): void {
    this.setScreen('menu');
    const profile = this.profiles.active;
    const current = this.profiles.currentCareer();
    if (current) this.wakeCareer(current.id);
    // Everything here except Continue is a different game. With the career still
    // in hand, a quick race scored as its next round.
    const apart = (go: () => void) => (): void => { this.dropCareer(); go(); };
    const { body } = this.page({ where: 'Main Menu' });
    this.screenRoot.classList.add('frontdoor', 'is-menu');

    // The player's own colours, published to the screen. Everything lit on the
    // front end is lit in them; with no driver yet the hall stays unlit.
    applyIdentityColours(this.screenRoot, profile?.helmet ?? null);

    // WHICH CAR. With a career running it is the one in your garage; without
    // one it is the car a quick race puts you in. Either way it stands in a rig of light built from
    // the helmet the player designed.
    const showTeam = this.career ? getTeam(this.career.state.teamId) : getTeam(this.quickSeat.teamId);
    const showDriver = this.career ? DRIVERS.find((d) => d.teamId === showTeam.id) : this.quickSeat;

    const tiles: MenuTile[] = [];
    const story: MenuTile = {
      name: STORY_TITLE,
      figure: this.story.progress,
      description: 'A story in two seasons and sixteen races',
      lead: !current,
      onSelect: () => this.askFace(() => this.story.enter()),
    };
    // Whoever has nothing yet is offered the story first.
    if (!current) tiles.push(story);

    if (current) {
      tiles.push({
        name: 'Continue',
        figure: tierLabel(current.tier) + ' · Round ' + (current.round + 1),
        // Two careers on one driver: this opens the last one played, and the
        // other is on the Drivers page.
        description: tierLabel(current.tier) + ', ' + current.seasonYear + ', race ' + (current.round + 1)
          + (profile && profile.careers.length > 1 ? '. Switch career in Drivers' : ''),
        lead: true,
        onSelect: () => this.openCareer(current.id),
      });
    }
    tiles.push({
      name: current ? 'New Career' : 'Start Career',
      figure: 'F3 → F2 → F1',
      description: 'Sign for a junior team and race for a Formula 1 seat',
      onSelect: apart(() => this.showCareerCreate()),
    });
    if (current) tiles.push(story);
    // The second door into a career, and it is a tile rather than a link
    // because it is a mode and not a setting: you found the constructor, you
    // drive for it, and everything the factory builds reaches the car through
    // `TeamPerformance`. See `src/career/MyTeam.ts`.
    tiles.push({
      name: 'My Team',
      figure: '$150M',
      description: 'Own the outfit and drive for it. Twelfth on the grid, nothing built yet',
      onSelect: apart(() => this.showCareerCreate('myteam')),
    });
    tiles.push({
      name: 'Quick Race',
      figure: CIRCUITS.length + ' circuits',
      description: 'Any circuit, any session, straight to the grid',
      onSelect: apart(() => this.showSessionSelect(true)),
    });
    tiles.push({
      name: 'Driving School',
      figure: '10 steps',
      description: 'An empty track. Learn the corners, the battery and the pit stop',
      onSelect: () => this.startSchool(),
    });
    tiles.push({
      name: 'Paddock',
      figure: TEAMS.length + ' teams',
      description: 'Every team, every car and what it is good at',
      onSelect: apart(() => { this.paddockFromRace = false; this.showPaddock(); }),
    });

    buildMainMenu(body, {
      profile,
      standing: current
        ? tierLabel(current.tier) + ' · Race ' + (current.round + 1)
        : 'No career yet',
      onIdentity: () => this.showDrivers(),
      onSettings: () => this.showSettings(),
      tiles,
      links: [
        {
          label: profile ? 'Drivers' : 'Create a driver',
          icon: MENU_ICONS.drivers,
          onSelect: () => this.showDrivers(),
        },
        {
          label: 'Opening titles',
          icon: MENU_ICONS.film,
          onSelect: () => this.playIntro(() => this.showMenu(), true),
        },
        {
          label: 'Settings',
          icon: MENU_ICONS.gauge,
          onSelect: () => this.showSettings(),
        },
      ],
      version: VERSION,
      warning: this.profiles.isEphemeral
        ? 'This browser is blocking storage, so a driver and a career will not '
          + 'survive a reload. Everything else works normally.'
        : undefined,
      blurb: current
        ? {
          label: 'Career in progress',
          text: 'A full physics simulation, ' + CIRCUITS.length + ' surveyed circuits, '
            + 'and a ladder that starts in the slowest car on the grid.',
        }
        : {
          label: 'Formula 3 to Formula 1',
          text: 'Every number on every screen is one the car actually uses. '
            + 'Finish in the top two and you go up.',
        },
    });

    // THE CAR GOES INSIDE THE LAYOUT, not behind the viewport.
    //
    // Every other screen hangs the stage off the screen's own edges with a
    // percentage box, which is right where the car IS the screen. Here it is
    // one band of a composition that also has a title above it and four grid
    // slots below, and a viewport-relative box needed a media query per
    // breakpoint and still left the car floating in a hole on a tall phone.
    // Mounted into the hero element, the camera frames itself to whatever box
    // the layout gave it, at every aspect, with nothing to keep in step.
    const hero = body.querySelector('.mm-hero');
    if (hero instanceof HTMLElement) {
      this.mountStage('hero', {
        colour: showTeam.colour,
        accent: showTeam.accent,
        wing: showTeam.shortName,
        number: profile?.raceNumber ?? showDriver?.raceNumber,
        code: profile?.code ?? showDriver?.code,
      }, hero, { streaks: rigColours(profile?.helmet ?? null) });
      // The pool of light on the floor belongs to the screen behind the car,
      // and this is one of the two screens in the game that is a moment.
      this.screenRoot.classList.add('lit');
    }
  }

  /**
   * Opens a career by its save id, with the reasons a save can refuse.
   *
   * One funnel, because there are now three doors into a career — Continue, a
   * career listed under a driver on the rack, and switching to a driver who
   * has one — and three copies of the migration and error handling would be
   * three places for them to drift apart.
   */
  /**
   * Takes on a career, and tells the painter what its team's car looks like.
   *
   * THE LIVERY REGISTRATION IS THE POINT OF THIS EXISTING. A My Team save holds
   * its pattern family, trim colour, finish and mark, and `CarMesh` — which
   * knows a team only as two colours — looks the design up in a registry keyed
   * on that colour pair. So it has to be registered before any car is built,
   * and there are three places a career arrives from: created, loaded from the
   * menu, and rebuilt from a version-1 save. All three come through here, so
   * none of them can forget.
   */
  private adoptCareer(career: Career, id: string): void {
    this.career = career;
    this.careerId = id;
    career.state.player.face = this.profiles.active?.face;
    clearLiveryDesigns();
    const t = career.state.team;
    if (t) {
      registerLiveryDesign(t.colour, t.accent, coerceDesign({
        family: t.liveryFamily as never,
        trim: t.trim,
        finish: t.liveryFinish,
        mark: t.liveryMark,
      }));
    }
  }

  /**
   * Puts the career in memory down, and the paint with it.
   *
   * Switching driver, deleting a driver or abandoning a career leaves a My
   * Team livery registered against a colour pair that nobody on the grid owns
   * any more. `CarMesh` knows a team only as two colours, so the next career
   * that happens to share them would be painted in somebody else's design.
   *
   * The teams and drivers go back to the real ones too, or a quick race is run
   * with whatever three winters did to them.
   */
  private dropCareer(): void {
    this.career = null;
    clearLiveryDesigns();
    clearGrid();
  }

  /**
   * Takes up the career that Continue would open, so the menu shows its car.
   *
   * After a reload an owner was met by somebody else's car. A save that will not
   * open says so when Continue is pressed, not here.
   */
  private wakeCareer(id: string): void {
    if (this.career) return;
    try {
      const saved = this.profiles.loadCareer(id);
      if (saved.ok && !needsWorldRebuild(saved.state)) this.adoptCareer(new Career(saved.state), id);
    } catch {
      this.dropCareer();
    }
  }

  private openCareer(careerId: string): void {
    const result = this.profiles.loadCareer(careerId);
    if (!result.ok) {
      // The reason matters: a save from a newer build is a completely
      // different situation from a corrupt file, and telling somebody their
      // career is gone when it is merely from tomorrow's build is the worst
      // possible version of this message.
      void tell('This career will not open', loadFailureMessage(result));
      return;
    }
    // Said once, over the hub: a player who loses a race should know why.
    const lost = (): void => void tell('We went back to an earlier save',
      'The last save of this career was damaged. This is the newest copy that '
      + 'still works, so your last race may be missing.');
    if (needsWorldRebuild(result.state)) {
      // A career from before the ladder existed. The driver survives; the
      // three championships around them cannot be reconstructed, because the
      // save predates their existence. See SaveCodec's migration note.
      const rebuilt = Career.create({
        firstName: result.state.player.firstName,
        lastName: result.state.player.lastName,
        nationality: result.state.player.nationality,
        raceNumber: result.state.player.raceNumber,
        seed: result.state.seed,
      });
      rebuilt.state.player = result.state.player;
      rebuilt.state.narrative = result.state.narrative;
      rebuilt.state.history = result.state.history;
      rebuilt.syncPlayerIntoWorld();
      this.adoptCareer(rebuilt, careerId);
      void tell('Career rebuilt', 'This career was started before the Formula 3 and Formula 2 '
        + 'championships existed. Your driver has been carried over; the '
        + 'season around them has been rebuilt.');
    } else {
      let state = result.state;
      let recovered = result.recovered === true;
      try {
        this.adoptCareer(new Career(state), careerId);
        this.career?.decisions();
      } catch {
        // It parsed, and is still not a career anybody can play.
        const copy = this.profiles.loadBackup(careerId);
        if (!copy) {
          this.dropCareer();
          void tell('This career will not open', 'The save is damaged, and there is no earlier copy of it.');
          return;
        }
        state = copy;
        recovered = true;
        this.adoptCareer(new Career(state), careerId);
      }
      if (recovered) lost();
    }
    this.profiles.touchCareer(careerId);
    // The page was closed between the flag and whoever wanted a word about it.
    const race = this.career?.unspoken;
    if (race) this.afterRace(race); else this.showCareerHub();
  }

  // =======================================================================
  // Drivers
  // =======================================================================

  /**
   * The rack of drivers on this device.
   *
   * See `src/ui/DriversScreen.ts` for why "switch" and "delete" rather than
   * "sign out".
   */
  private showDrivers(): void {
    this.setScreen('drivers');
    const active = this.profiles.active;
    const { body, actions } = this.page({
      tab: 'Main Menu',
      where: 'Drivers',
      title: 'Drivers',
      sub: 'Who is playing, and everyone else who plays on this device.',
      back: () => this.showMenu(),
    });
    this.screenRoot.classList.add('frontdoor');
    applyIdentityColours(this.screenRoot, active?.helmet ?? null);

    buildDriversScreen(body, {
      drivers: this.profiles.list().map((p) => ({
        profile: p,
        record: this.profiles.record(p.id),
        active: p.id === active?.id,
      })),
      tierName: (t) => tierLabel(t),
      ephemeral: this.profiles.isEphemeral,
      onPlayAs: (id) => {
        this.profiles.setActive(id);
        // The career in memory belonged to the driver who is no longer
        // playing. Leaving it loaded is how one driver's championship ends up
        // on another driver's front page.
        this.dropCareer();
        this.forgetWeekend();
        this.showMenu();
      },
      onEdit: (id) => this.showDriverCreate({ editing: id }),
      onDelete: (id) => {
        const p = this.profiles.get(id);
        if (!p) return;
        const careers = p.careers.length;
        void ask('Delete ' + p.firstName + ' ' + p.lastName + '?',
          (careers > 0
            ? (careers === 1 ? 'Their career goes' : 'All ' + careers + ' of their careers go') + ' with them. '
            : '') + 'This cannot be undone.', 'Delete').then((ok) => {
          if (!ok) return;
          if (this.profiles.active?.id === id) {
            this.dropCareer();
            this.forgetWeekend();
          }
          this.profiles.remove(id);
          if (this.profiles.active) this.showDrivers();
          else this.showDriverCreate({ firstRun: true });
        });
      },
      onCreate: () => this.showDriverCreate({}),
      onOpenCareer: (profileId, careerId) => {
        if (profileId !== this.profiles.active?.id) {
          this.profiles.setActive(profileId);
          this.dropCareer();
          this.forgetWeekend();
        }
        this.openCareer(careerId);
      },
    });

    this.spacer(actions);
    this.button('New driver', actions, () => this.showDriverCreate({}), 'btn primary');
  }

  /**
   * Making a driver — the first screen of a first run, and the editor after.
   *
   * IT IS THE SIGNING SCREEN, not a second form that happens to ask the same
   * questions. `CareerCreate` already builds a driver you can see, in the
   * register the whole game sets names in, and having two screens that both
   * make a person would guarantee they drifted apart. What changes is the
   * frame around it: on a first run it says welcome and the button says "Start
   * driving"; from the rack it says edit and the button says "Save driver".
   */
  private showDriverCreate(opts: { firstRun?: boolean; editing?: string; back?: () => void }): void {
    this.setScreen('driver-create');
    const editing = opts.editing ? this.profiles.get(opts.editing) : null;
    const first = opts.firstRun === true;

    const { body, actions } = this.page({
      tab: first ? '' : 'Drivers',
      where: first ? 'Welcome' : 'Driver',
      title: editing ? 'Edit driver' : first ? 'Who is driving?' : 'New driver',
      sub: editing
        ? 'Your name, your country, your number and your helmet. Careers you have '
          + 'already run keep the name they were run under.'
        : first
          ? 'Your name goes on the timing tower and your helmet goes in the car. '
            + 'There is no account, and nothing leaves this device.'
          : 'Somebody else to play as, with their own helmet, record and careers.',
      back: first ? undefined : opts.back ?? (() => this.showDrivers()),
    });
    this.screenRoot.classList.add('frontdoor');
    applyIdentityColours(this.screenRoot, editing?.helmet ?? null);

    // The seat this driver would be offered, so the panel on the right is
    // about something real rather than empty. Read from the roster so the
    // screen and the career cannot disagree about which team it is.
    const f3 = REAL_ROSTER.tiers.F3;
    const startTeam = f3.teams[f3.teams.length - 1];

    const create = buildCareerCreate(body, {
      seat: {
        teamName: startTeam.name,
        tierName: TIER_CAR.F3.name,
        rounds: f3.calendar.length,
        colour: startTeam.colour,
        accent: startTeam.accent,
      },
      // No seat panel: this screen is making a person, not signing a contract.
      // The contract is `showCareerCreate`, and it is a different question.
      showSeat: false,
      initial: editing
        ? {
          firstName: editing.firstName,
          lastName: editing.lastName,
          nationality: editing.nationality,
          raceNumber: editing.raceNumber,
          helmet: editing.helmet,
          face: editing.face,
        }
        : undefined,
      // The room behind the interface is relit as the helmet is painted, which
      // is the whole argument for the accent being the player's colour: you
      // can watch the front end become yours while you are making it.
      onChange: (id) => applyIdentityColours(this.screenRoot, id.helmet),
      onSubmit: (id) => {
        if (editing) {
          this.profiles.update(editing.id, {
            firstName: id.firstName,
            lastName: id.lastName,
            nationality: id.nationality,
            raceNumber: id.raceNumber,
            helmet: id.helmet,
            face: id.face,
          });
          if (this.career && this.profiles.active?.id === editing.id) {
            this.career.state.player.face = id.face;
            this.career.setRaceNumber(id.raceNumber);
            this.saveCareer();
          }
          (opts.back ?? (() => this.showDrivers()))();
          return;
        }
        this.profiles.create(id);
        // A driver made on a machine that has already been shown the titles is
        // not made to watch them again.
        if (this.settings.introSeen) this.profiles.noteIntroSeen(this.profiles.active!.id);
        this.dropCareer();
        this.forgetWeekend();
        (opts.back ?? (() => this.showMenu()))();
      },
    });

    this.spacer(actions);
    this.button(editing ? 'Save driver' : first ? 'Continue' : 'Create driver',
      actions, () => create.submit(), 'btn primary');
  }
  /**
   * Signing on: the driver, and — in My Team — the driver before the team.
   *
   * ONE SCREEN, TWO CONTRACTS. `mode` decides whether the seat on the right is
   * the worst car in Formula 3 or an entry the player is about to found, and
   * whether "next" goes to the championship or to `showTeamCreate`. Splitting
   * it in two would mean two copies of the identity form, which is exactly how
   * the helmet on the timing tower and the helmet in the car used to disagree.
   */
  private showCareerCreate(mode: 'driver' | 'myteam' = 'driver'): void {
    this.setScreen('career-create');
    const owner = mode === 'myteam';
    const me = this.profiles.active;
    const { body, actions } = this.page({
      tab: 'Main Menu',
      where: owner ? 'My Team' : 'New Career',
      title: owner ? 'My Team' : 'New Career',
      sub: owner
        ? 'You are the owner and the lead driver. First, the driver.'
        : me
          ? 'One seat is open in Formula 3. It is the worst one on the grid, and it '
            + 'is yours if you want it. You are signing as ' + me.firstName + ' '
            + me.lastName + '. Change anything here and your driver changes with it.'
          : 'One seat is open in Formula 3. It is the worst one on the grid, '
            + 'and it is yours if you want it.',
      back: () => this.showMenu(),
      // The three tiers, as the three sectors of a career.
      rule: owner ? { parts: [1, 1, 1], at: 0 } : { parts: [9, 12, 11], at: 0 },
    });

    // The seat a rookie is actually offered: the weakest Formula 3 team, which
    // is exactly what `Career.create` hands them. Read from the roster rather
    // than named here, so the screen and the career cannot disagree about which
    // team is on the other end of the contract. An owner-driver is joining
    // Formula 1 as their own twelfth entry, so the grid they are measured
    // against — and the numbers already taken on it — is that one.
    const f3 = REAL_ROSTER.tiers.F3;
    const f1 = REAL_ROSTER.tiers.F1;
    const startTeam = f3.teams[f3.teams.length - 1];

    const create = buildCareerCreate(body, {
      seat: owner
        ? {
          teamName: 'Your own team',
          tierName: TIER_CAR.F1.name,
          rounds: f1.calendar.length,
          colour: 0x0f4d35,
          accent: 0xe0a72c,
          own: true,
        }
        : {
          teamName: startTeam.name,
          tierName: TIER_CAR.F3.name,
          rounds: f3.calendar.length,
          colour: startTeam.colour,
          accent: startTeam.accent,
        },
      // PREFILLED FROM THE DRIVER WHO IS PLAYING. A player who made a helmet
      // ten minutes ago and is now told to make one again has been asked the
      // same question twice, and the second answer is the one that ends up on
      // the timing tower — so the two used to be able to disagree.
      initial: me
        ? {
          firstName: me.firstName,
          lastName: me.lastName,
          nationality: me.nationality,
          raceNumber: me.raceNumber,
          helmet: me.helmet,
          face: me.face,
        }
        : undefined,
      onChange: (id) => applyIdentityColours(this.screenRoot, id.helmet),
      onSubmit: (id) => {
        // A career always belongs to a driver. Somebody who reached this screen
        // without one — an old deep link, a cleared profile index — gets one
        // made from what they just typed rather than an orphaned save.
        if (!this.profiles.active) this.profiles.create(id);
        else this.profiles.update(this.profiles.active.id, { face: id.face });
        // The team is founded on the next screen, and the career with it. The
        // driver has already been filed above, so an owner who backs out still
        // keeps the person they just made.
        if (owner) { this.showTeamCreate(id); return; }
        this.adoptCareer(Career.create({
          firstName: id.firstName,
          lastName: id.lastName,
          nationality: id.nationality,
          raceNumber: id.raceNumber,
          helmet: id.helmet,
          background: id.background,
        }), 'career-' + Date.now().toString(36));
        this.saveCareer();
        this.showWeekendChoice(() => this.talkFirst('opening', () => this.showCareerHub()));
      },
    });

    applyIdentityColours(this.screenRoot, me?.helmet ?? null);
    this.spacer(actions);
    this.button(owner ? 'Next: the team' : 'Take the seat', actions,
      () => create.submit(), 'btn primary');
  }

  /**
   * Founding the constructor: name, livery, engine and the second car.
   *
   * The whole screen is `src/ui/TeamCreate.ts`. What stays here is the page
   * chassis and the one button, exactly as with the driver's create screen —
   * and the disposal, because the screen owns a GL context of its own and
   * `page()` is the only place that knows a screen is being replaced.
   */
  private showTeamCreate(id: CreatedIdentity): void {
    this.setScreen('team-create');
    const seed = Math.floor(Date.now() % 2147483647);
    const { body, actions } = this.page({
      tab: 'My Team',
      where: 'My Team',
      title: 'Start your team',
      back: () => { if (!create.back()) this.showCareerCreate('myteam'); },
    });

    const create: TeamCreateHandle = buildTeamCreate(body, {
      seed,
      number: id.raceNumber,
      driverCode: id.lastName.slice(0, 3).toUpperCase(),
      driverName: id.firstName + ' ' + id.lastName,
      quality: this.renderer.menuQuality,
      actions,
      onSubmit: (team) => {
        const career = Career.createMyTeam({
          firstName: id.firstName,
          lastName: id.lastName,
          nationality: id.nationality,
          raceNumber: id.raceNumber,
          helmet: id.helmet,
          background: id.background,
          seed,
          team: {
            name: team.name,
            shortName: team.shortName,
            code: team.code,
            baseCountry: team.baseCountry,
            colour: team.colour,
            accent: team.accent,
            trim: team.design.trim,
            liveryFamily: team.design.family,
            liveryFinish: team.design.finish,
            liveryMark: team.design.mark,
          },
          teammate: team.teammate,
          powerUnitId: team.powerUnitId,
          rules: team.rules,
        });
        this.adoptCareer(career, 'career-' + Date.now().toString(36));
        this.saveCareer();
        this.showWeekendChoice(() => this.talkFirst('opening', () => this.showCareerHub()));
      },
    });
    this.paintShop = create;
  }

  /**
   * Where an owner runs the team: how fast the car is, what is being built, the
   * money, and one thing to do next. The screen itself is `src/ui/TeamHQ.ts`.
   */
  private showTeamHQ(tab?: HqTab): void {
    const career = this.career;
    const t = career?.myTeam;
    if (!career || !t) { this.showCareerHub(); return; }
    this.setScreen('team-hq');
    const bank = (): string => usd(career.myTeam?.cashUsd ?? 0);

    const { body, actions } = this.page({
      where: 'Team HQ',
      title: 'Team HQ',
      sub: t.name + ', ' + career.season.year,
      back: () => this.showCareerHub(),
      meta: [
        ['In the bank', bank()],
        ['Race', Math.min(career.round + 1, career.calendar.length)
          + ' of ' + career.calendar.length],
      ],
    });
    const cash = this.screenRoot.querySelector('.topbar-meta .meta-value');
    // `page()` lets go of it, as of any other screen's own picture.
    const factory = factoryView(career, this.renderer.menuQuality), voices = factoryVoices(this.people());
    this.paintShop = { dispose: () => { voices.stop(); factory.dispose(); } };

    mountTeamHQ(body, {
      career,
      tab,
      onChange: () => {
        this.saveCareer();
        if (cash) cash.textContent = bank();
      },
      onDriver: (id) => this.showPerson(id, () => this.showTeamHQ()),
      factory,
      voices,
      routes: {
        hq: () => this.showTeamHQ(),
        engine: () => this.showEngineDeal(),
        market: () => this.showDriverMarket(),
        prep: () => this.showPreparation(),
        hub: () => this.showCareerHub(),
      },
    });

    this.button('Paint shop', actions, () => this.showLiveryEditor(), 'btn ghost');
    this.button('Engine deal', actions, () => this.showEngineDeal(), 'btn ghost');
    this.button('Driver market', actions, () => this.showDriverMarket(), 'btn ghost');
    this.spacer(actions);
    this.button('Back to the hub', actions, () => this.showCareerHub(), 'btn tm-leave');
  }

  private saveFailed = false;

  /** Files the career, and says so on every screen if the device refused it. */
  private saveCareer(): void {
    if (!this.career) return;
    this.saveFailed = !this.profiles.saveCareer(this.careerId, this.career.state);
    this.paintSaveTrouble();
  }

  /** Gives the player their career as a file they can keep or move. */
  private exportCareer(careerId: string): void {
    // The one being played may be newer than anything the device agreed to keep.
    const live = this.career && careerId === this.careerId ? this.career.state : null;
    const text = live ? this.saves.exportSave(live) : this.profiles.exportCareer(careerId);
    if (!text) {
      void tell('This career will not open', 'There is nothing in it that can be put in a file.');
      return;
    }
    const s = JSON.parse(text) as { player?: { lastName?: string }; season?: { year?: number } };
    const name = (s.player?.lastName ?? 'career').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = 'f1sim-' + name + '-' + (s.season?.year ?? '') + '.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }

  /** Opens a career from a file, as a new career beside the ones already here. */
  private importCareer(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return;
      void file.text().then((text) => {
        const r = this.profiles.readCareerFile(text);
        if (!r.ok) {
          void tell('This file will not open', r.reason === 'from-the-future'
            ? loadFailureMessage(r) : 'It is not a career from this game, or it is damaged.');
          return;
        }
        try {
          this.adoptCareer(new Career(r.state), 'career-' + Date.now().toString(36));
          this.saveCareer();
          this.showCareerHub();
        } catch {
          this.dropCareer();
          this.showMenu();
          void tell('This file will not open', 'It is damaged.');
        }
      });
    });
    input.click();
  }

  /**
   * A strip across the top while the career only exists in memory. It offers the
   * one thing that still works: keeping the career as a file.
   */
  private paintSaveTrouble(): void {
    this.screenRoot.querySelector('.savetrouble')?.remove();
    if (!this.saveFailed || !this.career) return;
    const strip = document.createElement('div');
    strip.className = 'savetrouble';
    strip.setAttribute('role', 'alert');
    this.el('span', '', strip, 'Not saved. This browser is not letting the game store anything, '
      + 'so this career will be lost when you close the page.');
    this.button('Save it as a file', strip, () => this.exportCareer(this.careerId), 'btn');
    const page = this.screenRoot.querySelector('.page');
    if (page) page.insertBefore(strip, page.children[1] ?? null);
  }

  /**
   * Preparation between rounds.
   *
   * `Career.spendPrepSlot` has been implemented and documented and reachable
   * from nowhere. Every branch of it moves something the simulation reads — a
   * driver attribute the AI's own model uses, a department morale that decides
   * what an upgrade costs and whether it passes quality control, a fan rating
   * that decides commercial income — and none of it could be touched by
   * anybody playing.
   */
  private showPreparation(): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    this.setScreen('team-hq');
    const { body, actions } = this.page({
      tab: TIER_CAR[career.tier].shortName,
      where: 'Preparation',
      title: 'Your free days',
      back: () => this.showCareerHub(),
    });

    buildPreparation(body, { career, onChange: () => this.saveCareer() });

    this.spacer(actions);
    this.button('Back to the hub', actions, () => this.showCareerHub(), 'btn primary');
  }

  /** The five suppliers, by what each would do to this car's lap. */
  private showEngineDeal(): void {
    const career = this.career;
    if (!career?.myTeam) { this.showCareerHub(); return; }
    this.setScreen('team-hq');
    const { body, actions } = this.page({
      where: 'Engine deal',
      title: 'Engine deal',
      sub: 'Who builds the engine in your car. The better your reputation, the more of them will talk to you.',
      back: () => this.showTeamHQ(),
      meta: [['In the bank', usd(career.myTeam.cashUsd)]],
    });
    engineDeal(this.el('div', 'tm', body), {
      career,
      onChange: () => { this.saveCareer(); this.showEngineDeal(); },
    });
    this.spacer(actions);
    this.button('Back to the factory', actions, () => this.showTeamHQ(), 'btn');
  }

  // =======================================================================
  // Issue #77 — the driver, as the management screens see them
  // =======================================================================
  //
  // Three screens, all reading `src/career/DriverRatings.ts` and none of them
  // computing a rating of their own. Held on the shell rather than inside the
  // screens because the shell rebuilds a page from scratch on every change —
  // that is how a tab repaints — and a tab held inside the screen would snap
  // back to the first one every time anybody pressed anything. The settings
  // screen has carried `settingsTab` for exactly this reason since it existed.

  private detailTab: DetailTab = 'profile';
  /** Which championship the list of drivers is showing. Null until it is chosen. */
  private peopleTier: TierId | null = null;
  /** Whether this weekend's reveal has already been shown. See `afterRace`. */
  private ratingsShown = false;
  private marketSort: MarketSort = 'acclaim';
  private marketSelected: string | null = null;
  private marketPool: MarketPool = 'racing';
  private compareTo: string | null = null;

  /**
   * Driver Details — `reference/target/83.png` and `85.png`.
   *
   * One screen id, seven headings. `probe:smoke` tells screens apart by id and
   * heading, so every tab prints its own: a route that falls back to the first
   * tab has to fail.
   */
  private showDriverDetails(tab?: DetailTab): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    if (tab) this.detailTab = tab;
    this.setScreen('driver-details');

    const profile = this.detailTab === 'profile';
    const { body, actions } = this.page({
      tab: TIER_CAR[career.tier].shortName + ' · ' + career.season.year,
      where: 'Driver Details',
      title: profile ? career.displayName(career.state.playerDriverId)
        : DETAIL_TABS.find(([id]) => id === this.detailTab)?.[1] ?? 'Profile',
      sub: (profile ? '' : career.displayName(career.state.playerDriverId) + ' · ')
        + career.teamNameOf(career.state.teamId) + (profile ? ', ' + TIER_CAR[career.tier].shortName : ''),
      back: () => this.showCareerHub(),
    });

    buildDriverDetails(body, {
      career,
      tab: this.detailTab,
      compareTo: this.compareTo,
      onTab: (t) => this.showDriverDetails(t),
      onCompareTo: (id) => { this.compareTo = id; this.showDriverDetails('comparison'); },
      onPerson: (id) => this.showPerson(id, () => this.showDriverDetails()),
      onChange: () => this.saveCareer(),
    });

    this.button('Ratings', actions, () => this.showRatings(), 'btn ghost');
    this.button('Driver Market', actions, () => this.showDriverMarket(), 'btn ghost');
    this.spacer(actions);
    this.button('Back to the hub', actions, () => this.showCareerHub(), 'btn primary');
  }

  /** Everybody in the career. See `PeopleScreen.ts`. */
  private showPeople(tier?: TierId): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    this.peopleTier = tier ?? this.peopleTier ?? career.tier;
    this.setScreen('people');
    const { body, actions } = this.page({
      tab: TIER_CAR[career.tier].shortName + ' · ' + career.season.year,
      where: 'People',
      title: 'People',
      sub: 'Who you know, who you race, and how it stands between you.',
      back: () => this.showCareerHub(),
    });
    buildPeople(body, {
      career,
      tier: this.peopleTier,
      onTier: (t) => this.showPeople(t),
      onPerson: (id) => this.showPerson(id),
    });
    this.spacer(actions);
    this.button('Back to the hub', actions, () => this.showCareerHub(), 'btn primary');
  }

  /**
   * Anybody's page: a driver, a principal, or the player's own.
   *
   * `midRace` is for the results board, where the race is not in the save until
   * the player presses on: every way off the page then leads back to the board.
   */
  private showPerson(id: string, back: () => void = () => this.showPeople(), midRace = false): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    if (id === career.state.playerDriverId) { if (midRace) back(); else this.showDriverDetails('profile'); return; }
    const who = personTitle(career, id);
    if (!who) { back(); return; }
    this.setScreen('person');
    const { body, actions } = this.page({
      tab: TIER_CAR[career.tier].shortName + ' · ' + career.season.year,
      where: who.title,
      title: who.title,
      sub: who.sub,
      back,
    });
    buildPerson(body, {
      career,
      id,
      onPerson: (other) => this.showPerson(other, back, midRace),
      onChange: () => {
        this.saveCareer();
        this.showPerson(id, back, midRace);
      },
    });
    const beside = neighbours(career, id);
    if (beside) {
      this.button('Previous driver', actions, () => this.showPerson(beside.previous, back, midRace), 'btn ghost');
      this.button('Next driver', actions, () => this.showPerson(beside.next, back, midRace), 'btn ghost');
    }
    this.spacer(actions);
    if (midRace) this.button('Back to the results', actions, back, 'btn primary');
    else if (beside) {
      this.button('Compare with you', actions, () => {
        this.compareTo = id;
        this.showDriverDetails('comparison');
      }, 'btn primary');
    } else this.button('Back to people', actions, () => this.showPeople(), 'btn primary');
  }

  /**
   * The driver market — `reference/target/88.png`.
   *
   * ONE MARKET. `TeamHQ.driverMarket` used to be a second one, printing
   * `skill × 100` under a column headed "Pace"; see the note where it was.
   */
  private marketBack: () => void = () => this.showCareerHub();

  private showDriverMarket(): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    // Back goes to whichever page opened it.
    if (this.screen === 'career-hub') this.marketBack = () => this.showCareerHub();
    else if (this.screen === 'driver-details') this.marketBack = () => this.showDriverDetails();
    else if (this.screen === 'team-hq') this.marketBack = () => this.showTeamHQ();
    this.setScreen('driver-market');
    const { body, actions } = this.page({
      tab: career.myTeam?.name ?? TIER_CAR[career.tier].shortName,
      where: 'Driver Market',
      title: 'Driver Market',
      sub: career.myTeam
        ? 'Every driver in your championship, and whoever could drive your second car.'
        : 'Every driver in your championship, and what the paddock thinks they are worth.',
      back: () => this.marketBack(),
    });
    buildDriverMarket(body, {
      career,
      sort: this.marketSort,
      selected: this.marketSelected,
      pool: this.marketPool,
      onPool: (p) => { this.marketPool = p; this.marketSelected = null; this.showDriverMarket(); },
      onSort: (s) => { this.marketSort = s; this.showDriverMarket(); },
      onSelect: (id) => { this.marketSelected = id; this.showDriverMarket(); },
      onCompare: (id) => { this.compareTo = id; this.showDriverDetails('comparison'); },
      onPerson: (id) => this.showPerson(id, () => this.showDriverMarket()),
      onChange: () => {
        this.saveCareer();
        this.showDriverMarket();
      },
    });
    this.button('Driver Details', actions, () => this.showDriverDetails(), 'btn ghost');
    this.spacer(actions);
    this.button(career.myTeam ? 'Back to the factory' : 'Back to the hub', actions,
      () => (career.myTeam ? this.showTeamHQ() : this.showCareerHub()), career.myTeam ? 'btn' : 'btn primary');
  }

  /**
   * The ratings reveal — `reference/target/86.png`.
   *
   * A SET-PIECE, not a page: the same kind of thing as the podium, and shown
   * in the same place — after a round, on the way back to the hub. It is also
   * reachable from Driver Details on demand, and that is deliberate rather
   * than incidental: a screen whose only route is "finish a race" is a screen
   * `probe:smoke` cannot walk, and issues #13 and #38 are the record of what
   * happens to those.
   */
  private showRatings(then?: () => void): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    this.setScreen('ratings');
    const team = getTeam(career.state.teamId);
    const { body, actions } = this.page({
      tab: TIER_CAR[career.tier].shortName + ' · ' + career.season.year,
      where: 'Ratings',
      title: career.state.player.firstName + ' ' + career.state.player.lastName,
      sub: career.round > 0 || (career.lastRatingMove?.notes ?? []).length > 0
        ? 'What the last weekend did to you.' : 'How good you are before your first race.',
      back: then ?? (() => this.showDriverDetails()),
    });

    const reveal = career.ratingsReveal();
    buildRatingsReveal(body, {
      ...reveal,
      picture: driverPicture(playerHelmet(career.state), {
        suit: team.colour, accent: team.accent, number: career.state.player.raceNumber, pose: 'arms', face: career.state.player.face,
      }),
      colour: teamLight(team),
      notes: career.lastRatingMove?.notes ?? [],
    });

    // Marking it seen is what makes the NEXT reveal a delta. Done on the way
    // out rather than on the way in, so a player who opens it and leaves has
    // still seen it — and so the deltas on screen are the ones being read.
    this.spacer(actions);
    this.button('Advance', actions, () => {
      career.markRatingsRevealed();
      this.saveCareer();
      if (then) then(); else this.showDriverDetails();
    }, 'btn primary');
  }

  /**
   * The paint shop.
   *
   * NO CAP GAUGE ON THIS SCREEN. Paint is not a development cost, and putting a
   * money instrument on the one screen where nothing is spent would make it
   * decoration everywhere else.
   */
  private showLiveryEditor(): void {
    const career = this.career;
    const t = career?.myTeam;
    if (!career || !t) { this.showCareerHub(); return; }
    this.setScreen('team-hq');
    const { body, actions } = this.page({
      tab: t.name,
      where: 'Paint shop',
      title: 'Paint shop',
      sub: 'Six patterns, three colours, three finishes and a mark. '
        + 'The car on the left is the one that goes racing.',
      back: () => this.showTeamHQ(),
    });

    const editor: LiveryEditorHandle = buildLiveryEditor(body, {
      initial: {
        colour: t.colour,
        accent: t.accent,
        design: coerceDesign({
          family: t.liveryFamily as never,
          trim: t.trim,
          finish: t.liveryFinish,
          mark: t.liveryMark,
        }),
      },
      number: career.state.player.raceNumber,
      code: career.state.player.code,
      quality: this.renderer.menuQuality,
    });
    this.paintShop = editor;

    this.spacer(actions);
    this.button('Paint it', actions, () => {
      const choice = editor.choice();
      career.applyLivery({
        colour: choice.colour,
        accent: choice.accent,
        trim: choice.design.trim,
        family: choice.design.family,
        finish: choice.design.finish,
        mark: choice.design.mark,
      });
      registerLiveryDesign(choice.colour, choice.accent, choice.design);
      this.saveCareer();
      this.showTeamHQ();
    }, 'btn primary');
  }

  /** What people wrote after the last race, and what the player says before the next one. */
  private showPhone(): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    this.setScreen('career-hub');
    const { body, actions } = this.page({
      where: 'Career', title: 'Your phone', sub: '', back: () => this.showCareerHub(),
    });
    phonePage(body, career, () => this.saveCareer());
    this.el('div', 'actionbar-spacer', actions);
    this.button('Put it away', actions, () => this.showCareerHub(), 'btn primary');
  }

  private showCareerHub(): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }

    this.setScreen('career-hub');
    const s = career.state;
    const team = getTeam(s.teamId);
    const ts = s.season.tiers[s.tier];
    const standings = sortedStandings(ts);
    const mine = standings.find((e) => e.driverId === s.playerDriverId);
    const champPos = Math.max(1, career.championshipPosition);
    const round = Math.min(career.round + 1, career.calendar.length);

    const { body, actions } = this.page({
      tab: TIER_CAR[s.tier].shortName + ' · ' + s.season.year,
      where: 'Career',
      title: s.player.firstName + ' ' + s.player.lastName,
      sub: team.name + ' · ' + s.player.nationality,
      back: () => this.showMenu(),
      meta: [
        ['Round', round + ' / ' + career.calendar.length],
        ['Points', String(mine?.points ?? 0)],
      ],
      // The season, in three parts: rounds done, the round in hand, the rest.
      rule: {
        parts: [
          Math.max(0, career.round),
          career.seasonComplete ? 0 : 1,
          Math.max(0, career.calendar.length - career.round - 1),
        ],
        at: 1,
      },
    });

    // Your own car, in your own garage, across the top of the page.
    const bay = this.el('div', 'garagebay', body);
    const bayInfo = this.el('div', 'garagebay-info', bay);
    const plate = this.el('div', 'nameplate', bayInfo);
    plate.style.setProperty('--team', hexColour(team.colour));
    plate.innerHTML =
      '<span class="nameplate-rank">' + s.player.raceNumber + '</span>' +
      '<span class="nameplate-name">' + escapeHtml(team.name) + '</span>';
    // In Formula 1 the engine is a supply deal worth naming. In the junior
    // formulae everybody has the same one.
    this.el('div', 'garagebay-line', bayInfo,
      s.tier === 'F1' ? team.engine + ' engine' : 'Every car in ' + TIER_CAR[s.tier].shortName + ' is the same');
    this.mountStage('panel', {
      colour: team.colour,
      accent: team.accent,
      wing: team.shortName,
      number: s.player.raceNumber,
      code: s.player.code,
    }, bay);

    // What is next, and what is wanted from it: the first thing on the page.
    const circuit = getCircuit(career.currentCircuitId);
    const resumable = this.resumableWeekend();
    if (!career.seasonComplete) {
      const top = this.el('div', 'hub-top', body);
      const left = this.el('div', 'hub-next', top);
      const head = this.el('div', 'section-title', left, 'Round ' + round + ' of ' + career.calendar.length);
      if (resumable) {
        const next = (s.weekendInProgress?.sessions[resumable.index] as SessionConfig | undefined)?.name;
        this.el('span', 'section-count', head, (next ?? 'The next session') + ' is next');
        if (resumable.running) this.el('div', 'notice', left, this.leftWords(resumable));
      }
      const card = this.el('div', 'round-card', left);
      this.el('div', 'round-map', card).innerHTML = circuitSvg(circuit);
      const text = this.el('div', 'round-text', card);
      this.el('div', 'round-name', text, circuit.name);
      this.el('div', 'round-official', text, circuit.city + ', ' + circuit.country);
      const facts = this.el('div', 'round-facts', text);
      const fact = (label: string, value: string) => {
        const f = this.el('div', 'round-fact', facts);
        this.el('div', 'cc-cell-label', f, label);
        this.el('div', 'cc-cell-value', f, value);
      };
      fact('Lap', (circuit.lengthM / 1000).toFixed(3) + ' km');
      fact('Corners', String(circuit.turns));
      // It is a Formula 1 time, and nobody in Formula 3 will ever see it.
      if (career.tier === 'F1') fact('Real-life pole', formatLapTime(circuit.referencePoleTimeS));
      fact('Chance of rain', Math.round(circuit.rainChance * 100) + '%');
      if (career.gridDrop) fact('New engine', 'Start ' + career.gridDrop + ' places lower');
      if (career.sprintToCome) fact('Races', 'Sprint and ' + (career.tier === 'F1' ? 'Grand Prix' : 'feature race'));

      const right = this.el('div', 'hub-want', top);
      this.el('div', 'section-title', right, career.myTeam ? 'Your targets' : 'What the team wants');
      buildGoals(right, career.raceGoals());
      buildRival(right, career);
    }

    // Then anything waiting for an answer, and what has just happened.
    decisionList(body, career, {
      hq: () => this.showTeamHQ(),
      engine: () => this.showEngineDeal(),
      market: () => this.showDriverMarket(),
      prep: () => this.showPreparation(),
    });
    newsFeed(body, career, 6);
    phoneTile(body, career, () => this.showPhone());

    // --- Driver and team state -------------------------------------------
    const seasonHead = this.el('div', 'section-title', body, 'Season so far');
    this.el('span', 'section-count', seasonHead,
      career.round + ' of ' + career.calendar.length + ' run');
    const statGrid = this.el('div', 'stat-grid', body);
    let statIndex = 0;
    const stat = (
      name: string, value: string, meta = '',
      opts: { hero?: boolean; meter?: number; band?: string } = {},
    ) => {
      const c = this.el('div',
        'stat' + (opts.hero ? ' hero' : '') + (opts.band ? ' ' + opts.band : ''), statGrid);
      c.style.setProperty('--i', String(statIndex++));
      this.el('div', 'stat-label', c, name);
      this.el('div', 'stat-value', c, value);
      if (meta) this.el('div', 'stat-meta', c, meta);
      // A 0..100 figure gets a meter, because "62" means nothing without the
      // scale and "out of 100" printed six times is six wasted lines.
      if (opts.meter !== undefined) {
        const m = this.el('div', 'stat-meter', c);
        const fill = this.el('span', opts.band ?? '', m);
        fill.style.width = clamp(opts.meter, 0, 100) + '%';
      }
    };
    // Bands read the same way everywhere: green is healthy, yellow is a
    // warning, red is trouble.
    const band = (v: number, invert = false) => {
      const x = invert ? 100 - v : v;
      return x >= 60 ? 'good' : x >= 30 ? 'warn' : 'bad';
    };

    const leading = champPos === 1 && (mine?.points ?? 0) > 0;
    const points = mine?.points ?? 0, wins = mine?.wins ?? 0;
    const raced = career.round > 0 || points > 0;
    stat('Championship', raced ? 'P' + champPos : '—', !raced ? 'Nobody has raced yet'
      : points + (points === 1 ? ' point, ' : ' points, ') + (wins === 0 ? 'no wins' : wins === 1 ? 'one win' : wins + ' wins'),
      leading ? { hero: true } : { hero: true, band: champPos <= 3 ? 'good' : 'plain' });
    const n = s.narrative;
    // Moving up is the only figure that matters in a junior season, so it is
    // stated rather than left to be worked out from a table.
    if (s.tier !== 'F1') {
      const up = champPos <= 2;
      const second = standings[1]?.points ?? 0;
      const left = career.calendar.length - career.round;
      const short = Math.max(1, second - points);
      const over = career.seasonComplete;
      stat('Moving up', !raced ? 'Top two' : up ? (over ? 'You go up' : 'On course') : short + (short === 1 ? ' point away' : ' points away'),
        !raced ? 'go up at the end of the season' : up ? 'The top two go up at the end of the season'
          : over ? 'You finished that far from second place. The top two go up'
          : 'From second place, with ' + left + (left === 1 ? ' race' : ' races') + ' to go. The top two go up',
        { band: raced && up ? 'good' : 'plain' });
    }
    stat('Reputation', String(Math.round(n.reputation)), 'Better teams call above 60', { meter: n.reputation });
    stat('Fans', String(Math.round(n.fanRating)), 'They change what the press asks', { meter: n.fanRating });
    // Pressure is the one figure where high is bad. It is taken off consistency
    // in the car the physics actually builds.
    stat('Pressure', String(Math.round(n.pressure)), 'It makes you less consistent',
      { meter: n.pressure, band: band(n.pressure, true) });
    // An owner-driver has no contract to run down — they own the seat — so the
    // slot says what is actually true of them rather than printing the sentinel
    // the career stores to mean "never expires".
    if (career.myTeam) {
      stat('Contract', 'Owner',
        'You own ' + career.myTeam.shortName + ' and drive for it');
    } else {
      stat('Contract', s.contractYears + (s.contractYears === 1 ? ' year' : ' years'),
        nth(s.seasonsInTier + 1) + ' season in ' + TIER_CAR[s.tier].shortName);
    }

    // --- Form -------------------------------------------------------------
    // The rounds already run, as a timesheet. This is the most characteristic
    // data the career holds and it was previously thrown away — the hub knew
    // every finishing position of the season and printed none of them.
    if (ts.results.length > 0) {
      const formHead = this.el('div', 'section-title', body, 'Form');
      this.el('span', 'section-count', formHead, ts.results.length + (ts.results.length === 1 ? ' race' : ' races'));
      const b = this.board(body, ['Rnd', 'Circuit', 'Finish', 'Points', '']);
      b.classList.add('tboard-form');
      for (const [i, r] of ts.results.entries()) {
        const def = getCircuit(r.circuitId);
        const idx = r.order.indexOf(s.playerDriverId);
        const p = idx + 1;
        const dnf = r.retired.includes(s.playerDriverId);
        const pts = roundPoints(s.tier, r, s.playerDriverId);
        const short = r.sprint?.order.indexOf(s.playerDriverId) ?? -1;
        this.trow(b, {
          pos: String(r.round + 1),
          colour: hexColour(team.colour),
          code: def.countryCode,
          name: def.name,
          // Its points are in the column, so where they came from is on the row.
          note: short < 0 ? undefined
            : r.sprint?.retired.includes(s.playerDriverId) ? 'Out of the sprint' : nth(short + 1) + ' in the sprint',
          index: i,
          figs: [
            {
              text: dnf ? 'DNF' : 'P' + p,
              cls: dnf ? 'bad' : p === 1 ? 'best' : p <= 3 ? 'gain' : p <= 10 ? '' : 'dim',
            },
            { text: String(pts), cls: pts > 0 ? '' : 'none' },
          ],
          tag: r.fastestLapDriverId === s.playerDriverId
            ? { text: 'Fastest lap', cls: 'best' }
            : r.wetRace ? { text: 'Wet', cls: 'warn' } : undefined,
          state: !dnf && p === 1 ? 'best' : undefined,
        });
      }
    }

    // Honours: every championship the player has won, across every tier. Read
    // from the career's own history rather than from a separate titles list, so
    // it cannot disagree with what actually happened.
    const titles = s.history.filter(
      (h) => h.playerTier && h.championByTier[h.playerTier] === s.playerDriverId);
    if (titles.length > 0) {
      this.el('div', 'section-title', body, 'Honours');
      const t = this.el('div', 'stat-grid', body);
      for (const title of titles) {
        const c = this.el('div', 'stat hero', t);
        this.el('div', 'stat-label', c, String(title.year));
        this.el('div', 'stat-value', c,
          TIER_CAR[title.playerTier as keyof typeof TIER_CAR].shortName);
        this.el('div', 'stat-meta', c, "Drivers' Champion");
      }
    }

    // --- The end of the season -------------------------------------------
    if (career.seasonComplete) {
      if (career.myTeam) {
        this.button('Team HQ', actions, () => this.showTeamHQ(), 'btn ghost');
      }
      this.button('People', actions, () => this.showPeople(), 'btn ghost');
      this.button('Driver Details', actions, () => this.showDriverDetails('profile'), 'btn ghost');
      this.button('Driver Market', actions, () => this.showDriverMarket(), 'btn ghost');
      this.button('Standings', actions, () => this.showStandings(), 'btn ghost');
      this.spacer(actions);
      this.button('End Season', actions, () => this.talkFirst('closing', () => this.showOffers()), 'btn primary');
      return;
    }

    this.garageCard(body, circuit.id, () => this.showCareerHub());
    this.weekendLengthControls(body, circuit.id, () => this.showCareerHub());

    if (career.myTeam) {
      this.button('Team HQ', actions, () => this.showTeamHQ(), 'btn ghost');
    }
    this.button('People', actions, () => this.showPeople(), 'btn ghost');
    this.button('Driver Details', actions, () => this.showDriverDetails('profile'), 'btn ghost');
    this.button('Driver Market', actions, () => this.showDriverMarket(), 'btn ghost');
    this.button('Standings', actions, () => this.showStandings(), 'btn ghost');
    // Not in the middle of a weekend: the one being kept would be replaced by it.
    if (!resumable) {
      this.button('Practice Only', actions, () => {
        this.weekend = [this.sessionConfig('practice', 'Practice', circuit.id, 600, 0)];
        this.weekendIndex = 0;
        this.showBriefing(circuit.id);
      }, 'btn ghost');
    }
    const leftRace = resumable?.running?.laps ? resumable : null;
    const stuck = leftRace !== null && this.goesLeft(leftRace) === 0;
    if (leftRace) {
      if (!stuck) this.button('Finish the race', actions, () => this.finishLeftRace(), 'btn ghost');
    } else this.button('Simulate Race', actions, () => {
      // A grid already earned on track is the grid this race starts from.
      const kept = this.resumableWeekend() ? career.state.weekendInProgress?.qualifyingGrid : undefined;
      const result = career.simulatePlayerRound({ grid: (kept && this.decidedGrid(kept)) ?? undefined });
      this.forgetWeekend();
      career.recordPlayerRound(result);
      this.saveCareer();
      // The rostrum, then the press room, then whatever the paddock had to
      // say. Simulating a round used to jump from this button straight to a
      // narrative event, which is why a career player could run a whole
      // season without the podium screen ever being built once.
      this.showPodium(result, () => this.afterRace(result));
    }, 'btn ghost');
    this.spacer(actions);
    // With a weekend half done, going on with it is the button. Starting again
    // is there too, and says what it costs.
    // Once anything that counts has been driven, that is a restart like any other.
    const counts = resumable !== null && (resumable.running !== undefined
      || resumable.sessions.slice(0, resumable.index).some((x) => (x as SessionConfig).kind !== 'practice'));
    if (!resumable || !counts || this.goesLeft(resumable) > 0) {
      this.button(resumable ? 'Start Weekend Again' : 'Race Weekend', actions, () => {
        if (!resumable) { this.thursday(() => this.startWeekend(circuit.id)); return; }
        void ask('Start this weekend again?',
          'You are part-way through it. The sessions you have driven, and your place on the grid, will be lost.'
          + (career.season.tiers[career.tier].sprint ? ' The sprint is over, so its result stands.' : '')
          + (counts ? ' It uses one restart, and you have ' + this.goesLeft(resumable) + '.' : ''),
          'Start again').then((yes) => {
          if (!yes) return;
          if (counts) resumable.restarts = (resumable.restarts ?? 0) + 1;
          resumable.running = undefined;
          this.startWeekend(circuit.id);
        });
      }, resumable ? 'btn ghost' : 'btn primary');
    }
    if (stuck) this.button('Finish the race', actions, () => this.finishLeftRace(), 'btn primary');
    else if (resumable) this.button('Resume Weekend', actions, () => this.resumeWeekend(), 'btn primary');
  }

  private showStandings(): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    this.setScreen('standings');
    const done = career.round;
    const { body } = this.page({
      where: 'Championship',
      title: 'Championship',
      sub: career.season.year + ', ' + (done === 0 ? 'before the first race'
        : 'after ' + done + ' of ' + career.calendar.length + (career.calendar.length === 1 ? ' race' : ' races')),
      back: () => this.showCareerHub(),
    });
    buildStandings(body, { career, onDriver: (id) => this.showPerson(id, () => this.showStandings()) });
  }

  private showSessionSelect(quick: boolean): void {
    this.setScreen('session-select');
    const circuit = getCircuit(this.quickCircuitId);

    const { body } = this.page({
      tab: quick && !this.career ? 'Quick Race' : 'Race Weekend',
      key: 'session-select',
      where: circuit.name,
      title: circuit.name,
      sub: circuit.officialName + ' · ' + circuit.city + ', ' + circuit.country,
      back: () => (this.career ? this.showCareerHub() : this.showMenu()),
      meta: [
        ['Lap', (circuit.lengthM / 1000).toFixed(3) + ' km'],
        ['Real-life pole', formatLapTime(circuit.referencePoleTimeS)],
      ],
      // This circuit's own sector splits — so Monaco's rule and Spa's rule
      // are visibly different shapes.
      rule: this.circuitRule(circuit),
    });

    // Where on the left, what on the right, and everything that only changes the
    // details underneath.
    const pick = this.el('div', 'qr', body);
    const where = this.el('div', 'qr-where', pick);
    const what = this.el('div', 'qr-what', pick);
    // One globe for as long as the game is open: it turns from the last circuit to this one.
    const take = (id: string): void => { this.quickCircuitId = id; this.showSessionSelect(quick); };
    this.takeCircuit = take;
    const globe = this.globe ??= new TrackGlobe(CIRCUITS, (id) => this.takeCircuit?.(id));
    where.appendChild(globe.root);
    globe.show(circuit.id);
    const cards = this.el('div', 'grid-circuits', where);
    for (const [i, c] of CIRCUITS.entries()) {
      const card = this.circuitCard(cards, c, { selected: c.id === circuit.id, index: i, onClick: () => take(c.id) });
      card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') globe.point(c.id); });
      card.addEventListener('pointerleave', () => globe.point(''));
    }

    // The circuit itself, at the size it deserves: this is the decision the
    // screen is about, and the shape of the place tells you more about the
    // session ahead than any of the figures beside it.
    const hero = this.el('div', 'circuit-hero', what);
    const map = this.el('div', 'circuit-hero-map', hero);
    map.innerHTML = circuitSvg(circuit, { weight: 4.4 });
    const facts = this.el('div', 'circuit-hero-facts', hero);
    const fact = (label: string, value: string) => {
      const f = this.el('div', 'round-fact', facts);
      this.el('div', 'cc-cell-label', f, label);
      this.el('div', 'cc-cell-value', f, value);
    };
    fact('Grand Prix', circuit.raceLaps + ' laps');
    fact('Corners', String(circuit.turns));
    fact('Direction', circuit.clockwise ? 'Clockwise' : 'Anti-clockwise');
    const straights = straightsWithWings(circuit.id);
    if (this.career && this.career.tier !== 'F1') fact('DRS zones', String(circuit.drsZones.length));
    else fact('Wings open', straights === 0 ? 'Nowhere' : 'On ' + straights + ' straights');
    fact('Downforce', circuit.downforceDemand >= 0.66 ? 'High'
      : circuit.downforceDemand >= 0.4 ? 'Medium' : 'Low');
    fact('Rain risk', Math.round(circuit.rainChance * 100) + '%');

    // The sessions, as a board. A session has a length and a distance, and
    // those are the two figures you choose between — so they get columns
    // rather than being buried in a sentence on a card.
    const startShort = (): void => {
      this.resetQualifying();
      this.weekend = [this.sessionConfig('race', 'Short Race', circuit.id, 0, SHORT_RACE_LAPS)];
      this.weekendIndex = 0;
      void this.launchSession(circuit.id);
    };
    const raceMins = (laps: number) => weekendMinutes(
      [{ kind: 'race', name: '', durationS: 0, laps }], circuit.referencePoleTimeS);
    const go = this.el('div', 'race-now', hero);
    this.button('Race now', go, startShort).classList.add('primary');
    this.el('div', 'race-now-what', go, SHORT_RACE_LAPS + ' laps, about ' + raceMins(SHORT_RACE_LAPS) + ' minutes');
    this.el('div', 'section-title', what, 'Or choose a session');
    const sessions = this.board(what, ['', 'Session', 'Takes about', 'What it is', '']);
    sessions.classList.add('tboard-sessions');

    const mins = (s: number) => Math.round(s / 60) + ' min';
    const lapsOf = (n: number) => n + ' laps · ' + ((circuit.lengthM * n) / 1000).toFixed(0) + ' km';
    let sIndex = 0;

    const option = (
      name: string, runsFor: string, distance: string,
      make: () => SessionConfig[], tag?: { text: string; cls?: string },
    ) => {
      this.trow(sessions, {
        name,
        index: sIndex++,
        figs: [
          { text: runsFor, cls: 'dim' },
          { text: distance },
        ],
        tag,
        onClick: () => {
          this.resetQualifying();
          this.weekend = make();
          this.weekendIndex = 0;
          // The briefing, not the session. Picking a session is choosing what
          // to do; it is not the same act as being ready to drive, and the
          // grid slot, the weather and the tyres allocated are all things you
          // want to have seen BEFORE the lights.
          this.showBriefing(circuit.id);
        },
      });
    };

    // Lengths come from the weekend settings rather than the format's own
    // constants, so the figures in these columns are the figures the session
    // will actually run to. A row that says 22 min and then runs 18 is worse
    // than no figure at all.
    const opts = this.settings.weekend;
    const raceLaps = this.career
      ? championshipLaps(this.career.tier, circuit.raceLaps, opts) : raceLapsFor(circuit.raceLaps, opts);
    const quali = qualifyingPlan(this.career?.tier ?? 'F1', this.gridSize(), opts, circuit.referencePoleTimeS);
    const practice = practiceSegmentsFor(opts);
    const practiceS = practice[0]?.durationS ?? 600;
    const sprintLaps = Math.max(5, Math.round(circuit.raceLaps * 0.25));
    const qualTotal = quali.reduce((a, q) => a + q.durationS, 0);
    const whole = weekendPlan(this.career?.tier ?? 'F1', this.gridSize(), opts, circuit, this.career?.sprintToCome);

    // First, because it is what somebody opening the game for the first time
    // wants: one race they can finish in ten minutes. Every other row is a
    // session of a real weekend at a real weekend's length.
    option('Short Race', raceMins(SHORT_RACE_LAPS) + ' min', lapsOf(SHORT_RACE_LAPS),
      () => [this.sessionConfig('race', 'Short Race', circuit.id, 0, SHORT_RACE_LAPS)],
      { text: 'Start here', cls: 'go' });
    option('Free Practice', mins(practiceS), 'Drive as you like',
      () => [this.sessionConfig('practice', 'Free Practice', circuit.id, practiceS, 0)]);
    option('Qualifying', mins(qualTotal), quali.length > 1 ? 'Q1 · Q2 · Q3' : 'One session',
      () => quali.map((q) =>
        this.sessionConfig('qualifying', q.name, circuit.id, q.durationS, 0,
          { qualifyingPhase: q.phase, advancing: q.advancing })),
      quali.length > 1 ? { text: 'Knockout', cls: 'warn' } : undefined);
    // At a quarter of the distance the Grand Prix is a sprint: one row, not two the same.
    if (sprintLaps !== raceLaps) option('Sprint Race', raceMins(sprintLaps) + ' min', lapsOf(sprintLaps),
      () => [this.sessionConfig('race', 'Sprint', circuit.id, 0, sprintLaps)]);
    option('Grand Prix', raceMins(raceLaps) + ' min', lapsOf(raceLaps),
      () => [this.sessionConfig('race', 'Grand Prix', circuit.id, 0, raceLaps)],
      raceLaps === circuit.raceLaps
        ? { text: 'Full', cls: 'go' }
        : { text: Math.round((raceLaps / circuit.raceLaps) * 100) + '% length', cls: 'warn' });
    option('Full Weekend', weekendMinutes(whole, circuit.referencePoleTimeS) + ' min',
      whole.length + ' sessions', () => this.weekendSessions(circuit.id));

    // Under the board and not over it: picking what to drive is why anybody is
    // on this page, and on a laptop the sheet pushed the board off the screen.
    this.garageCard(this.el('div', 'qr-who', pick), circuit.id, () => this.showSessionSelect(quick));

    // How long all of the above is, and the way to change it. Directly under
    // the board it governs, so the columns visibly move when it changes.
    this.weekendLengthControls(body, circuit.id, () => this.showSessionSelect(quick));
  }

  /**
   * Who the player is in a quick race: a driver picked in the paddock or, until
   * they pick one, themselves, in the teal car from the film.
   */
  private get quickSeat(): Driver {
    const picked = DRIVERS.find((d) => d.id === this.settings.quickDriver);
    if (picked) return picked;
    const seat = getDriver(QUICK_SEAT), me = this.profiles.active;
    return me ? {
      ...seat, id: 'you', firstName: me.firstName, lastName: me.lastName, code: me.code,
      raceNumber: me.raceNumber, nationality: me.nationality,
    } : seat;
  }

  /** The twenty of a quick race, with the player in the seat they took. */
  private quickField(): Driver[] {
    const me = this.quickSeat;
    return DRIVERS.map((d) => (me.id === 'you' && d.id === QUICK_SEAT ? me : d));
  }

  /** The team whose car the player is driving. */
  private playerTeam(): Team {
    return getTeam(this.career ? this.career.state.teamId : this.quickSeat.teamId);
  }

  /**
   * The player's setup for a circuit, creating the engineers' baseline if there
   * is not one yet.
   *
   * A setup carried over from a different circuit is not a choice, it is a
   * leftover, so moving circuits starts again from that circuit's baseline. A
   * Monaco wing level at Monza is not something anyone meant to select.
   */
  private ensureSetup(circuitId: string): CarSetup {
    if (!this.playerSetup || this.playerSetupCircuitId !== circuitId) {
      this.playerSetup = defaultSetupFor(getCircuit(circuitId));
      this.playerSetupCircuitId = circuitId;
    }
    return this.playerSetup;
  }

  /**
   * The garage banner: what the car is currently set up to do, and the way in
   * to change it.
   *
   * This exists because the setup sheet was previously a secondary button in a
   * row at the very bottom of the session screen, below the whole circuit list
   * — off the bottom of a laptop screen, and something you had to go looking
   * for. A player who never found it never knew the car had a setup at all.
   *
   * Putting the resulting numbers on the way in fixes both halves of that: the
   * page is now unmissable, and the setup stops being a menu and becomes a
   * stated property of the car you are about to drive. The numbers come from
   * the same `applySetup` the physics runs, so this card is the first place the
   * chain from slider to car is visible.
   */
  private garageCard(
    parent: HTMLElement, circuitId: string, back: () => void,
  ): void {
    const circuit = getCircuit(circuitId);
    const setup = this.ensureSetup(circuitId);
    const s = setupSummary(this.playerTeam(), circuit, setup);

    if (!this.career) {
      const d = this.quickSeat, t = this.playerTeam();
      this.el('div', 'section-title', parent, 'Your driver');
      const who = this.el('div', 'garage-card', parent);
      who.style.setProperty('--team', hexColour(t.colour));
      const me = this.profiles.active, own = d.id === 'you';
      this.el('div', 'garage-face', who).appendChild(driverPicture((own && me?.helmet) || helmetForDriver(d.id), {
        suit: t.colour, accent: t.accent, crop: 'face', face: own ? me?.face : null,
      }));
      const words = this.el('div', 'garage-text', who);
      this.el('div', 'garage-headline', words, d.firstName + ' ' + d.lastName + ', ' + t.name);
      this.el('div', 'garage-detail', words, own
        ? 'You, in the number ' + d.raceNumber + ' car. You can also race as anybody on the grid.'
        : DRIVER_STORIES[d.id] ?? '');
      const acts = this.el('div', 'garage-action', who);
      if (!own && me) this.button('Race as yourself', acts, () => { this.takeQuickSeat(''); back(); });
      this.button('Change driver', acts, () => { this.paddockFromRace = true; this.showPaddock(); });
    }
    this.el('div', 'section-title', parent, 'Your car');
    const card = this.el('div', 'garage-card', parent);

    const text = this.el('div', 'garage-text', card);
    this.el('div', 'garage-headline', text, s.headline);
    this.el('div', 'garage-detail', text, s.detail);

    const action = this.el('div', 'garage-action', card);
    if (this.setupLocked()) {
      this.el('div', 'garage-detail', action, 'Locked since qualifying. Nobody may change their car now.');
    } else this.button('Car Setup', action, () => this.showSetup(circuitId, back));
  }

  /** From the first qualifying session on, every car races as it is (parc fermé). */
  private setupLocked(): boolean {
    // Going home between sessions does not open the garage again. A weekend that
    // is over does: its sessions stay in the list until the next one is made, and
    // locked the car for every race after the first.
    const going = this.weekendIndex < this.weekend.length;
    const kept = going ? null : this.resumableWeekend();
    const run = kept ? (kept.sessions as SessionConfig[]).slice(0, kept.index)
      : going ? this.weekend.slice(0, this.weekendIndex) : [];
    return run.some((c) => c.kind === 'qualifying');
  }

  /**
   * The car setup sheet, reachable before a session starts.
   *
   * Everything on it writes into `this.playerSetup`, which `launchSession` feeds
   * through `applySetup` into the player's car. Nothing is applied to a session
   * already in progress — a real setup change means going back to the garage,
   * and mutating the spec of a car mid-lap would invalidate the lap it is on.
   */
  /**
   * The tyre the player's race starts on, or null when this weekend's current
   * session is not a race.
   *
   * One expression, called by every screen that MENTIONS the grid tyre —
   * briefing, garage card, setup sheet — so that mentioning it cannot become
   * a second way of setting it. `plannedStrategy` falls back to the
   * strategist's recommendation, so this is right before the player has ever
   * opened the strategy page.
   */
  private raceStartCompound(circuitId: string): CompoundId | null {
    const config = this.weekend[this.weekendIndex];
    if (!config || config.kind !== 'race') return null;
    const circuit = getCircuit(circuitId);
    // No plan, so the tyre picked on the briefing is the tyre on the grid. The
    // engine's own roll of the dice put softs on a car every page called medium.
    if (this.oneSetRace(config, circuit)) {
      return DRY_COMPOUNDS.find((id) => id === this.playerCompound) ?? (this.softsLast(config, circuit) ? 'soft' : 'medium');
    }
    const plan = plannedStrategy(
      this.playerTeam(), this.playerDriverRecord(), circuit,
      config.laps || circuit.raceLaps,
      this.playerStrategyCircuitId === circuitId
        ? this.playerStrategy[this.playerDriverId()]
        : undefined,
    );
    return startingCompound(plan);
  }

  private showSetup(circuitId: string, back: () => void): void {
    const circuit = getCircuit(circuitId);
    const setup = this.ensureSetup(circuitId);

    this.setScreen('setup');
    const { body, actions } = this.page({
      tab: 'Garage · ' + circuit.name,
      where: 'Garage',
      rule: this.circuitRule(circuit),
      title: 'Car Setup',
      sub: 'Take a quick choice, or move a slider and watch what it does to the car.',
      back,
      meta: [
        ['Team', this.playerTeam().shortName],
        ['Downforce', circuit.downforceDemand >= 0.66 ? 'High'
          : circuit.downforceDemand >= 0.4 ? 'Medium' : 'Low'],
      ],
    });

    // For a race the grid tyre belongs to the strategy page and this sheet
    // states it. Asking a third time here is a third answer to one question.
    const raceStart = this.raceStartCompound(circuitId);

    buildSetupScreen(body, {
      setup,
      compound: raceStart ?? this.playerCompound ?? 'soft',
      team: this.playerTeam(),
      track: circuit,
      offerWets: circuit.rainChance > 0.08,
      compoundLocked: raceStart !== null && !this.oneSetRace(this.weekend[this.weekendIndex], circuit),
      // The sheet updates its own readouts as the sliders move; this only has
      // to remember the choice. Re-rendering the screen from here would destroy
      // the slider mid-drag.
      onChange: (setup, compound) => {
        this.playerSetup = setup;
        this.playerCompound = compound;
      },
    });

    this.button('Undo my changes', actions, () => {
      this.playerSetup = defaultSetupFor(circuit);
      this.playerCompound = null;
      this.showSetup(circuitId, back);
    }, 'btn ghost');
    this.spacer(actions);
    this.button('Done', actions, back, 'btn primary');
  }

  /**
   * The paddock: every team, its car and its drivers.
   *
   * Read-only outside a career. Inside one it also marks the player's current
   * team, which turns it into a way of sizing up the machinery you are actually
   * racing against rather than just a roster.
   */
  private showPaddock(teamId?: string): void {
    const race = this.paddockFromRace;
    this.setScreen('paddock');
    // No title and no prose: the car IS the title, and a paragraph laid over
    // a photograph of it would be the one thing on the screen asking to be
    // read instead of looked at. What the screen means is said by the
    // nameplate and by the bars, both of which are shorter than a sentence.
    const { body, actions } = this.page({
      tab: race ? 'Quick Race' : 'Main Menu',
      where: 'Paddock',
      back: () => (race ? this.showSessionSelect(true) : this.showMenu()),
    });
    body.classList.add('showcase-body');

    const stage = this.mountStage('full', { colour: this.playerTeam().colour, accent: this.playerTeam().accent, wing: this.playerTeam().shortName });

    const handle: PaddockHandle = buildPaddock(body, {
      driverId: this.quickSeat.id,
      teamId: teamId ?? this.quickSeat.teamId,
      onDriver: (id) => this.takeQuickSeat(id),
      onRead: (id) => this.showGridDriver(id),
      // The car already standing there is repainted, not rebuilt.
      onShow: (team) => {
        const drivers = DRIVERS.filter((d) => d.teamId === team.id).sort((a, b) => a.raceNumber - b.raceNumber);
        const on = drivers.find((d) => d.id === this.quickSeat.id) ?? drivers[0];
        stage?.setLivery({ colour: team.colour, accent: team.accent, number: on?.raceNumber, code: on?.code, wing: team.shortName });
      },
    });

    // Walking the field. The blades are anchored to the page rather than to
    // the scrolling body, so they stay under the thumb wherever the panels
    // have been scrolled to.
    const page = this.screenRoot.querySelector('.page') as HTMLElement;
    const blade = (dir: -1 | 1, label: string, d: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chev chev-' + (dir < 0 ? 'prev' : 'next');
      b.setAttribute('aria-label', label);
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="2.4" stroke-linecap="square"><path d="' + d + '"/></svg>';
      b.addEventListener('click', () => handle.step(dir));
      page.appendChild(b);
    };
    blade(-1, 'Previous team', 'M15 4 L7 12 L15 20');
    blade(1, 'Next team', 'M9 4 L17 12 L9 20');

    // Left and right walk the grid too, on a keyboard or a pad.
    this.nav.sideways = (step) => handle.step(step);

    // INTO THE BAY. `GarageScene` is drawn with a car-shaped hole in the
    // middle of it precisely so a real `CarStage` can stand in front of it,
    // and the paddock is the one screen in the game that already has a team
    // selected and a car built for it. Whichever team is on the stage is the
    // team whose garage this opens.
    this.button('Into the garage', actions,
      () => this.showGarage(handle.current().id), 'btn ghost');
    this.spacer(actions);
    this.button('Quick Race', actions, () => this.showSessionSelect(true), 'btn primary');
  }

  /** The paddock was opened from the quick race page, so Back goes there. */
  private paddockFromRace = false;

  private takeQuickSeat(id: string): void {
    this.settings.quickDriver = id;
    this.saves.saveSettings(this.settings);
    // The sheet was worked out for the other car.
    this.playerSetup = null;
    this.playerStrategy = {};
  }

  /**
   * One of the twenty invented drivers. Career people are `showPerson`.
   *
   * `results` is the way back to a results board the player opened this from.
   * The race is still on it, so nothing here may change whose car it was.
   */
  private showGridDriver(id: string, results?: () => void): void {
    const d = DRIVERS.find((x) => x.id === id);
    if (!d) { this.showPaddock(); return; }
    const mine = id === this.quickSeat.id;
    this.setScreen('grid-driver');
    const { body, actions } = this.page({
      tab: results ? 'Results' : 'Paddock',
      where: d.firstName + ' ' + d.lastName,
      title: d.firstName + ' ' + d.lastName,
      sub: getTeam(d.teamId).name,
      back: results ?? (() => this.showPaddock(d.teamId)),
    });
    buildDriverPage(body, { id, onDriver: (other) => this.showGridDriver(other, results) });
    // Down the pit lane, team by team.
    const all = PADDOCK_ORDER.flatMap((t) => DRIVERS.filter((x) => x.teamId === t.id));
    const at = all.findIndex((x) => x.id === id);
    const beside = (by: number): void => this.showGridDriver(all[(at + by + all.length) % all.length].id, results);
    this.button('Previous driver', actions, () => beside(-1), 'btn ghost');
    this.button('Next driver', actions, () => beside(1), 'btn ghost');
    this.spacer(actions);
    if (results) this.button('Back to the results', actions, results, 'btn primary');
    else if (mine) this.button('Quick Race', actions, () => this.showSessionSelect(true), 'btn primary');
    else {
      this.button('Race as ' + d.firstName, actions, () => {
        this.takeQuickSeat(id);
        this.showGridDriver(id);
      }, 'btn primary');
    }
  }

  /**
   * THE GARAGE BAY — issue #38.
   *
   * `src/ui/GarageScene.ts` was 236 lines that only `npm run shoot:people` had
   * ever executed: no import, no screen id and no button anywhere in this file.
   * It is the bay under the grandstand — shutter up, the team's colour across
   * the back wall, the principal standing where a principal stands and the
   * crew working behind him — and it was built with a deliberate CAR-SHAPED
   * HOLE so that the canonical `CarStage` could stand in it rather than a
   * second, flat, drifting drawing of the same car. That is what happens here.
   *
   * Reached from the paddock, for the team standing on the paddock's stage.
   * `probe:smoke` walks that route as a required screen.
   */
  private showGarage(teamId: string): void {
    this.setScreen('garage');
    const team = getTeam(teamId);
    const drivers = DRIVERS.filter((d) => d.teamId === team.id)
      .sort((a, b) => a.raceNumber - b.raceNumber);
    const { body, actions } = this.page({
      tab: 'Paddock',
      where: 'Garage',
      title: team.name,
      sub: 'The bay, the crew and the car that comes out of it.',
      back: () => this.showPaddock(),
    });

    const bay = buildGarage(body, {
      teamId: team.id,
      teamName: team.name,
      colour: team.colour,
      accent: team.accent,
    });
    // The hole in the middle of the drawing, as a positioned box. `.garage` is
    // already `position: relative`, so the stage's own `inset` rule lands
    // inside the bay rather than behind the page.
    const hole = this.el('div', 'garage-car', bay);
    this.mountStage('panel', {
      colour: team.colour,
      accent: team.accent,
      wing: team.shortName,
      number: drivers[0]?.raceNumber,
      code: drivers[0]?.code,
    }, hole);

    this.spacer(actions);
    // The way in to the stop. On the garage screen because that is where a crew
    // IS between stops — they are inside the bay, and they come over the wall
    // when their car is on its way in.
    this.button('Watch a pit stop', actions,
      () => this.showCrewChief(team.id), 'btn ghost');
    this.button('Back to the paddock', actions, () => this.showPaddock(), 'btn primary');
  }

  /**
   * SETTINGS — eight tabs, and everything the game holds is under one of them.
   *
   * See `src/ui/SettingsScreen.ts` for why a rail rather than a scroll. What
   * lives here is the wiring: which setting each control reads and writes, and
   * what has to happen live as well as be saved. Two rules run through all of
   * it:
   *
   *   EVERY CHANGE IS SAVED AT ONCE. No Apply, no Cancel.
   *   EVERY CHANGE THAT CAN BE APPLIED LIVE IS. A camera picked here moves the
   *     camera now; a difficulty picked here reaches the cars in the session
   *     that is already running. A setting that needs a restart to take effect
   *     is a setting the player will believe is broken.
   *
   * @param back where Back goes. Supplied when Settings was opened from the
   * pause menu, so a player changing an assist mid-session lands back in the
   * session rather than at the main menu with the race thrown away.
   */
  private showSettings(back?: () => void): void {
    this.settingsBack = back;
    this.drawSettings();
  }

  /**
   * Draws Settings again without forgetting where Back goes.
   *
   * A pad plugged in, a tier change or a trip to Controller setup used to redraw
   * it through `showSettings()`, which dropped the way back into a paused race.
   */
  private drawSettings(): void {
    const back = this.settingsBack;
    this.setScreen('settings');
    const { body, actions } = this.page({
      tab: back ? 'Session' : 'Main Menu',
      where: 'Settings',
      title: 'Settings',
      sub: 'Every change here is saved and applied the moment you make it.',
      back: () => (back ? back() : this.showMenu()),
    });
    this.screenRoot.classList.add('frontdoor');
    applyIdentityColours(this.screenRoot, this.profiles.active?.helmet ?? null);

    const save = () => this.saves.saveSettings(this.settings);
    const repaint = () => this.drawSettings();
    const s = this.settings;

    const tabs: SettingsTab[] = [
      {
        id: 'driving',
        label: 'Driving help',
        title: 'Driving help',
        note: 'Choose how much the car does for you. Start with a quick choice, then turn '
          + 'any single one on or off. You can change these in the middle of a race.',
        build: (panel, k) => {
          const now = resolveAids(s.aids, s.aidOverrides);
          const changed = Object.keys(s.aidOverrides).length > 0;
          k.choice(panel, {
            name: 'Quick choice',
            value: (changed ? 'own' : s.aids) as AidPresetId | 'own',
            options: [
              ...AID_PRESET_IDS.map((id) => ({
                id: id as AidPresetId | 'own', label: AID_PRESETS[id].label, note: AID_PRESETS[id].note,
              })),
              ...(changed ? [{
                id: 'own' as const, label: 'My own',
                note: 'Your own mix, set below. Pick Rookie, Racer or Pro to go back to one of ours.',
              }] : []),
            ],
            onChange: (id) => {
              if (id === 'own') return;
              s.aids = id;
              s.aidOverrides = {};
              this.applyAids();
              save(); repaint();
            },
          });
          const set = <K extends keyof DriverAids>(key: K, v: DriverAids[K]): void => {
            const own = { ...s.aidOverrides, [key]: v };
            if (aidPreset(s.aids).aids[key] === v) delete own[key];
            s.aidOverrides = own;
            this.applyAids();
            save(); repaint();
          };
          k.choice(panel, {
            name: 'Automatic braking',
            value: String(now.braking),
            options: [
              { id: '0', label: 'Off', note: 'You do all of the braking.' },
              { id: '1', label: 'Emergencies', note: 'The car brakes only when you have left it too late for the corner.' },
              { id: '2', label: 'Every corner', note: 'The car brakes for every corner. You steer and accelerate.' },
            ],
            onChange: (v) => set('braking', Number(v) as DriverAids['braking']),
          });
          k.choice(panel, {
            name: 'Automatic steering',
            value: String(now.steering),
            options: [
              { id: '0', label: 'Off', note: 'The wheels go exactly where you point them.' },
              { id: '1', label: 'Steady hands', note: 'You do all of the steering. The car stops you turning further than the tyres can use.' },
              { id: '2', label: 'Follows the road', note: 'The car follows most of each bend and you place it on the road.' },
            ],
            onChange: (v) => set('steering', Number(v) as DriverAids['steering']),
          });
          k.toggle(panel, {
            name: 'Automatic pit stops',
            note: now.pit
              ? 'Call the stop and the car does the rest: over to the pit lane, stopped in your box, and out again.'
              : 'You drive in, stop on your marks and pull away yourself. The speed limiter is still automatic.',
            value: now.pit,
            onChange: (v) => set('pit', v),
          });
          k.toggle(panel, {
            name: 'Hold the car at the start',
            note: 'Off, you can move before the lights go out, and that costs five seconds.',
            value: now.start,
            onChange: (v) => set('start', v),
          });
          k.choice(panel, {
            name: 'Traction control',
            value: String(now.traction),
            options: [
              { id: '0', label: 'Off', note: 'Too much throttle out of a slow corner spins the car.' },
              { id: '1', label: 'Light', note: 'A little wheelspin gets through.' },
              { id: '2', label: 'Full', note: 'The rear tyres never spin up.' },
            ],
            onChange: (v) => set('traction', Number(v) as DriverAids['traction']),
          });
          k.toggle(panel, {
            name: 'Anti-lock brakes',
            note: 'Stops the wheels locking when you brake hard, so the car still turns.',
            value: now.abs,
            onChange: (v) => set('abs', v),
          });
          k.toggle(panel, {
            name: 'Spin protection',
            note: 'Eases the throttle and steadies the car when the back starts to slide.',
            value: now.stability,
            onChange: (v) => set('stability', v),
          });
          // Keyboard steering feel — issue #46. This is a FEEL decision that
          // changes the car for every player on every device, so it is offered
          // rather than imposed: the default is the measured recommendation and
          // `Classic` is exactly what the game shipped with, one click away.
          // The notes are the presets' own, so the screen and the measurements
          // cannot drift apart.
          k.choice(panel, {
            name: 'Keyboard steering',
            value: s.steeringFeel as SteeringFeelId,
            options: STEERING_FEEL_IDS.map((id) => ({
              id, label: STEERING_FEELS[id].label, note: STEERING_FEELS[id].note,
            })),
            onChange: (id) => {
              s.steeringFeel = id;
              // Live, on the next frame, with no restart: the controller reads
              // its config every update and nothing caches these three numbers.
              applySteeringFeel(this.input.config, id);
              save(); repaint();
            },
          });
          k.toggle(panel, {
            name: 'Speed-sensitive steering',
            note: now.steering === 0
              ? 'Turns the wheels less the faster you go, so a tap at top speed is not a spin.'
              : 'Only used when automatic steering is off. Yours is already handling this.',
            value: s.speedSensitiveSteering,
            onChange: (v) => {
              s.speedSensitiveSteering = v;
              this.applyAids();
              save(); repaint();
            },
          });
          k.toggle(panel, {
            name: 'Manual gears',
            note: s.manualGears
              ? 'You change gear yourself, all the time.'
              : 'The car changes gear. A number key or a paddle still works, and it '
                + 'goes back to automatic a few seconds later.',
            value: s.manualGears,
            onChange: (v) => {
              s.manualGears = v;
              this.input.setOwnGears(v);
              save(); repaint();
            },
          });
          k.toggle(panel, {
            name: 'Open the wings yourself',
            note: s.manualWings
              ? 'Hold the wing button (Shift) on a straight, and let go before you brake. Open wings do not grip.'
              : 'A Formula 1 car opens both wings on the straights and shuts them for the corner by itself.',
            value: s.manualWings,
            onChange: (v) => {
              s.manualWings = v;
              this.applyAids();
              save(); repaint();
            },
          });
          k.toggle(panel, {
            name: 'Racing line',
            note: 'The optimal line on the track, coloured green to red by '
              + 'approach speed.',
            value: s.racingLine,
            onChange: (v) => {
              s.racingLine = v;
              this.renderer.setRacingLineVisible(v);
              save(); repaint();
            },
          });
          k.toggle(panel, {
            name: 'How near other cars are',
            note: 'An arc on the side a car is, with the metres to it, if you are in a slipstream, and if there is room to go by.',
            value: s.nearCars,
            onChange: (v) => { s.nearCars = v; save(); repaint(); },
          });
          k.toggle(panel, {
            name: 'Show before the race',
            note: 'The commentators welcome everybody, talk about the weather and the grid, and say why today matters. You can always skip it.',
            value: s.raceShow,
            onChange: (v) => { s.raceShow = v; save(); repaint(); },
          });
          k.toggle(panel, {
            name: 'Formation lap',
            note: 'One slow lap in grid order before the lights. You can skip it once it has begun.',
            value: s.formationLap,
            onChange: (v) => { s.formationLap = v; save(); repaint(); },
          });
          k.toggle(panel, {
            name: 'Ghost of your best lap',
            note: 'A glass car that drives your best lap at this circuit. In practice and qualifying. You cannot hit it.',
            value: s.ghostCar,
            onChange: (v) => { s.ghostCar = v; save(); repaint(); },
          });
        },
      },
      {
        id: 'opposition',
        label: 'Opposition',
        title: 'Opposition',
        note: 'How hard the other nineteen cars are to race. It is the setting '
          + 'that changes this game most.',
        build: (panel, k) => {
          k.toggle(panel, {
            name: 'Match my pace',
            note: 'The field speeds up or slows down to suit the laps you drive. It goes by lap times and never by '
              + 'position, so a place you win is yours.',
            value: s.matchPace,
            onChange: (v) => {
              s.matchPace = v;
              this.engine?.setMatchPace(v, s.aiDifficulty);
              save(); repaint();
            },
          });
          k.slider(panel, {
            name: 'Difficulty',
            note: (s.matchPace ? 'Where your laps have put it. Move it and it stays where you leave it. ' : '')
              + '0 is Beginner, 25 Easy, 50 Medium, 75 Hard, 100 Elite.',
            value: aiLevelOf(s.aiDifficulty),
            min: 0, max: 100, step: 5,
            onInput: (level) => {
              const mark = aiLevelMark(level);
              named.children[0].textContent = mark.label;
              named.children[1].textContent = mark.blurb;
            },
            onCommit: (level) => {
              if (level === aiLevelOf(s.aiDifficulty)) return;
              s.aiDifficulty = level;
              s.matchPace = false;
              this.engine?.setMatchPace(false, level);
              // Applied live as well as saved, so a player who changes it
              // mid-weekend sees it immediately instead of wondering whether
              // it took.
              for (const car of this.engine?.cars ?? []) car.ai?.setDifficulty(level);
              this.storyRun?.director?.setLevel(level);
              save(); repaint();
            },
          });
          const mark = aiLevelMark(s.aiDifficulty);
          const named = k.block(panel, { head: mark.label, line: mark.blurb });
          k.block(panel, {
            head: 'What it changes',
            line: 'The pace the field runs at, how hard they defend, and how often '
              + 'they make a mistake you can use.',
            note: 'It does not change your own car.',
          });
        },
      },
      {
        id: 'controls',
        label: 'Controls',
        title: 'Controls',
        note: 'The keys are listed here. A gamepad or a wheel can be set up button by button.',
        build: (panel, k) => {
          const pads = this.input.gamepads.list();
          k.block(panel, {
            head: pads.length === 0 ? 'No controller detected'
              : pads.length === 1 ? '1 device' : pads.length + ' devices',
            line: pads.length > 0 ? pads[0].id : 'Keyboard and touch',
            note: pads.length > 0
              ? 'Choose what every button does, set how far the sticks and pedals travel, '
                + 'and how much it shakes.'
              : 'Plug in a gamepad or a wheel and press any button on it: the browser only '
                + 'shows it to the game once it has been used. Keyboard and touch keep working.',
          });
          const row = k.el('div', 'drv-actions', panel);
          const open = k.button('btn primary', row, () => this.showControllerSetup());
          open.textContent = 'Controller setup';

          if (this.input.touchAvailable) {
            k.choice(panel, {
              name: 'Steering on a touchscreen',
              value: this.input.touchSteering,
              options: [
                { id: 'turn', label: 'Turn the phone', note: 'Hold it like a steering wheel. The brake is under your left thumb and the throttle under your right.' },
                { id: 'stick', label: 'Thumb stick', note: 'Slide your left thumb to steer. The throttle and the brake are both on the right.' },
              ],
              onChange: (v) => {
                void (async () => {
                  if (v !== 'turn') {
                    s.touchSteering = this.input.touchSteering = 'stick';
                    save();
                  } else if (!await this.allowTurning()) {
                    void tell('Turn the phone', 'Your phone said no, so the thumb stick steers. To change that, '
                      + 'close the browser, open the game again and choose this once more.');
                  }
                  repaint();
                })();
              },
            });
            if (this.input.touchSteering === 'turn' && !this.input.tiltEnabled) {
              k.el('div', 'opt-block-note', panel, this.input.tiltNeedsAsking
                ? 'Your phone will ask if the game may use its motion sensor.'
                : 'This device has not said how it is being held, so the thumb stick steers until it does.');
            }
          }

          k.el('div', 'set-panel-note', panel, 'Keyboard');
          const keys = k.el('div', 'opt-keys', panel);
          for (const [key, what] of KEYBOARD) {
            const r = k.el('div', 'opt-key', keys);
            k.el('kbd', '', r, key);
            k.el('span', '', r, what);
          }
          if (this.input.touchAvailable) {
            k.el('div', 'opt-block-note', panel,
              'On a touchscreen the pedals appear in the bottom corners once a session starts. '
              + 'Hold the brake once the car has stopped and it reverses.');
          }
        },
      },
      {
        id: 'camera',
        label: 'View',
        title: 'View',
        note: 'Where you sit, and how big the numbers are.',
        build: (panel, k) => {
          k.choice(panel, {
            name: 'Driving screen',
            value: s.cleanScreen ? 'clean' : 'full',
            options: [
              { id: 'clean', label: 'Clean', note: 'A rev dial, the cars around you and your lap. Tyres, damage and weather only when something is up. Phones keep their own.' },
              { id: 'full', label: 'Everything', note: 'Every box, all the time.' },
            ],
            onChange: (v) => { s.cleanScreen = v === 'clean'; this.hud.setClean(s.cleanScreen); save(); repaint(); },
          });
          k.choice(panel, {
            name: 'Size of the race display',
            value: String(s.hudScale),
            options: ([[0, 'Automatic', 'Follows the size of your screen.'], [0.85, 'Small', 'More of the road, less of the numbers.'],
              [1, 'Normal', 'The size it was designed at.'], [1.3, 'Large', 'As much bigger as your screen has room for, up to 130%.'],
              [1.6, 'Largest', 'As much bigger as your screen has room for, up to 160%.']] as const)
              .map(([n, label, note]) => ({ id: String(n), label, note })),
            onChange: (v) => { s.hudScale = Number(v); this.hud.setScale(s.hudScale); save(); repaint(); },
          });
          k.choice(panel, {
            name: 'Camera',
            value: s.cameraMode,
            options: CAMERA_MODES.map((m) => ({ id: m as string, label: CAMERA_LABELS[m] })),
            onChange: (mode) => {
              s.cameraMode = mode;
              this.renderer.director.setMode(mode as CameraMode);
              save(); repaint();
            },
          });
        },
      },
      {
        id: 'comfort',
        label: 'Comfort',
        title: 'Comfort',
        note: 'Turn down whatever makes you uncomfortable. If this device is set to reduce '
          + 'motion, these start low.',
        build: (panel, k) => {
          const set = (change: Partial<ComfortLevels>, keep: boolean): void => {
            Object.assign(this.comfort, change);
            this.renderer.setComfort(this.comfort);
            applySafeColours(this.comfort.safeColours);
            if (keep) saveComfort(this.comfort);
          };
          k.slider(panel, {
            name: 'Camera shake', note: 'Over kerbs, lock-ups and contact.',
            value: Math.round(this.comfort.shake * 100), min: 0, max: 100, step: 10,
            onInput: (v) => set({ shake: v / 100 }, false),
            onCommit: (v) => set({ shake: v / 100 }, true),
          });
          k.slider(panel, {
            name: 'Motion blur', note: 'Smears the road and the cars as they rush past.',
            value: Math.round(this.comfort.blur * 100), min: 0, max: 100, step: 10,
            onInput: (v) => set({ blur: v / 100 }, false),
            onCommit: (v) => set({ blur: v / 100 }, true),
          });
          k.slider(panel, {
            name: 'Field of view', note: 'Wider shows more to each side and feels faster. Trackside cameras keep their own lens.',
            value: this.comfort.fov, min: FOV_RANGE.min, max: FOV_RANGE.max, step: 2,
            format: (v) => (v === 0 ? '0' : `${v > 0 ? '+' : ''}${v}°`),
            onInput: (v) => set({ fov: v }, false),
            onCommit: (v) => set({ fov: v }, true),
          });
          k.toggle(panel, {
            name: 'Reduce flashing',
            note: 'Holds the full-screen flashes at the start and in crashes down to a glow.',
            value: this.comfort.softFlashes,
            onChange: (v) => { set({ softFlashes: v }, true); repaint(); },
          });
          k.toggle(panel, {
            name: 'Colour-blind colours',
            note: 'Blue for good and orange for bad instead of green and red: the driving line, the timing screens and the car. '
              + 'Flags also differ by shape.',
            value: this.comfort.safeColours,
            onChange: (v) => { set({ safeColours: v }, true); repaint(); },
          });
        },
      },
      {
        id: 'audio',
        label: 'Audio',
        title: 'Audio',
        note: 'How loud each part of the game is. The M key turns all of it off, and on again, '
          + 'on any screen.',
        build: (panel, k) => {
          k.slider(panel, {
            name: 'Master volume',
            note: 'Everything at once. Zero is silence.',
            value: Math.round(s.masterVolume * 100),
            min: 0, max: 100, step: 5,
            onInput: (v) => {
              // Live while the thumb moves, because a volume you cannot hear
              // while you set it is a volume you cannot set.
              this.audio.setVolume(v / 100);
              this.audio.setEnabled(v > 0);
            },
            onCommit: (v) => {
              s.masterVolume = v / 100;
              this.audio.setVolume(s.masterVolume);
              this.audio.setEnabled(s.masterVolume > 0);
              if (s.masterVolume > 0) this.audio.playUiClick();
              save();
            },
          });
          for (const row of MIX_ROWS) {
            k.slider(panel, {
              name: row.name, note: row.note,
              value: Math.round(this.mix[row.id] * 100),
              min: 0, max: 100, step: 5,
              onInput: (v) => { this.mix[row.id] = v / 100; this.audio.setMix(this.mix); },
              // Heard as it is set down, or there is nothing to set it by.
              onCommit: (v) => {
                this.mix[row.id] = v / 100;
                this.audio.setMix(this.mix);
                this.audio.playSample(row.id);
                saveMix(this.mix);
              },
            });
          }
          // Who talks. How loud they are is above.
          const voice = (v: Partial<VoiceSettings>): void => {
            s.voices = { ...s.voices, ...v };
            this.voices.set(s.voices);
            if (s.masterVolume > 0) this.audio.playUiClick();
            save(); repaint();
          };
          k.toggle(panel, {
            name: 'Team radio out loud',
            note: 'Your engineer, Owen, talks to you while you drive. The radio card shows the words either way.',
            value: s.voices.radio,
            onChange: (v) => voice({ radio: v }),
          });
          k.choice(panel, {
            name: 'Your voice on the radio',
            value: s.voices.driver,
            options: [
              { id: 'man' as const, label: 'A man', note: 'Your driver answers with a man’s voice.' },
              { id: 'woman' as const, label: 'A woman', note: 'Your driver answers with a woman’s voice.' },
              { id: 'off' as const, label: 'Silent', note: 'Your answers are on the card and nobody says them.' },
            ],
            onChange: (v) => voice({ driver: v }),
          });
          k.toggle(panel, {
            name: 'Commentary',
            note: 'Two people talk you through the race. They say less in qualifying, and nothing in practice.',
            value: s.voices.commentary,
            onChange: (v) => voice({ commentary: v }),
          });
          k.toggle(panel, {
            name: 'Commentary in writing',
            note: 'What they say, in one line at the top of the screen.',
            value: s.voices.captions,
            onChange: (v) => voice({ captions: v }),
          });
          const surname = this.career?.state.player.lastName ?? this.quickSeat.lastName;
          k.choice(panel, {
            name: 'What the commentators call you',
            value: s.voices.called,
            options: [
              {
                id: 'name' as const, label: surname,
                note: RaceVoices.knows(surname) ? 'They can say your name.'
                  : 'They have not learned to say this name yet, so they use your race number.',
              },
              { id: 'number' as const, label: 'Your number', note: 'They call you by the number on your car.' },
            ],
            onChange: (v) => voice({ called: v }),
          });
        },
      },
      {
        id: 'video',
        label: 'Video',
        title: 'Video',
        note: 'How good the picture looks against how smoothly it runs. If the game stutters, '
          + 'choose a lower quality.',
        // ISSUE #29. What was here offered `auto | low | high` and said a change
        // needed a new session. Both halves were wrong: two tiers cannot
        // describe a phone — `low` withheld the post chain, the shadow map, MSAA
        // and half the geometry as one indivisible decision, and every
        // touch-primary device got it — and three of the four are changeable
        // where you stand. Everything here goes through `Renderer.setGraphics`,
        // which returns what it could not apply, and this screen says so rather
        // than claiming a change that has not happened.
        build: (panel, k) => {
          if (canFillScreen()) {
            k.toggle(panel, {
              name: 'Full screen',
              note: 'Escape, or this switch, brings the window back.',
              value: fillsScreen(),
              onChange: () => { void toggleFullScreen().then(repaint); },
            });
          }
          const r = this.renderer;
          const f = r.features;
          // Pushes the whole preference state at the renderer. Idempotent, so
          // every control can call the same function.
          const push = () => {
            const applied = r.setGraphics(s.quality, s.graphics);
            save();
            this.pendingVideo = applied;
            repaint();
          };
          k.choice(panel, {
            name: 'Quality',
            value: s.quality,
            options: [
              {
                id: 'auto' as const, label: 'Auto',
                note: 'The game watches how smoothly it runs here and moves up or down by itself.',
              },
              {
                id: 'low' as const, label: 'Low',
                note: 'The plainest picture, with no shadows. For a device that is struggling.',
              },
              {
                id: 'medium' as const, label: 'Medium',
                note: 'Detailed cars and circuits, with glow and richer colour. No shadows from the sun.',
              },
              {
                id: 'high' as const, label: 'High',
                note: 'Everything: shadows, smooth edges, reflections and all of the weather.',
              },
            ],
            onChange: (v) => { s.quality = v as 'auto' | QualityTier; push(); },
          });

          // The switches. Each is `auto` — follow the quality above — or forced.
          const sw = (
            name: string, key: 'post' | 'shadows' | 'msaa', on: boolean, note: string,
          ) => {
            k.choice(panel, {
              name,
              value: s.graphics[key],
              options: [
                { id: 'auto' as const, label: 'Auto', note: note + ' Follows the quality above: ' + (on ? 'on' : 'off') + ' now.' },
                { id: 'on' as const, label: 'On', note },
                { id: 'off' as const, label: 'Off', note },
              ],
              onChange: (v) => { s.graphics[key] = v as GraphicsPref; push(); },
            });
          };
          sw('Glow and colour', 'post', f.post,
            'Bright lights glow, colours are richer and corners are darker.');
          sw('Shadows', 'shadows', f.shadows,
            'Shadows from the sun. They look good and cost the most speed.');
          sw('Smooth edges', 'msaa', f.msaa,
            'Takes the jagged steps off straight lines. Changes when the page is reloaded.');

          k.choice(panel, {
            name: 'Sharpness limit',
            value: s.graphics.resolution === 'auto' ? 'auto' : String(s.graphics.resolution),
            options: [
              {
                id: 'auto', label: 'Auto',
                note: 'As sharp as your screen. The game softens the picture by itself when it '
                  + 'runs slowly, and sharpens it again.',
              },
              ...RESOLUTION_CHOICES.map((v) => ({
                id: String(v),
                label: Math.round(v * 100) + '%',
                note: 'Never sharper than ' + Math.round(v * 100) + '% of your screen. Lower is '
                  + 'softer and runs faster.',
              })),
            ],
            onChange: (v) => {
              s.graphics.resolution = v === 'auto' ? 'auto' : Number(v);
              push();
            },
          });

          const pend = this.pendingVideo;
          k.block(panel, {
            head: 'Running now',
            line: TIER_LABEL[f.tier]
              + (f.adaptive ? ' quality, chosen by the game' : ' quality, chosen by you')
              + '. Glow ' + (f.post ? 'on' : 'off')
              + ', shadows ' + (f.shadows ? 'on' : 'off')
              + ', smooth edges ' + (f.msaa ? 'on' : 'off')
              + ', ' + Math.round(r.resolutionScale * 100) + '% sharpness',
            note: pend?.needsReload
              ? 'Smooth edges change when you reload the page. Everything else has changed already.'
              : pend?.needsNewSession
                ? 'Changed. The extra detail on the cars and the circuit comes with the next session.'
                : undefined,
          });
        },
      },
      {
        id: 'weekend',
        label: 'Weekend',
        title: 'Race weekend',
        note: 'How long a race weekend takes. You can change it at any time, and every career '
          + 'uses it.',
        build: (panel, k) => {
          const w = s.weekend;
          const c = getCircuit(this.career?.calendar[this.career.round] ?? this.quickCircuitId);
          k.choice(panel, {
            name: 'Race distance',
            value: w.raceDistance,
            // Counted off the real plan, like the line at the foot of the page: a
            // Formula 3 race is not half a Grand Prix and has no stop in it.
            options: RACE_DISTANCES.filter((d) => d.id !== 'custom').map((d) => {
              const { laps } = weekendPlan(this.career?.tier ?? 'F1', this.gridSize(),
                { ...w, raceDistance: d.id }, c, this.career?.sprintToCome).at(-1)!;
              return {
                id: d.id,
                label: d.label,
                note: laps + ' laps at ' + c.name + (carriesSecondCompoundRule(laps, c.raceLaps)
                  ? ', with a stop for tyres.' : ', with no stop for tyres.'),
              };
            }),
            onChange: (v) => { w.raceDistance = v; save(); repaint(); },
          });
          k.choice(panel, {
            name: 'Session length',
            value: w.sessionLength,
            options: SESSION_LENGTHS.map((l) => ({ id: l.id, label: l.label, note: l.blurb })),
            onChange: (v) => { w.sessionLength = v; save(); repaint(); },
          });
          k.choice(panel, {
            name: 'Practice sessions',
            value: String(w.practiceCount),
            options: [0, 1, 2, 3].map((n) => ({
              id: String(n),
              label: n === 0 ? 'None' : String(n),
              note: n === 0 ? 'Straight to qualifying.'
                : 'Time to learn the circuit and set the car up before it counts.',
            })),
            onChange: (v) => { w.practiceCount = Number(v); save(); repaint(); },
          });
          k.toggle(panel, {
            name: 'Run qualifying',
            note: w.runQualifying
              ? 'Your lap times decide where you start.'
              : 'The race starts from the championship order.',
            value: w.runQualifying,
            onChange: (v) => { w.runQualifying = v; save(); repaint(); },
          });
          k.block(panel, {
            head: 'A weekend at ' + c.name,
            line: this.weekendWords(c.id),
          });
        },
      },
      {
        id: 'device',
        label: 'This device',
        title: 'This device',
        note: 'Where the game keeps what you have done, and how to get rid of it.',
        build: (panel, k) => {
          const drivers = this.profiles.list();
          const careers = drivers.reduce((n, p) => n + p.careers.length, 0);
          k.block(panel, {
            head: 'Storage',
            line: this.profiles.isEphemeral
              ? 'Blocked by this browser'
              : drivers.length + (drivers.length === 1 ? ' driver' : ' drivers')
                + ', ' + careers + (careers === 1 ? ' career' : ' careers'),
            note: this.profiles.isEphemeral
              ? 'Private browsing or a storage policy is preventing writes, so '
                + 'nothing you do now will survive a reload. Everything else works.'
              : 'Everything is kept in this browser and nowhere else. There is no account.',
          });
          for (const p of drivers) {
            for (const c of p.careers) {
              const line = k.el('div', 'savefile', panel);
              k.el('span', '', line, p.firstName + ' ' + p.lastName + ', '
                + tierLabel(c.tier as 'F1') + ', ' + c.seasonYear);
              const keep = k.button('btn ghost', line, () => this.exportCareer(c.id));
              keep.textContent = 'Save as a file';
              keep.setAttribute('aria-label', 'Save the career of ' + p.firstName + ' ' + p.lastName
                + ', ' + c.seasonYear + ', as a file');
              const drop = k.button('btn ghost', line, () => {
                void ask('Delete this career?',
                  p.firstName + ' ' + p.lastName + ', ' + tierLabel(c.tier as 'F1') + ', ' + c.seasonYear
                  + '. The save and its backups are removed from this device for good.',
                  'Delete it').then((yes) => {
                  if (!yes) return;
                  this.profiles.removeCareer(c.id);
                  if (this.career && this.careerId === c.id) this.dropCareer();
                  this.showSettings(back);
                });
              });
              drop.textContent = 'Delete';
              // Not the one with a paused session behind this screen.
              drop.disabled = this.engine !== null && this.career !== null && this.careerId === c.id;
              drop.setAttribute('aria-label', 'Delete the career of ' + p.firstName + ' ' + p.lastName
                + ', ' + c.seasonYear);
            }
          }
          // Each of these leaves for another part of the game, and its way back is
          // the main menu. With a session paused behind this page that lost it.
          if (back && this.engine) {
            k.block(panel, {
              head: 'Drivers and career files',
              line: 'Finish or leave this session first. They are on this page when you open it '
                + 'from the main menu.',
            });
            return;
          }
          const row = k.el('div', 'drv-actions', panel);
          const load = k.button('btn', row, () => this.importCareer());
          load.textContent = 'Open a career file';
          const manage = k.button('btn', row, () => this.showDrivers());
          manage.textContent = 'Manage drivers';
          const titles = k.button('btn', row, () => this.playIntro(() => this.showSettings(back), true));
          titles.textContent = 'Play the opening titles';
          const wipe = k.button('btn danger', row, () => {
            void ask('Erase everything?',
              'Every driver and every career in this browser goes. This cannot be undone.',
              'Erase everything').then((yes) => {
              if (!yes) return;
              this.profiles.removeAll();
              this.dropCareer();
              this.forgetWeekend();
              this.showDriverCreate({ firstRun: true });
            });
          });
          wipe.textContent = 'Erase everything';

          k.block(panel, {
            head: 'Version',
            line: 'F1SIM ' + VERSION,
            note: 'No real team badge, sponsor artwork or driver likeness is used.',
          });
        },
      },
    ];

    buildSettingsScreen(body, {
      tabs,
      active: tabs.some((t) => t.id === this.settingsTab) ? this.settingsTab : 'driving',
      onTab: (id) => { this.settingsTab = id; repaint(); },
    });

    this.spacer(actions);
    this.button('Done', actions,
      () => (back ? back() : this.showMenu()),
      'btn primary');
  }
  /**
   * The controller setup and calibration page.
   *
   * Everything on it writes straight into `this.settings.gamepad`, which is the
   * same object `InputController` reads its profile out of every frame — so a
   * deadzone moved here changes the steering on the very next poll, with no
   * apply step and nothing to forget to press. The screen is persisted on every
   * change rather than on exit, because a controller configuration that is lost
   * when the tab is closed is worse than no configuration at all.
   */
  private showControllerSetup(): void {
    this.setScreen('controller');
    const { body, actions } = this.page({
      tab: 'Settings',
      where: 'Controller',
      title: 'Controller',
      sub: 'Choose what each button does, and how the steering feels. The bars move as you press.',
      back: () => this.drawSettings(),
    });

    this.controllerScreen = buildControllerScreen(body, {
      input: this.input,
      settings: this.settings.gamepad,
      onChange: () => this.saves.saveSettings(this.settings),
    });

    this.spacer(actions);
    this.button('Done', actions, () => this.drawSettings(), 'btn primary');
  }

  // =======================================================================
  // Sessions
  // =======================================================================

  private readonly ear: Listener = { x: 0, y: 0, z: 0, yaw: 0, onboard: false };

  /** The microphone is wherever the camera is. */
  private listener(): Listener {
    const { camera, mode } = this.renderer.director;
    this.ear.x = camera.position.x;
    this.ear.y = camera.position.y;
    this.ear.z = camera.position.z;
    // From where it looks and not from its Euler angles, which flip when a
    // camera pitches past the pole.
    const m = camera.matrixWorld.elements;
    this.ear.yaw = Math.atan2(m[8], m[10]);
    this.ear.onboard = isOnboardMode(mode) || mode === 'bumper';
    return this.ear;
  }

  private sessionConfig(
    kind: SessionKind, name: string, circuitId: string,
    durationS: number, laps: number,
    extra: Partial<SessionConfig> = {},
  ): SessionConfig {
    void circuitId;
    return {
      kind, name, durationS, laps,
      playerIndex: 0,
      standingStart: kind === 'race',
      // Everything that is not a race start begins in the garage and leaves
      // down the pit lane, which is how a real practice or qualifying session
      // works. Only a race or a sprint forms up on the grid.
      pitLaneStart: kind !== 'race',
      // The opposition's level, chosen in Settings. Applied at construction, so
      // it takes effect from the next session rather than mid-lap.
      aiDifficulty: this.settings.aiDifficulty,
      matchPace: this.settings.matchPace,
      conditions: this.career ? 'forecast' : this.settings.weekend.conditions,
      seed: (Math.random() * 0x7fffffff) | 0,
      ...extra,
    };
  }

  /** Every session of a weekend, by the rules of the championship being raced. */
  private weekendSessions(circuitId: string): SessionConfig[] {
    return weekendPlan(this.career?.tier ?? 'F1', this.gridSize(), this.settings.weekend, getCircuit(circuitId),
      this.career?.sprintToCome)
      .map((p) => this.sessionConfig(p.kind, p.name, circuitId, p.durationS, p.laps, {
        ...(p.phase ? { qualifyingPhase: p.phase, advancing: p.advancing } : {}),
        ...(p.sprint ? { sprint: p.sprint, mandatoryStop: false } : {}),
      }));
  }

  /** How many cars are entered, which decides who is knocked out of qualifying. */
  private gridSize(): number {
    return this.career ? this.career.grid().length : DRIVERS.length;
  }

  /** The weekend these settings make at a circuit, in one plain line. */
  private weekendWords(circuitId: string): string {
    const c = getCircuit(circuitId);
    return weekendLine(
      weekendPlan(this.career?.tier ?? 'F1', this.gridSize(), this.settings.weekend, c, this.career?.sprintToCome),
      c.referencePoleTimeS);
  }

  /** Quick, Medium or Full, as three cards. Everything finer is in Settings. */
  private weekendPresets(parent: HTMLElement, circuitId: string, onPick: () => void): void {
    const c = getCircuit(circuitId);
    const now = presetOf(this.settings.weekend);
    const row = this.el('div', 'wk-choices', parent);
    for (const p of WEEKEND_PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wk-choice' + (p === now ? ' on' : '');
      b.setAttribute('aria-pressed', String(p === now));
      this.el('span', 'wk-name', b, p.name);
      // Read off the real plan: a Formula 3 weekend has no Q2 to promise.
      const plan = weekendPlan(this.career?.tier ?? 'F1', this.gridSize(),
        { ...this.settings.weekend, ...p.set }, c, this.career?.sprintToCome);
      const laps = plan[plan.length - 1].laps;
      this.el('span', 'wk-what', b, weekendContents(plan)
        + (carriesSecondCompoundRule(laps, c.raceLaps) ? ' You stop for tyres.' : ' No stop for tyres.'));
      this.el('span', 'wk-time', b,
        aboutTime(weekendMinutes(plan, c.referencePoleTimeS)) + ' at ' + c.name);
      b.addEventListener('click', () => {
        Object.assign(this.settings.weekend, p.set);
        this.saves.saveSettings(this.settings);
        onPick();
      });
      row.appendChild(b);
    }
  }

  /** Asked once, when a career starts. */
  private showWeekendChoice(then: () => void): void {
    const career = this.career;
    if (!career) { then(); return; }
    this.setScreen('career-create');
    const { body } = this.page({
      where: 'New career',
      title: 'How long should a race weekend be?',
      sub: 'You can change this before any race, and you can always skip a session.',
    });
    body.classList.add('wk-ask');
    this.weekendPresets(body, career.currentCircuitId, then);
  }

  /** Whether the detailed lengths are unfolded. Kept while the screen redraws. */
  private wkMoreOpen = false;

  /**
   * The weekend-length controls.
   *
   * On the session screen rather than buried in Settings, because it is a
   * decision about the session you are about to start — "I have twenty minutes
   * tonight" is not a preference, it is the reason you are at this screen — and
   * because a player who cannot find it sits through a 57-lap Grand Prix they
   * did not want.
   */
  private weekendLengthControls(page: HTMLElement, circuitId: string, back: () => void): void {
    const c = getCircuit(circuitId);
    const opts = this.settings.weekend;
    const commit = () => {
      this.saves.saveSettings(this.settings);
      back();
    };

    this.el('div', 'section-title', page, 'Weekend length');
    this.weekendPresets(page, circuitId, back);
    // The chosen card already says it; only a mix of your own needs spelling out.
    if (!presetOf(opts)) this.el('div', 'wk-line', page, this.weekendWords(circuitId));

    // --- The sky ------------------------------------------------------------
    if (!this.career) {
      this.el('div', 'section-title', page, 'Conditions');
      const wg = this.el('div', 'card-grid', page);
      for (const w of [
        { id: 'forecast', label: 'Forecast', blurb: 'Whatever this circuit usually gets. It can change mid-race.' },
        { id: 'dry', label: 'Dry', blurb: 'Dry from lights to flag.' },
        { id: 'wet', label: 'Wet', blurb: 'Rain before the start and all race long. The grid is on wet tyres.' },
      ] as const) {
        const card = this.el('div', 'card' + (opts.conditions === w.id ? ' selected' : ''), wg);
        this.el('div', 'card-name', card, w.label);
        this.el('div', 'card-meta', card, w.blurb);
        pressable(card, () => { opts.conditions = w.id; commit(); });
      }
    }

    // Each part on its own, for whoever wants something the three do not offer.
    const more = document.createElement('details');
    more.className = 'wk-more';
    more.open = this.wkMoreOpen;
    more.addEventListener('toggle', () => { this.wkMoreOpen = more.open; });
    page.appendChild(more);
    const summary = document.createElement('summary');
    summary.textContent = 'Set each part yourself';
    more.appendChild(summary);
    const parent = more;

    // --- Race distance ----------------------------------------------------
    this.el('div', 'section-title', parent, 'Race');
    const dg = this.el('div', 'card-grid', parent);
    for (const d of RACE_DISTANCES) {
      const selected = opts.raceDistance === d.id;
      const card = this.el('div', 'card' + (selected ? ' selected' : ''), dg);
      this.el('div', 'card-name', card,
        d.id === 'custom' ? 'Your own' : weekendPlan(this.career?.tier ?? 'F1', this.gridSize(),
          { ...opts, raceDistance: d.id }, c).at(-1)!.laps + ' laps');
      this.el('div', 'card-meta', card, d.blurb);
      pressable(card, () => {
        opts.raceDistance = d.id;
        commit();
      });
    }

    if (opts.raceDistance === 'custom') {
      const field = this.el('div', 'field', parent);
      const label = document.createElement('label');
      label.textContent = 'Race laps (1–' + c.raceLaps + '+)';
      field.appendChild(label);
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = '200';
      input.value = String(opts.customLaps);
      // On 'change', not 'input': re-rendering the screen on every keystroke
      // destroys the field the player is typing into.
      input.addEventListener('change', () => {
        opts.customLaps = clamp(Number(input.value) || 1, 1, 200);
        commit();
      });
      field.appendChild(input);
    }

    // --- Practice and qualifying -----------------------------------------
    this.el('div', 'section-title', parent, 'Practice and qualifying');
    const lg = this.el('div', 'card-grid', parent);
    for (const l of SESSION_LENGTHS) {
      const selected = opts.sessionLength === l.id;
      const q = qualifyingPlan(this.career?.tier ?? 'F1', this.gridSize(),
        { ...opts, sessionLength: l.id }, c.referencePoleTimeS);
      const card = this.el('div', 'card' + (selected ? ' selected' : ''), lg);
      this.el('div', 'card-name', card, l.label);
      this.el('div', 'card-meta', card, l.blurb);
      this.el('div', 'card-stat', card,
        (q.length === 1 ? 'One qualifying session, ' : 'Q1, Q2 and Q3, from ')
          + Math.round(q[0].durationS / 60) + ' min');
      pressable(card, () => {
        opts.sessionLength = l.id;
        commit();
      });
    }

    const cg = this.el('div', 'card-grid', parent);
    for (const n of [0, 1, 2, 3]) {
      const selected = opts.practiceCount === n;
      const card = this.el('div', 'card' + (selected ? ' selected' : ''), cg);
      this.el('div', 'card-name', card, ['No practice', 'One practice', 'Two practices', 'Three practices'][n]);
      this.el('div', 'card-meta', card,
        n === 0 ? 'Straight to qualifying' : PRACTICE_SEGMENTS.slice(0, n).map((p) => p.name).join(', '));
      pressable(card, () => {
        opts.practiceCount = n;
        commit();
      });
    }

    const qg = this.el('div', 'card-grid', parent);
    for (const on of [true, false]) {
      const selected = opts.runQualifying === on;
      const card = this.el('div', 'card' + (selected ? ' selected' : ''), qg);
      this.el('div', 'card-name', card, on ? 'Run qualifying' : 'Skip qualifying');
      this.el('div', 'card-meta', card, on
        ? 'Your lap times decide where you start'
        : 'Start the race from the championship order');
      pressable(card, () => {
        opts.runQualifying = on;
        commit();
      });
    }
  }

  /**
   * Grid order built up across the qualifying segments.
   *
   * Index 0 is pole. Filled from the back as cars are knocked out, so by the
   * time Q3 finishes the whole grid is determined.
   */
  private qualifyingGrid: string[] = [];
  /**
   * Driver ids still in the qualifying fight.
   *
   * Kept so the results screen can say who advanced, and so a segment that
   * ends with nobody having set a lap still has a defined survivor set.
   */
  private qualifyingSurvivors: string[] = [];
  /**
   * Drivers who may take no further part in this qualifying session.
   *
   * Art. B4.3.2: a car that stops away from the pit lane and receives physical
   * assistance is out for the rest of the SESSION, and Q1/Q2/Q3 are three
   * periods of one session (Art. B2.4.2). So this accumulates across segments
   * and is only cleared by a new weekend.
   *
   * They are still entered and still classified. Being on this list costs a
   * driver the laps they would have set in the segments they miss and nothing
   * else — not the laps they have already set, and not their place in the
   * classification those laps earned.
   */
  private qualifyingBarred: string[] = [];

  /** Clears qualifying state at the start of a weekend. */
  private resetQualifying(): void {
    this.qualifyingGrid = [];
    this.qualifyingSurvivors = [];
    this.qualifyingBarred = [];
  }

  private startWeekend(circuitId: string): void {
    this.resetQualifying();
    this.weekend = this.weekendSessions(circuitId);
    this.weekendIndex = 0;
    this.rememberWeekend(circuitId);
    this.talkFirst('pre', () => this.showBriefing(circuitId));
  }

  // =======================================================================
  // A weekend that survives the tab being closed
  // =======================================================================

  /**
   * Writes the weekend in progress into the career, and saves.
   *
   * The session queue, how far through it we are, and the grid qualifying has
   * built so far all lived only as fields on this object. So a player who
   * qualified on Saturday and closed the tab lost the qualifying: the career
   * reopened at the hub with the round unrun and everything the game had told
   * them about that weekend gone. "The results, the saves, everything has to be
   * there. It has to be saved."
   *
   * Called at every point the weekend moves — started, a session finished, a
   * qualifying segment resolved — because the only save frequency that is
   * actually correct for something a browser tab can close at any moment is
   * "after every change".
   */
  private rememberWeekend(circuitId: string): void {
    const career = this.career;
    if (!career) return;
    const before = career.state.weekendInProgress?.round === career.round
      ? career.state.weekendInProgress : undefined;
    career.state.weekendInProgress = {
      circuitId,
      round: career.round,
      index: this.weekendIndex,
      sessions: this.weekend as unknown[],
      qualifyingGrid: [...this.qualifyingGrid],
      qualifyingSurvivors: [...this.qualifyingSurvivors],
      qualifyingBarred: [...this.qualifyingBarred],
      setup: this.playerSetupCircuitId === circuitId ? this.playerSetup : undefined,
      // They belong to the round, so starting the weekend again does not hand them back.
      restarts: before?.restarts ?? 0,
      running: before?.running?.index === this.weekendIndex ? before.running : undefined,
      jobs: before?.jobs,
    };
    this.saveCareer();
  }

  /** The weekend is over, or was abandoned. Nothing left to come back to. */
  private forgetWeekend(): void {
    const career = this.career;
    if (!career || !career.state.weekendInProgress) return;
    delete career.state.weekendInProgress;
    this.saveCareer();
  }

  /**
   * The weekend this career can be resumed into, if there is one.
   *
   * Guarded on the ROUND rather than only on existence: a weekend recorded
   * against round three is meaningless once round three has been scored and the
   * career has moved on, and resuming into it would run a round twice.
   */
  private resumableWeekend(): WeekendProgress | null {
    const career = this.career;
    const w = career?.state.weekendInProgress;
    if (!career || !w) return null;
    if (w.round !== career.round) return null;
    if (!Array.isArray(w.sessions) || w.sessions.length === 0) return null;
    if (w.index >= w.sessions.length) return null;
    if (!CIRCUITS.some((c) => c.id === w.circuitId)) return null;
    return w;
  }

  /** Puts a saved weekend back on screen where the player left it. */
  private resumeWeekend(): void {
    const career = this.career;
    const w = career?.state.weekendInProgress;
    if (!career || !w) { this.showCareerHub(); return; }
    this.loadWeekend(w);
    this.showBriefing(w.circuitId);
  }

  private loadWeekend(w: WeekendProgress): void {
    this.weekend = w.sessions as SessionConfig[];
    this.weekendIndex = w.index;
    this.qualifyingGrid = [...w.qualifyingGrid];
    this.qualifyingSurvivors = [...w.qualifyingSurvivors];
    this.qualifyingBarred = [...w.qualifyingBarred];
    if (w.setup) {
      this.playerSetup = w.setup as CarSetup;
      this.playerSetupCircuitId = w.circuitId;
    }
  }

  /**
   * Applies the result of one qualifying segment.
   *
   * Cars are ranked on their best lap of the segment; anyone without a lap goes
   * to the back. The slowest are knocked out and take the LAST available grid
   * slots, which is why the grid fills from the rear as qualifying progresses:
   * the Q1 casualties are locked into 16th-20th before Q2 has even started.
   *
   * The survivors are carried into the next segment through `participants`, so
   * Q2 runs fifteen cars and Q3 runs ten — the track is progressively emptier,
   * exactly as it is in reality.
   *
   * A retirement is not consulted anywhere in that. Art. B2.4.3a classifies a
   * driver on the best time they set and nothing else, so a car that put itself
   * in the barrier having topped the segment advances at the top of the
   * survivor list. What its accident DOES cost it is the right to run again
   * (Art. B4.3.2), which is carried separately in `qualifyingBarred`.
   */
  private resolveQualifyingSegment(
    engine: RaceEngine,
    phase: 1 | 2 | 3,
    advancing: number | undefined,
  ): void {
    const idOf = (c: CarEntry) => (c.isPlayer ? 'PLAYER' : c.driver.id);
    const ranked = this.rankSegment(engine);

    const indexById = new Map<string, number>();
    for (const c of engine.cars) indexById.set(idOf(c), c.index);
    this.applyQualifyingOrder(
      ranked.map((c) => ({ id: idOf(c), retired: c.retired })), indexById, advancing);
    void phase;
  }

  /**
   * This qualifying segment's runners, ranked by their best lap of it.
   *
   * No lap set goes to the back of the queue. Shared between the grid
   * resolution and the results board on purpose: the board exists to tell the
   * player what just happened to the grid, and a second sort here would be a
   * second implementation of knockout qualifying — the two would disagree the
   * first time either was touched, and the screen would be confidently wrong
   * about the one thing it is for.
   */
  private rankSegment(engine: RaceEngine): CarEntry[] {
    return rankSegment(engine.participants);
  }

  /**
   * Turns one segment's finishing order into grid slots and a survivor list.
   *
   * Split out from `resolveQualifyingSegment` so a segment the player SKIPPED
   * lands in exactly the same place as one they drove. A skip that took a
   * different path to the grid would be a second implementation of knockout
   * qualifying, and the two would disagree the first time either was touched.
   */
  private applyQualifyingOrder(
    ranked: readonly SegmentEntrant[],
    indexById: Map<string, number>,
    advancing: number | undefined,
  ): void {
    const outcome = resolveSegment(ranked, advancing);

    // Anyone the marshals had to recover is out for the rest of the SESSION,
    // not just for the segment they crashed in (Art. B4.3.2 with B2.4.2), so
    // the list accumulates rather than being replaced.
    for (const id of outcome.barred) {
      if (!this.qualifyingBarred.includes(id)) this.qualifyingBarred.push(id);
    }

    if (outcome.knockedOut.length === 0) {
      // Q3, or a segment nobody was knocked out of: this order fills the front
      // of the grid.
      for (let i = 0; i < outcome.order.length; i++) {
        this.qualifyingGrid[i] = outcome.order[i];
      }
      this.qualifyingSurvivors = outcome.survivors;
      return;
    }

    // Eliminated cars fill the grid from the back, fastest of them highest.
    // With 20 cars and 15 advancing, that is slots 16-20.
    const advanced = outcome.survivors.length;
    for (let i = 0; i < outcome.knockedOut.length; i++) {
      this.qualifyingGrid[advanced + i] = outcome.knockedOut[i];
    }

    this.qualifyingSurvivors = outcome.survivors;

    // Restrict the next segment to the survivors — and, within them, name the
    // ones who are entered but cannot run. They stay in `participants` on
    // purpose: they are classified in the segment they sit out, at the bottom
    // of it, which is what puts a Q1 crash on the fifteenth grid slot rather
    // than the twentieth.
    const next = this.weekend[this.weekendIndex + 1];
    if (next && next.kind === 'qualifying') {
      const toIndex = (id: string) => indexById.get(id);
      next.participants = outcome.survivors
        .map(toIndex)
        .filter((i): i is number => i !== undefined);
      next.withdrawn = this.qualifyingBarred
        .map(toIndex)
        .filter((i): i is number => i !== undefined);
    }
  }

  /**
   * The garage, before every session.
   *
   * This is where the sessions now START. Every session in this game already
   * begins with the car in its garage and the driver waiting to be released —
   * `pitLaneStart` has been true for practice and qualifying all along — but
   * the two decisions a driver actually makes in that garage, the setup and the
   * tyre they go out on, were somewhere else entirely. The setup was a button on
   * a different screen, and the starting tyre could not be chosen at all for a
   * race: it was hard-coded to mediums in `RaceEngine`'s constructor.
   *
   * So the sheet is not a menu you may visit, it is the step between choosing a
   * session and driving it. It is also the only place a skip belongs: "I do not
   * want to sit through this one" is a decision made looking at the session, not
   * three screens earlier.
   */
  private showBriefing(circuitId: string): void {
    const config = this.weekend[this.weekendIndex];
    if (!config) { this.afterWeekend(); return; }

    const circuit = getCircuit(circuitId);
    const isRace = config.kind === 'race';
    const planned = isRace && !this.oneSetRace(config, circuit);
    this.setScreen('briefing');

    const length = isRace
      ? (config.laps || circuit.raceLaps) + ' laps'
      : Math.round(config.durationS / 60) + ' minutes';

    const { body, actions } = this.page({
      tab: circuit.name,
      title: config.name,
      sub: config.sprint ? this.sprintWords(config.sprint === 'paper') : isRace
        ? planned ? 'You will stop for fresh tyres in this one.'
          : 'One set of tyres to the flag, and no stop to make.'
        : 'In the garage, waiting to be released. Set the car up before you go out.',
      back: () => this.leaveWeekend(),
      meta: [
        ...(isRace && this.qualifyingGrid.includes('PLAYER')
          ? [['You start', nth(this.startingOrder(config).indexOf('PLAYER') + 1)] as [string, string]] : []),
        ['Length', length],
        ...(this.weekend.length > 1
          ? [['Session', (this.weekendIndex + 1) + ' of ' + this.weekend.length] as [string, string]] : []),
      ],
    });

    // Where in the weekend this sits, so a player can see what is still to come
    // and what a skip would cost them.
    if (this.weekend.length > 1) {
      const strip = this.el('div', 'weekend-strip', body);
      for (const [i, entry] of this.weekend.entries()) {
        const cls = i < this.weekendIndex ? 'weekend-step done'
          : i === this.weekendIndex ? 'weekend-step current' : 'weekend-step';
        this.el('div', cls, strip, entry.name);
      }
    }

    const mine = this.career ? this.resumableWeekend() : null;
    const left = mine?.running?.index === this.weekendIndex ? mine : null;
    if (left) this.el('div', 'notice', body, this.leftWords(left));
    const e = mine && !config.sprint ? this.career?.engines() : null;
    if (e?.drop) {
      this.el('div', 'notice', body, 'This is engine ' + e.used + ' of the season and only ' + e.allowed + ' are allowed. '
        + (isRace ? 'You start ' + e.drop + ' places lower than you qualified.'
          : 'You will start the race ' + e.drop + ' places lower than you qualify.'));
    }

    // --- Can the player go out at all? -------------------------------------
    //
    // Art. B4.3.2 again. If the marshals recovered this car in an earlier
    // segment the driver takes no further part in qualifying, so the session
    // this screen is offering is one they are entered in and cannot drive. That
    // has to be said HERE, before they press the button — a car that sits in
    // its garage for nine minutes with the controls doing nothing is exactly
    // the failure this game already had once, reported as "it just poof gone".
    const barred = config.kind === 'qualifying'
      && this.qualifyingBarred.includes('PLAYER');

    // ...and whether they are ENTERED in it at all, which is a different
    // question with a different answer and used to be conflated with the first.
    //
    // Art. B2.4.2a-b knocks the slowest drivers out and they are "prohibited
    // from taking any further part"; Art. B4.3.2 bars a recovered driver from
    // running while leaving the entry standing. A driver can be both, and after
    // a crash in Q2 usually is: barred from running, and then knocked out of
    // Q2 for the no-time it produced. Telling them they were "still entered in
    // Q3 and still classified in it" was then simply false — Q3 is ten other
    // cars, and this driver's grid slot was settled when Q2 ended.
    const phase = config.kind === 'qualifying' ? (config.qualifyingPhase ?? 1) : 0;
    // Q1 has no previous segment to have been knocked out of.
    const enteredInSegment = phase <= 1 || this.qualifyingSurvivors.includes('PLAYER');
    const gridSlot = (this.career?.raceGrid(this.qualifyingGrid, 'PLAYER') ?? this.qualifyingGrid).indexOf('PLAYER') + 1;

    if (barred && enteredInSegment) {
      this.el('div', 'notice', body,
        'Your car is still in the garage. The marshals had to fetch it earlier in ' +
        'qualifying, so you may not drive again until the race. You keep the place ' +
        'your lap earned until somebody beats it.');
    } else if (!enteredInSegment) {
      this.el('div', 'notice', body,
        'Your qualifying is over. You were knocked out in Q' + (phase - 1) + ', so ' +
        config.name + ' is run by the cars that got through it and nothing in it ' +
        'can move you' +
        (gridSlot > 0 ? ' — you start the Grand Prix from P' + gridSlot + '.' : '.') +
        ' You can watch it decide the rows in front of you.');
    }

    // --- The car ----------------------------------------------------------
    // The car you are about to be released in, in the garage it is sitting in.
    // The screen's own first line is "in the garage, waiting to be released" —
    // this is the only screen in the game where showing the machine is
    // literally what the copy already says is happening.
    const bTeam = this.playerTeam();
    // The career's player, or — outside a career — whoever the team's first
    // car belongs to, which is the driver the quick-race grid actually seats
    // the player in.
    const bSeat = this.career
      ? this.career.state.player
      : this.quickSeat;
    const bNumber = bSeat?.raceNumber;
    const bCode = bSeat?.code;
    const bay = this.el('div', 'garagebay', body);
    const bayInfo = this.el('div', 'garagebay-info', bay);
    const bplate = this.el('div', 'nameplate', bayInfo);
    bplate.style.setProperty('--team', hexColour(bTeam.colour));
    bplate.innerHTML =
      '<span class="nameplate-rank">' + (bNumber ?? '') + '</span>' +
      '<span class="nameplate-name">' + escapeHtml(bTeam.name) + '</span>';
    this.el('div', 'garagebay-line', bayInfo,
      config.name + ' · ' + circuit.name + ' · ' + TIER_CAR[this.career?.tier ?? 'F1'].shortName);
    this.mountStage('panel', {
      colour: bTeam.colour,
      accent: bTeam.accent,
      wing: bTeam.shortName,
      number: bNumber,
      code: bCode,
    }, bay);


    if (this.weekendIndex === 0 && this.career && this.resumableWeekend()) {
      const row = this.el('div', 'wk-change', body);
      const now = presetOf(this.settings.weekend);
      this.el('span', '', row, (now ? now.name + ' weekend. ' : '') + this.weekendWords(circuitId));
      this.button('Change length', row, () => this.showWeekendChoice(() => this.startWeekend(circuitId)), 'btn ghost');
    }
    if (mine) practiceJobs(body, { circuitId, done: mine.jobs ?? [], practice: config.kind === 'practice' });
    this.garageCard(body, circuitId, () => this.showBriefing(circuitId));

    // --- The tyre you go out on ------------------------------------------
    //
    // A RACE DOES NOT ASK HERE. It used to, and then asked again on the next
    // page as the first stint of a strategy \u2014 "so lets say I choose mediums,
    // then i get a tire strategy? why do I need to do it twice?" \u2014 and the two
    // answers were not even wired together: `applyPlayerSetup` ran after
    // `applyStrategy` and wrote this row of chips over the plan's first stint,
    // so the chips silently won and the strategy was a lie about the grid.
    //
    // The strategy page keeps the question, because that is where the choice
    // has consequences a player can read: the stint length, the stop lap, what
    // is left for the second compound. So a race gets a statement here and the
    // decision one page later. Practice and qualifying still ask, because they
    // have no strategy page \u2014 there is no stint plan to make in a session that
    // is three laps of your own.
    //
    // A race too short to have a plan asks here, because it has no next page.
    if (planned) {
      const start = getCompound(this.raceStartCompound(circuitId) ?? 'medium');
      this.el('div', 'section-title', body, 'Starting tyre');
      this.el('div', 'card-meta', body,
        'You start on ' + start.name + '. Your tyre plan is on the next page, and you can change it there.');
    } else {
      const laps = config.laps || circuit.raceLaps;
      const softTooShort = isRace && !this.softsLast(config, circuit);
      this.el('div', 'section-title', body, isRace ? 'Starting tyre' : 'Tyre for your first run');
      this.el('div', 'card-meta', body, isRace
        ? 'A race this short is run on one set. You only stop if it rains or you damage the car.'
        : 'Softs are quickest for one lap and last a handful of them.');

      // Rain on the grid puts everybody on wet tyres without being asked.
      const wetsLikely = !isRace && circuit.rainChance > 0.08;
      const offered: CompoundId[] = wetsLikely
        ? [...DRY_COMPOUNDS, ...WET_COMPOUNDS]
        : [...DRY_COMPOUNDS];
      // A wet tyre picked somewhere it might rain is not a choice made here.
      if (this.playerCompound && !offered.includes(this.playerCompound)) this.playerCompound = null;
      const chosen = isRace ? this.raceStartCompound(circuitId) : this.playerCompound ?? 'soft';

      const tyres = this.el('div', 'tyre-row', body);
      for (const id of offered) {
        const c = getCompound(id);
        const chip = this.el('div', 'tyre-chip' + (id === chosen ? ' selected' : ''), tyres);
        chip.style.setProperty('--chip', hexColour(c.colour));
        this.el('div', 'tyre-chip-code', chip, c.code);
        this.el('div', 'tyre-chip-name', chip, c.name);
        this.el('div', 'tyre-chip-meta', chip,
          id === 'soft' && softTooShort ? 'Fastest, but it may not last ' + laps + ' laps' : TYRE_NOTE[id] ?? '');
        pressable(chip, () => {
          this.playerCompound = id;
          this.showBriefing(circuitId);
        });
      }
    }

    // --- Go, or do not go -------------------------------------------------
    if (!this.setupLocked()) {
      this.button('Car Setup', actions,
        () => this.showSetup(circuitId, () => this.showBriefing(circuitId)), 'btn ghost');
    }
    // Skipping the race is offered too, because "I want the result without
    // driving 57 laps" is the same request as skipping FP2, just more expensive
    // to honour.
    const over = left !== null && this.goesLeft(left) === 0;
    if (left && isRace) {
      if (!over) this.button('Finish the race', actions, () => this.finishLeftRace(), 'btn ghost');
      this.spacer(actions);
      if (over) { this.button('Finish the race', actions, () => this.finishLeftRace(), 'btn primary'); return; }
    } else {
      if (over) this.spacer(actions);
      if (config.sprint !== 'paper') {
        this.button('Skip ' + config.name, actions, () => this.skipSession(circuitId), over ? 'btn primary' : 'btn ghost');
      }
      if (over) return;
      this.spacer(actions);
    }
    if (barred || !enteredInSegment) {
      // Nothing to drive, so the primary action is the one that gets the
      // player to the other side of a session they are only a spectator in.
      // "To the Garage" would open a cockpit that does not respond.
      //
      // `watching` is passed on: the session is run the same way a skip is, but
      // the player did not choose to miss it, and the screens it produces say
      // so. A button that says WATCH followed by a screen that says SIMULATING
      // is the whole of "Q3 was then simulated like I didn't even get to race".
      this.button('Watch ' + config.name + ' from the garage', actions,
        () => this.skipSession(circuitId, true), 'btn primary');
      return;
    }
    // A quick weekend has no time for this one, so the result is the button.
    if (config.sprint === 'paper' && !left) {
      this.button('Drive the sprint', actions, () => this.launchSession(circuitId), 'btn ghost');
      this.button('Get the result', actions, () => this.workOutSprint(), 'btn primary');
      return;
    }
    // A race goes via the pit wall. Practice and qualifying do not: there is
    // no stint plan to make when the session is three laps of your own.
    this.button(planned ? 'Tyre plan' : isRace ? 'To the Grid' : 'To the Garage', actions,
      () => (planned ? this.showStrategy(circuitId) : this.launchSession(circuitId)), 'btn primary');
  }

  /**
   * The race plan, before the lights.
   *
   * THE GAP THIS CLOSES. `RaceEngine.planStrategies` has always written a stint
   * sequence onto every car in the constructor, the player's included, and
   * nothing ever showed it or let them change it — the largest decision in a
   * Grand Prix was made for them off screen. This screen makes it, for both of
   * the team's cars, and `applyStrategy` writes the answer onto the real
   * `CarEntry.plan` so the race runs what was chosen.
   *
   * It sits between the briefing and the grid for races only. There is no stint
   * plan to make in a practice session.
   */
  private showStrategy(circuitId: string): void {
    const config = this.weekend[this.weekendIndex];
    const circuit = getCircuit(circuitId);
    if (!config) { this.afterWeekend(); return; }

    // A plan is about a circuit and a distance. Carrying Monaco's two-stop to
    // Monza is not a choice anyone meant to make, exactly as with the setup.
    if (this.playerStrategyCircuitId !== circuitId) {
      this.playerStrategyCircuitId = circuitId;
      this.playerStrategy = {};
    }

    const team = this.playerTeam();
    const playerId = this.playerDriverId();
    const mates = driversForTeam(team.id);
    const me = mates.find((d) => d.id === playerId) ?? mates[0];
    const drivers = [me, ...mates.filter((d) => d.id !== me.id)];
    const laps = config.laps || circuit.raceLaps;

    const { body, actions } = this.page({
      tab: 'Race weekend · ' + circuit.name,
      title: 'Tyre plan',
      sub: 'When you will stop for fresh tyres. You can still change your mind in the race.',
      back: () => this.showBriefing(circuitId),
      meta: [['Laps', String(laps)], ['Pit limit', circuit.pitLane.speedLimitKph + ' km/h']],
      rule: this.circuitRule(circuit, 2),
    });

    const panel = this.el('div', 'strategy', body);
    buildStrategyScreen(panel, {
      team,
      drivers,
      playerIndex: 0,
      track: circuit,
      laps,
      chosen: this.playerStrategy,
      onChoose: (driverId, optionId) => { this.playerStrategy[driverId] = optionId; },
    });

    if (!this.setupLocked()) {
      this.button('Car Setup', actions,
        () => this.showSetup(circuitId, () => this.showStrategy(circuitId)), 'btn ghost');
    }
    this.spacer(actions);
    this.button('Go to the grid', actions,
      () => this.launchSession(circuitId), 'btn primary');
    this.setScreen('strategy');
  }

  /**
   * Writes the plans onto the real cars, and with them the tyres on the grid.
   *
   * Both cars. A team principal who sets a strategy for one car and lets the
   * engine roll dice for the other is not running a team, and the team-mate's
   * plan is the one that decides whether they are in the way on lap thirty —
   * which is why their column on the strategy page states it. What the player
   * does not do is CHOOSE it; `plannedStrategy` with no chosen id returns the
   * strategist's own call, and that is the same call the column printed.
   *
   * This is now the only writer of a race's starting compound. It used to share
   * the job with `applyPlayerSetup`, which ran afterwards and overwrote it from
   * a separate row of chips on the briefing page — so the plan on screen and
   * the tyre on the grid were two answers to one question, and the chips won
   * silently. The chips are gone and this runs unopposed.
   */
  private applyStrategy(engine: RaceEngine): void {
    if (engine.config.kind !== 'race') return;
    const car = engine.playerCar;
    if (!car) return;
    const laps = engine.config.laps || engine.track.def.raceLaps;
    // One set to the flag, and it is the one the briefing said.
    if (!engine.secondCompoundApplies) {
      const compound = this.raceStartCompound(engine.track.def.id);
      if (compound) { car.plan = [{ compound, pitOnLap: -1 }]; car.targetPitLap = -1; }
      return;
    }

    for (const entry of engine.cars) {
      if (entry.team.id !== car.team.id) continue;
      const option = plannedStrategy(
        entry.team, entry.driver, engine.track.def, laps,
        entry === car ? this.playerStrategy[entry.driver.id] : undefined,
      );

      applyPlanToCar(entry, option, engine.weather.trackTempC + 40);
    }
  }

  /** A sprint, or a race too short to owe a stop. The same question the engine asks. */
  private oneSetRace(config: SessionConfig, circuit: TrackDefinition): boolean {
    const laps = config.laps || circuit.raceLaps;
    return !(config.mandatoryStop ?? carriesSecondCompoundRule(laps, circuit.raceLaps));
  }

  /** Whether softs see out the whole race, by the sum the computer cars use. */
  private softsLast(config: SessionConfig, circuit: TrackDefinition): boolean {
    return stintLife(this.playerTeam(), this.playerDriverRecord(), circuit, config.laps || circuit.raceLaps).soft * 0.95 >= (config.laps || circuit.raceLaps);
  }

  /** The weekend has run out of sessions. */
  private afterWeekend(): void {
    this.forgetWeekend();
    if (this.career) this.showCareerHub();
    else this.showSessionSelect(true);
  }

  /** Walks away from a weekend. A championship keeps its place in it. */
  private leaveWeekend(): void {
    this.weekend = [];
    this.weekendIndex = 0;
    this.resetQualifying();
    if (this.career) this.showCareerHub();
    else this.showSessionSelect(true);
  }

  /**
   * The twenty drivers for a session, in grid order.
   *
   * Shared by the session the player drives and the one they skip, because a
   * skipped Q1 has to hand its grid to a race the player might well drive — and
   * if the two built their fields differently, the grid would be a list of
   * drivers who were never in the session that produced it.
   */
  private fieldFor(config: SessionConfig): Driver[] | undefined {
    // In career mode the player's entry replaces a grid slot with their own
    // driver record, so the sim races the career driver rather than a stand-in.
    let field: Driver[] | undefined = this.career ? undefined : this.quickField();
    if (this.career) {
      // The whole championship's grid, in team order, with the player's own
      // record in their seat. Team order matters: the pit geometry lays two
      // boxes in front of each garage and builds the paddock from the same
      // anchor, so a grid ordered any other way puts cars in front of somebody
      // else's garage.
      field = this.career.grid();
    }

    // A race that follows qualifying lines up in the order qualifying
    // produced. The engine builds the grid from the field's array order, so
    // sorting the field here IS setting the grid.
    if (config.kind === 'race' && this.qualifyingGrid.length > 0) {
      const grid = this.startingOrder(config);
      const base = field ?? DRIVERS.slice();
      const playerId = this.playerDriverId();
      const rank = (d: Driver) => {
        const key = d.id === playerId ? 'PLAYER' : d.id;
        const i = grid.indexOf(key);
        // Anyone with no qualifying slot starts behind those who have one.
        return i < 0 ? grid.length + base.indexOf(d) : i;
      };
      field = base.slice().sort((a, b) => rank(a) - rank(b));
    } else if (config.kind === 'race' && this.career && field) {
      const { world, season } = this.career.state;
      const base = championshipGrid(world, season, this.career.tier);
      const order = config.sprint ? sprintGrid(this.career.tier, base) : this.career.raceGrid(base);
      field = field.slice().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    }
    return field;
  }

  /** Who starts a race where, first to last, with the player as 'PLAYER'. */
  private startingOrder(config: SessionConfig): string[] {
    const career = this.career;
    if (!career) return this.qualifyingGrid;
    return config.sprint ? sprintGrid(career.tier, this.qualifyingGrid) : career.raceGrid(this.qualifyingGrid, 'PLAYER');
  }

  /** The order of qualifying by driver id, or of the championship when there was none. */
  private qualified(): string[] {
    const career = this.career;
    return this.decidedGrid()
      ?? (career ? championshipGrid(career.state.world, career.state.season, career.tier) : []);
  }

  /** What makes the sprint different from the race it comes before. */
  private sprintWords(paper: boolean): string {
    const car = TIER_CAR[this.career?.tier ?? 'F1'];
    return 'A short race with no stops. The first ' + car.sprintPoints.length + ' score, from '
      + car.sprintPoints[0] + ' points down. ' + (car.sprintReversed
        ? 'The quickest ' + car.sprintReversed + ' in qualifying start it in reverse.' : 'It starts in the order you qualified.')
      + (paper ? ' On a quick weekend it is worked out for you, unless you want to drive it.' : '');
  }

  /** The sprint on paper: one nobody drove, or the rest of one that was left. */
  private workOutSprint(from?: SessionUnderWay): void {
    const career = this.career;
    const circuitId = this.resumableWeekend()?.circuitId;
    if (!career || !circuitId) return;
    const result = career.simulatePlayerSprint(this.qualified(), from);
    career.recordPlayerSprint(result);
    this.weekendIndex++;
    this.rememberWeekend(circuitId);
    this.showSprintResult(circuitId, result);
  }

  private showSprintResult(circuitId: string, result: SprintResult): void {
    const career = this.career;
    if (!career) return;
    this.setScreen('results');
    const me = this.playerDriverId();
    const at = result.order.indexOf(me);
    const mine = sprintPoints(career.tier, result, me);
    const { body, actions } = this.page({
      tab: getCircuit(circuitId).name,
      title: 'Sprint result',
      sub: result.retired.includes(me) ? 'Your car did not finish.'
        : mine === 0 ? 'No points for you in this one.' : 'You scored ' + mine + (mine === 1 ? ' point.' : ' points.'),
      meta: at < 0 ? [] : [['You', result.retired.includes(me) ? 'Out' : nth(at + 1) + ' of ' + result.order.length]],
    });
    const field = new Map(career.grid().map((d) => [d.id, d]));
    const table = this.board(body, ['P', 'Driver', 'Started', 'Points']);
    for (const [i, id] of result.order.entries()) {
      const d = field.get(id);
      if (!d) continue;
      const team = getTeam(d.teamId);
      const out = result.retired.includes(id);
      const pts = sprintPoints(career.tier, result, id);
      this.trow(table, {
        pos: out ? '\u2014' : String(i + 1),
        colour: hexColour(team.colour),
        team,
        code: d.code,
        name: d.firstName + ' ' + d.lastName,
        first: d.firstName,
        last: d.lastName.toUpperCase(),
        note: team.name,
        index: i,
        figs: [
          { text: nth(result.grid.indexOf(id) + 1), cls: 'dim' },
          out ? { text: 'Out', cls: 'out' } : { text: pts ? String(pts) : '', cls: pts ? '' : 'none' },
        ],
        // Below Formula 1 it is worth a point, so the numbers would not add up without it.
        tag: id === result.fastestLapDriverId ? { text: 'Fastest lap', cls: 'best' } : undefined,
        state: id === me ? 'me' : undefined,
      });
    }
    this.spacer(actions);
    this.button('Continue', actions, () => this.showBriefing(circuitId), 'btn primary');
  }

  /** The grid qualifying decided, by driver id, or null while it is unfinished. */
  private decidedGrid(from: readonly string[] = this.qualifyingGrid): string[] | null {
    const size = this.gridSize();
    const me = this.playerDriverId();
    const ids = Array.from({ length: size }, (_, i) => (from[i] === 'PLAYER' ? me : from[i]));
    return ids.every(Boolean) ? ids : null;
  }

  /**
   * Puts the player in their OWN car.
   *
   * `SessionConfig.playerIndex` is the index into the entry list of the car the
   * human drives, and every config in this file was built with it hard-coded to
   * zero. Outside a career that is right by construction: the quick-race field
   * is the static grid and the player is `quickSeat`.
   *
   * Inside a career it was wrong, and it was the bug behind "I can change my
   * name on the front page, but that doesn't change anything else". A career
   * field is `Career.grid()` — every seat in the championship, IN TEAM ORDER,
   * because the pit boxes are laid out from that order. A rookie starts at the
   * weakest team, which is the last team in that order, so the player's own
   * entry is index NINETEEN of twenty. Index zero is the first driver of the
   * strongest team. The human was therefore driving somebody else's car, under
   * somebody else's name, number, nationality and colours, while their own
   * driver record sat at the back being driven by the AI — and both cars
   * reported themselves to qualifying as 'PLAYER', because one was flagged
   * `isPlayer` and the other genuinely had that id.
   *
   * Called after `fieldFor`, never before: a race sorts the field into
   * qualifying order, which moves the player again. The search itself lives in
   * `src/career/Seat.ts` so `probe:identity` asserts the shipped function
   * rather than a copy of it.
   */
  private seatPlayer(config: SessionConfig, field: readonly Driver[] | undefined): void {
    config.playerIndex = playerIndexIn(field ?? this.quickField(), this.playerDriverId());
  }

  /** The driver id the player is racing under, career or not. */
  private playerDriverId(): string {
    return this.career ? this.career.playerAsDriver().id : this.quickSeat.id;
  }

  /**
   * The player's own driver record — their tyre management, which is half of
   * how long a stint lasts, so the plan quoted on the briefing page is the plan
   * the strategy page will offer rather than a generic one.
   */
  private playerDriverRecord(): Driver {
    return this.career ? this.career.playerAsDriver() : this.quickSeat;
  }

  // =======================================================================
  // Skipping a session
  // =======================================================================

  /**
   * Simulates the queued session instead of driving it.
   *
   * "Sometimes it takes forever and I want to go quicker" is a request for the
   * result without the ninety minutes, and the honest way to grant it is to run
   * the session — the same engine, the same twenty cars, the same circuit — with
   * nothing drawn. See `SessionSimulator` for why that is affordable and where
   * the early exit comes from.
   *
   * Practice is the exception, and it is skipped for free: nothing downstream
   * consumes a practice classification, so simulating one would be five seconds
   * spent producing a number the game then throws away.
   */
  private skipSession(circuitId: string, watching = false): void {
    const config = this.weekend[this.weekendIndex];
    if (!config) { this.afterWeekend(); return; }

    // A session the player DECLINED can be waved through; one they are WATCHING
    // cannot. Practice is the only session nothing downstream consumes, so it
    // is the only one worth not running — but a player sitting out Q3 has asked
    // to see Q3, and skipping straight past it is the complaint.
    if (config.kind === 'practice' && !watching) {
      this.advanceWeekend(circuitId);
      return;
    }

    if (config.sprint && this.career) { this.workOutSprint(); return; }

    const def = getCircuit(circuitId);
    const session = new HeadlessSession(def, config, this.fieldFor(config), this.playerDriverId());
    if (this.career) prepareCars(session.engine, this.playerDriverId(), this.career.ready);

    this.setScreen('simulating');
    const { body, actions } = this.page({
      tab: def.name,
      // The player is not skipping this one. They pressed a button that said
      // WATCH, and being shown a screen headed "Simulating" is what made a
      // session they were barred from feel like a session the game took off
      // them — "Q3 was then simulated like I didn't even get to race".
      title: watching ? 'Watching ' + config.name : 'Skipping ' + config.name,
      sub: watching
        ? 'You are not in this one. The other cars run it now, and the result counts.'
        : 'Your car is driven for you. Every car runs the session, and the result counts.',
    });

    const bar = this.el('div', 'sim-bar', body);
    const fill = this.el('div', 'sim-fill', bar);
    const label = this.el('div', 'sim-label', body, '0%');
    const detail = this.el('div', 'sim-detail', body, '');

    this.button('Cancel', actions, () => {
      if (this.skipping) this.skipping.cancelled = true;
      this.skipping = null;
      this.showBriefing(circuitId);
    }, 'btn ghost');

    this.skipping = {
      session,
      index: this.weekendIndex,
      label,
      bar: fill,
      detail,
      startedAt: performance.now(),
      cancelled: false,
      watching,
    };
  }

  /**
   * Drives a skip forward by one animation frame's worth of simulation.
   *
   * The 26ms slice is chosen against what the screen is doing rather than
   * against the frame budget: this screen is a progress bar and nothing else, so
   * spending most of the frame simulating is the right trade. A 16ms slice would
   * hold 60fps on a bar with nothing to animate, and take 60% longer.
   */
  private stepSkip(circuitId: string): void {
    const skip = this.skipping;
    if (!skip || skip.cancelled) return;

    skip.session.advance(26);

    const p = skip.session.progress;
    skip.bar.style.width = (p * 100).toFixed(1) + '%';
    const elapsed = (performance.now() - skip.startedAt) / 1000;
    skip.label.textContent = Math.round(p * 100) + '%';
    skip.detail.textContent = waitWords(elapsed, p);

    if (!skip.session.done) return;

    const result = skip.session.result();
    const config = this.weekend[skip.index];
    this.skipping = null;

    if (config && config.kind === 'qualifying' && config.qualifyingPhase) {
      const indexById = new Map<string, number>();
      const playerId = this.playerDriverId();
      for (const c of skip.session.engine.cars) {
        indexById.set(c.driver.id === playerId ? 'PLAYER' : c.driver.id, c.index);
      }
      // A skipped segment reaches the grid through exactly the same call a
      // driven one does, retirements and all — including Art. B4.3.2, so a car
      // the simulation put in the barrier is barred from the rest of qualifying
      // whether or not the player watched it happen.
      const wrecked = new Set(result.retired);
      this.applyQualifyingOrder(
        result.order.map((id) => ({ id, retired: wrecked.has(id) })),
        indexById, config.advancing);
    }

    // A skipped race still has to feed the career, or the round never happened.
    if (config && config.kind === 'race' && this.career) {
      this.recordSimulatedRace(circuitId, result.order, skip.session);
      return;
    }

    this.showSkipResult(
      circuitId, config?.name ?? 'Session', result, skip.session);
  }

  /** The classification of a session the player did not drive. */
  private showSkipResult(
    circuitId: string,
    name: string,
    result: { order: string[]; bestLaps: Map<string, number>; simSeconds: number; wallMs: number },
    session: HeadlessSession,
    then: () => void = () => this.advanceWeekend(circuitId),
  ): void {
    this.setScreen('results');
    const def = getCircuit(circuitId);
    const config = this.weekend[this.weekendIndex];

    const { body, actions } = this.page({
      tab: def.name,
      title: name + ' result',
      sub: config?.kind === 'qualifying' && config.advancing !== undefined
        ? 'The first ' + this.qualifyingSurvivors.length + ' go through. The other '
          + (result.order.length - this.qualifyingSurvivors.length) + ' are out.'
        : config?.kind === 'qualifying' ? (this.career?.gridDrop
          ? 'You start the race ' + this.career.gridDrop + ' places lower than this, for the new engine.'
          : 'This is the starting order for the race.')
          + (this.weekend[this.weekendIndex + 1]?.sprint && TIER_CAR[this.career?.tier ?? 'F1'].sprintReversed
            ? ' In the sprint the first ' + TIER_CAR[this.career?.tier ?? 'F1'].sprintReversed + ' start in reverse.' : '') : '',
      meta: result.order.includes('PLAYER')
        ? [['You', nth(result.order.indexOf('PLAYER') + 1) + ' of ' + result.order.length]] : [],
    });

    const byId = new Map(session.engine.cars.map((c) => [
      c.driver.id === this.playerDriverId() ? 'PLAYER' : c.driver.id, c,
    ]));

    const race = config?.kind === 'race';
    const cut = config?.kind === 'qualifying' && config.advancing !== undefined
      ? this.qualifyingSurvivors.length : -1;
    const best = result.bestLaps.get(result.order[0]) ?? 0;
    const table = this.board(body, ['P', 'Driver', 'Best lap', race ? '' : 'Gap']);
    for (const [i, id] of result.order.entries()) {
      if (i === cut) this.cutLine(table, 'Out of qualifying', true);
      const car = byId.get(id);
      if (!car) continue;
      const lap = result.bestLaps.get(id) ?? 0;
      const out = race && (car.retired || car.disqualified);
      this.trow(table, {
        pos: out ? '\u2014' : String(i + 1),
        colour: hexColour(car.team.colour),
        team: car.team,
        code: car.driver.code,
        name: car.driver.firstName + ' ' + car.driver.lastName,
        first: car.driver.firstName,
        last: car.driver.lastName.toUpperCase(),
        note: car.team.name,
        index: i,
        figs: [
          lap > 0 ? { text: formatLapTime(lap) } : { text: 'No time', cls: 'none' },
          { text: race ? (out ? 'Out' : '') : i > 0 && lap > 0 && best > 0 ? '+' + (lap - best).toFixed(3) : '',
            cls: out ? 'out' : 'dim' },
        ],
        state: id === 'PLAYER' ? 'me' : undefined,
      });
    }

    this.spacer(actions);
    this.button('Continue', actions, then, 'btn primary');
  }

  // =======================================================================
  // Running a session out after the player has stopped in it
  // =======================================================================

  /**
   * Runs the session the player is out of on to its flag, then classifies it.
   *
   *   "also like even tho I DNF doesn't mean that the rest weren't able to get
   *    a time classification, just make the simulation up or something, ykwim"
   *
   * THE BUG. `Skip to the result` used to call `finishSession` on the spot,
   * which ranks `engine.participants` on their best lap *at that instant*. A
   * driver who stops early therefore published a classification of a session
   * that had not happened yet. Measured, 720s Q1 at Bahrain, seed 4001, player
   * retired at t=90s: **0 of 20 cars had a lap time**, so `rankSegment` fell
   * through to its no-time ordering and the grid was garage release order.
   * Stepping that same engine on to the flag instead gives **19 of the 20 a
   * time** — everyone bar the driver who stopped — off 4 to 5 timed laps each.
   * Nothing about the other cars was ever broken; the button simply did not let
   * them finish.
   *
   * WHAT "MAKE THE SIMULATION UP" IS AND IS NOT. It is permission to not sit
   * through the remaining nine minutes. It is not permission to invent times:
   * the simulation already knows how fast every car is, so the honest reading
   * is to let it finish. This steps the real engine with the real cars and
   * draws nothing, which is the same trade `SessionSimulator` documents and
   * measured here at ~27x realtime on a loaded machine.
   *
   * Frame-sliced rather than run in one burst for the reason given there: five
   * seconds of a frozen tab with nothing on screen is indistinguishable from a
   * crash.
   */
  private runOutToTheFlag(then: () => void): void {
    const engine = this.engine;
    if (!engine) { then(); return; }
    // Already at the flag — a player who watched the clock down and then asked
    // for the result should not be shown a progress bar that is instantly full.
    if (engine.over) { then(); return; }

    const def = engine.track.def;
    this.setScreen('simulating');
    const { body, actions } = this.page({
      tab: def.name,
      title: 'Finishing ' + engine.config.name,
      sub: 'You are out. The other cars are still going, and the result waits for them.',
    });

    const bar = this.el('div', 'sim-bar', body);
    const fill = this.el('div', 'sim-fill', bar);
    const label = this.el('div', 'sim-label', body, '0%');
    const detail = this.el('div', 'sim-detail', body, '');

    // Cancelling puts the player back on track rather than into the menus: they
    // asked for the result, not to leave the weekend.
    this.button('Watch it instead', actions, () => {
      if (this.runningOut) this.runningOut.cancelled = true;
      this.runningOut = null;
      this.watchTheOthers();
      this.setScreen('racing');
    }, 'btn ghost');

    engine.runs?.hurry();
    this.runningOut = {
      label, bar: fill, detail,
      startedAt: performance.now(),
      fromShare: this.runOutProgress(engine),
      then,
      cancelled: false,
    };
  }

  /**
   * How much of what this session exists to decide has been decided, 0..1.
   *
   * The same two conditions `HeadlessSession` uses, against the live engine:
   * the clock, or every runner having a time and enough laps behind it. A
   * qualifying segment exists to rank cars on their best lap, and once everyone
   * has had their runs another six minutes of circulating almost never changes
   * the order — so the run-out stops there rather than grinding the clock down.
   *
   * A RACE HAS TO REACH ITS OWN END AND GETS NO EARLY EXIT, and that is the
   * decision rather than an omission (issue #56). A Lap Time Classified Session
   * is classified on the best lap each driver set, and once everybody has set
   * one the answer already exists — stopping early reads a result that is
   * already there. A race is classified on who covered the distance, so before
   * the flag there is NO state to read the result from: the order is whatever
   * the cars happen to be doing. Handing a race the qualifying exit would be
   * exactly the bug #56 is about, wearing a progress bar.
   *
   * What a race gets instead is a bar that tells the truth. This used to return
   * `byClock`, and a race has `durationS: 0` — so it returned 0 for every step
   * of a run-out that could last minutes, and the player watched a progress
   * screen sit at 0% until it vanished. It is laps of the race now, and it is
   * capped BELOW 1 until the engine says it is over, because `stepRunOut` stops
   * on `progress >= 1` and the leader completing the distance is not the end of
   * the race — the backmarkers have not taken the flag yet, and stopping there
   * would classify the field one lap early.
   */
  private runOutProgress(engine: RaceEngine): number {
    const byClock = engine.config.durationS > 0 ? engine.time / engine.config.durationS : 0;
    if (engine.config.kind === 'race') {
      return engine.over ? 1 : Math.min(0.99, Math.max(byClock, engine.progress));
    }
    const cars = engine.participants;
    if (cars.length === 0) return 1;
    let ready = 0;
    for (const c of cars) {
      // A car that has stopped or been withdrawn (Art. B4.3.2) is never going
      // to set another lap, so waiting for it would hold the exit open for the
      // whole segment — including, always, the player's own.
      if (c.retired || c.withdrawn || (engine.runs ? engine.runs.settled(c) : c.bestLapTime > 0 && c.lap >= 3)) ready++;
    }
    // With the clock out, the laps already started still count.
    return clamp(Math.max(engine.over ? 1 : Math.min(byClock, 0.99), ready / cars.length), 0, 1);
  }

  /** One animation frame's worth of running the session out. */
  private stepRunOut(): void {
    const run = this.runningOut;
    const engine = this.engine;
    if (!run || run.cancelled || !engine) return;

    // The same 26ms slice `stepSkip` uses, and for the same reason: this screen
    // is a progress bar and nothing else, so spending most of the frame
    // simulating is the right trade.
    const t0 = performance.now();
    let done = engine.over;
    while (!done && performance.now() - t0 < 26) {
      for (let i = 0; i < 240 && !engine.over; i++) engine.step();
      done = engine.over || this.runOutProgress(engine) >= 1;
    }

    const p = this.runOutProgress(engine);
    run.bar.style.width = (p * 100).toFixed(1) + '%';
    run.label.textContent = Math.round(p * 100) + '%';
    const elapsed = (performance.now() - run.startedAt) / 1000;
    run.detail.textContent = waitWords(elapsed, (p - run.fromShare) / Math.max(0.001, 1 - run.fromShare));

    if (!done) return;
    this.runningOut = null;
    run.then();
  }

  /** Feeds a skipped race into the career the same way a driven one is. */
  private recordSimulatedRace(circuitId: string, order: string[], session: HeadlessSession): void {
    const career = this.career;
    if (!career) { this.advanceWeekend(circuitId); return; }

    const engine = session.engine;
    const fl = engine.fastestLap();
    const grid = this.decidedGrid()
      ?? championshipGrid(career.state.world, career.state.season, career.tier);
    const result: RoundResult = {
      round: career.round,
      circuitId,
      order,
      // Retirement and exclusion are separate outcomes under the 2026 rules and
      // the engine models both, so the championship is told about both. A
      // disqualified driver scores nothing but has not had a DNF.
      retired: engine.cars.filter((c) => c.retired && !c.disqualified).map((c) => c.driver.id),
      disqualified: engine.cars.filter((c) => c.disqualified).map((c) => c.driver.id),
      poleDriverId: grid[0] ?? '',
      grid: career.raceGrid(grid),
      fastestLapDriverId: fl ? fl.car.driver.id : (order[0] ?? ''),
      wetRace: engine.weather.hasRained,
      driven: false,
      engineBroke: engine.cars.some((c) =>
        c.driver.id === this.playerDriverId() && c.retired && isEngineFailure(c.retirementReason)),
    };
    career.recordPlayerRound(result);
    this.forgetWeekend();
    this.saveCareer();
    // The same Sunday a driven race has: the podium, the press, the paddock.
    this.showSkipResult(circuitId, 'Race',
      { order, bestLaps: session.result().bestLaps, simSeconds: engine.time, wallMs: session.result().wallMs },
      session, () => this.showPodium(result, () => this.afterRace(result)));
  }

  /** Moves to the next session of the weekend, or leaves it. */
  private advanceWeekend(circuitId: string): void {
    this.weekendIndex++;
    if (this.weekendIndex < this.weekend.length) {
      this.rememberWeekend(circuitId);
      this.showBriefing(circuitId);
    } else {
      this.afterWeekend();
    }
  }

  /**
   * Waits for the pictures, says how far they have got, and stops waiting.
   *
   * On a slow line the race is worth more than its textures: after eight seconds
   * it starts on the surfaces the game makes for itself.
   */
  private async waitForPictures(pictures: Promise<unknown>): Promise<void> {
    const said = this.loadingText.textContent ?? '';
    const tick = window.setInterval(() => {
      const { loaded, total } = photoProgress();
      if (total > 0 && loaded < total) {
        this.loadingText.textContent = `${said}  ·  ${(loaded / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB`;
      }
    }, 200);
    await Promise.race([pictures, new Promise((r) => window.setTimeout(r, 8000))]);
    window.clearInterval(tick);
    this.loadingText.textContent = said;
  }

  /** Turns the phone into the wheel. From a tap: the phone may put its own question up. */
  private async allowTurning(): Promise<boolean> {
    const yes = !this.input.tiltNeedsAsking || await this.input.askForTilt();
    // A no is an answer. Asking again at every start would not change it, and
    // Settings is where to change it.
    this.settings.touchSteering = this.input.touchSteering = yes ? 'turn' : 'stick';
    this.saves.saveSettings(this.settings);
    return yes;
  }

  /**
   * Before the first session on a phone that wants its owner asked. Returns false
   * when there is nothing to ask, which is every other phone: those just answer.
   */
  private askHowToSteer(then: () => void): boolean {
    if (this.settings.touchSteering !== null || !this.input.tiltNeedsAsking
      || !this.input.showTouchOverlay || this.screen === 'racing') return false;
    void ask('Steer by turning your phone',
      'Hold it in front of you like a steering wheel and turn it. Level is straight ahead. '
        + 'Your phone will ask if the game may use its motion sensor. '
        + 'Or steer with your left thumb. You can change this in Settings, under Controls.',
      'Turn the phone', 'Use my thumb').then(async (turn) => {
      if (turn) await this.allowTurning();
      else {
        this.settings.touchSteering = this.input.touchSteering = 'stick';
        this.saves.saveSettings(this.settings);
      }
      then();
    });
    return true;
  }

  /** True from the press that starts a session until it is on the screen. */
  private building = false;

  /** Builds the engine and loads the renderer for the queued session. */
  private launchSession(circuitId: string): void {
    // A second press on Start while the first is still being answered.
    if (this.building) return;
    const config = this.weekend[this.weekendIndex];
    if (!config) { this.afterWeekend(); return; }
    if (this.askHowToSteer(() => this.launchSession(circuitId))) return;
    this.building = true;
    this.visiting = false;
    this.keepPace();

    // `Restart session` is reachable from the retirement sheet and from the
    // pause menu, and either can be pressed while the previous session is being
    // run out. The frame after this one would otherwise step the new engine
    // under the old session's progress bar.
    if (this.runningOut) this.runningOut.cancelled = true;
    this.runningOut = null;
    // The setup going out on this car is the one a reopened game must bring back.
    const kept = this.career?.state.weekendInProgress;
    if (kept && this.resumableWeekend() && this.playerSetupCircuitId === circuitId) {
      kept.setup = this.playerSetup ?? undefined;
      this.saveCareer();
    }

    // Going out again in a session already started is what a restart is, whether
    // it was the menu, the page being closed or the battery that ended it.
    if (kept?.running?.index === this.weekendIndex) {
      kept.restarts = (kept.restarts ?? 0) + 1;
      kept.running = undefined;
      this.saveCareer();
    }

    const run = this.storyRun;
    this.setLoading(true, run ? getCircuit(circuitId).name : getCircuit(circuitId).name + ' — ' + config.name, circuitId);

    // Yield a frame so the loading screen paints before the synchronous build,
    // which takes a few hundred milliseconds for the racing line solve.
    //
    // The captured materials are waited on FIRST, and the wait is real rather
    // than defensive: `SurfaceDetail.apply` runs inside the build below and
    // what it decides there is which shader program gets compiled for the
    // asphalt, the run-off, the verge and the barriers. Arriving one frame
    // late means the whole session runs on the untextured program. It has
    // normally settled during the menus and resolves immediately; when it has
    // not, the loading screen is already up and saying so.
    const photoOff = new URLSearchParams(window.location.search).get('photo') === 'off';
    const pictures = Promise.all([
      photoOff ? null : preloadPhotoMaterials(
        this.renderer.renderer.capabilities.getMaxAnisotropy(), this.renderer.quality === 'low'),
      this.renderer.prepareSky(getCircuit(circuitId)),
      run?.read,
    ]);
    void this.waitForPictures(pictures).then(() => new Promise<void>((r) => { window.requestAnimationFrame(() => r()); })).then(async () => {
      const def = getCircuit(circuitId);
      const field = run ? run.field : this.fieldFor(config);
      if (!run) this.seatPlayer(config, field);
      // A weekend is written down before it starts, and practice may have moved the field since.
      if (!run && config.matchPace !== undefined) {
        config.matchPace = this.settings.matchPace;
        config.aiDifficulty = this.settings.aiDifficulty;
      }

      if (config.kind === 'race' && !run && !config.school) {
        const q = new URLSearchParams(window.location.search);
        config.formationLap = q.has('circuit') ? q.get('formation') === '1' : this.settings.formationLap && !config.sprint;
        config.jumpStarts = true;
      } else config.redFlags = false;
      this.engine = new RaceEngine(def, config, field);
      this.hud.driverSaid.length = 0;
      this.notes = this.career && config.kind === 'race' && !run ? new RaceNotes(this.engine) : null;
      this.hud.setEngineer(this.engineerName());
      // `?wet=0.8` forces the sky and soaks the road before the lights go out.
      //
      // Weather is stochastic, and a screenshot, a frame-time measurement or a
      // bug report that depends on it raining is otherwise a matter of hunting
      // for a seed — which measures the seed. The road still responds through
      // the ordinary drying model from that starting point, so what is shot or
      // timed is the real thing and not a special case. Only read from a deep
      // link, so nothing in the game can reach it.
      const wetParam = Number(new URLSearchParams(window.location.search).get('wet'));
      if (Number.isFinite(wetParam) && wetParam > 0) {
        this.engine.weather.forceRain(clamp(wetParam, 0, 1), true);
      }
      if (run) run.begin(this.engine);
      else {
        this.applyStrategy(this.engine);
        this.engine.fitStartingTyres();
        this.applyPlayerSetup(this.engine);
        if (this.career) prepareCars(this.engine, this.playerDriverId(), this.career.ready);
      }
      this.applyAids();
      this.input.setOwnGears(this.settings.manualGears);
      // Before the slow part, so somebody is already talking while the circuit is built.
      this.audio.setSuspended(false);
      const told = this.career && config.kind === 'race' && !config.sprint && !run ? toldBefore(this.career.state) : null;
      const show = this.wantsShow(config);
      await this.voices.begin(this.engine, this.storyRun !== null, told, show);
      // A fresh session is a fresh chance to crash.
      this.retirementShown = false;
      this.flagShown = false;
      this.show?.dispose();
      this.show = null;
      this.finish?.dispose();
      this.finish = null;
      this.photo?.dispose();
      this.photo = null;
      this.replayScreen?.dispose();
      this.replayScreen = null;
      this.renderer.watching = false;
      this.replay = new Replay(this.engine);
      this.ghost = this.openGhost(this.engine);
      this.spectating = false;
      this.retiredAt = 0;
      // The rubbered-in racing line, rasterised from this circuit's spline into
      // the shared surface map. Done before the track mesh is built so the
      // asphalt has it the first frame it is drawn.
      // ...and, from the same call, where water collects on it. The drainage
      // field is the simulation's own, derived from this circuit's elevation,
      // so the puddle the player can see and the puddle the car aquaplanes in
      // are the same puddle.
      setRubberLine(this.engine.track, this.engine.weather.surface.drainage);
      this.renderer.loadSession(this.engine);
    this.renderer.setRacingLineVisible(this.settings.racingLine);
      this.audio.configureForTrack(def.scenery, this.engine.weather.wetness);
      this.audio.setSuspended(false);
      this.audio.setPaused(this.clock.paused);
      this.renderer.director.setMode(this.settings.cameraMode as CameraMode);
      this.hud.setCameraLabel(this.renderer.director.modeLabel);
      this.hud.setCameraMode(this.renderer.director.mode);
      // The list of keys, the first time anybody drives. After that it is on H.
      this.helpVisible = !this.settings.helpSeen && !config.school && !run;
      this.helpAfterTitle = !this.settings.helpSeen && !!run && run.config.standingStart === true;
      this.helpShownAt = performance.now();
      this.hud.setHelpVisible(this.helpVisible, this.controlList());
      // A driving lesson shows its own keys, so the first race still has the card to come.
      if (this.helpVisible || this.helpAfterTitle) {
        this.settings.helpSeen = true;
        this.saves.saveSettings(this.settings);
      }
      this.school?.dispose();
      this.school = config.school ? this.openSchool() : null;
      this.hud.lesson = this.school !== null;
      this.practice?.dispose();
      this.practice = this.openPractice(config);
      const first = this.engine.playerCar ?? this.engine.cars[0];
      if (first) await this.renderer.prepare(this.engine, first);
      this.clock.reset();
      this.clock.paused = false;
      this.input.menuOpen = false;
      this.building = false;
      this.setLoading(false);
      this.setScreen('racing');
      if (show) this.openShow(this.engine);
    }).catch((err: unknown) => {
      console.error(err);
      this.building = false;
      this.setLoading(false);
      showFatal('The circuit could not be built.', String(err), () => {
        // Or the next race would be run by the story's rules.
        this.story.leave();
        this.closeSession();
        this.showMenu();
      });
    });
  }

  private helpAfterTitle = false;

  /** The moment of the story that is being driven. */
  private storyRun: StoryRun | null = null;

  /** The people in the story, out loud. With no recording of a line, its words are on the screen. */
  private storyVoices: StoryVoices | null = null;
  private people(): StoryVoices {
    if (!this.storyVoices) this.audio.host(this.storyVoices = new StoryVoices(this.audio.voices));
    this.storyVoices.you = this.settings.voices.driver === 'woman' ? 'f' : 'm';
    return this.storyVoices;
  }
  private readonly speakStory: Speak = (line) => this.people().speak(line);

  /** The player's own driver in Kestrel's colours, and the voice they speak with. */
  private storyYou(): StoryHost['you'] {
    const game = this;
    return {
      draw: (at) => {
        const p = game.profiles.active, team = getTeam('kestrel');
        const helmet = p?.helmet ?? defaultHelmet(19);
        const look = { colour: team.colour, accent: team.accent, name: 'KESTREL', number: 19 };
        buildDriverView(at, () => {
          const picture = framed(driverPicture(helmet, { suit: team.colour, accent: team.accent, number: 19, pose: 'arms' }));
          picture.classList.add('portrait');
          return picture;
        }).show(p?.face ?? null, look, helmet);
      },
      get voice() { return game.settings.voices.driver; },
      setVoice: (v) => { game.settings.voices.driver = v; game.saves.saveSettings(game.settings); },
    };
  }

  /** Nineteen Letters. It knows its own order; this lends it the game. */
  private readonly story = new StoryMode({
    app: document.getElementById('app') as HTMLElement,
    loading: document.getElementById('loading') as HTMLElement,
    hud: () => this.hud,
    difficulty: () => this.settings.aiDifficulty,
    name: () => {
      const p = this.profiles.active;
      return p ? { firstName: p.firstName, lastName: p.lastName, code: p.code, nationality: p.nationality } : undefined;
    },
    you: this.storyYou(),
    editDriver: (back) => {
      const p = this.profiles.active;
      this.showDriverCreate({ editing: p?.id, back });
    },
    paused: () => this.clock.paused,
    freeze: () => { this.clock.paused = true; this.input.menuOpen = true; this.syncAudio(); },
    enter: () => { this.dropCareer(); this.setScreen('event'); this.screenRoot.replaceChildren(); this.disposeStage(); },
    launch: (run) => {
      this.storyRun = run;
      this.weekend = [run.config];
      this.weekendIndex = 0;
      this.launchSession(run.def.id);
    },
    unload: () => {
      this.storyRun = null;
      this.closeSession();
      this.setScreen('event');
      this.screenRoot.replaceChildren();
    },
    page: (opts) => this.page({ ...opts, tab: 'Story' }),
    settings: (back) => this.showSettings(back),
    menu: () => { this.story.leave(); this.showMenu(); },
  }, {
    playScene: stagedScenes(document.getElementById('app') as HTMLElement, {
      low: () => this.renderer.menuQuality === 'low', helmet: () => this.profiles.active?.helmet, face: () => this.profiles.active?.face, speak: this.speakStory, sound: this.audio.room,
      you: () => { const p = this.profiles.active; return p ? p.firstName + ' ' + p.lastName : undefined; },
    }),
    speak: this.speakStory,
  });

  /** Somewhere to learn: an empty circuit, no clock, nothing at stake. */
  private startSchool(): void {
    this.dropCareer();
    this.forgetWeekend();
    this.weekend = [this.sessionConfig('practice', 'Driving school', SCHOOL_CIRCUIT, 3600, 0, {
      conditions: 'dry',
      participants: [playerIndexIn(this.quickField(), this.quickSeat.id)],
      school: true,
    })];
    this.weekendIndex = 0;
    this.launchSession(SCHOOL_CIRCUIT);
  }

  /** What the engineer wants from this practice, if there is anything left to do. */
  private openPractice(config: SessionConfig): PracticeCard | null {
    const w = this.resumableWeekend();
    const career = this.career;
    if (!career || !w || config.kind !== 'practice' || (w.jobs ?? []).length >= JOB_IDS.length) return null;
    return new PracticeCard({
      parent: document.getElementById('app') as HTMLElement,
      name: this.engineerName(),
      circuitId: w.circuitId,
      key: () => this.skipKey(),
      laps: jobLaps(this.weekend.filter((s) => s.kind === 'practice').length),
      done: w.jobs ?? [],
      onEarned: (job) => {
        w.jobs = [...(w.jobs ?? []), job];
        if (this.engine) prepareCars(this.engine, this.playerDriverId(), career.ready);
        this.saveCareer();
      },
      onEnd: () => this.finishSession(),
    });
  }

  private openSchool(): DrivingSchool {
    const aids = resolveAids(this.settings.aids, this.settings.aidOverrides);
    // The circuit goes too. It stayed loaded behind the menu.
    const leave = (go: () => void): void => {
      this.keepPace();
      this.renderer.unloadSession();
      this.engine = null;
      this.forgetWeekend();
      go();
    };
    return new DrivingSchool({
      parent: document.getElementById('app') as HTMLElement,
      autoBrake: aids.braking === 2,
      keys: () => {
        const from = this.input.lastSource;
        const pad = (a: ButtonAction): string => this.padButton(a);
        if (from === 'gamepad') {
          const wheel = this.input.gamepads.profileFor(this.input.gamepadSettings)?.deviceClass === 'wheel';
          return {
            ...(wheel ? { throttle: 'the accelerator', brake: 'the brake pedal', steer: 'Turn the wheel' }
              : { throttle: 'the right trigger', brake: 'the left trigger', steer: 'Use the left stick' }),
            battery: pad('ers'), drs: this.overrideKey(), camera: pad('camera'), pit: pad('pit'), tyre: pad('pitTyre'), confirm: pad('pitConfirm'), skip: this.skipKey(),
          };
        }
        if (from === 'touch' || from === 'tilt') {
          return {
            throttle: 'Throttle', brake: 'Brake', steer: from === 'tilt' ? 'Turn the phone like a steering wheel' : 'Slide your left thumb, anywhere on the left,',
            battery: 'Battery', drs: this.overrideKey(), camera: 'the camera button', pit: 'Pit', tyre: 'a tap', confirm: 'Fit these', skip: '',
          };
        }
        return { throttle: '↑', brake: '↓', steer: 'Use ← and →', battery: 'E', drs: this.overrideKey(), camera: 'C', pit: 'L', tyre: 'T', confirm: 'Enter', skip: 'K' };
      },
      speak: (key, waits) => {
        const me = this.engine?.playerCar, turns = radio(key);
        if (me && turns.length > 0) this.hud.sayRadio(me, turns, 'info', !waits);
      },
      onRace: () => leave(() => this.showSessionSelect(true)),
      onLeave: () => leave(() => this.showMenu()),
    });
  }

  /** What to hold for Override, in the words of whatever is in the player's hands. */
  private overrideKey(): string {
    const byHand = this.input.wings === 'hand';
    const from = this.input.lastSource;
    if (from === 'gamepad') return this.padButton(byHand ? 'overtake' : 'drs');
    if (from === 'touch' || from === 'tilt') return byHand ? 'Battery' : 'Override';
    return byHand ? 'Q' : 'Shift';
  }

  /** Times the player has been told what Override is for. Once they have used it they know. */
  private overrideTold = 0;
  private overrideWas = false;

  private tellOverride(engine: RaceEngine, player: CarEntry): void {
    const { overrideReady, overrideActive } = player.physics;
    if (overrideActive) this.overrideTold = 3;
    if (overrideReady && !this.overrideWas && this.overrideTold < 3 && engine.config.kind === 'race' && !this.finish) {
      this.overrideTold++;
      this.hud.tellOverride('You are close: hold ' + this.overrideKey() + ' for full power', 5000);
    }
    this.overrideWas = overrideReady;
  }

  /**
   * Puts the chosen driving aids on the car, now and mid-session alike.
   *
   * They act inside the engine at 120Hz. The input layer's own per-frame
   * versions stay off: two limiters on one pedal argue with each other.
   */
  private applyAids(): void {
    const aids = resolveAids(this.settings.aids, this.settings.aidOverrides);
    if (this.engine) this.engine.playerAids = aids;
    this.input.config.tractionAssist = false;
    this.input.config.brakingAssist = false;
    // The steering aid already scales itself to what the tyres have at speed.
    this.input.config.speedSensitiveSteering =
      aids.steering === 0 && this.settings.speedSensitiveSteering;
    this.input.wings = this.engine?.playerCar?.physics.spec.rules === 'junior' ? 'drs'
      : this.settings.manualWings ? 'hand' : 'auto';
  }

  /**
   * Hands the player's chosen setup to the car the engine just built.
   *
   * The engine gives every car the engineers' baseline for the circuit, which is
   * what the AI runs. If the player has been to the setup screen, their sheet
   * replaces it here — rebuilding the spec through the same `applySetup` the
   * baseline went through, so the two are directly comparable and the player is
   * genuinely racing the car they configured.
   *
   * Fuel is deliberately NOT taken from the sheet: the session decides it (a
   * race is fuelled for the distance, qualifying runs light), and letting the
   * setup screen override that would let a player start a Grand Prix on fumes.
   */
  private applyPlayerSetup(engine: RaceEngine): void {
    const car = engine.playerCar;
    const setup = this.playerSetup;
    if (!car || !setup) return;

    car.setup = { ...setup, fuelLoadL: car.setup.fuelLoadL };
    const spec = applySetup(specForTeam(car.team.performance), car.setup);
    car.physics.setSpec(spec);

    // A RACE'S starting tyre is not this screen's to set. It is the first stint
    // of the strategy, written by `applyStrategy`, which runs immediately
    // before this — and this used to run afterwards and overwrite it from a
    // separate chip row, which is how a player who chose a soft-start strategy
    // could arrive on the grid on mediums with nothing telling them so. Outside
    // a race there is no plan, and the choice is genuinely this one.
    if (this.playerCompound && engine.config.kind !== 'race') {
      car.compound = this.playerCompound;
      car.usedCompounds.length = 0;
      car.usedCompounds.push(this.playerCompound);
      // Fitted, not just recorded — the tire model owns the grip curve, the
      // wear rate and the temperature window that the compound selects.
      car.physics.frontTires.fit(this.playerCompound, 80);
      car.physics.rearTires.fit(this.playerCompound, 80);
    }

    if (import.meta.env?.DEV) {
      const baseline = applySetup(specForTeam(car.team.performance), car.setup);
      console.info(
        '[setup] player car rebuilt: cl=' + spec.clBase.toFixed(3) +
        ' cd=' + spec.cdBase.toFixed(3) +
        ' aeroFront=' + spec.aeroBalanceFront.toFixed(3) +
        ' brakeFront=' + spec.brakeBalanceFront.toFixed(2) +
        ' top gear=' + baseline.gearRatios[7].toFixed(2) +
        ' tyre=' + car.compound,
      );
    }
  }

  /** The player's own thumb, on a button that the car itself would not show. */
  private pressWheel(word: 'R' | 'BOX' | 'OK'): void {
    if (this.engine) this.renderer.pressWheel(this.engine.config.playerIndex, word);
  }

  /**
   * Calls the player in, or waves off the call.
   *
   * Also reports it on the radio, because a pit call the driver cannot see the
   * state of is a pit call they will press twice.
   */
  private togglePitRequest(): void {
    const engine = this.engine;
    const car = engine?.playerCar;
    if (!engine || !car) return;
    // In the box, or on the way out of it, there is nothing left to call or call off.
    if (car.inPitBox || (car.inPitLane && car.servicedThisVisit)) return;
    const on = !car.pitRequested;
    this.pressWheel('BOX');
    engine.requestPit(car, on);
    // Waved off on the way down the lane: straight through and out.
    if (car.inPitLane && !car.pendingServePenalty()) car.pitTransitOnly = !on;
    engine.raceControl.log(
      on ? (engine.pitCallTooLate(car) ? 'Too late for this lap. We will be ready for you next time round.' : 'Copy, box this lap. We are ready for you.')
        : 'Stay out, stay out.',
      'info', engine.time, car.index,
      { feed: 'team' },
    );

    // Calling for a stop is the moment to decide what the stop IS. Cancelling
    // it puts the sheet away — a tyre choice for a stop that is not happening is
    // a panel taking up the left of the screen for nothing. The sheet itself is
    // opened by `updatePitPrompt` off the car's state on the next frame, so
    // there is one place that decides whether it is on screen.
    if (!on) {
      clearPitOrder(car);
      this.pitPrompt.close();
      this.hud.setPitSheetOpen(false);
    }
  }

  // =======================================================================
  // Pause and abandon
  // =======================================================================

  /**
   * The pause menu.
   *
   * This exists because there was no way out of a session. Pause froze the
   * simulation and drew nothing, so the game looked like it had hung, and the
   * only routes back to the menu were finishing the session or reloading the
   * page — a fifty-seven lap Grand Prix with the exit disabled.
   *
   * It is built here, in the app shell, rather than in the HUD, because the HUD
   * is the instrument cluster of a car that is being driven and this is the
   * question of whether to keep driving it at all. It also means the overlay
   * survives independently of whatever the HUD is doing.
   */
  /**
   * What the pause menu offers, rebuilt each time it opens.
   *
   * The menu itself lives in `ui/PauseMenu`; what belongs HERE is the set of
   * things it can do, because every one of them is a decision about the app's
   * state rather than about the card on screen — restarting rebuilds the
   * session, settings has to know where to come back to, and quitting throws a
   * weekend away.
   *
   * Resume and Abandon were the whole menu before this. Restart is here because
   * the commonest reason to reach for pause mid-session is that the last thirty
   * seconds went badly, and the only remedy on offer was to abandon the weekend.
   * Settings is here because assists and difficulty are exactly what a player
   * wants to change when a session is going wrong, and reaching them through the
   * main menu meant throwing the session away to get to them.
   */
  private setPaused(paused: boolean): void {
    // Only meaningful on track. Pausing the menu would be an odd thing to offer.
    if (paused && this.screen !== 'racing') return;
    this.clock.paused = paused;
    this.input.menuOpen = paused;
    this.syncAudio();

    if (!paused) { this.pauseMenu.hide(); return; }

    const engine = this.engine;
    if (!engine) return;
    const player = engine.playerCar;
    const circuitId = engine.track.def.id;
    const rc = engine.raceControl;

    // The flag state is on the card because it is the thing a player pausing
    // mid-incident most needs to remember when they come back.
    const flag =
      rc.sessionFlag === 'red' ? 'Red flag'
      : rc.neutralisation === 'formation' ? 'Formation lap'
      : rc.neutralisation === 'safety-car' ? 'Safety car'
      : rc.neutralisation === 'vsc' ? 'Virtual safety car'
      : player
        ? { green: 'track clear', yellow: 'yellow flag', 'double-yellow': 'double yellow flag' }[
          rc.signalAt(player.s) as string] ?? rc.signalAt(player.s).replace('-', ' ')
        : 'track clear';

    const totalLaps = engine.config.laps || engine.track.def.raceLaps;
    // Nobody is racing anybody in a lesson.
    const status = player && !engine.config.school
      ? 'P' + player.position + ' of ' + engine.cars.length +
        (engine.config.kind === 'race'
          ? ' \u00b7 lap ' + currentLap(player, totalLaps) + ' of ' + totalLaps
          : ' \u00b7 best ' + formatLapTime(player.bestLapTime)) +
        ' \u00b7 ' + flag
      : flag;

    this.pauseMenu.show(
      {
        sessionName: engine.config.name,
        circuitName: engine.track.def.name,
        status,
        restartsLeft: this.restartsLeft(engine),
        keeps: this.resumableWeekend() !== null,
        story: this.storyRun?.goal,
        kind: engine.config.kind,
        help: {
          value: Object.keys(this.settings.aidOverrides).length ? '' : this.settings.aids,
          options: AID_PRESET_IDS.map((id) => ({ id, label: AID_PRESETS[id].label, note: AID_PRESETS[id].note })),
        },
      },
      {
        onResume: () => this.setPaused(false),
        onRestart: () => (this.storyRun ? this.story.again() : this.restartSession(circuitId)),
        onSettings: () => this.settingsFromPause(),
        onPhoto: () => this.openPhotoMode(),
        onReplay: this.canReplay ? () => this.openReplay() : undefined,
        onHelpDetail: () => { this.settingsTab = 'driving'; this.settingsFromPause(); },
        onHelp: (id) => {
          this.settings.aids = aidPreset(id).id;
          this.settings.aidOverrides = {};
          this.applyAids();
          this.saves.saveSettings(this.settings);
        },
        onRecover: player && !player.retired && !player.finished && !player.inPitLane
          ? () => { engine.rescuePlayer(); this.setPaused(false); }
          : undefined,
        onEndPractice: engine.config.kind === 'practice' && this.resumableWeekend()
          ? () => { this.setPaused(false); this.finishSession(); } : undefined,
        onQuit: () => this.abandonSession(),
        onRetire: engine.config.kind === 'race' && !this.storyRun && player && !player.retired && !player.finished
          ? () => this.retireByChoice(engine, player) : undefined,
      },
    );
  }

  /**
   * How often this session may still be started again. Null for as often as you
   * like: practice, and anything outside a championship, decides nothing.
   */
  private restartsLeft(engine: RaceEngine): number | null {
    const w = this.career?.state.weekendInProgress;
    if (!w || !this.resumableWeekend() || engine.config.kind === 'practice') return null;
    return Math.max(0, RESTARTS_PER_WEEKEND - (w.restarts ?? 0));
  }

  /**
   * Writes down how the session stands: when it starts, each time the player
   * finishes a lap, and the moment they are out of it.
   */
  private noteSession(engine: RaceEngine, player: CarEntry): void {
    const w = this.resumableWeekend();
    const { kind, laps } = engine.config;
    if (!w || kind === 'practice' || !(kind === 'race' ? engine.started : player.leftThePits)) return;
    const was = w.running;
    const lap = kind === 'race' ? clamp(player.lap - 1, 0, laps) : 0;
    if (was && was.lap === lap && was.out.includes(player.driver.id) === player.retired) return;
    w.running = {
      index: this.weekendIndex,
      lap,
      laps: kind === 'race' ? laps : 0,
      order: engine.standings.filter((c) => !c.retired).map((c) => c.driver.id),
      out: engine.standings.filter((c) => c.retired).map((c) => c.driver.id),
      wet: engine.weather.hasRained,
      engineBroke: player.retired && isEngineFailure(player.retirementReason),
    };
    this.saveCareer();
  }

  /** Second goes still to be had this weekend. */
  private goesLeft(w: WeekendProgress): number {
    return Math.max(0, RESTARTS_PER_WEEKEND - (w.restarts ?? 0));
  }

  /** What happened to a session that was left part-way, and what can be done about it. */
  private leftWords(w: WeekendProgress): string {
    const r = w.running;
    if (!r) return '';
    const goes = this.goesLeft(w);
    const cost = 'uses ' + (goes === 1 ? 'your last restart' : 'one of your ' + goes + ' restarts');
    if (!r.laps) {
      return 'You left this session before it finished. ' + (goes ? 'Going out again ' + cost + '.'
        : 'You have no restarts left, so it has to be run without you.');
    }
    const place = r.order.indexOf(this.playerDriverId()) + 1;
    return 'You left this race ' + (r.lap === 0 ? 'on the first lap' : 'after ' + r.lap + ' of ' + r.laps + ' laps')
      + (place > 0 ? ', in ' + nth(place) + '. ' : ', when you were already out of it. ')
      + (goes ? 'Starting it again ' + cost + '. \u201cFinish the race\u201d '
        + (place > 0 ? 'works out the rest from where you were.' : 'lets the others finish without you.')
        : 'You have no restarts left, so ' + (place > 0 ? 'the rest is worked out from where you were.'
          : 'the others finish it without you.'));
  }

  /** Works out the rest of a race that was left, and goes on as if it had been skipped. */
  private finishLeftRace(): void {
    const career = this.career;
    const w = this.resumableWeekend();
    if (!career || !w?.running) return;
    this.loadWeekend(w);
    if (this.weekend[this.weekendIndex]?.sprint) { this.workOutSprint(w.running); return; }
    const result = career.simulatePlayerRound({ grid: this.decidedGrid() ?? undefined }, w.running);
    this.forgetWeekend();
    career.recordPlayerRound(result);
    this.saveCareer();
    this.showPodium(result, () => this.afterRace(result));
  }


  private restartSession(circuitId: string): void {
    const engine = this.engine;
    if (engine && this.restartsLeft(engine) === 0) return;
    this.setPaused(false);
    this.keepPace();
    this.renderer.unloadSession();
    this.engine = null;
    this.pitPrompt.close();
    this.hud.setPitSheetOpen(false);
    this.showSeen = true;
    this.launchSession(circuitId);
  }

  /** The driver's own decision to stop. The others race on and the result counts. */
  private retireByChoice(engine: RaceEngine, player: CarEntry): void {
    void ask('Retire the car?',
      'Your race ends here and you score nothing. The others finish it, and the result counts.',
      'Retire the car').then((yes) => {
      if (!yes || this.engine !== engine) return;
      player.retire('Retired by the team', engine.time);
      player.physics.stop();
      // Into the garage, not a wreck on the road for the marshals and a safety car.
      player.recovery.done = true;
      player.recovered = true;
      player.cleared = true;
      this.retirementShown = true;
      this.setPaused(false);
      this.runOutToTheFlag(() => this.finishSession());
    });
  }

  /** True while Settings is open over a session that is only paused. */
  private visiting = false;

  /** Settings, with Back leading into the paused session rather than the main menu. */
  private settingsFromPause(): void {
    // The menu is hidden rather than dismissed: the session is still there.
    this.pauseMenu.hide();
    this.visiting = true;
    this.showRetirementBar(false);
    this.showSettings(() => {
      this.visiting = false;
      this.showRetirementBar(true);
      this.setScreen('racing');
      this.setPaused(true);
    });
  }

  /** Opens the pause menu. Wired to the HUD button and to `P`/`Escape`. */
  private openPauseMenu(): void {
    this.setPaused(true);
  }

  private closePauseMenu(): void {
    this.setPaused(false);
  }

  // =======================================================================
  // Retirement
  // =======================================================================

  /**
   * Tells the player their session is over, and why.
   *
   * This screen exists because there was nothing here at all. A car written off
   * against a barrier was retired by the race engine, marked recovered on the
   * same frame, and stopped being drawn — so from the driver's seat the entire
   * experience of ending your race was that the world went quiet and the car
   * disappeared. No message, no classification, no way forward; the player was
   * left holding a controller that no longer did anything, on a circuit they
   * were no longer on. Reported twice, in the player's own words: "it just poof
   * gone."
   *
   * What it says is modelled on what actually happens to a driver. They are
   * told it is over, they are told what broke, and then they are asked what
   * they want to do next. The three answers are the three real ones: leave,
   * take the session again, or stay and watch the race you are no longer in.
   */
  private retireOverlay: HTMLElement | null = null;
  /**
   * The numbers, when the player has asked for them.
   *
   * Separate from `retireOverlay` because they are two different things with
   * two different lifetimes: the corner bar stands from the accident until the
   * player decides, and this appears and disappears underneath it as often as
   * they press `Continue`.
   */
  private retireStatus: HTMLElement | null = null;
  /** True once the overlay has been raised for the current session. */
  private retirementShown = false;
  /** Set when the player dismisses the overlay to keep watching. */
  private spectating = false;

  /** From here the cameras follow the race. Only your own car has a cockpit to sit in. */
  private watchTheOthers(): void {
    this.spectating = true;
    const d = this.renderer.director;
    if (!isOnboardMode(d.mode)) return;
    d.setMode('chase');
    this.hud.setCameraLabel(d.modeLabel);
    this.hud.setCameraMode(d.mode);
  }
  /** Session time at which the player's car retired, for the delay. */
  private retiredAt = 0;

  /**
   * Seconds between the accident and the screen.
   *
   * Not zero, and the reason is the whole point of this piece of work. The
   * moment of the crash is the moment the player most wants to see: the car
   * spearing into the barrier, the wing going over the top of it, the pieces
   * coming to rest. Covering that with a modal instantly is a second way of
   * taking the accident away from them. The delay is long enough to watch it
   * happen and short enough that nobody wonders whether the game has hung.
   */
  private static readonly RETIREMENT_DELAY_S = 2.6;

  private updateRetirement(engine: RaceEngine, player: CarEntry): void {
    if (!player.retired) {
      // A new session, or a car that has not yet come to grief.
      this.retirementShown = false;
      this.spectating = false;
      this.retiredAt = 0;
      this.hud.setRetired(false);
      return;
    }
    if (this.retirementShown || this.spectating) return;
    if (this.retiredAt === 0) this.retiredAt = engine.time;
    if (engine.time - this.retiredAt < Game.RETIREMENT_DELAY_S) return;

    this.retirementShown = true;
    this.retireOnTheRadio(engine, player);
  }

  /**
   * A race ending on the radio, with the decision in the corner.
   *
   *   "why do we still have this thing, I thought we talked about, remove the
   *    retired. its just a radio message about you having to retire and then
   *    top right continue or watch the race, and once the user presses continue
   *    the stats show up."
   *
   * Asked three times. What was there was a full-screen modal carrying the
   * cause, the worst component, the corner, the lap, the classification and a
   * bar chart of twelve damaged parts — filed at the player about two seconds
   * after an accident they were in, over the top of the car they most wanted to
   * be looking at. None of it is wrong and all of it is unasked for.
   *
   * So the shape is inverted. The principal says the one thing that matters
   * over the radio, the two decisions a retired driver actually has sit in the
   * top-right corner, and every number waits until `Continue` is pressed —
   * which lands on the same classification screen the end of a race lands on,
   * so there is one results screen in the game rather than two.
   *
   * THE CLOCK IS NOT PAUSED. The modal paused it, which froze nineteen cars
   * mid-race behind a card about the twentieth. `Watch the race` was offered by
   * a screen that had already stopped the race.
   *
   * QUALIFYING AND PRACTICE COME THROUGH HERE TOO, as of issue #33. They were
   * deliberately left on the full-screen panel because that panel had just been
   * rewritten against the 2026 regulations and the content was right. Issue #33
   * records that as a routing error rather than a decision: the user asked five
   * times for the takeover to go, and they meant everywhere. Not one word of the
   * regulation content was dropped — it moved. The principal says it, race
   * control rules on it (Art. B4.3.2, worded for a Lap Time Classified Session
   * rather than for a race), and every number waits in a corner sheet until
   * `Continue` is pressed. See `showRetirementStatus`.
   */
  private retireOnTheRadio(engine: RaceEngine, player: CarEntry): void {
    this.retireOverlay?.remove();
    this.retireStatus?.remove();
    this.retireStatus = null;

    // THE PIT SHEET GOES BEFORE ANYBODY SPEAKS, and this is a real bug rather
    // than tidiness. `Hud.raiseCard` opens with `if (this.pitSheetOpen) return`
    // — correctly, because "the radio stuff is being covered by the pit
    // options" is one of the reported complaints this HUD was built to answer.
    // But `updatePitPrompt` runs AFTER `updateRetirement` in the frame loop, so
    // on the frame the accident is announced the sheet is still open from the
    // previous one, and the principal's transmission was dropped on the floor.
    //
    // Measured: `probe:qualiretire` went red on "the principal has spoken — a
    // radio card is up" with everything else about the corner controls green.
    // It shows up in qualifying and not in a race because every practice and
    // qualifying session STARTS IN THE GARAGE — `pitLaneStart` — so
    // `pitDecisionPending` is true from the first frame and the sheet is
    // genuinely up when a driver goes off on their out-lap.
    //
    // Closing it is also simply right. A car in the gravel has no stop to make,
    // and `pitDecisionPending` says so itself the moment `retired` is set.
    this.pitPrompt.close();
    this.hud.setPitSheetOpen(false);
    this.hud.setRetired(true);

    const isRace = engine.config.kind === 'race';
    const phase = engine.config.qualifyingPhase;
    const isQualifying = engine.config.kind === 'qualifying' && !!phase;
    const reason = player.retirementReason || 'the car is beyond use';

    this.hud.sayRetirement(
      player, reason, Math.max(1, player.lap),
      // Race control's own words, and they are not the race's words. A driver
      // who stops in Q1 is not retired from anything: Art. B2.4.3a classifies
      // them on the lap they set and Art. B2.4.3b's three routes out of the
      // classification are the 107% rule, no time in Q1 and disqualification.
      // What the recovery costs them is Art. B4.3.2 — no further part in THE
      // SESSION, and Q1/Q2/Q3 are three periods of one session (Art. B2.4.2).
      isRace ? undefined : {
        text: 'CAR ' + player.driver.raceNumber + ' — NO FURTHER PART',
        offence: isQualifying ? 'RECOVERED — ART. B4.3.2' : 'CAR RECOVERED',
        status: (isQualifying ? 'NO FURTHER PART IN QUALIFYING' : 'SESSION OVER')
          + ' · ' + reason.toUpperCase(),
      },
    );

    const bar = this.el('div', 'retirebar', document.getElementById('app') as HTMLElement);
    // The two answers a driver in a barrier actually has. Named as the thing
    // that happens: `Continue` goes to the numbers, watching keeps the cameras
    // running on the session that is still going on around them.
    const act = (label: string, cls: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.className = 'btn ' + cls;
      b.textContent = label;
      b.addEventListener('click', onClick);
      bar.appendChild(b);
    };
    if (isRace) {
      // `Continue` RUNS THE RACE OUT FIRST. It used to call `finishSession` on
      // the spot, which reads `engine.standings` — the live running order of a
      // Grand Prix the other nineteen cars are still in the middle of — and
      // hands it to `recordPlayerRound` as the round's result. A player who
      // retired on lap 4 of 57 published a classification of a race nobody had
      // finished, and a career championship was scored from it. Issue #56.
      //
      // THIS IS A CAREER-DATA DECISION AND IT IS DELIBERATE. The alternative was
      // cheaper: keep classifying from where the race stood. It is not faster,
      // it is WRONG DATA — points awarded on an order that never existed, to a
      // field that had not finished. A championship is the sum of what happened,
      // so the only honest thing to record is what happened. The player's own
      // retirement survives either way: running the race out does not un-retire
      // them, it lets the other nineteen finish the race they were in.
      //
      //   "also like even tho I DNF doesn't mean that the rest weren't able to
      //    get a time classification, just make the simulation up or something,
      //    ykwim"
      //
      // The cost is real and is stated rather than hidden: a full-distance Grand
      // Prix run out from lap 4 is minutes of wall clock, not seconds — see
      // PROJECT.md §6 for the measurement. `runOutToTheFlag` puts a progress
      // screen up with `Watch it instead` on it, so the player is never held
      // without a way out, and `Watch the race` beside this button is the same
      // race at the same speed with the cameras on.
      act('Continue', 'primary', () => {
        this.dismissRetirement();
        this.runOutToTheFlag(() => this.finishSession());
      });
      if (this.canReplay) act('Replay', 'ghost', () => this.openReplay());
      act('Watch the race', 'ghost', () => {
        this.watchTheOthers();
        this.dismissRetirement();
      });
    } else {
      // "once the user presses continue you can check the stats and shit" —
      // so Continue opens the numbers rather than ending anything. In an LTCS
      // there is nothing to end: nineteen other cars are still setting times
      // and the classification is provisional until they stop.
      act('Continue', 'primary', () => this.showRetirementStatus(engine, player));
      act(isQualifying ? 'See out ' + engine.config.name : 'See out the session',
        'ghost', () => {
          this.watchTheOthers();
          this.dismissRetirement();
        });
    }

    this.retireOverlay = bar;
    window.requestAnimationFrame(() => bar.classList.add('shown'));
  }

  /**
   * The numbers, on request, in the corner — never over the top of the game.
   *
   *   "why is this shit back I thought we said to not have this retirement
   *    bullshit??"
   *
   * Asked five times. What this replaces is a full-bleed, blurred, CLOCK-PAUSING
   * takeover headed SESSION OVER, filed at the player two seconds after an
   * accident they were in. Every fact on it was correct — that is the trap this
   * screen kept falling into, and why it survived four previous requests to
   * remove it. Correct content in a presentation nobody asked for is still the
   * wrong screen.
   *
   * So EVERY STRING SURVIVES and the frame around them does not. No overlay
   * element, no backdrop, no blur, no pause: a sheet pinned under the corner
   * controls, the width of a phone's short edge, with the session running
   * behind it. That last part is not cosmetic. In an LTCS the session is NOT
   * over — only the player's part in it is — and the old panel proved it by
   * freezing nineteen other cars mid-run behind a card about the twentieth.
   */
  private showRetirementStatus(engine: RaceEngine, player: CarEntry): void {
    // Second press closes it. The corner control is the only way in and out, so
    // it has to work in both directions or `Continue` becomes a one-way door
    // onto a sheet with no obvious dismissal.
    if (this.retireStatus) {
      this.retireStatus.remove();
      this.retireStatus = null;
      return;
    }

    // WHICH SESSION THIS IS, which is the whole of what this screen got wrong.
    //
    // A race and a Lap Time Classified Session end differently for a driver who
    // stops, and this screen used to speak only the race's language: RETIRED,
    // "better luck next time", "CLASSIFIED: P20 — DNF", END SESSION. Shown to a
    // player who had just set the fastest lap of Q1 that is four false
    // statements in a row. Their session was over, but their lap was not
    // deleted, they were not classified twentieth, they were not out of the
    // weekend, and there was nothing to wish them better luck about — they were
    // provisionally quickest of the twenty.
    //
    // A race never reaches this sheet — `retireOnTheRadio` answers the race on
    // the radio and sends `Continue` straight to the classification — so the
    // race's own words are not restated here. They were, in an `isRace` branch
    // that had been unreachable since issue #16, which is the `TIER_INFO.carPace`
    // pattern §6 has caught twice.
    const phase = engine.config.qualifyingPhase;
    const isQualifying = engine.config.kind === 'qualifying' && !!phase;

    // Where the driver stands in the segment they were running, on the SAME
    // sort the board and the grid use — so this screen cannot disagree with the
    // classification the player sees ninety seconds later.
    const segment = rankSegment(engine.participants);
    const row = segment.indexOf(player) + 1;
    const advancing = engine.config.advancing;
    const inTheCut = advancing === undefined || (row > 0 && row <= advancing);
    const hasLap = player.bestLapTime > 0;
    const fastestOfAll = engine.fastestLap();
    const mineIsFastest = hasLap && !!fastestOfAll && fastestOfAll.car === player;

    // THE SHEET IS THE CARD, with no overlay wrapping it. The element that used
    // to sit around this one was `inset: 0` with a radial scrim and a 2px
    // backdrop blur, and it is the whole of what the user has been asking to
    // remove — the card inside it was never the complaint.
    const card = document.createElement('div');
    card.className = 'retire-sheet';
    this.el('div', 'retire-flag', card);
    const body = this.el('div', 'retire-body', card);

    this.el('div', 'retire-tag', body, engine.config.name + ' · ' + engine.track.def.name);
    // The headline is the fact the driver most needs and, in a practice or
    // qualifying session, it is not the accident. The accident is on the screen
    // behind this one — which is now literally true, because there is nothing
    // between this sheet and the circuit. What they cannot see is whether the
    // lap survived it.
    this.el('div', 'retire-title is-standing', body,
      hasLap ? 'Your lap stands' : 'Session over');

    // The player's own words for what this screen should say. It acknowledges
    // the accident before it explains it, because that is the order a person
    // needs those two things in.
    const lede = this.el('div', 'retire-lede', body);
    const reason = escapeHtml(player.retirementReason || 'the car is beyond use');
    if (hasLap) {
      // Qualifying is not a race and has no DNF in it: Art. B2.4.3a classifies
      // a driver on the best time they set, and Art. B2.4.3b's three routes out
      // of the classification are the 107% rule, no time in Q1 and
      // disqualification. An accident is none of them.
      lede.innerHTML =
        'Your ' + escapeHtml(engine.config.name) + ' is over — <strong>' + reason +
        '</strong>. Your lap still counts: <strong>' + formatLapTime(player.bestLapTime) +
        '</strong> stays on the board' +
        (mineIsFastest ? ', and it is still the quickest of the session.' : '.');
    } else {
      lede.innerHTML =
        'Your ' + escapeHtml(engine.config.name) + ' is over — <strong>' + reason +
        '</strong>, before you had finished a timed lap.';
    }

    const worst = player.damage.worst();
    // What happens NEXT, which for a practice or qualifying session is the
    // interesting part and used to be missing entirely.
    this.el('div', 'retire-sub', body,
      isQualifying
        // Art. B4.3.2: a car that stops away from the pit lane and receives
        // physical assistance takes no further part in THE SESSION — and Q1,
        // Q2 and Q3 are three periods of one session (Art. B2.4.2), so the
        // rest of qualifying is gone however quickly the crew work.
        ? 'A car the marshals have to fetch takes no further part in qualifying. ' +
          (hasLap ? 'You keep every place your lap earned, until somebody beats it. '
            : 'You keep every place your lap earned, and with no lap that is the back of the grid. ') +
          'The crew will have the car ready for the race.'
        : 'The crew take the car back to the garage and mend it. ' +
          'You lose the rest of practice, and nothing else.');

    // --- The facts ---------------------------------------------------------
    const facts = this.el('div', 'retire-facts', body);
    const fact = (label: string, value: string, tone = '') => {
      const row2 = this.el('div', 'retire-fact', facts);
      this.el('div', 'retire-fact-label', row2, label);
      this.el('div', 'retire-fact-value' + (tone ? ' ' + tone : ''), row2, value);
    };

    fact('Cause', player.retirementReason || 'Accident', 'is-bad');
    fact('Worst damage', COMPONENT_NAMES[worst.id], bandOf(worst.health) === 'critical' ? 'is-bad' : 'is-warn');
    // Corners have names on the circuits that have them; everywhere else, the
    // sector. "On circuit" told the player something they already knew.
    fact('Where', engine.track.cornerNameAt(player.s)
      || 'Sector ' + (player.currentSectorIndex + 1));

    // The lap first, because it is the thing that survived.
    fact(mineIsFastest ? 'Fastest lap of the session' : 'Your best lap',
      hasLap ? formatLapTime(player.bestLapTime) : 'No time set',
      hasLap ? (mineIsFastest ? 'is-hero' : '') : 'is-warn');
    // "As it stands", not "Classified": the session is still running behind
    // this card and cars still on the circuit can take the place off them.
    // Claiming a final position here would be the same species of lie as
    // claiming a DNF. It is now literally running — this sheet no longer
    // pauses the clock — so the wording and the behaviour finally agree.
    fact('As it stands',
      row > 0 ? 'P' + row + ' of ' + segment.length + ' in ' + engine.config.name
        : engine.config.name,
      row === 1 ? 'is-hero' : '');
    if (isQualifying && advancing !== undefined && phase) {
      fact('Q' + (phase + 1),
        inTheCut ? 'Through, on this order' : 'Outside the cut',
        inTheCut ? 'is-good' : 'is-warn');
    }
    // The cost of the accident, stated as the one thing it actually costs
    // (Art. B4.3.2) — and only where there is something left to be barred
    // from. In Q3 there is no rest of qualifying, so saying the driver takes
    // no further part in it would be technically true and completely useless.
    if (isQualifying && phase && phase < 3) {
      fact('Rest of qualifying', 'No further part', 'is-warn');
    }

    // --- What broke --------------------------------------------------------
    // Only the parts that took damage, worst first. A list of twelve components
    // that all read 100% is a list nobody reads.
    const hurt = COMPONENT_IDS
      .filter((id) => player.damage.health[id] < 0.995)
      .sort((a, b) => player.damage.health[a] - player.damage.health[b])
      .slice(0, 6);
    if (hurt.length > 0) {
      const parts = this.el('div', 'retire-parts', body);
      for (const id of hurt) {
        const health = player.damage.health[id];
        const row = this.el('div', 'retire-part', parts);
        this.el('div', 'retire-part-name', row, COMPONENT_NAMES[id]);
        const bar = this.el('div', 'retire-part-bar', row);
        const fill = this.el('div', 'retire-part-fill', bar);
        const band = bandOf(health);
        fill.style.width = Math.round(health * 100) + '%';
        fill.style.background =
          band === 'critical' ? 'var(--race-red-hi)'
          : band === 'damaged' ? 'var(--amber)'
          : band === 'worn' ? '#9fb0c4' : 'var(--mint)';
        this.el('div', 'retire-part-pct', row, Math.round(health * 100) + '%');
      }
    }

    // --- Where to go next --------------------------------------------------
    const actions = this.el('div', 'retire-actions', body);
    const act = (label: string, cls: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.className = 'btn ' + cls;
      b.textContent = label;
      b.addEventListener('click', onClick);
      actions.appendChild(b);
    };

    // In an LTCS the session is NOT over — only the player's part in it is.
    // Nineteen other cars are still setting times, and the classification this
    // sheet has just quoted is provisional until they stop. So the primary
    // action is to let the session reach its flag, which is both what really
    // happens to a driver watching from the garage and the only path that
    // produces an honest result.
    //
    // "End session" as a primary action was race language, and it was worse
    // than wrong here: it froze the other cars' running mid-run and then
    // published the truncated order as the segment's classification.
    act(isQualifying ? 'See out ' + engine.config.name : 'See out the session',
      'primary', () => {
        this.watchTheOthers();
        this.dismissRetirement();
      });

    // AND SO IS THIS ONE, NOW.
    //
    //   "also like even tho I DNF doesn't mean that the rest weren't able to
    //    get a time classification, just make the simulation up or something,
    //    ykwim"
    //
    // Which is simply true of the sport, and this button used to deny it. It
    // called `finishSession` on the spot, so the order it published was
    // whatever the board happened to read at the moment of the accident.
    // Measured on a 720s Q1 at Bahrain with the player retired at t=90s:
    // **0 of 20 cars had set a lap**, so the grid it produced was garage
    // release order wearing a classification's clothes. Run on to the flag from
    // that same state and 19 of the 20 have a time — everyone except the driver
    // who stopped. The other cars were never the problem.
    //
    // So it runs the remainder rather than truncating it. Not invented numbers:
    // the same engine, the same twenty cars, stepped with nothing drawn. See
    // `runOutToTheFlag`.
    act('Run it out to the flag', 'secondary', () => {
      this.dismissRetirement();
      this.runOutToTheFlag(() => this.finishSession());
    });
    const again = this.restartsLeft(engine);
    if (again !== 0) {
      act('Restart session' + (again === null ? '' : ' (' + again + ' left this weekend)'), 'secondary', () => {
        this.dismissRetirement();
        this.restartSession(engine.track.def.id);
      });
    }
    // Leaving a session you crashed out of would be a free second go at it.
    if (!this.resumableWeekend()) {
      act(this.career ? 'Back to the paddock' : 'Back to the menu', 'ghost', () => {
        this.dismissRetirement();
        this.abandonSession();
      });
    }

    this.el('div', 'retire-hint', body,
      'The others are still running. See it out to watch them, or run it out to skip ' +
      'to the result. The result is the same either way.');

    (document.getElementById('app') as HTMLElement).appendChild(card);
    this.retireStatus = card;
    // One frame before the class goes on, so the transition has a start state
    // to run from rather than being applied to an element that was born visible.
    window.requestAnimationFrame(() => card.classList.add('shown'));
  }

  /** Sound runs whenever somebody is there to hear it, except over a paused race. */
  private syncAudio(): void {
    this.audio.setSuspended(document.hidden);
    this.audio.setPaused(this.screen === 'racing' && this.clock.paused);
  }

  /** Out of the way for something that covers the track, and back again after it. */
  private showRetirementBar(on: boolean): void {
    for (const bar of [this.retireOverlay, this.retireStatus]) if (bar) bar.style.visibility = on ? '' : 'hidden';
  }

  private dismissRetirement(): void {
    this.retireOverlay?.remove();
    this.retireOverlay = null;
    this.retireStatus?.remove();
    this.retireStatus = null;
    this.hud.setRetired(false);
    // NOTHING ON THIS PATH PAUSES ANY MORE. The practice/qualifying card used
    // to, and unpausing here was the counterweight to it. Both are gone: a
    // retirement stops the player, not the session. Left in place because it is
    // still the state this has to leave — a session resumed frozen is the
    // failure this guards, and the pause menu is reachable from a corner bar.
    this.clock.paused = false;
    this.input.menuOpen = false;
    this.syncAudio();
  }

  /**
   * Leaves a session that is still running.
   *
   * In a championship the weekend is kept: the sessions already run stand, and
   * this one starts again when the player comes back. Nothing is classified,
   * because nothing was finished.
   */
  private finish: FinishSequence | null = null;
  /** The flag has been waved at the player once already this session. */
  private flagShown = false;

  /**
   * Holds the race on screen for a few seconds after the player's flag.
   *
   * The result used to replace the race on the frame it was decided, so a race
   * that somebody had spent an hour winning ended in the middle of a corner.
   */
  private updateFinish(engine: RaceEngine, player: CarEntry): void {
    if (this.finish) { this.finish.update(this.clock.frameDt); return; }
    const story = this.storyRun;
    if (this.flagShown || (story ? !story.flagged : engine.config.kind !== 'race' || engine.config.school
      || !player.finished || player.retired || player.disqualified || player.inPitLane)) return;
    this.flagShown = true;
    this.pitPrompt.close();
    this.hud.setPitSheetOpen(false);
    this.hud.setVisible(false);
    this.renderer.finishing = true;
    // Seen from outside, so the car is drawn whole whatever the player sat in.
    this.renderer.director.setMode('chase');
    const { track } = engine;
    const walls = engine.world.barrierOffsets, line = track.indexAt(0);
    const who = `${player.driver.firstName} ${player.driver.lastName}`;
    this.finish = new FinishSequence({
      host: this.canvas.parentElement ?? document.body,
      track,
      car: player,
      flag: this.renderer.flagPoint(),
      room: Math.min(...[walls.left[line], walls.right[line]].filter((w) => w > 0), 6),
      title: player.position === 1 ? `${who} wins` : `${who}, P${player.position}`,
      line: `${track.def.name}, ${engine.config.name}`,
      fade: () => !story && engine.over,
      paused: () => this.clock.paused,
      bare: !!story,
      hold: story ? () => story.speaking : undefined,
      onDone: () => {
        this.finish = null;
        if (story) { story.end(); return; }
        this.renderer.director.shot = null;
        this.renderer.director.setMode(this.settings.cameraMode as CameraMode);
        if (engine.over) { this.finishSession(); return; }
        this.hud.setVisible(true);
        this.renderer.say('Slow-down lap', 'The result comes when the last car is home.', 5000);
      },
    });
    this.renderer.director.shot = this.finish.shot;
    this.audio.cheer(player.position <= 3 ? 1 : 0.6);
  }

  /** The two commentators and the cameras, before the lights. */
  private show: GridShow | null = null;
  private gridCut: GridCut | null = null;
  /** The next session is one that is being started again, and its show has been on. */
  private showSeen = false;

  /** A race with a grid, and not one that is being run again. A link straight to a race has it only with `&show=1`. */
  private wantsShow(config: SessionConfig): boolean {
    const q = new URLSearchParams(window.location.search), seen = this.showSeen;
    this.showSeen = false;
    if (this.storyRun || config.school || config.kind !== 'race' || !config.standingStart || seen) return false;
    return q.has('circuit') ? q.get('show') === '1' : this.settings.raceShow;
  }

  /** Second in qualifying and eleventh on the grid needs a word. */
  private gridNote(config: SessionConfig): string {
    const reversed = TIER_CAR[this.career?.tier ?? 'F1'].sprintReversed, at = this.qualifyingGrid.indexOf('PLAYER') + 1;
    return config.sprint && at > 0 && at <= reversed
      ? `Qualified P${at}. In the sprint the first ${reversed} start in reverse order. The main race does not.` : '';
  }

  private openShow(engine: RaceEngine): void {
    const { director } = this.renderer;
    this.hud.setVisible(false);
    // Seen from outside, so the car is drawn whole whatever the player sits in.
    director.setMode('chase');
    const me = engine.playerCar, { laps } = engine.config;
    const mine = this.career ? playerHelmet(this.career.state) : me?.driver.id === 'you' ? this.profiles.active?.helmet : undefined;
    this.show = new GridShow({
      host: this.canvas.parentElement ?? document.body,
      engine,
      beats: preRace(engine, this.career ? seasonFacts(this.career, engine.track.def.country) : null, this.gridNote(engine.config)),
      lineUp: new StartingGrid({
        cars: [...engine.standings], me: me ?? null,
        where: engine.track.def.name + (laps > 0 ? ` · ${laps} lap${laps === 1 ? '' : 's'}` : ''),
        helmet: (c) => (c === me ? mine : undefined) ?? helmetForDriver(c.driver.id),
        name: (c) => c.driver.lastName || c.driver.firstName,
      }),
      say: (b) => this.voices.showing(b),
      talking: () => this.voices.talking,
      paused: () => this.clock.paused,
      onDone: (skipped) => {
        this.show = null;
        this.hud.onSubtitle = null;
        if (skipped) this.voices.hush();
        director.shot = null;
        director.setMode(this.settings.cameraMode as CameraMode);
        this.renderer.jump();
        this.hud.setVisible(true);
        // The list of keys starts its few seconds now that it can be seen.
        this.helpShownAt = performance.now();
        // The press that ended the show is not the driver's.
        this.input.endFrame();
      },
    });
    director.shot = this.show.shot;
    this.hud.onSubtitle = (s) => this.show?.caption(s);
  }

  /** The grid, waiting. Nothing in the race moves until the show is over. */
  private showFrame(engine: RaceEngine): void {
    const car = engine.playerCar ?? engine.standings[0];
    if (this.input.pausePressed) {
      if (this.pauseMenu.visible) this.closePauseMenu(); else this.openPauseMenu();
    }
    this.show?.update(this.clock.frameDt);
    this.renderer.render(this.clock.frameDt, 1, engine, car, this.clock.paused);
    this.audio.update(this.clock.frameDt, engine, car, this.listener());
  }

  private photo: PhotoMode | null = null;

  /** Walks round the stopped race with a camera. For the pause menu to call. */
  openPhotoMode(): void {
    const engine = this.engine;
    const car = engine?.playerCar ?? engine?.standings[0];
    if (this.screen !== 'racing' || !engine || !car || this.photo) return;
    if (!this.clock.paused) this.setPaused(true);
    this.pauseMenu.hide();
    this.showRetirementBar(false);
    this.hud.setVisible(false);
    const { director } = this.renderer;
    const mode = director.mode;
    const name = `f1sim-${engine.track.def.id}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`;
    this.photo = new PhotoMode({
      host: this.canvas.parentElement ?? document.body,
      car,
      world: engine.world,
      groundAt: director.groundAt ?? (() => 0),
      from: director.camera,
      name,
      picture: () => {
        // The canvas forgets what it holds once a frame has been shown.
        this.renderer.render(0, this.clock.interpolationAlpha, engine, car);
        return this.renderer.picture();
      },
      onClose: () => {
        this.photo = null;
        director.shot = null;
        director.setMode(mode);
        this.hud.setVisible(true);
        this.showRetirementBar(true);
        this.setPaused(true);
      },
    });
    director.setMode('chase');
    director.shot = this.photo.shot;
  }

  /** The last half minute of whatever is being driven. */
  private replay: Replay | null = null;
  private ghost: GhostRun | null = null;
  private readonly ghostPose: GhostPose = { s: 0, lateral: 0, slip: 0, steer: 0 };

  /** In practice it is the best lap you have ever done here in this kind of car. In a race, the best of the race. */
  private openGhost(engine: RaceEngine): GhostRun | null {
    const car = engine.playerCar;
    if (!car || this.storyRun || engine.config.school) return null;
    const circuit = engine.track.def.id, tier = this.career?.tier ?? 'F1', kept = loadGhost(circuit, tier);
    return new GhostRun(engine, car, engine.config.kind === 'race' ? null : kept, (lap) => {
      if (!kept || lap.time < kept.time) saveGhost(circuit, tier, lap);
    });
  }
  private replayScreen: ReplayScreen | null = null;

  private get canReplay(): boolean {
    return !!this.replay && this.replay.to - this.replay.from > 2;
  }

  /** Shows it again. For the pause menu and the end of a race to call. */
  private openReplay(): void {
    const { engine, replay } = this;
    if (this.screen !== 'racing' || !engine || !replay || !this.canReplay || this.photo || this.replayScreen) return;
    const wasPaused = this.clock.paused;
    if (!wasPaused) this.setPaused(true);
    this.pauseMenu.hide();
    this.hud.setVisible(false);
    this.showRetirementBar(false);
    const { director } = this.renderer;
    const { mode, shot } = director;
    director.shot = null;
    this.renderer.watching = true;
    const player = engine.playerCar;
    const watch = player && !(player.retired && this.spectating) ? player : engine.standings.find((c) => !c.retired) ?? engine.standings[0];
    this.replayScreen = new ReplayScreen({
      host: this.canvas.parentElement ?? document.body,
      replay,
      watch: watch.index,
      camera: (next) => { if (next) director.cycleMode(); return director.modeLabel; },
      sound: (on) => this.audio.setPaused(!on),
      show: (view, car, dt, jumped) => {
        if (jumped) this.renderer.jump();
        this.renderer.render(dt, 1, view, car);
        this.audio.update(dt, view, car, this.listener());
      },
      onClose: () => {
        this.replayScreen = null;
        this.renderer.watching = false;
        director.shot = shot;
        director.setMode(mode);
        this.renderer.jump();
        this.showRetirementBar(true);
        this.hud.setVisible(!shot);
        this.setPaused(wasPaused);
      },
    });
  }

  private abandonSession(): void {
    if (this.storyRun) { this.story.open(); return; }
    this.closeSession();
    this.leaveWeekend();
  }

  /** Saves the level the field was moved to, for the next session to start from. */
  private keepPace(): void {
    const pace = this.engine?.paceMatch;
    if (!pace?.moved) return;
    const level = Math.round(pace.level);
    this.settings.aiDifficulty = level < 2 ? 0 : level;
    this.saves.saveSettings(this.settings);
  }

  /** Lets go of the session on the canvas, and of everything that was drawn over it. */
  private closeSession(): void {
    this.keepPace();
    this.show?.dispose();
    this.show = null;
    // Leaving in the middle of the finish shots took them along to the menu.
    this.finish?.dispose();
    this.finish = null;
    this.photo?.dispose();
    this.photo = null;
    this.renderer.director.shot = null;
    this.replayScreen?.dispose();
    this.replayScreen = null;
    this.replay = null;
    this.dismissRetirement();
    // A run-out in flight is stepping the engine this is about to release.
    if (this.runningOut) this.runningOut.cancelled = true;
    this.runningOut = null;
    this.retirementShown = false;
    this.spectating = false;
    this.setPaused(false);
    this.pitPrompt.close();
    this.hud.setPitSheetOpen(false);
    this.renderer.unloadSession();
    this.engine = null;
    this.visiting = false;
    this.voices.leave();
  }

  /** What people will have seen of the race that is on, for the phone. */
  private notes: RaceNotes | null = null;

  /** The session that has been scored, so that nothing can score it again. */
  private scored: RaceEngine | null = null;

  private finishSession(): void {
    const engine = this.engine;
    if (!engine || this.scored === engine) return;
    this.scored = engine;
    if (this.screen === 'racing') this.voices.over(); else this.voices.leave();

    const config = engine.config;
    const player = engine.playerCar;

    if (config.sprint && this.career && player) {
      const fl = engine.fastestLap();
      const circuitId = engine.track.def.id;
      this.career.recordPlayerSprint({
        order: engine.standings.map((c) => c.driver.id),
        retired: engine.cars.filter((c) => c.retired && !c.disqualified).map((c) => c.driver.id),
        disqualified: engine.cars.filter((c) => c.disqualified).map((c) => c.driver.id),
        grid: sprintGrid(this.career.tier, this.qualified()),
        fastestLapDriverId: fl ? fl.car.driver.id : engine.standings[0]?.driver.id ?? '',
        driven: true,
      });
      this.weekendIndex++;
      this.rememberWeekend(circuitId);
      this.showResults(() => this.showBriefing(circuitId));
      return;
    }

    // A race result feeds the career; practice and qualifying do not.
    if (config.kind === 'race' && this.career && player) {
      // The player's own driver id is whatever the career gave them, and the
      // engine already races them under it — so no translation is needed, and
      // the previous version's 'PLAYER' remapping was a source of drift between
      // the driven path and the simulated one.
      const order = engine.standings.map((c) => c.driver.id);
      const fl = engine.fastestLap();
      const grid = this.decidedGrid()
        ?? championshipGrid(this.career.state.world, this.career.state.season, this.career.tier);
      const result: RoundResult = {
        round: this.career.round,
        circuitId: engine.track.def.id,
        order,
        // Retirement and exclusion are separate outcomes under the 2026 rules
        // and the engine models both, so the championship is told about both. A
        // disqualified driver scores nothing but has not had a DNF.
        retired: engine.cars.filter((c) => c.retired && !c.disqualified).map((c) => c.driver.id),
        disqualified: engine.cars.filter((c) => c.disqualified).map((c) => c.driver.id),
        poleDriverId: grid[0] ?? '',
        grid: this.career.raceGrid(grid),
        fastestLapDriverId: fl ? fl.car.driver.id : (order[0] ?? ''),
        wetRace: engine.weather.hasRained,
        driven: true,
        engineBroke: player.retired && isEngineFailure(player.retirementReason),
      };
      this.career.recordPlayerRound(result);
      this.career.keepRadio(result, this.hud.driverSaid);
      if (this.notes) keepWatched(this.career.state, this.notes.done());
      this.notes = null;
      this.forgetWeekend();
      this.saveCareer();
      // The reporters come when they have a reason to, and are offered when they do not. The
      // same screen after every single round is one that players learn not to read.
      this.showResults(
        () => this.afterRace(result),
        () => this.showPresser(result, () => this.afterRace(result)),
        pressWaits(this.career, result),
      );
      return;
    }

    // Knockout qualifying: work out who survives, who is out, and where the
    // eliminated cars sit on the final grid.
    if (config.kind === 'qualifying' && config.qualifyingPhase) {
      this.resolveQualifyingSegment(engine, config.qualifyingPhase, config.advancing);
    }

    this.weekendIndex++;
    if (this.weekendIndex < this.weekend.length) {
      // The grid this segment just built, and the fact that it has been run,
      // both belong on disk before the player is shown anything: closing the
      // tab on a results screen is how somebody leaves a weekend.
      this.rememberWeekend(engine.track.def.id);
      this.showResults(() => this.showBriefing(engine.track.def.id));
    } else {
      this.forgetWeekend();
      this.showResults(() => (this.career ? this.showCareerHub() : this.showMenu()));
    }
  }

  /**
   * @param presser opens the post-race press conference, when there is a
   * career round for the room to be about. Omitted for practice, qualifying
   * and every quick race, none of which the press turn up to.
   * @param waits they are standing in the way, so talking to them is the way on.
   */
  private showResults(onContinue: () => void, presser?: () => void, waits = false): void {
    const engine = this.engine;
    if (!engine) { onContinue(); return; }

    const isRace = engine.config.kind === 'race';
    const player = engine.playerCar;
    if (isRace && !engine.config.sprint && this.ceremonyFor !== engine && player && !player.retired && !player.disqualified && player.position <= 3) {
      const mine = this.career ? playerHelmet(this.career.state) : player.driver.id === 'you' ? this.profiles.active?.helmet : undefined;
      this.ceremony(engine, engine.standings.slice(0, 3).map((c) => ({
        first: c.driver.firstName, last: c.driver.lastName, team: c.team.shortName, colour: c.team.colour, accent: c.team.accent,
        number: c.driver.raceNumber, nationality: c === player && this.career ? this.career.state.player.nationality : c.driver.nationality, me: c === player, helmet: (c === player ? mine : undefined) ?? helmetForDriver(c.driver.id),
        face: c === player && (this.career || player.driver.id === 'you') ? this.profiles.active?.face : null,
      })), engine.track.def, engine.weather.hasRained, () => this.showResults(onContinue, presser, waits));
      return;
    }
    this.setScreen('results');
    const fastest = engine.fastestLap();

    const { body, actions } = this.page({
      tab: engine.config.name,
      where: engine.track.def.name,
      title: 'Result',
      sub: engine.track.def.officialName + ' · ' + engine.weather.label,
      meta: [
        ['Session', engine.config.name],
        // The cars that took part in THIS segment, not the whole entry list.
        //
        // `standings` is every car entered for the weekend, so a Q2 board
        // headed itself "Runners 20" while the list two inches below it
        // correctly said "15 running" — the same screen contradicting itself
        // about the one number the knockout is about. Q2 and Q3 run a reduced
        // field and `participants` is what the engine itself places on track.
        ['Runners', String(engine.participants.length)],
      ],
      // The session is over, so all three sectors are done.
      rule: { ...this.circuitRule(engine.track.def), at: 3 },
    });

    // THE PODIUM, after every race.
    //
    // IT USED TO BE GATED ON A CAREER, and the argument for that — "a quick
    // race has no season for the result to mean anything in" — turned out to
    // be the reason nobody had ever seen it. The person who commissioned this
    // screen had been driving qualifying sessions for weeks: "I have yet to
    // see the in game renders at all about the podiums." A ceremony that
    // almost never fires is a ceremony that was not built.
    //
    // A podium is what happens at the end of a motor race, in a career or not.
    // The career still gets the part that needs one — the tier's name on it —
    // and a quick race simply omits that. See `src/ui/Podium.ts`.
    if (isRace && !engine.config.sprint && engine.standings.length > 0) {
      const s = this.career?.state ?? null;
      const meId = s?.playerDriverId ?? player?.driver.id ?? '';
      buildPodium(body, {
        top3: engine.standings.slice(0, 3).map((c) => ({
          driverId: c.driver.id,
          firstName: c.driver.firstName,
          lastName: c.driver.lastName,
          teamName: c.team.shortName,
          colour: c.team.colour,
          accent: c.team.accent,
          gap: c.position === 1 ? ''
            : c.lapsDown > 0 ? '+' + c.lapsDown + (c.lapsDown === 1 ? ' lap' : ' laps')
            : '+' + c.gapToLeader.toFixed(3),
          isPlayer: c.driver.id === meId,
          // The player's own designed helmet — from the career if there is one,
          // and otherwise from the driver on this device, so a quick race puts
          // the right head on the rostrum too. Everybody else's is derived from
          // their driver id, so the whole grid has one and none of it is stored.
          helmet: c.driver.id === meId
            ? (s ? playerHelmet(s) : meId === 'you' ? this.profiles.active?.helmet : undefined)
            : undefined,
        })),
        playerPosition: player && !player.retired ? player.position : 0,
        circuitName: engine.track.def.name,
        tierName: this.career ? TIER_CAR[this.career.tier].shortName : '',
      });
    }

    // The player's own result first, because that is the question they are
    // asking the screen. The classification below answers everything else.
    if (player) {
      const grid = this.el('div', 'stat-grid', body);
      let tIndex = 0;
      const tile = (label: string, value: string, meta = '', cls = '') => {
        const s = this.el('div', 'stat' + (cls ? ' ' + cls : ''), grid);
        s.style.setProperty('--i', String(tIndex++));
        this.el('div', 'stat-label', s, label);
        this.el('div', 'stat-value', s, value);
        if (meta) this.el('div', 'stat-meta', s, meta);
      };
      // Each session kind gets its own words. "You qualified P1 — won it" is
      // what the old wording would have printed after a practice session.
      const kind = engine.config.kind;
      const headline =
        kind === 'race' ? 'You finished'
        : kind === 'qualifying' ? 'You qualified'
        : 'You ended up';
      const topNote =
        kind === 'race' ? 'Won it'
        : kind === 'qualifying' ? 'Pole position'
        : 'Quickest of the lot';
      // A DNF is a race outcome and only a race outcome. In practice and
      // qualifying the driver is classified on their lap (Art. B2.4.3a) — the
      // accident cost them the rest of the session, not the position — so the
      // headline tile shows the position they actually hold and the accident
      // goes in the meta line under it, where it belongs.
      const dnf = player.retired && kind === 'race';
      // The headline tile is scored the way every other figure in the game
      // is: purple for the outright best, green for a good day, red for a
      // retirement. It cannot be purple just for being the headline.
      const outcome =
        dnf ? 'bad'
        : player.position === 1 ? 'hero'
        : player.position <= 3 ? 'good'
        : '';
      tile(headline,
        dnf ? 'DNF' : 'P' + player.position,
        dnf ? player.retirementReason
          : player.retired ? player.retirementReason + (player.bestLapTime > 0 ? '. Your lap still counts' : '')
          : player.position === 1 ? topNote : 'of ' + engine.standings.length + ' cars',
        outcome);

      const career = this.career;
      const sprint = engine.config.sprint && career?.season.tiers[career.tier].sprint?.result;
      if (career && sprint) {
        const pts = sprintPoints(career.tier, sprint, career.state.playerDriverId);
        tile('Points', String(pts), pts > 0 ? 'Added to the championship' : 'The first ' + TIER_CAR[career.tier].sprintPoints.length + ' score');
      }

      const mineIsFastest = fastest ? fastest.car.isPlayer : false;
      tile('Your best lap',
        player.bestLapTime > 0 ? formatLapTime(player.bestLapTime) : '--:--.---',
        isRace ? player.pitStops + (player.pitStops === 1 ? ' pit stop' : ' pit stops')
          : player.lapHistory.length ? 'From ' + player.lapHistory.length + (player.lapHistory.length === 1 ? ' timed lap' : ' timed laps') : 'No clean lap',
        mineIsFastest ? 'hero' : '');
      if (fastest && !mineIsFastest) {
        tile('Fastest lap', formatLapTime(fastest.time),
          fastest.car.driver.firstName + ' ' + fastest.car.driver.lastName, 'hero');
      }
      if (isRace && !player.retired && player.position > 1) {
        // The table below says '+1 LAP', and so does this.
        tile('Gap to the win', player.lapsDown > 0
          ? player.lapsDown + (player.lapsDown === 1 ? ' lap' : ' laps') : '+' + player.gapToLeader.toFixed(3) + 's',
          engine.standings[0].driver.lastName + ' took it');
      }
    }

    // --- Qualifying: a segment, not a flat list ---------------------------
    //
    // `engine.standings` ranks every car on its best lap, and after Q1 that is
    // the wrong board: a car knocked out in Q1 keeps its Q1 lap, which can be
    // quicker than a survivor's slow first run in Q2, so the two interleave
    // and the list reads as though somebody eliminated is still in the fight.
    // The segment's own runners come first, ranked by `rankSegment` — the SAME
    // function that decides the grid — and the cars already out sit beneath
    // them, holding the slots they earned.
    const phase = engine.config.qualifyingPhase;
    const isQualifying = engine.config.kind === 'qualifying' && !!phase;
    const advancing = isQualifying ? engine.config.advancing : undefined;
    const qOrder = isQualifying
      ? qualifyingBoardOrder(engine.participants, engine.standings, advancing)
      : { runners: [] as CarEntry[], alreadyOut: [] as CarEntry[], cutAfter: -1 };
    const runners = qOrder.runners;
    const alreadyOut = qOrder.alreadyOut;

    // The segment strip: which part of qualifying this was, and where it sits
    // in the three. The sector rule already carries "how far through the lap";
    // this carries "how far through the session", which is the fact a knockout
    // format has and a practice session does not.
    if (isQualifying && phase && !isOnlySession(engine.config)) {
      qualifyingStrip(body, phase);
    }

    // After a knockout segment, say plainly who went through and who is out.
    // A bare classification does not communicate that five cars just had their
    // weekend decided.
    if (phase && engine.config.advancing !== undefined) {
      const out = engine.participants.length - this.qualifyingSurvivors.length;
      this.el('div', 'notice', body,
        `${this.qualifyingSurvivors.length} cars go through to Q${phase + 1}. ${out} are out, ` +
        'and keep the grid slots they have just earned.');
    } else if (phase === 3) {
      this.el('div', 'notice', body, 'Q3 is done. That is the front of the grid decided.');
    }

    const classHead = this.el('div', 'section-title', body,
      engine.config.sprint ? 'Sprint classification' : isRace ? 'Race classification' : isQualifying ? 'Qualifying' : 'Timesheet');
    this.el('span', 'section-count', classHead,
      isQualifying ? runners.length + ' cars' : engine.standings.length + ' cars');

    // The classification, as the timing board it is. The fastest lap of the
    // session is purple, everything else is white — the sport's own rule, so
    // the board needs no legend.
    const bestOfAll = fastest?.time ?? 0;
    const board = this.board(body, isRace
      ? ['P', 'Driver', 'Best Lap', 'Gap', 'Stops and penalties']
      : ['P', 'Driver', 'Best Lap', 'Gap', '']);
    board.classList.add(isQualifying ? 'tboard-quali' : 'tboard-class');

    // In qualifying the board is the SEGMENT, not the whole field: the cars
    // that went out in Q1 are not competing in Q2 and ranking them together on
    // best lap puts a knocked-out car above a survivor, which is exactly what
    // the old flat list did. So this segment's runners come first, in this
    // segment's order, and the cars already out sit beneath them holding the
    // grid slots they have earned.
    const order = isQualifying ? [...runners, ...alreadyOut] : engine.standings;
    const segmentLeader = isQualifying ? runners[0] : engine.standings[0];
    const world = this.career?.world;

    for (const [i, car] of order.entries()) {
      const notes: string[] = [];
      if (car.disqualified) notes.push('DSQ');
      // A retirement is worth noting in any session — it explains why a car
      // that was quick stopped being quick — but in an LTCS it must not
      // out-rank the tag that says whether the driver went through, because
      // that is the one the board exists to communicate and the accident does
      // not change it.
      else if (car.retired && isRace) notes.push(car.retirementReason);
      if (car.penaltySeconds > 0) notes.push('+' + car.penaltySeconds + 's');
      if (car.trackLimitStrikes > 0) notes.push(car.trackLimitStrikes + ' limits');

      const hasLap = car.bestLapTime > 0;
      const isFastest = hasLap && bestOfAll > 0 && Math.abs(car.bestLapTime - bestOfAll) < 1e-6;
      const out = isQualifying && car.eliminated;
      const through = isQualifying && !out && advancing !== undefined && i < advancing;

      // In qualifying the gap that matters is to the quickest lap of the
      // segment, not the race-classification gap — nobody is racing anybody.
      const gap = isQualifying
        ? (!hasLap ? 'NO TIME'
          : i === 0 && !out ? 'FASTEST'
          : segmentLeader && segmentLeader.bestLapTime > 0
            ? '+' + (car.bestLapTime - segmentLeader.bestLapTime).toFixed(3)
            : '—')
        : resultGapCell(car, isRace);

      const tag = notes.length ? { text: notes[0], cls: 'out' }
        : out ? { text: 'Q' + car.eliminatedInPhase, cls: 'out' }
        : through ? { text: 'Through', cls: 'go' }
        : isQualifying && advancing !== undefined ? { text: 'Out', cls: 'warn' }
        : !isQualifying && car.pitStops > 0
          ? { text: car.pitStops + ' stop' + (car.pitStops === 1 ? '' : 's') }
          : undefined;

      this.trow(board, {
        // A dash means "this car has no classified position". Disqualification
        // earns one (Art. B2.4.3b.iii makes the driver unclassified); a
        // retirement earns one in a race, where the car did not cover the
        // distance. In practice or qualifying it earns nothing — the driver is
        // classified on the lap they set, so the row keeps its number. Printing
        // a dash beside the fastest lap of Q1 was the same lie as printing DNF
        // next to it.
        pos: car.disqualified || (car.retired && isRace)
          ? '—'
          : String(isQualifying ? i + 1 : car.position),
        colour: hexColour(car.team.colour),
        team: car.team,
        code: car.driver.code,
        name: car.driver.firstName + ' ' + car.driver.lastName,
        first: car.driver.firstName,
        last: car.driver.lastName.toUpperCase(),
        note: car.team.name,
        index: i,
        onClick: world && !car.isPlayer && findDriver(world, car.driver.id)
          ? () => this.showPerson(car.driver.id, () => this.showResults(onContinue, presser), true)
          : !world && !car.isPlayer && DRIVERS.some((d) => d.id === car.driver.id)
            ? () => this.showGridDriver(car.driver.id, () => this.showResults(onContinue, presser))
            : undefined,
        figs: [
          hasLap
            ? { text: formatLapTime(car.bestLapTime), cls: isFastest ? 'best' : '' }
            : { text: '--:--.---', cls: 'none' },
          { text: gap, cls: gap === 'WINNER' || gap === 'FASTEST' ? 'best'
            : gap === 'NO TIME' ? 'none'
            : gap.startsWith('+') ? 'dim' : 'none' },
        ],
        tag,
        state: car.isPlayer ? 'me'
          : out ? 'knocked'
          : car.disqualified || (car.retired && isRace) ? 'out'
          : through ? 'through'
          : (!isQualifying && car.position === 1) || (isQualifying && i === 0) ? 'best'
          : undefined,
      });

      // The line across the board, drawn where the weekend is decided.
      if (isQualifying && qOrder.cutAfter > 0 && i === qOrder.cutAfter - 1) {
        this.cutLine(board, qOrder.cutAfter + ' advance to Q' + ((phase ?? 1) + 1));
      }
      if (isQualifying && alreadyOut.length > 0 && i === runners.length - 1) {
        // Quiet, because this one is not a decision being made now: these cars
        // were knocked out in an earlier segment and are on the board only so
        // the grid reads whole.
        this.cutLine(board, 'Already out — grid slots ' +
          (runners.length + 1) + '–' + order.length, true);
      }
    }

    const go = (where: () => void) => (): void => {
      this.keepPace();
      this.renderer.unloadSession();
      this.engine = null;
      where();
    };
    this.pressButtons(actions, presser && go(presser), go(onContinue), waits);
  }

  /**
   * The end of the season: who wants you, and on what terms.
   *
   * An owner has no offers to read, they own the seat, so they go straight on.
   */
  private showOffers(): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    const before = career.tier;
    const close = (accept?: SeatOffer): void => {
      const outcome = career.endSeason({ accept });
      this.saveCareer();
      this.showOffSeason(before, outcome);
    };
    const offers = career.seatOffers();
    if (offers.length === 0) { close(); return; }

    this.setScreen('career-hub');
    const pos = career.championshipPosition;
    const up = offers.some((o) => o.tier !== before);
    const { body } = this.page({
      tab: career.state.season.year + ' season',
      where: 'Contract offers',
      title: 'Where next?',
      sub: 'You finished P' + pos + ' in ' + TIER_CAR[before].shortName + '. '
        + (up ? 'You have an offer from the championship above.'
          : before === 'F1' ? 'Pick your seat for next season.'
            : 'The top two move up. Pick your seat for another year.'),
      back: () => this.showCareerHub(),
    });
    buildOffers(body, career, offers, (o) => {
      const team = getTeam(o.teamId);
      void ask(o.renewal ? 'Stay with ' + team.shortName + '?' : 'Sign for ' + team.shortName + '?',
        'This closes the ' + career.state.season.year + ' season and starts the winter. You cannot go back.',
        o.renewal ? 'Stay' : 'Sign').then((yes) => { if (yes) close(o); });
    });
  }

  /**
   * The winter, as a sequence of beats rather than an alert box.
   *
   * This is the payoff for running three championships instead of one. The
   * player does not just find out whether THEY were promoted — they find out who
   * won Formula 3, which two drivers came up behind them, who retired, and who
   * moved where. None of it is invented for the screen: every line is read from
   * the report the off-season actually produced.
   */
  private showOffSeason(fromTier: TierId, outcome: SeasonOutcome): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    this.setScreen('career-hub');

    const { summary, promoted } = outcome;
    const wonTitle = summary.playerTier !== null && summary.playerPosition === 1;

    const { body, actions } = this.page({
      tab: summary.year + ' season',
      where: 'Off-season',
      title: wonTitle ? (fromTier === 'F1' ? 'World Champion' : 'Champion') : promoted ? 'Promoted' : 'Season over',
      back: () => this.showCareerHub(),
    });

    buildSeasonEnd(body, {
      career, outcome, tier: fromTier,
      onPerson: (id) => this.showPerson(id, () => this.showOffSeason(fromTier, outcome)),
    });
    if (outcome.team) this.teamYearEnd(body, outcome.team);

    this.spacer(actions);
    if (career.state.endedReason) {
      this.button('Career over', actions, () => this.showCareerOver(), 'btn primary');
    } else {
      this.button('Start ' + career.state.season.year, actions,
        () => this.talkFirst('opening', () => this.showCareerHub()), 'btn primary');
    }
  }

  /** An owner's year: what the season paid, what the board thought of it, and what it cost. */
  private teamYearEnd(body: HTMLElement, r: TeamSeasonReport): void {
    this.el('div', 'section-title', body, 'Your team');
    const grid = this.el('div', 'stat-grid', body);
    const card = (label: string, value: string, meta: string, cls = ''): void => {
      const c = this.el('div', 'stat ' + cls, grid);
      this.el('div', 'stat-label', c, label);
      this.el('div', 'stat-value', c, value);
      this.el('div', 'stat-meta', c, meta);
    };
    card('Constructors', 'P' + r.constructorPosition, 'where the team finished', 'hero');
    card('Prize money', money(r.prizeUsd), 'paid into the bank');
    const over = r.penalty.pointsDeducted > 0 || r.penalty.fineUsd > 0;
    card('Cost cap', over ? 'Over' : 'Inside', over
      ? 'fined ' + money(r.penalty.fineUsd) + (r.penalty.pointsDeducted > 0 ? ' and ' + r.penalty.pointsDeducted + ' points' : '')
      : money(r.capSpentUsd) + ' spent on the car', over ? 'bad' : 'good');
    card('In the bank', money(Math.max(0, r.closingCashUsd)), r.bailout
      ? 'the board covered your debts. It will do that once.' : 'to start the new season with', r.bailout ? 'bad' : '');
    if (r.objectives.length > 0) {
      this.el('div', 'section-title', body, 'What the board asked for');
      buildGoalResults(body, r.objectives.map((o) => ({ label: o.label, met: o.met, trust: 0 })));
    }
  }

  /** The end of the road. Stated once, honestly, with the career's own numbers. */
  private showCareerOver(): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    this.setScreen('career-hub');

    const s = career.state;
    const { body, actions } = this.page({
      tab: 'Career',
      where: 'Career',
      title: s.player.firstName + ' ' + s.player.lastName,
      back: () => this.showMenu(),
    });

    buildCareerOver(body, career);

    this.spacer(actions);
    this.button('New career', actions, () => this.showCareerCreate(), 'btn primary');
  }

  // =======================================================================
  // The rostrum and the press room — issues #13 and #38
  // =======================================================================
  //
  // WHAT WAS WRONG. `src/ui/Podium.ts` fired only at the foot of a
  // classification the player had to drive a whole race to reach;
  // `src/ui/PressConference.ts` fired nowhere at all — 540 lines whose only
  // executor was `npm run shoot:people`. The person who commissioned both said
  // so himself: *"I have yet to see the in game renders at all about the
  // podiums, the career starts."*
  //
  // WHAT A PLAYER PRESSES NOW. The order of the real Sunday: chequered flag,
  // rostrum, press room, paddock. `Simulate Race` on the career hub used to
  // jump straight from the button to a narrative event; it now goes through
  // the ceremony it just earned. Both screens carry `onContinue` rather than
  // deciding where to go, so the one place that knows what comes after a race
  // is still `afterRace`.
  //
  // Both are reachable in two clicks from the front page — `Continue` >
  // `Simulate Race` — which is what lets `probe:smoke` hold them in its
  // required set. A driven race reaches the same two screens from the
  // classification's action bar.

  /**
   * A driver's name as two proper-case parts, for a screen that prints it in
   * prose as well as on a plate.
   *
   * `splitName` in `TimingRow.ts` is not this: it UPPER-CASES the surname,
   * because a timing row is set in the broadcast's own typography. Feeding
   * that to the podium put "Lewis HAMILTON won it" into the verdict sentence
   * — the plate was right, since `Podium.ts` upper-cases it itself, and the
   * sentence beside it was not. The career's own grid already holds both parts
   * separately, so it is asked rather than a display string being taken apart.
   */
  private driverName(career: Career): (id: string) => { first: string; last: string } {
    const grid = career.grid();
    return (id) => {
      const d = grid.find((g) => g.id === id);
      if (d) return { first: d.firstName, last: d.lastName };
      const full = career.displayName(id);
      const at = full.lastIndexOf(' ');
      return at > 0
        ? { first: full.slice(0, at), last: full.slice(at + 1) }
        : { first: '', last: full };
    };
  }

  /** The race the player has already stood on the steps for. */
  private ceremonyFor: object | null = null;

  /** The top three on the steps, and then `page`. Once for each race, and only when the player is up there. */
  private ceremony(of: object, top: PodiumGuest[], circuit: { name: string; ambience?: string }, wet: boolean, page: () => void): void {
    this.ceremonyFor = of;
    this.setScreen('podium');
    this.screenRoot.replaceChildren();
    void playPodium(document.getElementById('app') as HTMLElement, {
      top, place: circuit.name, sub: this.career ? TIER_CAR[this.career.tier].shortName + ' · Podium' : 'Podium',
      light: circuit.ambience === 'night' ? 'night' : wet ? 'grey' : 'day', low: this.renderer.menuQuality === 'low', sound: this.audio.room,
    }).catch((err) => console.warn('The podium cannot be staged', err)).then(page);
  }

  /**
   * The rostrum for a round the career has just recorded.
   *
   * The classification screen keeps its own inline podium and is untouched:
   * this is the ceremony BEFORE the timing sheet, not a second copy of it.
   */
  private showPodium(result: RoundResult, onContinue: () => void): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }

    const s = career.state;
    const circuit = getCircuit(result.circuitId);
    const grid = career.grid();
    const me = s.playerDriverId;
    const myIndex = result.order.indexOf(me);
    const retired = result.retired.includes(me);
    const nameOf = this.driverName(career);
    if (this.ceremonyFor !== result && !retired && myIndex >= 0 && myIndex < 3) {
      this.ceremony(result, result.order.slice(0, 3).map((id) => {
        const d = grid.find((g) => g.id === id), team = d ? getTeam(d.teamId) : getTeam(s.teamId), name = nameOf(id);
        return {
          first: name.first, last: name.last, team: team.shortName, colour: team.colour, accent: team.accent,
          number: id === me ? s.player.raceNumber : d?.raceNumber ?? 0, nationality: id === me ? s.player.nationality : d?.nationality, me: id === me, helmet: id === me ? playerHelmet(s) : helmetForDriver(id), face: id === me ? s.player.face : null,
        };
      }), circuit, result.wetRace ?? false, () => this.showPodium(result, onContinue));
      return;
    }
    this.setScreen('podium');

    const { body, actions } = this.page({
      tab: TIER_CAR[s.tier].shortName + ' · Round ' + (result.round + 1),
      where: 'Podium',
      title: circuit.name,
      sub: circuit.officialName,
      // No `back`: a ceremony you can reverse out of into the round it was for
      // is a ceremony that has not happened. The way on is the action bar.
      meta: [['Round', result.round + 1 + ' / ' + career.calendar.length]],
    });

    buildPodium(body, {
      top3: result.order.slice(0, 3).map((id) => {
        const d = grid.find((g) => g.id === id);
        const team = d ? getTeam(d.teamId) : getTeam(s.teamId);
        const name = nameOf(id);
        return {
          driverId: id,
          firstName: name.first,
          lastName: name.last,
          teamName: team.shortName,
          colour: team.colour,
          accent: team.accent,
          // A simulated round records an order and not a gap.
          gap: '',
          isPlayer: id === me,
          helmet: id === me ? playerHelmet(s) : undefined,
        };
      }),
      playerPosition: retired || myIndex < 0 ? 0 : myIndex + 1,
      circuitName: circuit.name,
      tierName: TIER_CAR[s.tier].shortName,
    });

    this.pressButtons(actions, () => this.showPresser(result, onContinue), onContinue, pressWaits(career, result));
  }

  /** The way on after a race. When the reporters are waiting it leads past them, and there is another way out. */
  private pressButtons(actions: HTMLElement, press: (() => void) | undefined, on: () => void, waits: boolean): void {
    if (press && waits) this.button('Walk past the press', actions, on, 'btn ghost');
    else if (press) this.button('Talk to the press', actions, press, 'btn ghost');
    this.spacer(actions);
    if (press && waits) this.button('Talk to the press', actions, press, 'btn primary');
    else this.button('Continue', actions, on, 'btn primary');
  }

  /**
   * The post-race press conference for a round the career has recorded.
   *
   * The panel is who the regulations put on it — the top three — with the
   * player added when they are not among them, because a press conference the
   * protagonist is not in is a cutscene. The questions come from `PressRoom`,
   * which picks them by what actually happened.
   *
   * AND THE ANSWERS LAND. Every effect printed on an answer card is applied
   * through `Career.applyPressEffects` the moment the answer is chosen — the
   * displayed list and the applied list are the same object, so the card
   * cannot promise one thing and do another. The targets are all fields
   * something already reads (pressure -> consistency, fan rating -> sponsors,
   * reputation -> seat offers, morale -> project cost and QC), so the room is
   * now a real lever rather than a scene. The save rides the same autosave the
   * rest of the weekend uses, on Continue.
   */
  private showPresser(result: RoundResult, onContinue: () => void): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    if (this.profiles.active?.face === undefined && this.profiles.active) { this.askFace(() => this.showPresser(result, onContinue)); return; }
    this.setScreen('presser');
    this.screenRoot.replaceChildren();
    // Asked for once: what has been asked is not asked again for a while.
    const questions = atTheRail(career, pressQuestions(career, result));
    void this.stagePress(career, result, questions).then((played) => {
      if (this.career !== career || this.screen !== 'presser') return;
      if (played) { this.saveCareer(); onContinue(); } else this.showPresserPage(career, result, questions, onContinue);
    });
  }

  /** The press conference before a weekend, in the room and behind the table. On most weekends there is one, and it can be skipped. */
  private thursday(then: () => void): void {
    const career = this.career;
    if (!career || !onThursday(career)) { then(); return; }
    if (this.profiles.active?.face === undefined && this.profiles.active) { this.askFace(() => this.thursday(then)); return; }
    this.setScreen('presser');
    this.screenRoot.replaceChildren();
    const questions = thursdayQuestions(career), circuit = getCircuit(career.currentCircuitId);
    this.saveCareer();
    void playPress(document.getElementById('app') as HTMLElement, {
      questions, room: true, light: 'day', askedByWren: 99, where: circuit.name + '. Thursday, the press conference.',
      answer: (q, i) => {
        const { effects } = questions[q].answers[i];
        career.applyPressEffects(effects);
        this.saveCareer();
        return { notes: effectNotes(effects), last: null };
      },
    }, { ...this.pressLook(career), speak: this.people().rail(true) }).catch((err) => console.warn('The press conference cannot be staged', err)).then(() => {
      if (this.career === career && this.screen === 'presser') then();
    });
  }

  /** How the player looks in front of a camera. */
  private pressLook(career: Career): SceneOptions {
    const team = findTeam(career.state.world, career.state.teamId) ?? getTeam(career.state.teamId);
    return {
      low: () => this.renderer.menuQuality === 'low',
      team: { colour: team.colour, accent: team.accent, name: team.shortName, number: career.state.player.raceNumber, driver: career.state.player.lastName },
      helmet: () => career.state.player.helmet,
      face: () => this.profiles.active?.face,
      sound: this.audio.room,
    };
  }

  /** The questions over the rail in the paddock. False when it cannot be drawn, and nothing has been said. */
  private async stagePress(career: Career, result: RoundResult, questions: readonly RailQuestion[]): Promise<boolean> {
    if (questions.length === 0) return true;
    const said: Tone[] = [];
    try {
      await playPress(document.getElementById('app') as HTMLElement, {
        questions, where: 'The paddock. ' + getCircuit(result.circuitId).name + ', after the race.', light: getCircuit(result.circuitId).ambience === 'night' ? 'night' : 'dusk',
        askedByWren: (career.state.narrative.aired?.ids ?? []).filter((id) => id.startsWith('wren-')).length,
        answer: (q, i) => {
          const a = questions[q].answers[i];
          career.answerPress(result, questions[q], a);
          said.push(a.tone);
          this.saveCareer();
          return { notes: effectNotes(a.effects), last: q === questions.length - 1 ? lastWord(career, said) : null };
        },
      }, { ...this.pressLook(career), speak: this.people().rail() });
      return true;
    } catch (err) {
      console.warn('The questions cannot be staged', err);
      return said.length > 0;
    }
  }

  /** The same questions on a page, for a device that cannot draw the paddock. */
  private showPresserPage(career: Career, result: RoundResult, asked: readonly RailQuestion[], onContinue: () => void): void {
    const s = career.state;
    const circuit = getCircuit(result.circuitId);
    const grid = career.grid();
    const me = s.playerDriverId;
    const myIndex = result.order.indexOf(me);
    const myPos = result.retired.includes(me) || myIndex < 0 ? 0 : myIndex + 1;
    const nameOf = this.driverName(career);

    const { body, actions } = this.page({
      tab: circuit.name + ' · Round ' + (result.round + 1),
      where: 'Press conference',
      title: 'Press conference',
      sub: 'Post-race · ' + TIER_CAR[s.tier].name,
    });

    // Two to four, says the scene's own contract — more than four and nobody's
    // face is bigger than a stamp. The top three, and the player in place of
    // third when they finished off the rostrum.
    const panelIds = result.order.slice(0, 3);
    if (myPos === 0 || myPos > 3) panelIds[2] = me;

    const questions: PressQuestion[] = asked.map((q) => ({ ...q, askedBy: askedBy(q.by) }));

    buildPressConference(body, {
      circuitName: circuit.name,
      tierName: TIER_CAR[s.tier].name,
      seriesName: TIER_CAR[s.tier].shortName,
      round: 'Round ' + (result.round + 1) + ' · Post-race',
      // Stable, so the room, the journalists and their faces are the same room
      // every time this round is opened.
      seed: s.season.year * 100 + result.round,
      panel: panelIds.filter((id): id is string => !!id).map((id) => {
        const d = grid.find((g) => g.id === id);
        const team = d ? getTeam(d.teamId) : getTeam(s.teamId);
        const name = nameOf(id);
        return {
          id,
          firstName: name.first,
          lastName: name.last,
          code: career.displayCode(id),
          teamName: team.shortName,
          colour: team.colour,
          accent: team.accent,
          isPlayer: id === me,
          raceNumber: d?.raceNumber,
          helmet: id === me ? playerHelmet(s) : undefined,
          face: id === me ? s.player.face : null,
        };
      }),
      questions,
      // The wiring the scene shipped without. The card already showed the
      // numbers; this is what makes them true.
      onAnswer: (q, a) => { career.answerPress(result, q, a); },
      onDone: () => {
        leave.textContent = 'Continue';
        leave.className = 'btn primary';
        leave.focus({ preventScroll: true });
      },
    });

    this.spacer(actions);
    // Not 'Continue' until there is nothing left to answer: the one red button
    // on the page threw the questions away.
    const leave = this.button('Skip the questions', actions, () => {
      // Persisted HERE rather than trusting the next screen to do it: the
      // effects mutated the career during the scene, and the podium/ratings
      // path this hands on to saves at its own moments, not this one's.
      this.saveCareer();
      onContinue();
    }, 'btn ghost');
  }

  /**
   * On the way back from a race: what the weekend did to the ratings, how the
   * team's targets went, and then whoever wants a word.
   */
  private afterRace(result: RoundResult): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }

    if (career.state.endedReason) { this.showCareerOver(); return; }
    career.leaveCircuit();

    if (!this.ratingsShown && career.ratingsState.history.length > 0) {
      this.ratingsShown = true;
      this.showRatings(() => {
        career.markRatingsRevealed();
        this.saveCareer();
        this.afterRace(result);
      });
      return;
    }
    this.ratingsShown = false;

    const moment = career.storyMoment('post', result);
    const home = (): void => { career.heardOut(); this.saveCareer(); this.showCareerHub(); };
    if (moment) this.showStory(moment, home);
    else home();
  }

  /** Whose voice is on the radio. The same man everywhere. */
  private engineerName(): string { return ENGINEER_NAME.split(' ')[0]; }

  /** Somebody catches the player on their way to something, if anybody wants to. */
  private talkFirst(phase: 'opening' | 'pre' | 'closing', then: () => void): void {
    const moment = this.career?.storyMoment(phase);
    if (moment) this.showStory(moment, then);
    else then();
  }

  /**
   * Who is under the helmet, asked once of a driver who was made before there
   * was anybody. It comes the first time somebody is about to talk to them.
   */
  private askFace(then: () => void): void {
    const me = this.profiles.active;
    if (!me || me.face !== undefined) { then(); return; }
    this.setScreen('driver-create');
    const { body, actions } = this.page({
      where: me.firstName + ' ' + me.lastName,
      title: 'Who is under the helmet?',
      sub: 'People talk to you now, and this is who they see. You can change it later under Drivers.',
    });
    applyIdentityColours(this.screenRoot, me.helmet);
    body.classList.add('signing');
    const box = this.el('div', 'sg-showcase', body), host = this.el('div', 'sg-portrait', this.el('div', 'sg-plinth', box));
    const team = this.career ? getTeam(this.career.state.teamId) : null, colour = team?.colour ?? me.helmet.base, accent = team?.accent ?? me.helmet.stripe;
    const view = buildDriverView(host, () => driverPicture(me.helmet, { suit: colour, accent, number: me.raceNumber, pose: 'arms' }));
    let face: DriverFace | null = anyFace();
    const picker = buildFacePicker(this.el('section', 'sg-sheet', this.el('div', 'sg-panel', body)), (f) => { face = f; paint(); });
    const paint = (): void => {
      picker.repaint(face, me.helmet);
      view.show(face, { colour, accent, name: team?.shortName ?? '', number: me.raceNumber }, me.helmet);
    };
    paint();
    this.spacer(actions);
    this.button('Continue', actions, () => {
      this.profiles.update(me.id, { face });
      if (this.career) { this.career.state.player.face = face; this.saveCareer(); }
      then();
    }, 'btn primary');
  }

  /** A conversation in the paddock. `then` is where the player was going. */
  private showStory(moment: StoryMoment, then: () => void): void {
    const career = this.career;
    if (!career) { this.showMenu(); return; }
    if (this.profiles.active?.face === undefined && this.profiles.active) { this.askFace(() => this.showStory(moment, then)); return; }
    this.setScreen('event');
    if (moment.tape) {
      const { tape, ...rest } = moment;
      const { body } = this.page({ tab: TIER_CAR[career.tier].shortName + ' · ' + career.state.season.year, where: PLACE_NAME[placeOf(moment)], title: moment.title });
      body.classList.add('reel-room');
      playFilm(body, tape, 'The Other End', () => { if (this.career === career && this.screen === 'event') this.showStory(rest, then); });
      return;
    }
    this.screenRoot.replaceChildren();
    void this.stageTalk(career, moment).then((played) => {
      if (this.career !== career || this.screen !== 'event') return;
      if (played) then(); else this.showTalkPage(career, moment, then);
    });
  }

  /** Plays a conversation as a scene. False when there is nobody to play it, and nothing has been said. */
  private async stageTalk(career: Career, moment: StoryMoment): Promise<boolean> {
    if (!hasActor(actorOf(moment))) return false;
    const team = findTeam(career.state.world, moment.speaker.teamId ?? career.state.teamId) ?? getTeam(career.state.teamId);
    const place = placeOf(moment);
    let answered = false;
    try {
      await playCareerTalk(document.getElementById('app') as HTMLElement, moment, place, PLACE_NAME[place], (i) => {
        answered = true;
        const out = career.answerStory(moment, i);
        this.saveCareer();
        return out;
      }, {
        low: () => this.renderer.menuQuality === 'low',
        team: { colour: team.colour, accent: team.accent, name: team.shortName, number: career.state.player.raceNumber, driver: career.state.player.lastName },
        helmet: () => career.state.player.helmet,
        face: () => this.profiles.active?.face,
        sound: this.audio.room,
        speak: this.people().talk(moment.event.id, moment.speaker.id, actorOf(moment)),
      });
      return true;
    } catch (err) {
      console.warn('The conversation cannot be staged', err);
      return answered;
    }
  }

  private showTalkPage(career: Career, moment: StoryMoment, then: () => void): void {
    const { body, actions } = this.page({
      tab: TIER_CAR[career.tier].shortName + ' · ' + career.state.season.year,
      where: PLACE_NAME[placeOf(moment)],
      title: moment.title,
    });
    const say = this.people().read(moment.event.id, moment.speaker.id, actorOf(moment));
    void say(moment.text);
    buildStory(body, moment, (i) => {
      const out = career.answerStory(moment, i);
      const mine = talkAnswer(moment.event.id, i);
      void (mine ? this.people().answer(moment.event.id, mine) : Promise.resolve()).then(() => say(out.reply));
      this.saveCareer();
      this.spacer(actions);
      this.button('Continue', actions, then, 'btn primary').focus();
      return out;
    });
  }

  // =======================================================================
  // Game loop
  // =======================================================================

  private loop = (now: number): void => {
    this.rafHandle = window.requestAnimationFrame(this.loop);

    // Advance the fixed-step physics. The accumulator returns how many 120Hz
    // steps this frame is worth, which is what keeps the simulation's behaviour
    // independent of display refresh rate.
    const steps = this.clock.advance(now);
    const engine = this.engine;

    // The controller page reads the device every frame. It is the only screen
    // outside a session that needs the loop, and it needs it for the same
    // reason the session does: it is displaying live hardware.
    if (this.screen === 'controller') this.controllerScreen?.tick();
    this.nav.poll(now);

    if (this.replayScreen && this.screen === 'racing') {
      this.replayScreen.frame(this.clock.frameDt);
    } else if (engine && this.show && this.screen === 'racing') {
      this.showFrame(engine);
    } else if (engine && this.screen === 'racing') {
      const player = engine.playerCar;

      if (player) {
        // Player input runs once per frame, not per physics step: it is sampled
        // from hardware at frame rate and interpolating it would be inventing data.
        this.renderer.director.thumbs = this.input.showTouchOverlay;
        this.input.mayReverse = engine.playerMayReverse && !this.clock.paused;
        this.input.update(
          this.clock.frameDt,
          engine.playerControls,
          player.physics.speedMs,
          player.physics.brakeLimitFraction,
          player.physics.tractionLimitFraction,
        );

        // A photographer's buttons are not the driver's.
        if (this.photo) this.input.endFrame();
        this.finish?.drive(engine.playerControls);
        if (this.input.cameraCyclePressed && !this.finish) this.cycleCamera();
        if (this.school && !this.clock.paused) {
          this.school.update({
            speedKmh: player.physics.speedMs * 3.6,
            brake: engine.playerControls.brake,
            throttle: engine.playerControls.throttle,
            steer: engine.playerControls.steer,
            inPitLane: player.inPitLane,
            pitCalled: player.pitRequested,
            stopped: player.servicedThisVisit,
            battery: this.input.ersMode,
            camera: this.renderer.director.mode,
          }, now);
        }
        if (this.practice && !this.clock.paused) this.practice.update(engine, now);
        this.noteSession(engine, player);
        this.tellOverride(engine, player);
        if (this.input.helpToggled) {
          this.helpVisible = !this.helpVisible;
          this.helpShownAt = performance.now();
          this.hud.setHelpVisible(this.helpVisible, this.controlList());
        }
        // Auto-hide on WALL-CLOCK time, not simulation time. On a device slow
        // enough that the sim runs behind realtime, sim time would leave the card
        // up for far longer than the player expects.
        // In the story the title comes first.
        if (this.helpAfterTitle && this.storyRun?.titled) {
          this.helpAfterTitle = false;
          this.helpVisible = true;
          this.helpShownAt = performance.now();
          this.hud.setHelpVisible(true, this.controlList());
        }
        if (this.helpVisible && performance.now() - this.helpShownAt > 6500) {
          this.helpVisible = false;
          this.hud.setHelpVisible(false);
        }
        if (this.input.gearsToggled) {
          const own = this.input.ownGears;
          this.renderer.say(own ? 'Manual gears' : 'Automatic gears',
            own ? 'You change gear now, with 1 to 8. Press G to go back to automatic.' : 'The car changes gear for you.', 4500);
        }
        if (this.input.racingLineToggled) {
          this.settings.racingLine = !this.settings.racingLine;
          this.renderer.setRacingLineVisible(this.settings.racingLine);
          this.saves.saveSettings(this.settings);
        }
        // `P` and `Escape` open and close the MENU rather than silently
        // toggling the clock. A pause that stops the world and shows nothing is
        // indistinguishable from the game having hung, which is what it looked
        // like before there was a menu to put here.
        if (this.input.pausePressed) {
          if (this.pauseMenu.visible) this.closePauseMenu();
          else if (!this.storyRun?.over) this.openPauseMenu();
        }
        if (this.input.pitRequestToggled) this.togglePitRequest();
        if (this.input.askPressed) { this.pressWheel('R'); this.voices.ask(); }
        if (this.input.resetPressed && !this.storyRun?.busy) engine.rescuePlayer();

        // The pit sheet, operated without letting go of the wheel.
        //
        // These three do nothing at all unless the sheet is up — the prompt
        // itself checks — so they are free to sit on keys and D-pad buttons a
        // driver's hand is already near. That is the whole point: a stop is
        // chosen at 300 km/h with a lap and a half of warning, and a panel that
        // needs a cursor is a panel nobody can use while racing.
        if (this.hud.asked && (this.input.answerPressed !== null
          || this.input.pitConfirmPressed || this.input.pitRepairTogglePressed)) {
          this.hud.answerRadio(this.input.answerPressed ?? this.input.pitConfirmPressed);
        } else {
          if (this.input.pitTyreCyclePressed) this.pitPrompt.cycleTyre(engine, 1);
          if (this.input.pitRepairTogglePressed) this.pitPrompt.toggleRepair(engine);
          if (this.input.pitConfirmPressed) {
            // With no tyres to confirm it is the pad's K: without one, a lesson
            // that only wants reading could not be got past.
            // And in a race, with nothing to confirm either, it is how a pad asks the engineer.
            const lesson = this.school ?? this.practice;
            if (this.input.lastSource !== 'gamepad' || this.pitPrompt.choosing) this.pitPrompt.confirm();
            else if (lesson) lesson.press();
            else { this.pressWheel('R'); this.voices.ask(); }
          }
        }

        if (this.input.brakeBiasClicks !== 0) {
          player.physics.nudgeBrakeBias(this.input.brakeBiasClicks);
        }

        // Paddle shifts. Resolved here rather than in the input layer because
        // "one gear up" only means something against the gear the gearbox is
        // actually in, and this is the only place that knows it. A paddle means
        // manual from here on — there is no automatic gearbox in the real sport
        // — which `selectGear` records and the HUD prints, and `G` or `0` gives
        // the automatic back. The old comment here claimed selecting 1st cleared
        // the manual request "the same way the 0 key does"; it never did.
        // `clamp(from - 1, 1, 8)` from first gear is first gear, so the only way
        // out was a key that appeared in no help text.
        if (this.input.shiftUpPressed || this.input.shiftDownPressed) {
          const dir = this.input.shiftUpPressed ? 1 : -1;
          const from = this.input.gearRequest > 0
            ? this.input.gearRequest
            : Math.max(1, player.physics.gear);
          this.input.selectGear(clamp(from + dir, 1, 8));
          this.input.publishGear(engine.playerControls);
        }

        // Rumble, driven from the physics rather than from canned effects.
        this.input.updateForceFeedback(
          player.physics.vibration,
          player.physics.wheelsLocked,
          player.physics.wheelSpin,
          player.physics.speedMs,
        );
      }

      const run = this.storyRun;
      for (let i = 0; i < steps; i++) {
        if (!this.finish) run?.before(engine.playerControls);
        engine.step();
        run?.after();
        this.ghost?.after();
        if (engine.over) break;
      }
      run?.frame(now);
      if (steps) this.replay?.record();
      this.notes?.look();
      // Looks at the race before the renderer clears what was hit.
      this.voices.update(this.clock.paused ? 0 : this.clock.frameDt);
      // The gearbox can move on its own even in manual, off the limiter, so the
      // selector is brought to the gear the car is in.
      if (player) this.input.followGearbox(player.physics.gear, player.physics.gearServed);

      // Raise the retirement screen once the player's car is out. Checked after
      // the physics has run, so `retirementReason` and the damage report the
      // screen prints are the ones the accident actually produced.
      if (player && !run) this.updateRetirement(engine, player);
      if (player) this.updateFinish(engine, player);
      // The end of the finish shots can be the end of the session, and then this
      // frame has nothing left to draw. It used to carry on to the check at the
      // bottom and finish the session a second time: the race was scored twice
      // and the next round of the championship was gone.
      if (this.scored === engine) { this.input.endFrame(); return; }

      // Who the cameras follow. A retired player is no longer driving, so the
      // director follows the race instead — otherwise "watch the rest" would be
      // three minutes of a stationary wreck.
      const focus = player && !(player.retired && this.spectating)
        ? player
        : engine.standings.find((c) => !c.retired) ?? engine.standings[0] ?? player;
      if (!focus) return;
      this.renderer.director.lookBack = this.input.lookBackHeld && focus === player && !engine.over;
      // The alpha the clock has been computing since it was written and nobody
      // ever asked for. Without it every car on the circuit is drawn at the last
      // completed 120Hz step, and because a frame is almost never a whole number
      // of steps, the field advances in a 2-2-3-2-3 stagger — visible as jitter
      // on every car except the player's, whose camera staggers with it. See
      // `Renderer.updateRenderPoses`.
      this.renderer.ghost = focus === player && this.settings.ghostCar && engine.config.kind !== 'race'
        ? this.ghost?.pose(this.ghostPose, (1 - this.clock.interpolationAlpha) / 120) ?? null : null;
      this.hud.ghost = !!this.renderer.ghost;
      this.renderer.render(
        this.clock.frameDt, this.clock.interpolationAlpha, engine, focus, this.clock.paused);

      // Audio is driven from the focused car and panned around the camera, so a
      // trackside or drone camera hears the scene from where it is standing
      // rather than from inside the cockpit.
      this.audio.update(
        this.clock.frameDt,
        engine,
        focus,
        this.listener(),
      );

      if (player) {
        const close = this.settings.nearCars && focus === player && !player.inPitLane && !player.retired && !player.finished && !this.show;
        const near = close ? nearby(player, engine.cars, engine.track) : null;
        this.renderer.nearCars = near?.cars ?? null;
        this.hud.near.update(near, this.clock.frameDt);
        this.hud.update(engine, player, this.input, this.renderer.fps, this.renderer.drawCalls);
        if (this.career) updatePlayerGrip(engine, this.career.ready);
        this.updatePitPrompt(engine, player);

        // The start sequence. The HUD owns the gantry's state and reports the
        // transitions, so the beep, the flash and the bulb all happen on the
        // same frame instead of three near-misses.
        this.gridCut ??= new GridCut(this.canvas.parentElement ?? document.body, () => this.renderer.jump());
        this.gridCut.update(engine, !this.show && !this.clock.paused, this.clock.frameDt);
        const light = this.hud.updateStartLights(engine.startLightsLit, engine.started || engine.formation);
        if (light.kind === 'light') {
          this.audio.playStartLight(light.index);
        } else if (light.kind === 'go') {
          this.audio.playStartGo();
          // A brief warm bloom on the release. Small — this should register as
          // adrenaline, not as a cutscene.
          this.renderer.flash(0.22, 3.2, 0xffe9c0);
        }
      }

      if (engine.over && !this.finish) this.finishSession();
    }

    // A session being simulated rather than driven gets the frame instead.
    if (this.skipping && this.screen === 'simulating') {
      this.stepSkip(this.skipping.session.engine.track.def.id);
    }
    // ...and so does one the player has stopped in and asked to see the end of.
    // Distinct from the branch above because that one steps a session that was
    // never driven and this one steps the one on the canvas.
    if (this.runningOut && this.screen === 'simulating') this.stepRunOut();

    this.input.endFrame();
  };

  /**
   * Opens and closes the pit sheet as the stop happens.
   *
   * Driven from the car's own state rather than from the button press, because
   * the player is not the only thing that puts them in the pit lane: a
   * drive-through penalty, a damaged nose, or simply missing the entry and
   * coming round again all change what the stop is going to be, and the sheet
   * has to follow the car.
   */
  private updatePitPrompt(engine: RaceEngine, player: CarEntry): void {
    // Whether there is a decision to be made is the ENGINE's question, and it
    // answers it: `pitDecisionPending`. This used to be a condition written out
    // here that began `config.kind === 'race'`, so the sheet never appeared in
    // practice or qualifying — "whenever I am pitting no matter what session is
    // I should be asked". A stop in FP2 is where the tyre you are going to
    // qualify on gets chosen and where a damaged wing gets replaced, and the
    // compound was being picked for the player by the race strategist's
    // function in a session that has no strategy.
    const relevant = engine.pitDecisionPending(player);
    const hints = pitBindingHints(this.input.lastSource, (a) => this.padButton(a));
    const touch = this.input.lastSource === 'touch' || this.input.lastSource === 'tilt';
    const pad = this.input.lastSource === 'gamepad';
    this.hud.setControlNames(hints.cancel, touch, pad ? hints.confirm : 'Y', pad ? hints.repair : 'N',
      pad ? this.padButton('ers') : 'E', pad ? this.padButton('drs') : 'Shift', this.overrideKey());
    this.pitSounds(engine, player);

    if (relevant) {
      this.pitPrompt.render(engine, player, hints);
    } else if (this.pitPrompt.visible) {
      this.pitPrompt.close();
    }
    this.hud.setPitSheetOpen(this.pitPrompt.choosing);
  }

  private pitHeard = { limiter: false, box: false };

  /** The limiter coming on and off, and the green light. */
  private pitSounds(engine: RaceEngine, player: CarEntry): void {
    const limiter = player.appliedControls.pitLimiter && !player.inPitBox;
    if (limiter !== this.pitHeard.limiter && !player.inPitBox && !engine.over) this.audio.playLimiterBeep();
    if (this.pitHeard.box && !player.inPitBox && player.servicedThisVisit) this.audio.playStartGo();
    this.pitHeard.limiter = limiter;
    this.pitHeard.box = player.inPitBox;
  }

  /** What does what, on whatever is in the player's hands. */
  private controlList(): ControlList {
    const from = this.input.lastSource;
    if (from === 'touch' || from === 'tilt') return touchControls(from === 'tilt');
    const profile = from === 'gamepad' ? this.input.gamepads.profileFor(this.input.gamepadSettings) : null;
    return profile ? padControls(profile) : KEYBOARD;
  }

  /** What goes past a lesson or a practice job. */
  private skipKey(): string {
    const from = this.input.lastSource;
    return from === 'gamepad' ? this.padButton('pitConfirm') : from === 'touch' || from === 'tilt' ? '' : 'K';
  }

  /** What the button for one action is called on the device in the player's hands. */
  private padButton(action: ButtonAction): string {
    const profile = this.input.gamepads.profileFor(this.input.gamepadSettings);
    return describeButton(profile ? profile.buttons[action] : unboundButton(), profile);
  }

  stop(): void {
    window.cancelAnimationFrame(this.rafHandle);
    this.input.detach();
    this.renderer.dispose();
  }
}

/** A team's livery colour as a CSS hex string. */
/** How long a progress bar still has to go, in words. */
function waitWords(elapsedS: number, done: number): string {
  if (elapsedS < 1.5 || done < 0.03) return '';
  const left = elapsedS / Math.min(1, done) - elapsedS;
  return left < 8 ? 'Nearly there' : left < 75 ? 'About ' + Math.round(left / 10) * 10 + ' seconds left'
    : 'About ' + Math.round(left / 60) + (Math.round(left / 60) === 1 ? ' minute left' : ' minutes left');
}

function hexColour(colour: number): string {
  return '#' + colour.toString(16).padStart(6, '0');
}

/**
 * A save slot records its tier as a plain string; this names it.
 *
 * Tolerant of anything, because the slot index is written by whatever build made
 * the save and the menu must not throw over a tier it has never heard of.
 */
function tierLabel(tier: string): string {
  return TIER_CAR[tier as keyof typeof TIER_CAR]?.shortName ?? tier;
}

/**
 * Why a career would not load, in words worth showing somebody.
 *
 * The distinction is the point. "This save is from a newer version of the game"
 * asks the player to update; "this file is not a career" asks them to check what
 * they imported. Collapsing both into "that save could not be loaded" — which is
 * what this used to say, because `load` returned a bare null — leaves the one
 * person whose career is entirely fine with no idea that it is.
 */
function loadFailureMessage(r: { reason: string; version?: number }): string {
  switch (r.reason) {
    case 'from-the-future':
      return 'This career was saved by a newer version of the game (save format ' +
        r.version + '). Update to open it — it has not been damaged.';
    case 'unparseable':
      return 'That save file is damaged and could not be read.';
    case 'not-a-career':
      return 'That file is not a career save.';
    default:
      return 'That save could not be found.';
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Says what went wrong in plain words, with a way to carry on. */
function showFatal(what: string, detail: string, onBack?: () => void): void {
  document.querySelector('.fatal')?.remove();
  const box = document.createElement('div');
  box.className = 'fatal';
  box.setAttribute('role', 'alertdialog');
  const add = (tag: string, cls: string, text: string): HTMLElement => {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    box.appendChild(e);
    return e;
  };
  add('div', 'fatal-what', what);
  add('div', 'fatal-detail', detail);
  if (onBack) add('button', 'btn primary', 'Back to the menu').addEventListener('click', () => { box.remove(); onBack(); });
  add('button', onBack ? 'btn secondary' : 'btn primary', 'Reload the game')
    .addEventListener('click', () => window.location.reload());
  document.body.appendChild(box);
}

// Guard against a WebGL context failure so the player sees a message rather than
// a blank page.
try {
  const game = new Game();
  game.start().catch((err: unknown) => {
    console.error(err);
    document.getElementById('loading')?.classList.add('hidden');
    showFatal('This browser could not start the 3D graphics.',
      'Turn on hardware acceleration in the browser settings, or try another browser. (' + String(err) + ')');
  });
  (window as unknown as { __game: Game }).__game = game;
  // How many captured material sets resolved, for `probe:materials`. A getter
  // rather than a value because the load is in flight while this runs, and a
  // number sampled here would always be zero.
  Object.defineProperty(window, '__photoSets', { get: () => photoSetCount() });
} catch (err) {
  const el = document.getElementById('loading');
  if (el) {
    el.classList.remove('hidden');
    el.textContent = 'This browser could not start WebGL. ' + String(err);
  }
  console.error(err);
}

keepOffline();

// Keep unused imports honest.
void clamp;
