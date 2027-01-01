import { KEYBOARD, type ControlList } from '../input/controls';
import { clamp01, formatDelta, formatGap, formatLapTime, MS_TO_KPH } from '../core/MathUtils';
import { getCompound, compoundInk } from '../data/tires';
import { isOnlySession, liveGapCell } from '../race/Classification';
import { punctured, type RaceEngine } from '../race/RaceEngine';
import { NearView } from './NearView';
import { RevDial } from './RevDial';
import { ENGINE_HOT_C } from '../race/Mishaps';
import { PIT_STEPS, pitGuide } from '../race/PitGuide';
import {
  BATTERY_MODES, fuelSpareLaps, lapDeltaS, LIMITER_SHARE, newCarEnergy, readCarEnergy, tyreHeat, type TyreHeat,
} from '../race/WheelData';
import type { CarEntry } from '../race/CarEntry';
import type { OfferAbout } from '../race/StrategyWatch';
import type { InputController } from '../input/InputController';
import type { PadRect } from '../input/TouchPads';
import { bandOf, COMPONENT_NAMES, type ComponentId } from '../race/DamageModel';
import type {
  FlagSignal, RaceControlMessage, RaceNotice, TeamNote,
} from '../race/RaceControlManager';
import { TrackMap } from './TrackMap';
import {
  estimateSpeechMs, TeamRadio, URGENT, type RadioEvent, type RadioSpeaker, type RadioTurnSpec,
} from '../audio/TeamRadio';
import {
  pitCall, radioExchange, replyExchange, teamLine,
  type AlertTone, type PitReason, type RadioMoment, type RadioTurn, type TeamContext,
} from '../audio/radioLines';

// What the radio says is written in `src/audio/script/radio.ts` and chosen by
// `src/audio/radioLines.ts`. The checks read it through here, where it is shown.
export {
  pitCall, radioExchange, radioVariantCount, replyExchange, setRadioVariantSeed, teamLine,
  type AlertTone, type PitReason, type RadioMoment, type RadioTurn, type TeamContext,
} from '../audio/radioLines';

/**
 * Telemetry HUD, timing tower, team radio and touch overlay.
 *
 * Built from DOM elements rather than drawn into the canvas. A racing HUD is
 * mostly text that changes every frame, and the browser's text rasteriser is
 * faster and sharper than anything reasonable to draw in WebGL — and it scales
 * correctly on a high-DPI phone for free.
 *
 * The performance rule that matters: every element is created ONCE and only its
 * text content or a CSS custom property is touched per frame. Rebuilding the
 * timing tower's markup each frame would cause layout thrash and dominate the
 * frame budget. Values are also compared before writing, because assigning
 * identical text still invalidates layout in some browsers.
 */

/**
 * One line of the running order.
 *
 * Seven cells, in the order a broadcast timing panel puts them: a team-colour
 * bar, the position — in a filled red cell for the leader — the team's own
 * generated mark in its livery colour, the three-letter code in heavy white
 * caps, the gap, the tyre compound as a single colour-coded letter, and the
 * status badges in a column of their own.
 *
 * THE BADGE COLUMN IS THE POINT OF THIS PASS. "You can see who has set the
 * fastest lap, who's got a penalty, who's out, what tire compounds etc." —
 * four facts about twenty cars, all of them on one panel, none of them needing
 * a word. A purple square with a stopwatch is the fastest lap, a red square
 * with an exclamation is a penalty — the same glyph the penalty banner ends
 * with, deliberately, so the two read as one system — and a chequered square is
 * a car that has finished. A retired car keeps its place at the foot of the
 * order with the whole row dimmed and `Out` where the gap was.
 *
 * WHY THE CODE AND NOT THE NAME. The row this replaces set the driver's given
 * name and surname over their team's name, on the argument that an
 * abbreviation means nothing to somebody who has not learnt the field. What it
 * cost was the rest of the row: three lines of type in a 336-pixel panel
 * leaves no column for the tyre, none for the badges, and half the field's
 * worth of rows. The identification is not gone — it has moved to the mark
 * beside the code, which is in the team's own livery colour, and the two
 * together are what a broadcast tower identifies a car by.
 *
 * `seen` is the whole performance story. Every cell is compared before it is
 * written, so a frame in which nothing overtakes anybody writes nothing at all
 * — and the mark, which is a five-element SVG, is only rebuilt when the car in
 * the row changes team, which happens once a session at most. The badges are
 * three elements whose display is toggled off one diffed string, so a car
 * taking the fastest lap costs one comparison and one class write.
 */
interface Row {
  root: HTMLElement;
  bar: HTMLElement;
  pos: HTMLElement;
  mark: HTMLElement;
  code: HTMLElement;
  /** The car's own best lap. Drawn only in a Lap Time Classified Session. */
  time: HTMLElement;
  gap: HTMLElement;
  tyre: HTMLElement;
  badges: HTMLElement;
  seen: {
    pos: string; code: string; tyre: string; stops: string; gap: string; time: string;
    markTeam: string; colour: string; badges: string; state: string;
  };
}

/** What the start gantry did this frame. */
export type StartLightEvent =
  | { kind: 'none' }
  | { kind: 'light'; index: number }
  | { kind: 'go' };

export class Hud {
  readonly root: HTMLElement;

  private speed!: HTMLElement;
  private gear!: HTMLElement;
  private gearMode!: HTMLElement;
  private drsBadge!: HTMLElement;
  private ersFill!: HTMLElement;
  private ersBadge!: HTMLElement;
  private ersMode!: HTMLElement;
  private ersLabel!: HTMLElement;
  /** Brake balance last frame, and when it last moved. */
  private lastBias = -1;
  private biasShownAt = -1e9;
  private ersPercent!: HTMLElement;

  /** Damage panel: one SVG part per component. */
  private damagePanel!: HTMLElement;
  private readonly damageParts = new Map<ComponentId, SVGElement>();
  private damageSummary!: HTMLElement;

  /** Sector tiles, top right: one per sector, coloured by the rules above. */
  private sectorCells: HTMLElement[] = [];
  private sectorTimes: HTMLElement[] = [];
  private readonly seenSector = [0, 0, 0];

  /** The session the accumulated state belongs to. */
  private lastEngine: RaceEngine | null = null;
  /** Circuit map, rebuilt when the session changes. */
  private mapPanel!: HTMLElement;
  private mapHolder!: HTMLElement;
  private mapTitle!: HTMLElement;
  private map: TrackMap | null = null;
  /** One pill per timing sector, under the map, showing that sector's flag. */
  private sectorFlagPills: HTMLElement[] = [];
  private sectorFlagRow!: HTMLElement;
  private readonly sectorFlagShown: FlagSignal[] = ['green', 'green', 'green'];

  private fuelDelta!: HTMLElement;
  private lapCounter!: HTMLElement;
  private lapTotal!: HTMLElement;
  private lapBlock!: HTMLElement;
  private sessionName!: HTMLElement;
  private rowsBox!: HTMLElement;
  /** The flag band under the tower's header, and its two lines. */
  private flagBand!: HTMLElement;
  private flagBandLabel!: HTMLElement;
  private flagBandCause!: HTMLElement;
  private fastestBar!: HTMLElement;
  private fastestFirst!: HTMLElement;
  private fastestWho!: HTMLElement;
  private fastestTime!: HTMLElement;
  private lapTime!: HTMLElement;
  private lastLap!: HTMLElement;
  private bestLap!: HTMLElement;
  private delta!: HTMLElement;
  private gapAhead!: HTMLElement;
  private gapBehind!: HTMLElement;
  private leds: HTMLElement[] = [];
  private deltaBar!: HTMLElement;
  private deltaFill!: HTMLElement;
  /** Says that the gap is to the glass car out on the road. */
  private ghostTime!: HTMLElement;
  ghost = false;
  private helpOverlay!: HTMLElement;
  private teamStripe!: HTMLElement;

  private tyreCompound!: HTMLElement;
  /** The stop to come, beside the tyres it is about, and the letter of the next set. */
  private tyrePlanWords!: HTMLElement;
  private tyreNext!: HTMLElement;
  private tyrePlanSeen = '';
  private tyreWearFront!: HTMLElement;
  private tyreWearRear!: HTMLElement;
  private tyreTempFront!: HTMLElement;
  private tyreTempRear!: HTMLElement;

  private flagBanner!: HTMLElement;
  private diagnostics!: HTMLElement;

  // --- The left rail -------------------------------------------------------
  /** The bottom-anchored column the whole team side stacks into. */
  private notices!: HTMLElement;
  private alertStack!: HTMLElement;
  /**
   * Where the pit sheet lives, so it is laid out BY the rail rather than over
   * it. Public because the app shell owns the sheet — the sheet mutates the
   * car, which is not the instrument cluster's business — but the rail owns
   * where it sits.
   */
  pitSlot!: HTMLElement;
  /** True while the pit sheet is up, which changes what else the rail may show. */
  private pitSheetOpen = false;
  private pitCue!: HTMLElement;
  private pitCueText!: HTMLElement;
  /** The stop, one instruction at a time, top centre. */
  /** Somebody is being taught to drive, on a card of their own. */
  lesson = false;
  private pitGuideEl!: HTMLElement;
  private pitGuideTitle!: HTMLElement;
  private pitGuideSub!: HTMLElement;
  private readonly pitGuideSteps: HTMLElement[] = [];
  /** The control that changes the battery, or nothing on a touch screen. */
  private batteryKey = 'E';
  private drsKey = 'Shift';
  private overrideKey = 'Shift';
  private readonly energy = newCarEnergy();
  private overrideRow!: HTMLElement;
  private overrideState!: HTMLElement;
  /** What to press to pit, in the words of whatever the player is holding. */
  pitAction = 'PRESS L';
  private answerKeys: { yes: string; no: string } | null = null;
  /** Radio raised while the tyre sheet was up, kept for when it is put away. */
  private heldCard: { at: number; raise: () => void } | null = null;
  private neutralCue!: HTMLElement;
  private neutralCueText!: HTMLElement;
  private neutralCueTag!: HTMLElement;
  /** The hint about Override, and how long it stands. It borrows race control's strip. */
  private overrideHint = '';
  private overrideHintUntil = -1;

  private subtitleEl!: HTMLElement;
  private subtitleWho!: HTMLElement;
  private subtitleText!: HTMLElement;
  private radioCard!: HTMLElement;
  private radioMark!: HTMLElement;
  private radioDriver!: HTMLElement;
  private radioTitle!: HTMLElement;
  private radioTurnsEl!: HTMLElement;
  private readonly radioTurnRows: HTMLElement[] = [];
  /** Timers for the card currently on screen, cleared when it is replaced. */
  private radioTimers: number[] = [];

  // --- The radio, and the clock the card types to --------------------------
  /**
   * THE ONE RADIO.
   *
   * The switch for its voices is on the Audio tab of Settings, and this is the
   * only client.
   *
   * The typewriter is driven off this object's `word` events rather than off an
   * interval of its own. A rate is a guess about a line; every recording knows
   * when each of its words starts. So there is no rate here. There is one clock.
   *
   * Injected where there is one to inject — `main.ts` hands over the
   * `AudioEngine`'s instance, which is the one attached to the mix and the only
   * one that can make a sound. A HUD built by a probe harness with no audio
   * engine gets one of its own instead, silent but with the same clock, so the
   * card types at the right pace everywhere and there is never a second
   * typewriter implementation for the no-audio case.
   */
  private radio: TeamRadio;
  /** Non-null only while the HUD is running on a radio it made itself. */
  private ownRadio: TeamRadio | null;
  private unsubscribeRadio: (() => void) | null = null;
  /** Transmission id -> which row of the card it is being typed into. */
  private radioRowOf = new Map<number, number>();
  /** Transmissions of the exchange on screen that have not ended yet. */
  private radioPending = new Set<number>();
  /** Whether the card on screen is holding for an answer. */
  private radioAsking = false;
  /**
   * Whether there is a transmission the card is currently carrying.
   *
   * Separate from whether the card is DISPLAYED, because those are now two
   * different things: `fitRail` parks the card when the rail's band is too
   * short for it and `sizeRadioCard` brings it back when the band grows, and
   * neither of them is allowed to decide that the transmission is over. Only
   * the dwell and a replacement do that.
   */
  private radioLive = false;

  // --- The answer affordance ------------------------------------------------
  /**
   * The row of buttons, and the question they belong to.
   *
   * GENERAL, AND DRIVEN FROM OUTSIDE. There is nothing about tyres or pit stops
   * in any of this: a `RadioQuestion` is an id, two labels, a clock and a
   * function that takes a boolean. The HUD does not know what it is asking, and
   * that is the point — `engine.pitWall` is one source, the stewards will be a
   * second, and neither of them has to be special-cased here to become one.
   */
  private radioChoice!: HTMLElement;
  private radioAsk!: HTMLElement;
  private radioYes!: HTMLElement;
  private radioNo!: HTMLElement;
  private radioClock!: HTMLElement;
  /** The question on screen, or null. */
  private question: RadioQuestion | null = null;
  /** The last question id offered, so the card is raised once per call. */
  private questionShown = 0;

  private weatherPanel!: HTMLElement;
  private weatherPill!: HTMLElement;
  private weatherTemps!: HTMLElement;

  /** The noticeboard, top centre. Race control and nothing else. */
  private controlStack!: HTMLElement;
  /** Bulletins on the noticeboard, oldest first. */
  private controlCards: HTMLElement[] = [];
  /**
   * How many bulletins race control has filed this session.
   *
   * `reference/target/77.png` ends its strip in a coloured block carrying a
   * numeral — the message's own number in the session's run of bulletins, which
   * is how a broadcast lets a viewer who looked away know they missed one, and
   * how race control's own timing feed indexes them. Nothing upstream carries
   * it: `RaceControlMessage` has a `time` and no ordinal, so the counter lives
   * here rather than being invented in `RaceControlManager` for one graphic.
   * It counts bulletins DRAWN, which is what the number on screen means.
   */
  private controlSeq = 0;
  /** Cards on screen, oldest first. */
  private alertCards: HTMLElement[] = [];
  /** The pit advice the pop-up last spoke, so it speaks once per change. */
  private lastAdvice = '';
  private readonly advisedAt = new Map<string, number>();
  private scratchedAt = -1e9;
  /** When the wall last mentioned stones on the tyres. There are two ways of saying it. */
  private dirtyAt = -1e9;
  private mateScratchedAt = -1e9;
  /** Signature of what is pinned to the rail, for `enforceRailBudget`. */
  private lastPinned = '';
  /** Which team the portraits and the radio mark were drawn for. */
  private markedTeam = '';
  /** Driver codes of the field — tokens `relayed` must leave in capitals. */
  private keepCaps = new Set<string>();
  /** Driver code to car number, for the official banner's `44 (HAM)` form. */
  private carNumbers = new Map<string, number>();
  /** Race-control state the radio card has already reacted to. */
  private lastNeutral = 'none';
  private lastSessionFlag = 'green';
  /** The flag is out and the driver has not been told yet. */
  private flagOwed = false;
  private radioPitShown = false;
  private calledInAt = 0;
  /** The ending phase already announced, so each step of it fires once. */
  private lastEndingPhase = 'none';
  /** True once the driver has been told they are under the delta this period. */
  private deltaShown = false;

  private tower!: HTMLElement;
  private startLights!: HTMLElement;
  private readonly startBulbs: HTMLElement[][] = [];
  /** Lights lit last frame, so each transition fires exactly once. */
  private litCount = -1;
  private rows: Row[] = [];
  /**
   * The tower's shape — row count and whether the flag band is out.
   *
   * The only two things that change its HEIGHT, and the rail below it is laid
   * out against that height. Kept as a string so one compare covers both and
   * `Hud.update` measures nothing on the frames where neither has moved.
   */
  private lastTowerShape = '';

  /** The elastic row height last written, so it is written on change only. */
  private lastRowPx = 0;
  private flagBandShown = false;

  private buttonBar!: HTMLElement;
  private cameraButton!: HTMLElement;
  private pitButton!: HTMLElement;
  private menuButton!: HTMLElement;

  private touchOverlay!: HTMLElement;
  private drsPad!: HTMLElement;
  private batteryPad!: HTMLElement;
  private joystick!: HTMLElement;
  private joystickKnob!: HTMLElement;
  private throttlePad!: HTMLElement;
  private brakePad!: HTMLElement;
  private stickRest!: HTMLElement;
  private wheelPanel!: HTMLElement;
  private timingPanel!: HTMLElement;
  private carPanel!: HTMLElement;
  private gapsPanel!: HTMLElement;
  private safeRuler!: HTMLElement;

  /**
   * The last race-control bulletin relayed.
   *
   * Identity, not a count. The log is capped at sixty entries and SHIFTS when
   * it is full, so `messages.length` stops growing — and a HUD watching the
   * length silently stops relaying anything for the rest of a busy race. The
   * panel this replaced had that bug from the day it was written.
   */
  private lastMessage: RaceControlMessage | null = null;

  /**
   * How long a pop-up and a radio card stand before they leave, ms.
   *
   * A property rather than a constant for one reason, and it is worth stating
   * because it is a test seam in production code: a single headless screenshot
   * of a 1400x900 WebGL page under a software rasteriser takes several seconds,
   * which is long enough that a seven-second pop-up had come and gone before
   * the shutter closed. The sweep photographed a HUD with no notifications on
   * it and the notifications were working the whole time. The shoot harness
   * raises this; nothing else touches it.
   */
  alertDwellMs = ALERT_LIFE_MS;
  radioDwellMs = RADIO_LIFE_MS;

  /** Called when the on-screen camera button is used. */
  onCameraPressed: (() => void) | null = null;
  /** Called when the on-screen pit button is used. */
  onPitPressed: (() => void) | null = null;
  /** Called when the on-screen menu button is used. */
  onMenuPressed: (() => void) | null = null;
  /** The two on-screen buttons a phone has for DRS and the battery. */
  onDrsHeld: ((held: boolean) => void) | null = null;
  onBatteryPressed: (() => void) | null = null;
  /** The driver has answered the engineer, with either answer. */
  onRadioAnswered: (() => void) | null = null;

  private readonly dial = new RevDial();

  constructor(parent: HTMLElement, radio?: TeamRadio) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.ownRadio = radio ? null : new TeamRadio();
    this.radio = radio ?? (this.ownRadio as TeamRadio);
    this.build();
    parent.appendChild(this.root);
    window.addEventListener('pointermove', this.mouseMoved);
    this.unsubscribeRadio = this.radio.addListener((ev) => this.onRadioEvent(ev));

