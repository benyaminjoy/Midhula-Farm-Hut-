import type React from 'react';
import { buildActorFins } from './cloth';
import {
  EYE_LOCAL_Y,
  EYE_LOCAL_Z,
  EYE_RADIUS,
  buildStaticBodyMesh,
  disposeStaticBodyMesh,
} from './geometry';
import {
  LIVE_PAIR_QUALITY_CONFIGS,
  createLivePairFpsMonitor,
  isMobileViewport,
  resolveLivePairQuality,
  type LivePairQualityConfig,
} from './quality';
import { ENV_FS, ENV_VS, FISH_FS, FISH_VS, PairMat4, createProgram } from './shaders';
import {
  buildFishDebugSnapshot,
  createBettaSimWorld,
  enterActorState,
  recomputeBettaSwimBox,
  runScreenSafetyNet,
  stepBettaSimulation,
  triggerLongFlareDisplay,
  triggerTapReaction,
  type BettaSimWorld,
  type FishActor,
} from './simulation';
import {
  buildActorTextures,
  buildEnvCubeMap,
  disposeActorTextures,
  queryAnisotropy,
} from './textures';
import {
  FIXED_DT,
  FOV_RAD,
  MAX_DYN_INDICES,
  MAX_DYN_VERTS,
  MAX_STEPS_PER_FRAME,
  clampVal,
  type BettaDebugInfo,
  type BettaQuality,
  type BodyMeshBuffers,
  type DomSwimBounds,
} from './types';

export interface LiveBettaRendererOptions {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
  heroEl: HTMLElement;
  textBlockRef?: React.RefObject<HTMLDivElement | null>;
  quality?: BettaQuality;
  onVisible: () => void;
  onReady: () => void;
  onFatalError: () => void;
  onDebugUpdate?: (info: BettaDebugInfo) => void;
  onContextLostChange?: (lost: boolean) => void;
  onViewportChange?: (inViewport: boolean) => void;
}

export type LivePairRendererOptions = LiveBettaRendererOptions;

export interface LiveBettaRendererHandle {
  cleanup: () => void;
}

export type LivePairRendererHandle = LiveBettaRendererHandle;

interface DynamicBuffers {
  envQuadVbo: WebGLBuffer | null;
  posBuf: WebGLBuffer | null;
  normBuf: WebGLBuffer | null;
  uvBuf: WebGLBuffer | null;
  skinBuf: WebGLBuffer | null;
  idxBuf: WebGLBuffer | null;
  dPos: Float32Array;
  dNorm: Float32Array;
  dUv: Float32Array;
  dSkin: Float32Array;
  dIdx: Uint32Array | Uint16Array;
}

interface BettaGpuState {
  gl: WebGLRenderingContext;
  useUint32: boolean;
  envProg: WebGLProgram | null;
  fishProg: WebGLProgram | null;
  bodyMesh: BodyMeshBuffers | null;
  dyn: DynamicBuffers;
  texEnvCube: WebGLTexture | null;
}

interface RuntimePerfState {
  cfg: LivePairQualityConfig;
  simplified: boolean;
  errors: number;
  cssW: number;
  cssH: number;
}

function createDynamicBuffers(gl: WebGLRenderingContext, useUint32: boolean): DynamicBuffers {
  const envQuadVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, envQuadVbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  return {
    envQuadVbo,
    posBuf: gl.createBuffer(),
    normBuf: gl.createBuffer(),
    uvBuf: gl.createBuffer(),
    skinBuf: gl.createBuffer(),
    idxBuf: gl.createBuffer(),
    dPos: new Float32Array(MAX_DYN_VERTS * 3),
    dNorm: new Float32Array(MAX_DYN_VERTS * 3),
    dUv: new Float32Array(MAX_DYN_VERTS * 4),
    dSkin: new Float32Array(MAX_DYN_VERTS * 4),
    dIdx: useUint32 ? new Uint32Array(MAX_DYN_INDICES) : new Uint16Array(MAX_DYN_INDICES),
  };
}

function bindVertexBuffers(
  gl: WebGLRenderingContext,
  fishProg: WebGLProgram,
  posB: WebGLBuffer | null,
  normB: WebGLBuffer | null,
  uvB: WebGLBuffer | null,
  skinB: WebGLBuffer | null,
): void {
  const aPosLoc = gl.getAttribLocation(fishProg, 'aPos');
  const aNormLoc = gl.getAttribLocation(fishProg, 'aNormal');
  const aUvTypeLoc = gl.getAttribLocation(fishProg, 'aUvType');
  const aSkinLoc = gl.getAttribLocation(fishProg, 'aSkinData');

  gl.bindBuffer(gl.ARRAY_BUFFER, posB);
  gl.enableVertexAttribArray(aPosLoc);
  gl.vertexAttribPointer(aPosLoc, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, normB);
  gl.enableVertexAttribArray(aNormLoc);
  gl.vertexAttribPointer(aNormLoc, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, uvB);
  gl.enableVertexAttribArray(aUvTypeLoc);
  gl.vertexAttribPointer(aUvTypeLoc, 4, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, skinB);
  gl.enableVertexAttribArray(aSkinLoc);
  gl.vertexAttribPointer(aSkinLoc, 4, gl.FLOAT, false, 0, 0);
}

