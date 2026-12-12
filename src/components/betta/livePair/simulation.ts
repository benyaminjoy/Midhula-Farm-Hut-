import {
  advanceActionQueue,
  buildInitialActionQueue,
  pickInitialMood,
  pickNextMood,
  pickWeightedAutonomousAction,
  recordActorAction,
  sampleActionDuration,
  sampleMoodDuration,
} from './behavior';
import { buildActorFins, stepActorFins, type ActorFinBundle } from './cloth';
import { PairMat4 } from './shaders';
import {
  ADDED_MASS_FORWARD,
  ADDED_MASS_LATERAL,
  BASE_CAM_DIST,
  BASE_CAUDAL_RADIUS,
  CRUISING_SPEED,
  DRAG_FORWARD,
  DRAG_LATERAL,
  FISH_MASS,
  FIXED_DT,
  FOV_RAD,
  MAX_FORCE,
  MAX_PITCH_RAD,
  MAX_SPEED,
  MAX_TURN_RATE_RAD,
  PALETTE_FEMALE,
  PALETTE_MALE,
  SCALE,
  SEG_LEN,
  SL,
  SPEED_FACTOR,
  SPINE_NODES,
  SPINE_SEGMENTS,
  TAIL_FREQ,
  clampToSwimBox,
  clampVal,
  normalizeAngle,
  type ActorTextureSet,
  type BettaBehaviorState,
  type BettaPalette,
  type DomSwimBounds,
  type FishActorState,
  type FishDebugSnapshot,
  type PointerTracker,
  type Quat4,
  type SpineNode,
  type SurfaceRipple,
  type SwimBox,
  type WaterMote,
} from './types';

export interface FishActor {
  id: 'male' | 'female';
  scale: number;
  finMul: number;
  tailMul: number;
  palette: BettaPalette;
  fish: FishActorState;
  physSpine: SpineNode[];
  spineNodes: SpineNode[];
  spinePosUpload: Float32Array;
  spineRotUpload: Float32Array;
  fins: ActorFinBundle;
  tex: ActorTextureSet | null;
}

export interface BettaSimWorld {
  actor: FishActor;
  female: FishActor;
  actors: [FishActor, FishActor];
  swimBox: SwimBox;
  cameraDistance: number;
  pointer: PointerTracker;
  smoothedPointer: { x: number; y: number };
  waterMotes: WaterMote[];
  surfaceRipple: SurfaceRipple;
  bubbleTimer: number;
  initializedPos: boolean;
  visitHeatmap: Float32Array;
  lapPattern: number;
}

export type PairSimWorld = BettaSimWorld;

const PHYS_SEG_LEN = SL / (SPINE_SEGMENTS - 1);

function smoothFactor(ratePerSec: number, dt: number): number {
  return 1 - Math.exp(-ratePerSec * dt);
}

function quatMul(a: Quat4, b: Quat4): Quat4 {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/**
 * Unit quaternion matching Ry(-yaw) * Rz(pitch) * Rx(roll) used by GPU skinning & ClothFin.
 */
export function quatFromBettaEuler(yaw: number, pitch: number, roll: number): Quat4 {
  const qy: Quat4 = [0, Math.sin(yaw * 0.5), 0, Math.cos(yaw * 0.5)];
  const qz: Quat4 = [0, 0, Math.sin(pitch * 0.5), Math.cos(pitch * 0.5)];
  const qx: Quat4 = [Math.sin(roll * 0.5), 0, 0, Math.cos(roll * 0.5)];
  const q = quatMul(quatMul(qy, qz), qx);
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

export function quatToBettaEuler(q: readonly [number, number, number, number]): [number, number, number] {
  const [x, y, z, w] = q;
  const r00 = 1 - 2 * (y * y + z * z);
  const r10 = 2 * (x * y + w * z);
  const r20 = 2 * (x * z - w * y);
  const r11 = 1 - 2 * (x * x + z * z);
  const r12 = 2 * (y * z - w * x);

  const pitch = Math.asin(clampVal(r10, -0.99999, 0.99999));
  const yaw = Math.atan2(-r20, r00);
  const roll = Math.atan2(-r12, r11);
  return [yaw, pitch, roll];
}

export function quatAngleBetween(
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number],
): number {
  const dot = clampVal(Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]), 0, 1);
  return 2 * Math.acos(dot);
}

export function quatSlerp(
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number],
  t: number,
): Quat4 {
  const u = clampVal(t, 0, 1);
  let bx = b[0];
  let by = b[1];
  let bz = b[2];
  let bw = b[3];
  let dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;

  if (dot < 0) {
    dot = -dot;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }

  let s0: number;
  let s1: number;
  if (dot > 0.9995) {
    s0 = 1 - u;
    s1 = u;
  } else {
    const theta0 = Math.acos(clampVal(dot, -1, 1));
    const sinTheta0 = Math.sin(theta0);
    const theta = theta0 * u;
    s0 = Math.cos(theta) - (dot * Math.sin(theta)) / sinTheta0;
    s1 = Math.sin(theta) / sinTheta0;
  }

  const rx = s0 * a[0] + s1 * bx;
  const ry = s0 * a[1] + s1 * by;
  const rz = s0 * a[2] + s1 * bz;
  const rw = s0 * a[3] + s1 * bw;
  const len = Math.hypot(rx, ry, rz, rw) || 1;
  return [rx / len, ry / len, rz / len, rw / len];
}

function makeSpineChain(count: number, segLen: number, px: number, py: number, pz: number, yaw: number): SpineNode[] {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  return Array.from({ length: count }, (_, i) => ({
    x: px - cosY * i * segLen,
    y: py,
    z: pz + sinY * i * segLen,
    yaw,
    pitch: 0.02,
  }));
}

function resetActorSpine(actor: FishActor): void {
  const { fish, physSpine, spineNodes } = actor;
  const cosY = Math.cos(fish.yaw);
  const sinY = Math.sin(fish.yaw);
  for (let i = 0; i < SPINE_SEGMENTS; i++) {
    const n = physSpine[i];
    n.x = fish.pos[0] - cosY * i * PHYS_SEG_LEN;
    n.y = fish.pos[1];
    n.z = fish.pos[2] + sinY * i * PHYS_SEG_LEN;
    n.yaw = fish.yaw;
    n.pitch = fish.pitch;
  }
  for (let i = 0; i < SPINE_NODES; i++) {
    const n = spineNodes[i];
    n.x = fish.pos[0] - cosY * i * SEG_LEN;
    n.y = fish.pos[1];
    n.z = fish.pos[2] + sinY * i * SEG_LEN;
    n.yaw = fish.yaw;
    n.pitch = fish.pitch;
  }
}

function getHeatmapCell(wx: number, wy: number, swimBox: SwimBox): [number, number, number] {
  const nx = clampVal((wx - swimBox.centerX) / Math.max(0.2, 2 * swimBox.x) + 0.5, 0, 0.999);
  const ny = clampVal((wy - swimBox.centerY) / Math.max(0.2, 2 * swimBox.y) + 0.5, 0, 0.999);
  const col = Math.floor(nx * 4);
  const row = Math.floor(ny * 4);
  return [col, row, row * 4 + col];
}

function recordVisitHeatmap(world: BettaSimWorld, dt: number): void {
  const { actors, swimBox, visitHeatmap } = world;
  const share = dt / Math.max(1, actors.length);
  for (const a of actors) {
    const midX = a.fish.pos[0] - Math.cos(a.fish.yaw) * SL * 0.25;
    const [, , idx] = getHeatmapCell(midX, a.fish.pos[1], swimBox);
    visitHeatmap[idx] += share;
  }
}

function getQuadrantVisits(visitHeatmap: Float32Array, qx: 0 | 1, qy: 0 | 1): number {
  const c0 = qx * 2;
  const r0 = qy * 2;
  return (
    visitHeatmap[r0 * 4 + c0] +
    visitHeatmap[r0 * 4 + c0 + 1] +
    visitHeatmap[(r0 + 1) * 4 + c0] +
    visitHeatmap[(r0 + 1) * 4 + c0 + 1]
  );
}

const QUAD_LIST: ReadonlyArray<[0 | 1, 0 | 1]> = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];

function isLandscapeBox(swimBox: SwimBox): boolean {
  return swimBox.halfW > swimBox.halfH * 1.05;
}

function getPreferredHomeX(swimBox: SwimBox): number {
  return swimBox.centerX + swimBox.x * (isLandscapeBox(swimBox) ? 0.44 : 0.12);
}

function pickLeastVisitedQuadrant(
  world: BettaSimWorld,
  curQx: 0 | 1,
  curQy: 0 | 1,
  preferOpposite: boolean,
): [0 | 1, 0 | 1] {
  const landscape = isLandscapeBox(world.swimBox);
  let chosenQuad = QUAD_LIST[1];
  let bestScore = Infinity;
  for (let i = 0; i < QUAD_LIST.length; i++) {
    const q = QUAD_LIST[(i + world.lapPattern) % QUAD_LIST.length];
    const [qx, qy] = q;
    const isSame = qx === curQx && qy === curQy;
    const isOpposite = qx !== curQx && qy !== curQy;
    const visits = getQuadrantVisits(world.visitHeatmap, qx, qy);
    const returnRightBonus = landscape && curQx === 0 && qx === 1 ? -4.5 : 0;
    const weightedVisits = landscape ? (qx === 1 ? visits * 0.2 : visits * 1.65 + 4.5) : visits;
    const score = weightedVisits + returnRightBonus + (isSame ? 4.6 : 0) + (preferOpposite && isOpposite ? -1.1 : 0) + Math.random() * 0.35;
    if (score < bestScore) {
      bestScore = score;
      chosenQuad = q;
    }
  }
  return chosenQuad;
}