    // The HUD is pointer-events:none so it never blocks the driving surface;
    // these two controls opt back in.
    const wire = (el: HTMLElement, handler: () => void) => {
      el.style.pointerEvents = 'auto';
      const fire = (e: Event) => { e.preventDefault(); e.stopPropagation(); handler(); };
      el.addEventListener('click', fire);
      el.addEventListener('touchstart', fire, { passive: false });
    };
    wire(this.cameraButton, () => this.onCameraPressed?.());
    wire(this.pitButton, () => this.onPitPressed?.());
    wire(this.menuButton, () => this.onMenuPressed?.());
    wire(this.batteryPad, () => this.onBatteryPressed?.());
    const hold = (el: HTMLElement, handler: (held: boolean) => void) => {
      el.style.pointerEvents = 'auto';
      for (const [name, held] of [['touchstart', true], ['touchend', false], ['touchcancel', false]] as const) {
        el.addEventListener(name, (e) => { e.preventDefault(); e.stopPropagation(); handler(held); },
          { passive: false });
      }
    };
    hold(this.drsPad, (held) => this.onDrsHeld?.(held));
    wire(this.radioYes, () => this.answerRadio(true));
    wire(this.radioNo, () => this.answerRadio(false));
  }

  /**
   * Points the card at the radio that can actually make a sound.
   *
   * The app shell owns the `AudioEngine`, which owns the one `TeamRadio` that
   * is attached to the mix; the HUD is built before audio has been unlocked, so
   * it starts on a silent one of its own and is handed the real one here. The
   * throwaway is disposed rather than left holding timers.
   */
  useRadio(radio: TeamRadio): void {
    if (radio === this.radio) return;
    this.unsubscribeRadio?.();
    this.hideRadioCard(true);
    this.ownRadio?.dispose();
    this.ownRadio = null;
    this.radio = radio;
    this.unsubscribeRadio = radio.addListener((ev) => this.onRadioEvent(ev));
  }

  private el(cls: string, parent: HTMLElement, text = ''): HTMLElement {
    const d = document.createElement('div');
    d.className = cls;
    if (text) d.textContent = text;
    parent.appendChild(d);
    return d;
  }

  private build(): void {
    // --- Top left: the driver tower ---------------------------------------
    //
    // Position, code, tyre and gap, leader picked out, with the lap count in
    // the header — the graphic a broadcast leaves on screen permanently,
    // because it is the only one that answers "what is happening in the race".
    this.tower = this.el('hud-panel hud-tower', this.root);
    this.tower.dataset.probe = 'tower';
    // A team-colour stripe down the edge: instantly identifies whose car you
    // are in, and it is how every broadcast graphic does it.
    this.teamStripe = this.el('hud-stripe', this.tower);

    // --- The header -------------------------------------------------------
    //
    // TWO LINES, IN THE REFERENCE'S OWN ORDER — `reference/target/68.png`:
    //
    //     +-----------------------+
    //     |   [F1 mark]   RACE    |   <- the mark, then the SESSION word
    //     +-----------------------+
    //     |      LAP 3/57         |   <- centred, current lap heavy
    //     +-----------------------+
    //
    // What changed for #76, and both changes are the reference disagreeing
    // with what was here:
    //
    //  - the second slot used to carry the CIRCUIT NAME (`MONZA`). The
    //    reference carries the session word — `RACE`, `Q1`, `Q2`, `Q3`,
    //    `DAY 1` — which is the fact a board about the session should print,
    //    and the circuit is already named on the map panel and in the pause
    //    menu. It is one word either way; this is the word the reference uses.
    //  - the lap was on the SAME line, pushed to the right by `margin-left:
    //    auto` — measured at 0.846 of the panel's width. The reference gives
    //    it a line of its own, centred (0.500), on the lighter header ground.
    //    So do 73, 74, 75 and 80.
    //
    // The mark is this game's own (`F1SIM`), and it is the only wordmark
    // anywhere in the HUD. **Formula One's own mark is a registered trademark
    // and is deliberately not reproduced** — see the PR for what that costs
    // against the reference.
    const towerHead = this.el('tower-head', this.tower);
    const markLine = this.el('tower-markline', towerHead);
    this.el('tower-series', markLine).innerHTML = 'F1<b>SIM</b>';
    this.sessionName = this.el('tower-session', markLine, '');
    const lapBlock = this.el('tower-lapblock', towerHead);
    this.lapBlock = lapBlock;
    this.el('tower-lapword', lapBlock, 'LAP');
    this.lapCounter = this.el('tower-lapnow', lapBlock, '1');
    this.el('tower-lapbar', lapBlock, '/');
    this.lapTotal = this.el('tower-laptotal', lapBlock, '50');

    // --- The flag band ----------------------------------------------------
    //
    // WHERE FLAG STATE BELONGS, and it took two complaints to get here. A
    // yellow flag used to be a strip across the top centre of the frame, over
    // the road, in the one place every camera in this game is pointed. It is
    // race control talking about the session, and the panel that says what the
    // session is doing is this one — so the flag is a full-width band directly
    // under the header, in the flag's own colour, with a second line naming the
    // cause. The centre of the frame keeps exactly one thing: the start.
    this.flagBand = this.el('tower-flagband', this.tower);
    this.flagBand.dataset.probe = 'flag';
    this.flagBandLabel = this.el('flagband-label', this.flagBand, '');
    this.flagBandCause = this.el('flagband-cause', this.flagBand, '');
    this.flagBand.style.display = 'none';

    // THE COLUMN HEADER IS GONE, and that is the reference rather than a
    // preference. `P . DRIVER . BEST . GAP` in small capitals across the top
    // of the order is a spreadsheet convention; no board in
    // `reference/target/` — 68, 69, 73, 74, 75 or 80 — has one, because a
    // position, a three-letter code and a `+1.230` do not need labelling to
    // anybody who has ever watched a race. It cost 24 pixels, which on a
    // 1400x900 desktop is a car on the board.
    //
    // The rows get a box of their own so the fastest-lap strip can sit under
    // them: rows are appended as the field is sized, and a footer appended
    // before them would end up in the middle of the order.
    this.rowsBox = this.el('tower-rows', this.tower);

    // The fastest lap, along the foot of the panel. The badge in the order
    // above says WHO holds it, which is what the eye wants mid-corner; this
    // says what it is, which is the number you read on the straight. Purple,
    // because purple is the outright best in this system and the fastest lap is
    // the definition of it.
    this.fastestBar = this.el('tower-fastest', this.tower);
    this.el('fastest-label', this.fastestBar, 'Fastest');
    this.fastestFirst = this.el('fastest-first', this.fastestBar, '');
    this.fastestWho = this.el('fastest-who', this.fastestBar, '');
    this.fastestTime = this.el('fastest-time', this.fastestBar, '');
    this.fastestBar.dataset.probe = 'fastest';

    // --- Top right: sectors and lap times ----------------------------------
    this.buildTimingPanel();

    // --- Start lights -------------------------------------------------------
    // Five red lights illuminate one per second, then all go out together.
    // The release is the lights going OUT, not a green — getting this wrong is
    // the fastest way to tell someone you have never watched a Grand Prix.
    this.startLights = this.el('hud-startlights hidden', this.root);
    for (let i = 0; i < 5; i++) {
      const col = this.el('hud-lightcol', this.startLights);
      // Two bulbs per column, as on the real gantry.
      this.startBulbs.push([
        this.el('hud-bulb', col),
        this.el('hud-bulb', col),
      ]);
    }

    // --- Bottom right: the circuit map ------------------------------------
    // Built lazily, once the session's track is known.
    this.mapPanel = this.el('hud-panel hud-map', this.root);
    this.mapTitle = this.el('map-title', this.mapPanel, '');
    this.mapHolder = this.el('map-holder', this.mapPanel);

    // A pill per timing sector under the map. The map itself is the precise
    // answer — it colours the actual corner — but at the size a HUD map runs on
    // a phone the difference between "sector 2 is yellow" and "sector 3 is
    // yellow" is a few pixels of hue on a thin line. These three pills are the
    // same information in the form the driver says it out loud, and they are
    // legible in peripheral vision, which the map is not.
    // Nothing to say, nothing shown: the row is up only while a flag is.
    const flagRow = this.el('map-flags', this.mapPanel);
    this.sectorFlagRow = flagRow;
    flagRow.style.display = 'none';
    for (let i = 0; i < 3; i++) {
      this.sectorFlagPills.push(this.el('map-flagpill flag-green', flagRow, 'S' + (i + 1)));
    }

    // --- Right column: the wheel display ----------------------------------
    //
    // "The speedometer is covering everything that's visible in this camera."
    // It was: a 470px pill across the bottom centre, which is exactly where the
    // road is in an onboard shot and where the car is in a chase one. The
    // reference broadcast HUD never puts anything there. It runs a single
    // column down the right edge — timing panel, then speed, gear, ERS and
    // battery under it — a tower down the left, small widgets in the corners,
    // and it leaves the whole middle and bottom of the screen alone.
    //
    // So this panel is now the second item in that right-hand column, directly
    // under the timing panel. Nothing was dropped to make it fit: every readout
    // that was on the pill is still here, re-flowed from one wide row into a
    // narrow stack. It also means there is no longer a stripped-down cockpit
    // variant, because a panel in the corner does not need one — see
    // `setCameraMode`.
    //
    // Laid out like a real steering-wheel dash rather than a games HUD: a big
    // gear numeral in its own disc on the left, the numeric readouts beside it,
    // and the shift lights across the top. The gear is the thing a driver
    // checks most often and the only item legible at a glance in peripheral
    // vision, which is why it gets the largest, highest-contrast element rather
    // than the speed.
    const bottom = this.el('hud-panel hud-wheel', this.root);
    this.wheelPanel = bottom;

    // Shift lights across the top edge. Green to amber to red, then flashing
    // at the limiter — you learn the position of the light you shift on, which
    // is faster to read than any bar.
    const ledRow = this.el('hud-leds', bottom);
    for (let i = 0; i < 15; i++) {
      this.leds.push(this.el('hud-led', ledRow));
    }

    const wheelRow = this.el('hud-wheelrow', bottom);

    // The gear disc, and under it which gearbox the player is driving.
    //
    // Issue #45: a number key used to be a permanent, invisible mode change —
    // press 4 on a menu and the car was in manual for the rest of the session
    // with nothing anywhere on screen saying so. The mode is now a caption on
    // the one element a driver already looks at, which is the least a mode can
    // cost and still be a mode. It sits in the gap under the numeral inside the
    // 58px disc rather than taking a new box, so no other panel moves.
    wheelRow.append(this.dial.root);
    const gearCol = this.el('hud-gearcol', wheelRow);
    const gearDisc = this.el('hud-geardisc', gearCol);
    this.gear = this.el('hud-gear', gearDisc, 'N');
    this.gearMode = this.el('hud-gearmode', gearCol, 'AUTO');

    const speedCell = this.el('hud-speed', wheelRow);
    this.speed = this.el('hud-speedvalue', speedCell, '0');
    this.el('hud-speedunit', speedCell, 'km/h');
    this.drsBadge = this.el('hud-drs', wheelRow, 'DRS');

    // The battery: what it is doing, the key that changes it, how much is left.
    this.ersBadge = this.el('hud-ersbadge', bottom);
    this.ersLabel = this.el('hud-erslabel', this.ersBadge, 'Battery');
    this.ersMode = this.el('hud-ersmodetext', this.ersBadge, '');
    this.ersPercent = this.el('hud-erspercent', this.ersBadge, '0%');
    const ersBar = this.el('hud-ersbar', this.ersBadge);
    this.ersFill = this.el('hud-ersfill', ersBar);
    this.overrideRow = this.el('hud-override', this.ersBadge);
    this.el('hud-overridename', this.overrideRow, 'Override');
    this.overrideState = this.el('hud-overridestate', this.overrideRow, '');

    // --- Bottom left: tyres and fuel --------------------------------------
    const carPanel = this.el('hud-panel hud-carstate', this.root);
    this.carPanel = carPanel;
    const tyreHeader = this.el('hud-tyreheader', carPanel);
    this.tyreCompound = this.el('hud-compound', tyreHeader, '');
    const plan = this.el('hud-tyreplan', tyreHeader, '');
    this.tyreNext = document.createElement('b');
    this.tyrePlanWords = document.createElement('span');
    plan.append(this.tyrePlanWords, this.tyreNext);

    const tyreGrid = this.el('hud-tyregrid', carPanel);
    const fWrap = this.el('hud-tyrewrap', tyreGrid);
    this.el('hud-tyrelabel', fWrap, 'Front');
    const fBar = this.el('hud-tyrebar', fWrap);
    this.tyreWearFront = this.el('hud-tyrefill', fBar);
    this.tyreTempFront = this.el('hud-tyretemp', fWrap, '--°');

    const rWrap = this.el('hud-tyrewrap', tyreGrid);
    this.el('hud-tyrelabel', rWrap, 'Rear');
    const rBar = this.el('hud-tyrebar', rWrap);
    this.tyreWearRear = this.el('hud-tyrefill', rBar);
    this.tyreTempRear = this.el('hud-tyretemp', rWrap, '--°');

    const fuelRow = this.el('hud-fuelrow', carPanel);
    this.el('hud-fuel', fuelRow, 'Spare fuel');
    this.fuelDelta = this.el('hud-fueldelta', fuelRow, '');

    // --- Damage panel -------------------------------------------------------
    this.buildDamagePanel();

    // --- Gaps -------------------------------------------------------------
    const gaps = this.el('hud-panel hud-gaps', this.root);
    this.gapsPanel = gaps;
    for (const side of ['Ahead', 'Behind'] as const) {
      const cell = this.el('hud-gap', gaps);
      this.el('hud-gaplabel', cell, side);
      const value = this.el('hud-gapvalue', cell, '');
      if (side === 'Ahead') this.gapAhead = value; else this.gapBehind = value;
    }

    // --- Weather bug -------------------------------------------------------
    this.buildWeather();

    // --- The start ----------------------------------------------------------
    // The one graphic still allowed in the middle of the frame, and the only
    // one that has ever earned it: five red lights and the count to them. Every
    // flag this used to carry is a band across the top of the running order
    // now — see `updateFlag`.
    this.flagBanner = this.el('hud-flag', this.root, '');
    // `start`, not `flag`: the flags moved into the tower band, which carries
    // the `flag` token now. This element is the countdown and nothing else.
    this.flagBanner.dataset.probe = 'start';
    this.flagBanner.style.display = 'none';

    // --- The noticeboard, top centre --------------------------------------
    //
    // TWO VOICES, TWO PLACES. "The FIA doesn't say shit but give notifications,
    // the rest of the stuff happens between the team principal and the driver."
    // Race control is a noticeboard — flags, incidents, verdicts, session state
    // — impersonal, terse, addressed to nobody. The pit wall is a person who
    // knows this driver. They were already drawn as two different systems; they
    // are now in two different parts of the frame, which is where a broadcast
    // puts them and is the difference between a split you can see and a split
    // you have to read.
    //
    // The top centre is free because the flag left it: see `updateFlag`. It is
    // the one band of the picture every camera in this game is pointing at sky
    // in, and a bulletin is the one thing that has to be seen by somebody who
    // is looking at the road.
    this.controlStack = this.el('hud-controls', this.root);
    this.controlStack.dataset.probe = 'controls';

    // --- The pit stop, step by step ---------------------------------------
    // In the bulletins' own column, so the two share the space and never meet.
    this.pitGuideEl = this.el('hud-pitguide', this.controlStack);
    this.pitGuideEl.dataset.probe = 'pitguide';
    this.pitGuideEl.setAttribute('role', 'status');
    this.pitGuideTitle = this.el('pg-title', this.pitGuideEl);
    this.pitGuideSub = this.el('pg-sub', this.pitGuideEl);
    const steps = this.el('pg-steps', this.pitGuideEl);
    for (const name of PIT_STEPS) {
      const step = this.el('pg-step', steps);
      this.el('pg-bar', step);
      this.el('pg-name', step, name);
      this.pitGuideSteps.push(step);
    }
    this.pitGuideEl.style.display = 'none';

    // --- The left rail -----------------------------------------------------
    this.buildNotices();

    // --- Camera + diagnostics ---------------------------------------------
    // Real buttons, not just a keyboard hint. The camera was bound to the `C` key
    // only, which is unusable on a phone and undiscoverable anywhere.
    this.buttonBar = this.el('hud-buttons', this.root);
    this.cameraButton = this.el('hud-btn', this.buttonBar, 'Camera');
    this.pitButton = this.el('hud-btn', this.buttonBar, 'Pit');
    // The way out. `P`/`Escape` already paused the simulation, but on a phone
    // there is no Escape key, and a pause with nothing on screen is
    // indistinguishable from the game having frozen.
    this.menuButton = this.el('hud-btn', this.buttonBar, 'Menu');
    this.diagnostics = this.el('hud-diag', this.root, '');

    // --- Controls help ----------------------------------------------------
    // Shown for the first few seconds of a session and on H. Needing to ask how
    // to brake is a UI failure, not a player failure.
    this.helpOverlay = this.el('hud-help', this.root);

    // --- Touch overlay ----------------------------------------------------
    this.touchOverlay = this.el('hud-touch', this.root);
    this.touchOverlay.style.display = 'none';
    this.safeRuler = this.el('touch-safe', this.touchOverlay);
    this.stickRest = this.el('touch-rest', this.touchOverlay, 'Steer');
    this.joystick = this.el('touch-joystick', this.touchOverlay);
    this.joystickKnob = this.el('touch-knob', this.joystick);
    this.brakePad = this.el('touch-pad touch-brake', this.touchOverlay, 'Brake');
    this.throttlePad = this.el('touch-pad touch-throttle', this.touchOverlay, 'Throttle');
    this.drsPad = this.el('touch-pad touch-drs', this.touchOverlay, 'DRS');
    this.batteryPad = this.el('touch-pad touch-battery', this.touchOverlay, 'Battery');
  }

  /**
   * The weather bug.
   *
   * It replaces a line of grey monospace across the top centre of the screen
   * that read `Dry AIR 18° TRACK 28°` — every fact present, none of them
   * legible at 200km/h, and standing in the middle of the frame while it
   * failed. Same three facts, in the shape a broadcast uses: a drawn sky, the
   * condition in a solid pill, the two temperatures under it.
   */
  private buildWeather(): void {
    this.weatherPanel = this.el('hud-weather is-dry', this.root);
    this.weatherPanel.dataset.probe = 'weather';
    const glyph = this.el('weather-glyph', this.weatherPanel);
    glyph.appendChild(weatherGlyphSvg());
    const body = this.el('weather-body', this.weatherPanel);
    this.weatherPill = this.el('weather-pill', body, 'DRY TRACK');
    this.weatherTemps = this.el('weather-temps', body, '');
  }

  /**
   * The notice stack: the pit wall's whole side of the conversation.
   *
   * Anchored at its BOTTOM edge, so it grows upward into empty sky rather than
   * downward over the car-state panel. The order of the children is the point:
   * the two LIVE cards — the pit line and the neutralisation line, which carry
   * numbers that change every frame — are last, so they hold a fixed position
   * on the screen that a driver can learn. Everything transient stacks above
   * them. A pop-up that shoves the distance-to-your-box two lines down the
   * instant it appears is a pop-up that costs you the pit entry.
   */
  private buildNotices(): void {
    // What the commentators are saying, one sentence at a time. Not in the rail: that is
    // the team's, and these two are not talking to the driver.
    this.near = new NearView(this.root);
    this.subtitleEl = this.el('hud-subtitle', this.root);
    this.subtitleEl.dataset.probe = 'subtitle';
    this.subtitleEl.style.display = 'none';
    this.subtitleWho = this.el('subtitle-who', this.subtitleEl, '');
    this.subtitleText = this.el('subtitle-text', this.subtitleEl, '');

    this.notices = this.el('hud-notices', this.root);

    // --- The radio card, top of the stack ---------------------------------
    //
    // THE BROADCAST CARD, not the social-media one. A television radio clip is
    // a compact three-line plate, and that is what belongs on screen while
    // somebody is driving: the driver's SURNAME in his team's colour, hard
    // caps, right-aligned, with RADIO under it in white and the team's mark
    // beside it; an accent rule in the team colour; then the words themselves,
    // quoted, in heavy caps.
    //
    // THE COLOUR IS THE ATTRIBUTION and it is the only attribution there is:
    // the DRIVER speaks in his team's colour, the PIT WALL speaks in white.
    // Nothing is labelled, because a broadcast never labels them.
    //
    // The mark is this game's own generated geometry keyed to the team, in the
    // team's own colour. No real badge is reproduced.
    this.radioCard = this.el('hud-radiocard', this.notices);
    this.radioCard.dataset.probe = 'radio';
    this.radioCard.style.display = 'none';

    const head = this.el('radio-head', this.radioCard);
    this.radioMark = this.el('radio-mark', head);
    const who = this.el('radio-who', head);
    this.radioDriver = this.el('radio-driver', who, '');
    this.radioTitle = this.el('radio-title', who, 'Radio');
    // There is no voice switch here any more. There used to be — a 🔊 pip in
    // this header, on the argument that the moment somebody wants the radio to
    // stop talking is the moment it is talking — and it was the second of two
    // independent off-switches for one feature, the other being in Settings.
    // Two switches for one thing is worse than an inconvenient one, so the
    // Settings row is the survivor: it is the one that persists with the rest
    // of the player's settings rather than in a `localStorage` flag of its own.
    this.el('radio-rule', this.radioCard);

    // THE WAVEFORM, behind the words, in the team's colour at low alpha.
    //
    // It is the one thing on the plate that says AUDIO rather than text, and
    // that is the whole job: without it a card of quoted capitals is a caption,
    // and the reference plate is unmistakably a recording. Drawn as SVG in the
    // game's own geometry, built once, and never touched again — it does not
    // animate, because a waveform that dances to nothing is a lie about a
    // signal the game does not have, and because this sits behind live text
    // that is already being written a character at a time.
    this.radioCard.appendChild(waveformSvg());

    this.radioTurnsEl = this.el('radio-turns', this.radioCard);
    // Four slots, built once. The card is square now rather than a letterbox,
    // and a square carries the whole argument rather than the last two lines of
    // it — which is what makes it read as a transmission instead of a caption.
    // Creating elements inside an event handler that fires under a safety car
    // is how a frame gets dropped at the worst possible moment.
    for (let i = 0; i < RADIO_TURNS_SHOWN; i++) {
      const turn = this.el('radio-turn', this.radioTurnsEl);
      turn.style.display = 'none';
      this.radioTurnRows.push(turn);
    }

    // --- The answer ------------------------------------------------------
    //
    // "the conversation between the team and me should go two ways right not
    //  just one?"
    //
    // Built once and hidden, because the alternative is creating three buttons
    // inside the frame a strategy call arrives — which is a frame that already
    // has a neutralisation, twenty cars and a relayout in it.
    this.radioChoice = this.el('radio-choice', this.radioCard);
    this.radioChoice.style.display = 'none';
    this.radioAsk = this.el('radio-ask', this.radioChoice, '');
    const buttons = this.el('radio-buttons', this.radioChoice);
    this.radioYes = this.el('radio-btn is-yes', buttons, 'YES');
    this.radioNo = this.el('radio-btn is-no', buttons, 'NO');
    // The clock, drawn as a draining rule rather than as a number: an offer with
    // a countdown on it reads as a quiz, and this is a man asking a question.
    this.radioClock = this.el('radio-clock', this.radioChoice);

    // --- Transient pop-ups ------------------------------------------------
    this.alertStack = this.el('hud-alerts', this.notices);
    this.alertStack.dataset.probe = 'alerts';

    // --- The pit sheet ----------------------------------------------------
    //
    // A slot in the column rather than a panel floating over it. The sheet used
    // to be absolutely positioned at `left: 10px; bottom: 150px`, which put it
    // straight across the top-left corner of the radio card — the portrait and
    // half the principal's name behind an opaque panel — on every viewport at
    // once. Two boxes given fixed coordinates on the same edge will eventually
    // collide; two flex children of one column cannot.
    //
    // Below the pop-ups and above the live cues: it is a decision, so it wants
    // the stable position nearest the cues, and it outranks anything transient.
    this.pitSlot = this.el('hud-pitslot', this.notices);
    this.pitSlot.dataset.probe = 'pitslot';

    // --- The two live cards, pinned to the bottom -------------------------
    this.neutralCue = this.el('hud-neutral-cue', this.notices);
    this.neutralCueTag = this.el('cue-tag', this.neutralCue, 'Control');
    this.neutralCueText = this.el('cue-text', this.neutralCue, '');
    this.neutralCue.dataset.probe = 'neutral';
    this.neutralCue.style.display = 'none';

    this.pitCue = this.el('hud-pit-cue', this.notices);
    this.el('cue-tag', this.pitCue, 'Pit');
    this.pitCueText = this.el('cue-text', this.pitCue, '');
    this.pitCue.dataset.probe = 'pit';
    this.pitCue.style.display = 'none';
  }

  /** Builds the timing tower rows once, sized to the field. */
  private ensureRows(n: number): void {
    while (this.rows.length < n) {
      const root = this.el('tower-row', this.rowsBox);
      const bar = this.el('tower-bar', root);
      const pos = this.el('tower-pos', root, '');
      const mark = this.el('tower-mark', root);
      const code = this.el('tower-code', root, '');
      // The car's own best lap. Zero-width in a race — see `.hud-tower.is-timed`
      // — and the whole point of the panel in a session that is about lap times.
      const time = this.el('tower-time', root, '');
      const gap = this.el('tower-gap', root, '');
      const tyre = this.el('tower-tyre', root, '');
      // Three badges, built once and shown by class. Creating an element in the
      // frame a car takes the fastest lap is a layout in the frame something
      // interesting happened, which is the worst frame to spend one in.
      const badges = this.el('tower-badges', root);
      this.el('tbadge tb-fast', badges).appendChild(stopwatchSvg());
      this.el('tbadge tb-pit', badges, 'P');
      this.el('tbadge tb-pen', badges, '!');
      this.el('tbadge tb-fin', badges).appendChild(chequerSvg());
      this.rows.push({
        root, bar, pos, mark, code, time, gap, tyre, badges,
        seen: {
          pos: '', code: '', tyre: '', stops: '', gap: '', time: '',
          markTeam: '', colour: '', badges: '', state: '',
        },
      });
    }
  }

  /**
   * Updates every readout. Called once per rendered frame.
   * Writes only values that changed.
   */
  /**
   * A top-down car diagram, one shape per damaged component.
   *
   * Drawn as inline SVG rather than as a grid of labelled bars because damage
   * is fundamentally spatial: "front left" means something instantly on a
   * picture of a car and needs reading on a list. Each shape carries the id of
   * the component it represents, so the update loop only rewrites a fill colour
   * and never touches layout.
   */
  private buildDamagePanel(): void {
    this.damagePanel = this.el('hud-panel hud-damage', this.root);
    this.el('hud-damagetitle', this.damagePanel, 'Car');

    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 170');
    svg.setAttribute('class', 'hud-damagesvg');
    this.damagePanel.appendChild(svg);

    // A part is a rounded rect or polygon in car-space: nose at the top,
    // gearbox at the bottom, mirroring the view a pit wall screen would show.
    const part = (id: ComponentId, tag: 'rect' | 'polygon', attrs: Record<string, string>) => {
      const e = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      e.setAttribute('class', 'dmg-part');
      svg.appendChild(e);
      this.damageParts.set(id, e);
    };

    // Chassis spine — not a component, just context so the parts read as a car.
    const spine = document.createElementNS(NS, 'rect');
    for (const [k, v] of Object.entries({ x: '43', y: '26', width: '14', height: '96', rx: '5' })) {
      spine.setAttribute(k, v);
    }
    spine.setAttribute('class', 'dmg-chassis');
    svg.appendChild(spine);

    // Drawn as the driver sees it. The ids are the car model's, whose `L` is on
    // the driver's right: see `COMPONENT_NAMES`.
    part('frontWingR', 'rect', { x: '8', y: '8', width: '32', height: '13', rx: '3' });
    part('frontWingL', 'rect', { x: '60', y: '8', width: '32', height: '13', rx: '3' });
    part('suspFR', 'rect', { x: '10', y: '28', width: '20', height: '22', rx: '4' });
    part('suspFL', 'rect', { x: '70', y: '28', width: '20', height: '22', rx: '4' });
    part('sidepodR', 'rect', { x: '16', y: '66', width: '24', height: '44', rx: '6' });
    part('sidepodL', 'rect', { x: '60', y: '66', width: '24', height: '44', rx: '6' });
    part('floor', 'rect', { x: '38', y: '74', width: '24', height: '46', rx: '5' });
    part('engine', 'rect', { x: '40', y: '112', width: '20', height: '20', rx: '4' });
    part('suspRR', 'rect', { x: '8', y: '122', width: '22', height: '26', rx: '4' });
    part('suspRL', 'rect', { x: '70', y: '122', width: '22', height: '26', rx: '4' });
    part('gearbox', 'rect', { x: '42', y: '134', width: '16', height: '14', rx: '3' });
    part('rearWing', 'rect', { x: '20', y: '150', width: '60', height: '12', rx: '3' });

    this.damageSummary = this.el('hud-damagesummary', this.damagePanel, 'OK');
  }

  /**
   * Sectors and lap times, top right.
   *
   * Three sector tiles across the top, the lap in progress underneath in the
   * largest type on the screen, then last and best. Colour on the tiles carries
   * the entire verdict, which is why the times themselves can stay small: the
   * driver reads the colour at a glance mid-corner and the number only on the
   * straight.
   */
  private buildTimingPanel(): void {
    const panel = this.el('hud-panel hud-timing', this.root);

    this.timingPanel = panel;
    const row = this.el('timing-sectors', panel);
    for (let i = 0; i < 3; i++) {
      const cell = this.el('timing-sector', row);
      this.el('timing-sectorname', cell, 'S' + (i + 1));
      this.sectorCells.push(cell);
      this.sectorTimes.push(this.el('timing-sectortime', cell, '--.---'));
    }

    this.lapTime = this.el('timing-lap', panel, '0:00.000');

    const small = this.el('timing-small', panel);
    const lastWrap = this.el('timing-item', small);
    this.el('timing-label', lastWrap, 'Last');
    this.lastLap = this.el('timing-value', lastWrap, '--:--.---');
    const bestWrap = this.el('timing-item', small);
    this.el('timing-label', bestWrap, 'Best');
    this.bestLap = this.el('timing-value best', bestWrap, '--:--.---');

    // A signed bar for the delta. A number alone tells you the size of the gap;
    // a bar growing left or right of centre tells you instantly which side of
    // your best lap you are on, without reading anything.
    const deltaRow = this.el('timing-deltarow', panel);
    this.delta = this.el('timing-delta', deltaRow, '');
    this.ghostTime = this.el('hud-ghost', deltaRow, '');
    this.deltaBar = this.el('hud-deltabar', panel);
    this.deltaFill = this.el('hud-deltafill', this.deltaBar);
  }

  /**
   * Colours the three sector tiles.
   *
   * The rules, in priority order:
   *
   *   PURPLE  fastest anyone in the field has managed in that sector
   *   GREEN   the driver's own fastest of the session
   *   RED     the driver's own SLOWEST of the session
   *   YELLOW  anything else — slower than their best, but not their worst
   *
   * Purple outranks green because a sector can be both, and the field-wide
   * record is the more interesting fact. Green outranks red for the same
   * reason it does on a first flying lap, when the one time set is
   * simultaneously the fastest and the slowest.
   *
   * The driver's slowest is not tracked anywhere in the simulation — best
   * sectors are, worst are not — so it is accumulated here, off completed
   * sector times as they appear.
   */
  private updateTiming(engine: RaceEngine, player: CarEntry): void {
    const active = player.currentSectorIndex;

    for (let i = 0; i < 3; i++) {
      // A sector completes into `currentSectors`; watching that array catches
      // every completed sector exactly once, including the last one, which is
      // closed out by the line crossing rather than by a boundary.
      const done = player.currentSectors[i];
      if (done > 1 && done !== this.seenSector[i]) {
        this.seenSector[i] = done;
      }

      // Show the sector being driven live, the rest as last set.
      let time: number;
      let live = false;
      if (i === active) {
        // Nothing is timed on an out lap, least of all while the car is still in the garage.
        time = player.onOutLap ? 0 : player.currentSectorElapsed(engine.time);
        live = true;
      } else {
        time = player.currentSectors[i] > 0 ? player.currentSectors[i] : player.lastSectors[i];
      }

      setText(this.sectorTimes[i], time > 0 ? time.toFixed(3) : '--.---');

      let cls = 'timing-sector';
      if (live) cls += ' live';
      else if (time > 0) {
        const best = player.bestSectors[i];
        if (engine.isSessionBestSector(i, time)) cls += ' purple';
        else if (best > 0 && time <= best + 1e-4) cls += ' green';
        else cls += ' yellow';
      }
      setClass(this.sectorCells[i], cls);
    }
  }

  /**
   * Colours each part of the car diagram by its component's health.
   *
   * Writes only a class per part, and only when the band changes. Health moves
   * continuously under kerb wear, so writing a fresh fill colour every frame
   * would touch twelve SVG elements sixty times a second for a difference
   * nobody can see; four discrete bands are all the eye resolves anyway.
   */
  private updateDamage(player: CarEntry): void {
    const d = player.damage;
    for (const [id, el] of this.damageParts) {
      const cls = 'dmg-part dmg-' + bandOf(d.health[id]);
      if (el.getAttribute('class') !== cls) el.setAttribute('class', cls);
    }

    // The summary names the single worst part, because that is the decision the
    // driver actually has to make — whether this is worth pitting for.
    const worst = d.worst();
    const band = bandOf(worst.health);
    // A tyre going down and an engine cooking are on no part of the drawing.
    const p = player.physics;
    let flat = -1;
    for (let w = 0; w < 4; w++) if (player.tyreLeak[w] > 0 && (flat < 0 || p.tyreAir[w] < p.tyreAir[flat])) flat = w;
    const trouble = flat >= 0 ? 'Puncture (' + ['FL', 'FR', 'RL', 'RR'][flat] + ')'
      : player.engineC > ENGINE_HOT_C ? 'Engine ' + Math.round(player.engineC) + '°'
        : p.tyreDirt.some((d) => d > 0.3) && band === 'ok' ? 'Dirty tyres' : '';
    if (trouble) {
      setText(this.damageSummary, trouble);
      setClass(this.damageSummary, 'hud-damagesummary dmg-text-' + (flat >= 0 ? 'critical' : 'worn'));
      this.root.classList.toggle('is-hurt', true);
      this.root.classList.toggle('car-news', true);
      return;
    }
    const text = band === 'ok'
      ? 'OK'
      : COMPONENT_NAMES[worst.id] + ' ' + Math.round(worst.health * 100) + '%';
    setText(this.damageSummary, text);
    setClass(this.damageSummary, 'hud-damagesummary dmg-text-' + band);
    // On a phone the diagram has the map's place, and only while it has something to say.
    this.root.classList.toggle('is-hurt', band === 'damaged' || band === 'critical');
    this.root.classList.toggle('car-news', band !== 'ok');
  }

  /**
   * Builds or rebuilds the circuit map when the session's track changes.
   *
   * It cannot be built with the rest of the HUD: the HUD outlives sessions and
   * exists before any circuit has been chosen, and it is bound to a specific
   * set of cars. Rebuilding costs one pass over the spline, once per session.
   */
  private updateMap(engine: RaceEngine): void {
    const rc = engine.raceControl;
    if (!this.map) {
      this.mapHolder.textContent = '';
      this.map = new TrackMap(engine.track, engine.cars, rc.marshalSectorCount);
      this.mapHolder.appendChild(this.map.root);
      setText(this.mapTitle, engine.track.def.name.toUpperCase());
    }
    this.map.update(rc);

    // The three pills. Read from the same `signalBetween` the map's own sector
    // chips use, so the pill and the chip cannot disagree.
    const s1 = engine.track.def.sector1EndS;
    const s2 = engine.track.def.sector2EndS;
    const bounds: [number, number][] = [[0, s1], [s1, s2], [s2, engine.track.length]];
    for (let i = 0; i < 3; i++) {
      const sig = rc.signalBetween(bounds[i][0], bounds[i][1]);
      if (sig !== this.sectorFlagShown[i]) {
        this.sectorFlagShown[i] = sig;
        setClass(this.sectorFlagPills[i], 'map-flagpill flag-' + sig);
        setText(this.sectorFlagPills[i], SECTOR_PILL_TEXT[sig].replace('#', String(i + 1)));
        setStyle(this.sectorFlagRow, 'display', this.sectorFlagShown.some((f) => f !== 'green') ? 'flex' : 'none');
      }
    }
  }

  /**
   * Drives the start gantry.
   *
   * Returns an event rather than a state so the caller can fire the beep and
   * the flash on exactly the frame they happen, without keeping its own copy of
   * the sequence's progress and risking the two drifting apart.
   *
   * @param lit red pairs showing, from `engine.startLightsLit`
   */
  updateStartLights(lit: number, started: boolean): StartLightEvent {
    if (started) {
      const wasCounting = this.litCount >= 0;
      if (wasCounting) {
        this.startLights.classList.add('hidden');
        this.litCount = -1;
        this.placeSubtitle();
        // The release is the lights going OUT, not a green light. Getting that
        // wrong is the fastest way to tell someone you have never watched a
        // Grand Prix.
        return { kind: 'go' };
      }
      return { kind: 'none' };
    }

    this.startLights.classList.remove('hidden');
    if (lit === this.litCount) return { kind: 'none' };

    for (let i = 0; i < 5; i++) {
      const on = i < lit;
      for (const bulb of this.startBulbs[i]) {
        setClass(bulb, 'hud-bulb' + (on ? ' on' : ''));
      }
    }
    const lighting = lit > this.litCount && lit > 0;
    this.litCount = lit;
    return lighting ? { kind: 'light', index: lit } : { kind: 'none' };
  }

  update(engine: RaceEngine, player: CarEntry, input: InputController, fps: number, drawCalls: number): void {
    const p = player.physics;

    // A new session resets everything the HUD accumulates itself. The HUD
    // outlives sessions — it is built once, with the page — so without this a
    // qualifying run's slowest sector would still be colouring tiles in the
    // race that follows.
    if (engine !== this.lastEngine) {
      this.lastEngine = engine;
      this.seenSector[0] = this.seenSector[1] = this.seenSector[2] = 0;
      // Everything already in the log belongs to the session that just ended,
      // or to the part of this one that happened before the HUD was pointed at
      // it. Neither is news.
      const log = engine.raceControl.messages;
      this.lastMessage = log.length > 0 ? log[log.length - 1] : null;
      this.map = null;
      this.lastAdvice = '';
      this.advisedAt.clear();
      this.scratchedAt = -1e9; this.dirtyAt = -1e9;
      this.mateScratchedAt = -1e9;
      this.lastBias = -1;
      this.lastNeutral = 'none';
      this.lastSessionFlag = 'green';
      this.flagOwed = false;
      this.radioPitShown = false;
      // Every race counts its questions from one.
      this.questionShown = 0;
      this.question = null;
      this.hideRadioCard(true);
      for (const c of this.alertCards.slice()) this.dismissAlert(c, true);
      for (const c of this.controlCards.slice()) this.dismissControl(c, true);
      // The field's driver codes, so `relayed` knows which three-letter words
      // are people. Built once per session; the field does not change inside
      // one, and guessing instead turns "the" into a driver.
      this.keepCaps = new Set(engine.cars.map((c) => c.driver.code));
      // And the code-to-number table the official banner needs. Race control
      // names a car by its NUMBER with the code in brackets — `CARS 44 (HAM)
      // AND 1 (VER)` — and the notice carries only the code, so the banner
      // resolves it here. Built once per session for the same reason.
      this.carNumbers = new Map(engine.cars.map((c) => [c.driver.code, c.driver.raceNumber]));
    }

    this.root.classList.toggle('has-mouse', performance.now() - this.mouseAt < MOUSE_SHOWN_MS);

    // --- Speed, gear, rpm -------------------------------------------------
    setText(this.speed, Math.round(p.speedKph).toString());
    const gearLabel = p.inReverse ? 'R'
      : p.speedMs < 0.6 && player.appliedControls.throttle < 0.02 ? 'N'
      : String(p.gear);
    setText(this.gear, gearLabel);
    setClass(this.gear, 'hud-gear' + (p.inReverse ? ' reverse' : ''));
    // Which gearbox, straight off the input layer rather than off a copy — a
    // second source of truth for a mode is how the mode goes invisible again.
    const manual = input.gearMode === 'manual';
    setText(this.gearMode, manual ? (input.ownGears && input.lastSource === 'keyboard' ? 'MANUAL · G' : 'MANUAL') : 'AUTO');
    setClass(this.gearMode, 'hud-gearmode' + (manual ? ' manual' : ''));

    // Shift lights: green up to 80%, amber to 94%, red beyond, all flashing at
    // the limiter — the pattern a real wheel uses.
    const frac = p.rpmFraction;
    const lit = Math.round(clamp01((frac - 0.45) / 0.55) * this.leds.length);
    const limiter = frac > LIMITER_SHARE;
    const flashOn = limiter && (Math.floor(performance.now() / 70) & 1) === 0;
    for (let i = 0; i < this.leds.length; i++) {
      const on = limiter ? flashOn : i < lit;
      const band = i < 7 ? 'g' : i < 12 ? 'a' : 'r';
      setClass(this.leds[i], 'hud-led led-' + band + (on ? ' on' : ''));
    }

    this.dial.update(frac, limiter && !flashOn, p.spec.redlineRpm);

    // --- Wings ------------------------------------------------------------
    const mine = p.drsAvailable && input.wings !== 'auto';
    const wingKey = mine && this.drsKey ? ' · ' + this.drsKey : '';
    setClass(this.drsBadge, 'hud-drs' + (p.drsOpen ? ' drs-open' : mine ? ' drs-armed' : ''));
    setText(this.drsBadge, input.wings === 'drs' ? (p.drsOpen ? 'DRS open' : 'DRS' + wingKey)
      : p.drsOpen ? 'Wings\nopen' : mine ? 'Wings' + wingKey.replace(' · ', '\n') : 'Wings\nshut');

    // --- ERS --------------------------------------------------------------
    setStyle(this.ersFill, 'width', (p.ersChargePercent * 100).toFixed(1) + '%');
    const mode = input.ersModeNow;
    setText(this.ersMode, BATTERY_MODES[mode] + (this.batteryKey ? ' · ' + this.batteryKey : ''));
    // An arrow while energy is going in: under braking, and off the throttle.
    const charging = p.ersHarvestW > CHARGING_W && p.ersChargePercent < 0.995;
    const energy = readCarEnergy(p, this.energy);
    setText(this.ersPercent, energy.clipping ? 'Empty' : (charging ? '▲ ' : '') + Math.round(p.ersChargePercent * 100) + '%');
    setStyle(this.ersPercent, 'color', charging ? 'var(--good)' : energy.clipping ? 'var(--bad)' : '');

    // Override: earned by being close, and one word for where the driver is with it.
    const { override } = energy;
    setStyle(this.overrideRow, 'display', override === null ? 'none' : '');
    if (override !== null) {
      setClass(this.overrideRow, 'hud-override is-' + override);
      setText(this.overrideState, override === 'on' ? 'On' : override === 'used' ? 'Used'
        : override === 'off' ? 'Under 1 second' : this.overrideKey ? 'Hold ' + this.overrideKey : 'Ready');
    }
    setClass(this.ersBadge, 'hud-ersbadge ers-' + mode + (override === null ? '' : ' has-override')
      + (override === 'on' || override === 'ready' ? ' can-override' : ''));

    // The brake knob, shown in place of the battery for a moment after a click.
    const bias = p.brakeBiasFront;
    if (this.lastBias >= 0 && Math.abs(bias - this.lastBias) > 1e-6) this.biasShownAt = performance.now();
    this.lastBias = bias;
    const showBias = performance.now() - this.biasShownAt < BIAS_SHOWN_MS;
    // A Formula 2 or 3 car has no battery to read, only the brake knob.
    setStyle(this.ersBadge, 'display', showBias || p.spec.ersPowerW > 0 ? '' : 'none');
    if (showBias) {
      setText(this.ersLabel, 'Brakes');
      setText(this.ersMode, (bias * 100).toFixed(1) + '% front');
    } else {
      setText(this.ersLabel, 'Battery');
    }

    // --- Fuel -------------------------------------------------------------
    // Laps of fuel remaining versus laps of race remaining: the number a real
    // driver is actually given, because it says whether they must save.
    const margin = fuelSpareLaps(engine, player);
    if (margin !== null) {
      setText(this.fuelDelta, (margin >= 0 ? '+' : '') + margin.toFixed(1) + ' laps');
      setClass(this.fuelDelta, margin < 0 ? 'hud-fueldelta bad' : 'hud-fueldelta good');
    } else {
      setText(this.fuelDelta, '');
    }

    // --- Tyres ------------------------------------------------------------
    const compound = getCompound(player.compound);
    const race = engine.config.kind === 'race' && !player.retired && !player.finished;
    setText(this.tyreCompound, compound.name + (race ? '' : ' tyres'));
    const next = race && player.targetPitLap > 0 ? player.plan[player.pitStops + 1]?.compound ?? null : null;
    const plan = !race ? '' : player.targetPitLap > 0 ? 'Stop lap ' + player.targetPitLap + ' ' : 'To the end';
    if (this.tyrePlanSeen !== plan + next) {
      this.tyrePlanSeen = plan + next;
      this.tyrePlanWords.textContent = plan;
      this.tyreNext.textContent = next ? getCompound(next).code : '';
      if (next) this.tyreNext.style.color = compoundInk(next);
    }
    setStyle(this.tyreCompound, 'color', compoundInk(compound.id));

    setStyle(this.tyreWearFront, 'width', (clamp01(p.frontTires.wear) * 100).toFixed(0) + '%');
    setStyle(this.tyreWearRear, 'width', (clamp01(p.rearTires.wear) * 100).toFixed(0) + '%');
    setClass(this.tyreWearFront, 'hud-tyrefill ' + wearClass(p.frontTires.wear));
    setClass(this.tyreWearRear, 'hud-tyrefill ' + wearClass(p.rearTires.wear));
    setText(this.tyreTempFront, TEMP_WORD[tyreHeat(p.frontTires)]);
    setText(this.tyreTempRear, TEMP_WORD[tyreHeat(p.rearTires)]);
    setClass(this.tyreTempFront, 'hud-tyretemp ' + tyreHeat(p.frontTires));
    setClass(this.tyreTempRear, 'hud-tyretemp ' + tyreHeat(p.rearTires));

    // The clean screen keeps the car's own boxes away until they have news:
    // worn or overheated tyres, a stop within a lap, fuel that will not last.
    const stopSoon = race && player.targetPitLap > 0
      && player.targetPitLap - currentLap(player, engine.config.laps || engine.track.def.raceLaps) <= 1;
    this.root.classList.toggle('tyre-news', this.pitSheetOpen || stopSoon || (margin !== null && margin < 0)
      || [p.frontTires, p.rearTires].some((t) => wearClass(t.wear) !== 'ok' || tyreHeat(t) === 'hot'));

    // --- Position and timing ---------------------------------------------
    setStyle(this.teamStripe, 'background',
      '#' + player.team.colour.toString(16).padStart(6, '0'));
    setText(this.sessionName, !engine.clockOut || engine.config.kind === 'race'
      ? sessionWord(engine.config) : player.onFinalLap ? 'Final lap' : 'Time up');
    const totalLaps = engine.config.laps || engine.track.def.raceLaps;
    if (engine.config.kind === 'race') {
      setText(this.lapCounter, String(currentLap(player, totalLaps)));
      setText(this.lapTotal, String(totalLaps));
      setClass(this.lapBlock, 'tower-lapblock');
    } else {
      // A practice or qualifying session is a clock, not a lap count. The big
      // slot carries whichever of the two this session is measured in, so the
      // number read from across a room is always the one that matters.
      const remaining = Math.max(0, engine.config.durationS - engine.time);
      setText(this.lapCounter, formatClock(remaining));
      setText(this.lapTotal, '');
      setClass(this.lapBlock, 'tower-lapblock is-clock');
    }

    const clock = lapClock(engine, player);
    setText(this.lapTime, clock.text);
    setClass(this.lapTime, 'timing-lap' + (clock.timed ? '' : ' is-untimed'));
    setText(this.lastLap, formatLapTime(player.lastLapTime));
    setText(this.bestLap, formatLapTime(player.bestLapTime));

    // Delta to the player's own best, which is the number that tells you whether
    // the lap in progress is any good.
    const projected = lapDeltaS(engine, player);
    if (projected !== null) {
      setText(this.delta, formatDelta(projected));
      setClass(this.delta, 'timing-delta ' + (projected <= 0 ? 'good' : 'bad'));
      // Bar grows from the centre; +/- 1.5s spans the full half-width.
      const mag = Math.min(Math.abs(projected) / 1.5, 1) * 50;
      setStyle(this.deltaFill, 'width', mag.toFixed(1) + '%');
      setStyle(this.deltaFill, 'left', projected <= 0 ? (50 - mag).toFixed(1) + '%' : '50%');
      setClass(this.deltaFill, 'hud-deltafill ' + (projected <= 0 ? 'good' : 'bad'));
      setStyle(this.deltaBar, 'opacity', '1');
    } else {
      setText(this.delta, '');
      setStyle(this.deltaBar, 'opacity', '0');
    }

    setText(this.ghostTime, this.ghost ? 'to your ghost' : '');

    this.updateTiming(engine, player);
    this.updateDamage(player);
    this.updateMap(engine);

    // --- Gaps -------------------------------------------------------------
    const ahead = player.perception.ahead;
    const behind = player.perception.behind;
    // On the grid nobody is any time behind anybody, so it is only who they are.
    // In a race it is measured the way the running order measures it, or the two
    // panels give two answers to the same question whenever you are slow.
    const timed = engine.config.kind !== 'race';
    const gap = (to: typeof ahead): string => !to ? '—'
      : engine.cars[to.index].driver.code + (engine.started
        ? ' ' + formatGap(timed ? to.gapS : to.gapM / engine.referencePaceMs()) : '');
    setText(this.gapAhead, gap(ahead));
    setText(this.gapBehind, gap(behind));

    // --- Weather ----------------------------------------------------------
    this.updateWeather(engine);

    // --- Flags ------------------------------------------------------------
    this.updateFlag(engine, player);

    // --- Timing tower -----------------------------------------------------
    this.updateTower(engine, player);

    // --- The left rail ----------------------------------------------------
    this.updatePitCue(engine, player);
    this.updateNeutralCue(engine, player);
    this.updateAlerts(engine, player);
    this.updateRadioCard(engine, player);
    this.enforceRailBudget();

    // --- Camera and diagnostics ------------------------------------------
    // Read the latch on the car, not the perception buffer: the engine rewrites
    // that buffer every physics step and the player's request never survived
    // in it, so the button never lit even when the call had been made.
    setClass(this.pitButton, 'hud-btn' + (player.pitRequested || player.inPitLane ? ' armed' : ''));
    // A developer's readout: `?stats=1` asks for it.
    if (SHOW_STATS) setText(this.diagnostics, Math.round(fps) + ' fps · ' + drawCalls + ' calls');

    // --- Touch overlay ----------------------------------------------------
    this.updateTouch(input, player);
  }

  /**
   * The flag, in the tower — and the start, in the middle of the frame.
   *
   * THE COMPLAINT, TWICE. A yellow flag used to be a strip across the top
   * centre of the picture. That is the one place every camera in this game is
   * pointed, and a flag is not a thing that happens for a second and goes: it
   * stands for as long as the hazard does, so it stood on the road for as long
   * as the hazard did.
   *
   * A flag is race control talking about the SESSION, and the panel that says
   * what the session is doing is the running order. So it is a band across the
   * top of the tower now, in the flag's own colour, with a second line naming
   * the cause — because a driver shown a yellow wants to know what is round the
   * corner, and `YELLOW FLAG` alone does not say.
   *
   * The centre column keeps exactly one graphic, and it is the one thing that
   * has to be in the middle of the frame because it is the thing you are
   * looking at the middle of the frame for: the start.
   */
  private updateFlag(engine: RaceEngine, player: CarEntry): void {
    // No countdown under the lights. The hold after the fifth pair is the
    // starter's, and a caption that says when it ends is telling the driver the
    // one thing they are being tested on.
    setStyle(this.flagBanner, 'display', 'none');

    const band = flagBandState(engine, player);
    if (band) {
      setText(this.flagBandLabel, band.label);
      setText(this.flagBandCause, band.cause);
      setClass(this.flagBand, 'tower-flagband fb-' + band.tone);
      setStyle(this.flagBand, 'display', 'flex');
    } else {
      setStyle(this.flagBand, 'display', 'none');
    }
    // The band changes the panel's height, and the notice rail below it is laid
    // out against that height. See the shape check at the end of `updateTower`.
    this.flagBandShown = band !== null;
  }

  /** The weather bug: one class and two strings, both diffed. */
  private updateWeather(engine: RaceEngine): void {
    const w = weatherReadout(engine.weather);
    setText(this.weatherPill, w.label);
    setClass(this.weatherPill, 'weather-pill wx-' + w.tone);
    setText(this.weatherTemps, w.temps);
    setClass(this.weatherPanel, 'hud-weather is-' + w.tone);
  }

  /**
   * The pit line: when to come in, where the box is, and what the limiter is
   * doing.
   *
   * All three were missing or unreadable. Nothing anywhere prompted the player
   * to pit — the strategist knows, the tyre model knows, the damage model knows,
   * and the one car never told was the player's. The box distance was written
   * into a banner the team radio covers. And nothing said whether the limiter
   * was engaged. "That pitstop logic is fucked, I don't even know when to pit or
   * where to be at" is a fair reading of that.
   *
   * It has not lost anything by moving off the middle of the screen. This is
   * still the PERSISTENT statement — it holds for as long as the fact holds,
   * so a driver who misses the pop-up has not lost the instruction. The pop-up
   * is the attention on top of it, not a replacement for it.
   */
  private updatePitCue(engine: RaceEngine, player: CarEntry): void {
    let text = '';
    let cls = 'hud-pit-cue';

    // While there is a stop on, the strip at the top is the whole story.
    const said = pitGuide(engine, player);
    // A lesson's own card says how to get out of the garage. Twice is in the way.
    const guide = this.lesson && said?.tone === 'go' && said.leaving ? null : said;
    setStyle(this.pitGuideEl, 'display', guide ? 'block' : 'none');
    if (guide) {
      setClass(this.pitGuideEl, 'hud-pitguide is-' + guide.tone + (guide.leaving ? ' is-leaving' : ''));
      setText(this.pitGuideTitle, guide.title);
      setText(this.pitGuideSub, guide.sub);
      this.pitGuideSteps.forEach((step, i) => {
        setClass(step, 'pg-step' + (i < guide.step ? ' is-done' : i === guide.step ? ' is-now' : ''));
        const fill = i < guide.step ? 1 : i === guide.step ? Math.max(0.04, Math.round(guide.progress * 50) / 50) : 0;
        step.style.setProperty('--fill', String(fill));
      });
      setStyle(this.pitCue, 'display', 'none');
      return;
    }

    if (!player.inPitLane) {
      const advice = engine.pitAdvice(player);
      // The cue is an instrument, not the principal — capitals belong here, and
      // it stays up for as long as the reason stands. What it must not do is
      // print the advice string twice over: `DAMAGE — PIT FOR REPAIRS — PRESS
      // PIT` says "pit" three times in five words. The reason, then the
      // control, and nothing between them.
      if (advice) {
        // What it is worth and which key it is take turns: both matter, and there
        // is room for one.
        const laps = player.serveLapsLeft();
        const saves = advice === CHEAP_STOP ? Math.round(engine.cheapStopSavesS()) : 0;
        const why = laps === 1 ? 'LAST LAP TO SERVE IT' : laps > 1 ? laps + ' LAPS LEFT'
          : saves > 1 ? 'SAVES ' + saves + ' SECONDS' : '';
        text = pitCueText(advice, why && Math.floor(engine.time / 3) % 2 === 0 ? why : this.pitAction);
        cls += ' cue-warn';
      }
      else {
        const planned = plannedStopCue(engine, player);
        if (planned) { text = planned; cls += ' cue-live'; }
      }
    }

    if (text) {
      setText(this.pitCueText, text);
      setClass(this.pitCue, cls);
      setStyle(this.pitCue, 'display', 'flex');
    } else {
      setStyle(this.pitCue, 'display', 'none');
    }
  }

  /** Says once more what Override is for, beside the running order and never over the car. */
  tellOverride(text: string, forMs: number): void {
    this.overrideHint = text;
    this.overrideHintUntil = performance.now() + forMs;
  }

  private updateNeutralCue(engine: RaceEngine, player: CarEntry): void {
    let cue = neutralisationCue(engine, player);
    const hint = !cue && performance.now() < this.overrideHintUntil && player.physics.overrideReady && !player.physics.overrideActive;
    if (hint) cue = { text: this.overrideHint, cls: 'hud-neutral-cue cue-warn' };
    if (!cue) {
      setStyle(this.neutralCue, 'display', 'none');
      return;
    }
    setText(this.neutralCueTag, hint ? 'Override' : 'Control');
    setText(this.neutralCueText, cue.text);
    setClass(this.neutralCue, cue.cls);
    setStyle(this.neutralCue, 'display', 'flex');
  }

  /**
   * The running order.
   *
   * Rebuilt around the broadcast row: colour bar, position, the team's own
   * generated mark, the driver's name over their team's, then the gap and the
   * best lap in right-aligned figures. The panel it replaces fitted twenty
   * three-letter codes into 224 pixels, which is a dense and complete answer
   * to a question nobody asked — you cannot read twenty rows at 300km/h, and
   * `MBE +0.235` only means anything to somebody who has already learnt the
   * abbreviations. Fourteen legible rows beat twenty illegible ones.
   *
   * The row count is bounded rather than "as many as fit" for a second reason:
   * everything else the team says lives in the same left rail, and a tower
   * that grows to the bottom of the viewport is a tower standing on the pit
   * instruction.
   */
  private updateTower(engine: RaceEngine, player: CarEntry): void {
    const standings = engine.standings;
    const fit = towerFit(
      window.innerWidth / this.scale, this.tall, this.mirrorFloorPx, this.towerChromePx,
      this.pitSheetOpen, this.phoneFootPx);
    // THE TOWER GIVES WAY TO THE PIT SHEET on a short screen. 390 pixels of
    // height leaves the notice rail an 82-pixel band between the running order
    // and the tyre panel, and no arrangement of a tyre choice and a wing choice
    // fits in 82. So while a stop is being chosen the order drops its rows and
    // keeps its header — the lap count, your position, the fastest lap — and
    // the rail takes the space back for the few seconds the decision takes.
    //
    // Decided HERE rather than in the stylesheet because the row's `display` is
    // written inline by the loop below, and an inline style beats any rule a
    // media query can offer. The tower's own row count is the only honest place
    // to say "no rows".
    // ...and under the mirror cameras for the same reason: the band the rail
    // has left, once it has lifted clear of the glass, is not one a tyre
    // choice and a wing choice fit in either.
    const squeezed = this.pitSheetOpen &&
      (window.innerHeight <= 470 || this.mirrorFloor > 0);
    // THE TOWER GIVES WAY TO A DECISION, on every viewport and not only on the
    // short ones. Now that a full-height desktop draws all twenty cars, the
    // running order is 533 pixels tall — and the pit sheet is 250 more, in the
    // same column, with the two live cues under it. It fitted before only
    // because the tower was capped at fourteen rows. Eight rows is the leader,
    // the fight and the player; the other twelve can wait for the few seconds
    // a tyre choice takes.
    const few = !this.cleanNow ? fit.rows : engine.config.kind === 'race' ? CLEAN_ROWS.race : CLEAN_ROWS.timed;
    const capped = Math.min(fit.rows, few, this.pitSheetOpen ? PIT_OPEN_ROWS : Infinity);
    const shown = squeezed ? 0 : Math.min(standings.length, capped);
    this.ensureRows(shown);

    // THE ROW SCALE — #76. The reference board's row pitch is 0.171 of its own
    // panel width and ours measured 0.067, so the single loudest difference
    // between the two pictures is that our rows are two and a half times too
    // tight. The budget `towerFit` divided to get the count is divided again
    // here by the cars actually being drawn, and whatever is left over goes
    // into the row rather than into empty rail. On a 1400x900 desktop with
    // twenty cars that was 155 unused pixels; they are rows now.
    //
    // Written as a custom property because everything inside the row — the
    // type, the mark, the badge, the livery bar — is sized in fractions of it
    // in the stylesheet, off the reference's own proportions. One number moves
    // and the whole row moves with it, in the ratios the reference has.
    const rowPx = towerRowPx(fit.budgetPx, Math.max(1, shown), fit.compact);
    if (rowPx !== this.lastRowPx) {
      this.lastRowPx = rowPx;
      this.tower.style.setProperty('--tower-row', rowPx + 'px');
    }

    // Which cars get a row, when there are not enough rows for everybody. See
    // `towerWindow` — retirements go first, and the player sits two thirds down
    // their own window so most of what they can see is the road ahead.
    const win = towerWindow(standings, shown, standings.indexOf(player));
    const pinLeader = win.pinLeader;

    // Who holds the fastest lap, and what it is. One pass over twenty cars and
    // no allocation — cheaper than the string compares it saves downstream.
    const fastest = fastestLap(standings);
    const sessionBest = fastest ? fastest.time : 0;
    if (fastest) {
      setText(this.fastestFirst, fastest.first);
      setText(this.fastestWho, fastest.surname);
      setText(this.fastestTime, formatLapTime(fastest.time));
      setStyle(this.fastestBar, 'display', 'flex');
    } else {
      setStyle(this.fastestBar, 'display', 'none');
    }

    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i];
      // Rows are only ever created, never destroyed, so a window that has been
      // made shorter has more of them than it can now fit. Hiding the surplus
      // is what keeps the tower inside the viewport after a resize.
      // `towerWindow` has already resolved the pin and the drop-outs, so this
      // is a straight index into the order it chose.
      const at = win.rows[i] ?? -1;
      const car = i < shown && at >= 0 ? standings[at] : undefined;
      if (!car) {
        setStyle(row.root, 'display', 'none');
        continue;
      }
      setStyle(row.root, 'display', 'grid');

      // The car actually ahead on the road, which is what an interval is
      // measured to — not the row above, which may be the pinned leader with
      // half the field between them.
      const ahead = at > 0 ? standings[at - 1] : null;
      const cells = standingsCells(engine, car, ahead, standings[0]);
      const seen = row.seen;

      if (seen.pos !== cells.pos) { row.pos.textContent = cells.pos; seen.pos = cells.pos; }
      if (seen.code !== cells.code) { row.code.textContent = cells.code; seen.code = cells.code; }
      if (seen.gap !== cells.gap) { row.gap.textContent = cells.gap; seen.gap = cells.gap; }
      // A LAP TIME BELONGS TO THE CAR THAT SET IT. Written from that car's own
      // `bestLapTime` and nothing else, so it appears the moment they cross the
      // line whatever the player is doing — which is the whole of the reported
      // fault: "why are you waiting on me to display their times that they did
      // at other laps?"
      if (seen.time !== cells.best) { row.time.textContent = cells.best; seen.time = cells.best; }
      if (seen.tyre !== cells.tyre) {
        row.tyre.textContent = cells.tyre;
        row.tyre.style.color = compoundInk(car.compound);
        seen.tyre = cells.tyre;
      }
      // How often it has stopped, small beside the compound.
      const stops = engine.config.kind === 'race' && car.pitStops > 0 ? String(car.pitStops) : '';
      if (seen.stops !== stops) { row.tyre.dataset.stops = stops; seen.stops = stops; }

      const colour = '#' + car.team.colour.toString(16).padStart(6, '0');
      if (seen.colour !== colour) { row.bar.style.background = colour; seen.colour = colour; }
      // The mark is a five-element SVG. It is rebuilt when the car in this row
      // changes team — once a session at most — and never per frame.
      if (seen.markTeam !== car.team.id) {
        row.mark.textContent = '';
        row.mark.appendChild(teamMarkSvg(car.team));
        seen.markTeam = car.team.id;
      }

      // The badge column: three facts, three squares, one diffed string.
      const badges = statusBadges(car, sessionBest);
      if (seen.badges !== badges) {
        setClass(row.badges, 'tower-badges' + badges);
        seen.badges = badges;
      }

      // A rule under the pinned leader, because the row below it is not the
      // car behind it. A list that silently skips eight places is a lie.
      const state = 'tower-row'
        + (pinLeader && i === 0 ? ' is-pinned' : '')
        + (car.position === 1 ? ' is-leader' : '')
        + (car === player ? ' is-player' : '')
        // The quickest lap of the session, so the time column is purple on the
        // one row that holds it — the sport's own rule, which is why the column
        // needs no legend.
        + (sessionBest > 0 && car.bestLapTime === sessionBest ? ' is-best' : '')
        + (car.retired || car.disqualified ? ' is-out' : '');
      if (seen.state !== state) { row.root.className = state; seen.state = state; }
    }

    // WHERE THE RAIL STARTS. The notice rail used to begin at half the
    // viewport height, which is a guess about where the running order ends —
    // and it is wrong the moment the tower changes size, which it now does
    // whenever the camera picks up the mirrors. So the tower measures itself
    // and the rail is laid out against the answer.
    //
    // One layout read, on the frames where the row count or the flag band has
    // actually changed. `Hud.update` does not measure anything.
    //
    // A Lap Time Classified Session gets the lap-time column; a race does not.
    // One class write per session, not per frame.
    //
    // MEASURED AND LEFT AS IT IS, which is the open half of issue #35. In a
    // race `.hud-tower:not(.is-timed) .tower-time` is `display: none`, so
    // every row carries the right lap time in a cell zero pixels wide:
    // `probe:tower` at Monza, player retired on the grid with no lap of their
    // own, 17 rivals timed and 17 of 17 rows drawing none of them. Giving the
    // race board the column fixes that and contradicts the reference board in
    // issue #76 — position, team mark, code, gap, compound, and *"don't change
    // shit from it"* — so it was built, measured and taken back out. The user
    // arbitrates; the issue keeps the number.
    const timed = engine.config.kind !== 'race';
    // The row height is part of the shape: a taller row moves the foot of the
    // panel, and the foot of the panel is where the notice rail starts.
    const shape = shown + '|' + rowPx + '|' +
      (this.flagBandShown ? 'f' : '') + (timed ? 't' : '');
    if (shape !== this.lastTowerShape) {
      this.lastTowerShape = shape;
      this.tower.classList.toggle('is-timed', timed);
      const box = this.tower.getBoundingClientRect();
      const bottom = Math.round(box.bottom);
      if (bottom > 0) this.root.style.setProperty('--rail-top', bottom / this.scale + 8 + 'px');
      // THE PANEL'S OWN CHROME, MEASURED. Everything the running order is not:
      // the header, the flag band when it is out, the column rule, the
      // fastest-lap strip and the padding. `towerFit` had this as a constant
      // and a constant is wrong by up to nine pixels — which is a whole car on
      // the board when the column is short. Read here because this branch is
      // already forcing a layout for `--rail-top`, so it costs nothing extra,
      // and used on the next frame.
      const rowsH = this.rowsBox.getBoundingClientRect().height / this.scale;
      if (box.height > 0 && rowsH >= 0) {
        this.towerChromePx = Math.round(box.height / this.scale - rowsH)
          + (this.flagBandShown ? 0 : flagBandPx(fit.compact));
      }
    }
  }

  /**
   * The feed, split in two.
   *
   * TWO SOURCES AND TWO VOICES, which is the whole of this pass. Race control
   * is official, impersonal and about anybody; the pit wall is a person who
   * knows the driver and talks only about the two cars in the team's garage.
   * Which one speaks is decided by `messageRoute` on ownership, and a third
   * party's damage is shown by neither.
   *
   * Both are events: this fires on a CHANGE and does nothing at all on the
   * ninety-nine frames out of a hundred where the situation is the same.
   */
  private updateAlerts(engine: RaceEngine, player: CarEntry): void {
    const messages = engine.raceControl.messages;
    // WHAT THE DRIVER IS ACTUALLY DOING, read once. Every team line below is
    // gated on it and a line that fails the gate is dropped rather than held —
    // see `DriverState` for why a radio that catches up is worse than one that
    // missed something.
    const state = driverState(engine, player);
    // Where to resume. If the last bulletin relayed has been shifted off the
    // end of the log, everything between then and now is gone — so pick up
    // from as much of the tail as the stack can show rather than replaying a
    // race's worth of history at somebody who has been away from the screen.
    let from = 0;
    if (this.lastMessage) {
      const i = messages.lastIndexOf(this.lastMessage);
      from = i >= 0 ? i + 1 : Math.max(0, messages.length - this.maxAlerts());
    }
    for (let i = from; i < messages.length; i++) {
      const m = messages[i];
      const about = m.carIndex >= 0 ? engine.cars[m.carIndex] : undefined;
      const ours = about !== undefined && about.team.id === player.team.id;
      const route = messageRoute(m, ours);
      if (route === 'none') continue;

      if (route === 'race-control') {
        if (!worthABanner(m, player.driver.code)) continue;
        this.pushControlCard(m, about);
        continue;
      }
      // The team's own. A structured note is spoken by the principal; anything
      // without one — a pit call the shell logged in plain words — is relayed
      // as it stands rather than being dropped.
      if (m.team) {
        if (!noteAllowed(m.team, state)) continue;
        // A question has a card of its own, with buttons: see `updateQuestion`.
        if (m.team.kind === 'call' && m.team.question !== null) continue;
        if (this.storyRadio && !saidInStory(m.team)) continue;
        // Places still change after the flag, as the others come in. Nobody passed anybody.
        if (m.team.kind === 'position' && player.finished) continue;
        // One bang can mark four parts of the car. That is one sentence.
        if (m.team.kind === 'damage' && m.team.health >= 0.5) {
          const mine = about === player;
          if (engine.time - (mine ? this.scratchedAt : this.mateScratchedAt) < (mine ? SCRATCH_AGAIN_S : MATE_AGAIN_S)) continue;
          if (mine) this.scratchedAt = engine.time; else this.mateScratchedAt = engine.time;
        }
        if (m.team.kind === 'dirty' && about === player) {
          if (engine.time - this.dirtyAt < DIRTY_AGAIN_S) continue;
          this.dirtyAt = engine.time;
        }
        const said = teamLine(m.team, this.teamContext(engine, player, about!));
        this.raiseCard(player, said.turns, said.tone, false, false, noteHolds(m.team, engine, player, said.turns));
      } else {
        // Unstructured text has no declared precondition, so it gets the
        // blanket one: a retired driver is told nothing further about a race
        // they are no longer in.
        if (state.retired) continue;
        this.raiseCard(
          player, [{ who: 'wall', line: relayed(m.text, this.keepCaps) }],
          m.severity === 'critical' ? 'urgent' : m.severity === 'warning' ? 'warn' : 'info', false,
        );
      }
    }
    if (messages.length > 0) this.lastMessage = messages[messages.length - 1];

    // The pit call speaks once, when the advice changes — not on every frame
    // it holds. The persistent card below carries it for as long as it stands.
    // A pit call is an instruction to a car that can still reach the pit lane.
    const advice = !state.running || player.pitRequested
      ? '' : (engine.pitAdvice(player) ?? '');
    if (advice !== this.lastAdvice) {
      this.lastAdvice = advice;
      const worst = player.damage.worst();
      const call = advice
        ? pitCall(advice, {
          part: COMPONENT_NAMES[worst.id],
          repairable: repairableInBox(worst.id),
        }, this.pitAction, Math.round(engine.cheapStopSavesS()))
        : null;
      // Rain that stops and starts is one piece of advice, not five.
      if (call && engine.time - (this.advisedAt.get(advice) ?? -1e9) > ADVICE_AGAIN_S) {
        this.advisedAt.set(advice, engine.time);
        this.raiseCard(player, call.turns, call.tone, false);
      }
    }
  }

  /**
   * What the pit wall knows at the moment it speaks.
   *
   * Read off the engine rather than remembered, so a line about the car ahead
   * names the car that is actually ahead. This runs once per MESSAGE, not once
   * per frame — a `find` over twenty cars in an event handler is free; the same
   * `find` at 60fps would not be.
   */
  private teamContext(engine: RaceEngine, player: CarEntry, about: CarEntry): TeamContext {
    const totalLaps = engine.config.laps || engine.track.def.raceLaps;
    // The car ahead ON THE ROAD, from the same perception buffer the gap panel
    // draws, and only when it is close enough to be a race rather than a dot on
    // the horizon. A principal does not name a car eleven seconds up.
    const ahead = player.perception.ahead;
    const near = ahead !== null && ahead.gapS < 8;
    return {
      mate: about !== player,
      surname: about.driver.lastName,
      // The player's own given name, whatever they typed into the career's
      // creation screen. It survives the whole chain — profile, world driver,
      // engine entry — so the principal can simply use it.
      firstName: player.driver.firstName,
      position: player.position,
      lapsLeft: engine.config.kind === 'race' ? Math.max(0, totalLaps - player.lap) : 0,
      rival: near ? engine.cars[ahead.index]?.driver.code ?? '' : '',
      rivalGapS: near ? ahead.gapS : 0,
      rivalName: near ? engine.cars[ahead.index]?.driver.lastName ?? '' : '',
    };
  }

  /**
   * How many pop-ups may stand at once.
   *
   * One on a screen 390px tall, and one while a radio card is up: the rail is
   * a fixed band and everything in it is competing for the same 300 pixels.
   * Two pop-ups on top of a radio card push the card's whole header out of the
   * band, which leaves a driver reading half of a reply to a question they can
   * no longer see.
   */
  /**
   * How many pop-ups may stand at once.
   *
   * MEASURED, not guessed from a breakpoint. Every previous version of this was
   * a rule of thumb about screen height — "one below 560px", "two if the radio
   * card is down" — and every one of them was wrong on some combination,
   * because what actually decides it is how much of the band the PINNED items
   * have already taken. A landscape phone under a safety car with a planned
   * stop showing has two live cues in an 82-pixel band and no room for anything
   * at all; the same phone with one cue has room for exactly one card. Both
   * numbers fall out of the same subtraction.
   *
   * The layout reads cost one reflow per MESSAGE, not per frame. `Hud.update`
   * never calls this.
   */
  private maxAlerts(): number {
    // While a stop is being chosen the rail carries the sheet and the
    // neutralisation cue and NOTHING else. The sheet is a decision with a
    // deadline; a pop-up over it is the fault this pass exists to fix.
    if (this.pitSheetOpen) return 0;

    const band = this.notices.clientHeight;
    // Before the first layout — in a probe, or on the frame the HUD is built —
    // there is no band to measure. Fall back to one, which is safe everywhere.
    if (band <= 0) return 1;

    const pinned = this.neutralCue.offsetHeight + this.pitCue.offsetHeight
      + (this.radioCard.style.display === 'none' ? 0 : this.radioCard.offsetHeight);
    // Gaps between the rail's children, and the mask's fade at the top, which
    // eats the first 28px of anything that reaches it.
    const room = band - pinned - RAIL_GAPS_PX;
    if (room < MIN_CARD_PX) return 0;
    return Math.min(2, Math.floor(room / MIN_CARD_PX));
  }

  /**
   * Tells the rail the pit sheet is up.
   *
   * Two consequences, both about the same sixty pixels: the radio card stands
   * down — it is atmosphere and the sheet is an instruction — and the pop-up
   * budget shrinks. The class is what the stylesheet keys the compact layout
   * off, so the two halves of the decision are made in one place.
   */
  setPitSheetOpen(open: boolean): void {
    if (open === this.pitSheetOpen) return;
    this.pitSheetOpen = open;
    this.notices.classList.toggle('has-pit', open);
    // On the ROOT as well, because on a landscape phone the sheet cannot fit
    // in the band the running order leaves it — 56 pixels — and the tower is
    // what has to give. It keeps its header (the lap count, your position, the
    // fastest lap) and drops its rows for the few seconds the decision takes.
    // The other nineteen cars can wait; the stop cannot.
    this.root.classList.toggle('pit-open', open);
    if (open) {
      // What was next in line is usually the call to come in, and it is still worth saying after.
      const next = this.waitingCards[this.waitingCards.length - 1];
      this.hideRadioCard(true);
      if (next) this.heldCard = { at: performance.now(), raise: next.raise };
      this.fitRail();
    } else if (this.heldCard) {
      const { at, raise } = this.heldCard;
      this.heldCard = null;
      if (performance.now() - at < 12000) raise();
    }
  }

  /**
   * Re-checks the pop-up budget when what is PINNED to the rail changes.
   *
   * This is the bug behind both reported overlaps and it is the same bug twice.
   * The budget was only ever consulted at the moment a card was pushed, so a
   * card admitted into a quiet rail stayed after a safety car put a second live
   * cue underneath it — or after the radio card came up — and the stack then
   * ran out through the top of the band and over the running order. A budget
   * that is only enforced on the way in is not a budget.
   *
   * Runs every frame and costs a string compare on four `display` values. The
   * expensive part — `maxAlerts`, which measures — only runs on the frames
   * where that string has actually changed, which is a handful per race.
   */
  private enforceRailBudget(): void {
    // The viewport is in the key because a rotation changes the band without
    // changing anything on it, and a rail that only re-checks itself when a
    // card arrives is a rail that stays wrong until the next message.
    // THE BAND'S OWN HEIGHT IS IN THE KEY, and it is the fix for a whole family
    // of one-frame-late failures. Everything else here is a proxy for "the rail
    // has changed shape", and every proxy has a case it misses: the cue that
    // appears in the same frame as the card, the tower's rail-top written after
    // the card was measured, a safe-area inset arriving late on a phone. The
    // band is the thing the budget is actually divided from, so measuring it is
    // both the honest key and one `getBoundingClientRect` on one element.
    const band = Math.round(this.notices.getBoundingClientRect().height / this.scale);
    const key = this.neutralCue.style.display + '|' + this.pitCue.style.display + '|' +
      this.radioCard.style.display + '|' + (this.pitSheetOpen ? 'pit' : '') + '|' +
      this.lastTowerShape + '|' + this.scale + '|' + window.innerWidth + 'x' + window.innerHeight +
      '|' + this.mirrorFloor + '|' + band;
    if (key === this.lastPinned) return;
    this.lastPinned = key;
    // A card the rail took away when it was short, put back now the band has
    // grown — a driver who glanced in a mirror mid-transmission gets the rest
    // of it. Ordered before `fitRail` so the restored card is measured with
    // everything else rather than on the next change.
    this.fitRail();
  }

  /**
   * Empties the rail until what is in it fits the band it has.
   *
   * THE BUDGET, MEASURED RATHER THAN PREDICTED. `maxAlerts` divides the band by
   * the shortest a card is ever laid out at, which is a good estimate and was
   * the right answer while the band was a fixed strip. It is not one any more:
   * the band's foot rises by up to a third of the viewport when the camera
   * picks up the mirrors, and its head now follows the running order, so the
   * two ends move independently and an estimate is wrong in both directions.
   * This asks the browser what actually fits.
   *
   * The eviction order is the priority order. The oldest pop-up goes first —
   * it is the one already read — and the radio card after them, because it is
   * the one item on the rail that is atmosphere rather than instruction. The
   * two live cues and the pit sheet are never evicted: a cue is the state of
   * the race and the sheet is a decision with a deadline.
   *
   * One layout read per rail CHANGE. `Hud.update` reaches this through
   * `enforceRailBudget`, which compares a string first and returns.
   */
  private fitRail(): void {
    // A STOP BEING CHOSEN TAKES THE RAIL. The sheet is a decision with a
    // deadline measured in corners and a pop-up over it is the fault this
    // whole arrangement exists to prevent, so the pop-ups go whether or not
    // they would have fitted beside it.
    if (this.pitSheetOpen) {
      for (const c of this.alertCards.slice()) this.dismissAlert(c, true);
    }
    // BEFORE EVICTING ANYTHING, MAKE THE CARD FIT. See `sizeRadioCard`. This
    // is ordered first deliberately: the eviction below is correct as a last
    // resort and was wrong as a first one, and the difference between the two
    // was a player who could not see any of their radio at all.
    this.sizeRadioCard();
    // Bounded so a card taller than the whole band cannot spin here.
    for (let guard = 0; guard < 8; guard++) {
      if (this.railOverflowPx() <= 0) return;
      if (this.alertCards.length > 0) {
        this.dismissAlert(this.alertCards[0], true);
        continue;
      }
      if (this.radioCard.style.display !== 'none') {
        // PARKED, not destroyed. The card is the one item on this rail that is
        // atmosphere rather than instruction, so it is the first thing to go
        // when the band is short — but it comes back when the band does, which
        // is what `sizeRadioCard` handles at the top of this function. It used
        // to be evicted outright, and a player who glanced in a mirror
        // mid-transmission lost the rest of it permanently.
        setStyle(this.radioCard, 'display', 'none');
        continue;
      }
      return;
    }
  }

  /**
   * Sizes the radio card to the room the rail actually has.
   *
   *   "that text box i told u to make it a square and make it bigger its so
   *    hard to read"
   *   "also i cant see any of the messages bruh"
   *
   * THE SECOND ONE IS THE BUG AND IT WAS ALREADY MEASURED. `shoot:panels` has
   * been reporting *"the radio card is not on screen in a 248px band"* on
   * desktop and *"in a 348px band"* in portrait as a known failure, and the
   * cause is arithmetic: the card is 176px, the neutralisation cue is 45, the
   * pit cue is 30 and two gaps are 16, which is 267 pixels of content in a 248
   * pixel band. `fitRail` is permitted to throw the radio card away when the
   * rail overruns — it is the one item on the rail that is atmosphere rather
   * than instruction — so nineteen pixels of overflow deleted the whole
   * feature, silently, and the player saw nothing.
   *
   * NINETEEN PIXELS SMALLER IS LEGIBLE. NOT THERE IS NOT. So the card is sized
   * to what is left after everything that cannot be evicted has taken its
   * share, floored at `RADIO_CARD_MIN_PX` — a header, a rule and two turns,
   * below which it stops being worth drawing — and capped at the size the
   * stylesheet asks for, which is the square. It only ever shrinks below that
   * when the alternative is disappearing.
   *
   * The WIDTH follows the height at the plate's own aspect so the shape
   * survives: a card that shrinks in one axis only becomes the letterbox this
   * whole pass replaced, and `shoot:panels` fails that too — correctly.
   *
   * One `getBoundingClientRect` per rail change, in the same pass `fitRail`
   * was already making.
   */
  private sizeRadioCard(): void {
    // A card that was never raised, or one the dwell has taken away for good.
    if (!this.radioLive) return;
    const cs = getComputedStyle(this.radioCard);
    const maxH = parseFloat(cs.getPropertyValue('--radio-h-max'));
    const maxW = parseFloat(cs.getPropertyValue('--radio-w-max'));
    // A viewport whose stylesheet does not ask for a fixed plate — the
    // landscape phone, where the card is deliberately a letterbox whose height
    // is its content. Nothing to size.
    if (!(maxH > 0) || !(maxW > 0)) return;

    const band = this.notices.getBoundingClientRect().height / this.scale;
    if (band <= 0) return;
    const gap = parseFloat(getComputedStyle(this.notices).rowGap) || 0;
    // THE CARD IS COUNTED WHETHER OR NOT IT IS CURRENTLY SHOWING, and that is
    // load-bearing rather than tidy. `room` has to be INVARIANT to the card's
    // own parked state or this function oscillates: a parked card is one fewer
    // flex child, so it is one fewer `gap`, so `room` is a few pixels larger
    // while parked than while shown. With the band sitting between the two
    // values the card unparks, is re-measured, no longer fits, parks, changes
    // the `enforceRailBudget` key, and comes straight back — for ever, one flip
    // per frame. Excluding only its HEIGHT and never its slot removes the loop
    // by construction.
    let others = 0;
    let n = 0;
    for (const child of this.notices.children) {
      const e = child as HTMLElement;
      if (e === this.radioCard) { n++; continue; }
      const h = e.getBoundingClientRect().height / this.scale;
      if (h < 1) continue;
      n++;
      others += h;
    }
    // THE MASK COMES OFF THE TOP. `.hud-notices` fades its first 28 pixels to
    // transparent so a clipped stack reads as "there is more above this"
    // rather than as a rendering fault — and the radio card is the TOPMOST
    // child, so a card sized into the full band has its own header sitting in
    // that fade. That is half of "i cant see any of the messages": the card
    // was on screen and its first line was being faded out.
    //
    // It also buys back the eight pixels the rail's own top overlaps the
    // running order by, which `shoot:panels` reports as
    // `.hud-tower x .hud-radiocard by 186x8px` the moment the rail is full
    // enough to reach up there.
    const room = band - others - (n > 1 ? (n - 1) * gap : 0) - RAIL_MASK_PX;

    // PARKED, NOT DESTROYED — and this is the second half of "i cant see any
    // of the messages".
    //
    // The band's foot rises by up to a third of the viewport the moment the
    // camera picks up the mirrors, so in portrait a card raised in a 348 pixel
    // band was being measured a fraction of a second later in a seventy pixel
    // one, thrown out, and never seen again — `shoot:panels` reported exactly
    // that as "the radio card is not on screen in a 348px band", in a band it
    // fits in three times over. Restoring it was tried once before and
    // withdrawn because the restore and the eviction were two measurements of
    // a band that moved under both of them, and they raced.
    //
    // They cannot race now. The card's height is a FUNCTION of the room left
    // by the children that cannot be evicted, so restoring it and then sizing
    // it can only ever produce a card that fits: `others + gaps + h` is at
    // most `band - RAIL_MASK_PX`, so the loop in `fitRail` finds no overflow
    // and does not park it again. Below the floor it stays parked, which is
    // the landscape phone and is a measured trade rather than a bug.
    if (room < RADIO_CARD_MIN_PX) {
      if (this.radioCard.style.display !== 'none') {
        setStyle(this.radioCard, 'display', 'none');
      }
      return;
    }
    if (this.radioCard.style.display === 'none') {
      setStyle(this.radioCard, 'display', 'block');
    }

    const h = Math.max(RADIO_CARD_MIN_PX, Math.min(maxH, room));
    const w = Math.min(maxW, h * (maxW / maxH));
    this.radioCard.style.setProperty('--radio-h', h.toFixed(1) + 'px');
    this.radioCard.style.setProperty('--radio-w', w.toFixed(1) + 'px');
    // The header's type follows the plate — see `.radio-head` in styles.css.
    // At 129 of a wanted 176 the driver's surname at full size no longer fits
    // the narrower card and wraps mid-word, which reads as a broken graphic
    // rather than as a small one. The TURNS are deliberately not scaled: the
    // complaint was that the words were hard to read.
    this.radioCard.style.setProperty('--radio-scale', (h / maxH).toFixed(3));
  }

  /** How far the rail's contents overrun its band, pixels. */
  private railOverflowPx(): number {
    const band = this.notices.getBoundingClientRect().height / this.scale;
    // Before the first layout — in a probe, or on the frame the HUD is built —
    // there is nothing to measure and nothing has been shown yet.
    if (band <= 0) return 0;
    const gap = parseFloat(getComputedStyle(this.notices).rowGap) || 0;
    let used = 0;
    let n = 0;
    for (const child of this.notices.children) {
      const e = child as HTMLElement;
      // Fractional, not `offsetHeight`. Four or five children each rounded
      // down to the pixel is several pixels of slack that is not there, which
      // is exactly the margin a card overflows a band by.
      const h = e.getBoundingClientRect().height / this.scale;
      if (h < 1) continue;
      used += h;
      n++;
    }
    if (n > 1) used += (n - 1) * gap;
    return used - band;
  }

  /**
   * A race-control bulletin, as the official strip.
   *
   *   "this doesn't look good, I showed you an image of the FIA, you should
   *    replicate that font and color and completely."
   *
   * The reference is unambiguous and what was here matched none of it. This was
   * a dark ROUNDED CARD with a yellow bar down its left edge, a `RACE CONTROL`
   * chip on its own line, the incident under it, and the facts under that —
   * three stacked blocks in a rounded rectangle, which is the shape of a
   * notification and not of an official notice.
   *
   * The real thing is a HORIZONTAL STRIP across the top of the picture, and
   * `reference/target/77.png` — a red-flag frame — is the specification. Four
   * butted blocks, squared corners, nothing rounded anywhere:
   *
   *     ┌──────┬──────┬─────────────────────────────────────┬──────┐
   *     │ ⚑⚑   │  ⬤   │ RED FLAG RACE SUSPENDED, CARS TO    │      │
   *     │ flag │ mark │ LINE UP IN PIT LANE                 │  2   │
   *     │      │      │ DO NOT EXCEED DELTA PACE            │      │
   *     │      │      │ - NO OVERTAKING                     │      │
   *     └──────┴──────┴─────────────────────────────────────┴──────┘
   *      red     black   near-black                           red
   *
   * MEASURED OFF THE FRAME RATHER THAN DESCRIBED FROM IT. 77.png is 1200x673
   * and the strip is x 336..863, y 53..137 — 528 x 84. Its edges are the luma
   * and hue steps on a clean row above the type (y = 60) and a clean column
   * inside the left block (x = 345). That gives every number this draws to:
   *
   *   flag block   x 336..386   0.095 of the strip's width
   *   mark block   x 387..438   0.097
   *   body         x 439..813   0.710
   *   numeral      x 814..863   0.095
   *   red          #d11b15 in the left block, #d31b14 in the right,
   *                #d51a10 in the headline — one red, sampled three times
   *   body ground  #1f1f21, near-black and NOT the navy this used to draw
   *   headline     that same red, cap height 12.5px = 0.149 of the strip
   *   instructions #ffffff, cap 11px = 0.131, ONE PER LINE
   *   numeral      near-BLACK on the red. §7 and TESTING.md both recorded it
   *                as white; the block's own histogram is 3,531px of red and
   *                62px of #000-ish, and the brightest pixel in it is #c32426.
   *
   * FOUR THINGS THIS USED TO GET WRONG, all of them listed in §7 by the agent
   * who measured them and could not fix them because this file was held:
   *
   *  1. `RACE CONTROL:` opened every bulletin. THE REFERENCE HAS NO PREFIX —
   *     it opens on the message. The mark block is what says whose voice it
   *     is, which is the whole reason a broadcast draws one.
   *  2. The headline was white. The reference colours it with the FLAG STATE.
   *  3. There was no right-hand block at all.
   *  4. `.hud-control.tone-urgent` had NO STYLING WHATSOEVER, so a red flag
   *     drew identically to a track-limits note. That is the one item on the
   *     list that is a defect rather than a styling gap, and it is the reason
   *     `probe:hudstrip` measures the two tones as a PAIR — the same message
   *     at two severities, in one page, differing only in `severity` — rather
   *     than grepping the stylesheet for a selector.
   *
   * The tone drives the flag block, the numeral block and the headline, all
   * three from one custom property. Red is the reference's own; the caution
   * and information tones take the signal palette this HUD already uses, which
   * is the same rule a broadcast follows — the strip is the flag's colour.
   *
   * THE MARK IS THIS GAME'S OWN. The FIA roundel is a trademark and is not
   * reproduced; `governingMarkSvg` draws the game's own governing-body device
   * in the same position at the same weight, and `flagDeviceSvg` does the same
   * for the crossed flags on the coloured block, which is the substitution the
   * whole of this repo's signage already makes.
   *
   * The DECISION variant keeps its segmented form — a penalty has changed the
   * result and has to be unmissable — but it is now built on the same strip,
   * with the same mark block, so the two states read as one system.
   */
  private pushControlCard(m: RaceControlMessage, about: CarEntry | undefined): void {
    const c = raceControlCard(m, this.carNumbers);
    const card = document.createElement('div');

    // A DECISION. The segmented strip: the authority, the sentence in red
    // across the middle, who it is against, and the same exclamation glyph the
    // running order puts against a penalised car — which is what ties the
    // banner and the tower together.
    if (c.penalty.length > 0 && about) {
      card.className = 'hud-control is-penalty tone-urgent entering';
      // The surname takes the team's colour, exactly as it does on the radio
      // card and in the running order. One property, so a change of roster
      // recolours every one of them at once.
      card.style.setProperty('--team', '#' + about.team.colour.toString(16).padStart(6, '0'));
      const badge = this.el('control-seg control-badge', card);
      badge.appendChild(governingMarkSvg());
      const pen = this.el('control-seg control-penalty', card);
      for (const line of c.penalty) this.el('control-penline', pen, line);
      const who = this.el('control-seg control-driver', card);
      this.el('control-first', who, about.driver.firstName);
      this.el('control-last', who, about.driver.lastName.toUpperCase());
      const mark = this.el('control-teammark', who);
      mark.appendChild(teamMarkSvg(about.team));
      this.el('control-bang', card, '!');
      this.mountControl(card);
      return;
    }

    // A NOTE. The official strip, in the reference's own four blocks.
    card.className = 'hud-control tone-' + c.tone + ' entering';
    const flag = this.el('control-flag', card);
    flag.appendChild(flagDeviceSvg());
    const badge = this.el('control-badge', card);
    badge.appendChild(governingMarkSvg());
    const body = this.el('control-body', card);
    // `textContent`, never markup: the headline is built out of a roster's
    // driver codes and a circuit's corner names, and neither is ours.
    this.el('control-headline', body, c.headline);
    // ONE FIELD PER LINE. They used to be joined with ` · ` into a single
    // run, which is a caption; the reference sets `DO NOT EXCEED DELTA PACE`
    // and `- NO OVERTAKING` on their own lines, which is an instruction each.
    // The place is already in the headline, so it is not said twice.
    for (const d of c.details) {
      if (d !== m.notice?.where) this.el('control-detail', body, d);
    }
    this.el('control-seq', card, String(++this.controlSeq));
    // One incident, one banner. `NOTED`, `UNDER INVESTIGATION` and the outcome
    // are the same strip being updated, not three strips.
    const n = m.notice;
    if (n && n.parties.length > 0) {
      card.dataset.incident = [...n.parties].sort().join('+') + '@' + n.where;
      const last = this.controlCards.find((o) => o.dataset.incident === card.dataset.incident);
      if (last) this.dismissControl(last, true);
    }
    this.mountControl(card);
  }

  /**
   * Puts a bulletin on the noticeboard.
   *
   * Its own stack, its own budget and its own dwell. Two at a time, because the
   * board is over the road and a third card is a third of the picture — and
   * because two is what race control ever has running at once in practice: an
   * incident and the decision that follows it.
   */
  private mountControl(card: HTMLElement): void {
    // IN PORTRAIT THERE IS NO TOP CENTRE. The running order and the timing
    // panel take a 390-pixel frame between them, the wheel dash and the gap
    // readout take the strip under them, and what is left at the top of the
    // picture is a 38-pixel gutter. So on that one shape the board goes back
    // into the rail where it was, and the two voices stay apart by look — no
    // face, a hard official label, capitals — rather than by place.
    if (window.innerWidth <= 620 && window.innerHeight > window.innerWidth) {
      this.mountCard(card);
      return;
    }
    this.controlStack.appendChild(card);
    this.controlCards.push(card);
    enterNextFrame(card);
    window.setTimeout(() => this.dismissControl(card), this.alertDwellMs);
    while (this.controlCards.length > MAX_CONTROL_CARDS) {
      this.dismissControl(this.controlCards[0], true);
    }
  }

  private dismissControl(card: HTMLElement, now = false): void {
    const i = this.controlCards.indexOf(card);
    if (i < 0) return;
    this.controlCards.splice(i, 1);
    if (now) { card.remove(); return; }
    card.classList.add('leaving');
    window.setTimeout(() => card.remove(), 420);
  }

  /** Shared entry animation, dwell and eviction for both kinds of card. */
  private mountCard(card: HTMLElement): void {
    this.alertStack.appendChild(card);
    this.alertCards.push(card);

    // Two frames before the entry state comes off, so the transition has a
    // start to run from. Transform and opacity only: those two are the ones a
    // compositor can animate without asking the layout engine for help, which
    // matters in a game that has been reported at 30fps.
    enterNextFrame(card);
    window.setTimeout(() => this.dismissAlert(card), this.alertDwellMs);

    this.fitRail();
  }

  private dismissAlert(card: HTMLElement, now = false): void {
    const i = this.alertCards.indexOf(card);
    if (i < 0) return;
    this.alertCards.splice(i, 1);
    if (now) { card.remove(); return; }
    card.classList.add('leaving');
    window.setTimeout(() => card.remove(), 420);
  }

  /**
   * The radio card.
   *
   * Deliberately rare. The pop-up above is the pit wall nagging and it fires
   * whenever there is something to nag about; this is a moment. Each moment is
   * an engine event with an EDGE, not a line on a timer, so the card cannot cry
   * wolf — and the ordering below is a priority ordering, because two of them
   * can land on the same frame and the card only carries one.
   */
  private updateRadioCard(engine: RaceEngine, player: CarEntry): void {
    const rc = engine.raceControl;

    // A card that was admitted into a tall band and is still standing in a
    // short one. Rotating a phone, calling for a stop mid-clip, or changing to
    // a camera with the mirrors in it all shrink the band under a card that is
    // already up — and a condition tested only on the way in is not a
    // condition. The size case is handled by `fitRail`, which measures; this is
    // the one rule that is not about size.
    if (this.radioCard.style.display !== 'none' && this.pitSheetOpen) {
      this.hideRadioCard(true);
    }

    // A QUESTION OUTRANKS EVERYTHING, because it is the only thing on this card
    // with a deadline attached to it and the only one the player can act on.
    // The source is passed in from outside — see `radioQuestion` — so this
    // block contains no knowledge of what is being asked.
    this.updateQuestion(engine, player);

    if (rc.neutralisation !== this.lastNeutral) {
      const was = this.lastNeutral;
      this.lastNeutral = rc.neutralisation;
      if (was === 'none' && rc.neutralisation === 'safety-car') {
        this.showRadioCard(player, {
          kind: 'safety-car',
          position: player.position,
          // What the neutralisation has actually cost them, which is the
          // question every driver asks and none of them can answer from the
          // cockpit: the lead they had over the car behind is now nothing.
          lostS: player.perception.behind?.gapS ?? 0,
        });
      } else if (was === 'none' && rc.neutralisation === 'vsc') {
        this.showRadioCard(player, {
          kind: 'vsc',
          position: player.position,
          // WHERE, which is the whole of what the driver is asking. A car
          // stopped two corners in front of them is a different race from one
          // stopped on the other side of the circuit, and the marshal posts
          // cannot tell them which.
          where: incidentPlace(engine),
        });
      }
    }

    // THE ENDING, which had no announcement at all.
    //
    //   "when there is an end to the VSC or SC there has to be a notification up
    //    top saying vsc ending green flag next lap etc etc. follow the rules."
    //
    // The rules are followed in `RaceControlManager.endingPhase`, which names
    // the four phases and cites the article each one comes from. This is the
    // radio half of it; the top-centre banner is `updateEndingBanner`.
    const phase = rc.endingPhase;
    if (phase !== this.lastEndingPhase) {
      this.lastEndingPhase = phase;
      if (phase !== 'none') {
        this.showRadioCard(player, {
          kind: 'neutral-ending', phase, mustUnlap: player.mustUnlap,
        });
      }
    }

    // The driver's own number against the delta, once a sector under the
    // neutralisation has actually produced one. See the `delta` moment for why
    // this is not said at the deployment.
    if (rc.neutralisation !== 'none' && rc.neutralisation !== 'formation' && rc.neutralisation !== 'red-flag' && !player.mustUnlap && !player.inPitLane) {
      const margin = player.deltaSectorTime - rc.minimumSectorTimeS;
      const bad = margin < 0 && player.deltaSectorTime > 0.5;
      if (bad && !this.deltaShown) {
        this.deltaShown = true;
        this.showRadioCard(player, {
          kind: 'delta', marginS: margin, breaches: player.deltaBreaches,
        });
      }
    } else {
      this.deltaShown = false;
    }

    if (rc.sessionFlag !== this.lastSessionFlag) {
      this.lastSessionFlag = rc.sessionFlag;
      this.flagOwed = rc.sessionFlag === 'chequered';
    }
    // The flag falls for the leader. A driver a lap from home has not finished anything,
    // and used to be told where they had come with a lap still to drive.
    // With seconds still to be added, the place is not the place until everybody within
    // them is home. Nobody is told that they won and then finds out that they did not.
    const owing = player.finished && player.penaltySeconds > 0 && engine.time < player.finishTime + player.penaltySeconds + 0.5
      && engine.cars.some((c) => c !== player && !c.finished && !c.retired && !c.disqualified);
    if (this.flagOwed && !owing && (engine.config.kind !== 'race' || player.finished || player.retired)) {
      this.flagOwed = false;
      this.showRadioCard(player, { kind: 'chequered', position: player.position, session: engine.config.kind });
    }

    // BEING IN THE PIT LANE IS NOT THE SAME EVENT AS BEING CALLED IN, and
    // conflating them opened every session in this game by telling the driver
    // his rear tyres were finished.
    //
    //   "when I start qualifying, why am I being told to box?? that is so
    //    confusing?"
    //
    // Practice, qualifying and any pit-lane start begin with the car in its
    // garage, so `inPitLane` is true on the FIRST FRAME of the session — and
    // the latch fired there, on brand-new tyres at 74°, on the out-lap of Q1.
    //
    // The moment worth broadcasting is the wall calling the driver in: he has
    // asked for a stop and is still on track on his way to the entry. Leaving
    // the garage is the opposite event and gets no card at all, because a card
    // that fires at the start of every session is noise by the second one.
    //
    // Gated to a race as well. There are no strategy stops in a session that is
    // three laps of your own, and `planStrategies` has always known that —
    // this layer did not.
    const calledIn = engine.config.kind === 'race' && player.pitRequested && !player.inPitLane;
    // Once the tyres have been chosen, so that it names the right ones.
    if (!calledIn) this.calledInAt = performance.now();
    if (calledIn && !this.radioPitShown && !this.pitSheetOpen && performance.now() - this.calledInAt > 400) {
      this.radioPitShown = true;
      const totalLaps = engine.config.laps || engine.track.def.raceLaps;
      this.showRadioCard(player, {
        kind: 'pit',
        compound: getCompound(engine.compoundForStint(player)).name,
        lapsLeft: Math.max(0, totalLaps - player.lap),
        // Why the stop is happening, read off the car at the moment the call is
        // made. The old card asserted "I've got nothing left on the rears"
        // whatever the reason — a lie on a lap-3 stop for a broken wing, and
        // the wear it was lying about is printed on the same screen.
        reason: pitReason(engine, player),
      });
    } else if (!player.pitRequested) {
      this.radioPitShown = false;
    }
  }

  /**
   * Puts a question on the card, and takes it off again when it lapses.
   *
   * THE TWO CLOCKS. A call has an expiry and a button has a finger, and they
   * race — `PitWall.answer` returns `'lapsed'` on a stale id precisely because
   * of it. So this never assumes the question it is drawing is still live: the
   * expiry is re-read every frame from the source, and `answerRadio` believes
   * the return value rather than the button that was pressed.
   *
   * Runs at 50fps and writes nothing on a frame where the id and the whole
   * second have not moved, which is every frame but about fifty a race.
   */
  private updateQuestion(engine: RaceEngine, player: CarEntry): void {
    const q = radioQuestion(engine);

    if (!q) {
      // The offer went away without an answer. Say so — a question that
      // produces silence is a question the player learns to ignore, because
      // nothing they did or did not do had any effect.
      if (this.question) {
        const stale = this.question;
        this.question = null;
        setStyle(this.radioChoice, 'display', 'none');
        this.raiseCard(player, replyExchange('lapsed', stale.compound), 'info', false, true);
      }
      return;
    }

    if (q.id !== this.questionShown) {
      this.questionShown = q.id;
      this.question = q;
      this.showRadioCard(player, {
        kind: 'call',
        message: q.message, reason: q.reason, question: q.ask,
        compound: q.compound, callId: q.id, about: q.about,
      });
      return;
    }

    // Same question, still live: only the clock moves. Written as a custom
    // property so the drain is a compositor animation rather than a layout.
    this.question = q;
    if (this.radioChoice.style.display !== 'none') {
      const left = Math.max(0, Math.min(1, q.expiresInS / Math.max(q.windowS, 1)));
      const pct = (left * 100).toFixed(0) + '%';
      if (this.radioClock.style.width !== pct) {
        setStyle(this.radioClock, 'width', pct);
      }
    }
  }

  /**
   * The driver's answer.
   *
   * Believes the OUTCOME, not the press. If the call expired between the touch
   * starting and this running, `answer` says `'lapsed'` and the wall says the
   * lapsed line — which is the honest thing to show somebody whose finger was
   * a tenth of a second late, and much better than a card that acknowledges a
   * stop that is not going to happen.
   */
  /** The pit wall has asked something and is waiting. */
  get asked(): boolean { return this.question !== null && !this.pitSheetOpen; }

  /** Tells the player what their own controls are called. */
  setControlNames(name: string, touch: boolean, yes: string, no: string, battery: string, drs: string, override: string): void {
    this.batteryKey = touch ? '' : battery;
    this.drsKey = touch ? '' : drs;
    this.overrideKey = touch ? '' : override;
    this.pitAction = (touch ? 'TAP ' : 'PRESS ') + name;
    const label = touch ? 'Pit' : 'Pit · ' + name;
    setText(this.pitButton, label);
    this.answerKeys = touch ? null : { yes, no };
  }

  answerRadio(yes: boolean): void {
    const q = this.question;
    const engine = this.lastEngine;
    if (!q || !engine) return;
    this.question = null;
    setStyle(this.radioChoice, 'display', 'none');
    this.onRadioAnswered?.();
    const outcome = q.answer(yes);
    const player = engine.playerCar;
    if (!player) return;
    this.raiseCard(player, replyExchange(outcome, q.compound), 'info', false, true);
  }

  /** A moment, in its own words. */
  private showRadioCard(player: CarEntry, moment: RadioMoment): void {
    // THE GATE. Nothing reaches the card without a precondition on this car's
    // own state having been declared and met — see `MOMENT_VALID`. A driver in
    // a barrier is not asking for a delta, and the wall is not giving them one.
    if (this.lastEngine && !momentAllowed(moment, driverState(this.lastEngine, player))) {
      return;
    }
    if (this.storyRadio && !STORY_MOMENTS.has(moment.kind)) return;
    const asking = moment.kind === 'call' && moment.question.length > 0;
    if (asking && moment.kind === 'call') {
      setText(this.radioAsk, moment.question);
      const keys = this.answerKeys;
      setText(this.radioYes, (this.question?.yesLabel ?? 'YES') + (keys ? ' · ' + keys.yes : ''));
      setText(this.radioNo, (this.question?.noLabel ?? 'NO') + (keys ? ' · ' + keys.no : ''));
    }
    this.raiseCard(
      player, radioExchange(moment),
      moment.kind === 'call' && moment.callId > 0 ? 'warn' : 'info',
      asking, asking || AT_ONCE.has(moment.kind),
    );
  }

  /**
   * Something the driver or the engineer says that is not news from the engine: the
   * lights, a chase, a quiet lap, an answer to the talk button. `now` for what cannot
   * wait for the end of the sentence before it. See `RadioTalk`.
   */
  sayRadio(player: CarEntry, turns: RadioTurn[], tone: AlertTone = 'info', now = false): void {
    this.raiseCard(player, turns, tone, false, now);
  }

  /** Everything the player's driver has said on the radio since somebody last emptied this. */
  readonly driverSaid: string[] = [];

  /** Whether the driver's own half is said out loud, or only shown. */
  driverSpeaks = false;

  /** Whether a commentator is in the middle of a sentence. */
  boothTalking: (() => boolean) | null = null;
  private boothTimer = 0;

  /** Somebody is ready to talk on the radio, and is only waiting for the air. */
  get radioWaiting(): boolean { return this.waitingCards.length > 0; }

  /** Nobody is talking on the radio, and nobody is about to. */
  get radioQuiet(): boolean {
    return this.radioPending.size === 0 && this.waitingCards.length === 0 && !this.question && !this.pitSheetOpen;
  }

  /** One sentence of the commentary, or null to clear it. */
  setSubtitle(s: { speaker: string; text: string } | null): void {
    this.onSubtitle?.(s);
    setStyle(this.subtitleEl, 'display', s ? 'block' : 'none');
    if (!s) return;
    setText(this.subtitleWho, s.speaker);
    setText(this.subtitleText, s.text);
    this.placeSubtitle();
  }

  /** The cars around the player. */
  near!: NearView;
  /** For whoever has the screen while the display is hidden. */
  onSubtitle: ((s: { speaker: string; text: string } | null) => void) | null = null;

  /** Under the start lights and race control, when they are up there. */
  private placeSubtitle(): void {
    let low = 0;
    for (const el of [this.startLights, this.controlStack]) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.top < window.innerHeight * 0.4) low = Math.max(low, r.bottom / this.scale);
    }
    this.root.style.setProperty('--said-top', (low > 0 ? Math.round(low) + 8 : 0) + 'px');
  }

  /** Who is on the other end of the radio. In a career it is somebody you know. */
  setEngineer(name: string | null): void {
    this.engineerTitle = name ? name + ' · Radio' : 'Radio';
    setText(this.radioTitle, this.engineerTitle);
  }
  private engineerTitle = 'Radio';

  // --- The story ---------------------------------------------------------
  //
  // In the story the people in it have the radio. Gaps, places and tyres are
  // not read out over them: what the driver has to act on still is, but between
  // two lines and not on top of one.

  private storyRadio = false;
  /** The line of the story that is on the card now. */
  private storyLineOn: { id: number; over: () => void } | null = null;
  private afterStoryLine: (() => void) | null = null;

  setStoryRadio(on: boolean): void {
    this.storyRadio = on;
    this.afterStoryLine = null;
    this.storyLineOn?.over();
  }

  /**
   * Somebody in the story says this, on the same card and under their own name.
   * Resolves when it has been said. `lengthMs` is for a line there is a
   * recording of: it is typed at that pace, and the computer's voice stays out.
   * `noRoom` is called when the card does not fit, which on a phone held
   * sideways is always.
   */
  async storyLine(
    player: CarEntry, who: { name: string; driver: boolean }, line: string, noRoom: () => void, lengthMs?: number,
  ): Promise<void> {
    // A stop being chosen, a question or a flag has the card first, for a while.
    for (let i = 0; i < 60 && (this.pitSheetOpen || this.radioAsking || this.radioPending.size > 0); i++) await pause(100);
    if (!this.storyRadio) return;
    const ms = lengthMs ?? estimateSpeechMs(line);
    if (this.pitSheetOpen) { noRoom(); await pause(ms); return; }
    this.raiseCard(player, [{ who: who.driver ? 'driver' : 'wall', line }], 'info', false, true, undefined, undefined,
      { name: who.name, title: 'Radio', lengthMs });
    if (this.radioCard.style.display === 'none') noRoom();
    const id = [...this.radioRowOf.keys()][0];
    if (id === undefined) { await pause(ms); return; }
    await new Promise<void>((resolve) => {
      const late = window.setTimeout(() => this.storyLineOn?.over(), ms * 1.5 + 5000);
      const on = { id, over: (): void => {
        if (this.storyLineOn === on) this.storyLineOn = null;
        window.clearTimeout(late);
        resolve();
      } };
      this.storyLineOn = on;
    });
    const next = this.afterStoryLine;
    this.afterStoryLine = null;
    next?.();
  }

  /**
   * THE ONE CARD. Every word the player's own team says reaches the screen
   * through here — a strategy call, a gap, a penalty, a safety car, a
   * retirement, and the single-sentence pop-ups that used to be a separate
   * widget with a face on it. One channel, one look.
   *
   * WHETHER IT FITS IS MEASURED, at the end of this function, by `fitRail` —
   * the band's foot rises by up to a third of the viewport under the mirror
   * cameras and its head follows the running order, so no rule written in
   * viewport pixels is right in every combination.
   *
   * It stands down entirely while a stop is being chosen. The driver has a
   * decision in front of them with a deadline measured in corners; the rail is
   * not tall enough to carry both.
   */
  private raiseCard(
    player: CarEntry, ex: RadioTurn[], tone: AlertTone, asking: boolean, now = false,
    still = placeHolds(player, ex), since = performance.now(),
    as?: { name: string; title: string; lengthMs?: number },
  ): void {
    if (ex.length === 0 || !still()) return;
    if (this.storyLineOn && !as) {
      this.afterStoryLine = () => this.raiseCard(player, ex, tone, asking, false, still, since);
      return;
    }
    if (this.pitSheetOpen) {
      // Not over the decision. Said as soon as it has been made.
      if (!asking) this.heldCard = { at: performance.now(), raise: () => this.raiseCard(player, ex, tone, asking, false, still, since) };
      return;
    }
    // SOMEBODY IS TALKING. A card used to throw the last one away in the middle of a word,
    // which nobody minded while it was text. A man who is cut off by himself four times a
    // lap is not a man. So a line waits for the one before it, unless it cannot.
    const urgent = tone === 'urgent';
    const behind = this.radioPending.size > 0 && !now && !(urgent && !this.cardUrgent);
    // And for the commentators to finish their sentence, though not for ever.
    const polite = !now && !urgent && performance.now() - since < POLITE_MS && this.boothTalking?.() === true;
    if (behind || polite) {
      this.waitingCards.push({ at: since, rank: RANK[tone], raise: () => this.raiseCard(player, ex, tone, asking, now, still, since) });
      // Two is enough to be behind by. What is dropped is the oldest of the least important.
      if (this.waitingCards.length > 2) {
        const least = Math.min(...this.waitingCards.map((c) => c.rank));
        this.waitingCards.splice(this.waitingCards.findIndex((c) => c.rank === least), 1);
      }
      if (!behind) {
        window.clearTimeout(this.boothTimer);
        this.boothTimer = window.setTimeout(() => {
          if (this.waitingCards.length > 0 && this.radioPending.size === 0) this.nextCard();
        }, 120);
      }
      return;
    }
    if (!as) for (const t of ex) if (t.who === 'driver' && !t.quiet) this.driverSaid.push(t.line);
    this.cardUrgent = urgent || asking || now;
    for (const t of this.radioTimers) window.clearTimeout(t);
    this.radioTimers.length = 0;
    // Whatever was being said is over. `cancelAll` ends the live transmission
    // and empties the queue, so the card that is about to be raised cannot have
    // the previous one's words typed into it.
    this.radioRowOf.clear();
    this.radioPending.clear();
    this.radio.cancelAll();

    if (this.markedTeam !== player.team.id) {
      this.radioMark.textContent = '';
      this.radioMark.appendChild(teamMarkSvg(player.team));
      this.markedTeam = player.team.id;
    }
    // The team's colour is the card's colour: the surname, the waveform behind
    // it and every one of the driver's own lines are all drawn from this one
    // property, so a data swap that changes the roster changes the card without
    // touching a line of this file.
    this.radioCard.style.setProperty(
      '--team', '#' + player.team.colour.toString(16).padStart(6, '0'),
    );
    setText(this.radioDriver, as?.name ?? player.driver.lastName);
    setText(this.radioTitle, as?.title ?? this.engineerTitle);
    setClass(this.radioCard, 'hud-radiocard tone-' + tone);

    this.radioLive = true;
    this.radioAsking = asking;
    if (asking) {
      setStyle(this.radioClock, 'width', '100%');
      setStyle(this.radioChoice, 'display', 'block');
    } else {
      setStyle(this.radioChoice, 'display', 'none');
    }

    this.typeExchange(ex, as?.lengthMs, still);

    this.radioCard.classList.remove('leaving');
    this.radioCard.classList.add('entering');
    setStyle(this.radioCard, 'display', 'block');
    enterNextFrame(this.radioCard);
    this.fitRail();

    // THE DWELL STARTS WHEN THE TALKING STOPS, not when the card appears — see
    // `armDwell`. A card that starts its eight seconds at the moment it is
    // raised was correct while the typewriter ran at a fixed 45 characters a
    // second and every exchange was over in three; it is wrong now that the
    // words arrive at the pace they are spoken, because a four-turn exchange
    // takes about twelve seconds to say and the card would have left before the
    // last man finished his sentence. `armDwell` is called from the `end` of
    // the last transmission.
    //
    // The exception is a card with nobody talking on it at all, which is what
    // an exchange the radio declined leaves behind: arm it now or it never
    // leaves.
    if (this.radioPending.size === 0) this.armDwell();
  }

  /**
   * Starts the card's countdown. Called once the last word has been said.
   *
   * A question stands for as long as the offer does — its own clock, not the
   * card's — because taking the buttons away underneath somebody who is still
   * deciding is exactly the fault the two-clock note is about.
   */
  private armDwell(): void {
    for (const t of this.radioTimers) window.clearTimeout(t);
    this.radioTimers.length = 0;
    // Whoever was waiting goes next, after a breath and time to read the last line.
    if (this.waitingCards.length > 0) {
      this.radioTimers.push(window.setTimeout(() => this.nextCard(), CARD_BREATH_MS));
      return;
    }
    const dwell = this.radioAsking ? Math.max(this.radioDwellMs, 20_000) : this.radioDwellMs;
    this.radioTimers.push(window.setTimeout(() => {
      this.radioCard.classList.add('leaving');
      // Only this card. One that is waiting for the commentators still has its turn.
      this.radioTimers.push(window.setTimeout(() => this.hideRadioCard(true, true), 440));
    }, dwell));
  }

  /** Raises the next card that is still worth raising. News goes off quickly. */
  private nextCard(): void {
    while (this.waitingCards.length > 0) {
      const most = Math.max(...this.waitingCards.map((c) => c.rank));
      const [card] = this.waitingCards.splice(this.waitingCards.findIndex((c) => c.rank === most), 1);
      if (performance.now() - card.at < (card.rank === 2 ? 20_000 : 9_000)) { card.raise(); return; }
    }
    this.armDwell();
  }

  /** Cards behind the one that is being said. */
  private waitingCards: { at: number; rank: number; raise: () => void }[] = [];
  /** Whether the one being said may not be cut off by another urgent one. */
  private cardUrgent = false;

  /**
   * Broadcasts the driver's retirement, in place of the modal that used to.
   *
   * Public because the app shell owns what happens to a session and the HUD
   * owns what the radio says — the shell decides the race is over for this
   * driver and asks for it to be said. `hold` keeps the card up rather than
   * dwelling it away, because a transmission that vanishes leaves a player
   * looking at a corner control with no idea why it appeared.
   *
   * `ruling` overrides the OFFICIAL half only, and exists because "RETIRED" is
   * race language. Qualifying is a Lap Time Classified Session and has no DNF
   * in it — Art. B2.4.3b lists the only three routes out of the classification
   * and an accident is on none of them. What actually happens to that driver is
   * Art. B4.3.2: no further part in the session, every place their lap earned
   * intact. Race control would not word those two the same way, so the caller
   * that knows which session this is supplies the wording. Omitted, the race's
   * own ruling stands and nothing on the race path changes.
   */
  sayRetirement(
    player: CarEntry, reason: string, lap: number,
    ruling?: { text: string; offence: string; status: string },
  ): void {
    // 1. THE PRINCIPAL, FIRST, AS A PERSON. "Are you okay?" — before the cause,
    //    before the classification, before anything. See the `retired` case in
    //    `radioExchange`.
    this.waitingCards.length = 0;
    this.showRadioCard(player, { kind: 'retired', reason, lap });
    // No dwell on this one. The race the driver is no longer in carries on
    // behind it, and the only thing that takes the card away is the player
    // deciding what to do next.
    for (const t of this.radioTimers) window.clearTimeout(t);
    this.radioTimers.length = 0;

    // 2. RACE CONTROL, SECOND, IN ITS OWN VOICE. The ruling is not the team's
    //    to make and not the team's to word: a retirement is an official fact
    //    about the classification, so it goes on the official strip at the top
    //    of the picture in the same treatment every other ruling gets.
    //
    //    Synthesised here rather than filed by the engine because it is a
    //    PRESENTATION of a fact the engine already recorded — `car.retired` and
    //    `retirementReason` — and filing a second bulletin for it would put the
    //    same event on the log twice.
    this.pushControlCard({
      time: 0,
      text: ruling ? ruling.text : 'CAR ' + player.driver.raceNumber + ' RETIRED',
      severity: 'critical',
      carIndex: player.index,
      feed: 'race-control',
      notice: {
        parties: [player.driver.code],
        where: 'LAP ' + lap,
        offence: ruling ? ruling.offence : 'CAR RETIRED',
        // Not a penalty, so it does not take the segmented decision strip —
        // `isDecision` reads this and correctly says no. It is a note.
        status: ruling ? ruling.status : reason.toUpperCase(),
      },
    }, player);
  }

  /**
   * Puts the HUD into the state of a driver who is out of the race.
   *
   * The timing panel goes: lap time, delta and sector times for a car that is
   * in a barrier are three readouts of nothing, and they are in the top-right
   * corner, which is where the driver is now being asked to make a decision.
   */
  setRetired(v: boolean): void {
    this.root.classList.toggle('is-retired', v);
  }

  /**
   * Hands the exchange to the radio, which types it back one word at a time.
   *
   * "make it more animated like typing/scrolling animation of the text. and
   *  maybe we can get a voice saying what the thing says."
   * "you have to type it out in a typewriter animation as well as say what it
   *  actually says like volume wise."
   *
   * WHY TYPING IS THE RIGHT ANIMATION HERE rather than a fade or a slide: a
   * radio transmission arrives OVER TIME. Somebody is speaking and you are
   * hearing the end of the sentence after the beginning of it, and that is the
   * only thing that separates a transmission from a caption. A card that
   * appears whole is a subtitle.
   *
   * THERE IS NO TIMER IN THIS FUNCTION, AND THAT IS THE POINT. Two clocks
   * started together are free to drift. The recording says when each word
   * starts and `TeamRadio` passes it on as `word`, so the reveal cannot drift
   * from the voice because it IS the voice.
   *
   * With the voice switched off the same events arrive from `TeamRadio`'s
   * estimated clock, which was fitted to the recordings. The card types at the
   * pace the line would be spoken at whether or not anybody is speaking it.
   *
   * `Hud.update` never touches any of this.
   */
  private typeExchange(ex: RadioTurn[], recordedMs?: number, holds?: () => boolean): void {
    const rows = this.radioTurnRows;
    const shown = ex.slice(0, rows.length);
    for (const [i, row] of rows.entries()) {
      const turn = shown[i];
      if (!turn) { setStyle(row, 'display', 'none'); continue; }
      setStyle(row, 'display', 'block');
      setClass(row, 'radio-turn is-' + turn.who);
      // Small print is there to be read, and nobody reads it out.
      row.textContent = turn.quiet ? turn.line : '';
    }

    // Somebody who has asked for less motion gets the whole transmission at
    // once. The words are the content; the typing is the atmosphere. The voice
    // still runs — reduced motion is a statement about movement, not about
    // sound — so the exchange is still queued; the rows are simply filled up
    // front and the `word` events land on text that is already there.
    const still = prefersReducedMotion();
    if (still) {
      for (const [i, row] of rows.entries()) {
        const turn = shown[i];
        if (turn && !turn.quiet) row.textContent = '“' + turn.line + '”';
      }
    }

    // `speakExchange` is what keeps a four-turn conversation together: the
    // turns share a tag and a priority, so a safety car either supersedes the
    // whole exchange or waits for it, and no third party can land in the middle
    // of two people talking.
    // The driver's half is said in a voice of its own, or only shown: a setting.
    const aloud = shown.map((turn, row) => ({ turn, row })).filter((t) => !t.turn.quiet);
    const ids = this.radio.speakExchange(
      aloud.map((t) => radioTurnSpec(t.turn, this.driverSpeaks)).map((t) => (recordedMs === undefined ? t : { ...t, voiced: false })),
      { priority: this.cardUrgent ? URGENT : 0, tag: 'hud-card', lengthMs: recordedMs, still: holds },
    );
    this.radioRowOf.clear();
    this.radioPending.clear();
    for (const [i, id] of ids.entries()) {
      this.radioRowOf.set(id, aloud[i].row);
      this.radioPending.add(id);
    }
    this.radioReveal = still ? 'whole' : 'typed';

    // A TURN THE RADIO DECLINED STILL HAS TO READ. `speak` returns null when
    // the tab is hidden, so a card raised in a backgrounded tab would type
    // nothing and then sit there for its whole dwell as four empty rows when
    // the player came back. Anything without a transmission behind it is
    // revealed whole, which is the same backstop `end` provides for a turn that
    // produced no words.
    for (const { turn, row } of aloud.slice(ids.length)) rows[row].textContent = '“' + turn.line + '”';
  }

  /** Whether the rows are being typed or were filled up front. */
  private radioReveal: 'typed' | 'whole' = 'typed';

  /**
   * THE CLOCK, arriving.
   *
   * One listener for the whole card. `word` carries the character range that
   * has actually been said, so the reveal is a `slice` of the line at
   * exactly the point the voice has reached; `end` reveals the rest, which is
   * the backstop for the real cases that produce no words at all — a platform
   * with no `boundary` events, or a turn cut off by something more urgent.
   */
  private onRadioEvent(ev: RadioEvent): void {
    if (ev.type === 'end' && this.storyLineOn?.id === ev.transmission.id) this.storyLineOn.over();
    const row = this.radioRowOf.get(ev.transmission.id);
    if (row === undefined) return;
    const el = this.radioTurnRows[row];
    if (!el) return;
    const line = ev.transmission.text;

    if (ev.type === 'word' && this.radioReveal === 'typed') {
      const to = Math.min(line.length, ev.charIndex + ev.charLength);
      el.textContent = '“' + line.slice(0, to) + (to < line.length ? '' : '”');
      this.keepRowInSight(row);
      return;
    }
    if (ev.type === 'end' && ev.reason === 'untrue') {
      // It stopped being so before the first word. No card either, and whoever waited goes next.
      this.radioPending.delete(ev.transmission.id);
      if (this.radioPending.size > 0) return;
      this.hideRadioCard(true, true);
      if (this.waitingCards.length > 0) this.radioTimers.push(window.setTimeout(() => this.nextCard(), 0));
      return;
    }
    if (ev.type === 'end') {
      // Whole line, whatever the words did or did not say.
      el.textContent = '“' + line + '”';
      this.keepRowInSight(row);
      this.radioPending.delete(ev.transmission.id);
      this.radioRowOf.delete(ev.transmission.id);
      // The last man has stopped talking. Now the card may start counting down.
      if (this.radioPending.size === 0) this.armDwell();
    }
  }

  /** The card does not grow, so what was said first makes room for what is said now. */
  private keepRowInSight(row: number): void {
    const el = this.radioTurnRows[row];
    const box = this.radioTurnsEl;
    for (let i = 0; i < row; i++) {
      if (el.offsetTop + el.offsetHeight <= box.clientHeight) return;
      setStyle(this.radioTurnRows[i], 'display', 'none');
    }
  }

  private hideRadioCard(now = false, keepWaiting = false): void {
    if (!now) { this.radioCard.classList.add('leaving'); return; }
    for (const t of this.radioTimers) window.clearTimeout(t);
    this.radioTimers.length = 0;
    this.radioRowOf.clear();
    this.radioPending.clear();
    if (!keepWaiting) this.waitingCards.length = 0;
    this.radio.cancelAll();
    this.question = null;
    this.radioAsking = false;
    this.radioLive = false;
    setStyle(this.radioChoice, 'display', 'none');
    this.radioCard.classList.remove('entering', 'leaving');
    setStyle(this.radioCard, 'display', 'none');
  }

  /** The screen the notch and the home bar were last measured on. */
  private safeFor = '';

  /**
   * Draws the pedals and the resting stick where `input.pads` says they are, which
   * is also where a thumb is tested, and tells the style sheet how much of the two
   * bottom corners they take. The panels round them are placed from that.
   */
  private placePads(input: InputController): void {
    const w = window.innerWidth, h = window.innerHeight;
    const size = w + 'x' + h + '@' + (window.screen?.orientation?.angle ?? 0);
    if (size !== this.safeFor) {
      this.safeFor = size;
      const s = getComputedStyle(this.safeRuler);
      const px = (v: string): number => parseFloat(v) || 0;
      input.touchSafe = { l: px(s.paddingLeft), r: px(s.paddingRight), t: px(s.paddingTop), b: px(s.paddingBottom) };
    }
    const pads = input.pads;
    const at = (v: number): string => (v / this.scale).toFixed(1) + 'px';
    const place = (el: HTMLElement, r: PadRect): void => {
      setStyle(el, 'left', at(r.x)); setStyle(el, 'top', at(r.y));
      setStyle(el, 'width', at(r.w)); setStyle(el, 'height', at(r.h));
    };
    place(this.brakePad, pads.brake);
    place(this.throttlePad, pads.throttle);
    setStyle(this.stickRest, 'display', pads.stick && !input.joystickActive ? 'flex' : 'none');
    if (pads.stick) place(this.stickRest, pads.stick);
    const left = pads.stick ?? pads.brake;
    const right = pads.stick ? pads.brake : pads.throttle;
    const steer = pads.stick ? 'stick' : 'turn';
    const key = [size, this.scale, steer].join();
    if (key !== this.padsFor) {
      this.padsFor = key;
      this.root.dataset.steer = steer;
      this.root.style.setProperty('--pad-l', at(left.x + left.w));
      this.root.style.setProperty('--pad-r', at(w - right.x));
      this.root.style.setProperty('--pad-top', at(h - pads.throttle.y));
      this.padTopPx = (h - pads.throttle.y) / this.scale;
      this.stripAt = 0;
    }
    this.placeStrip(input.touchSafe.t);
  }
  private padsFor = '';
  /** From the bottom of the screen to the top of the pedals, in the HUD's own pixels. */
  private padTopPx = 0;

  /**
   * How much of the height under the running order is spoken for on a phone, or 0
   * where the usual rail is. Sideways it stands on the tyres and the left thumb's
   * pad; upright it stops where the sky does, so the road and the car are clear.
   */
  private phoneFootPx = 0;
  private stripAt = 0;

  /**
   * The messages on a phone hang in the strip of sky between the two columns, under
   * whatever else is up there: the lights, race control, what the story wants. All
   * of those have a height of their own, so it is measured, four times a second.
   */
  private placeStrip(safeTop: number): void {
    const now = performance.now();
    if (now - this.stripAt < 250) return;
    this.stripAt = now;
    const w = window.innerWidth / this.scale, h = this.tall;
    const wide = h <= 470 && w > h, upright = w <= 620 && h > w;
    if (!wide && !upright) { this.phoneFootPx = 0; return; }
    const low = (...els: (Element | null | undefined)[]): number => {
      let y = 0;
      for (const el of els) {
        const r = el?.getBoundingClientRect();
        if (r && r.height > 0) y = Math.max(y, r.bottom / this.scale);
      }
      return Math.round(y);
    };
    if (wide) {
      const tyres = this.carPanel.offsetHeight;
      this.phoneFootPx = Math.max(this.mirrorFloorPx > h * 0.4 ? this.mirrorFloorPx + 6 : 0,
        this.padTopPx + 6 + (tyres > 0 ? tyres + 6 : 0)) + safeTop;
    } else {
      this.phoneFootPx = h * PHONE_ROAD_SHARE + this.carPanel.offsetHeight + 6 + safeTop;
    }
    // On the page and not on the display: what the story says stands beside the display.
    const app = this.root.parentElement ?? this.root;
    const inSchool = app.classList.contains('in-school');
    const panels = upright ? low(this.tower, this.carPanel, this.timingPanel, this.wheelPanel, this.gapsPanel) : 0;
    app.style.setProperty('--cols-bottom', panels + 'px');
    const above = Math.max(panels, low(this.startLights, this.controlStack, app.querySelector('.moment-goals'),
      wide && inSchool ? null : app.querySelector('.school')));
    app.style.setProperty('--strip-top', (above > 0 ? above + 6 : 0) + 'px');
    const said = app.querySelector<HTMLElement>('.render-tier-notice');
    const line = this.subtitleEl;
    const under = Math.max(above, low(app.querySelector('.moment-words.is-racing'),
      said && said.style.opacity !== '0' ? said : null,
      line.getBoundingClientRect().top < window.innerHeight / 2 ? line : null));
    app.style.setProperty('--strip-rail', (under > 0 ? under + 6 : 0) + 'px');
  }

  private updateTouch(input: InputController, player: CarEntry): void {
    this.root.classList.toggle('is-touch', input.showTouchOverlay);
    if (input.showTouchOverlay) this.placePads(input);
    else this.phoneFootPx = 0;
    // Pedals for a car that is out of the race only hide the race.
    if (!input.showTouchOverlay || player.retired || player.disqualified) {
      setStyle(this.touchOverlay, 'display', 'none');
      return;
    }
    setStyle(this.touchOverlay, 'display', 'block');

    if (input.joystickActive) {
      setStyle(this.joystick, 'display', 'block');
      setStyle(this.joystick, 'left', input.joystickCentreX / this.scale + 'px');
      setStyle(this.joystick, 'top', input.joystickCentreY / this.scale + 'px');
      const o = input.joystickOffset;
      const clampedX = Math.max(-o.radius, Math.min(o.radius, o.x));
      setStyle(this.joystickKnob, 'transform', 'translate(' + clampedX / this.scale + 'px, 0)');
      setStyle(this.joystick, 'width', o.radius * 2 / this.scale + 'px');
    } else {
      setStyle(this.joystick, 'display', 'none');
    }

    setClass(this.throttlePad, 'touch-pad touch-throttle' + (input.throttleHeld ? ' active' : ''));
    setClass(this.brakePad, 'touch-pad touch-brake' + (input.brakeHeld ? ' active' : ''));
    // The two buttons say what the wheel's own lights and bar say on a bigger screen.
    const p = player.physics;
    // The wing button, or Override where the wings look after themselves.
    const mine = input.wings !== 'auto';
    const { override } = readCarEnergy(p, this.energy);
    const lit = mine ? p.drsOpen : p.overrideActive || (input.drsHeld && override !== null);
    const armed = mine ? p.drsAvailable : override === 'ready';
    setClass(this.drsPad, 'touch-pad touch-drs' + (lit ? ' active' : armed ? ' armed' : ''));
    setText(this.drsPad, mine ? (input.wings === 'drs' ? 'DRS' : 'Wings') + (p.drsOpen ? '\nopen' : p.drsAvailable ? '\nready' : '')
      : override === 'on' ? 'Override\non' : override === 'ready' ? 'Override\nready' : 'Full\npower');
    setText(this.batteryPad, 'Battery ' + Math.round(p.ersChargePercent * 100) + '%\n' + BATTERY_MODES[input.ersModeNow]);
    setClass(this.batteryPad, 'touch-pad touch-battery ers-' + input.ersModeNow);
    setStyle(this.batteryPad, 'display', p.spec.ersPowerW > 0 ? '' : 'none');
  }

  /** Shows the current camera mode on the button. */
  setCameraLabel(label: string): void {
    setText(this.cameraButton, label);
  }

  /**
   * Tells the HUD which camera is live.
   *
   * This used to swap the wheel display for a stripped-down version in the
   * cockpit — gear, speed and rpm only — because the full panel sat across the
   * bottom centre of the frame, on top of the road and on top of the modelled
   * wheel, and something had to give. Halving it was the least bad option
   * available while it was there at all.
   *
   * It is not there any more. In the right-hand column the panel is clear of
   * the road in every camera, so there is nothing to trade away and the cockpit
   * now gets the SAME readouts as every other view — including the shift
   * lights, the ERS store and DRS, which the cockpit used to lose. Keeping one
   * layout for all cameras is also the point of a fixed HUD: a readout that
   * moves or disappears when the camera changes is a readout you have to go
   * looking for.
   *
   * WHAT IT DOES CHANGE, and the exception is the mirrors. Three of the eight
   * cameras have the car's own mirrors in shot, and a mirror is not decoration
   * — it is the only way to see a car that is about to be alongside. The HUD
   * therefore treats the panes exactly as it treats the racing surface: as part
   * of the frame it is not allowed to stand on. `MIRROR_PANES` says where they
   * land, `mirrorBand` reduces that to the corridor between them, and the three
   * custom properties written here are what the stylesheet lays the bottom band
   * out against. Every other camera clears the flag and the HUD spreads back
   * out.
   *
   * One attribute and three properties per camera CHANGE, which happens when a
   * player presses the camera button. Nothing here runs per frame.
   */
  setCameraMode(mode: string): void {
    this.cockpitView = mode === 'cockpit';
    const band = mirrorBand(mode);
    this.mirrorFloor = band ? (100 - band.top) / 100 : 0;
    if (this.root.dataset.camera !== mode) this.root.dataset.camera = mode;
    if (band) {
      this.root.dataset.mirrors = 'yes';
      this.root.style.setProperty('--mirror-l', band.left.toFixed(1) + '%');
      this.root.style.setProperty('--mirror-r', (100 - band.right).toFixed(1) + '%');
      this.root.style.setProperty('--mirror-top', band.top.toFixed(1) + '%');
      this.root.style.setProperty('--mirror-bottom', (100 - band.top).toFixed(1) + '%');
    } else {
      delete this.root.dataset.mirrors;
      for (const p of ['--mirror-l', '--mirror-r', '--mirror-top', '--mirror-bottom']) {
        this.root.style.removeProperty(p);
      }
    }
  }
  /** Which camera is live. Read by nothing yet; see `setCameraMode`. */
  cockpitView = false;
  /**
   * The panel's own chrome, measured, with the flag band counted whether or
   * not it is out.
   *
   * Zero until the first layout, where `towerFit` falls back to its own
   * figure. See the read in `updateTower`.
   */
  private towerChromePx = 0;

  /** Height of the mirror band as a fraction of the viewport, 0 when none. */
  private mirrorFloor = 0;
  /** The same, in pixels, for `towerFit`. */
  private get mirrorFloorPx(): number {
    return this.mirrorFloor * this.tall;
  }

  /**
   * How big everything over the race is drawn. 1 is the size it was designed
   * at, on a screen 900 pixels tall; 0 follows the height of the screen.
   *
   * Never bigger than fits: the right-hand column needs 830 pixels before it
   * meets the map.
   */
  setScale(wanted: number): void {
    const tall = window.innerHeight;
    const room = Math.max(1, Math.min(tall / 830, window.innerWidth / 1180));
    const scale = wanted > 0 ? wanted : Math.min(1.5, tall / 900);
    this.scale = Math.min(room, wanted > 0 ? Math.max(0.8, scale) : Math.max(1, scale));
    this.root.style.setProperty('zoom', this.scale === 1 ? '' : String(this.scale));
  }

  private scale = 1;
  /** The height of the screen, in the HUD's own pixels. */
  private get tall(): number { return window.innerHeight / this.scale; }

  /**
   * The clean screen: a dial for the revs, a handful of cars, and the boxes about tyres,
   * damage and weather only while they have something to say. The full one shows all of it
   * all the time. Small and touched screens have a layout of their own and keep it.
   */
  setClean(on: boolean): void {
    this.clean = on;
    this.root.classList.toggle('is-clean', on);
  }
  private clean = false;
  /** The same limits as the block for `.is-clean` in the stylesheet. */
  private get cleanNow(): boolean {
    return this.clean && window.innerWidth > 900 && window.innerHeight > 470 && !this.root.classList.contains('is-touch');
  }
  /** The buttons come with the mouse, and go when it has been still for a while. */
  private mouseAt = -1e9;
  private readonly mouseMoved = (e: PointerEvent): void => { if (e.pointerType === 'mouse') this.mouseAt = performance.now(); };

  setVisible(v: boolean): void {
    this.root.style.display = v ? 'block' : 'none';
  }

  /** Shows or hides the controls overlay. */
  setHelpVisible(v: boolean, list: ControlList = KEYBOARD): void {
    if (v) {
      this.helpOverlay.innerHTML = '<div class="help-title">Controls</div><div class="help-grid">'
        + list.map(([key, does]) => `<span class="k">${key}</span><span>${does}</span>`).join('') + '</div>';
    }
    this.helpOverlay.classList.toggle('visible', v);
  }
}

