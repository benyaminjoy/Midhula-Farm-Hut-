import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceActionQueue,
  buildInitialActionQueue,
  pickInitialMood,
  pickNextMood,
  pickWeightedAutonomousAction,
  recordActorAction,
  sampleActionDuration,
  sampleMoodDuration,
} from './livePair/behavior';
import {
  LIVE_PAIR_QUALITY_CONFIGS,
  createLivePairFpsMonitor,
  resolveLivePairQuality,
} from './livePair/quality';
import { PairMat4 } from './livePair/shaders';
import {
  beginSmoothTurnToward,
  buildFishDebugSnapshot,
  computeFishMechanicalEnergy,
  createBettaSimWorld,
  enterActorState,
  quatAngleBetween,
  quatFromBettaEuler,
  recomputeBettaSwimBox,
  recoverActorState,
  runScreenSafetyNet,
  stepBettaSimulation,
  triggerLongFlareDisplay,
  triggerTapReaction,
} from './livePair/simulation';
import {
  BETTA_AUTONOMOUS_STATES,
  BURST_TARGET_BLS,
  CRUISING_TARGET_BLS,
  FIXED_DT,
  FOV_RAD,
  HOVER_MAX_SEC,
  HOVER_MIN_SEC,
  MAX_SPEED,
  MAX_STEPS_PER_FRAME,
  MAX_TURN_RATE_RAD,
  MIN_ACTION_DURATION,
  PALETTE_FEMALE,
  PALETTE_MALE,
  SL,
  SPEED_FACTOR,
  SPINE_SEGMENTS,
  type BettaActionName,
  type DomSwimBounds,
  type FishMood,
} from './livePair/types';

function assertFiniteActor(
  pos: readonly number[],
  vel: readonly number[],
  yaw: number,
  pitch: number,
  roll: number,
) {
  for (let i = 0; i < 3; i++) {
    assert.ok(Number.isFinite(pos[i]), `betta pos[${i}] must be finite`);
    assert.ok(Number.isFinite(vel[i]), `betta vel[${i}] must be finite`);
  }
  assert.ok(Number.isFinite(yaw), 'betta yaw must be finite');
  assert.ok(Number.isFinite(pitch), 'betta pitch must be finite');
  assert.ok(Number.isFinite(roll), 'betta roll must be finite');
}

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('free-swim Betta config runs 25% faster, supports 12 natural states, and 3-10s hover periods', () => {
  assert.equal(SPEED_FACTOR, 1.25);
  assert.ok(CRUISING_TARGET_BLS >= 0.13 && CRUISING_TARGET_BLS <= 0.16, `cruise ${CRUISING_TARGET_BLS} BL/s (+25% faster)`);
  assert.ok(BURST_TARGET_BLS >= 0.27 && BURST_TARGET_BLS <= 0.31, `burst ${BURST_TARGET_BLS} BL/s (+25% faster)`);
  assert.deepEqual(
    [...BETTA_AUTONOMOUS_STATES],
    ['idle', 'hover', 'swim', 'glide', 'turn', 'explore', 'surface', 'rest', 'curious', 'flare', 'burst', 'reverse'],
  );
  assert.equal(HOVER_MIN_SEC, 3.0);
  assert.equal(HOVER_MAX_SEC, 10.0);
  assert.equal(SPINE_SEGMENTS, 12);
  assert.deepEqual(PALETTE_MALE.flank, [6, 76, 178]);

  const rng = makeSeededRng(1337);
  let minHover = Infinity;
  let maxHover = -Infinity;
  for (let i = 0; i < 100; i++) {
    const dur = sampleActionDuration('hover', rng);
    assert.ok(dur >= 3.0 && dur <= 10.0, `hover duration ${dur}s must be in [3.0, 10.0]s`);
    minHover = Math.min(minHover, dur);
    maxHover = Math.max(maxHover, dur);
  }
  assert.ok(minHover < 3.5 && maxHover > 9.4, 'randomized hover durations span 3-10s range');
});

