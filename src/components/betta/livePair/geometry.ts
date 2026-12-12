import {
  EYE_NODE,
  SCALE,
  SL,
  SPINE_NODES,
  type BodyMeshBuffers,
  type BodyProfilePoint,
} from './types';

const maxHalfDepth = 0.146 * SL;
const maxHalfWidth = 0.072 * SL;

export const BODY_PROFILE: BodyProfilePoint[] = Array.from({ length: SPINE_NODES }, (_, i) => {
  const t = i / (SPINE_NODES - 1);
  const foreheadRise = Math.pow(Math.min(1.0, t / 0.24), 0.7);
  const browBump = Math.exp(-Math.pow((t - 0.105) / 0.04, 2.0)) * 0.085;
  const bodyArch = Math.sin(Math.pow(t, 0.58) * Math.PI * 0.9);
  const pedunclePinch = t > 0.66 ? 1.0 - 0.34 * Math.pow((t - 0.66) / 0.34, 1.35) : 1.0;
  const dorsalCurve = (0.04 + 0.96 * foreheadRise + browBump) * (0.28 + 0.72 * bodyArch) * pedunclePinch;

  const throatSwell = Math.pow(Math.min(1.0, t / 0.24), 0.64);
  const rearTaper = t > 0.62 ? Math.cos(((t - 0.62) / 0.38) * (Math.PI * 0.46)) : 1.0;
  const ventralCurve = (0.04 + 0.96 * throatSwell) * rearTaper;

  const peduncleScale = 0.175;
  const dH = Math.max(maxHalfDepth * peduncleScale, dorsalCurve * maxHalfDepth);
  const vH = Math.max(maxHalfDepth * peduncleScale, ventralCurve * maxHalfDepth);

  const headWidth = Math.pow(Math.min(1.0, t / 0.22), 0.6);
  const bodyWidth = Math.sin(Math.pow(t, 0.55) * Math.PI * 0.93) * pedunclePinch;
  const halfW = Math.max(maxHalfWidth * 0.19, (0.2 + 0.8 * headWidth) * bodyWidth * maxHalfWidth);

  return { dH, vH, w: halfW };
});

export const EYE_LOCAL_Y = BODY_PROFILE[EYE_NODE].dH * 0.46 + 0.032 * SCALE;
export const EYE_LOCAL_Z = BODY_PROFILE[EYE_NODE].w * 0.76;
export const EYE_RADIUS = 0.095 * SCALE;

interface MeshArrays {
  pos: number[];
  norm: number[];
  uv: number[];
  skin: number[];
  idx: number[];
}

function pushVert(
  arr: MeshArrays,
  x: number,
  y: number,
  z: number,
  u: number,
  v: number,
  matType: number,
  extra: number,
  i0: number,
  i1: number,
  w1: number,
  morph: number,
): number {
  const index = arr.pos.length / 3;
  arr.pos.push(x, y, z);
  arr.norm.push(0, 0, 0);
  arr.uv.push(u, v, matType, extra);
  arr.skin.push(i0, i1, w1, morph);
  return index;
}

