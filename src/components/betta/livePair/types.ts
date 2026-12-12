import type React from 'react';

export type BettaQuality = 'auto' | 'high' | 'medium' | 'low';
export type ResolvedBettaQuality = Exclude<BettaQuality, 'auto'>;

export type FishMood = 'calm' | 'curious' | 'showy';

export type BettaBehaviorState =
  | 'idle'
  | 'hover'
  | 'swim'
  | 'glide'
  | 'turn'
  | 'explore'
  | 'surface'
  | 'rest'
  | 'curious'
  | 'flare'
  | 'burst'
  | 'reverse';

/** Aliases kept for internal module compatibility */
export type BettaActionName = BettaBehaviorState;
export type PairStateName = BettaBehaviorState;

export interface FishDebugSnapshot {
  action: BettaActionName;
  timeLeft: number;
  mood: FishMood;
  nextQueue: [BettaActionName, BettaActionName];
  speedBls: number;
  avgSpeedBls: number;
}

export interface BettaDebugInfo {
  tier: ResolvedBettaQuality;
  fps: number;
  simplified: boolean;
  errors: number;
  contextLost: boolean;
  action: BettaActionName;
  timeLeft: number;
  mood: FishMood;
  nextQueue: [BettaActionName, BettaActionName];
  speedBls: number;
  avgSpeedBls: number;
  betta: FishDebugSnapshot;
  female?: FishDebugSnapshot;
}

export interface DomSwimBounds {
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
}

export interface BettaHeroProps {
  quality?: BettaQuality;
  reducedMotion?: boolean;
  lang?: 'en' | 'ml';
  heroRef?: React.RefObject<HTMLElement | null>;
  textBlockRef?: React.RefObject<HTMLDivElement | null>;
  onAvailabilityChange?: (liveControlsAvailable: boolean) => void;
  onCollisionStackChange?: (stacked: boolean) => void;
  onReady?: () => void;
}

export const SPEED_FACTOR = 1.25;
export const SCALE = 0.65;
export const SPINE_SEGMENTS = 12;
export const SPINE_NODES = 32;
export const SL = 3.3 * SCALE;
export const SEG_LEN = SL / (SPINE_NODES - 1);
export const BASE_CAUDAL_RADIUS = 1.62 * 1.65 * SCALE;
export const FOV_DEG = 35;
export const FOV_RAD = (FOV_DEG * Math.PI) / 180;
export const BASE_CAM_DIST = 13.6;
export const FIXED_DT = 1 / 120;
export const MAX_STEPS_PER_FRAME = 8;

// 25% faster than previous calm aquarium baseline (units in world-units/s)
export const CRUISING_TARGET_BLS = 0.115 * SPEED_FACTOR;
export const BURST_TARGET_BLS = 0.23 * SPEED_FACTOR;
export const CRUISING_SPEED = CRUISING_TARGET_BLS * SL;
export const MAX_SPEED = BURST_TARGET_BLS * SL;
export const BURST_SPEED_RATIO = MAX_SPEED / Math.max(1e-5, CRUISING_SPEED);
export const MAX_FORCE = 0.85 * SCALE * SPEED_FACTOR;
export const TAIL_FREQ = 1.35 * SPEED_FACTOR;
export const FISH_MASS = 1.15;
export const ADDED_MASS_FORWARD = 0.22;
export const ADDED_MASS_LATERAL = 0.92;
export const DRAG_FORWARD = 0.62;
export const DRAG_LATERAL = 4.4;
export const MAX_TURN_RATE_RAD = 1.15 * SPEED_FACTOR;
export const ANGULAR_DAMPING = 0.88;
export const MAX_YAW_OFFSET = (14 * Math.PI) / 180;
export const MAX_PITCH_RAD = (20 * Math.PI) / 180;
export const TURN_DURATION = 1.8 / SPEED_FACTOR;
export const MIN_ACTION_DURATION = 2.0;
export const HOVER_MIN_SEC = 3.0;
export const HOVER_MAX_SEC = 10.0;
export const EYE_NODE = 3;

export const MAX_DYN_VERTS = 10000;
export const MAX_DYN_INDICES = 40000;

export interface BettaPalette {
  name: string;
  dorsal: [number, number, number];
  flank: [number, number, number];
  belly: [number, number, number];
  finBleed: [number, number, number];
  headDark: [number, number, number];
  headAccent: [number, number, number];
  scaleRim: [number, number, number];
  iridBase: Float32Array;
  iridShift: Float32Array;
  finRoot: Float32Array;
  finMid: Float32Array;
  finEdge: Float32Array;
  finLace: Float32Array;
  iris: Float32Array;
}

export type PairPalette = BettaPalette;

export const PALETTE_MALE: BettaPalette = {
  name: 'Deep Royal Sapphire',
  dorsal: [6, 28, 118],
  flank: [6, 76, 178],
  belly: [8, 36, 134],
  finBleed: [12, 52, 168],
  headDark: [9, 26, 74],
  headAccent: [16, 68, 158],
  scaleRim: [3, 14, 52],
  iridBase: new Float32Array([0.08, 0.60, 0.90]),
  iridShift: new Float32Array([0.28, 0.16, 0.76]),
  finRoot: new Float32Array([0.02, 0.06, 0.30]),
  finMid: new Float32Array([0.04, 0.24, 0.76]),
  finEdge: new Float32Array([0.16, 0.56, 0.90]),
  finLace: new Float32Array([0.012, 0.026, 0.14]),
  iris: new Float32Array([0.14, 0.46, 0.76]),
};