test('15-minute behavioral state picker visits all 12 natural states, prevents rapid loops, and drifts mood', () => {
  const rng = makeSeededRng(424242);

  let mood: FishMood = pickInitialMood(rng);
  let moodTimer = sampleMoodDuration(rng);
  const seenMoods = new Set<FishMood>([mood]);

  const first = pickWeightedAutonomousAction(mood, [], rng);
  const recent: BettaActionName[] = [first];
  let queue = buildInitialActionQueue(mood, first, rng);
  const seenActions = new Set<BettaActionName>([first]);
  const fullHistory: BettaActionName[] = [first];

  let elapsed = 0;
  while (elapsed < 900) {
    const dur = sampleActionDuration(recent[recent.length - 1], rng);
    assert.ok(dur >= MIN_ACTION_DURATION * 0.8 && dur <= 10.2, `state duration ${dur}s must be realistic`);
    elapsed += dur;
    moodTimer -= dur;
    if (moodTimer <= 0) {
      mood = pickNextMood(mood, rng);
      seenMoods.add(mood);
      moodTimer = sampleMoodDuration(rng);
    }

    const prev = recent[recent.length - 1];
    const { next, nextQueue } = advanceActionQueue(mood, recent, queue, rng);
    queue = nextQueue;

    assert.notEqual(next, prev, `must never repeat ${prev} back-to-back`);
    if (fullHistory.length >= 3) {
      const len = fullHistory.length;
      const isPingPong = fullHistory[len - 2] === next && fullHistory[len - 3] === prev;
      assert.ok(!isPingPong, `must never oscillate ${prev} <-> ${next}`);
    }

    recordActorAction(recent, next);
    seenActions.add(next);
    fullHistory.push(next);
  }

  assert.ok(seenMoods.size >= 2, `mood must change over 15 minutes (saw ${seenMoods.size})`);
  for (const state of BETTA_AUTONOMOUS_STATES) {
    assert.ok(seenActions.has(state), `betta must visit ${state} state (${fullHistory.length} picks)`);
  }
});

for (const fps of [30, 60, 144] as const) {
  test(`60s delta-time simulation remains consistent, calm, bounded, and frame-rate independent at ${fps} fps`, () => {
    const world = createBettaSimWorld();
    recomputeBettaSwimBox(world, 1440, 900);

    const frameDt = 1 / fps;
    const totalFrames = 60 * fps;
    const { actor } = world;
    const initialCycle = actor.fish.swimCycle;
    const initialBreath = actor.fish.breathPhase;
    const inertiaYaw = 0.08 * 1.15 * SL * SL;
    const maxAllowedEnergy = 0.5 * 1.15 * MAX_SPEED * MAX_SPEED + 0.5 * inertiaYaw * (MAX_TURN_RATE_RAD * 1.6) ** 2 + 0.15;
    let peakEnergySecondHalf = 0;
    let accum = 0;

    for (let f = 0; f < totalFrames; f++) {
      const simTime = (f + 1) * frameDt;
      accum = Math.min(accum + frameDt, FIXED_DT * MAX_STEPS_PER_FRAME);
      let steps = 0;
      while (accum >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
        stepBettaSimulation(world, simTime, FIXED_DT, 2);
        accum -= FIXED_DT;
        steps += 1;
      }

      const { centerX, centerY, x: bx, y: by, z: bz } = world.swimBox;
      assertFiniteActor(actor.fish.pos, actor.fish.vel, actor.fish.yaw, actor.fish.pitch, actor.fish.roll);
      assert.ok(Math.abs(actor.fish.pos[0] - centerX) <= bx + 1e-2, 'betta X within swimBox');
      assert.ok(Math.abs(actor.fish.pos[1] - centerY) <= by + 1e-2, 'betta Y within swimBox');
      assert.ok(Math.abs(actor.fish.pos[2] - 0.06) <= bz + 0.1, 'betta Z within swimBox');

      const speed = Math.hypot(actor.fish.vel[0], actor.fish.vel[1], actor.fish.vel[2]);
      assert.ok(speed <= MAX_SPEED + 1e-4, `speed ${speed} capped by MAX_SPEED ${MAX_SPEED}`);

      const energy = computeFishMechanicalEnergy(actor);
      assert.ok(energy <= maxAllowedEnergy, `mechanical energy ${energy} <= ${maxAllowedEnergy}`);
      if (f >= totalFrames / 2) peakEnergySecondHalf = Math.max(peakEnergySecondHalf, energy);
    }

    assert.ok(peakEnergySecondHalf <= maxAllowedEnergy, 'energy remains bounded over 60s');
    assert.ok(actor.fish.swimCycle - initialCycle > 20, 'gentle body undulation active over 60s');
    assert.ok(actor.fish.breathPhase - initialBreath > 20, 'calm gill breathing active over 60s');
  });
}