function setActorUniforms(
  gl: WebGLRenderingContext,
  fishProg: WebGLProgram,
  actor: FishActor,
  texEnvCube: WebGLTexture | null,
): void {
  const { fish, palette, tex } = actor;
  gl.uniform1f(gl.getUniformLocation(fishProg, 'uFlare'), fish.flare);
  gl.uniform1f(gl.getUniformLocation(fishProg, 'uTurnSquash'), fish.turnSquash);
  gl.uniform1f(gl.getUniformLocation(fishProg, 'uGillPump'), fish.gillPump);
  gl.uniform2f(gl.getUniformLocation(fishProg, 'uEyeRot'), fish.eyeYaw, fish.eyePitch);
  gl.uniform4fv(gl.getUniformLocation(fishProg, 'uSpinePos'), actor.spinePosUpload);
  gl.uniform4fv(gl.getUniformLocation(fishProg, 'uSpineRot'), actor.spineRotUpload);
  gl.uniform1f(gl.getUniformLocation(fishProg, 'uActScale'), actor.scale);
  gl.uniform3f(
    gl.getUniformLocation(fishProg, 'uActOrigin'),
    actor.spineNodes[0].x,
    actor.spineNodes[0].y,
    actor.spineNodes[0].z,
  );

  gl.uniform3fv(gl.getUniformLocation(fishProg, 'uIridBase'), palette.iridBase);
  gl.uniform3fv(gl.getUniformLocation(fishProg, 'uIridShift'), palette.iridShift);
  gl.uniform3fv(gl.getUniformLocation(fishProg, 'uFinRoot'), palette.finRoot);
  gl.uniform3fv(gl.getUniformLocation(fishProg, 'uFinMid'), palette.finMid);
  gl.uniform3fv(gl.getUniformLocation(fishProg, 'uFinEdge'), palette.finEdge);
  gl.uniform3fv(gl.getUniformLocation(fishProg, 'uFinLace'), palette.finLace);
  gl.uniform3fv(gl.getUniformLocation(fishProg, 'uIrisCol'), palette.iris);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex?.a ?? null);
  gl.uniform1i(gl.getUniformLocation(fishProg, 'uAlbedoMap'), 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, tex?.n ?? null);
  gl.uniform1i(gl.getUniformLocation(fishProg, 'uNormalMap'), 1);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, tex?.r ?? null);
  gl.uniform1i(gl.getUniformLocation(fishProg, 'uRoughMetalMap'), 2);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, tex?.f ?? null);
  gl.uniform1i(gl.getUniformLocation(fishProg, 'uFinMap'), 3);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, texEnvCube);
  gl.uniform1i(gl.getUniformLocation(fishProg, 'uEnvMap'), 4);
}