// ===========================================================================
// Helpers
// ===========================================================================

/**
 * Writes text only when it changed.
 * Assigning identical textContent still marks the node dirty in some engines, and
 * this HUD touches ~60 nodes a frame.
 */
function setText(el: HTMLElement, value: string): void {
  if (el.textContent !== value) el.textContent = value;
}

function setClass(el: HTMLElement, value: string): void {
  if (el.className !== value) el.className = value;
}

function setStyle(el: HTMLElement, prop: string, value: string): void {
  // Direct assignment rather than setProperty: these are camelCase CSSOM names
  // ('display', 'width'), and setProperty expects hyphenated CSS names.
  const style = el.style as unknown as Record<string, string>;
  if (style[prop] !== value) style[prop] = value;
}

/**
 * What each sector pill says. `#` is replaced with the sector number.
 *
 * A green sector says only its own name — a HUD that shouts "S1 GREEN" three
 * times a lap at a driver trains them to stop reading it. A sector with
 * something in it says what.
 */
const SECTOR_PILL_TEXT: Record<FlagSignal, string> = {
  green: 'S#',
  yellow: 'S# YEL',
  'double-yellow': 'S# 2YEL',
  red: 'S# RED',
  vsc: 'S# VSC',
  'safety-car': 'S# SC',
  chequered: 'S#',
};

