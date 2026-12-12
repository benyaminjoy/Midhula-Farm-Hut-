import {
  BETTA_AUTONOMOUS_STATES,
  HOVER_MAX_SEC,
  HOVER_MIN_SEC,
  MIN_ACTION_DURATION,
  type BettaBehaviorState,
  type FishMood,
} from './types';

export const FISH_MOODS: ReadonlyArray<FishMood> = ['calm', 'curious', 'showy'];

interface WeightedStateDef {
  name: BettaBehaviorState;
  base: number;
  moodMul: Record<FishMood, number>;
}

const STATE_WEIGHTS: ReadonlyArray<WeightedStateDef> = [
  { name: 'hover', base: 16, moodMul: { calm: 1.35, curious: 1.05, showy: 1.15 } },
  { name: 'idle', base: 11, moodMul: { calm: 1.4, curious: 0.85, showy: 0.95 } },
  { name: 'swim', base: 28, moodMul: { calm: 1.0, curious: 1.35, showy: 1.15 } },
  { name: 'glide', base: 17, moodMul: { calm: 1.15, curious: 1.1, showy: 1.15 } },
  { name: 'turn', base: 10, moodMul: { calm: 0.85, curious: 1.15, showy: 1.0 } },
  { name: 'explore', base: 18, moodMul: { calm: 1.0, curious: 1.4, showy: 1.1 } },
  { name: 'surface', base: 7, moodMul: { calm: 1.0, curious: 1.15, showy: 0.95 } },
  { name: 'rest', base: 10, moodMul: { calm: 1.45, curious: 0.65, showy: 0.7 } },
  { name: 'curious', base: 9, moodMul: { calm: 0.85, curious: 1.65, showy: 1.25 } },
  { name: 'flare', base: 7, moodMul: { calm: 0.65, curious: 1.05, showy: 1.75 } },
  { name: 'burst', base: 5, moodMul: { calm: 0.6, curious: 1.15, showy: 1.3 } },
  { name: 'reverse', base: 6, moodMul: { calm: 0.9, curious: 1.35, showy: 1.0 } },
];

const DURATION_RANGES: Record<BettaBehaviorState, readonly [number, number]> = {
  idle: [3.4, 8.8],
  hover: [HOVER_MIN_SEC, HOVER_MAX_SEC],
  swim: [4.2, 8.0],
  glide: [2.5, 4.8],
  turn: [2.2, 3.8],
  explore: [3.6, 6.6],
  surface: [3.2, 5.2],
  rest: [4.2, 9.8],
  curious: [3.2, 6.2],
  flare: [3.0, 5.0],
  burst: [1.8, 2.5],
  reverse: [2.2, 3.6],
};

const RARE_STATES = new Set<BettaBehaviorState>(['burst', 'flare', 'surface', 'reverse', 'turn']);

// Natural biological Markov affinity from current state to next state
const TRANSITION_AFFINITY: Record<BettaBehaviorState, Partial<Record<BettaBehaviorState, number>>> = {
  idle: { swim: 1.6, hover: 0.9, explore: 1.25, curious: 1.15, turn: 1.1, surface: 0.85, rest: 0.85 },
  hover: { swim: 1.75, explore: 1.3, curious: 1.25, flare: 1.1, turn: 1.15, reverse: 0.95, rest: 0.8 },
  swim: { glide: 2.2, hover: 1.15, explore: 1.2, turn: 1.0, surface: 0.9, curious: 1.0, burst: 0.85 },
  glide: { hover: 1.85, idle: 1.35, rest: 1.2, curious: 1.15, swim: 0.9, reverse: 0.85, flare: 0.9 },
  turn: { swim: 2.1, glide: 1.35, explore: 1.25, hover: 0.9 },
  explore: { hover: 1.4, surface: 1.55, swim: 1.35, glide: 1.25, curious: 1.1, reverse: 0.9 },
  surface: { glide: 2.1, explore: 1.65, hover: 1.35, reverse: 0.95, rest: 0.85 },
  rest: { hover: 1.55, idle: 1.4, explore: 1.35, swim: 1.3, turn: 0.8 },
  curious: { hover: 1.45, flare: 1.5, reverse: 1.35, swim: 1.25, turn: 1.1 },
  flare: { hover: 1.65, glide: 1.35, turn: 1.25, reverse: 1.15, swim: 1.1 },
  burst: { glide: 5.5, hover: 1.35 },
  reverse: { turn: 1.75, hover: 1.45, swim: 1.25, curious: 1.15 },
};