function sculptTorsoVertex(
  u: number,
  vCoord: number,
  cosT: number,
  sinT: number,
  prof: BodyProfilePoint,
): [number, number, number, number] {
  const keelFactor = 1.0 - 0.14 * Math.pow(Math.abs(sinT), 2.0);
  let ly = (cosT >= 0 ? cosT * prof.dH : cosT * prof.vH) * keelFactor;
  let lz = sinT * prof.w * (1.0 + 0.12 * Math.abs(sinT));
  let lx = 0;
  let morph = 0.0;

  if (u <= 0.25) {
    const headT = 1.0 - u / 0.25;
    ly += 0.092 * SCALE * Math.pow(headT, 1.32);

    // Recessed orbital eye socket + delicate supraorbital brow ridge
    const socketU = (u - 0.104) / 0.031;
    const socketV = (vCoord - 0.32) / 0.175;
    const socketDist2 = socketU * socketU + socketV * socketV;
    if (socketDist2 < 1.55) {
      lz -= Math.sign(lz) * Math.exp(-socketDist2 * 2.4) * 0.049 * SCALE;
    }
    if (cosT > 0.5 && u > 0.052 && u < 0.148) {
      const browEnv = Math.sin(((u - 0.052) / 0.096) * Math.PI);
      ly += 0.017 * SCALE * browEnv * cosT;
      lz += Math.sign(lz) * 0.016 * SCALE * browEnv * Math.abs(sinT);
    }

    // Characteristic upturned supraterminal Betta mouth & protruding lower mandible
    if (u < 0.12) {
      const jawT = 1.0 - u / 0.12;
      lz *= 1.0 + 0.32 * Math.pow(jawT, 1.1);
      if (cosT >= 0) {
        ly *= 1.0 - 0.34 * Math.pow(jawT, 1.28);
        lx += 0.025 * SCALE * jawT * Math.pow(cosT, 0.72);
      } else {
        const jawBlend = Math.pow(jawT, 1.15) * -cosT;
        morph = jawBlend;
        lx += 0.039 * SCALE * jawBlend;
        ly += 0.008 * SCALE * Math.pow(jawT, 1.4) * Math.abs(cosT);
      }
      // Subtle mouth-corner lip crease around u ≈ 0.065
      const lipRing = Math.exp(-Math.pow((u - 0.058) / 0.014, 2.0)) * Math.max(0, Math.abs(sinT) - 0.25);
      lz -= Math.sign(lz) * 0.006 * SCALE * lipRing;
    }
  }

  // Sculpted operculum (gill cover) rim & overlapping cheek plate margin
  const curveStart = 0.155 - Math.pow(Math.max(0, vCoord - 0.35), 1.6) * 0.07;
  if (u >= curveStart && u <= 0.258) {
    const opT = (u - curveStart) / (0.258 - curveStart);
    const sideFactor = Math.abs(sinT);
    const gillLip = Math.sin(Math.pow(opT, 0.78) * Math.PI);
    lz += Math.sign(lz) * 0.021 * SCALE * gillLip * sideFactor;
    if (opT > 0.82) {
      // Crisp posterior opercular groove shadow recess
      const notch = (opT - 0.82) / 0.18;
      lz -= Math.sign(lz) * 0.009 * SCALE * notch * sideFactor;
    }
    morph = Math.max(morph, Math.pow(opT, 0.85) * sideFactor * 2.0);
  }

  // Throat / branchiostegal beard fold
  if (u >= 0.08 && u <= 0.22 && cosT < -0.78) {
    const throatEnv = Math.sin(((u - 0.08) / 0.14) * Math.PI) * ((-cosT - 0.78) / 0.22);
    ly -= 0.022 * SCALE * throatEnv;
    morph = 3.0 * throatEnv;
  }

  return [lx, ly, lz, morph];
}

function appendTorsoAndNormals(arr: MeshArrays, radialSegs: number): void {
  const restX: number[] = [];
  for (let i = 0; i < SPINE_NODES; i++) {
    const u = i / (SPINE_NODES - 1);
    const prof = BODY_PROFILE[i];
    const i1 = Math.min(SPINE_NODES - 1, i + 1);
    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const vCoord = 1.0 - Math.abs((j / radialSegs) * 2.0 - 1.0);
      const [lx, ly, lz, morph] = sculptTorsoVertex(u, vCoord, Math.cos(theta), Math.sin(theta), prof);
      pushVert(arr, lx, ly, lz, u, vCoord, 0.0, 0.0, i, i1, 0.0, morph);
      restX.push(lx - u * SL);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < SPINE_NODES - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      arr.idx.push(a, b, c, a, c, d);
    }
  }

  const snoutCenter = pushVert(arr, 0.032 * SCALE, 0.078 * SCALE, 0.0, 0.0, 0.5, 0.0, 0.0, 0, 0, 0.0, 0.5);
  restX.push(0.032 * SCALE);
  for (let j = 0; j < radialSegs; j++) {
    arr.idx.push(snoutCenter, j + 1, j);
  }
  const tailRing = (SPINE_NODES - 1) * stride;
  const tailCenter = pushVert(arr, 0.0, 0.0, 0.0, 1.0, 0.5, 0.0, 0.0, SPINE_NODES - 1, SPINE_NODES - 1, 0.0, 0.0);
  restX.push(-SL);
  for (let j = 0; j < radialSegs; j++) {
    arr.idx.push(tailCenter, tailRing + j, tailRing + j + 1);
  }

  for (let i = 0; i < arr.idx.length; i += 3) {
    const v0 = arr.idx[i];
    const v1 = arr.idx[i + 1];
    const v2 = arr.idx[i + 2];
    const i0 = v0 * 3;
    const i1 = v1 * 3;
    const i2 = v2 * 3;
    const e1x = restX[v1] - restX[v0];
    const e1y = arr.pos[i1 + 1] - arr.pos[i0 + 1];
    const e1z = arr.pos[i1 + 2] - arr.pos[i0 + 2];
    const e2x = restX[v2] - restX[v0];
    const e2y = arr.pos[i2 + 1] - arr.pos[i0 + 1];
    const e2z = arr.pos[i2 + 2] - arr.pos[i0 + 2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    arr.norm[i0] += nx; arr.norm[i0 + 1] += ny; arr.norm[i0 + 2] += nz;
    arr.norm[i1] += nx; arr.norm[i1 + 1] += ny; arr.norm[i1 + 2] += nz;
    arr.norm[i2] += nx; arr.norm[i2 + 1] += ny; arr.norm[i2 + 2] += nz;
  }

  const vCount = arr.pos.length / 3;
  for (let i = 0; i < vCount; i++) {
    const p = i * 3;
    const l = Math.hypot(arr.norm[p], arr.norm[p + 1], arr.norm[p + 2]) || 1;
    arr.norm[p] /= l;
    arr.norm[p + 1] /= l;
    arr.norm[p + 2] /= l;
  }
}

