import { BODY_PROFILE } from './geometry';
import {
  BASE_CAUDAL_RADIUS,
  FIXED_DT,
  MAX_SPEED,
  SCALE,
  SL,
  SPEED_FACTOR,
  SPINE_NODES,
  clampVal,
  type FishActorState,
  type SpineNode,
} from './types';

interface ClothConstraint {
  i1: number;
  i2: number;
  k: number;
  len: number;
}

export type ComputeFinTargetFn = (
  u: number,
  v: number,
  flare: number,
  time: number,
  out: Float32Array,
  idx: number,
) => void;

export class ClothFin {
  readonly cols: number;
  readonly rows: number;
  readonly finId: number;
  readonly radialStiff: number;
  readonly crossStiff: number;
  readonly drag: number;
  readonly poseScale: number;
  readonly pos: Float32Array;
  readonly prev: Float32Array;
  readonly rest: Float32Array;
  readonly constraints: ClothConstraint[];
  initialized = false;
  private prevDt = FIXED_DT;

  constructor(
    cols: number,
    rows: number,
    finId: number,
    radialStiff: number,
    crossStiff: number,
    drag: number,
    poseScale = 1.0,
  ) {
    this.cols = cols;
    this.rows = rows;
    this.finId = finId;
    this.radialStiff = radialStiff;
    this.crossStiff = crossStiff;
    this.drag = drag;
    this.poseScale = poseScale;

    const count = cols * rows;
    this.pos = new Float32Array(count * 3);
    this.prev = new Float32Array(count * 3);
    this.rest = new Float32Array(count * 3);
    this.constraints = [];

    const addSpring = (i1: number, i2: number, k: number) => {
      this.constraints.push({ i1, i2, k, len: 0 });
    };

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (r < rows - 1) addSpring(idx, (r + 1) * cols + c, radialStiff);
        if (c < cols - 1) addSpring(idx, r * cols + (c + 1), crossStiff);
        if (r < rows - 1 && c < cols - 1) {
          addSpring(idx, (r + 1) * cols + (c + 1), crossStiff * 0.55);
          addSpring(r * cols + (c + 1), (r + 1) * cols + c, crossStiff * 0.55);
        }
      }
    }
  }

  private initRestLengths(): void {
    for (const s of this.constraints) {
      const i1 = s.i1 * 3;
      const i2 = s.i2 * 3;
      s.len = Math.hypot(
        this.pos[i1] - this.pos[i2],
        this.pos[i1 + 1] - this.pos[i2 + 1],
        this.pos[i1 + 2] - this.pos[i2 + 2],
      );
    }
    this.initialized = true;
  }

  private pushOutOfBody(idx: number, spineNodes: SpineNode[]): void {
    if (this.finId < 1) return;
    const startS = this.finId >= 3 ? 4 : 12;
    const endS = this.finId >= 3 ? 25 : 30;
    for (let s = startS; s <= endS; s += 2) {
      const sn = spineNodes[s];
      const dx = this.pos[idx] - sn.x;
      const dy = this.pos[idx + 1] - sn.y;
      const dz = this.pos[idx + 2] - sn.z;
      const minR = BODY_PROFILE[s].w * 1.18;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < minR * minR && d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = (minR - d) / d;
        this.pos[idx] += dx * push;
        this.pos[idx + 1] += dy * push;
        this.pos[idx + 2] += dz * push;
      }
    }
  }

  private solveConstraints(solverIters: number): void {
    const { cols, pos, constraints } = this;
    for (let iter = 0; iter < solverIters; iter++) {
      for (let i = 0; i < constraints.length; i++) {
        const s = constraints[i];
        const i1 = s.i1 * 3;
        const i2 = s.i2 * 3;
        const dx = pos[i2] - pos[i1];
        const dy = pos[i2 + 1] - pos[i1 + 1];
        const dz = pos[i2 + 2] - pos[i1 + 2];
        const dist = Math.hypot(dx, dy, dz) || 1e-6;

        const maxStretch = s.len * 1.08;
        const minCompress = s.len * 0.88;
        let targetLen = s.len;
        let stiffness = s.k;
        if (dist > maxStretch) {
          targetLen = maxStretch;
          stiffness = 0.99;
        } else if (dist < minCompress) {
          targetLen = minCompress;
          stiffness = 0.94;
        }

        const diff = ((dist - targetLen) / dist) * stiffness;
        const p1Pinned = s.i1 < cols;
        const p2Pinned = s.i2 < cols;
        if (!p1Pinned && !p2Pinned) {
          const h = diff * 0.5;
          pos[i1] += dx * h; pos[i1 + 1] += dy * h; pos[i1 + 2] += dz * h;
          pos[i2] -= dx * h; pos[i2 + 1] -= dy * h; pos[i2 + 2] -= dz * h;
        } else if (p1Pinned && !p2Pinned) {
          pos[i2] -= dx * diff; pos[i2 + 1] -= dy * diff; pos[i2 + 2] -= dz * diff;
        }
      }
    }
  }

  private computeNormal(r: number, c: number, idx: number): [number, number, number] {
    const { cols, pos } = this;
    const idxC1 = (r * cols + Math.min(cols - 1, c + 1)) * 3;
    const idxC0 = (r * cols + Math.max(0, c - 1)) * 3;
    const idxR0 = ((r - 1) * cols + c) * 3;
    const tx = pos[idxC1] - pos[idxC0];
    const ty = pos[idxC1 + 1] - pos[idxC0 + 1];
    const tz = pos[idxC1 + 2] - pos[idxC0 + 2];
    const rx = pos[idx] - pos[idxR0];
    const ry = pos[idx + 1] - pos[idxR0 + 1];
    const rz = pos[idx + 2] - pos[idxR0 + 2];
    const nx = ty * rz - tz * ry;
    const ny = tz * rx - tx * rz;
    const nz = tx * ry - ty * rx;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    return [nx / nLen, ny / nLen, nz / nLen];
  }

  step(
    computeTargetFn: ComputeFinTargetFn,
    time: number,
    relWaterVel: readonly [number, number, number],
    flare: number,
    shudder: number,
    spineNodes: SpineNode[],
    solverIters: number,
    dt = FIXED_DT,
  ): void {
    const { cols, rows, pos, prev, rest } = this;
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1);
        const idx = (r * cols + c) * 3;
        computeTargetFn(u, v, flare, time, rest, idx);
        if (!this.initialized || r === 0) {
          pos[idx] = rest[idx]; pos[idx + 1] = rest[idx + 1]; pos[idx + 2] = rest[idx + 2];
          if (!this.initialized) {
            prev[idx] = rest[idx]; prev[idx + 1] = rest[idx + 1]; prev[idx + 2] = rest[idx + 2];
          }
        }
      }
    }
    if (!this.initialized) {
      this.initRestLengths();
      this.prevDt = dt;
      return;
    }

    const dtScale = clampVal(dt / FIXED_DT, 0.25, 2.5);
    const dtRatio = clampVal(dt / Math.max(1e-4, this.prevDt), 0.5, 2.0);
    const stepDrag = Math.pow(this.drag, dtScale);
    this.prevDt = dt;

    const finPhase = this.finId * 1.65;
    const finSpeed = (1.05 + (this.finId % 3) * 0.22) * SPEED_FACTOR;

    for (let r = 1; r < rows; r++) {
      const radial = r / (rows - 1);
      const edgeLag = Math.pow(1.0 - radial * 0.78, 1.85);
      const posePull = clampVal(0.082 * this.poseScale * edgeLag * dtScale, 0, 0.45);

      for (let c = 0; c < cols; c++) {
        const span = c / Math.max(1, cols - 1);
        const idx = (r * cols + c) * 3;
        const vx = (pos[idx] - prev[idx]) * dtRatio * stepDrag;
        const vy = (pos[idx + 1] - prev[idx + 1]) * dtRatio * stepDrag;
        const vz = (pos[idx + 2] - prev[idx + 2]) * dtRatio * stepDrag;
        prev[idx] = pos[idx]; prev[idx + 1] = pos[idx + 1]; prev[idx + 2] = pos[idx + 2];

        const [nx, ny, nz] = this.computeNormal(r, c, idx);
        const relVx = vx - relWaterVel[0] * dt * 0.45;
        const relVy = vy - relWaterVel[1] * dt * 0.45;
        const relVz = vz - relWaterVel[2] * dt * 0.45;
        const normalFlow = clampVal(relVx * nx + relVy * ny + relVz * nz, -0.025, 0.025);
        const normalDragForce = -normalFlow * 0.24 * radial;

        // Asynchronous sector undulation across individual fin regions (stays alive while hovering/resting)
        const sectorShift = Math.sin(span * Math.PI * 1.45 + finPhase) * 0.7;
        const travelWave =
          Math.sin(time * finSpeed + span * 5.8 + sectorShift - radial * 2.55) * 0.0014 * SCALE * radial * dtScale;
        const ripplePulse =
          (0.45 + 0.55 * Math.sin(time * 0.44 * SPEED_FACTOR + finPhase + span * 1.8)) *
          Math.sin(time * 1.48 * SPEED_FACTOR - radial * 6.8 + span * 3.2) *
          0.0011 *
          SCALE *
          radial *
          dtScale;
        const tremor = Math.sin(time * 4.2 * SPEED_FACTOR + c * 0.4) * 0.0009 * SCALE * shudder * radial * dtScale;
        const silkBuoyancy = 0.00012 * SCALE * radial * (1.0 - 0.4 * flare) * dtScale;

        pos[idx] += vx + (rest[idx] - pos[idx]) * posePull + nx * normalDragForce - relWaterVel[0] * dt * 0.42 * radial;
        pos[idx + 1] += vy + (rest[idx + 1] - pos[idx + 1]) * posePull + ny * normalDragForce - relWaterVel[1] * dt * 0.42 * radial + silkBuoyancy;
        pos[idx + 2] += vz + (rest[idx + 2] - pos[idx + 2]) * posePull + nz * normalDragForce - relWaterVel[2] * dt * 0.42 * radial + travelWave + ripplePulse + tremor;

        if (r >= 2) this.pushOutOfBody(idx, spineNodes);
      }
    }
    this.solveConstraints(solverIters);
  }
}