function getQuadrantXSpan(landscape: boolean, signX: number): [number, number, number] {
  if (!landscape) return [0.24, 0.64, 0.56];
  return signX > 0 ? [0.08, 0.82, 0.56] : [0.08, 0.48, 0.32];
}

function pickHeatBiasedTarget(
  world: BettaSimWorld,
  actor: FishActor,
  spread = 0.84,
  minDistance = 0,
): [number, number, number] {
  const { swimBox, visitHeatmap } = world;
  const curQx: 0 | 1 = actor.fish.pos[0] >= swimBox.centerX ? 1 : 0;
  const curQy: 0 | 1 = actor.fish.pos[1] >= swimBox.centerY ? 1 : 0;
  const chosenQuad = pickLeastVisitedQuadrant(world, curQx, curQy, minDistance > 0);

  const signX = chosenQuad[0] === 0 ? -1 : 1;
  const signY = chosenQuad[1] === 0 ? -1 : 1;
  const [xMinFrac, xSpanFrac, fallbackFrac] = getQuadrantXSpan(isLandscapeBox(swimBox), signX);
  let bestPt: [number, number, number] = [
    swimBox.centerX + signX * fallbackFrac * swimBox.x,
    swimBox.centerY + signY * 0.56 * swimBox.y,
    actor.fish.depthLane,
  ];
  let bestCellScore = Infinity;

  for (let sample = 0; sample < 4; sample++) {
    const candX = clampVal(
      swimBox.centerX + signX * (xMinFrac + Math.random() * xSpanFrac) * spread * swimBox.x,
      swimBox.centerX - swimBox.x * 0.9,
      swimBox.centerX + swimBox.x * 0.9,
    );
    const candY = clampVal(
      swimBox.centerY + signY * (0.22 + Math.random() * 0.64) * spread * swimBox.y,
      swimBox.centerY - swimBox.y * 0.88,
      swimBox.centerY + swimBox.y * 0.88,
    );
    const candZ = clampVal(
      actor.fish.depthLane + (Math.random() * 2 - 1) * swimBox.z * 0.45,
      -swimBox.z * 0.68,
      swimBox.z * 0.68,
    );
    const d = Math.hypot(candX - actor.fish.pos[0], candY - actor.fish.pos[1]);
    if (d < minDistance) continue;
    const [, , cell] = getHeatmapCell(candX, candY, swimBox);
    const score = visitHeatmap[cell] + Math.random() * 0.25;
    if (score < bestCellScore) {
      bestCellScore = score;
      bestPt = [candX, candY, candZ];
    }
  }

  actor.fish.arcSign = Math.random() > 0.5 ? 1 : -1;
  world.lapPattern = (world.lapPattern + 1) % 4;
  return bestPt;
}

function makeFishState(px: number, py: number, pz: number, dir: number, depthLane = 0.08): FishActorState {
  const mood = pickInitialMood();
  const initialState = pickWeightedAutonomousAction(mood, []);
  const queue = buildInitialActionQueue(mood, initialState);
  const startYaw = dir > 0 ? 0.06 : Math.PI - 0.06;
  const startPitch = 0.02;
  const orientation = quatFromBettaEuler(startYaw, startPitch, 0);

  return {
    pos: [px, py, pz],
    vel: [0, 0, 0],
    orientation,
    yaw: startYaw,
    pitch: startPitch,
    roll: 0,
    yawVel: 0,
    targetYaw: startYaw,
    targetPitch: startPitch,
    targetRoll: 0,
    facingDir: dir,
    turnCooldown: 0,
    turnSquash: 0,
    swimCycle: Math.random() * Math.PI * 2,
    tailBeatFreq: TAIL_FREQ * 0.85,
    tailBeatAmp: 0.32,
    thrustLevel: initialState === 'swim' ? 0.45 : 0.06,
    burstTimer: 0,
    burstCooldown: 6.0,
    swimBladder: 0.0,
    pecBrake: 0.0,
    pecReverse: 0.0,
    breathPhase: Math.random() * Math.PI * 2,
    mouthOpen: 0.14,
    gillPump: 0,
    flare: 0.24,
    dorsalLift: 0.2,
    shudder: 0,
    cBend: 0,
    archOffset: 0,
    finDroop: 0,
    tailFanSpread: 0.25,
    pecFlutterMult: 1.0,
    eyeYaw: 0,
    eyePitch: 0,
    eyeScanX: 0,
    eyeScanY: 0,
    mood,
    moodTimer: sampleMoodDuration(),
    recentActions: [initialState],
    actionQueue: queue,
    state: initialState,
    prevState: '',
    stateTimer: sampleActionDuration(initialState),
    stateElapsed: 0,
    blendDuration: 1.2,
    blendAlpha: 1.0,
    subPhase: 0,
    subCount: 0,
    patrolPhase: Math.random() * Math.PI * 2,
    wanderTimer: 4.5 + Math.random() * 3.0,
    patrolSpeed: 0.78 + Math.random() * 0.24,
    patrolFreqY: 0.55 + Math.random() * 0.55,
    driftSeed: Math.random() * 100,
    arcSign: Math.random() > 0.5 ? 1 : -1,
    target: [px, py, pz],
    speedSumBls: 0,
    speedSamples: 0,
    speedSampleTime: 0,
    flareBoostTimer: 0,
    pointerFollowTimer: 0,
    inspectMoteIdx: 0,
    depthLane,
    safetyOverride: false,
  };
}

function buildFishActor(
  id: 'male' | 'female',
  px: number,
  py: number,
  pz: number,
  dir: number,
  scale: number,
  finMul: number,
  tailMul: number,
  palette: BettaPalette,
): FishActor {
  const fish = makeFishState(px, py, pz, dir, pz);
  return {
    id,
    scale,
    finMul,
    tailMul,
    palette,
    fish,
    physSpine: makeSpineChain(SPINE_SEGMENTS, PHYS_SEG_LEN, fish.pos[0], fish.pos[1], fish.pos[2], fish.yaw),
    spineNodes: makeSpineChain(SPINE_NODES, SEG_LEN, fish.pos[0], fish.pos[1], fish.pos[2], fish.yaw),
    spinePosUpload: new Float32Array(SPINE_NODES * 4),
    spineRotUpload: new Float32Array(SPINE_NODES * 4),
    fins: buildActorFins(true),
    tex: null,
  };
}

export function createBettaSimWorld(): BettaSimWorld {
  const male = buildFishActor('male', 2.4, 0.35, 0.24, -1, 1.0, 1.0, 1.0, PALETTE_MALE);
  const female = buildFishActor('female', 1.15, -0.45, -0.24, 1, 0.82, 0.56, 0.48, PALETTE_FEMALE);

  const waterMotes: WaterMote[] = Array.from({ length: 30 }, (_, idx) => ({
    x: (Math.random() - 0.5) * 9.0,
    y: (Math.random() - 0.5) * 6.0,
    z: (Math.random() - 0.5) * 3.8,
    vx: 0,
    vy: (0.018 + Math.random() * 0.032) * SPEED_FACTOR,
    vz: 0,
    alpha: 0.14 + Math.random() * 0.24,
    size: 1.5 + Math.random() * 2.1,
    isBubble: idx >= 26,
  }));

  return {
    actor: male,
    female,
    actors: [male, female],
    swimBox: {
      x: 4.5,
      y: 2.2,
      z: 0.85,
      centerX: 0.0,
      centerY: 0.0,
      halfW: 7.4,
      halfH: 4.2,
      uMin: 0.05,
      uMax: 0.95,
      vMin: 0.08,
      vMax: 0.92,
    },
    cameraDistance: BASE_CAM_DIST,
    pointer: {
      x: 2.6,
      y: 0.1,
      ndcX: 0.45,
      ndcY: 0,
      prevX: 2.6,
      prevY: 0.1,
      speed: 0,
      active: false,
      lastActive: 0,
      followCooldownUntil: 0,
    },
    smoothedPointer: { x: 2.6, y: 0.1 },
    waterMotes,
    surfaceRipple: { x: 2.6, y: 1.3, z: 0.08, age: 10, strength: 0 },
    bubbleTimer: 5.5,
    initializedPos: false,
    visitHeatmap: new Float32Array(16),
    lapPattern: 0,
  };
}

export const createPairSimWorld = createBettaSimWorld;

export function buildFishDebugSnapshot(actor: FishActor): FishDebugSnapshot {
  const { fish } = actor;
  const speedUnitsPerSec = Math.hypot(fish.vel[0], fish.vel[1], fish.vel[2]);
  const speedBls = Math.round((speedUnitsPerSec / SL) * 100) / 100;
  const avgSpeedBls =
    fish.speedSampleTime > 0
      ? Math.round((fish.speedSumBls / fish.speedSampleTime) * 100) / 100
      : speedBls;
  return {
    action: fish.state,
    timeLeft: Math.max(0, Math.round(fish.stateTimer * 10) / 10),
    mood: fish.mood,
    nextQueue: [fish.actionQueue[0], fish.actionQueue[1]],
    speedBls,
    avgSpeedBls,
  };
}