function computeFinNormals(dyn: DynamicBuffers, vCount: number, finIndexEnd: number): void {
  const { dPos, dNorm, dIdx } = dyn;
  for (let i = 0; i < finIndexEnd; i += 3) {
    const i0 = dIdx[i] * 3;
    const i1 = dIdx[i + 1] * 3;
    const i2 = dIdx[i + 2] * 3;
    const e1x = dPos[i1] - dPos[i0], e1y = dPos[i1 + 1] - dPos[i0 + 1], e1z = dPos[i1 + 2] - dPos[i0 + 2];
    const e2x = dPos[i2] - dPos[i0], e2y = dPos[i2 + 1] - dPos[i0 + 1], e2z = dPos[i2 + 2] - dPos[i0 + 2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    dNorm[i0] += nx; dNorm[i0 + 1] += ny; dNorm[i0 + 2] += nz;
    dNorm[i1] += nx; dNorm[i1 + 1] += ny; dNorm[i1 + 2] += nz;
    dNorm[i2] += nx; dNorm[i2 + 1] += ny; dNorm[i2 + 2] += nz;
  }
  for (let i = 0; i < vCount; i++) {
    const p = i * 3;
    const l = Math.hypot(dNorm[p], dNorm[p + 1], dNorm[p + 2]) || 1;
    dNorm[p] /= l; dNorm[p + 1] /= l; dNorm[p + 2] /= l;
  }
}

function appendWaterMotes(
  dyn: DynamicBuffers,
  world: BettaSimWorld,
  startV: number,
  moteLimit: number,
): number {
  let vCount = startV;
  if (moteLimit <= 0) return vCount;
  const maxCount = Math.min(world.waterMotes.length, moteLimit);
  for (let i = 0; i < maxCount; i++) {
    const m = world.waterMotes[i];
    const p3 = vCount * 3;
    const p4 = vCount * 4;
    dyn.dPos[p3] = m.x; dyn.dPos[p3 + 1] = m.y; dyn.dPos[p3 + 2] = m.z;
    dyn.dUv[p4] = m.alpha; dyn.dUv[p4 + 1] = 0.0; dyn.dUv[p4 + 2] = 4.0; dyn.dUv[p4 + 3] = m.size;
    vCount++;
  }
  return vCount;
}

function uploadFinsAndParticles(
  gl: WebGLRenderingContext,
  dyn: DynamicBuffers,
  world: BettaSimWorld,
  actor: FishActor,
  eye: readonly number[],
  moteLimit: number,
): { vCount: number; finIndexEnd: number; particleStartV: number } {
  const { dPos, dNorm, dUv, dSkin, dIdx } = dyn;
  let vCount = 0;
  let iCount = 0;

  const sortedFins = actor.fins.finList.slice().sort((a, b) => {
    const ia = Math.floor(a.rows * 0.5 * a.cols + a.cols * 0.5) * 3;
    const ib = Math.floor(b.rows * 0.5 * b.cols + b.cols * 0.5) * 3;
    const da = Math.hypot(a.pos[ia] - eye[0], a.pos[ia + 1] - eye[1], a.pos[ia + 2] - eye[2]);
    const db = Math.hypot(b.pos[ib] - eye[0], b.pos[ib + 1] - eye[1], b.pos[ib + 2] - eye[2]);
    return db - da;
  });

  for (const fin of sortedFins) {
    const { cols, rows, pos, finId } = fin;
    const startV = vCount;
    for (let r = 0; r < rows; r++) {
      const radial = r / (rows - 1);
      for (let c = 0; c < cols; c++) {
        const sIdx = (r * cols + c) * 3;
        const p3 = vCount * 3;
        const p4 = vCount * 4;
        dPos[p3] = pos[sIdx]; dPos[p3 + 1] = pos[sIdx + 1]; dPos[p3 + 2] = pos[sIdx + 2];
        dNorm[p3] = 0; dNorm[p3 + 1] = 0; dNorm[p3 + 2] = 0;
        dUv[p4] = radial; dUv[p4 + 1] = c / (cols - 1); dUv[p4 + 2] = 1.0; dUv[p4 + 3] = finId;
        vCount++;
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = startV + r * cols + c;
        const b = startV + (r + 1) * cols + c;
        const d = startV + r * cols + (c + 1);
        const e = startV + (r + 1) * cols + (c + 1);
        dIdx[iCount++] = a; dIdx[iCount++] = b; dIdx[iCount++] = e;
        dIdx[iCount++] = a; dIdx[iCount++] = e; dIdx[iCount++] = d;
      }
    }
  }

  const finIndexEnd = iCount;
  computeFinNormals(dyn, vCount, finIndexEnd);
  const particleStartV = vCount;
  vCount = appendWaterMotes(dyn, world, particleStartV, moteLimit);

  gl.bindBuffer(gl.ARRAY_BUFFER, dyn.posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, dPos.subarray(0, vCount * 3), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, dyn.normBuf);
  gl.bufferData(gl.ARRAY_BUFFER, dNorm.subarray(0, vCount * 3), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, dyn.uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, dUv.subarray(0, vCount * 4), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, dyn.skinBuf);
  gl.bufferData(gl.ARRAY_BUFFER, dSkin.subarray(0, vCount * 4), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dyn.idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, dIdx.subarray(0, finIndexEnd), gl.DYNAMIC_DRAW);

  return { vCount, finIndexEnd, particleStartV };
}

function isInteractiveUi(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('a,button,input,select,textarea,[role="button"],[role="tab"]'));
}