export interface ActorFinBundle {
  caudalFin: ClothFin;
  dorsalFin: ClothFin;
  analFin: ClothFin;
  pelvicL: ClothFin;
  pelvicR: ClothFin;
  pectoralL: ClothFin;
  pectoralR: ClothFin;
  finList: ClothFin[];
}

export function buildActorFins(qualityOrMul: boolean | number): ActorFinBundle {
  const resMul = typeof qualityOrMul === 'number' ? qualityOrMul : qualityOrMul ? 0.65 : 1.0;
  const caudalFin = new ClothFin(Math.max(20, Math.round(88 * resMul)), Math.max(12, Math.round(28 * resMul)), 0, 0.96, 0.34, 0.942, 0.78);
  const dorsalFin = new ClothFin(Math.max(14, Math.round(40 * resMul)), Math.max(10, Math.round(18 * resMul)), 1, 0.96, 0.36, 0.93, 0.88);
  const analFin = new ClothFin(Math.max(16, Math.round(52 * resMul)), Math.max(10, Math.round(19 * resMul)), 2, 0.96, 0.35, 0.935, 0.88);
  const pelvicL = new ClothFin(Math.max(6, Math.round(10 * resMul)), Math.max(10, Math.round(18 * resMul)), 3, 0.95, 0.44, 0.92, 0.88);
  const pelvicR = new ClothFin(Math.max(6, Math.round(10 * resMul)), Math.max(10, Math.round(18 * resMul)), 3, 0.95, 0.44, 0.92, 0.88);
  const pectoralL = new ClothFin(Math.max(8, Math.round(14 * resMul)), Math.max(6, Math.round(10 * resMul)), 4, 0.95, 0.46, 0.87, 1.0);
  const pectoralR = new ClothFin(Math.max(8, Math.round(14 * resMul)), Math.max(6, Math.round(10 * resMul)), 4, 0.95, 0.46, 0.87, 1.0);

  return {
    caudalFin,
    dorsalFin,
    analFin,
    pelvicL,
    pelvicR,
    pectoralL,
    pectoralR,
    finList: [caudalFin, dorsalFin, analFin, pelvicL, pelvicR, pectoralL, pectoralR],
  };
}