test('explicit dt consistency produces matching calm swim displacement at 30fps and 120fps', () => {
  const runDistance = (fps: number) => {
    const origRandom = Math.random;
    let seed = 42;
    Math.random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    try {
      const world = createBettaSimWorld();
      recomputeBettaSwimBox(world, 1440, 900);
      enterActorState(world, world.actor, 'swim', 10);
      world.actor.fish.burstTimer = 0;
      world.actor.fish.pos = [world.swimBox.centerX - 1.2, world.swimBox.centerY, 0.08];
      world.actor.fish.target = [world.swimBox.centerX + 1.4, world.swimBox.centerY, 0.08];
      world.actor.fish.vel = [0, 0, 0];

      const dt = 1 / fps;
      let dist = 0;
      for (let i = 0; i < 4 * fps; i++) {
        const px = world.actor.fish.pos[0];
        const py = world.actor.fish.pos[1];
        stepBettaSimulation(world, (i + 1) * dt, dt, 2);
        dist += Math.hypot(world.actor.fish.pos[0] - px, world.actor.fish.pos[1] - py);
      }
      return dist;
    } finally {
      Math.random = origRandom;
    }
  };

  const d30 = runDistance(30);
  const d120 = runDistance(120);
  const ratio = d30 / Math.max(1e-5, d120);
  assert.ok(ratio > 0.85 && ratio < 1.15, `expected dt-consistent distance ratio ~1.0, got ${ratio.toFixed(3)} (d30=${d30.toFixed(3)}, d120=${d120.toFixed(3)})`);
});

test('smooth quaternion turn interpolation eliminates sudden rotations', () => {
  const world = createBettaSimWorld();
  recomputeBettaSwimBox(world, 1440, 900);
  const { actor } = world;
  enterActorState(world, actor, 'turn', 4.0);
  actor.fish.pos = [world.swimBox.centerX, world.swimBox.centerY, 0.08];
  actor.fish.vel = [0, 0, 0];
  actor.fish.target = [world.swimBox.centerX + 1.5, world.swimBox.centerY + 0.4, 0.08];
  beginSmoothTurnToward(actor.fish, 0);

  let maxSingleStepDeg = 0;
  let totalDeg = 0;
  for (let i = 0; i < 240; i++) {
    const qPrev = [...actor.fish.orientation] as [number, number, number, number];
    stepBettaSimulation(world, (i + 1) * FIXED_DT, FIXED_DT, 1);
    const stepRad = quatAngleBetween(qPrev, actor.fish.orientation);
    const stepDeg = (stepRad * 180) / Math.PI;
    maxSingleStepDeg = Math.max(maxSingleStepDeg, stepDeg);
    totalDeg += stepDeg;
    assert.ok(stepRad <= (MAX_TURN_RATE_RAD * 1.5 * FIXED_DT) + 1e-4, `single step rotation ${stepRad} must respect smooth angular cap`);
  }
  assert.ok(maxSingleStepDeg < 1.5, `turn steps must be smooth (<1.5 deg/tick), got ${maxSingleStepDeg.toFixed(2)} deg`);
  assert.ok(totalDeg > 15, `quaternion smoothly turned body (${totalDeg.toFixed(1)} deg total)`);
});