function wearClass(wear: number): string {
  return wear < 0.25 ? 'critical' : wear < 0.42 ? 'warn' : 'ok';
}

/** Recovery that is worth telling the driver about, watts. */
const CHARGING_W = 4000;
/** How long the brake balance stays up after a click, ms. */
const BIAS_SHOWN_MS = 1800;
/** How long the buttons stay after the mouse last moved, ms. */
const MOUSE_SHOWN_MS = 2500;
/** Cars in the running order of the clean screen. A session against the clock is about the whole board. */
const CLEAN_ROWS = { race: 6, timed: 10 } as const;

/** A tyre temperature, as the driver needs it. */
const TEMP_WORD: Record<TyreHeat, string> = { hot: 'Hot', cold: 'Cold', ideal: 'Good' };

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds - m * 60);
  return m + ':' + (s < 10 ? '0' + s : s);
}

/** Exposed for the standings screen. */
export { formatLapTime, formatGap, MS_TO_KPH };

/**
 * What the HUD tells the driver about a neutralisation.
 *
 * THE PROBLEM THIS SOLVES. The banner above already says SAFETY CAR or VIRTUAL
 * SAFETY CAR. That is the flag, and the flag is not the instruction. The
 * instruction is a number, and under a VSC it is a number no driver could
 * possibly infer from a speedometer: "drivers must stay above the minimum time
 * set by the FIA ECU at least once in each marshalling sector" — 2025 Sporting
 * Regulations Art. 56.5 / 2026 Section B Art. B5.12.2b, and identically for the
 * safety car in Art. 55.7 / B5.13.2b. A minimum SECTOR TIME. Under the safety
 * car there is a second, different number: the queue forms up "no more than ten
 * (10) car lengths apart" (Art. 55.7 / B5.13.2b), which is a distance to the
 * car in front. Two regimes, two obligations, and the HUD used to state
 * neither.
 *
 * So this reports, for whichever regime is in force, the obligation and the
 * driver's current standing against it — and says LIMITER ON while the game is
 * holding the car to it, exactly as the pit cue does, because a driver whose
 * throttle stops working is owed an explanation.
 *
 * Pure and exported so `probe:neutralplayer` can assert on the real text rather
 * than on a reimplementation of it.
 */