function clientToNdc(container: HTMLElement, clientX: number, clientY: number): [number, number] {
  const rect = container.getBoundingClientRect();
  const nx = clampVal(((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, -1, 1);
  const ny = clampVal(-(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1), -1, 1);
  return [nx, ny];
}

function mapNdcToSwimZone(world: BettaSimWorld, nx: number, ny: number): [number, number] {
  const { swimBox } = world;
  const wx = clampVal(nx * swimBox.halfW, swimBox.centerX - swimBox.x, swimBox.centerX + swimBox.x);
  const wy = clampVal(ny * swimBox.halfH, swimBox.centerY - swimBox.y, swimBox.centerY + swimBox.y);
  return [wx, wy];
}

function handlePointerHover(world: BettaSimWorld, nx: number, ny: number, now: number): void {
  const { pointer, swimBox } = world;
  const dtMove = Math.max(0.008, (now - pointer.lastActive) / 1000);
  pointer.ndcX = nx;
  pointer.ndcY = ny;
  const [nextX, nextY] = mapNdcToSwimZone(world, nx, ny);
  pointer.speed = Math.hypot(nextX - pointer.prevX, nextY - pointer.prevY) / dtMove;
  pointer.prevX = nextX;
  pointer.prevY = nextY;
  pointer.x = nextX;
  pointer.y = nextY;
  pointer.active = true;
  pointer.lastActive = now;

  const u = nx * 0.5 + 0.5;
  const inFishZone = u >= swimBox.uMin - 0.08 && u <= swimBox.uMax + 0.04;
  if (!inFishZone || now <= pointer.followCooldownUntil) return;

  for (const a of world.actors) {
    const dist = Math.hypot(nextX - a.fish.pos[0], nextY - a.fish.pos[1]);
    const curiousRadius = Math.max(0.95, swimBox.x * (a.fish.mood === 'curious' ? 0.8 : 0.6));
    if (dist < curiousRadius && a.fish.pointerFollowTimer <= 0 && a.fish.flareBoostTimer <= 0) {
      a.fish.pointerFollowTimer = 4.2;
      pointer.followCooldownUntil = now + 8000;
      if (dist > 0.45 && a.fish.state !== 'swim') {
        enterActorState(world, a, 'swim');
      }
      break;
    }
  }
}

function attachHeroInteractions(heroEl: HTMLElement, container: HTMLElement, world: BettaSimWorld): () => void {
  let longPressTimer: number | null = null;
  let longPressTriggered = false;
  let downX = 0;
  let downY = 0;
  let downOnStage = false;

  const clearLP = () => {
    if (longPressTimer !== null) {
      window.clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  const onDown = (e: PointerEvent) => {
    if (isInteractiveUi(e.target)) { downOnStage = false; return; }
    downOnStage = true;
    downX = e.clientX; downY = e.clientY;
    const [nx, ny] = clientToNdc(container, e.clientX, e.clientY);
    const [wx, wy] = mapNdcToSwimZone(world, nx, ny);
    const { pointer } = world;
    pointer.ndcX = nx; pointer.ndcY = ny;
    pointer.x = wx; pointer.y = wy;
    pointer.prevX = wx; pointer.prevY = wy;
    pointer.active = true; pointer.lastActive = performance.now();
    longPressTriggered = false;
    clearLP();
    longPressTimer = window.setTimeout(() => {
      longPressTriggered = true;
      triggerLongFlareDisplay(world);
    }, 450);
  };

  const onMove = (e: PointerEvent) => {
    if (downOnStage && Math.hypot(e.clientX - downX, e.clientY - downY) > 12) clearLP();
    const [nx, ny] = clientToNdc(container, e.clientX, e.clientY);
    handlePointerHover(world, nx, ny, performance.now());
  };

  const onUp = (e: PointerEvent) => {
    clearLP();
    const active = downOnStage;
    downOnStage = false;
    if (!active || isInteractiveUi(e.target) || longPressTriggered) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) <= 14) {
      triggerTapReaction(world);
    }
  };

  const onDblClick = (e: MouseEvent) => {
    if (!isInteractiveUi(e.target)) triggerLongFlareDisplay(world);
  };
  const onCancel = () => { clearLP(); downOnStage = false; };

  heroEl.addEventListener('pointerdown', onDown, { passive: true });
  heroEl.addEventListener('pointermove', onMove, { passive: true });
  heroEl.addEventListener('pointerup', onUp, { passive: true });
  heroEl.addEventListener('pointercancel', onCancel, { passive: true });
  heroEl.addEventListener('dblclick', onDblClick);
  return () => {
    clearLP();
    heroEl.removeEventListener('pointerdown', onDown);
    heroEl.removeEventListener('pointermove', onMove);
    heroEl.removeEventListener('pointerup', onUp);
    heroEl.removeEventListener('pointercancel', onCancel);
    heroEl.removeEventListener('dblclick', onDblClick);
  };
}

function drawActorPass(
  gpu: BettaGpuState,
  world: BettaSimWorld,
  actor: FishActor,
  smoothEye: readonly number[],
  moteLimit: number,
  idxType: number,
  idxBytes: number,
): void {
  const { gl, fishProg, bodyMesh, dyn, texEnvCube } = gpu;
  if (!fishProg || !bodyMesh) return;

  setActorUniforms(gl, fishProg, actor, texEnvCube);
  bindVertexBuffers(gl, fishProg, bodyMesh.posBuf, bodyMesh.normBuf, bodyMesh.uvBuf, bodyMesh.skinBuf);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bodyMesh.idxBuf);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  gl.drawElements(gl.TRIANGLES, bodyMesh.bodyAndInnerEyeEnd, idxType, 0);

  const dynInfo = uploadFinsAndParticles(gl, dyn, world, actor, smoothEye, moteLimit);
  bindVertexBuffers(gl, fishProg, dyn.posBuf, dyn.normBuf, dyn.uvBuf, dyn.skinBuf);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dyn.idxBuf);

  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.FRONT);
  gl.drawElements(gl.TRIANGLES, dynInfo.finIndexEnd, idxType, 0);
  gl.cullFace(gl.BACK);
  gl.drawElements(gl.TRIANGLES, dynInfo.finIndexEnd, idxType, 0);
  gl.disable(gl.CULL_FACE);

  if (moteLimit > 0 && dynInfo.vCount > dynInfo.particleStartV) {
    gl.drawArrays(gl.POINTS, dynInfo.particleStartV, dynInfo.vCount - dynInfo.particleStartV);
  }

  bindVertexBuffers(gl, fishProg, bodyMesh.posBuf, bodyMesh.normBuf, bodyMesh.uvBuf, bodyMesh.skinBuf);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bodyMesh.idxBuf);
  gl.drawElements(
    gl.TRIANGLES,
    bodyMesh.corneaEnd - bodyMesh.bodyAndInnerEyeEnd,
    idxType,
    bodyMesh.bodyAndInnerEyeEnd * idxBytes,
  );
  gl.depthMask(true);
}