export function recomputeBettaSwimBox(
  world: BettaSimWorld,
  width: number,
  height: number,
  domBounds?: DomSwimBounds,
): void {
  const aspect = width / Math.max(1, height);
  const isLandscape = aspect >= 1.05;
  const uMin = domBounds ? clampVal(domBounds.uMin, 0.03, 0.82) : 0.05;
  const uMax = domBounds ? clampVal(domBounds.uMax, uMin + 0.14, 0.97) : 0.95;
  const vMin = domBounds ? clampVal(domBounds.vMin, 0.05, 0.82) : 0.08;
  const vMax = domBounds ? clampVal(domBounds.vMax, vMin + 0.14, 0.95) : 0.92;
  const uSpan = uMax - uMin;
  const vSpan = vMax - vMin;

  const totalFishLen = SL + BASE_CAUDAL_RADIUS * 1.18;
  const requiredHalfW = (totalFishLen * (isLandscape ? 1.85 : 1.55)) / (2.0 * uSpan);
  const requiredHalfH = Math.max(requiredHalfW / Math.max(0.25, aspect), (2.7 * 1.48) / (2.0 * vSpan));
  const tanHalfFov = Math.tan(FOV_RAD * 0.5);
  const dist = clampVal(Math.max(BASE_CAM_DIST, requiredHalfH / tanHalfFov), BASE_CAM_DIST, 32.0);

  world.cameraDistance = dist;
  const halfH = tanHalfFov * dist;
  const halfW = halfH * aspect;

  const { swimBox, actor } = world;
  swimBox.halfW = halfW;
  swimBox.halfH = halfH;
  swimBox.uMin = uMin;
  swimBox.uMax = uMax;
  swimBox.vMin = vMin;
  swimBox.vMax = vMax;
  swimBox.centerX = (uMin + uMax - 1.0) * halfW;
  swimBox.centerY = (vMin + vMax - 1.0) * halfH;
  const boxHalfW = uSpan * halfW;
  const boxHalfH = vSpan * halfH;
  swimBox.x = Math.max(0.65, boxHalfW - totalFishLen * 0.44);
  swimBox.y = Math.max(0.45, boxHalfH - 1.15);
  swimBox.z = 0.85;

  if (!world.initializedPos) {
    world.initializedPos = true;
    const { female } = world;
    actor.fish.pos = [
      swimBox.centerX + (isLandscape ? 0.42 + Math.random() * 0.16 : 0.18) * swimBox.x,
      swimBox.centerY + (0.14 + Math.random() * 0.18) * swimBox.y,
      actor.fish.depthLane,
    ];
    female.fish.pos = [
      swimBox.centerX + (isLandscape ? 0.18 + Math.random() * 0.16 : -0.18) * swimBox.x,
      swimBox.centerY - (0.24 + Math.random() * 0.16) * swimBox.y,
      female.fish.depthLane,
    ];
    for (const a of world.actors) {
      a.fish.target = pickHeatBiasedTarget(world, a, 0.88);
      resetActorSpine(a);
    }
    world.smoothedPointer.x = swimBox.centerX;
    world.smoothedPointer.y = swimBox.centerY;
    return;
  }

  for (const a of world.actors) {
    clampToSwimBox(a.fish.target, swimBox, 0.9);
    a.fish.safetyOverride = true;
  }
}

export const recomputePairSwimBox = recomputeBettaSwimBox;

export function beginSmoothTurnToward(fish: FishActorState, desiredYaw: number): void {
  fish.targetYaw = normalizeAngle(desiredYaw);
  fish.turnCooldown = 1.6;
}

function pickVerticalTarget(world: BettaSimWorld, fish: FishActorState, toSurface: boolean): [number, number, number] {
  const { swimBox } = world;
  const landscape = isLandscapeBox(swimBox);
  const homeX = getPreferredHomeX(swimBox);
  const minX = landscape ? swimBox.centerX - swimBox.x * 0.08 : swimBox.centerX - swimBox.x * 0.8;
  const maxX = swimBox.centerX + swimBox.x * 0.84;
  const baseX = landscape ? fish.pos[0] + (homeX - fish.pos[0]) * 0.36 : fish.pos[0];

  if (toSurface) {
    return [
      clampVal(baseX + fish.facingDir * swimBox.x * 0.2, minX, maxX),
      clampVal(swimBox.centerY + swimBox.y * 0.76, swimBox.centerY - swimBox.y * 0.5, swimBox.centerY + swimBox.y * 0.84),
      fish.depthLane + (Math.random() - 0.5) * swimBox.z * 0.2,
    ];
  }
  const goUp = fish.pos[1] < swimBox.centerY;
  const targetY = swimBox.centerY + (goUp ? 1 : -1) * (0.45 + Math.random() * 0.36) * swimBox.y;
  return [
    clampVal(baseX + (Math.random() - 0.5) * swimBox.x * 0.55, minX, maxX),
    clampVal(targetY, swimBox.centerY - swimBox.y * 0.84, swimBox.centerY + swimBox.y * 0.84),
    fish.depthLane + (Math.random() - 0.5) * swimBox.z * 0.35,
  ];
}

function pickTurnTarget(swimBox: SwimBox, fish: FishActorState): [number, number, number] {
  const awayY = fish.pos[1] >= swimBox.centerY ? -1 : 1;
  let targetX: number;
  if (isLandscapeBox(swimBox)) {
    const relX = (fish.pos[0] - swimBox.centerX) / Math.max(0.1, swimBox.x);
    if (relX > 0.62) {
      targetX = swimBox.centerX + (0.04 + Math.random() * 0.36) * swimBox.x;
    } else if (relX < 0.14) {
      targetX = swimBox.centerX + (0.34 + Math.random() * 0.48) * swimBox.x;
    } else {
      targetX = swimBox.centerX + (0.12 + Math.random() * 0.68) * swimBox.x;
    }
  } else {
    const awayX = fish.pos[0] >= swimBox.centerX ? -1 : 1;
    targetX = swimBox.centerX + awayX * (0.35 + Math.random() * 0.45) * swimBox.x;
  }
  return [
    clampVal(targetX, swimBox.centerX - swimBox.x * 0.84, swimBox.centerX + swimBox.x * 0.84),
    clampVal(swimBox.centerY + awayY * (0.28 + Math.random() * 0.48) * swimBox.y, swimBox.centerY - swimBox.y * 0.82, swimBox.centerY + swimBox.y * 0.82),
    fish.depthLane + (Math.random() - 0.5) * swimBox.z * 0.25,
  ];
}

function pickCalmStateTarget(
  swimBox: SwimBox,
  fish: FishActorState,
  newState: BettaBehaviorState,
): [number, number, number] {
  const landscape = isLandscapeBox(swimBox);
  const homeX = getPreferredHomeX(swimBox);

  if (newState === 'rest') {
    const restX = landscape ? fish.pos[0] + (homeX - fish.pos[0]) * 0.48 : fish.pos[0];
    const minX = landscape ? swimBox.centerX + swimBox.x * 0.06 : swimBox.centerX - swimBox.x * 0.78;
    return [
      clampVal(restX + (Math.random() - 0.5) * swimBox.x * 0.26, minX, swimBox.centerX + swimBox.x * 0.82),
      clampVal(swimBox.centerY - swimBox.y * (0.35 + Math.random() * 0.35), swimBox.centerY - swimBox.y * 0.78, swimBox.centerY + swimBox.y * 0.2),
      fish.depthLane,
    ];
  }

  if (newState === 'glide') {
    const headingLeft = landscape && fish.pos[0] < swimBox.centerX && Math.cos(fish.yaw) < 0;
    const glideScale = headingLeft ? 0.22 : 0.55;
    return clampToSwimBox(
      [fish.pos[0] + Math.cos(fish.yaw) * swimBox.x * glideScale, fish.pos[1] + Math.sin(fish.pitch) * swimBox.y * 0.45, fish.depthLane],
      swimBox,
      0.84,
    );
  }

  if (newState === 'reverse') {
    const backDist = 0.32 * SL;
    return clampToSwimBox(
      [fish.pos[0] - Math.cos(fish.yaw) * backDist, fish.pos[1] + (Math.random() - 0.5) * 0.14 * SCALE, fish.depthLane],
      swimBox,
      0.82,
    );
  }

  const calmX = landscape && fish.pos[0] < swimBox.centerX
    ? fish.pos[0] + (homeX - fish.pos[0]) * 0.32
    : fish.pos[0] + Math.cos(fish.yaw) * 0.24 * SCALE;
  return clampToSwimBox(
    [calmX, fish.pos[1] + (Math.random() - 0.5) * 0.22 * SCALE, newState === 'curious' ? 0.22 : fish.depthLane],
    swimBox,
    0.82,
  );
}

function enterStateTarget(world: BettaSimWorld, actor: FishActor, newState: BettaBehaviorState): void {
  const { fish } = actor;
  const { swimBox } = world;
  if (newState === 'swim' || newState === 'burst') {
    fish.patrolPhase = Math.random() * Math.PI * 2;
    const minDist = Math.hypot(swimBox.x, swimBox.y) * 0.36;
    fish.target = pickHeatBiasedTarget(world, actor, 0.86, minDist);
    const shouldBurst = newState === 'burst' || (fish.burstCooldown <= 0 && Math.random() < 0.18);
    fish.burstTimer = shouldBurst ? 1.05 + Math.random() * 0.45 : 0;
    if (shouldBurst) fish.burstCooldown = 14.0 + Math.random() * 10.0;
    return;
  }

  if (newState === 'explore' || newState === 'surface') {
    fish.target = pickVerticalTarget(world, fish, newState === 'surface');
    return;
  }

  if (newState === 'turn') {
    fish.target = pickTurnTarget(swimBox, fish);
    fish.turnCooldown = 2.0;
    return;
  }

  fish.target = pickCalmStateTarget(swimBox, fish, newState);
}

export function enterActorState(
  world: BettaSimWorld,
  actor: FishActor,
  newState: BettaBehaviorState,
  durationOverride?: number,
): void {
  const { fish } = actor;
  const { swimBox } = world;
  fish.prevState = fish.state;
  fish.state = newState;
  fish.stateElapsed = 0;
  fish.blendDuration = newState === 'glide' || newState === 'turn' ? 0.9 : 1.35;
  fish.blendAlpha = 0.0;
  fish.subPhase = 0;
  fish.subCount = 0;
  fish.patrolSpeed = 0.76 + Math.random() * 0.26;
  fish.patrolFreqY = 0.55 + Math.random() * 0.55;
  fish.wanderTimer = 4.2 + Math.random() * 3.0;
  fish.stateTimer = durationOverride ?? sampleActionDuration(newState);
  if (newState !== 'swim' && newState !== 'burst') fish.burstTimer = 0;
  recordActorAction(fish.recentActions, newState);

  enterStateTarget(world, actor, newState);
  clampToSwimBox(fish.target, swimBox, 0.86);
}