test('hover/idle states animate fins & body wave independently and drift gently vertically while nearly stationary', () => {
  const world = createBettaSimWorld();
  recomputeBettaSwimBox(world, 1440, 900);
  enterActorState(world, world.actor, 'hover', 6.0);
  world.actor.fish.vel = [0, 0, 0];

  const { fish, fins } = world.actor;
  const startY = fish.pos[1];
  const startCycle = fish.swimCycle;
  let minY = startY;
  let maxY = startY;
  let maxFinDisp = 0;
  const initFinZ = fins.caudalFin.pos.slice();

  for (let i = 0; i < 240; i++) {
    stepBettaSimulation(world, (i + 1) * FIXED_DT, FIXED_DT, 2);
    minY = Math.min(minY, fish.pos[1]);
    maxY = Math.max(maxY, fish.pos[1]);
    for (let k = 2; k < fins.caudalFin.pos.length; k += 3) {
      maxFinDisp = Math.max(maxFinDisp, Math.abs(fins.caudalFin.pos[k] - initFinZ[k]));
    }
  }

  const snap = buildFishDebugSnapshot(world.actor);
  assert.ok(snap.speedBls < 0.05, `hovering speed ${snap.speedBls} BL/s should stay nearly stationary`);
  assert.ok(fish.swimCycle - startCycle > 1.0, 'body wave keeps undulating smoothly while hovering');
  assert.ok(maxFinDisp > 0.01, `caudal/pectoral fins remain alive during idle/hover (disp=${maxFinDisp.toFixed(4)})`);
  assert.ok(maxY - minY > 0.0005, 'subtle vertical drifting occurs while suspended in water');
});

test('short burst accelerates briefly then gradually decelerates smoothly inside glide', () => {
  const world = createBettaSimWorld();
  recomputeBettaSwimBox(world, 1440, 900);
  enterActorState(world, world.actor, 'swim', 6.0);
  world.actor.fish.burstTimer = 1.2;
  world.actor.fish.pos = [world.swimBox.centerX - 1.0, world.swimBox.centerY, 0.08];
  world.actor.fish.target = [world.swimBox.centerX + 1.2, world.swimBox.centerY, 0.08];

  let burstPeak = 0;
  for (let i = 0; i < 180; i++) {
    stepBettaSimulation(world, (i + 1) * FIXED_DT, FIXED_DT, 1);
    const spd = Math.hypot(world.actor.fish.vel[0], world.actor.fish.vel[1], world.actor.fish.vel[2]) / SL;
    burstPeak = Math.max(burstPeak, spd);
  }
  assert.equal(world.actor.fish.state, 'glide', 'short burst transitions naturally into glide');
  assert.ok(burstPeak > CRUISING_TARGET_BLS * 1.15 && burstPeak <= BURST_TARGET_BLS + 0.02, `burst peak ${burstPeak.toFixed(3)} BL/s`);

  const glideStartSpd = Math.hypot(world.actor.fish.vel[0], world.actor.fish.vel[1], world.actor.fish.vel[2]);
  for (let i = 0; i < 180; i++) {
    stepBettaSimulation(world, 1.5 + (i + 1) * FIXED_DT, FIXED_DT, 1);
  }
  const glideEndSpd = Math.hypot(world.actor.fish.vel[0], world.actor.fish.vel[1], world.actor.fish.vel[2]);
  assert.ok(glideEndSpd < glideStartSpd * 0.65 && glideEndSpd > 0.005, 'glide decelerates smoothly rather than snapping to zero');
});

test('NaN/Infinity guard resets corrupted fish state cleanly', () => {
  const world = createBettaSimWorld();
  recomputeBettaSwimBox(world, 1280, 720);
  world.actor.fish.pos[0] = Number.NaN;
  world.actor.fish.vel[1] = Number.POSITIVE_INFINITY;
  stepBettaSimulation(world, 1.0, FIXED_DT);
  assertFiniteActor(
    world.actor.fish.pos,
    world.actor.fish.vel,
    world.actor.fish.yaw,
    world.actor.fish.pitch,
    world.actor.fish.roll,
  );
  recoverActorState(world);
  assertFiniteActor(
    world.actor.fish.pos,
    world.actor.fish.vel,
    world.actor.fish.yaw,
    world.actor.fish.pitch,
    world.actor.fish.roll,
  );
});