function writeLocalToWorld(
  spineNodes: SpineNode[],
  nodeIdx: number,
  lx: number,
  ly: number,
  lz: number,
  roll: number,
  outArr: Float32Array,
  outIdx: number,
): void {
  const n = spineNodes[nodeIdx];
  const cy = Math.cos(n.yaw);
  const sy = Math.sin(n.yaw);
  const cp = Math.cos(n.pitch);
  const sp = Math.sin(n.pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);

  const y1 = ly * cr - lz * sr;
  const z1 = ly * sr + lz * cr;
  const x2 = lx * cp - y1 * sp;
  const y2 = lx * sp + y1 * cp;

  outArr[outIdx] = n.x + x2 * cy + z1 * sy;
  outArr[outIdx + 1] = n.y + y2;
  outArr[outIdx + 2] = n.z - x2 * sy + z1 * cy;
}

function stepPairedFins(
  fins: ActorFinBundle,
  fish: FishActorState,
  spineNodes: SpineNode[],
  relWater: readonly [number, number, number],
  time: number,
  solverIters: number,
  dt: number,
  finMul = 1.0,
): void {
  const stepPelvic = (fin: ClothFin, sideSign: number) => {
    const pelvicNode = 10;
    fin.step((u, v, fl, t, out, idx) => {
      const taper = Math.pow(1.0 - v * 0.72, 0.85);
      const widthProfile = (Math.sin(u * Math.PI) * 0.7 + 0.3) * taper;
      const bladeLen = v * (0.48 * 1.85 * SL) * (1.0 - u * 0.28) * finMul;
      const sickleX = -Math.pow(v, 1.38) * 0.72 * SCALE * finMul + (u - 0.5) * 0.28 * SCALE * widthProfile;
      const ly = -BODY_PROFILE[pelvicNode].vH * 0.7 - bladeLen * 0.84;
      const lz =
        sideSign * (0.042 * SCALE + v * (0.14 + fl * 0.22) * SCALE * finMul) +
        Math.sin(t * 1.15 * SPEED_FACTOR - v * 3.0 + sideSign) * 0.048 * SCALE * v;
      writeLocalToWorld(spineNodes, pelvicNode, sickleX, ly, lz, fish.roll, out, idx);
    }, time, relWater, fish.flare, fish.shudder, spineNodes, solverIters, dt);
  };
  stepPelvic(fins.pelvicL, 1);
  stepPelvic(fins.pelvicR, -1);

  const stepPectoral = (fin: ClothFin, sideSign: number) => {
    const pecNode = 9;
    const pecScale = 0.72 + 0.28 * finMul;
    fin.step((u, v, fl, t, out, idx) => {
      const isStationary =
        fish.state === 'hover' || fish.state === 'idle' || fish.state === 'rest' || fish.state === 'curious' || fish.state === 'flare';
      const baseFreq = (fish.pecReverse > 0.35 ? 2.45 : isStationary ? 2.1 : 1.55) * SPEED_FACTOR;
      const dirSign = fish.pecReverse > 0.35 || fish.pecBrake > 0.2 ? -1 : 1;
      // Slightly asynchronous L/R sculling (~102 deg phase split) prevents mechanical symmetry
      const phase = dirSign * t * baseFreq * fish.pecFlutterMult + (sideSign > 0 ? 0 : 1.78);
      const strokeAmp = fish.pecReverse > 0.35 ? 0.44 : isStationary ? 0.38 : 0.32;
      const strokeZ = Math.sin(phase) * (strokeAmp + fl * 0.16 + fish.pecBrake * 0.14);
      const strokeX = Math.cos(phase) * (0.17 + fish.pecBrake * 0.16 + fish.pecReverse * 0.18);
      const fan = (u - 0.5) * 1.08;
      const teardrop = Math.sin(u * Math.PI) * 0.35 + 0.65;
      const len = v * (0.54 * 1.32) * SCALE * teardrop * pecScale;
      const lx = -Math.cos(fan) * len * 0.52 + strokeX * v * 0.24 * SCALE;
      const ly = Math.sin(fan) * len * 0.82 - 0.04 * SCALE;
      const lz = sideSign * (BODY_PROFILE[pecNode].w * 0.90 + len * (0.56 + strokeZ));
      writeLocalToWorld(spineNodes, pecNode, lx, ly, lz, fish.roll, out, idx);
    }, time, relWater, fish.flare, fish.shudder, spineNodes, solverIters, dt);
  };
  stepPectoral(fins.pectoralL, 1);
  stepPectoral(fins.pectoralR, -1);
}