export function sampleActionDuration(state: BettaBehaviorState, rng: () => number = Math.random): number {
  const [minD, maxD] = DURATION_RANGES[state];
  if (state === 'hover') {
    return HOVER_MIN_SEC + rng() * (HOVER_MAX_SEC - HOVER_MIN_SEC);
  }
  return Math.max(MIN_ACTION_DURATION * 0.85, minD + rng() * (maxD - minD));
}

export function sampleMoodDuration(rng: () => number = Math.random): number {
  return 22.0 + rng() * 20.0;
}

export function pickInitialMood(rng: () => number = Math.random): FishMood {
  return FISH_MOODS[Math.floor(rng() * FISH_MOODS.length)];
}

export function pickNextMood(current: FishMood, rng: () => number = Math.random): FishMood {
  const others = FISH_MOODS.filter((m) => m !== current);
  return others[Math.floor(rng() * others.length)];
}

function countRecentOccurrences(history: ReadonlyArray<BettaBehaviorState>, candidate: BettaBehaviorState, windowLen: number): number {
  let count = 0;
  const start = Math.max(0, history.length - windowLen);
  for (let i = start; i < history.length; i++) {
    if (history[i] === candidate) count += 1;
  }
  return count;
}

/**
 * Prevents back-to-back repeats, rare-event clustering, and A->B->A->B oscillation loops.
 */
export function isActionAllowed(
  history: ReadonlyArray<BettaBehaviorState>,
  candidate: BettaBehaviorState,
): boolean {
  const len = history.length;
  if (len === 0) return true;
  const last = history[len - 1];
  if (candidate === last) return false;

  if (len >= 3 && history[len - 2] === candidate && history[len - 3] === last) {
    return false;
  }

  if (RARE_STATES.has(candidate) && countRecentOccurrences(history, candidate, 3) >= 1) {
    return false;
  }

  return countRecentOccurrences(history, candidate, 5) < 2;
}

export function pickWeightedAutonomousAction(
  mood: FishMood,
  history: ReadonlyArray<BettaBehaviorState>,
  rng: () => number = Math.random,
): BettaBehaviorState {
  const last = history.length > 0 ? history[history.length - 1] : undefined;
  const allowed = STATE_WEIGHTS.filter((entry) => isActionAllowed(history, entry.name));
  const candidates =
    allowed.length > 0
      ? allowed
      : STATE_WEIGHTS.filter((entry) => entry.name !== last);

  let totalWeight = 0;
  const weights: number[] = [];
  for (const c of candidates) {
    const affinity = last ? (TRANSITION_AFFINITY[last]?.[c.name] ?? 0.55) : 1.0;
    const w = Math.max(0.05, c.base * c.moodMul[mood] * affinity);
    weights.push(w);
    totalWeight += w;
  }

  let r = rng() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i].name;
  }
  return candidates[candidates.length - 1].name;
}

export function buildInitialActionQueue(
  mood: FishMood,
  initialState: BettaBehaviorState,
  rng: () => number = Math.random,
): [BettaBehaviorState, BettaBehaviorState] {
  const first = pickWeightedAutonomousAction(mood, [initialState], rng);
  const second = pickWeightedAutonomousAction(mood, [initialState, first], rng);
  return [first, second];
}

export function advanceActionQueue(
  mood: FishMood,
  recentActions: BettaBehaviorState[],
  queue: [BettaBehaviorState, BettaBehaviorState],
  rng: () => number = Math.random,
): { next: BettaBehaviorState; nextQueue: [BettaBehaviorState, BettaBehaviorState] } {
  const next = isActionAllowed(recentActions, queue[0])
    ? queue[0]
    : pickWeightedAutonomousAction(mood, recentActions, rng);

  const afterNext = [...recentActions, next];
  const slot0 = isActionAllowed(afterNext, queue[1])
    ? queue[1]
    : pickWeightedAutonomousAction(mood, afterNext, rng);

  const afterSlot0 = [...afterNext, slot0];
  const slot1 = pickWeightedAutonomousAction(mood, afterSlot0, rng);

  return { next, nextQueue: [slot0, slot1] };
}

export function recordActorAction(recentActions: BettaBehaviorState[], action: BettaBehaviorState): void {
  recentActions.push(action);
  if (recentActions.length > 12) {
    recentActions.splice(0, recentActions.length - 12);
  }
}

export function getAutonomousPool(): ReadonlyArray<BettaBehaviorState> {
  return BETTA_AUTONOMOUS_STATES;
}