function drawFrame(
  gpu: BettaGpuState,
  world: BettaSimWorld,
  viewMat: Float32Array,
  projMat: Float32Array,
  smoothEye: readonly number[],
  projScratch: Float32Array,
  time: number,
  moteLimit: number,
): void {
  const { gl, envProg, fishProg, bodyMesh, dyn, useUint32 } = gpu;
  if (!envProg || !fishProg || !bodyMesh) return;

  gl.clearColor(0.0, 0.0, 0.0, 0.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  gl.useProgram(envProg);
  gl.disable(gl.DEPTH_TEST);
  const envQuadLoc = gl.getAttribLocation(envProg, 'aQuad');
  gl.bindBuffer(gl.ARRAY_BUFFER, dyn.envQuadVbo);
  gl.enableVertexAttribArray(envQuadLoc);
  gl.vertexAttribPointer(envQuadLoc, 2, gl.FLOAT, false, 0, 0);

  gl.uniform1f(gl.getUniformLocation(envProg, 'uTime'), time);
  gl.uniform2f(gl.getUniformLocation(envProg, 'uParallax'), world.pointer.ndcX, world.pointer.ndcY);
  const midSpine = world.actor.spineNodes[16];
  PairMat4.projectPoint(midSpine.x, midSpine.y, midSpine.z, viewMat, projMat, projScratch);
  gl.uniform2f(gl.getUniformLocation(envProg, 'uFishScreenPos'), projScratch[0], projScratch[1]);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  gl.useProgram(fishProg);
  gl.uniformMatrix4fv(gl.getUniformLocation(fishProg, 'uProj'), false, projMat);
  gl.uniformMatrix4fv(gl.getUniformLocation(fishProg, 'uView'), false, viewMat);
  gl.uniform3fv(gl.getUniformLocation(fishProg, 'uCamPos'), smoothEye);
  gl.uniform1f(gl.getUniformLocation(fishProg, 'uTime'), time);
  gl.uniform3f(gl.getUniformLocation(fishProg, 'uEyeCenter'), EYE_LOCAL_Y, EYE_LOCAL_Z, EYE_RADIUS);

  const idxType = useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
  const idxBytes = useUint32 ? 4 : 2;

  // Sort male & female back-to-front so translucent fins alpha-blend cleanly over the farther fish
  const orderedActors = world.actors.slice().sort((a, b) => {
    const da = Math.hypot(a.fish.pos[0] - smoothEye[0], a.fish.pos[1] - smoothEye[1], a.fish.pos[2] - smoothEye[2]);
    const db = Math.hypot(b.fish.pos[0] - smoothEye[0], b.fish.pos[1] - smoothEye[1], b.fish.pos[2] - smoothEye[2]);
    return db - da;
  });

  for (let i = 0; i < orderedActors.length; i++) {
    const drawMotes = i === orderedActors.length - 1 ? moteLimit : 0;
    drawActorPass(gpu, world, orderedActors[i], smoothEye, drawMotes, idxType, idxBytes);
  }
}

function populateGpuResources(
  gpu: BettaGpuState,
  world: BettaSimWorld,
  cfg: LivePairQualityConfig,
): boolean {
  const { gl, useUint32 } = gpu;
  const aniso = queryAnisotropy(gl);
  gpu.envProg = createProgram(gl, ENV_VS, ENV_FS);
  gpu.fishProg = createProgram(gl, FISH_VS, FISH_FS);
  if (!gpu.envProg || !gpu.fishProg) return false;

  gpu.dyn = createDynamicBuffers(gl, useUint32);
  gpu.texEnvCube = buildEnvCubeMap(gl);
  const texDims = { texWidth: cfg.texWidth, texHeight: cfg.texHeight, finTexSize: cfg.finTexSize };
  for (const a of world.actors) {
    a.tex = buildActorTextures(gl, a.palette, aniso, texDims);
    a.fins = buildActorFins(cfg.finResMul);
  }
  gpu.bodyMesh = buildStaticBodyMesh(gl, cfg, useUint32, null);
  return true;
}

function disposeGpuResources(gpu: BettaGpuState, world: BettaSimWorld): void {
  const { gl } = gpu;
  disposeStaticBodyMesh(gl, gpu.bodyMesh);
  const dynBufs = [gpu.dyn.envQuadVbo, gpu.dyn.posBuf, gpu.dyn.normBuf, gpu.dyn.uvBuf, gpu.dyn.skinBuf, gpu.dyn.idxBuf];
  for (const b of dynBufs) if (b) gl.deleteBuffer(b);
  for (const a of world.actors) disposeActorTextures(gl, a.tex);
  if (gpu.texEnvCube) gl.deleteTexture(gpu.texEnvCube);
  if (gpu.envProg) gl.deleteProgram(gpu.envProg);
  if (gpu.fishProg) gl.deleteProgram(gpu.fishProg);
}

function attachFontObserver(onResize: () => void): () => void {
  let active = true;
  const fontSet = typeof document !== 'undefined' ? document.fonts : undefined;
  fontSet?.ready?.then(() => { if (active) onResize(); }).catch(() => {});
  const onDone = () => { if (active) onResize(); };
  fontSet?.addEventListener?.('loadingdone', onDone);
  return () => {
    active = false;
    fontSet?.removeEventListener?.('loadingdone', onDone);
  };
}

function attachLifecycleObservers(
  opts: LiveBettaRendererOptions,
  onResize: () => void,
  onRunChange: (running: boolean) => void,
  onContextLost: (e: Event) => void,
  onContextRestored: () => void,
): () => void {
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
  ro?.observe(opts.container);
  if (opts.textBlockRef?.current) ro?.observe(opts.textBlockRef.current);
  if (!ro) window.addEventListener('resize', onResize);
  const onOrient = () => window.setTimeout(onResize, 60);
  window.addEventListener('orientationchange', onOrient);
  const detachFonts = attachFontObserver(onResize);

  let inViewport = true;
  const syncRunning = () => onRunChange(inViewport && !document.hidden);

  const io =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          inViewport = entries[0]?.isIntersecting ?? true;
          opts.onViewportChange?.(inViewport);
          syncRunning();
        }, { threshold: 0.05 })
      : null;
  io?.observe(opts.container);

  const onVis = () => syncRunning();
  document.addEventListener('visibilitychange', onVis);
  opts.canvas.addEventListener('webglcontextlost', onContextLost, false);
  opts.canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  return () => {
    ro?.disconnect();
    if (!ro) window.removeEventListener('resize', onResize);
    io?.disconnect();
    detachFonts();
    window.removeEventListener('orientationchange', onOrient);
    document.removeEventListener('visibilitychange', onVis);
    opts.canvas.removeEventListener('webglcontextlost', onContextLost);
    opts.canvas.removeEventListener('webglcontextrestored', onContextRestored);
  };
}