export function stepActorFins(
  fins: ActorFinBundle,
  fish: FishActorState,
  spineNodes: SpineNode[],
  waterFlow: readonly [number, number, number],
  time: number,
  solverItersOrLow: boolean | number,
  dt = FIXED_DT,
  finMul = 1.0,
  tailMul = 1.0,
): void {
  const solverIters = typeof solverItersOrLow === 'number' ? solverItersOrLow : solverItersOrLow ? 3 : 4;
  const relWater: [number, number, number] = [
    fish.vel[0] - waterFlow[0],
    fish.vel[1] - waterFlow[1],
    fish.vel[2] - waterFlow[2],
  ];
  const speedNorm = clampVal(Math.hypot(relWater[0], relWater[1], relWater[2]) / Math.max(1e-4, MAX_SPEED), 0, 1);

  fins.caudalFin.step((u, v, fl, t, out, idx) => {
    const accelSpread = speedNorm * 0.06;
    const baseSpread = tailMul < 0.8 ? 0.82 : 1.06;
    const spread = baseSpread + fl * 0.09 + fish.tailFanSpread * 0.12 + accelSpread - fish.finDroop * 0.06;
    const fanAngle = (u - 0.5) * Math.PI * spread;
    const dShape = 1.0 + 0.18 * Math.pow(Math.sin(u * Math.PI), 0.75);
    const radius = v * BASE_CAUDAL_RADIUS * tailMul * dShape * (0.94 + fl * 0.15 + fish.tailFanSpread * 0.07);
    const majorPleat = Math.sin(u * 22.0 + Math.sin(t * 0.85 * SPEED_FACTOR + u * 2.1) * 0.58) * 0.142 * SCALE * tailMul * Math.pow(v, 1.3);
    const minorPleat = Math.cos(u * 52.0 - t * 1.02 * SPEED_FACTOR) * 0.042 * SCALE * tailMul * Math.pow(v, 1.5);
    // Delayed traveling wave propagating cleanly from tail peduncle (v=0) to trailing edge (v=1)
    const spineEndPhase = fish.swimCycle - (SPINE_NODES - 1) * 0.21;
    const delayedTailWave = Math.sin(spineEndPhase - v * 3.15) * (0.065 + 0.065 * fish.tailBeatAmp) * SCALE * Math.pow(v, 1.1);
    const sectorWave = Math.sin(t * 0.92 * SPEED_FACTOR + u * 4.4 - v * 3.1) * 0.078 * SCALE * tailMul * v;
    const droopY = -fish.finDroop * 0.24 * SCALE * tailMul * v * v;
    const rootTuck = (1.0 - Math.min(1.0, v * 5.0)) * 0.055 * SCALE;
    const lx = rootTuck - Math.cos(fanAngle) * radius;
    const ly = Math.sin(fanAngle) * radius + Math.sin(fish.swimCycle * 1.1) * 0.036 * SCALE * v + droopY;
    writeLocalToWorld(spineNodes, SPINE_NODES - 1, lx, ly, majorPleat + minorPleat + delayedTailWave + sectorWave, fish.roll, out, idx);
  }, time, relWater, fish.flare, fish.shudder, spineNodes, solverIters, dt);

  fins.dorsalFin.step((u, v, fl, t, out, idx) => {
    const nodeIdx = Math.min(SPINE_NODES - 2, Math.floor(14 + u * 16));
    const baseH = BODY_PROFILE[nodeIdx].dH * 0.74;
    const rearSail = 0.74 + Math.sin(u * Math.PI * 0.72) * 0.75 + Math.pow(u, 1.3) * 0.52;
    const spanLen = v * (0.96 * 1.5) * SCALE * finMul * rearSail * (0.92 + fl * 0.18 + fish.dorsalLift * 0.14 + fish.tailFanSpread * 0.06);
    const sweepX = v * (0.14 + fish.dorsalLift * 0.08 - u * 0.72 - fish.finDroop * 0.18) * SCALE * finMul;
    const droopY = -fish.finDroop * 0.16 * SCALE * finMul * v * v;
    const pleatZ = Math.sin(u * 18.0 - t * 0.92 * SPEED_FACTOR - v * 2.2) * 0.11 * SCALE * finMul * Math.pow(v, 1.35);
    writeLocalToWorld(spineNodes, nodeIdx, sweepX, baseH + spanLen + droopY, -0.012 * SCALE + pleatZ, fish.roll, out, idx);
  }, time, relWater, fish.flare, fish.shudder, spineNodes, solverIters, dt);

  fins.analFin.step((u, v, fl, t, out, idx) => {
    const nodeIdx = Math.min(SPINE_NODES - 2, Math.floor(11 + u * 19));
    const baseH = -BODY_PROFILE[nodeIdx].vH * 0.74;
    const curtain = 0.85 + Math.sin(u * Math.PI * 0.85) * 0.88 + Math.pow(u, 1.2) * 0.25;
    const spanLen = v * (1.04 * 1.6) * SCALE * finMul * curtain * (0.94 + fl * 0.14 + fish.tailFanSpread * 0.06);
    const sweepX = v * (0.24 - u * 0.78) * SCALE * finMul;
    const pleatZ = Math.cos(u * 22.0 - t * 0.88 * SPEED_FACTOR - v * 2.4) * 0.115 * SCALE * finMul * Math.pow(v, 1.35);
    writeLocalToWorld(spineNodes, nodeIdx, sweepX, baseH - spanLen, 0.012 * SCALE + pleatZ, fish.roll, out, idx);
  }, time, relWater, fish.flare, fish.shudder, spineNodes, solverIters, dt);

  stepPairedFins(fins, fish, spineNodes, relWater, time, solverIters, dt, finMul);
}