export function neutralisationCue(
  engine: RaceEngine, player: CarEntry,
): { text: string; cls: string } | null {
  const rc = engine.raceControl;
  if (rc.neutralisation === 'none' || player.retired || player.inPitLane) return null;

  // The one rule somebody seeing their first safety car has to know, said first.
  const limiter = player.appliedControls.speedLimitMs > 0
    ? 'NO OVERTAKING · LIMITER ON ' + Math.round(player.appliedControls.speedLimitMs * MS_TO_KPH) + ' KM/H'
    : 'LIFT';

  if (rc.neutralisation === 'formation') return { text: 'FORMATION LAP · KEEP YOUR PLACE AND WARM THE TYRES', cls: 'hud-neutral-cue cue-live' };
  if (rc.neutralisation === 'red-flag') return { text: limiter + ' · RESTART FROM THE GRID', cls: 'hud-neutral-cue cue-warn' };

  // A car told to unlap itself is under the opposite instruction and must not
  // be shown a delta it is required to ignore. Art. 55.14 / B5.13.4c.
  if (player.mustUnlap) {
    return {
      text: rc.lappedCarsWaved ? 'LAPPED CARS MAY OVERTAKE — PASS THE QUEUE' : 'GREEN LIGHT — PASS THE SAFETY CAR',
      cls: 'hud-neutral-cue cue-go',
    };
  }

  if (rc.neutralisation === 'safety-car') {
    // The gap, and the maximum. `queueAheadM` is to whatever is actually in
    // front in the queue, which for the leader is the safety car itself.
    const gap = player.perception.queueAheadM;
    const max = rc.maxQueueGapM;
    const gapText = gap >= 0 ? Math.round(gap) + 'm' : '—';
    const over = gap >= 0 && gap > max;
    return {
      text: limiter + ' · GAP ' + gapText + ' / MAX ' + Math.round(max) + 'm' +
        (over ? ' · CLOSE UP' : ''),
      cls: 'hud-neutral-cue ' + (over ? 'cue-warn' : 'cue-live'),
    };
  }

  // VSC: the minimum sector time, and how the sector in progress is going.
  const minimum = rc.minimumSectorTimeS;
  const sofar = player.deltaSectorTime;
  const behind = sofar >= minimum;
  return {
    text: limiter + ' · MIN SECTOR ' + minimum.toFixed(2) + 's · YOU ' + sofar.toFixed(2) + 's',
    cls: 'hud-neutral-cue ' + (behind || sofar < 0.4 ? 'cue-live' : 'cue-warn'),
  };
}
// ===========================================================================
// THE MIRRORS
// ===========================================================================