export function pickNextWeightedState(world: BettaSimWorld, actor: FishActor): void {
  const { fish } = actor;
  const { next, nextQueue } = advanceActionQueue(
    fish.mood,
    fish.recentActions,
    fish.actionQueue,
  );
  fish.actionQueue = nextQueue;
  enterActorState(world, actor, next);
}

/** Gentle tap startles the pair into brief swim bursts that decelerate smoothly into glides. */
export function triggerTapReaction(world: BettaSimWorld): void {
  const { pointer, swimBox } = world;
  for (const a of world.actors) {
    const { fish } = a;
    const dx = fish.pos[0] - pointer.x;
    const dy = fish.pos[1] - pointer.y;
    const d = Math.hypot(dx, dy) || 1;
    fish.target = clampToSwimBox(
      [
        fish.pos[0] + (dx / d) * swimBox.x * 0.65,
        fish.pos[1] + (dy / d) * swimBox.y * 0.5,
        fish.depthLane,
      ],
      swimBox,
      0.86,
    );
    enterActorState(world, a, 'swim', 2.4 + Math.random() * 0.8);
    fish.burstTimer = 1.15;
  }
}

/** Double click or long press triggers a calm flaring display for the male and curious hover for the female. */
export function triggerLongFlareDisplay(world: BettaSimWorld): void {
  const { actor, female } = world;
  actor.fish.flareBoostTimer = 4.8 + Math.random() * 1.4;
  enterActorState(world, actor, 'hover', 4.8 + Math.random() * 1.4);
  female.fish.flareBoostTimer = 2.6 + Math.random() * 1.0;
  enterActorState(world, female, 'curious', 3.6 + Math.random() * 1.2);
}

interface StateGoals {
  flare: number;
  dorsalLift: number;
  shimmer: number;
  cBend: number;
  arch: number;
  droop: number;
  tailFan: number;
  pecMult: number;
  pecBrake: number;
  pecReverse: number;
  mouth: number;
  breathFreq: number;
  tailFreq: number;
  tailAmp: number;
  thrustScale: number;
  desiredPitch: number;
  desiredRoll: number;
  eyeFocus: [number, number, number];
}

function advanceSwimmingTarget(world: BettaSimWorld, actor: FishActor, dt: number): void {
  const { fish } = actor;
  fish.wanderTimer -= dt;
  const dist = Math.hypot(fish.target[0] - fish.pos[0], fish.target[1] - fish.pos[1]);
  if (dist < 0.38 || fish.wanderTimer <= 0) {
    const minDist = Math.hypot(world.swimBox.x, world.swimBox.y) * 0.34;
    fish.target = pickHeatBiasedTarget(world, actor, 0.86, minDist);
    fish.wanderTimer = 4.5 + Math.random() * 3.0;
  }
}

function applyCursorCuriosityGoal(world: BettaSimWorld, actor: FishActor, g: StateGoals): boolean {
  const { pointer, smoothedPointer } = world;
  const { fish } = actor;
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  const stale = pointer.lastActive > 0 && now - pointer.lastActive > 3500;
  if (!pointer.active || stale || fish.pointerFollowTimer <= 0) return false;

  const dx = smoothedPointer.x - fish.pos[0];
  const dy = smoothedPointer.y - fish.pos[1];
  const dist = Math.hypot(dx, dy);
  fish.target = [smoothedPointer.x, smoothedPointer.y, 0.1];
  g.eyeFocus = [smoothedPointer.x, smoothedPointer.y, 0.35];
  if (dist < 0.35) {
    g.thrustScale = 0.08;
    g.pecBrake = 0.15;
    g.flare = Math.max(g.flare, 0.44);
  } else {
    g.thrustScale = Math.max(g.thrustScale, 0.85);
    g.tailFreq = TAIL_FREQ * 1.05;
    g.tailAmp = 0.44;
  }
  return true;
}

type StateGoalHandler = (world: BettaSimWorld, actor: FishActor, time: number, dt: number, g: StateGoals) => void;

const STATE_HANDLERS: Record<BettaBehaviorState, StateGoalHandler> = {
  idle: (_w, actor, time, _dt, g) => {
    const { fish } = actor;
    const t = time + fish.driftSeed;
    g.thrustScale = 0.04;
    g.flare = 0.24 + 0.08 * Math.sin(t * 0.5);
    g.dorsalLift = 0.22 + 0.08 * Math.sin(t * 0.45);
    g.tailFan = 0.28 + 0.18 * Math.sin(t * 0.72);
    g.pecMult = 0.95;
    g.pecBrake = 0.08;
    g.breathFreq = 1.45 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * 0.72;
    g.tailAmp = 0.3;
    g.desiredPitch = 0.02 + Math.sin(t * 0.55) * 0.025;
    g.eyeFocus = [fish.pos[0] + fish.facingDir * 1.1, fish.pos[1] + fish.eyeScanY, fish.pos[2] + fish.eyeScanX];
  },
  hover: (world, actor, time, _dt, g) => {
    const { fish } = actor;
    const t = time + fish.driftSeed;
    g.thrustScale = 0.08;
    g.flare = 0.34 + 0.14 * Math.sin(t * 0.85);
    g.dorsalLift = 0.36 + 0.12 * Math.sin(t * 0.72);
    g.tailFan = 0.42 + 0.22 * Math.sin(t * 0.95);
    g.pecMult = 1.32;
    g.pecBrake = 0.12;
    g.breathFreq = 1.65 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * 0.82;
    g.tailAmp = 0.36;
    g.desiredPitch = 0.03 + Math.sin(t * 0.65) * 0.03;
    if (Math.floor(fish.stateElapsed * 0.45) !== fish.subCount) {
      fish.subCount = Math.floor(fish.stateElapsed * 0.45);
      fish.eyeScanX = (Math.random() - 0.5) * 0.65;
      fish.eyeScanY = (Math.random() - 0.5) * 0.45;
    }
    const mote = world.waterMotes[fish.inspectMoteIdx % Math.max(1, world.waterMotes.length)];
    g.eyeFocus = mote && fish.mood === 'curious'
      ? [mote.x, mote.y, mote.z]
      : [fish.pos[0] + fish.facingDir * 1.1, fish.pos[1] + fish.eyeScanY, fish.pos[2] + fish.eyeScanX];
  },
  swim: (world, actor, time, dt, g) => {
    const { fish } = actor;
    advanceSwimmingTarget(world, actor, dt);
    const inBurst = fish.burstTimer > 0;
    fish.target[1] += Math.sin((time + fish.driftSeed) * 0.55 * fish.patrolFreqY) * 0.08 * dt;
    g.thrustScale = inBurst ? 1.95 : 1.0;
    g.flare = inBurst ? 0.28 : 0.34 + 0.15 * Math.max(0, Math.sin(fish.stateElapsed * 0.9));
    g.dorsalLift = inBurst ? 0.18 : 0.32;
    g.tailFan = inBurst ? 0.22 : 0.38;
    g.pecMult = inBurst ? 1.3 : 1.0;
    g.breathFreq = (inBurst ? 2.1 : 1.75) * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * (inBurst ? 1.75 : 1.0);
    g.tailAmp = inBurst ? 0.72 : 0.46;
    g.eyeFocus = fish.target;

    if (inBurst && fish.burstTimer <= dt * 1.5) {
      fish.burstTimer = 0;
      enterActorState(world, actor, 'glide');
    }
  },
  glide: (_w, actor, _t, _dt, g) => {
    const { fish } = actor;
    g.thrustScale = 0.03;
    g.flare = 0.48;
    g.dorsalLift = 0.48;
    g.tailFan = 0.54;
    g.pecMult = 0.9;
    g.pecBrake = 0.14;
    g.breathFreq = 1.5 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * 0.68;
    g.tailAmp = 0.26;
    g.desiredPitch = 0.015;
    g.eyeFocus = [fish.pos[0] + Math.cos(fish.yaw) * 1.2, fish.pos[1], fish.pos[2]];
  },
  turn: (world, actor, _t, _dt, g) => {
    const { fish } = actor;
    const toX = fish.target[0] - fish.pos[0];
    const toY = fish.target[1] - fish.pos[1];
    if (Math.hypot(toX, toY) < 0.35) {
      fish.target = pickHeatBiasedTarget(world, actor, 0.84, Math.hypot(world.swimBox.x, world.swimBox.y) * 0.45);
    }
    g.thrustScale = 0.62;
    g.flare = 0.45;
    g.dorsalLift = 0.4;
    g.tailFan = 0.44;
    g.pecMult = 1.22;
    g.pecBrake = 0.06;
    g.cBend = clampVal(fish.yawVel * 0.35, -0.32, 0.32);
    g.tailFreq = TAIL_FREQ * 0.92;
    g.tailAmp = 0.42;
    g.eyeFocus = fish.target;
  },
  explore: (_w, actor, time, _dt, g) => {
    const { fish } = actor;
    const t = time + fish.driftSeed;
    g.thrustScale = 0.78;
    g.flare = 0.38;
    g.dorsalLift = 0.42;
    g.tailFan = 0.42;
    g.pecMult = 1.15;
    g.breathFreq = 1.65 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * 0.94;
    g.tailAmp = 0.4;
    g.desiredPitch = clampVal((fish.target[1] - fish.pos[1]) * 0.22 + Math.sin(t * 0.6) * 0.05, -MAX_PITCH_RAD, MAX_PITCH_RAD);
    g.eyeFocus = [fish.target[0], fish.target[1] + Math.sin(t * 0.8) * 0.3, 0.35];
  },
  surface: (world, actor, _t, _dt, g) => {
    const { fish } = actor;
    const nearTop = fish.pos[1] >= fish.target[1] - 0.24 || fish.stateElapsed > 1.5;
    g.thrustScale = nearTop ? 0.14 : 0.72;
    g.flare = 0.32;
    g.dorsalLift = 0.34;
    g.tailFan = 0.36;
    g.pecMult = nearTop ? 1.38 : 1.08;
    g.pecBrake = nearTop ? 0.14 : 0.0;
    g.breathFreq = 1.85 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * (nearTop ? 0.78 : 0.96);
    g.tailAmp = nearTop ? 0.3 : 0.4;
    g.desiredPitch = nearTop && fish.stateElapsed < 3.4 ? 0.24 : 0.02;
    if (nearTop && fish.stateElapsed > 1.2 && fish.stateElapsed < 3.2) {
      g.mouth = 0.56;
      if (fish.subPhase === 0) {
        fish.subPhase = 1;
        world.surfaceRipple = { x: fish.pos[0], y: fish.pos[1] + 0.18, z: fish.pos[2], age: 0, strength: 0.9 };
      }
    }
    g.eyeFocus = [fish.pos[0] + fish.facingDir * 0.8, fish.pos[1] + 0.45, 0.2];
  },
  rest: (_w, actor, time, _dt, g) => {
    const { fish } = actor;
    const t = time + fish.driftSeed;
    g.thrustScale = 0.02;
    g.flare = 0.14;
    g.dorsalLift = 0.04;
    g.droop = 0.72;
    g.tailFan = 0.18;
    g.pecMult = 0.62;
    g.pecBrake = 0.05;
    g.breathFreq = 1.15 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * 0.62;
    g.tailAmp = 0.22;
    g.desiredPitch = -0.025 + Math.sin(t * 0.4) * 0.015;
    g.eyeFocus = [fish.pos[0] + fish.facingDir * 0.9, fish.pos[1] - 0.08, 0.3];
  },
  curious: (_w, actor, time, _dt, g) => {
    const { fish } = actor;
    const t = time + fish.driftSeed;
    g.thrustScale = 0.08;
    g.flare = 0.56 + 0.1 * Math.sin(t * 1.1);
    g.dorsalLift = 0.58;
    g.tailFan = 0.54;
    g.pecMult = 1.38;
    g.pecBrake = 0.1;
    g.breathFreq = 1.7 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * 0.86;
    g.tailAmp = 0.34;
    g.desiredPitch = 0.06 + Math.sin(t * 0.8) * 0.03;
    g.eyeFocus = [fish.pos[0], fish.pos[1] + 0.05, 3.2];
  },
  flare: (_w, actor, time, _dt, g) => {
    const { fish } = actor;
    const t = time + fish.driftSeed;
    g.thrustScale = 0.06;
    g.flare = 0.94;
    g.dorsalLift = 0.92;
    g.arch = 0.62;
    g.shimmer = 0.45 + 0.25 * Math.sin(t * 2.2);
    g.tailFan = 0.78;
    g.pecMult = 1.28;
    g.pecBrake = 0.12;
    g.breathFreq = 1.8 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * 0.88;
    g.tailAmp = 0.38;
    g.desiredPitch = 0.04;
    g.eyeFocus = [fish.pos[0] + fish.facingDir * 0.6, fish.pos[1] + 0.06, 2.4];
  },
  burst: (world, actor, _t, dt, g) => {
    const { fish } = actor;
    const inBurst = fish.burstTimer > 0;
    g.thrustScale = inBurst ? 1.95 : 0.12;
    g.flare = 0.28;
    g.dorsalLift = 0.2;
    g.tailFan = 0.24;
    g.pecMult = 1.32;
    g.breathFreq = 2.1 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * 1.75;
    g.tailAmp = 0.72;
    g.eyeFocus = fish.target;
    if (inBurst && fish.burstTimer <= dt * 1.5) {
      fish.burstTimer = 0;
      enterActorState(world, actor, 'glide');
    }
  },
  reverse: (_w, actor, _t, _dt, g) => {
    const { fish } = actor;
    g.thrustScale = -0.62;
    g.pecReverse = 1.0;
    g.pecMult = 1.48;
    g.flare = 0.42;
    g.dorsalLift = 0.38;
    g.tailFan = 0.48;
    g.breathFreq = 1.65 * SPEED_FACTOR;
    g.tailFreq = TAIL_FREQ * 0.76;
    g.tailAmp = 0.28;
    g.desiredPitch = 0.03;
    g.eyeFocus = [fish.pos[0] + fish.facingDir * 1.2, fish.pos[1], 0.4];
  },
};