interface LoopController {
  start: () => void;
  setRunning: (running: boolean) => void;
  onContextLost: (e: Event) => void;
  onContextRestored: () => void;
  resize: () => void;
  stop: () => void;
  isContextLost: () => boolean;
}

function getFreeSwimPxRect(
  cRect: DOMRect,
): { leftPx: number; rightPx: number; zoneTopPx: number; zoneBotPx: number } {
  const margin = 20;
  const headerRect = document.querySelector('header')?.getBoundingClientRect();
  const tabRect = document.querySelector('[data-mobile-tabbar]')?.getBoundingClientRect();

  const headerBottom = headerRect ? Math.max(0, headerRect.bottom - cRect.top) : 0;
  const zoneTopPx = headerBottom + margin;
  const hasTabBar = tabRect && tabRect.height > 0 && tabRect.top < cRect.bottom;
  const bottomLimit = hasTabBar ? tabRect.top - cRect.top : cRect.height;
  const zoneBotPx = Math.max(zoneTopPx + 120, Math.min(cRect.height, bottomLimit) - margin);

  return { leftPx: margin, rightPx: Math.max(margin + 120, cRect.width - margin), zoneTopPx, zoneBotPx };
}

function measureDomSwimBounds(opts: LiveBettaRendererOptions): DomSwimBounds | undefined {
  const cRect = opts.container.getBoundingClientRect();
  if (cRect.width < 40 || cRect.height < 40) return undefined;

  const { leftPx, rightPx, zoneTopPx, zoneBotPx } = getFreeSwimPxRect(cRect);
  const uMin = clampVal(leftPx / cRect.width, 0.03, 0.82);
  const uMax = clampVal(rightPx / cRect.width, uMin + 0.14, 0.97);
  const vMin = clampVal(1 - zoneBotPx / cRect.height, 0.05, 0.82);
  const vMax = clampVal(1 - zoneTopPx / cRect.height, vMin + 0.14, 0.95);
  return { uMin, uMax, vMin, vMax };
}