/**
 * The three cameras that have the car's own mirrors in shot.
 *
 * `bumper`, `chase`, `tv`, `drone` and `trackside` are outside the cockpit or
 * ahead of it and see no glass at all, so the HUD has the whole frame in those.
 */
export type MirrorView = 'driver' | 'cockpit' | 'onboard-t';

export interface PaneRect {
  /** Percentages of frame width and height, top-left origin. */
  x0: number; y0: number; x1: number; y1: number;
}

/**
 * WHERE THE MIRROR PANES LAND, per camera, as percentages of the frame.
 *
 * THE FAULT THIS FIXES. The mirrors were mounted 78.6 degrees out of roll from
 * the day they were written and were only just made to work. On the frame they
 * started working, the weather bug was lying across the left pane in the
 * driver's eye and the tyre panel across it in the cockpit — so on a landscape
 * phone the player could not see one of their own mirrors in either roll-hoop
 * view, and the fix that had just landed was invisible.
 *
 * A mirror is not decoration. It is the only way to see a car that is about to
 * be alongside, and it is therefore part of the frame the HUD must keep clear
 * in exactly the sense the racing surface is. The non-overlap guarantee used to
 * cover only the left notice rail; these rectangles extend it to the glass.
 *
 * MEASURED, NOT DESIGNED — AND AUTHORED, NOT GENERATED. Every number is the
 * envelope of `mirrorPaneCorners` projected through the real `CameraDirector`
 * on all eleven circuits, in both frame shapes (2.17:1 and 16:9), with the head
 * at rest AND turned to the stops — a driver looking through a corner swings
 * the outside pane most of the way to the frame edge, and a keep-out that
 * ignored that would be clear only on the straights.
 *
 * But the table is WRITTEN DOWN rather than computed at load. `probe:framing`
 * re-measures the geometry every run and fails if a pane escapes the rectangle
 * declared for it; a table derived from the thing it is checking would always
 * agree with it and would check nothing. The rectangle is a contract the layout
 * is built against, and it is supposed to be able to be wrong.
 *
 * IT HAS ALREADY CAUGHT ONE. These numbers were first written against a mirror
 * housing that was lofted widest 30mm in FRONT of the glass and narrowest at
 * it, which left the driver an aperture of 77x37mm. Rebuilt widest and flattest
 * at the glass, the pane went from 74x32mm to 150x46mm — 2.9x the reflective
 * area, and 150mm is the FIA's own minimum reflective width. The panes now read
 * 13 to 19.5 per cent of frame width in the driver's eye against 6 to 9.7
 * before, and the probe failed on fifteen escapes across four circuits until
 * this table was re-measured against the mesh that exists.
 *
 * A one-point margin is added to each measured edge, for the circuits and
 * chassis attitudes that are not in the twelve-sample sweep. The outboard edges
 * of the driver's and the cockpit's panes run off the frame entirely at full
 * head turn, so they are declared at the frame edge and the probe clamps to it.
 *
 * RE-DERIVED A THIRD TIME, 2026-08-03, AND THIS TIME AGAINST A CAMERA THAT
 * RIDES THE CAR (issues #49, #50). The two earlier versions of this table were
 * both authored against instruments that were wrong, and the record is worth
 * keeping because the numbers moved a long way each time:
 *
 *   - `probe:framing` read the rig after twenty frames, mid-transition from the
 *     chase camera's 39-degree lens. Issue #49. Settled, that is up to seven
 *     degrees of lens the table had never seen.
 *   - the probe placed its car at `track.elevationAt(car.s)` while every eye is
 *     placed relative to `bankedCarGroundY` — 20mm low on every circuit, which
 *     is three per cent of frame height by `CameraDirector`'s own note. Issue
 *     #71 corrected it.
 *   - and the camera itself did not ride the chassis. `CameraDirector` built
 *     one Euler with the half turn OUTERMOST, so the chassis pitch and roll were
 *     applied about axes that half turn had reversed and the camera rode the
 *     MIRROR IMAGE of the car: `2 x rigPitch` of disagreement, which is 22
 *     degrees at Monaco. See `CameraDirector.aimFromCar`. That is what made the
 *     panes swim: the cockpit's own left pane started anywhere between 63 and 85
 *     per cent of frame height depending on the gradient, and no rectangle can
 *     enclose a 22-point range without swallowing a third of the picture.
 *
 * With the camera bolted to the car the panes hardly move vertically: the
 * cockpit's left pane starts between 70.7 and 73.1 per cent on all eleven
 * circuits, and what is left of the spread is the HEAD TURN, which slides both
 * panes the same way across the frame and is the reason
 * the rectangles are wide rather than tall. Run `npm run probe:framing` and read
 * the MEASURED PANE ENVELOPE table at the end of it: these numbers are that
 * table plus a point, and nothing else.
 *
 * Widened once more on 2026-12-29, when the head turn at Interlagos, COTA and
 * Monaco carried the panes up to 4 points past the table. Edges only moved out.
 */
export const MIRROR_PANES: Readonly<Record<MirrorView, readonly PaneRect[]>> = {
  // The driver's own eye: nearest and largest, reaching the frame edge.
  driver: [
    { x0: 0, y0: 52.7, x1: 32.8, y1: 73.0 },
    { x0: 63.9, y0: 51.0, x1: 100, y1: 70.9 },
  ],
  // Just over the helmet.
  cockpit: [
    { x0: 5.0, y0: 69.3, x1: 33.8, y1: 83.6 },
    { x0: 65.5, y0: 68.5, x1: 94.8, y1: 83.5 },
  ],
  // The T-cam, on the airbox: it does not turn its head, so these hardly move.
  'onboard-t': [
    { x0: 19.0, y0: 71.8, x1: 34.3, y1: 79.9 },
    { x0: 65.7, y0: 71.8, x1: 81.0, y1: 79.9 },
  ],
};

/**
 * The corridor the HUD may use low in the frame, derived from the panes.
 *
 * ONE NUMBER EACH, and it is deliberately blunter than the rectangles it comes
 * from: above `top` the HUD has the whole width, and below it the HUD has
 * `left` to `right` and nothing outside them. A stylesheet cannot express "this
 * box may be in the bottom-left corner as long as it is not in that rectangle",
 * and a rule that cannot be expressed is a rule that gets broken by the next
 * media query. A corridor is one comparison per edge and it is conservative in
 * the safe direction.
 *
 * Derived rather than declared so the corridor cannot drift from the panes.
 */
export function mirrorBand(
  mode: string,
): { left: number; right: number; top: number } | null {
  const panes = MIRROR_PANES[mode as MirrorView] as readonly PaneRect[] | undefined;
  if (!panes) return null;
  let left = 0;
  let right = 100;
  let top = 100;
  for (const p of panes) {
    // Which side of the frame a pane is on decides which edge it pushes.
    if (p.x0 + p.x1 < 100) left = Math.max(left, p.x1);
    else right = Math.min(right, p.x0);
    top = Math.min(top, p.y0);
  }
  return { left, right, top };
}

/**
 * The panes as pixel boxes, for a harness that measures the real DOM.
 *
 * `shoot:panels` walks every HUD box against these and fails on any
 * intersection, which is the same treatment the notice rail already gets. The
 * conversion lives here rather than in the harness so the picture and the
 * assertion are reading one table.
 */
export function mirrorPaneBoxes(
  mode: string, w: number, h: number,
): { name: string; x: number; y: number; w: number; h: number }[] {
  const panes = MIRROR_PANES[mode as MirrorView] as readonly PaneRect[] | undefined;
  if (!panes) return [];
  return panes.map((p, i) => ({
    name: 'mirror[' + (p.x0 + p.x1 < 100 ? 'L' : 'R') + i + ']',
    x: (p.x0 / 100) * w,
    y: (p.y0 / 100) * h,
    w: ((p.x1 - p.x0) / 100) * w,
    h: ((p.y1 - p.y0) / 100) * h,
  }));
}

// ===========================================================================
// THE RUNNING ORDER
// ===========================================================================

/**
 * How many bulletins the noticeboard carries at once.
 *
 * Two. The board sits over the road, so a third card is a third of the picture
 * — and two is what race control ever has running in practice: an incident, and
 * the decision that follows it.
 */
const MAX_CONTROL_CARDS = 2;

/** How long a pop-up and a radio card stand before they leave, ms. */
const ALERT_LIFE_MS = 7200;
const RADIO_LIFE_MS = 8000;

/**
 * How many turns of an exchange the in-race card shows.
 *
 * FOUR NOW, AND THAT IS THE WHOLE POINT OF THE CARD BEING SQUARE. It was two,
 * because the card was a letterbox and two short turns was what fitted in it —
 * which meant the card could only ever show the end of an argument, and an
 * exchange whose opening is missing is not an exchange. A driver pushing back
 * and being overruled is four turns; the card is now shaped to carry four.
 */
const RADIO_TURNS_SHOWN = 4;

/**
 * The smallest the radio card may be squeezed to before it is evicted instead.
 *
 * A header, the rule, and two turns of two lines each at the desktop metrics:
 * 22 + 11 + 4 x 13 + 20 of padding is 105, so 104 is the floor and anything
 * under it is a plate with the words cut off, which is not worth the rail it
 * stands on. See `Hud.sizeRadioCard` — above this the card SHRINKS, below it
 * `fitRail` throws it away as it always did.
 */
const RADIO_CARD_MIN_PX = 104;

/**
 * Who each half of an exchange sounds like.
 *
 * The card tells the two apart by COLOUR — the driver in his team's colour, the
 * pit wall in white — and colour does not survive being spoken, so out loud
 * they are told apart by voice. `src/audio/cast.ts` says whose; this is the
 * only thing the HUD has to know about them.
 *
 * There is no typewriter tick constant here any more. The reveal is driven by
 * `RadioEvent.word`, which carries the characters that have actually been
 * said — see `Hud.typeExchange`.
 */
const SPEAKER_OF: Record<'driver' | 'wall', RadioSpeaker> = {
  driver: 'driver',
  wall: 'engineer',
};

/**
 * One turn of the card, as the radio wants it.
 *
 * Exported and pure so `probe:hudtext` can assert the WIRING rather than the
 * capability. `TeamRadio` supports unvoiced transmissions and `probe:radio`
 * measures that support; neither of them says anything about whether this file
 * actually asks for one. A one-line regression here — `voiced: true`, or the
 * flag dropped in a refactor — would give a player who turned their driver's
 * voice off that voice back, and pass both probes.
 */
export function radioTurnSpec(turn: RadioTurn, driverSpeaks = false): RadioTurnSpec {
  return {
    speaker: SPEAKER_OF[turn.who],
    text: turn.line,
    // Out loud only when a voice was chosen for them. See "Your driver's voice".
    voiced: turn.who !== 'driver' || driverSpeaks,
    said: turn.said,
  };
}

/** What the driver has to know this second, so it does not wait for the end of a sentence. */
const AT_ONCE: ReadonlySet<RadioMoment['kind']> = new Set(['safety-car', 'vsc', 'neutral-ending', 'retired']);
/** Between one card and the next one that was waiting. */
const CARD_BREATH_MS = 900;
/** As long as a call that is not urgent waits for the commentators. */
const POLITE_MS = 4500;
/** Before the same advice about stopping is worth saying again. */
const ADVICE_AGAIN_S = 45;
const SCRATCH_AGAIN_S = 25;
/** The same for stones on the tyres, for somebody who keeps finding the gravel. */
const DIRTY_AGAIN_S = 100;
/** About the teammate there is one sentence, and it names no part of the car. */
const MATE_AGAIN_S = 200;
/** Which of the calls that are waiting goes first, and which is dropped last. */
const RANK: Readonly<Record<AlertTone, number>> = { info: 0, go: 1, warn: 1, urgent: 2 };

/** A line with the player's place in it is dropped when the place changes before it can be said. */
function placeHolds(player: CarEntry, ex: readonly RadioTurn[]): () => boolean {
  const place = player.position;
  if (player.finished || !ex.some((t) => new RegExp(`\\bP${place}\\b`).test(t.line))) return () => true;
  return () => player.position === place;
}

/** What the wall says about the plan and the others. It is only talk, so it goes when the driver has a stop to make. */
const TALK: ReadonlySet<TeamNote['kind']> = new Set<TeamNote['kind']>([
  'rival-in', 'rival-out', 'stop-in', 'net', 'pace', 'mate', 'team-points', 'replan',
]);

/** Whether something from the wall is still so when there is room to say it. */
function noteHolds(n: TeamNote, engine: RaceEngine, player: CarEntry, ex: readonly RadioTurn[]): () => boolean {
  // The place can have changed again since the wall saw it change.
  if (n.kind === 'position') return () => player.position === n.position;
  const place = placeHolds(player, ex);
  if (!TALK.has(n.kind)) return place;
  const mate = n.kind === 'mate' ? engine.cars.find((c) => c !== player && c.team === player.team) : undefined;
  return () => place() && !player.inPitLane && (!player.pitRequested || (n.kind === 'rival-in' && n.teammate))
    && (n.kind !== 'mate' || mate?.position === n.position);
}

/**
 * The rail's top fade, in pixels.
 *
 * `.hud-notices` masks its first 28 pixels to transparent so that a stack too
 * tall for its band reads as "there is more above this" instead of as a card
 * sheared off by an invisible edge. Anything allocated into it is read three
 * quarters of, so it is not room and nothing may be sized into it.
 */
const RAIL_MASK_PX = 28;

/**
 * How much of an upright phone, from the bottom, is the road, the car and the
 * thumbs. The running order and the two panels beside it stop above that.
 */
const PHONE_ROAD_SHARE = 0.72;

/**
 * Slack subtracted from the rail's band before it is divided into cards.
 *
 * The gaps between the rail's children plus the top of the mask.
 */
const RAIL_GAPS_PX = RAIL_MASK_PX + 8;

/**
 * The shortest a pop-up is ever laid out at, in pixels.
 *
 * Measured off the compact form: on a landscape phone the card is a name and
 * two clamped lines with no portrait, and it comes out at 55. Anything shorter
 * than this is not a card that fits, it is a card that is about to be clipped.
 */
const MIN_CARD_PX = 58;

/**
 * Rows the running order keeps while a stop is being chosen.
 *
 * The pit sheet is a decision with a deadline measured in corners and it lives
 * in the same column as the tower. Eight rows is the leader, the fight and the
 * player, which is what a driver deciding on a tyre actually needs to see.
 */
const PIT_OPEN_ROWS = 8;

/** Whether the player has asked the system for less movement. */
function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function'
    && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ===========================================================================
// THE ANSWER
// ===========================================================================

/**
 * A question the driver can answer, in the only terms the HUD understands.
 *
 * DELIBERATELY IGNORANT. There is no tyre, no compound decision and no strategy
 * in this shape — an id, some words, two labels, a clock and a function that
 * takes a boolean. The HUD draws it and hands back yes or no; what that means
 * is entirely the business of whoever supplied it.
 *
 * That is what makes the affordance general rather than a pit-stop feature with
 * buttons on it. `engine.pitWall` is the first source; the stewards' cede-the-
 * position remedy is the obvious second, and adding it means writing one more
 * branch in `radioQuestion` and nothing at all in the card.
 */
export interface RadioQuestion {
  /** The owning system's own id. Answering a stale one must be safe. */
  id: number;
  /** What the wall said, before the question. */
  message: string;
  /** Why, in one line. */
  reason: string;
  /** The question itself. */
  ask: string;
  yesLabel: string;
  noLabel: string;
  /** Named in the reply, when the answer involves one. */
  compound: string;
  /** The other car it is about, if it is about one. */
  about?: OfferAbout;
  /** Seconds left on the offer. */
  expiresInS: number;
  /** The offer's full window, so the clock can be drawn as a fraction. */
  windowS: number;
  /** Answers it. The return value is the truth; the button press is not. */
  answer(yes: boolean): 'yes' | 'no' | 'lapsed';
}

/**
 * The question currently outstanding, from whichever system has one.
 *
 * The whole of the coupling between the HUD's answer affordance and the
 * simulation, in one function. Pure of the DOM, so a probe can assert that a
 * pit wall with a question outstanding produces a question with the same id.
 */
export function radioQuestion(engine: RaceEngine): RadioQuestion | null {
  const wall = engine.pitWall;
  if (!wall || !wall.awaitingAnswer) return null;
  const call = wall.pending;
  if (!call || call.question === null) return null;
  const compound = call.compound ? getCompound(call.compound).name : '';
  return {
    id: call.id,
    message: call.message,
    reason: call.reason,
    ask: call.question,
    // The labels say what will HAPPEN, not "yes" and "no": a driver reading a
    // card in peripheral vision at 300km/h should not have to reconstruct which
    // way round the question was phrased.
    yesLabel: call.action === 'box' ? 'BOX' : 'STAY OUT',
    noLabel: call.action === 'box' ? 'STAY OUT' : 'BOX',
    compound,
    about: call.about,
    expiresInS: call.expiresInS,
    windowS: PIT_OFFER_WINDOW_S,
    // Routed through the engine rather than straight to the wall so the answer
    // and the reply land on the same log the question came from. See
    // `RaceEngine.answerPitWall`.
    answer: (yes: boolean) => engine.answerPitWall(call.id, yes),
  };
}

/**
 * The offer window, for drawing the clock as a fraction of itself.
 *
 * Duplicated from `PitWall.OFFER_WINDOW_S` rather than exported from it,
 * because it is used here only to scale a bar: being a couple of seconds out
 * makes the drain very slightly wrong and nothing else. Exporting a strategy
 * constant so a progress bar can divide by it would be the worse trade.
 */
const PIT_OFFER_WINDOW_S = 55;

/**
 * Where the incident that caused a neutralisation is.
 *
 * The driver asks "what is it?" and the honest answer names a place. Race
 * control's own log is where that lives — the yellow was raised with the corner
 * in it — so this reads the most recent bulletin backwards rather than
 * inventing a location the simulation does not have.
 */
function incidentPlace(engine: RaceEngine): string {
  const msgs = engine.raceControl.messages;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const where = msgs[i].notice?.where;
    if (where) return where.toLowerCase();
  }
  return 'the far side of the circuit';
}

/**
 * Takes a card out of its entry state on the frame after next.
 *
 * A transition needs a start state that has been through a style resolution,
 * so the class cannot come off in the same frame it went on. Two frames is the
 * cheap, reliable way to get one; a forced reflow would also work and would
 * cost a layout in the middle of a race.
 */
function enterNextFrame(card: HTMLElement): void {
  // Called by name, not through a local alias. `const raf = requestAnimationFrame`
  // then `raf(fn)` invokes it with an undefined receiver, which browsers reject
  // with "Illegal invocation" — and the throw takes the whole HUD update with
  // it, so the card is left in its entry state and never appears at all. That
  // is precisely what the first sweep photographed: no pop-ups, anywhere.
  if (typeof requestAnimationFrame !== 'function') { card.classList.remove('entering'); return; }
  requestAnimationFrame(() => requestAnimationFrame(() => card.classList.remove('entering')));
}

/**
 * What the rail below the running order keeps for itself, in pixels.
 *
 * THIS IS A FLOOR AND IT USED TO BE A WORST CASE, and that difference is
 * issue #17. The rail's tallest possible content is a full-size radio plate
 * (198px) with two live cues under it, and `towerFit` reserved room for all of
 * it on every frame of every session — so a tower on a 1280x800 laptop was
 * sized against 366 pixels of cards that are on screen for a few seconds of a
 * race and absent for the rest of it. Under the mirror cameras, where the
 * whole left column already lifts by up to a third of the viewport, that
 * permanent reservation is what took the running order down to FOUR ROWS.
 *
 * The floor is what the rail needs to keep working, not what it needs to look
 * its best: `RADIO_CARD_MIN_PX` is the size `sizeRadioCard` shrinks the plate
 * to before `fitRail` throws it away instead, `RAIL_MASK_PX` is the fade at
 * the top of the band that nothing may be laid out into, and 8 is the gap the
 * tower leaves under itself. Everything above that floor the rail borrows from
 * the running order when it has something to say, and hands back when it does
 * not — which is what `sizeRadioCard` and `fitRail` were built to do.
 */
export const TOWER_RAIL_FLOOR_PX = RADIO_CARD_MIN_PX + RAIL_MASK_PX + 8;

/**
 * The same floor, for a viewport that does not draw a radio card at all.
 *
 * A landscape phone has an 82-pixel band and `sizeRadioCard` declines the plate
 * there, so reserving a plate's worth of room for one costs that screen five
 * rows of running order for nothing. What it does still have to carry is a
 * live cue — an instruction, where the card is atmosphere — and the mask.
 *
 * Exported so `probe:tower` measures the panel against the same floor the
 * panel is laid out against, rather than against a second copy of it.
 */
export function towerRailFloorPx(h: number, w = 0, floorPx = 0): number {
  if (h <= 470) return RAIL_MASK_PX + LIVE_CUE_PX;
  // THE PORTRAIT CARD CANNOT BE SQUEEZED. Everywhere else `sizeRadioCard`
  // shrinks the plate to `RADIO_CARD_MIN_PX` before `fitRail` evicts it, and
  // that squeeze is the floor; in portrait the stylesheet asks for no fixed
  // plate, so the card is as tall as its content — 214px, measured — and a
  // rail budgeted at the squeezed size loses the whole feature. With the
  // mirrors in shot the band is short enough that the card is parked anyway
  // and the binding constraint is the gap readout below the rail, so the
  // ordinary floor stands there.
  if (w > 0 && w <= 620 && h > w && floorPx === 0) {
    return PORTRAIT_CARD_PX + RAIL_MASK_PX + 8;
  }
  return TOWER_RAIL_FLOOR_PX;
}

/**
 * The radio card's height in portrait, where it cannot be squeezed.
 *
 * Measured off the laid-out card by `shoot:panels` (`"box":[10,389,232,214]`).
 * See the note in `towerFit`.
 */
const PORTRAIT_CARD_PX = 214;

/**
 * One live cue — the neutralisation line or the pit line — in pixels.
 *
 * What a rail too short for a radio card still has to carry, because a cue is
 * an instruction and the card is atmosphere. The NEUTRALISATION cue rather
 * than the pit cue — 45 pixels against 30, the two numbers `sizeRadioCard`
 * already cites — because a safety car is exactly when a short rail is asked
 * to carry one: at 30 the cue was clipped out of the band by 3 to 6 pixels on
 * a landscape phone, which `shoot:panels` reported and which is how this
 * number was found.
 */
const LIVE_CUE_PX = 45;