function evaluateAutonomousGoals(
  world: BettaSimWorld,
  actor: FishActor,
  time: number,
  dt: number,
  g: StateGoals,
): void {
  const { fish } = actor;
  STATE_HANDLERS[fish.state](world, actor, time, dt, g);

  if (fish.flareBoostTimer > 0) {
    g.flare = 0.96;
    g.arch = 0.75;
    g.shimmer = 0.8;
    g.tailFan = Math.max(g.tailFan, 0.64);
  }
  applyCursorCuriosityGoal(world, actor, g);

  if (fish.stateTimer <= 0) {
    pickNextWeightedState(world, actor);
  }
}

export function sampleCurlNoiseWaterField(x: number, y: number, z: number, time: number): [number, number, number] {
  const s = 0.42;
  const t = time * 0.14 * SPEED_FACTOR;
  const psiDx = Math.cos(x * s + t) * Math.sin(y * s - t * 0.7);
  const psiDy = Math.sin(x * s + t) * Math.cos(y * s - t * 0.7);
  const vx = psiDy * 0.032 * SCALE * SPEED_FACTOR;
  const vy = -psiDx * 0.024 * SCALE * SPEED_FACTOR;
  const vz = Math.sin((x + y) * 0.35 + z * 0.5 + t) * 0.015 * SCALE * SPEED_FACTOR;
  return [vx, vy, vz];
}

function computeCurvedCarrot(fish: FishActorState, swimBox: SwimBox): [number, number, number] {
  const toX = fish.target[0] - fish.pos[0];
  const toY = fish.target[1] - fish.pos[1];
  const distXY = Math.hypot(toX, toY);
  if (distXY < 0.35) return fish.target;
  const perpX = -toY / distXY;
  const perpY = toX / distXY;
  const maxSpan = Math.max(0.5, Math.hypot(swimBox.x, swimBox.y));
  const arcFrac = Math.sin(clampVal(distXY / maxSpan, 0, 1) * Math.PI);
  const arcAmp = fish.arcSign * Math.min(0.55, distXY * 0.28) * arcFrac;
  return [
    clampVal(fish.target[0] + perpX * arcAmp, swimBox.centerX - swimBox.x * 0.88, swimBox.centerX + swimBox.x * 0.88),
    clampVal(fish.target[1] + perpY * arcAmp, swimBox.centerY - swimBox.y * 0.86, swimBox.centerY + swimBox.y * 0.86),
    fish.target[2],
  ];
}

function resolveWantedFacingDir(fish: FishActorState, swimBox: SwimBox, dx: number): number {
  const relX = (fish.pos[0] - swimBox.centerX) / Math.max(0.1, swimBox.x);
  const lookAheadX = relX + (fish.vel[0] * 1.8) / Math.max(0.2, swimBox.x);
  if (relX > 0.7 || lookAheadX > 0.82) return -1;
  if (relX < -0.7 || lookAheadX < -0.82) return 1;

  if (fish.state === 'reverse') return fish.facingDir;

  const activeTurn = fish.state === 'swim' || fish.state === 'burst' || fish.state === 'explore' || fish.state === 'turn' || fish.safetyOverride;
  if (activeTurn && Math.abs(dx) > 0.35 && fish.turnCooldown <= 0) {
    const nextDir = dx >= 0 ? 1 : -1;
    if (nextDir !== fish.facingDir) {
      fish.turnCooldown = 1.6;
      return nextDir;
    }
  }
  return fish.facingDir;
}

function resolveRotationRates(fish: FishActorState): [number, number] {
  if (fish.safetyOverride) return [4.2, MAX_TURN_RATE_RAD * 1.45];
  if (fish.state === 'turn' || fish.state === 'curious') return [2.4, MAX_TURN_RATE_RAD];
  if (fish.state === 'idle' || fish.state === 'hover' || fish.state === 'rest' || fish.state === 'flare') return [1.15, 0.42];
  return [2.1, 0.82];
}

function steerOrientationQuaternion(
  fish: FishActorState,
  swimBox: SwimBox,
  carrot: readonly [number, number, number],
  g: StateGoals,
  time: number,
  dt: number,
): void {
  const dx = carrot[0] - fish.pos[0];
  const dy = carrot[1] - fish.pos[1];
  const dz = carrot[2] - fish.pos[2];

  fish.facingDir = resolveWantedFacingDir(fish, swimBox, dx);
  const microSway = Math.sin((time + fish.driftSeed) * 0.45 * SPEED_FACTOR) * 0.04;
  if (fish.state === 'curious') {
    const threeQuarterYaw = fish.facingDir > 0 ? -0.98 : -2.16;
    fish.targetYaw = normalizeAngle(threeQuarterYaw + microSway * 1.4);
  } else {
    const baseYaw = fish.facingDir > 0 ? 0.0 : Math.PI;
    const zSteer = clampVal(Math.atan2(-dz, Math.max(0.85, Math.abs(dx))) * 0.42, -0.34, 0.34);
    const yawDiff = Math.abs(normalizeAngle(baseYaw - fish.yaw));
    fish.targetYaw = yawDiff > 2.1 ? -Math.PI * 0.48 : normalizeAngle(baseYaw + zSteer + microSway);
  }

  const distXY = Math.hypot(dx, dy);
  const pitchAllowed =
    fish.state === 'swim' ||
    fish.state === 'burst' ||
    fish.state === 'explore' ||
    fish.state === 'turn' ||
    fish.state === 'glide';
  const rawPitch = pitchAllowed && distXY > 0.3 ? Math.atan2(dy, Math.max(0.45, Math.hypot(dx, dz))) : g.desiredPitch;
  fish.targetPitch = clampVal(rawPitch, -MAX_PITCH_RAD * 1.15, MAX_PITCH_RAD * 1.15);
  fish.targetRoll = clampVal(-normalizeAngle(fish.targetYaw - fish.yaw) * 0.12 + g.desiredRoll, -0.16, 0.16);

  const qTarget = quatFromBettaEuler(fish.targetYaw, fish.targetPitch, fish.targetRoll);
  const totalAngle = quatAngleBetween(fish.orientation, qTarget);
  const [respRate, maxRate] = resolveRotationRates(fish);
  const slerpT = Math.min(smoothFactor(respRate, dt), totalAngle > 1e-5 ? Math.min(1, (maxRate * dt) / totalAngle) : 1);

  const prevYaw = fish.yaw;
  fish.orientation = quatSlerp(fish.orientation, qTarget, slerpT);
  const [nextYaw, nextPitch, nextRoll] = quatToBettaEuler(fish.orientation);
  fish.yawVel = clampVal(normalizeAngle(nextYaw - prevYaw) / Math.max(1e-4, dt), -2.5, 2.5);
  fish.yaw = nextYaw;
  fish.pitch = nextPitch;
  fish.roll = nextRoll;
  fish.turnSquash = 0;
}