test('quality tiers, FPS downgrade, interactions, and 90s right-biased free-swim roaming', () => {
  assert.equal(resolveLivePairQuality('high').maxDpr, 2.0);
  assert.equal(resolveLivePairQuality('medium').maxDpr, 1.5);
  assert.equal(resolveLivePairQuality('low').maxDpr, 1.0);
  assert.equal(LIVE_PAIR_QUALITY_CONFIGS.low.maxFps, 30);

  const monitor = createLivePairFpsMonitor('high');
  let downgraded = false;
  for (let i = 0; i < 140; i++) {
    if (monitor.sample(0.05).nextTier === 'medium') downgraded = true;
  }
  assert.ok(downgraded);

  const world = createBettaSimWorld();
  const dom: DomSwimBounds = { uMin: 0.04, uMax: 0.96, vMin: 0.06, vMax: 0.94 };
  recomputeBettaSwimBox(world, 1440, 900, dom);
  assert.ok(world.swimBox.x > 3.5 && Math.abs(world.swimBox.centerX) < 0.15, `free-swim box spans full hero width (x=${world.swimBox.x.toFixed(2)})`);
  assert.ok(world.swimBox.z >= 0.8, `free-swim box allows 3D depth roaming (z=${world.swimBox.z})`);

  const projMat = PairMat4.create();
  const viewMat = PairMat4.create();
  const scratch = new Float32Array(2);
  PairMat4.perspective(projMat, FOV_RAD, 1440 / 900, 0.2, 60.0);
  PairMat4.lookAt(viewMat, [0, 0, world.cameraDistance], [0, 0, 0], [0, 1, 0]);

  const rightQuads = new Set<string>();
  let maleRightFrames = 0;
  let femaleRightFrames = 0;
  const totalFrames = 90 * 60;
  const dt60 = 1 / 60;
  for (let f = 0; f < totalFrames; f++) {
    stepBettaSimulation(world, (f + 1) * dt60, dt60, 1);
    const { fish } = world.actor;
    if (fish.pos[0] >= world.swimBox.centerX) {
      maleRightFrames += 1;
      rightQuads.add(fish.pos[1] >= world.swimBox.centerY ? 'TR' : 'BR');
    }
    if (world.female.fish.pos[0] >= world.swimBox.centerX) {
      femaleRightFrames += 1;
    }
    if (f % 60 === 0) runScreenSafetyNet(world, viewMat, projMat, scratch, 1440, 900);
  }

  const snap = buildFishDebugSnapshot(world.actor);
  const maleRightPct = maleRightFrames / totalFrames;
  const femaleRightPct = femaleRightFrames / totalFrames;
  assert.equal(rightQuads.size, 2, `explored both top-right and bottom-right (${[...rightQuads].join(',')})`);
  assert.ok(maleRightPct >= 0.65, `male stays mainly on right side (${(maleRightPct * 100).toFixed(1)}%)`);
  assert.ok(femaleRightPct >= 0.65, `female stays mainly on right side (${(femaleRightPct * 100).toFixed(1)}%)`);
  assert.ok(snap.avgSpeedBls >= 0.05 && snap.avgSpeedBls <= 0.22, `free-swim avg ${snap.avgSpeedBls} BL/s (+25% faster)`);

  triggerTapReaction(world);
  assert.equal(world.actor.fish.state, 'swim');
  assert.ok(world.actor.fish.burstTimer > 0.5);

  triggerLongFlareDisplay(world);
  assert.equal(world.actor.fish.state, 'hover');
  assert.ok(world.actor.fish.flareBoostTimer >= 4.0);
});

test('reverse state backs up gently while maintaining forward orientation', () => {
  const world = createBettaSimWorld();
  recomputeBettaSwimBox(world, 1440, 900);
  const { actor } = world;
  actor.fish.pos = [world.swimBox.centerX, world.swimBox.centerY, 0.08];
  actor.fish.vel = [0, 0, 0];
  actor.fish.facingDir = 1;
  actor.fish.yaw = 0;
  actor.fish.targetYaw = 0;
  actor.fish.orientation = quatFromBettaEuler(0, 0, 0);
  actor.fish.thrustLevel = 0;
  enterActorState(world, actor, 'reverse', 3.5);
  const startX = actor.fish.pos[0];
  for (let i = 0; i < 300; i++) {
    stepBettaSimulation(world, (i + 1) * FIXED_DT, FIXED_DT, 1);
  }
  assert.ok(actor.fish.pos[0] < startX - 0.03, `reverse moves backward (${startX.toFixed(3)} -> ${actor.fish.pos[0].toFixed(3)})`);
  assert.equal(actor.fish.facingDir, 1, 'facingDir remains forward during brief backward swimming');
  assert.ok(actor.fish.pecReverse > 0.5, 'pectoral fins actively stroke in reverse mode');
});