export const PALETTE_FEMALE: BettaPalette = {
  name: 'Orchid Rose Pearl',
  dorsal: [112, 26, 84],
  flank: [184, 58, 134],
  belly: [176, 102, 146],
  finBleed: [158, 34, 106],
  headDark: [74, 22, 58],
  headAccent: [148, 54, 114],
  scaleRim: [54, 14, 42],
  iridBase: new Float32Array([0.92, 0.46, 0.78]),
  iridShift: new Float32Array([0.44, 0.62, 0.96]),
  finRoot: new Float32Array([0.30, 0.05, 0.19]),
  finMid: new Float32Array([0.78, 0.18, 0.52]),
  finEdge: new Float32Array([0.96, 0.58, 0.82]),
  finLace: new Float32Array([0.16, 0.024, 0.10]),
  iris: new Float32Array([0.84, 0.42, 0.68]),
};

export const BETTA_AUTONOMOUS_STATES: ReadonlyArray<BettaBehaviorState> = [
  'idle',
  'hover',
  'swim',
  'glide',
  'turn',
  'explore',
  'surface',
  'rest',
  'curious',
  'flare',
  'burst',
  'reverse',
];

export const MALE_AUTONOMOUS_STATES = BETTA_AUTONOMOUS_STATES;

export interface SpineNode {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface BodyProfilePoint {
  dH: number;
  vH: number;
  w: number;
}

export interface SwimBox {
  x: number;
  y: number;
  z: number;
  centerX: number;
  centerY: number;
  halfW: number;
  halfH: number;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
}

export interface PointerTracker {
  x: number;
  y: number;
  ndcX: number;
  ndcY: number;
  prevX: number;
  prevY: number;
  speed: number;
  active: boolean;
  lastActive: number;
  followCooldownUntil: number;
}

export interface WaterMote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  alpha: number;
  size: number;
  isBubble?: boolean;
}

export interface SurfaceRipple {
  x: number;
  y: number;
  z: number;
  age: number;
  strength: number;
}

export type Quat4 = [number, number, number, number];

export interface FishActorState {
  pos: [number, number, number];
  /** World-units per second velocity vector */
  vel: [number, number, number];
  /** Smooth unit quaternion [x, y, z, w] driving 3D fish orientation */
  orientation: Quat4;
  yaw: number;
  pitch: number;
  roll: number;
  yawVel: number;
  targetYaw: number;
  targetPitch: number;
  targetRoll: number;
  facingDir: number;
  turnCooldown: number;
  turnSquash: number;
  swimCycle: number;
  tailBeatFreq: number;
  tailBeatAmp: number;
  thrustLevel: number;
  burstTimer: number;
  burstCooldown: number;
  swimBladder: number;
  pecBrake: number;
  pecReverse: number;
  breathPhase: number;
  mouthOpen: number;
  gillPump: number;
  flare: number;
  dorsalLift: number;
  shudder: number;
  cBend: number;
  archOffset: number;
  finDroop: number;
  tailFanSpread: number;
  pecFlutterMult: number;
  eyeYaw: number;
  eyePitch: number;
  eyeScanX: number;
  eyeScanY: number;
  mood: FishMood;
  moodTimer: number;
  recentActions: BettaBehaviorState[];
  actionQueue: [BettaBehaviorState, BettaBehaviorState];
  state: BettaBehaviorState;
  prevState: BettaBehaviorState | '';
  stateTimer: number;
  stateElapsed: number;
  blendDuration: number;
  blendAlpha: number;
  subPhase: number;
  subCount: number;
  patrolPhase: number;
  wanderTimer: number;
  patrolSpeed: number;
  patrolFreqY: number;
  driftSeed: number;
  arcSign: number;
  target: [number, number, number];
  speedSumBls: number;
  speedSamples: number;
  speedSampleTime: number;
  flareBoostTimer: number;
  pointerFollowTimer: number;
  inspectMoteIdx: number;
  depthLane: number;
  safetyOverride: boolean;
}

export interface ActorTextureSet {
  a: WebGLTexture | null;
  n: WebGLTexture | null;
  r: WebGLTexture | null;
  f: WebGLTexture | null;
}

export interface BodyMeshBuffers {
  posBuf: WebGLBuffer | null;
  normBuf: WebGLBuffer | null;
  uvBuf: WebGLBuffer | null;
  skinBuf: WebGLBuffer | null;
  idxBuf: WebGLBuffer | null;
  bodyAndInnerEyeEnd: number;
  corneaEnd: number;
}

export function clampVal(v: number, minV: number, maxV: number): number {
  return Math.max(minV, Math.min(maxV, v));
}

export function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function clampToSwimBox(
  pt: [number, number, number],
  swimBox: SwimBox,
  scaleFactor = 1.0,
): [number, number, number] {
  const bx = swimBox.x * scaleFactor;
  const by = swimBox.y * scaleFactor;
  const bz = swimBox.z * scaleFactor;
  pt[0] = clampVal(pt[0], swimBox.centerX - bx, swimBox.centerX + bx);
  pt[1] = clampVal(pt[1], swimBox.centerY - by, swimBox.centerY + by);
  pt[2] = clampVal(pt[2], -bz, bz);
  return pt;
}