function applySoftBoundaryForces(fish: FishActorState, swimBox: SwimBox, speedCap: number, dt: number): void {
  const centers: [number, number, number] = [swimBox.centerX, swimBox.centerY, 0.06];
  const bounds: [number, number, number] = [swimBox.x, swimBox.y, swimBox.z];

  for (let a = 0; a < 3; a++) {
    const offset = fish.pos[a] - centers[a];
    const ratio = Math.abs(offset) / Math.max(0.05, bounds[a]);
    if (ratio > 0.68) {
      const excess = (ratio - 0.68) / 0.32;
      const wallAccel = clampVal(Math.sign(offset) * excess * excess * 0.48 * SPEED_FACTOR, -MAX_FORCE, MAX_FORCE);
      fish.vel[a] -= wallAccel * dt;
      if (offset * fish.vel[a] > 0) {
        fish.vel[a] *= Math.exp(-2.2 * excess * dt);
      }
    }
  }

  const speed = Math.hypot(fish.vel[0], fish.vel[1], fish.vel[2]);
  if (speed > speedCap) {
    const k = (speedCap * 0.999) / speed;
    fish.vel[0] *= k;
    fish.vel[1] *= k;
    fish.vel[2] *= k;
  }

  for (let a = 0; a < 3; a++) {
    fish.pos[a] += fish.vel[a] * dt;
    const softEdge = bounds[a] * 0.975;
    if (Math.abs(fish.pos[a] - centers[a]) > softEdge) {
      const sign = Math.sign(fish.pos[a] - centers[a]);
      const over = Math.abs(fish.pos[a] - centers[a]) - softEdge;
      fish.pos[a] = centers[a] + sign * (softEdge + Math.tanh(over * 8) * bounds[a] * 0.02);
      if (sign * fish.vel[a] > 0) fish.vel[a] *= -0.12;
      if (a === 0) beginSmoothTurnToward(fish, sign > 0 ? Math.PI : 0);
    }
  }
}

function integrateHydrodynamics(
  world: BettaSimWorld,
  actor: FishActor,
  g: StateGoals,
  waterFlow: readonly [number, number, number],
  time: number,
  dt: number,
): void {
  const { fish } = actor;
  const { swimBox } = world;
  const carrot = computeCurvedCarrot(fish, swimBox);
  steerOrientationQuaternion(fish, swimBox, carrot, g, time, dt);

  const fx = Math.cos(fish.yaw) * Math.cos(fish.pitch);
  const fy = Math.sin(fish.pitch);
  const fz = -Math.sin(fish.yaw) * Math.cos(fish.pitch);

  const paramAlpha = smoothFactor(4.5, dt);
  fish.tailBeatFreq += (g.tailFreq - fish.tailBeatFreq) * paramAlpha;
  fish.tailBeatAmp += (g.tailAmp - fish.tailBeatAmp) * paramAlpha;
  fish.pecBrake += (g.pecBrake - fish.pecBrake) * smoothFactor(5.5, dt);
  fish.pecReverse += (g.pecReverse - fish.pecReverse) * smoothFactor(5.5, dt);
  fish.thrustLevel += (g.thrustScale - fish.thrustLevel) * smoothFactor(2.4, dt);

  const activeThrust = clampVal(
    0.31 * fish.thrustLevel * fish.tailBeatFreq * (0.55 + 0.45 * fish.tailBeatAmp) * (1.0 - 0.55 * fish.pecBrake) * SCALE,
    -MAX_FORCE * 0.45,
    MAX_FORCE,
  );

  const rvx = fish.vel[0] - waterFlow[0];
  const rvy = fish.vel[1] - waterFlow[1];
  const rvz = fish.vel[2] - waterFlow[2];
  const vFwd = rvx * fx + rvy * fy + rvz * fz;
  const latVx = rvx - vFwd * fx;
  const latVy = rvy - vFwd * fy;
  const latVz = rvz - vFwd * fz;
  const vLat = Math.hypot(latVx, latVy, latVz);

  // Calibrated water drag provides smooth acceleration & effortless coasting glides
  const dragFwd = -(0.52 * (1.0 + fish.pecBrake * 1.4) * vFwd + DRAG_FORWARD * Math.abs(vFwd) * vFwd);
  const dragLatMag = -(2.4 * vLat + DRAG_LATERAL * vLat * vLat);
  const invVLat = vLat > 1e-7 ? dragLatMag / vLat : 0;

  // Subtle vertical drifting + gentle neutral swim-bladder depth equilibrium
  const depthErr = clampVal(carrot[1] - fish.pos[1], -swimBox.y, swimBox.y);
  const wantsDepth =
    fish.state === 'swim' ||
    fish.state === 'burst' ||
    fish.state === 'turn' ||
    fish.state === 'explore' ||
    fish.state === 'surface' ||
    fish.state === 'rest';
  const targetBladder = (wantsDepth ? depthErr * (fish.state === 'surface' || fish.state === 'explore' ? 0.24 : 0.16) * SCALE : 0) +
    Math.sin((time + fish.driftSeed) * 0.62 * SPEED_FACTOR) * 0.032 * SCALE +
    Math.cos((time + fish.driftSeed * 0.7) * 0.28 * SPEED_FACTOR) * 0.016 * SCALE;
  fish.swimBladder += (targetBladder - fish.swimBladder) * smoothFactor(2.2, dt);
  const buoyancyY = clampVal(fish.swimBladder, -MAX_FORCE * 0.35, MAX_FORCE * 0.35);

  const effMassFwd = FISH_MASS + ADDED_MASS_FORWARD;
  const effMassLat = FISH_MASS + ADDED_MASS_LATERAL;

  const fwdAccel = clampVal((activeThrust + dragFwd) / effMassFwd, -MAX_FORCE, MAX_FORCE);
  const latAccelX = clampVal((latVx * invVLat) / effMassLat, -MAX_FORCE, MAX_FORCE);
  const latAccelY = clampVal((latVy * invVLat) / effMassLat, -MAX_FORCE, MAX_FORCE);
  const latAccelZ = clampVal((latVz * invVLat) / effMassLat, -MAX_FORCE, MAX_FORCE);

  const homeSpring = fish.safetyOverride ? 0.55 * SPEED_FACTOR : 0;
  const homeX = -(fish.pos[0] - getPreferredHomeX(swimBox)) * homeSpring;
  const homeY = -(fish.pos[1] - swimBox.centerY) * homeSpring;
  const homeZ = -(fish.pos[2] - fish.depthLane) * 0.16 * SPEED_FACTOR;

  fish.vel[0] += (fx * fwdAccel + latAccelX + homeX) * dt;
  fish.vel[1] += (fy * fwdAccel + latAccelY + buoyancyY + homeY) * dt;
  fish.vel[2] += (fz * fwdAccel + latAccelZ + homeZ) * dt;

  const isBurstCap = (fish.state === 'swim' || fish.state === 'burst') && fish.burstTimer > 0;
  const speedCap = isBurstCap || fish.state === 'glide' ? MAX_SPEED : CRUISING_SPEED * 1.18;
  applySoftBoundaryForces(fish, swimBox, speedCap, dt);
}