test('surface state swims upward, breathes at the surface, and creates a ripple', () => {
  const world = createBettaSimWorld();
  recomputeBettaSwimBox(world, 1440, 900);
  const { actor } = world;
  actor.fish.pos = [world.swimBox.centerX, world.swimBox.centerY + world.swimBox.y * 0.78, 0.08];
  enterActorState(world, actor, 'surface', 4.5);
  let peakMouth = 0;
  let rippled = false;
  for (let i = 0; i < 300; i++) {
    stepBettaSimulation(world, (i + 1) * FIXED_DT, FIXED_DT, 1);
    peakMouth = Math.max(peakMouth, actor.fish.mouthOpen);
    if (world.surfaceRipple.strength > 0.2) rippled = true;
  }
  assert.ok(peakMouth > 0.4, `surface gulping opens mouth (${peakMouth.toFixed(2)})`);
  assert.ok(rippled, 'surface breathing triggers water surface ripple');
});

test('curious, flare, and burst states produce anatomical display and burst-to-glide flow', () => {
  const world = createBettaSimWorld();
  recomputeBettaSwimBox(world, 1440, 900);
  const { actor } = world;

  enterActorState(world, actor, 'curious', 4.0);
  for (let i = 0; i < 240; i++) stepBettaSimulation(world, (i + 1) * FIXED_DT, FIXED_DT, 1);
  assert.ok(Math.abs(Math.sin(actor.fish.yaw)) > 0.45, `curious turns toward viewer yaw=${actor.fish.yaw.toFixed(2)}`);

  enterActorState(world, actor, 'flare', 4.0);
  for (let i = 0; i < 240; i++) stepBettaSimulation(world, 2.0 + (i + 1) * FIXED_DT, FIXED_DT, 1);
  assert.ok(actor.fish.flare > 0.72 && actor.fish.dorsalLift > 0.7, 'flare opens gill/fin display');

  enterActorState(world, actor, 'burst', 2.4);
  actor.fish.burstTimer = 1.0;
  for (let i = 0; i < 160; i++) stepBettaSimulation(world, 4.0 + (i + 1) * FIXED_DT, FIXED_DT, 1);
  assert.equal(actor.fish.state, 'glide', 'burst state transitions naturally into glide');
});

test('female betta swims freely alongside male with petite proportions, distinct palette, and pair separation', () => {
  const world = createBettaSimWorld();
  recomputeBettaSwimBox(world, 1440, 900);
  assert.equal(world.actors.length, 2);
  assert.equal(world.female.id, 'female');
  assert.equal(world.female.palette, PALETTE_FEMALE);
  assert.ok(world.female.scale < world.actor.scale, 'female is slightly smaller than male');
  assert.ok(world.female.tailMul < world.actor.tailMul && world.female.finMul < world.actor.finMul, 'female has shorter fins than male');

  // Place male and female very close and confirm gentle 3D personal-space separation activates
  world.actor.fish.pos = [0, 0, 0.1];
  world.female.fish.pos = [0.25, 0, -0.1];
  world.actor.fish.vel = [0, 0, 0];
  world.female.fish.vel = [0, 0, 0];
  enterActorState(world, world.actor, 'hover', 4.0);
  enterActorState(world, world.female, 'hover', 4.0);

  const startDist = Math.hypot(
    world.actor.fish.pos[0] - world.female.fish.pos[0],
    world.actor.fish.pos[1] - world.female.fish.pos[1],
    world.actor.fish.pos[2] - world.female.fish.pos[2],
  );
  for (let i = 0; i < 240; i++) {
    stepBettaSimulation(world, (i + 1) * FIXED_DT, FIXED_DT, 1);
  }
  const endDist = Math.hypot(
    world.actor.fish.pos[0] - world.female.fish.pos[0],
    world.actor.fish.pos[1] - world.female.fish.pos[1],
    world.actor.fish.pos[2] - world.female.fish.pos[2],
  );
  assert.ok(endDist > startDist + 0.05, `pair gently separates in 3D (${startDist.toFixed(2)} -> ${endDist.toFixed(2)})`);
  assertFiniteActor(
    world.female.fish.pos,
    world.female.fish.vel,
    world.female.fish.yaw,
    world.female.fish.pitch,
    world.female.fish.roll,
  );
});