/**
 * The flag band's own height, including the margin under it.
 *
 * Added to the measured chrome on the frames the band is NOT out, because the
 * row count has to survive the frame it comes out on: a safety car is the
 * moment a driver most needs the running order and the worst moment for it to
 * be standing on the radio. Measured by `probe:tower` — a desktop panel goes
 * from 109 to 148 pixels of chrome when the band appears, a compact one from
 * 55 to 86.
 */
function flagBandPx(compact: boolean): number {
  return compact ? 31 : 39;
}

/**
 * A bound on the row count, against a viewport nobody has thought about.
 *
 * Not a design decision: the field is the cap and `updateTower` applies it.
 * Twenty-six is every seat in Formula 1 plus a full Formula 2 top-up, which is
 * the largest grid `probe:fieldsize` builds.
 */
const MAX_TOWER_ROWS = 26;

/**
 * THE ROW SCALE, AND THE ONE NUMBER THE REFERENCE ACTUALLY FIXES.
 *
 * Measured off `reference/target/68.png` — the copy target — with the panel's
 * own edges found by the luma step at x=102 and x=481, so W = 379px, and the
 * row pitch found from the text bands of rows 1, 2 and 3 at y=243, 306 and
 * 373, so pitch = 65px:
 *
 *     row pitch / panel width = 65 / 379 = 0.171
 *
 * The same ratio holds on the in-situ frames, which is what makes it a ratio
 * rather than a coincidence: `73.png` has a 95px-wide board on a 16px pitch
 * (0.168) and `74.png` a 165px board on a 16px pitch.
 *
 * OURS MEASURED 20 / 300 = 0.067, i.e. two and a half times too tight, and
 * this is the single biggest difference between our board and the
 * reference's. It is also the one that cannot be fully paid for: 20 rows at
 * 0.171 of a 212px panel is 725 pixels of running order, and a 900px viewport
 * that must also carry a notice rail has about 580. See the PR — this is the
 * headline entry under "could not reproduce".
 *
 * So the row is ELASTIC between a floor and a ceiling instead of being a
 * constant. The floor is what the row used to be, so no viewport loses a car
 * it had before; the ceiling is what the panel can spend a whole empty rail
 * on without the type breaking down. `towerRowPx` divides the budget by the
 * cars actually drawn and lands somewhere between them.
 */
// 15 for a field of twenty-two on a laptop, where the leader used to be off the top of the
// board. Twenty cars get 17, and the type stays at 12px in both.
const TOWER_ROW_MIN_PX = { compact: 17, full: 15 };
/** A row is no lower than this while the whole field still fits. */
const TOWER_ROW_WANT_PX = 17;
const TOWER_ROW_MAX_PX = { compact: 22, full: 30 };

/**
 * How many rows the tower shows, and whether they are the single-line kind.
 *
 * Bounded at both ends and on purpose. The floor stops a short viewport
 * showing two cars, which answers nothing. The ceiling is a sanity bound and
 * nothing more — the real cap is the size of the field, which `updateTower`
 * applies, because a running order that stops before the last car is the
 * reported fault.
 *
 * `budgetPx` comes back with the count because the count is computed by
 * dividing it: the caller needs the remainder to decide how tall a row can
 * be, and re-deriving the budget on the other side of the call is how two
 * numbers that must agree stop agreeing.
 *
 * Pure, and exported, so `probe:hudtext` can assert the landscape-phone case —
 * this repo has a history of HUD panels running off the bottom of a 390px
 * screen — without standing up a browser to measure it.
 */
export function towerFit(
  w: number, h: number, floorPx = 0, chromePx = 0, sheetOpen = false, footPx = 0,
): { rows: number; compact: boolean; budgetPx: number; rowPx: number } {
  // Written the same way round as the media query that shrinks the row —
  // `@media (max-width: 900px), (max-height: 470px)`. If these two ever
  // disagree the panel is measured for one row height and drawn at another,
  // which is exactly how a tower ends up hanging off the bottom of a phone.
  const compact = w <= 900 || h <= 470;
  // THE COUNT IS COMPUTED AT THE ROW'S FLOOR, ALWAYS, and the elastic height
  // is applied afterwards out of whatever is left over. Doing it the other way
  // round — pick a handsome row height, then see how many fit — is how "make
  // the board look like the reference" turns into #17 all over again, because
  // the first thing a taller row buys is fewer cars. Every viewport keeps at
  // least the row count it had before this work; the scale is spent on the
  // slack and on nothing else.
  const rowH = compact ? TOWER_ROW_MIN_PX.compact : TOWER_ROW_MIN_PX.full;
  // What is NOT available to the rows: the panel's own top offset (10), its
  // header block, flag band, column rule and fastest-lap strip, and the rail's
  // floor beneath the panel. There is no longer a break under a pinned leader
  // to reserve for — see `towerWindow`, where the pin went with the hole it
  // used to sit above.
  //
  // THE CHROME IS MEASURED WITH THE FLAG BAND OUT — 148 on a desktop and 86
  // compact, read off the laid-out panel by `probe:tower`, against 109 and 55
  // with the band away. A budget written for the quiet frame is a budget that
  // overruns on the one frame the driver most needs this panel: a safety car
  // raises the band by 39 pixels and every row below it moves down.
  //
  // IT CAME DOWN BY TWO HUNDRED AND TWENTY SEVEN PIXELS, and every one of them
  // is a car on the board. The rail's share used to be its WORST CASE — a
  // full-size radio plate and two live cues, 366px — held in reserve on every
  // frame whether or not anybody was transmitting. Measured on today's build
  // at 1280x800: fifteen rows of twenty in the chase camera with 242px of
  // empty rail under the panel, and FOUR rows in the driver's eye with 221px
  // empty. That is the reported fault, in pixels:
  //
  //   "why can I only see like 4 cars on the leaderboard, where is everyone
  //    and all the cars?"
  //
  // See `TOWER_RAIL_FLOOR_PX` for why a floor is the honest reservation and a
  // worst case is not.
  // THE LARGER OF THE TWO, and the asymmetry is deliberate. The measured
  // figure arrives a frame late — it is read on the frame the shape changed
  // and used on the next one — so trusting it below the modelled value lets a
  // row in that the next frame has no room for, and the thing under this panel
  // is the radio. Above the modelled value it is strictly better information:
  // a wider viewport with taller rows really does have more chrome than the
  // constant knows about.
  //
  // 130 RATHER THAN 148 SINCE #76, AND IT IS A MEASUREMENT. The column-header
  // row — `P · DRIVER · BEST · GAP` — is gone, because no board in the
  // reference set has one; the panel's own vertical padding went with it. The
  // banded desktop panel now measures 125px of chrome (`probe:tower`: an
  // 11-row driver's-eye tower 10–355 with 220px of rows in it), and a model
  // 23px above the truth is a row of the field held back on every camera that
  // is short of room. 130 keeps the model just above the measurement, which is
  // the asymmetry this comment is about. The compact figure was re-measured on
  // the same run and is unchanged at 83 against a model of 86.
  // On a touchscreen phone the strip for the fastest lap is left out: 86 less 23.
  const chrome = Math.max(chromePx, footPx > 0 ? 63 : compact ? 86 : 130);
  // THE RAIL DOES NOT REACH THE BOTTOM OF THE SCREEN, and forgetting that is
  // how a taller running order lands on the radio card. `.hud-notices` stops
  // 86 pixels above the foot on a desktop, 196 in portrait and 80 on a
  // landscape phone, because the car state and the tyre panel are under it —
  // and under a mirror camera the whole band lifts again by the height of the
  // glass, which the stylesheet writes as `bottom: calc(86px + var(--floor))`.
  // Additive, exactly as the CSS adds them.
  //
  // DERIVED HERE RATHER THAN MEASURED, and that is a correction rather than a
  // preference. Reading `.hud-notices` off the document gives the same numbers
  // and gives them a frame late, because the tower is laid out before the rail
  // it is being budgeted against. One stale frame in a game at 60fps is
  // invisible; in `shoot:panels`, which paints once per scene, it sized a
  // twenty-row tower against the chase camera's rail and then drew it under a
  // mirror band — 19 rail failures, every one of them in portrait with the
  // glass in shot. The conditions below are written the same way round as the
  // media queries that set the values.
  //
  // FIVE numbers now, because the stylesheet has five rules: 150 in portrait
  // with the mirrors in shot and 196 without, 6 on a landscape phone with them
  // (everything under the rail has already lifted by the band, so the rail
  // reaches the bottom of what is left), 94 on the same phone without them, and
  // 86 everywhere else.
  //
  // TWO OF THE FIVE MOVED WITH THE KEEP-OUT RE-DERIVATION (#49/#31), and both
  // moves are corrections rather than tuning:
  //
  //  - portrait under a mirror camera was 196, which was the top of the
  //    conditions strip. The strip stands down there now — the driver's band
  //    went from 31.5 to 35 per cent of frame height and the T-cam's from 18.5
  //    to 23.5, and the rail could no longer carry a neutralisation cue in what
  //    was left — so the rail's foot is the top of the tyre panel instead.
  //  - a landscape phone without mirrors was 80, and the tyre panel's top edge
  //    on that screen is 92: the panel is 86 tall and sits 6 up. Those twelve
  //    pixels are the whole of `phone/clear: overlap .hud-pit-cue x
  //    .hud-carstate by 138x12px`, which `shoot:panels` had been reporting for
  //    long enough that PROJECT.md carried it as unowned. The rail's foot is 94
  //    now, and the running order pays one row of twenty for it.
  const portrait = w <= 620 && h > w;
  // On a wide screen the rail comes down to the glass itself when there is any.
  // From the driver's own eye a portrait phone's does too: the glass is half way
  // up that frame and there is nothing under it to clear.
  // Not while a pit sheet is up: that is 250px the rail needs back.
  const railBase = portrait ? (floorPx > h * 0.4 && !sheetOpen ? 8 : floorPx > 0 ? 150 : 196)
    : h <= 470 ? (floorPx > 0 ? 6 : 94) : floorPx > 0 && w > 900 && !sheetOpen ? 8 : 86;
  // On a touchscreen phone nothing hangs under the running order but what is drawn
  // there, and `Hud.phoneFootPx` knows how much that is: the messages have the sky.
  const takenBelow = footPx > 0 ? footPx : floorPx + railBase;
  // The radio plate is the whole of the rail's floor, and there are viewports
  // where the stylesheet does not draw one: a landscape phone has an 82-pixel
  // band and `sizeRadioCard` declines it there. Reserving a plate's worth of
  // room for a plate that will never be raised costs that phone five rows.
  const reserved = 10 + chrome + (footPx > 0 ? 0 : towerRailFloorPx(h, w, floorPx));
  const budgetPx = Math.max(0, h - takenBelow - reserved);
  const fits = Math.floor(budgetPx / rowH);
  // THE FLOOR IS THE MIRRORS. In the three cameras that have the car's own
  // glass in shot the bottom of the frame is not the HUD's to use — see
  // `MIRROR_PANES` — so the whole left column lifts by the height of the band
  // and the running order is what pays for it. Four rows is the floor there
  // rather than six: a tower that keeps six rows on a landscape phone standing
  // on a 119-pixel mirror band leaves the notice rail forty pixels, and forty
  // pixels is not a rail. The other sixteen cars can wait for a straight; the
  // car about to be alongside cannot.
  // Three from inside the helmet on a phone, where the glass is half way up.
  const min = footPx > 0 || (compact && floorPx > h * 0.4) ? 3 : floorPx > 0 ? 4 : compact ? 4 : 6;
  // THE CEILING IS NOT A DESIGN DECISION ANY MORE. It was twenty on a desktop
  // and twelve on a phone, and twelve is what a portrait phone drew — half the
  // field, with 430 pixels of unused rail beneath it, measured. The size of
  // the field is the only cap the panel should have, and `updateTower` applies
  // it (`Math.min(standings.length, capped)`); what is left here is a bound
  // against absurdity, because a row count that grows without limit on a very
  // tall viewport is a panel nobody has thought about.
  return {
    rows: Math.max(min, Math.min(fits, MAX_TOWER_ROWS)),
    compact,
    budgetPx,
    rowPx: rowH,
  };
}

/**
 * How tall a row may be, given the budget and the cars that have to go in it.
 *
 * The whole of the elastic scale, as one pure function, so `probe:tower` can
 * drive the rule rather than a copy of it and so nothing in the stylesheet has
 * to know the arithmetic.
 *
 * Floored at what the row used to be — a viewport that was full before is
 * still full and has lost nobody — and capped at `TOWER_ROW_MAX_PX`, which is
 * the point past which growing the row stops being a copy of the reference and
 * starts being a different graphic. Between the two it takes every pixel the
 * rail is not using, because on a 1400x900 desktop with twenty cars there were
 * 155 of them and the reference says the board is nearly twice as tall as it
 * looks with them left empty.
 */
export function towerRowPx(
  budgetPx: number, shown: number, compact: boolean,
): number {
  const least = compact ? TOWER_ROW_MIN_PX.compact : TOWER_ROW_MIN_PX.full;
  const max = compact ? TOWER_ROW_MAX_PX.compact : TOWER_ROW_MAX_PX.full;
  if (shown <= 0) return least;
  const min = Math.max(least, Math.min(TOWER_ROW_WANT_PX, Math.floor(budgetPx / shown)));
  const grow = budgetPx - TOWER_GROWTH_RESERVE_PX;
  return Math.max(min, Math.min(max, Math.floor(grow / shown)));
}

/**
 * WHAT THE ROW MAY NOT GROW INTO — measured, by breaking it.
 *
 * THE COUNT AND THE SCALE DO NOT RESERVE THE SAME THING, and that asymmetry is
 * the whole of this constant. `towerFit` budgets the row COUNT against
 * `TOWER_RAIL_FLOOR_PX` — 140px, the radio card squeezed to its minimum plus
 * the rail's mask — deliberately, because reserving the rail's worst case
 * instead is issue #17 in one line: it costs nine to fifteen cars on the
 * board. That is the right trade for a car.
 *
 * It is NOT the right trade for a pixel of row height, and the difference
 * showed up the moment the row stopped being a constant. `shoot:panels` on the
 * first elastic build:
 *
 *     desktop/radio: the radio card is not on screen in a 171px band
 *
 * — one new rail failure against the nine pre-existing ones. The safety-car
 * rail is a neutralisation cue (`LIVE_CUE_PX`, 45), a pit cue (30), the gaps
 * between them (16) and the card at `RADIO_CARD_MIN_PX` (104): 195 of content
 * plus the 28px mask is 223, against a floor that reserved 140. The old fixed
 * 20px row left 251px of slack and never noticed; the elastic row spent it.
 *
 * So the SCALE reserves the difference — the rail's worst case less the floor
 * the count already holds — and the COUNT is untouched. A car on the board
 * still beats a pixel of leading; a pixel of leading does not beat the radio.
 */
const TOWER_GROWTH_RESERVE_PX =
  LIVE_CUE_PX + 30 + 16 + RADIO_CARD_MIN_PX + RAIL_MASK_PX - TOWER_RAIL_FLOOR_PX;

/**
 * The word beside the mark in the tower's header.
 *
 * `reference/target/68.png` reads `F1 RACE`; `69.png` reads `F1 DAY 1`;
 * `74.png` and `75.png` read `F1 Q2` and `F1 Q1`. So: the session, in one
 * short word, in capitals — never the circuit, which is what stood here
 * before and which is named on the map panel two feet away.
 *
 * `config.name` is the authored label (`FP1`, `Q2`, `Grand Prix`) and is used
 * where it is already short enough. A race is `RACE` rather than
 * `GRAND PRIX`, because that is the reference's word and because the header
 * has one line for it.
 *
 * Pure and exported so `probe:tower` can assert the header against the
 * session rather than against a copy of this rule.
 */
export function sessionWord(config: {
  kind: string; name: string; qualifyingPhase?: 1 | 2 | 3; advancing?: number;
}): string {
  if (config.kind === 'race') return 'RACE';
  if (config.kind === 'qualifying') {
    // F2 and F3 have one session, which is phase 1 of nothing.
    return config.qualifyingPhase && !isOnlySession(config) ? 'Q' + config.qualifyingPhase : 'QUALIFYING';
  }
  return (config.name || 'PRACTICE').toUpperCase();
}

/**
 * Which cars the tower draws, when it cannot draw all of them.
 *
 * THE BOARD DOES NOT SKIP. That is the whole rule now, and it is the user's:
 *
 *   "also the leader board has 1st place and then 7-20th why not how the whole
 *    fucking leaderboard bro"
 *
 * What they were looking at was this function's previous answer. It dropped
 * retired cars out of the middle of the order and then pinned the leader on
 * top of a window that had scrolled off them, so a board could read P1, a
 * dashed rule, and then P7 to P20 — five cars gone from between two rows that
 * are drawn touching. Both halves were defensible in isolation and both are
 * gone: a running order that silently omits positions is not a running order,
 * it is a list of cars that happen to be interesting, and no broadcast board
 * has ever done it. Issue #76 is the reference and the reference is
 * contiguous.
 *
 * So: every car, in order, whenever they fit — which after the `towerFit`
 * work is every viewport except a landscape phone with the mirrors in shot.
 * When they do not fit, a CONTIGUOUS run that contains the player, sitting two
 * thirds of the way down it so most of what they can see is road they might
 * make up. Retirements inside that run keep their rows, because taking them
 * out is what put the hole in the order.
 *
 * `pinLeader` is retained in the return so callers do not have to change, and
 * it is now always false: there is nothing to pin a leader above, because the
 * leader is either on the board or the board is a slice that does not claim
 * to start at the front.
 *
 * Pure and exported so `probe:hudtext` can put a player at the back of a field
 * of wrecks and assert what they are shown.
 */
export function towerWindow(
  standings: readonly { retired: boolean }[], shown: number, playerIdx: number,
): { rows: number[]; pinLeader: boolean } {
  const n = standings.length;
  if (shown >= n) {
    return { rows: Array.from({ length: n }, (_, i) => i), pinLeader: false };
  }
  if (shown <= 0) return { rows: [], pinLeader: false };

  const at = Math.max(0, playerIdx);
  // The player two thirds down, so most of the window is the road ahead, and
  // clamped into the order at both ends so the run is always `shown` long.
  const behind = Math.max(1, Math.round(shown / 3));
  const from = Math.max(0, Math.min(at - (shown - behind), n - shown));
  return {
    rows: Array.from({ length: shown }, (_, i) => from + i),
    pinLeader: false,
  };
}

/**
 * One row of the running order, as text.
 *
 * Pure and exported for the same reason `neutralisationCue` is: a probe that
 * re-derives what the gap column ought to say is a probe that agrees with
 * itself and with nothing else.
 *
 * The gap column is the only subtle one. A car a lap or more down is reported
 * as such, the way a broadcast tower does it — showing it as `+3.114` is not a
 * rounding difference, it says the car is three seconds off the one ahead when
 * it is a whole lap off, and it turned the bottom half of the tower into a
 * close battle that was not happening. Outside a race there are no intervals
 * worth the name, so the column becomes the deficit to the quickest lap set.
 */
export function standingsCells(
  engine: RaceEngine, car: CarEntry, ahead: CarEntry | null, leader: CarEntry,
): {
  pos: string; code: string; first: string; surname: string; team: string;
  tyre: string; gap: string; best: string; lastLap: string;
} {
  // THE RULE COMES FROM `liveGapCell` AND IS NOT REIMPLEMENTED HERE. It carries
  // the distinction between a race and a Lap Time Classified Session — there is
  // no leader in qualifying, only a fastest lap and everybody's deficit to it —
  // and it cites the articles for both. The tower had its own copy of that
  // arithmetic and the two disagreed, which is how `LEADER` came to be printed
  // during a qualifying session.
  //
  // What is left here is PRESENTATION, and it is one word: `Out`, because the
  // row is already dimmed and already at the foot of the order and three
  // capitals of jargon on top of that is the panel saying the same thing three
  // times. It used to be two — the leader's cell was relabelled `Interval` on
  // the reasoning that a word among figures reads as a column heading — and
  // issue #76's reference board prints `Leader` there, so that is what prints
  // there.
  const ruled = liveGapCell(car, ahead, leader, engine.config.kind === 'race');
  // `Out`, because the row is already dimmed and already at the foot of the
  // order, and three capitals of jargon on top of that is the panel saying the
  // same thing three times. `LEADER` is NOT relabelled any more — it used to
  // be printed as `Interval`, a column heading standing in a row of figures,
  // and issue #76's reference board says `Leader` in the leader's own row.
  // Standing on the grid nobody leads and nobody is behind by any time yet.
  // In the pits, and its interval means nothing until it is out again.
  const gap = engine.config.kind === 'race' && !engine.started ? '—'
    : engine.config.kind === 'race' && car.inPitLane && !car.retired && !car.disqualified && !car.finished ? 'IN PIT'
    : ruled === 'DNF' || ruled === 'OUT' ? 'Out' : ruled;

  return {
    pos: String(car.position),
    code: car.driver.code.toUpperCase(),
    first: car.driver.firstName,
    surname: car.driver.lastName.toUpperCase(),
    team: car.team.name,
    tyre: getCompound(car.compound).code,
    gap,
    best: car.bestLapTime > 0 ? formatLapTime(car.bestLapTime) : '—',
    lastLap: car.lastLapTime > 0 ? formatLapTime(car.lastLapTime) : '—',
  };
}

/**
 * Which status badges a car is carrying, as a class suffix.
 *
 * Three facts the running order has always known and never shown: who holds the
 * fastest lap, who has something to serve, and who has finished. Returned as a
 * string of classes rather than as booleans so the row can diff the whole
 * column in one compare — twenty rows times sixty frames is not a place to
 * touch three elements each.
 *
 * Pure and exported so `probe:hudtext` can assert what the panel claims about a
 * car against what the engine says about it.
 */
export function statusBadges(car: CarEntry, sessionBest: number): string {
  let out = '';
  if (sessionBest > 0 && car.bestLapTime === sessionBest) out += ' has-fast';
  // `P`, at the right-hand edge beside the compound, exactly as the 2024 and
  // 2025 qualifying boards in `reference/target/69.png` mark the eleven cars
  // sitting in their garages. It is the one fact about a row that explains why
  // the figure beside it is not moving, and the board had no way of saying it.
  if (car.inPitLane && !car.retired) out += ' has-pit';
  // Anything not yet served, and any time already added to the race result. A
  // five-second penalty is served at the stop and is a fact about the classified
  // order from the moment it is issued.
  if (car.penaltySeconds > 0 || car.penalties.some((p) => !p.served)) out += ' has-pen';
  if (car.finished) out += ' has-fin';
  return out;
}

/**
 * What the flag band says, and what colour it is.
 *
 * PRECEDENCE IS THE WHOLE OF THIS FUNCTION. Several of these can be true at
 * once — a car can be disqualified under a safety car while a yellow is out in
 * the sector it is in — and a band that showed the wrong one would be worse
 * than no band. The order is: what has happened to YOU, then what has happened
 * to the session, then what is round the next corner. A driver who has been
 * disqualified does not need to be told about a yellow.
 *
 * The second line names the cause, because a driver shown a yellow wants to
 * know what is round the corner and `YELLOW FLAG` on its own does not say.
 *
 * Pure and exported so a probe can assert the band against the race control it
 * is reading, rather than against a reimplementation of it.
 */
export function flagBandState(
  engine: RaceEngine, player: CarEntry,
): { label: string; cause: string; tone: string } | null {
  const rc = engine.raceControl;

  if (player.disqualified) {
    return { label: 'DISQUALIFIED', cause: 'BLACK FLAG', tone: 'black' };
  }
  const pen = player.penalties[player.penalties.length - 1];
  if (pen && !pen.served && pen.kind === 'drive-through') {
    return { label: 'DRIVE THROUGH', cause: 'PENALTY TO SERVE', tone: 'red' };
  }

  if (rc.sessionFlag === 'chequered') {
    return { label: 'CHEQUERED FLAG', cause: 'SESSION OVER', tone: 'chequered' };
  }
  if (rc.sessionFlag === 'red') {
    return { label: 'RED FLAG', cause: 'RACE STOPPED, SLOW DOWN', tone: 'red' };
  }
  if (rc.neutralisation === 'safety-car') {
    return { label: 'SAFETY CAR', cause: 'FIELD NEUTRALISED', tone: 'yellow' };
  }
  if (rc.neutralisation === 'vsc') {
    return { label: 'VIRTUAL SAFETY CAR', cause: 'SLOW DOWN, NO OVERTAKING', tone: 'yellow' };
  }
  if (player.blueFlag) {
    return { label: 'BLUE FLAG', cause: 'LET THE LEADERS BY', tone: 'blue' };
  }

  const local = rc.flagAt(player.s);
  if (local === 'double-yellow') {
    return { label: 'DOUBLE YELLOW', cause: 'HAZARD ON THE RACING LINE', tone: 'yellow' };
  }
  if (local === 'yellow') {
    return { label: 'YELLOW FLAG', cause: 'TRACK HAZARD', tone: 'yellow' };
  }
  return null;
}

/**
 * The lap a car is ON. `car.lap` counts crossings of the line, and the first of
 * them is a few seconds after the start, so it already is the lap number — one
 * more than it read "LAP 2" before turn one.
 */
export function currentLap(car: { lap: number }, totalLaps: number): number {
  return Math.min(Math.max(1, car.lap), totalLaps);
}

/**
 * The stop the plan asks for, once it is close enough to matter.
 *
 * THE GAP THIS CLOSES. Every car in this game has had a stint plan since the
 * engine was written — compounds and the laps to stop on — and the player's
 * car was given one it was never told about. Now that the plan is chosen on
 * the race-setup screen, the driver is owed the other half of it: which lap
 * the pit wall is expecting them, and what is going on the car.
 *
 * Six laps out, and not before. A line that reads PLANNED STOP LAP 34 for
 * thirty-three laps is a line nobody reads on lap thirty-four.
 *
 * Pure and exported so `probe:strategy` can assert what the driver is shown
 * against the plan the engine is actually running.
 */
export function plannedStopCue(engine: RaceEngine, player: CarEntry): string | null {
  if (engine.config.kind !== 'race') return null;
  if (player.retired || player.finished || player.inPitLane) return null;
  const lap = player.targetPitLap;
  if (lap <= 0) return null;
  const away = lap - Math.max(1, player.lap);
  if (away < 0 || away > 5) return null;

  const next = player.plan[player.pitStops + 1];
  const onto = next ? getCompound(next.compound).name.toUpperCase() : null;
  const when = away === 0 ? 'PLANNED STOP THIS LAP' : 'PLANNED STOP LAP ' + lap;
  return onto ? when + ' · ' + onto : when;
}

/**
 * Who holds the fastest lap of the session.
 *
 * The one fact a broadcast keeps on screen that this game had nowhere: the
 * purple lived on the player's own sector tiles and said nothing about the
 * other nineteen cars. Returns null before anybody has set a lap, which is a
 * real state — the first three minutes of every session.
 */
export function fastestLap(
  standings: readonly CarEntry[],
): { code: string; first: string; surname: string; time: number } | null {
  let best: CarEntry | null = null;
  for (const c of standings) {
    if (c.bestLapTime > 0 && (!best || c.bestLapTime < best.bestLapTime)) best = c;
  }
  if (!best) return null;
  return {
    code: best.driver.code,
    first: best.driver.firstName,
    surname: best.driver.lastName.toUpperCase(),
    time: best.bestLapTime,
  };
}

// ===========================================================================
// THE PIT WALL'S VOICE
// ===========================================================================

/**
 * Who speaks for each team.
 *
 * THIS USED TO BE A TABLE HERE, AND THE TABLE WAS ISSUE #18. It was keyed on
 * the ids of the ten INVENTED teams the game shipped with — `apex`,
 * `scuderia-rosso`, `meridian`. Career mode then replaces the grid with the real
 * 2026 roster, whose ids are `mclaren`, `ferrari`, `red-bull`, so every lookup a
 * career player could ever make missed, fell through to the default, and named
 * their principal the literal string **"Pit wall"** — behind one shared
 * silhouette. Two teams, ten teams, forty-two teams: the
 * same person every time. The player was not imagining it.
 *
 * The cast now lives in `people/Cast.ts`, which holds a principal for every team
 * in every tier INCLUDING those same ten legacy ids (Marco Vidal and the rest
 * are still there, unchanged, so an old save does not lose its principal), and
 * which never returns a shared fallback — an id it has never seen still produces
 * a specific named person off the generator. There is no "Pit wall" string left
 * in the codebase to fall through to.
 */
export { principalNameOf as principalOf } from './people/Cast';

/**
 * What the big lap clock says.
 *
 * A RUNNING CLOCK IS A CLAIM THAT THE LAP IS BEING TIMED, and on an out-lap it
 * is not. Every session in this game except the race starts in the garage, so
 * the first lap is always an out-lap — and the panel ran a stopwatch through
 * it, reaching `0:55.392` on a lap the engine was always going to discard.
 * "the first lap is always the out lap, it should display that on the thing."
 *
 * Nothing new is computed. `CarEntry.onOutLap` is the flag the engine itself
 * uses to refuse to classify the crossing; this reads the same flag. The in-lap
 * is the mirror case and gets the same treatment, because a driver on the way
 * to the pit entry is not setting a time either.
 *
 * Pure and exported so a probe can assert what is on the clock in each session
 * without photographing it.
 */
export function lapClock(
  engine: RaceEngine, player: CarEntry,
): { text: string; timed: boolean } {
  // Past the flag nothing is being timed: hold the lap just finished rather
  // than run a stopwatch through the lap back to the pits.
  if (player.finished) {
    return { text: player.lastLapTime > 0 ? formatLapTime(player.lastLapTime) : 'FINISHED', timed: false };
  }
  if (player.onOutLap) return { text: 'OUT LAP', timed: false };
  // Called in and still on track: this lap ends in the pit lane.
  if (player.pitRequested && !player.inPitLane && !engine.pitCallTooLate(player)) return { text: 'IN LAP', timed: false };
  if (player.inPitLane) return { text: 'PIT LANE', timed: false };
  return { text: formatLapTime(player.currentLapTime(engine.time)), timed: true };
}

/** What the crew can actually change in three seconds. Everything else stays. */
export function repairableInBox(id: ComponentId): boolean {
  return id === 'frontWingL' || id === 'frontWingR' || id === 'sidepodL' || id === 'sidepodR';
}

/**
 * A component's name as a person says it.
 *
 * `COMPONENT_NAMES` marks the side — `Front wing (L)` — because the damage
 * diagram has two of most things and has to say which. Speech does not: nobody
 * on a pit wall has ever said "the front wing (l) has gone", which is exactly
 * what came out of the first version of this. The side is dropped and the
 * sentence keeps the part.
 */
export function spokenPart(name: string): string {
  return name.replace(/\s*\([LR]\)\s*$/, '').toLowerCase();
}


// ===========================================================================
// THE GATE
// ===========================================================================