function updateSpineAndUniforms(actor: FishActor, time: number, dt: number): void {
  const { fish, physSpine, spineNodes, spinePosUpload, spineRotUpload } = actor;
  const speed = Math.hypot(fish.vel[0], fish.vel[1], fish.vel[2]);
  const speedNorm = clampVal(speed / Math.max(1e-4, CRUISING_SPEED), 0, 2.0);

  // Continuous gentle body wave even when stationary during idle/hover/rest
  const cycleRate = 1.15 * fish.tailBeatFreq * (0.58 + 0.42 * speedNorm);
  fish.swimCycle += cycleRate * dt;

  const tailWaveAtEnd = Math.sin(fish.swimCycle - (SPINE_SEGMENTS - 1) * 0.55);
  const headRecoilYaw = -tailWaveAtEnd * (0.008 + 0.01 * fish.tailBeatAmp);

  physSpine[0].x = fish.pos[0];
  physSpine[0].y = fish.pos[1];
  physSpine[0].z = fish.pos[2];
  physSpine[0].yaw = fish.yaw + headRecoilYaw;
  physSpine[0].pitch = fish.pitch;

  for (let s = 1; s < SPINE_SEGMENTS; s++) {
    const prev = physSpine[s - 1];
    const curr = physSpine[s];
    const u = s / (SPINE_SEGMENTS - 1);
    const flex = Math.pow(Math.max(0, (u - 0.14) / 0.86), 1.45);
    const baseAmp = flex * (0.048 + 0.062 * fish.tailBeatAmp + 0.045 * speedNorm);
    const shimmy = Math.sin(time * 3.0 * SPEED_FACTOR + s * 0.9) * 0.005 * fish.shudder * flex;
    const waveYaw =
      Math.sin(fish.swimCycle - s * 0.55) * baseAmp +
      shimmy +
      fish.cBend * Math.sin(u * Math.PI) * 0.24;
    const archPitch = Math.sin(u * Math.PI) * 0.044 * fish.archOffset;

    curr.yaw = prev.yaw + waveYaw - fish.yawVel * s * 0.018;
    curr.pitch = prev.pitch + archPitch + Math.sin(time * 0.62 * SPEED_FACTOR - s * 0.34) * 0.008 * u;

    curr.x = prev.x - Math.cos(curr.yaw) * Math.cos(curr.pitch) * PHYS_SEG_LEN;
    curr.y = prev.y - Math.sin(curr.pitch) * PHYS_SEG_LEN;
    curr.z = prev.z + Math.sin(curr.yaw) * Math.cos(curr.pitch) * PHYS_SEG_LEN;
  }

  for (let i = 0; i < SPINE_NODES; i++) {
    const u = (i / (SPINE_NODES - 1)) * (SPINE_SEGMENTS - 1);
    const idx0 = Math.min(SPINE_SEGMENTS - 2, Math.floor(u));
    const idx1 = idx0 + 1;
    const frac = u - idx0;
    const n0 = physSpine[idx0];
    const n1 = physSpine[idx1];
    const target = spineNodes[i];

    target.x = n0.x + (n1.x - n0.x) * frac;
    target.y = n0.y + (n1.y - n0.y) * frac;
    target.z = n0.z + (n1.z - n0.z) * frac;
    target.yaw = n0.yaw + normalizeAngle(n1.yaw - n0.yaw) * frac;
    target.pitch = n0.pitch + (n1.pitch - n0.pitch) * frac;

    const p4 = i * 4;
    spinePosUpload[p4] = target.x;
    spinePosUpload[p4 + 1] = target.y;
    spinePosUpload[p4 + 2] = target.z;
    spinePosUpload[p4 + 3] = target.pitch;
    spineRotUpload[p4] = target.yaw;
    spineRotUpload[p4 + 1] = fish.roll;
    spineRotUpload[p4 + 2] = fish.mouthOpen;
    spineRotUpload[p4 + 3] = fish.flare;
  }
}

function stepWaterMotesAndBubbles(world: BettaSimWorld, waterFlow: readonly [number, number, number], dt: number): void {
  const { waterMotes, swimBox } = world;

  world.surfaceRipple.age += dt;
  world.surfaceRipple.strength = Math.max(0, 1.0 - world.surfaceRipple.age * 0.45 * SPEED_FACTOR);

  world.bubbleTimer -= dt;
  if (world.bubbleTimer <= 0) {
    world.bubbleTimer = (5.5 + Math.random() * 6.5) / SPEED_FACTOR;
    const emitter = Math.random() > 0.5 ? world.actors[0] : world.actors[1];
    const gill = emitter.physSpine[2];
    const bubbleSlot = waterMotes.find((m) => m.isBubble);
    if (bubbleSlot) {
      bubbleSlot.x = gill.x + (Math.random() - 0.5) * 0.06;
      bubbleSlot.y = gill.y + 0.04;
      bubbleSlot.z = gill.z + 0.08;
      bubbleSlot.vx = -emitter.fish.facingDir * 0.08 * SPEED_FACTOR;
      bubbleSlot.vy = (0.08 + Math.random() * 0.045) * SPEED_FACTOR;
      bubbleSlot.vz = 0;
      bubbleSlot.alpha = 0.34;
      bubbleSlot.size = 2.1 + Math.random() * 0.9;
    }
  }

  const damp = Math.exp(-3.5 * dt);
  for (let i = 0; i < waterMotes.length; i++) {
    const m = waterMotes[i];
    for (const a of world.actors) {
      const aHead = a.physSpine[0];
      const aTail = a.physSpine[SPINE_SEGMENTS - 1];
      const dxH = m.x - aHead.x;
      const dyH = m.y - aHead.y;
      const dH = Math.hypot(dxH, dyH) + 1e-4;
      if (dH < 0.85 * SCALE) {
        const push = (1.0 - dH / (0.85 * SCALE)) * 0.14 * SCALE * SPEED_FACTOR * dt;
        m.vx += (dxH / dH) * push + a.fish.vel[0] * 0.08 * dt;
        m.vy += (dyH / dH) * push + a.fish.vel[1] * 0.08 * dt;
      }
      const dxT = m.x - aTail.x;
      const dyT = m.y - aTail.y;
      const dT = Math.hypot(dxT, dyT) + 1e-4;
      if (dT < 1.15 * SCALE) {
        const swirl = (1.0 - dT / (1.15 * SCALE)) * 0.09 * SCALE * SPEED_FACTOR * dt;
        m.vx += (-dyT / dT) * swirl;
        m.vy += (dxT / dT) * swirl;
      }
    }

    m.vx = (m.vx + waterFlow[0] * 0.25 * dt) * damp;
    m.vz = (m.vz + waterFlow[2] * 0.25 * dt) * damp;
    const baseRise = (m.isBubble ? 0.095 : 0.028) * SPEED_FACTOR;
    const riseBlend = smoothFactor(2.2, dt);
    m.vy += (baseRise - m.vy) * riseBlend;

    m.x += (m.vx + waterFlow[0] * 0.5) * dt;
    m.y += m.vy * dt;
    m.z += m.vz * dt;

    if (m.y > swimBox.halfH) {
      m.y = -swimBox.halfH;
      m.x = (Math.random() - 0.5) * swimBox.halfW * 1.6;
    }
  }
}

function isActorCorrupted(actor: FishActor): boolean {
  const { fish } = actor;
  const scalars = [
    fish.pos[0], fish.pos[1], fish.pos[2],
    fish.vel[0], fish.vel[1], fish.vel[2],
    fish.orientation[0], fish.orientation[1], fish.orientation[2], fish.orientation[3],
    fish.yaw, fish.pitch, fish.roll, fish.yawVel,
  ];
  for (const v of scalars) {
    if (!Number.isFinite(v) || Math.abs(v) > 60) return true;
  }
  return false;
}

export function recoverActorState(world: BettaSimWorld, actor: FishActor = world.actor): void {
  const { swimBox } = world;
  const { fish } = actor;
  const isFemale = actor.id === 'female';
  const landscape = isLandscapeBox(swimBox);
  fish.pos = [
    swimBox.centerX + (landscape ? (isFemale ? 0.2 : 0.44) : (isFemale ? -0.14 : 0.18)) * swimBox.x,
    swimBox.centerY + (isFemale ? -0.14 : 0.1) * swimBox.y,
    fish.depthLane,
  ];
  fish.vel = [0, 0, 0];
  fish.facingDir = isFemale ? 1 : -1;
  fish.yaw = isFemale ? 0.06 : Math.PI - 0.06;
  fish.pitch = 0.02;
  fish.roll = 0;
  fish.orientation = quatFromBettaEuler(fish.yaw, fish.pitch, fish.roll);
  fish.targetYaw = fish.yaw;
  fish.targetPitch = fish.pitch;
  fish.targetRoll = 0;
  fish.yawVel = 0;
  fish.turnCooldown = 0;
  fish.turnSquash = 0;
  fish.swimBladder = 0;
  fish.pecBrake = 0;
  fish.pecReverse = 0;
  fish.dorsalLift = 0.2;
  fish.thrustLevel = 0.05;
  fish.burstTimer = 0;
  fish.target = [...fish.pos] as [number, number, number];
  resetActorSpine(actor);
  for (const fin of actor.fins.finList) fin.initialized = false;
}

function applyPairSeparationForce(world: BettaSimWorld, dt: number): void {
  const a = world.actors[0].fish;
  const b = world.actors[1].fish;
  const dx = a.pos[0] - b.pos[0];
  const dy = a.pos[1] - b.pos[1];
  const dz = a.pos[2] - b.pos[2];
  const dist = Math.hypot(dx, dy, dz);
  const minDist = SL * 1.15;
  if (dist >= minDist || dist < 1e-4) return;

  const strength = ((minDist - dist) / minDist) * 0.22 * SCALE * SPEED_FACTOR;
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = (dz === 0 ? 0.5 : dz / dist);
  a.vel[0] += nx * strength * dt;
  a.vel[1] += ny * strength * dt;
  a.vel[2] += Math.sign(a.depthLane - b.depthLane || nz) * strength * 0.75 * dt;
  b.vel[0] -= nx * strength * dt;
  b.vel[1] -= ny * strength * dt;
  b.vel[2] -= Math.sign(a.depthLane - b.depthLane || nz) * strength * 0.75 * dt;
}

function blendFishExpression(fish: FishActorState, goals: StateGoals, safeDt: number): void {
  const bRate = smoothFactor((2.2 + 2.6 * fish.blendAlpha) * SPEED_FACTOR, safeDt);
  fish.flare += (goals.flare - fish.flare) * bRate;
  fish.dorsalLift += (goals.dorsalLift - fish.dorsalLift) * bRate;
  fish.shudder += (goals.shimmer - fish.shudder) * bRate;
  fish.cBend += (goals.cBend - fish.cBend) * smoothFactor(3.8 * SPEED_FACTOR, safeDt);
  fish.archOffset += (goals.arch - fish.archOffset) * bRate;
  fish.finDroop += (goals.droop - fish.finDroop) * bRate;
  fish.tailFanSpread += (goals.tailFan - fish.tailFanSpread) * bRate;
  fish.pecFlutterMult += (goals.pecMult - fish.pecFlutterMult) * bRate;

  const toFocusYaw = Math.atan2(-(goals.eyeFocus[2] - fish.pos[2]), goals.eyeFocus[0] - fish.pos[0]);
  const targetEyeYaw = clampVal(normalizeAngle(toFocusYaw - fish.yaw), -0.52, 0.52);
  const targetEyePitch = clampVal((goals.eyeFocus[1] - fish.pos[1]) * 0.34, -0.42, 0.42);
  const eyeAlpha = smoothFactor(4.5 * SPEED_FACTOR, safeDt);
  fish.eyeYaw += (targetEyeYaw - fish.eyeYaw) * eyeAlpha;
  fish.eyePitch += (targetEyePitch - fish.eyePitch) * eyeAlpha;
}