function appendLayeredEye(arr: MeshArrays, sideSign: number, isCornea: boolean, rings: number, segs: number): void {
  const r = isCornea ? EYE_RADIUS * 1.07 : EYE_RADIUS;
  const eyeZ = sideSign * EYE_LOCAL_Z;
  const startV = arr.pos.length / 3;

  for (let lat = 0; lat <= rings; lat++) {
    const phi = (lat / rings) * Math.PI;
    for (let lon = 0; lon <= segs; lon++) {
      const th = (lon / segs) * Math.PI * 2;
      const nx = Math.sin(phi) * Math.cos(th);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(th);
      const vIdx = pushVert(
        arr,
        nx * r,
        EYE_LOCAL_Y + ny * r,
        eyeZ + nz * r,
        nx,
        ny,
        isCornea ? 3.0 : 2.0,
        0.0,
        EYE_NODE,
        EYE_NODE,
        0.0,
        0.0,
      );
      arr.norm[vIdx * 3] = nx;
      arr.norm[vIdx * 3 + 1] = ny;
      arr.norm[vIdx * 3 + 2] = nz;
    }
  }

  for (let lat = 0; lat < rings; lat++) {
    for (let lon = 0; lon < segs; lon++) {
      const a = startV + lat * (segs + 1) + lon;
      const b = startV + (lat + 1) * (segs + 1) + lon;
      const c = b + 1;
      const d = a + 1;
      arr.idx.push(a, b, c, a, c, d);
    }
  }
}

function resolveBodyMeshDetail(lowOrCfg: boolean | { radialSegs: number; eyeRings: number; eyeSegs: number }) {
  if (typeof lowOrCfg !== 'boolean') return lowOrCfg;
  return lowOrCfg ? { radialSegs: 28, eyeRings: 9, eyeSegs: 12 } : { radialSegs: 48, eyeRings: 12, eyeSegs: 16 };
}

function uploadArrayBuf(gl: WebGLRenderingContext, buf: WebGLBuffer | null, data: Float32Array): void {
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
}

export function buildStaticBodyMesh(
  gl: WebGLRenderingContext,
  lowOrCfg: boolean | { radialSegs: number; eyeRings: number; eyeSegs: number },
  useUint32: boolean,
  existing?: BodyMeshBuffers | null,
): BodyMeshBuffers {
  const { radialSegs, eyeRings, eyeSegs } = resolveBodyMeshDetail(lowOrCfg);
  const arr: MeshArrays = { pos: [], norm: [], uv: [], skin: [], idx: [] };
  appendTorsoAndNormals(arr, radialSegs);

  appendLayeredEye(arr, 1, false, eyeRings, eyeSegs);
  appendLayeredEye(arr, -1, false, eyeRings, eyeSegs);
  const bodyAndInnerEyeEnd = arr.idx.length;

  appendLayeredEye(arr, 1, true, eyeRings, eyeSegs);
  appendLayeredEye(arr, -1, true, eyeRings, eyeSegs);
  const corneaEnd = arr.idx.length;

  const posBuf = existing?.posBuf ?? gl.createBuffer();
  const normBuf = existing?.normBuf ?? gl.createBuffer();
  const uvBuf = existing?.uvBuf ?? gl.createBuffer();
  const skinBuf = existing?.skinBuf ?? gl.createBuffer();
  const idxBuf = existing?.idxBuf ?? gl.createBuffer();

  uploadArrayBuf(gl, posBuf, new Float32Array(arr.pos));
  uploadArrayBuf(gl, normBuf, new Float32Array(arr.norm));
  uploadArrayBuf(gl, uvBuf, new Float32Array(arr.uv));
  uploadArrayBuf(gl, skinBuf, new Float32Array(arr.skin));

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    useUint32 ? new Uint32Array(arr.idx) : new Uint16Array(arr.idx),
    gl.STATIC_DRAW,
  );

  return { posBuf, normBuf, uvBuf, skinBuf, idxBuf, bodyAndInnerEyeEnd, corneaEnd };
}

export function disposeStaticBodyMesh(gl: WebGLRenderingContext, mesh: BodyMeshBuffers | null): void {
  if (!mesh) return;
  if (mesh.posBuf) gl.deleteBuffer(mesh.posBuf);
  if (mesh.normBuf) gl.deleteBuffer(mesh.normBuf);
  if (mesh.uvBuf) gl.deleteBuffer(mesh.uvBuf);
  if (mesh.skinBuf) gl.deleteBuffer(mesh.skinBuf);
  if (mesh.idxBuf) gl.deleteBuffer(mesh.idxBuf);
}
