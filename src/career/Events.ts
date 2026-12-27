import { clamp, clamp01, Rng } from '../core/MathUtils';
import eventData from './events.json';
import type { Career } from './Career';
import { expectedFinish, mainRival, teamsByPace } from './Goals';
import type { RoundResult } from './Season';
import { emptyUpgrades, findDriver, findTeam, TIER_CAR } from './World';

/**
 * The people in the paddock, talking to the player between races.
 *
 * Every conversation is data (`events.json`): who is speaking, when it can come
 * up, what they say, and what each answer does. Everything an answer promises is
 * done here, and `probe:story` fails on an effect that has no handler.
 */

export type Phase = 'pre' | 'post';

/** Who can speak. The last three depend on the season; the rest follow the player for a whole career. */
export type SpeakerId =
  | 'engineer' | 'mentor' | 'manager' | 'journalist'
  | 'principal' | 'f1principal' | 'rival' | 'teammate';

/** Effects an answer can have. Numbers are the size; 0..1 for a driver's own skills, points for the rest. */
export interface Effects {
  skill?: number; aggression?: number; consistency?: number;
  tyreManagement?: number; wetSkill?: number; racecraft?: number;
  fans?: number; reputation?: number; pressure?: number; trust?: number;
  morale?: number; rivalry?: number; money?: number;
  /** Downforce found for the car, for whoever the player drives for. */
  car?: number;
  /** Taken off the car's chance of breaking down. */
  reliability?: number;
  /** A promised Formula 1 seat. */
  preContract?: number;
}

export interface EventChoice { text: string; hint?: string; effects: Effects; reply: string }

interface When {
  mode?: 'driver' | 'myteam';
  tiers?: string[];
  minRound?: number; maxRound?: number; maxRoundsLeft?: number;
  /** Place in the championship, this or better. */
  maxPosition?: number;
  minRivalry?: number;
  minPressure?: number;
  maxTrust?: number;
  contractUp?: boolean;
  broke?: boolean;
  /** Expected to finish here or better this weekend. */
  maxExpected?: number;
  // About the race that has just been run.
  maxFinish?: number;
  retired?: boolean;
  wet?: boolean;
  teammateAhead?: boolean;
  beatRival?: boolean;
  /** Places better, or worse, than the car deserved. */
  overExpected?: number; underExpected?: number;
  first?: 'points' | 'podium' | 'win';
}

export interface CareerEvent {
  id: string;
  title: string;
  speaker: SpeakerId;
  phase: Phase;
  /** How often it can come up. */
  once: 'career' | 'tier' | 'season';
  weight: number;
  /** A moment in the story: it always happens, the first time it can. */
  chapter?: boolean;
  when: When;
  text: string;
  choices: EventChoice[];
}

interface EventFile { schemaVersion: number; events: CareerEvent[] }

/** One line about what an answer did, for the screen. */
export interface EffectNote { label: string; good: boolean }

/** An event with the names filled in and somebody to say it. */
export interface StoryMoment {
  event: CareerEvent;
  title: string;
  text: string;
  choices: { text: string; hint?: string }[];
  speaker: { id: SpeakerId; personId: string; name: string; role: string; teamId?: string };
}

/** The four people who stay with the player from Formula 3 to the end. */
export const STORY_CAST = {
  engineer: { name: 'Inés Calder', role: 'Your race engineer' },
  mentor: { name: 'Walt Hargreaves', role: 'Ran your first karting team' },
  manager: { name: 'Dominic Vale', role: 'Your manager' },
  journalist: { name: 'Hanne Lund', role: 'Paddock reporter' },
} as const;