function stepSingleActor(
  world: BettaSimWorld,
  actor: FishActor,
  other: FishActor,
  time: number,
  safeDt: number,
  solverIters: number,
): [number, number, number] {
  if (isActorCorrupted(actor)) recoverActorState(world, actor);
  const { fish } = actor;
  const { swimBox } = world;
  fish.stateTimer -= safeDt;
  fish.stateElapsed += safeDt;
  fish.turnCooldown = Math.max(0, fish.turnCooldown - safeDt);
  fish.burstTimer = Math.max(0, fish.burstTimer - safeDt);
  fish.burstCooldown = Math.max(0, fish.burstCooldown - safeDt);
  fish.flareBoostTimer = Math.max(0, fish.flareBoostTimer - safeDt);
  fish.pointerFollowTimer = Math.max(0, fish.pointerFollowTimer - safeDt);
  fish.moodTimer -= safeDt;
  if (fish.moodTimer <= 0) {
    fish.mood = pickNextMood(fish.mood);
    fish.moodTimer = sampleMoodDuration();
  }
  fish.blendAlpha = Math.min(1.0, fish.stateElapsed / Math.max(0.1, fish.blendDuration));

  const goals: StateGoals = {
    flare: 0.26,
    dorsalLift: 0.2,
    shimmer: 0.0,
    cBend: 0.0,
    arch: 0.0,
    droop: 0.0,
    tailFan: 0.25,
    pecMult: 1.0,
    pecBrake: 0.0,
    pecReverse: 0.0,
    mouth: 0.12 + 0.32 * (0.5 + 0.5 * Math.sin(fish.breathPhase)),
    breathFreq: 1.55 * SPEED_FACTOR,
    tailFreq: TAIL_FREQ,
    tailAmp: 0.36,
    thrustScale: 0.1,
    desiredPitch: 0.025,
    desiredRoll: 0.0,
    eyeFocus: fish.target,
  };

  evaluateAutonomousGoals(world, actor, time, safeDt, goals);
  const distOther = Math.hypot(
    other.fish.pos[0] - fish.pos[0],
    other.fish.pos[1] - fish.pos[1],
    other.fish.pos[2] - fish.pos[2],
  );
  if (distOther < SL * 2.2 && (fish.state === 'hover' || fish.state === 'flare')) {
    goals.eyeFocus = other.fish.pos;
  }
  clampToSwimBox(fish.target, swimBox, 0.9);
  blendFishExpression(fish, goals, safeDt);

  const waterFlow = sampleCurlNoiseWaterField(fish.pos[0], fish.pos[1], fish.pos[2], time);
  integrateHydrodynamics(world, actor, goals, waterFlow, time, safeDt);
  if (isActorCorrupted(actor)) recoverActorState(world, actor);

  const instBls = Math.hypot(fish.vel[0], fish.vel[1], fish.vel[2]) / SL;
  fish.speedSumBls += instBls * safeDt;
  fish.speedSampleTime += safeDt;
  fish.speedSamples += 1;

  fish.breathPhase += safeDt * goals.breathFreq;
  fish.mouthOpen += (goals.mouth - fish.mouthOpen) * smoothFactor(4.8 * SPEED_FACTOR, safeDt);
  fish.gillPump = 0.5 + 0.5 * Math.sin(fish.breathPhase - 0.55);

  updateSpineAndUniforms(actor, time, safeDt);
  stepActorFins(actor.fins, fish, actor.spineNodes, waterFlow, time, solverIters, safeDt, actor.finMul, actor.tailMul);
  return waterFlow;
}

export function stepBettaSimulation(
  world: BettaSimWorld,
  time: number,
  dt = FIXED_DT,
  solverIters = 3,
): void {
  const safeDt = clampVal(dt, 1 / 300, 0.05);
  const { pointer, smoothedPointer, swimBox } = world;
  const ptrAlpha = smoothFactor(0.85 * SPEED_FACTOR, safeDt);
  const clampedPtrX = clampVal(pointer.x, swimBox.centerX - swimBox.x, swimBox.centerX + swimBox.x);
  const clampedPtrY = clampVal(pointer.y, swimBox.centerY - swimBox.y, swimBox.centerY + swimBox.y);
  smoothedPointer.x += (clampedPtrX - smoothedPointer.x) * ptrAlpha;
  smoothedPointer.y += (clampedPtrY - smoothedPointer.y) * ptrAlpha;

  applyPairSeparationForce(world, safeDt);
  const maleFlow = stepSingleActor(world, world.actors[0], world.actors[1], time, safeDt, solverIters);
  stepSingleActor(world, world.actors[1], world.actors[0], time, safeDt, solverIters);
  recordVisitHeatmap(world, safeDt);
  stepWaterMotesAndBubbles(world, maleFlow, safeDt);
}

export const stepPairSimulation = stepBettaSimulation;

export function computeFishMechanicalEnergy(actor: FishActor): number {
  const { fish } = actor;
  const v2 = fish.vel[0] * fish.vel[0] + fish.vel[1] * fish.vel[1] + fish.vel[2] * fish.vel[2];
  const inertiaYaw = 0.08 * FISH_MASS * SL * SL;
  return 0.5 * FISH_MASS * v2 + 0.5 * inertiaYaw * fish.yawVel * fish.yawVel;
}

function hasCheckpointOutOfBounds(
  actor: FishActor,
  swimBox: SwimBox,
  viewMat: Float32Array,
  projMat: Float32Array,
  projScratch: Float32Array,
  canvasCssW: number,
  canvasCssH: number,
): boolean {
  const padU = 24 / Math.max(240, canvasCssW);
  const padV = 24 / Math.max(240, canvasCssH);
  const minU = Math.max(padU, swimBox.uMin);
  const maxU = Math.min(1.0 - padU, swimBox.uMax);
  const minV = Math.max(padV, swimBox.vMin);
  const maxV = Math.min(1.0 - padV, swimBox.vMax);

  const { spineNodes, fins } = actor;
  const { caudalFin, dorsalFin, analFin } = fins;
  const tailMidIdx = ((caudalFin.rows - 1) * caudalFin.cols + Math.floor(caudalFin.cols * 0.5)) * 3;
  const tailTopIdx = ((caudalFin.rows - 1) * caudalFin.cols + (caudalFin.cols - 1)) * 3;
  const tailBotIdx = ((caudalFin.rows - 1) * caudalFin.cols) * 3;
  const dorsalTopIdx = ((dorsalFin.rows - 1) * dorsalFin.cols + Math.floor(dorsalFin.cols * 0.75)) * 3;
  const analBotIdx = ((analFin.rows - 1) * analFin.cols + Math.floor(analFin.cols * 0.5)) * 3;

  const checkpoints: Array<[number, number, number]> = [
    [spineNodes[0].x, spineNodes[0].y, spineNodes[0].z],
    [spineNodes[16].x, spineNodes[16].y, spineNodes[16].z],
    [caudalFin.pos[tailMidIdx], caudalFin.pos[tailMidIdx + 1], caudalFin.pos[tailMidIdx + 2]],
    [caudalFin.pos[tailTopIdx], caudalFin.pos[tailTopIdx + 1], caudalFin.pos[tailTopIdx + 2]],
    [caudalFin.pos[tailBotIdx], caudalFin.pos[tailBotIdx + 1], caudalFin.pos[tailBotIdx + 2]],
    [dorsalFin.pos[dorsalTopIdx], dorsalFin.pos[dorsalTopIdx + 1], dorsalFin.pos[dorsalTopIdx + 2]],
    [analFin.pos[analBotIdx], analFin.pos[analBotIdx + 1], analFin.pos[analBotIdx + 2]],
  ];

  for (const pt of checkpoints) {
    PairMat4.projectPoint(pt[0], pt[1], pt[2], viewMat, projMat, projScratch);
    const u = projScratch[0];
    const v = projScratch[1];
    if (u < minU || u > maxU || v < minV || v > maxV) return true;
  }
  return false;
}

export function runScreenSafetyNet(
  world: BettaSimWorld,
  viewMat: Float32Array,
  projMat: Float32Array,
  projScratch: Float32Array,
  canvasCssW = 1280,
  canvasCssH = 720,
): void {
  const { swimBox } = world;
  const homeX = getPreferredHomeX(swimBox);
  for (const a of world.actors) {
    const { fish } = a;
    const outside = hasCheckpointOutOfBounds(a, swimBox, viewMat, projMat, projScratch, canvasCssW, canvasCssH);
    if (outside) {
      fish.safetyOverride = true;
      fish.target = [homeX, swimBox.centerY, fish.depthLane];
      const dxHome = fish.pos[0] - homeX;
      if (Math.abs(dxHome) > 0.15) {
        beginSmoothTurnToward(fish, dxHome > 0 ? Math.PI : 0);
      }
    } else if (fish.safetyOverride) {
      const distHome = Math.hypot(fish.pos[0] - homeX, fish.pos[1] - swimBox.centerY);
      if (distHome < Math.min(swimBox.x, swimBox.y) * 0.55) {
        fish.safetyOverride = false;
      }
    }
  }
}