function resizeCanvasToContainer(
  opts: LiveBettaRendererOptions,
  gl: WebGLRenderingContext,
  world: BettaSimWorld,
  perf: RuntimePerfState,
): [number, number] {
  const rect = opts.container.getBoundingClientRect();
  perf.cssW = Math.max(1, rect.width);
  perf.cssH = Math.max(1, rect.height);
  const dpr = Math.min(window.devicePixelRatio || 1, perf.cfg.maxDpr);
  const nextW = Math.max(1, Math.floor(perf.cssW * dpr));
  const nextH = Math.max(1, Math.floor(perf.cssH * dpr));
  if (opts.canvas.width !== nextW || opts.canvas.height !== nextH) {
    opts.canvas.width = nextW;
    opts.canvas.height = nextH;
  }
  gl.viewport(0, 0, nextW, nextH);
  recomputeBettaSwimBox(world, nextW, nextH, measureDomSwimBounds(opts));
  return [nextW, nextH];
}

function downgradeQualityInPlace(
  gpu: BettaGpuState,
  world: BettaSimWorld,
  perf: RuntimePerfState,
  nextCfg: LivePairQualityConfig,
  onResize: () => void,
): void {
  perf.cfg = nextCfg;
  for (const a of world.actors) a.fins = buildActorFins(nextCfg.finResMul);
  gpu.bodyMesh = buildStaticBodyMesh(gpu.gl, nextCfg, gpu.useUint32, gpu.bodyMesh);
  onResize();
}

interface LoopFrameState {
  width: number;
  height: number;
  simClock: number;
  accumulator: number;
  firstFrameDone: boolean;
  projMat: Float32Array;
  viewMat: Float32Array;
  smoothEye: [number, number, number];
  projScratch: Float32Array;
}

function stepAndDrawScene(
  opts: LiveBettaRendererOptions,
  gpu: BettaGpuState,
  world: BettaSimWorld,
  perf: RuntimePerfState,
  state: LoopFrameState,
  frameDt: number,
): void {
  state.simClock += frameDt;
  state.accumulator = Math.min(state.accumulator + frameDt, FIXED_DT * MAX_STEPS_PER_FRAME);
  const activeSolverIters = perf.simplified ? 1 : perf.cfg.solverIters;
  let steps = 0;
  while (state.accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
    stepBettaSimulation(world, state.simClock, FIXED_DT, activeSolverIters);
    state.accumulator -= FIXED_DT;
    steps += 1;
  }

  const paraX = world.pointer.active ? clampVal(world.pointer.ndcX * 0.25, -0.25, 0.25) : Math.sin(state.simClock * 0.1) * 0.15;
  const paraY = world.pointer.active ? clampVal(world.pointer.ndcY * 0.25, -0.25, 0.25) : Math.cos(state.simClock * 0.08) * 0.1;
  state.smoothEye[0] += (paraX - state.smoothEye[0]) * 0.03;
  state.smoothEye[1] += (paraY + 0.05 - state.smoothEye[1]) * 0.03;
  state.smoothEye[2] += (world.cameraDistance - state.smoothEye[2]) * 0.05;

  PairMat4.perspective(state.projMat, FOV_RAD, state.width / state.height, 0.2, 60.0);
  PairMat4.lookAt(state.viewMat, state.smoothEye, [0, 0, 0], [0, 1, 0]);
  runScreenSafetyNet(world, state.viewMat, state.projMat, state.projScratch, perf.cssW, perf.cssH);

  const activeMotes = perf.simplified ? Math.max(6, Math.floor(perf.cfg.moteCount * 0.5)) : perf.cfg.moteCount;
  drawFrame(gpu, world, state.viewMat, state.projMat, state.smoothEye, state.projScratch, state.simClock, activeMotes);
  if (!state.firstFrameDone) { state.firstFrameDone = true; opts.onVisible(); opts.onReady(); }
}