const NOTE: Partial<Record<keyof Effects, [string, string]>> = {
  skill: ['Pace', 'Pace'], aggression: ['Attack', 'Attack'], consistency: ['Consistency', 'Consistency'],
  tyreManagement: ['Tyre care', 'Tyre care'], wetSkill: ['Wet pace', 'Wet pace'], racecraft: ['Racecraft', 'Racecraft'],
  fans: ['Fans', 'Fans'], reputation: ['Reputation', 'Reputation'], pressure: ['Pressure', 'Pressure'],
  trust: ['Team trust', 'Team trust'], morale: ['Factory morale', 'Factory morale'], rivalry: ['Rivalry', 'Rivalry'],
};

export class CareerEventManager {
  private readonly events: readonly CareerEvent[];

  constructor(file: EventFile = eventData as unknown as EventFile) {
    if (file.schemaVersion !== 2) throw new Error('Unsupported career event schema: ' + file.schemaVersion);
    this.events = file.events;
  }

  get all(): readonly CareerEvent[] { return this.events; }

  /**
   * The next conversation, or null for a quiet weekend.
   *
   * A chapter always happens. Otherwise there is something about every other
   * weekend, and never two in one weekend: a paddock where everybody always has
   * a problem stops being worth listening to.
   */
  draw(career: Career, phase: Phase, rng: Rng, result?: RoundResult): StoryMoment | null {
    const pool = this.events.filter((ev) => ev.phase === phase && this.matches(ev, career, result));
    const chapter = pool.find((ev) => ev.chapter);
    const at = this.stamp(career);
    if (chapter) return this.stage(career, chapter, result);
    if (career.state.narrative.lastEventAt === at || rng.next() > (phase === 'pre' ? 0.45 : 0.5)) return null;
    let roll = rng.next() * pool.reduce((a, ev) => a + ev.weight, 0);
    for (const ev of pool) {
      roll -= ev.weight;
      if (roll <= 0) return this.stage(career, ev, result);
    }
    return null;
  }

  private stamp(career: Career): string {
    const s = career.state;
    const last = s.season.tiers[s.tier].results.length;
    return s.season.year + '-' + s.tier + '-' + last;
  }

  private key(ev: CareerEvent, career: Career): string {
    const s = career.state;
    return ev.once === 'career' ? ev.id : ev.id + '@' + (ev.once === 'tier' ? s.tier : s.season.year);
  }