/**
 * What the driver is actually doing, at the moment something wants to be said.
 *
 *   "make sure that the radio messages that are happening are reasonable and
 *    intelligent. like if you crashed the fucking car you're not the one asking
 *    about VSC and your principal isn't saying maintain the delta, that's
 *    fucking retarded."
 *
 * THE FAULT WAS STRUCTURAL AND IT IS WORTH NAMING PRECISELY. Every message in
 * this HUD was selected from a WORLD EVENT — a virtual safety car was deployed,
 * so play the virtual safety car exchange — with no reference at all to the
 * state of the car it was being sent to. The event was true. The message was
 * addressed to somebody who was not in a position to receive it.
 *
 * That is a whole class of fault rather than two bad lines, and it produces the
 * same absurdity every time the player's race diverges from the world's: a
 * driver in a barrier being asked for a delta; a pit wall watching its own car
 * burn and answering with the minimum sector time; a strategy question with two
 * buttons on it put to somebody who can no longer press either.
 *
 * So nothing is said without a precondition on THIS car. And a message whose
 * precondition fails is DROPPED, not queued — there is no correct later moment
 * to tell a retired driver about the delta, and a radio that catches up on what
 * it could not say is worse than one that missed it.
 */
export interface DriverState {
  /** On the circuit, in the session, able to act on an instruction. */
  running: boolean;
  /** The car is out. Nothing about the race is addressed to them again. */
  retired: boolean;
  /** In the pit lane or the box — most instructions do not apply. */
  inPitLane: boolean;
  /** Something is broken enough to change what is worth saying. */
  damaged: boolean;
  /** The chequered flag has been shown. */
  sessionOver: boolean;
}

/** Reads the state off the car, so nothing else has to know how. */
export function driverState(engine: RaceEngine, car: CarEntry): DriverState {
  const over = engine.raceControl.sessionFlag === 'chequered' || car.finished;
  return {
    retired: car.retired,
    inPitLane: car.inPitLane,
    damaged: car.damage.worst().health < 0.7,
    sessionOver: over,
    running: !car.retired && !car.inPitLane && !over,
  };
}

/**
 * When each kind of transmission is worth sending.
 *
 * A `Record` KEYED ON THE UNION rather than a switch with a default, and that
 * is the load-bearing decision in this file: TypeScript will not compile a new
 * `RadioMoment` kind until somebody has written down when it is valid. The
 * point of the exercise is not to fix the two lines that were reported, it is
 * to make the next line impossible to add without answering the question.
 */
const MOMENT_VALID: Readonly<Record<RadioMoment['kind'], (s: DriverState) => boolean>> = {
  // Strategy, neutralisations and the delta are all instructions about a race
  // the driver is still in. Every one of them is nonsense to a car in a
  // barrier, and the delta is nonsense to a car in the pit lane as well —
  // Art. 55.7 and 56.5 apply on the circuit.
  pit: (s) => s.running,
  'safety-car': (s) => !s.retired && !s.sessionOver,
  vsc: (s) => !s.retired && !s.sessionOver,
  delta: (s) => s.running,
  'neutral-ending': (s) => !s.retired && !s.sessionOver,
  // The question with buttons on it. Hardest gate of the lot, because a
  // question put to somebody who cannot act on it is worse than silence: they
  // are being asked to make a decision the game will then ignore.
  call: (s) => s.running,
  // The flag is addressed to whoever took it. A driver who retired on lap
  // four did not take it and is not being congratulated on a finish.
  chequered: (s) => !s.retired,
  damage: (s) => !s.retired,
  // The only one that is valid PRECISELY BECAUSE the car is gone.
  retired: (s) => s.retired,
};

/** Whether this moment should reach the driver at all. */
export function momentAllowed(m: RadioMoment, s: DriverState): boolean {
  return MOMENT_VALID[m.kind](s);
}

/**
 * The same gate for the pit wall's single-sentence traffic.
 *
 * Keyed on the union for the same reason. The split is mostly one question:
 * does this line ask the driver to DO something? A retired driver can be told
 * their team-mate is out, because that is news about the team; they cannot be
 * told to look after their tyres.
 */
const NOTE_VALID: Readonly<Record<TeamNote['kind'], (s: DriverState) => boolean>> = {
  // What happened to a car. Still true, and still worth hearing, whoever it
  // happened to — including a driver who has just retired hearing about it.
  off: () => true,
  damage: () => true,
  retired: () => true,
  failure: () => true,
  puncture: (s) => !s.retired && !s.sessionOver,
  hot: (s) => s.running,
  dirty: (s) => s.running,
  stranded: () => true,
  recovered: () => true,
  stop: (s) => !s.retired,
  'box-missed': (s) => !s.retired,
  'stop-owed': (s) => s.running,
  'serve-now': (s) => s.running,
  'black-flag': () => true,
  plan: (s) => s.running,
  'flat-spot': (s) => s.running,
  rescue: (s) => !s.retired,
  blue: (s) => s.running,
  'final-lap': (s) => !s.retired && !s.sessionOver,
  'penalty-served': (s) => !s.retired,
  // Pit-lane procedure, addressed to a car on its way in.
  'pit-closed': (s) => !s.retired,
  'pit-missed': (s) => !s.retired,
  'pit-fast': (s) => !s.retired,
  // The pit wall's own traffic: all of it is about a race in progress, and
  // none of it survives the car stopping.
  gap: (s) => s.running,
  tyres: (s) => s.running,
  weather: (s) => !s.retired && !s.sessionOver,
  position: (s) => !s.retired,
  fuel: (s) => s.running,
  'rival-in': (s) => s.running,
  'rival-out': (s) => s.running,
  'stop-in': (s) => s.running,
  net: (s) => s.running,
  pace: (s) => s.running,
  mate: (s) => s.running,
  'team-points': (s) => s.running,
  replan: (s) => s.running,
  call: (s) => s.running,
  reply: (s) => !s.retired,
  // A penalty outlives the car it was given to — it is charged at the flag
  // (Art. B1.9.5b) and changes the classification — so a retired driver is
  // still told. The place to hand back is not: there is nobody to hand it to.
  penalty: () => true,
  cede: (s) => s.running,
};

export function noteAllowed(n: TeamNote, s: DriverState): boolean {
  return NOTE_VALID[n.kind](s);
}

/**
 * The live pit cue: the reason, then the control.
 *
 * Six words at most, because this one is read in peripheral vision at 300km/h
 * and it stands for as long as the reason does. It is the one place raw
 * capitals are correct — it is an instrument, not a person — but it still may
 * not repeat itself, and `DAMAGE — PIT FOR REPAIRS — PRESS PIT` said "pit"
 * three times in five words.
 */
export function pitCueText(advice: string, action = 'PRESS L'): string {
  return (PIT_CUE[advice] ?? advice) + ' · ' + action;
}

/** What `RaceEngine.pitAdvice` says when everybody else has been slowed down. */
const CHEAP_STOP = 'SAFETY CAR — CHEAP STOP';

const PIT_CUE: Readonly<Record<string, string>> = {
  [CHEAP_STOP]: 'CHEAP STOP NOW',
  'DRIVE-THROUGH TO SERVE': 'DRIVE-THROUGH TO SERVE',
  'PENALTY TO SERVE': 'PENALTY TO SERVE',
  'DAMAGE — PIT FOR REPAIRS': 'DAMAGE ON THE CAR',
  'RAIN — WET TYRES': 'RAIN · WETS',
  'TRACK DRY — SLICKS': 'TRACK DRYING · SLICKS',
  PUNCTURE: 'PUNCTURE',
  'TYRES GONE': 'TYRES GONE',
  'SECOND COMPOUND REQUIRED': 'SECOND COMPOUND OWED',
  'TYRES WORN — PIT WINDOW OPEN': 'WINDOW OPEN',
};

// ===========================================================================
// TWO VOICES
// ===========================================================================

/**
 * Which card, if any, a bulletin gets.
 *
 * THE FILTER IS OWNERSHIP, and this is where it is applied, because this is the
 * only layer that knows which car the player is in. `RaceControlManager` says
 * what KIND of event it is; this says whether it is any of the player's
 * business and, if so, who says it.
 *
 * Before this, everything in the log went through the player's own team
 * principal, so a stranger's excursion arrived as `MARCO VIDAL · TEAM PRINCIPAL
 * — "Yellow flag — HAL off at sector 2"` and a stranger's track-limits warning
 * arrived the same way. Neither is a team matter. A third party's suspension
 * failure is now dropped on the floor, which is where it belongs.
 */
export function messageRoute(
  m: RaceControlMessage, ours: boolean,
): 'race-control' | 'team' | 'none' {
  if (m.feed === 'race-control') return 'race-control';
  if (m.feed === 'team') return ours ? 'team' : 'none';
  // 'either': the officials note somebody else's accident, your own pit wall
  // reacts to yours. One event, one card, and never both — the rail is sixty
  // pixels tall on a landscape phone and the second card evicts the first.
  return ours ? 'team' : 'race-control';
}

const SHOW_STATS = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('stats') === '1';

/** Steps in an investigation, as against its outcome. */
const PROCEDURE = /^(NOTED|UNDER INVESTIGATION|NO FURTHER ACTION|WARNING.*|LAP TIME DELETED|BLACK AND WHITE FLAG|POSITION TO BE GIVEN BACK|GIVE THE POSITION BACK|SERVED)$/;

/**
 * Whether a bulletin earns a banner across the player's road.
 *
 * Race control notes every touch between any two of twenty cars, which was
 * thirty banners in a two-lap race about people the player was not racing. The
 * log keeps them all; the banner is for flags, stopped cars, penalties, and
 * anything with the player's own name in it.
 */
export function worthABanner(m: RaceControlMessage, playerCode: string): boolean {
  const n = m.notice;
  if (!n || n.parties.length === 0 || n.parties.includes(playerCode)) return true;
  return !PROCEDURE.test(n.status);
}

/**
 * A race-control bulletin, in race control's own shape.
 *
 * The reference is a broadcast banner: `RACE CONTROL: <DRIVER>, <DRIVER>
 * INCIDENT` on one line, `TURN 1 · IMPEDING · NOTED` on the next. The parties,
 * the location, the offence and the status — four facts, no verb, no opinion.
 * That is what an official notice is, and it is the opposite register to the
 * principal's card sitting next to it in the same rail. The two are meant to
 * look like two different systems talking, because they are.
 *
 * A bulletin with no structured notice — a flag, a safety car, the chequered —
 * has no parties and no detail, so it prints as its own headline. `SAFETY CAR
 * DEPLOYED` needs nothing added to it.
 */
export function raceControlCard(
  m: RaceControlMessage, numbers?: ReadonlyMap<string, number>,
): {
  headline: string;
  /**
   * The facts, joined with ` · `.
   *
   * Kept beside `details` rather than replaced by it because it is what the
   * text harnesses read and what an accessible one-line summary of the strip
   * is. Nothing DRAWS it any more — see `details`.
   */
  detail: string;
  /**
   * The facts, ONE PER LINE, which is how `reference/target/77.png` sets them.
   *
   * The same fields as `detail` and in the same order; the strip stacks them
   * because the reference does — `DO NOT EXCEED DELTA PACE` over `- NO
   * OVERTAKING`, not the two run together behind a middle dot. Two elements
   * rather than one string with newlines in it, so a field that is empty
   * takes no line and CSS decides the leading.
   */
  details: string[];
  tone: AlertTone;
  /**
   * The two lines of a DECISION, or empty for a note.
   *
   * Race control has two states and a broadcast draws them differently. An
   * investigation is a banner of facts — `RACE CONTROL: A, B INCIDENT` over
   * `TURN 1 · CONTACT · NOTED`. A decision is a horizontal strip of segments
   * with the sentence itself set large in red across the middle of it:
   * `5 SECOND` / `TIME PENALTY`. Same channel, same voice, two states, and the
   * second one has to be unmissable because it has changed the result.
   */
  penalty: string[];
} {
  const tone: AlertTone =
    m.severity === 'critical' ? 'urgent' : m.severity === 'warning' ? 'warn' : 'info';
  const n = m.notice;
  if (!n || n.parties.length === 0) {
    const status = n ? n.status : '';
    return {
      headline: (n ? n.offence : m.text).toUpperCase(),
      detail: status,
      details: status.length > 0 ? [status] : [],
      tone,
      penalty: [],
    };
  }
  const details = [n.where, n.offence, n.status].filter((s) => s.length > 0);
  return {
    // THE OFFICIAL WORDING, which names a car by its NUMBER with the code in
    // brackets: `TURN 8 INCIDENT INVOLVING CARS 44 (HAM) AND 1 (VER)`. Race
    // control does not identify a driver by their surname — the entry list is
    // numbers, and the number is what is on the car. The bracketed code is the
    // broadcast's own concession to people who have not learnt twenty numbers.
    //
    // Falls back to the bare codes when the caller has no number table, which
    // is what every existing test and the panel harness pass.
    headline: officialParties(n, numbers),
    detail: details.join(' · '),
    details,
    tone,
    penalty: isDecision(n.status) ? twoLines(n.status) : [],
  };
}

/**
 * How race control names the cars in a notice.
 *
 * `INCIDENT INVOLVING CARS 44 (HAM) AND 1 (VER)` where the place is known and
 * there is more than one party, `CAR 44 (HAM)` where there is one, and the bare
 * codes where the field is not available to resolve numbers from.
 */
function officialParties(
  n: RaceNotice, numbers?: ReadonlyMap<string, number>,
): string {
  const named = n.parties.map((code) => {
    const no = numbers?.get(code);
    return no === undefined ? code : no + ' (' + code + ')';
  });
  if (!numbers) return n.parties.join(', ') + ' INCIDENT';
  const cars = named.length === 1
    ? 'CAR ' + named[0]
    : 'CARS ' + named.slice(0, -1).join(', ') + ' AND ' + named[named.length - 1];
  // The place leads when there is one, exactly as the wide broadcast variant
  // sets it: `TURN 8 INCIDENT INVOLVING CARS …`.
  return (n.where ? n.where + ' ' : '') + 'INCIDENT INVOLVING ' + cars;
}

/** A status that has changed the result, as opposed to one that is a note. */
function isDecision(status: string): boolean {
  // GIVE THE POSITION BACK is a decision even though it is not a penalty.
  //
  // It is the stewards' remedy under Art. B1.8.6 — the driver hands the place
  // back and the matter ends, and if they do not it becomes five seconds. So it
  // is the single most consequential thing race control can say to a driver
  // mid-race, and without it here the banner never raised for it: the notice
  // appeared as an ordinary line and the player had no reason to read it as an
  // instruction they had a deadline to obey.
  return /PENALTY|DISQUALIFIED|DELETED|BLACK AND WHITE|GIVE THE POSITION BACK/.test(status);
}

/**
 * A penalty split across two lines, as the banner sets it.
 *
 * Split at the word boundary nearest the middle by character count, which puts
 * `5 SECOND / TIME PENALTY` and `DRIVE-THROUGH / PENALTY` and `LAP TIME /
 * DELETED` where a designer would put them, and leaves a single word alone.
 */
function twoLines(status: string): string[] {
  const words = status.split(' ');
  if (words.length < 2) return [status];
  let best = 1;
  let bestGap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ').length;
    const b = words.slice(i).join(' ').length;
    if (Math.abs(a - b) < bestGap) { bestGap = Math.abs(a - b); best = i; }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

/**
 * A race-control bulletin, relayed rather than shouted.
 *
 * Half the log is already written as a sentence — "HAL into the barrier at
 * Copse" — and half is signage in capitals: `SAFETY CAR DEPLOYED`, `LAPPED
 * CARS MAY NOW OVERTAKE`. Printed side by side in the same feed they read as
 * two different systems talking, so the capitals are brought down to the same
 * register as everything else.
 *
 * `keep` is the set of tokens that stay in capitals — the driver codes of the
 * field, and the abbreviations the sport actually says as letters. It is
 * passed in rather than guessed because a three-letter word is a driver code
 * or an English word depending entirely on who is in the race, and guessing
 * turns "the" into a driver.
 */
export function relayed(text: string, keep: ReadonlySet<string>): string {
  const words = text.split(' ').map((w) => {
    const bare = w.replace(/[^A-Za-z0-9]/g, '');
    if (keep.has(bare) || FIXED_CAPS.has(bare)) return w;
    if (!/[A-Z]/.test(w)) return w;
    return w === w.toUpperCase() ? w.toLowerCase() : w;
  });
  const joined = words.join(' ');
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

/** Abbreviations the sport says as letters, so they survive the relay. */
const FIXED_CAPS = new Set([
  'VSC', 'SC', 'DRS', 'ERS', 'FIA', 'DNF', 'DSQ', 'GP', 'S1', 'S2', 'S3',
]);

/**
 * What the car itself says is wrong, in the order a pit wall would weigh it.
 *
 * Exported and pure so a probe can assert that a stop on fresh tyres is never
 * described as a tyre stop.
 */
export function pitReason(engine: RaceEngine, player: CarEntry): PitReason {
  if (player.pendingServePenalty() !== null) return 'penalty';
  if (player.damage.worst().health < 0.7 || punctured(player)) return 'damage';
  const onSlicks = !getCompound(player.compound).isWetWeather;
  if (engine.weather.wetness > 0.4 && onSlicks) return 'weather';
  if (engine.weather.wetness < 0.12 && !onSlicks) return 'weather';
  if (player.physics.rearTires.wear < 0.45) return 'tyres';
  return 'strategy';
}

const pause = (ms: number): Promise<void> => new Promise((r) => { window.setTimeout(r, ms); });

/** What the team still says in the story: about the stop, and about what the stewards want done. */
const STORY_NOTES: ReadonlySet<TeamNote['kind']> = new Set<TeamNote['kind']>([
  'call', 'reply', 'penalty', 'penalty-served', 'cede', 'serve-now', 'black-flag', 'stop-owed', 'box-missed',
  'pit-closed', 'pit-missed', 'pit-fast', 'rescue', 'failure', 'stranded',
]);
/** A forecast that asks nothing of the driver is talk: the story has its own words for the sky. */
const saidInStory = (n: TeamNote): boolean => STORY_NOTES.has(n.kind) && !(n.kind === 'call' && n.question === null);
/** ...and which of the bigger moments still get the card. */
const STORY_MOMENTS: ReadonlySet<RadioMoment['kind']> = new Set<RadioMoment['kind']>([
  'call', 'safety-car', 'vsc', 'neutral-ending', 'delta',
]);

// ===========================================================================
// THE WEATHER BUG
// ===========================================================================

export type WeatherTone = 'dry' | 'damp' | 'wet' | 'storm';

/**
 * What the weather bug says.
 *
 * The label is the engine's own verdict on `wetness`, in the words a pit wall
 * uses, and the tone is the same verdict as a colour. Both come from one
 * number, which is why they cannot disagree.
 */
export function weatherReadout(
  w: { wetness: number; airTempC: number; trackTempC: number },
): { label: string; tone: WeatherTone; temps: string } {
  const tone: WeatherTone = w.wetness < 0.05 ? 'dry'
    : w.wetness < 0.35 ? 'damp'
    : w.wetness < 0.7 ? 'wet' : 'storm';
  const label = tone === 'dry' ? 'DRY TRACK'
    : tone === 'damp' ? 'LIGHT RAIN'
    : tone === 'wet' ? 'WET TRACK' : 'HEAVY RAIN';
  const temps = 'Air ' + Math.round(w.airTempC) + '°  ·  Track ' + Math.round(w.trackTempC) + '°';
  return { label, tone, temps };
}

// ===========================================================================
// TEAM MARKS
// ===========================================================================

/**
 * A team's mark: a disc in its livery colour carrying one geometric device in
 * its accent.
 *
 * Every list of drivers in this game has had exactly one piece of team
 * identity on it — a three-pixel colour bar — and three of the ten teams are
 * within a hue of another one at that size. The reference this panel is built
 * against uses a circular badge per team, and this game cannot borrow those:
 * they are real constructors' marks. So the marks are GENERATED, from data the
 * team already carries. Ten devices, assigned by a hash of the team id, drawn
 * in the accent over the primary. Two teams can share a colour or share a
 * device; they cannot share both.
 *
 * Everything is sized to a 24-unit box and kept inside a radius of 10 so no
 * clip path is needed — a clip path means a unique id per instance, and there
 * is one of these per timing row.
 */
export function teamMarkSvg(team: { id: string; colour: number; accent: number }): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');

  const primary = hexOf(team.colour);
  const accent = hexOf(team.accent);

  const disc = document.createElementNS(NS, 'circle');
  disc.setAttribute('cx', '12');
  disc.setAttribute('cy', '12');
  disc.setAttribute('r', '12');
  disc.setAttribute('fill', primary);
  svg.appendChild(disc);

  for (const spec of DEVICES[hashOf(team.id) % DEVICES.length]) {
    const e = document.createElementNS(NS, spec.tag);
    for (const [k, v] of Object.entries(spec.attrs)) e.setAttribute(k, v);
    // `#a` is the accent, `#p` the primary — so a device can cut a hole in the
    // disc as well as sit on it.
    if (spec.attrs.fill === '#a') e.setAttribute('fill', accent);
    if (spec.attrs.fill === '#p') e.setAttribute('fill', primary);
    if (spec.attrs.stroke === '#a') e.setAttribute('stroke', accent);
    svg.appendChild(e);
  }

  // A hairline so the disc separates from a pale sky as well as from a panel.
  const ring = document.createElementNS(NS, 'circle');
  ring.setAttribute('cx', '12');
  ring.setAttribute('cy', '12');
  ring.setAttribute('r', '11.2');
  ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', 'rgba(255,255,255,0.26)');
  ring.setAttribute('stroke-width', '1.4');
  svg.appendChild(ring);

  return svg;
}

interface DeviceSpec { tag: 'path' | 'rect' | 'circle'; attrs: Record<string, string>; }

/** Ten devices. Order is fixed: changing it re-badges the whole grid. */
const DEVICES: readonly (readonly DeviceSpec[])[] = [
  // chevron
  [{ tag: 'path', attrs: { d: 'M9 6.5 L15.5 12 L9 17.5', fill: 'none', stroke: '#a', 'stroke-width': '3.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } }],
  // bar
  [{ tag: 'rect', attrs: { x: '3', y: '9.8', width: '18', height: '4.4', rx: '1', fill: '#a' } }],
  // half disc
  [{ tag: 'path', attrs: { d: 'M12 0 A12 12 0 0 1 12 24 Z', fill: '#a' } }],
  // ring
  [{ tag: 'circle', attrs: { cx: '12', cy: '12', r: '6.4', fill: 'none', stroke: '#a', 'stroke-width': '3.2' } }],
  // triangle
  [{ tag: 'path', attrs: { d: 'M12 4.6 L18.6 17.2 L5.4 17.2 Z', fill: '#a' } }],
  // twin bars
  [
    { tag: 'rect', attrs: { x: '5.5', y: '6.4', width: '4', height: '11.2', rx: '1.4', fill: '#a' } },
    { tag: 'rect', attrs: { x: '14.5', y: '6.4', width: '4', height: '11.2', rx: '1.4', fill: '#a' } },
  ],
  // dot
  [{ tag: 'circle', attrs: { cx: '12', cy: '12', r: '5.2', fill: '#a' } }],
  // saltire
  [{ tag: 'path', attrs: { d: 'M7.4 7.4 L16.6 16.6 M16.6 7.4 L7.4 16.6', fill: 'none', stroke: '#a', 'stroke-width': '3.2', 'stroke-linecap': 'round' } }],
  // crescent
  [
    { tag: 'circle', attrs: { cx: '11', cy: '12', r: '8', fill: '#a' } },
    { tag: 'circle', attrs: { cx: '15.6', cy: '12', r: '7', fill: '#p' } },
  ],
  // quarters
  [
    { tag: 'rect', attrs: { x: '12', y: '4', width: '7', height: '8', fill: '#a' } },
    { tag: 'rect', attrs: { x: '5', y: '12', width: '7', height: '8', fill: '#a' } },
  ],
];

/**
 * The stopwatch, drawn.
 *
 * The fastest lap's badge. A watch rather than a letter because the badge is
 * eleven pixels across in the running order and a glyph at that size is read as
 * a shape, not as type — and because the purple square already says which of
 * the four things it is. Crown, bezel and a hand at ten past.
 */
export function stopwatchSvg(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag: string, attrs: Record<string, string>) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.appendChild(e);
  };
  add('rect', { x: '9.4', y: '1.6', width: '5.2', height: '2.6', rx: '1.1', fill: 'currentColor' });
  add('circle', {
    cx: '12', cy: '14', r: '8', fill: 'none',
    stroke: 'currentColor', 'stroke-width': '2.4',
  });
  add('path', {
    d: 'M12 14 L12 9.2 M12 14 L15.4 15.8', fill: 'none', stroke: 'currentColor',
    'stroke-width': '2', 'stroke-linecap': 'round',
  });
  return svg;
}

/**
 * The chequered flag, drawn.
 *
 * A car that has taken the flag. Four squares rather than a waving flag on a
 * pole: at badge size a flag is a smudge and a two-by-two chequer is
 * unmistakable, which is the whole job of a square eleven pixels across.
 */
/**
 * The governing body's mark, for the left block of the race-control strip.
 *
 * THE SUBSTITUTION. The reference strip carries the FIA roundel in a navy block
 * at its left edge, and the FIA roundel is a trademark. So this is the game's
 * own device in the same place at the same weight: a ring, a horizontal bar
 * across it, and a chequered quadrant — the three ideas an officiating mark in
 * this sport is made of, in geometry nobody owns. It is the same substitution
 * every other badge in this repo makes, including the team marks beside it.
 *
 * White on the strip's black block, which is where `77.png` puts it: the
 * roundel there is white on near-black, beside — not on — the coloured block.
 */
export function governingMarkSvg(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-label', 'Race control');
  const add = (tag: string, attrs: Record<string, string>) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.appendChild(e);
    return e;
  };
  add('circle', {
    cx: '16', cy: '16', r: '13.2',
    fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2',
  });
  // The bar. An officiating mark in motorsport is a wheel with a horizon
  // through it; this is that idea and no more of it.
  add('rect', { x: '4.6', y: '14.2', width: '22.8', height: '3.6', fill: 'currentColor' });
  // The chequer, one quadrant, four squares. The flag is the sport's own
  // universal sign for a decision having been made.
  const s = 3.1;
  for (const [cx, cy] of [[16.9, 5.6], [23.1, 5.6], [16.9, 11.8], [23.1, 11.8]]) {
    if ((cx > 20) === (cy > 8)) continue;
    add('rect', {
      x: String(cx), y: String(cy), width: String(s), height: String(s),
      fill: 'currentColor',
    });
  }
  add('rect', { x: '16.9', y: '5.6', width: String(s), height: String(s), fill: 'currentColor' });
  add('rect', { x: '20.0', y: '8.7', width: String(s), height: String(s), fill: 'currentColor' });
  return svg;
}

/**
 * The crossed flags, for the coloured block at the head of the strip.
 *
 * `reference/target/77.png` carries TWO devices, not one: crossed marshalling
 * flags on the red block, then the roundel on the black one beside it. The
 * pair is what makes the strip read as a flag notice at a glance — the roundel
 * says who is speaking, the flags say what about.
 *
 * NOTHING IS REPRODUCED HERE. Two flags on staffs at 30 degrees is the
 * marshalling signal itself, which no one owns; the reference's own device is
 * the same two shapes. Drawn in `currentColor` so the block's own tone paints
 * it, and dark rather than light because on 77.png the flags are near-black
 * (#1a0d11 at their darkest) ON the red, not white on it.
 */
export function flagDeviceSvg(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-label', 'Flag');
  const add = (tag: string, attrs: Record<string, string>) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.appendChild(e);
  };
  // The two staffs, crossing below the middle exactly as the reference's do.
  add('path', {
    d: 'M8.4 27.4 L20.6 6.6 M23.6 27.4 L11.4 6.6',
    stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', fill: 'none',
  });
  // The two banners, each hanging off the top of its own staff and away from
  // the crossing, which is what gives the device its width.
  add('path', { d: 'M20.6 6.6 L20.6 16.2 L4.4 12.6 L4.4 3.0 Z', fill: 'currentColor' });
  add('path', { d: 'M11.4 6.6 L11.4 16.2 L27.6 12.6 L27.6 3.0 Z', fill: 'currentColor' });
  return svg;
}

/**
 * The waveform behind the radio card's words.
 *
 * A transmission is AUDIO, and a plate of quoted capitals with nothing behind
 * it is a caption of one. The broadcast reference has a trace running under the
 * text and it is the single element that makes the card read as a recording
 * rather than as a subtitle.
 *
 * STATIC, and deliberately. An animated waveform would be dancing to a signal
 * this game does not always have — the voice may be switched off — and a meter
 * that moves when nothing is being measured is a decorative lie. It is also drawn behind text
 * that is already being written a character at a time, and two things moving in
 * the same 200 pixels is one too many.
 *
 * Generated rather than drawn: 46 bars whose heights come from a fixed sum of
 * three sines, which gives the irregular clustering of speech rather than the
 * even comb of a synthesised tone. Deterministic, so it is the same trace every
 * time and never reads as data.
 */
export function waveformSvg(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'radio-wave');
  svg.setAttribute('viewBox', '0 0 200 44');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const bars = 46;
  for (let i = 0; i < bars; i++) {
    const t = i / bars;
    // Three incommensurate frequencies: speech has no period, and a single
    // sine reads immediately as a test tone.
    const a = Math.sin(t * 31.4) * 0.5 + Math.sin(t * 12.9 + 1.7) * 0.32
      + Math.sin(t * 57.1 + 0.4) * 0.18;
    const h = Math.max(1.5, Math.abs(a) * 20 + 1.5);
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', (i * (200 / bars) + 0.8).toFixed(2));
    r.setAttribute('y', (22 - h).toFixed(2));
    r.setAttribute('width', (200 / bars - 1.6).toFixed(2));
    r.setAttribute('height', (h * 2).toFixed(2));
    r.setAttribute('rx', '0.8');
    svg.appendChild(r);
  }
  return svg;
}

export function chequerSvg(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const [x, y] of [[3, 3], [12.5, 12.5]] as [number, number][]) {
    const e = document.createElementNS(NS, 'rect');
    for (const [k, v] of Object.entries({
      x: String(x), y: String(y), width: '8.5', height: '8.5', fill: 'currentColor',
    })) e.setAttribute(k, v);
    svg.appendChild(e);
  }
  return svg;
}

/**
 * The sky, drawn.
 *
 * A cloud, a sun behind it, and three rain strokes. Every element is present
 * in every state and shown or hidden by a class on the panel, so changing the
 * weather costs one class write rather than a rebuild — and nothing here
 * animates. A HUD in a game that has been reported at 30fps does not get to
 * spend a compositor layer on falling raindrops.
 */
export function weatherGlyphSvg(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');

  const add = (tag: string, attrs: Record<string, string>, cls?: string) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (cls) e.setAttribute('class', cls);
    svg.appendChild(e);
    return e;
  };

  add('circle', { cx: '21.5', cy: '9.5', r: '5.4', fill: '#fff' }, 'wx-sun');
  add('path', {
    d: 'M9.6 20.5a5.4 5.4 0 0 1 .5-10.8 7.4 7.4 0 0 1 14 1.6 4.6 4.6 0 0 1-.8 9.2z',
    fill: '#fff',
  }, 'wx-cloud');
  const drops = add('g', { stroke: '#fff', 'stroke-width': '2.1', 'stroke-linecap': 'round' }, 'wx-drops');
  for (const [x, y] of [[11, 23], [16, 23.5], [21, 23]] as [number, number][]) {
    const line = document.createElementNS(NS, 'path');
    line.setAttribute('d', `M${x} ${y} L${x - 2.4} ${y + 6}`);
    drops.appendChild(line);
  }
  return svg;
}

function hexOf(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}

/** FNV-1a, so a team's device is the same on every machine and every run. */
function hashOf(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