function createLoopController(
  opts: LiveBettaRendererOptions,
  gpu: BettaGpuState,
  world: BettaSimWorld,
  perf: RuntimePerfState,
): LoopController {
  const frame: LoopFrameState = {
    width: 1, height: 1, simClock: 0, accumulator: 0, firstFrameDone: false,
    projMat: PairMat4.create(), viewMat: PairMat4.create(),
    smoothEye: [0, 0, world.cameraDistance], projScratch: new Float32Array(2),
  };
  const fpsMonitor = createLivePairFpsMonitor(perf.cfg.tier);
  let disposed = false;
  let isRunning = typeof document !== 'undefined' ? !document.hidden : true;
  let contextLost = false;
  let rafId: number | null = null, lastT = performance.now(), lastDrawT = 0, lastDebugT = 0;

  const resize = () => { [frame.width, frame.height] = resizeCanvasToContainer(opts, gpu.gl, world, perf); };
  const emitDebug = (now: number, force = false) => {
    if (!opts.onDebugUpdate || (!force && now - lastDebugT < 450)) return;
    lastDebugT = now;
    const snap = buildFishDebugSnapshot(world.actor);
    const femaleSnap = buildFishDebugSnapshot(world.female);
    opts.onDebugUpdate({
      tier: perf.cfg.tier,
      fps: fpsMonitor.getFps(),
      simplified: perf.simplified,
      errors: perf.errors,
      contextLost,
      action: snap.action,
      timeLeft: snap.timeLeft,
      mood: snap.mood,
      nextQueue: snap.nextQueue,
      speedBls: snap.speedBls,
      avgSpeedBls: snap.avgSpeedBls,
      betta: snap,
      female: femaleSnap,
    });
  };

  const renderLoop = (now: number) => {
    rafId = null;
    if (disposed || !isRunning || contextLost) return;
    const minFrameMs = perf.cfg.maxFps < 60 ? 1000 / perf.cfg.maxFps : 0;
    if (minFrameMs > 0 && now - lastDrawT < minFrameMs * 0.92) { rafId = window.requestAnimationFrame(renderLoop); return; }
    const frameDt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now; lastDrawT = now;
    try {
      stepAndDrawScene(opts, gpu, world, perf, frame, frameDt);
      const sample = fpsMonitor.sample(frameDt);
      if (sample.nextTier) { downgradeQualityInPlace(gpu, world, perf, LIVE_PAIR_QUALITY_CONFIGS[sample.nextTier], resize); emitDebug(now, true); }
      else if (sample.simplifyLow) { perf.simplified = true; emitDebug(now, true); }
      else emitDebug(now);
    } catch {
      perf.errors += 1; emitDebug(now, true);
      if (perf.errors >= 3) { disposed = true; opts.onFatalError(); return; }
    }
    rafId = window.requestAnimationFrame(renderLoop);
  };

  const kickLoop = () => {
    if (!disposed && isRunning && !contextLost && rafId === null) {
      lastT = performance.now(); rafId = window.requestAnimationFrame(renderLoop);
    }
  };

  return {
    start: () => { resize(); if (isRunning) kickLoop(); emitDebug(performance.now(), true); },
    setRunning: (running: boolean) => {
      isRunning = running;
      if (!running && rafId !== null) { window.cancelAnimationFrame(rafId); rafId = null; }
      else kickLoop();
    },
    onContextLost: (e: Event) => { e.preventDefault(); contextLost = true; opts.onContextLostChange?.(true); emitDebug(performance.now(), true); if (rafId !== null) { window.cancelAnimationFrame(rafId); rafId = null; } },
    onContextRestored: () => { contextLost = false; opts.onContextLostChange?.(false); if (populateGpuResources(gpu, world, perf.cfg)) { resize(); kickLoop(); } else opts.onFatalError(); emitDebug(performance.now(), true); },
    resize,
    stop: () => { disposed = true; isRunning = false; if (rafId !== null) window.cancelAnimationFrame(rafId); },
    isContextLost: () => contextLost,
  };
}

export function initLiveBettaRenderer(opts: LiveBettaRendererOptions): LiveBettaRendererHandle {
  const initialCfg = resolveLivePairQuality(opts.quality);
  const perf: RuntimePerfState = {
    cfg: initialCfg,
    simplified: false,
    errors: 0,
    cssW: opts.container.clientWidth || 1280,
    cssH: opts.container.clientHeight || 720,
  };
  const gl = opts.canvas.getContext('webgl', {
    antialias: !isMobileViewport() && initialCfg.tier !== 'low',
    alpha: true,
    premultipliedAlpha: true,
    powerPreference: initialCfg.tier === 'low' ? 'low-power' : 'default',
  });
  if (!gl) {
    opts.onFatalError();
    return { cleanup: () => {} };
  }

  const world = createBettaSimWorld();
  const useUint32 = Boolean(gl.getExtension('OES_element_index_uint'));
  gl.getExtension('OES_standard_derivatives');

  const gpu: BettaGpuState = {
    gl, useUint32, envProg: null, fishProg: null, bodyMesh: null,
    dyn: createDynamicBuffers(gl, useUint32), texEnvCube: null,
  };
  if (!populateGpuResources(gpu, world, perf.cfg)) {
    opts.onFatalError();
    return { cleanup: () => {} };
  }

  const loop = createLoopController(opts, gpu, world, perf);
  const detachInputs = attachHeroInteractions(opts.heroEl, opts.container, world);
  const detachObservers = attachLifecycleObservers(
    opts,
    loop.resize,
    loop.setRunning,
    loop.onContextLost,
    loop.onContextRestored,
  );
  loop.start();

  return {
    cleanup: () => {
      loop.stop();
      detachInputs();
      detachObservers();
      if (!loop.isContextLost()) disposeGpuResources(gpu, world);
    },
  };
}

export const initLiveBettaPairRenderer = initLiveBettaRenderer;