  matches(ev: CareerEvent, career: Career, result?: RoundResult): boolean {
    const s = career.state;
    const w = ev.when;
    const n = s.narrative;
    if (n.firedEvents.includes(this.key(ev, career))) return false;
    if (w.mode && w.mode !== s.mode) return false;
    // An owner is the team principal, so nobody can be sent to see one.
    if (ev.speaker === 'principal' && s.mode === 'myteam') return false;
    if (w.tiers && !w.tiers.includes(s.tier)) return false;

    // The round about to be run, or the one that has just been run.
    const round = career.round + (ev.phase === 'pre' ? 1 : 0);
    const left = career.calendar.length - round + (ev.phase === 'pre' ? 1 : 0);
    if (w.minRound !== undefined && round < w.minRound) return false;
    if (w.maxRound !== undefined && round > w.maxRound) return false;
    if (w.maxRoundsLeft !== undefined && (left > w.maxRoundsLeft || left < 1)) return false;
    if (w.maxPosition !== undefined
      && (career.championshipPosition > w.maxPosition || career.standing().points === 0)) return false;

    const rival = mainRival(s);
    if ((ev.speaker === 'rival' || /\{rival/.test(ev.title + ev.text)) && !rival) return false;
    if (w.minRivalry !== undefined && (rival?.heat ?? 0) < w.minRivalry) return false;
    if ((ev.speaker === 'teammate' || /\{teammate/.test(ev.title + ev.text)) && !career.teammate()) return false;
    if (w.minPressure !== undefined && n.pressure < w.minPressure) return false;
    if (w.maxTrust !== undefined && (n.trust ?? 50) > w.maxTrust) return false;
    if (w.contractUp && s.contractYears > 1) return false;
    if (w.broke && !(s.team && s.team.cashUsd < 0)) return false;
    if (w.maxExpected !== undefined && expectedFinish(s) > w.maxExpected) return false;

    const me = s.playerDriverId;
    const about = w.maxFinish !== undefined || w.retired || w.wet || w.first || w.teammateAhead
      || w.beatRival !== undefined || w.overExpected !== undefined || w.underExpected !== undefined;
    if (!about) return true;
    if (!result) return false;
    const at = result.order.indexOf(me) + 1;
    const gone = new Set([...result.retired, ...(result.disqualified ?? [])]);
    const out = at === 0 || gone.has(me);
    if (w.retired) return at > 0 && result.retired.includes(me);
    if (out) return false;
    if (w.maxFinish !== undefined && at > w.maxFinish) return false;
    if (w.wet && !result.wetRace) return false;
    const behind = (id: string | undefined): boolean => {
      const theirs = id ? result.order.indexOf(id) + 1 : 0;
      return theirs > 0 && !gone.has(id!) && theirs < at;
    };
    if (w.teammateAhead && !behind(career.teammate()?.id)) return false;
    if (w.beatRival !== undefined && rival) {
      if (rival.driverId === career.teammate()?.id || !result.order.includes(rival.driverId)) return false;
      if (behind(rival.driverId) === w.beatRival) return false;
    }
    const expected = career.lastRace?.expected ?? at;
    if (w.overExpected !== undefined && expected - at < w.overExpected) return false;
    if (w.underExpected !== undefined && at - expected < w.underExpected) return false;
    if (w.first === 'win' && at !== 1) return false;
    if (w.first === 'podium' && at > 3) return false;
    if (w.first === 'points' && at > TIER_CAR[s.tier].points.length) return false;
    // Winning is a better story than being on the podium for the first time as well.
    if (w.first === 'podium' && at === 1) return false;
    if (w.first === 'points' && at <= 3) return false;
    return true;
  }

  /** Fills in the names, and finds the person. */
  stage(career: Career, ev: CareerEvent, result?: RoundResult): StoryMoment {
    const s = career.state;
    const rival = mainRival(s);
    const rd = rival ? findDriver(s.world, rival.driverId) : undefined;
    const mate = career.teammate();
    const f1 = this.f1Suitor(career);
    const at = result ? result.order.indexOf(s.playerDriverId) + 1 : 0;
    const words: Record<string, string> = {
      first: s.player.firstName, last: s.player.lastName,
      team: findTeam(s.world, s.teamId)?.shortName ?? '',
      f1team: findTeam(s.world, f1)?.shortName ?? '',
      rival: rd?.lastName ?? '', teammate: mate?.lastName ?? '',
      pos: String(at), table: String(career.championshipPosition),
      left: String(Math.max(0, career.calendar.length - career.round)),
      points: career.standing().points + (career.standing().points === 1 ? ' point' : ' points'),
    };
    const fill = (t: string): string => t.replace(/\{(\w+)\}/g, (_, k: string) => words[k] ?? '');
    const cast = (STORY_CAST as Record<string, { name: string; role: string }>)[ev.speaker];
    const speaker: StoryMoment['speaker'] =
      ev.speaker === 'rival' && rd
        ? { id: 'rival', personId: rd.id, name: rd.firstName + ' ' + rd.lastName, role: 'Your rival', teamId: rd.teamId }
        : ev.speaker === 'teammate' && mate
          ? { id: 'teammate', personId: mate.id, name: mate.firstName + ' ' + mate.lastName, role: 'Your teammate', teamId: mate.teamId }
          : ev.speaker === 'principal' || ev.speaker === 'f1principal'
            ? { id: ev.speaker, personId: '', name: '', role: 'Team principal, ' + (ev.speaker === 'principal' ? words.team : words.f1team),
              teamId: ev.speaker === 'principal' ? s.teamId : f1 }
            : { id: ev.speaker, personId: 'story-' + ev.speaker, name: cast?.name ?? '', role: cast?.role ?? '', teamId: s.teamId };
    return {
      event: ev, title: fill(ev.title), text: fill(ev.text), speaker,
      choices: ev.choices.map((c) => ({ text: fill(c.text), hint: c.hint })),
    };
  }

  /** The Formula 1 team that would take a chance: from the back half, and the same one all season. */
  private f1Suitor(career: Career): string {
    const teams = teamsByPace(career.state.world, 'F1').filter((t) => !t.isPlayerTeam);
    const back = teams.slice(-4);
    return back[(career.state.seed + career.state.season.year) % back.length].id;
  }

  /** Does what the answer said it would, and says so. */
  apply(career: Career, moment: StoryMoment, choiceIndex: number): { reply: string; notes: EffectNote[] } {
    const s = career.state;
    const n = s.narrative;
    const choice = moment.event.choices[choiceIndex];
    if (!choice) return { reply: '', notes: [] };
    n.firedEvents.push(this.key(moment.event, career));
    n.lastEventAt = this.stamp(career);
    const notes: EffectNote[] = [];

    for (const [key, v] of Object.entries(choice.effects) as [keyof Effects, number][]) {
      switch (key) {
        // Small and permanent. A career's worth of them adds up to a driver.
        case 'skill': case 'aggression': case 'consistency':
        case 'tyreManagement': case 'wetSkill': case 'racecraft':
          s.player[key] = clamp01(s.player[key] + v);
          break;
        case 'fans': n.fanRating = clamp(n.fanRating + v, 0, 100); break;
        case 'reputation': n.reputation = clamp(n.reputation + v, 0, 100); break;
        case 'pressure': n.pressure = clamp(n.pressure + v, 0, 100); break;
        case 'trust':
          if (s.mode === 'myteam') { career.nudgeEveryDepartment(v * 0.6); notes.push(note('morale', v)); continue; }
          n.trust = clamp((n.trust ?? 50) + v, 0, 100);
          break;
        case 'morale':
          if (!s.team) continue;
          career.nudgeEveryDepartment(v);
          break;
        case 'rivalry': {
          const r = mainRival(s);
          if (!r) continue;
          r.heat = clamp(r.heat + v, 0, 100);
          break;
        }
        case 'money':
          if (!s.team) continue;
          s.team.cashUsd += v;
          if (v > 0) s.team.ledger.commercialUsd += v;
          notes.push({ label: (v > 0 ? '+$' : '−$') + (Math.abs(v) / 1e6).toFixed(1) + 'M', good: v > 0 });
          continue;
        case 'car': case 'reliability': {
          const team = findTeam(s.world, s.teamId);
          if (!team) continue;
          if (key === 'car') {
            const up = team.upgrades ?? (team.upgrades = emptyUpgrades());
            up.aero += v;
            notes.push({ label: 'A faster car', good: true });
          } else {
            team.chassis.failureRate = Math.max(0.006, team.chassis.failureRate - v);
            notes.push({ label: 'A more reliable car', good: true });
          }
          career.reinstall();
          continue;
        }
        case 'preContract': {
          n.preContract = this.f1Suitor(career);
          notes.push({ label: 'A seat at ' + (findTeam(s.world, n.preContract)?.shortName ?? '') + ' next season', good: true });
          continue;
        }
        default: {
          const unknown: never = key;
          throw new Error('No handler for effect: ' + String(unknown));
        }
      }
      notes.push(note(key, v));
    }

    // Anything that moved the driver has to reach the world's copy of them, or
    // the grid keeps racing the version from before the conversation.
    career.syncPlayerIntoWorld();
    const filled = this.stage(career, { ...moment.event, text: choice.reply });
    return { reply: filled.text, notes };
  }
}

function note(key: keyof Effects, v: number): EffectNote {
  const name = NOTE[key]?.[0] ?? key;
  // Pressure is the one number that is better lower; a rivalry is neither.
  return { label: name + (v > 0 ? ' up' : ' down'), good: key === 'pressure' ? v < 0 : key === 'rivalry' ? true : v > 0 };
}
