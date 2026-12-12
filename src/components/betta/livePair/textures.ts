import type { ActorTextureSet, PairPalette } from './types';

interface AnisoExt {
  TEXTURE_MAX_ANISOTROPY_EXT: number;
  MAX_TEXTURE_MAX_ANISOTROPY_EXT: number;
}

export interface AnisoState {
  ext: AnisoExt | null;
  max: number;
  compressedFormats: number;
}

export function queryAnisotropy(gl: WebGLRenderingContext): AnisoState {
  const ext = (gl.getExtension('EXT_texture_filter_anisotropic') ||
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
    gl.getExtension('MOZ_EXT_texture_filter_anisotropic')) as AnisoExt | null;
  const max = ext ? (gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) : 1;

  // Probe supported GPU compressed texture extensions without blocking procedural canvas uploads
  const hasS3tc = Boolean(
    gl.getExtension('WEBGL_compressed_texture_s3tc') ||
      gl.getExtension('WEBKIT_WEBGL_compressed_texture_s3tc'),
  );
  const hasEtc = Boolean(
    gl.getExtension('WEBGL_compressed_texture_etc') || gl.getExtension('WEBGL_compressed_texture_etc1'),
  );
  const hasAstc = Boolean(gl.getExtension('WEBGL_compressed_texture_astc'));
  const compressedFormats = (hasS3tc ? 1 : 0) + (hasEtc ? 2 : 0) + (hasAstc ? 4 : 0);

  return { ext, max, compressedFormats };
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function isPowerOfTwo(v: number): boolean {
  return v > 0 && (v & (v - 1)) === 0;
}

function uploadTexture2D(
  gl: WebGLRenderingContext,
  tex: WebGLTexture | null,
  sourceCanvas: HTMLCanvasElement,
  aniso: AnisoState,
): void {
  if (!tex) return;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
  const canMip = isPowerOfTwo(sourceCanvas.width) && isPowerOfTwo(sourceCanvas.height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, canMip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (canMip) {
    gl.generateMipmap(gl.TEXTURE_2D);
    if (aniso.ext && aniso.max > 1) {
      gl.texParameterf(gl.TEXTURE_2D, aniso.ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, aniso.max));
    }
  }
}

function paintOperculumAndSnoutDetails(
  ctxC: CanvasRenderingContext2D,
  ctxH: CanvasRenderingContext2D,
  ctxRM: CanvasRenderingContext2D,
  pal: PairPalette,
  headEnd: number,
  Wtex: number,
  Htex: number,
): void {
  // Subtle midnight-indigo shading around snout/mandible tip without turning head pure black
  const snoutGrad = ctxC.createLinearGradient(0, 0, Wtex * 0.08, 0);
  snoutGrad.addColorStop(0.0, 'rgba(4, 12, 38, 0.42)');
  snoutGrad.addColorStop(1.0, 'rgba(4, 12, 38, 0.0)');
  ctxC.fillStyle = snoutGrad;
  ctxC.fillRect(0, 0, Wtex * 0.08, Htex);

  // Subtle lip/brow highlight along dorsal-front contour (v ~ 0.1..0.35)
  const browGrad = ctxC.createRadialGradient(headEnd * 0.38, Htex * 0.25, 2, headEnd * 0.38, Htex * 0.25, headEnd * 0.32);
  browGrad.addColorStop(0.0, `rgba(${pal.headAccent.join(',')}, 0.52)`);
  browGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctxC.fillStyle = browGrad;
  ctxC.fillRect(0, 0, headEnd, Htex * 0.55);

  // Sculpted iridescent cheek plate scales on operculum
  for (let s = 0; s < 6; s++) {
    const sx = headEnd * (0.54 + (s % 2) * 0.16 + hash2(s, 4.1) * 0.1);
    const sy = Htex * (0.28 + s * 0.095);
    const rad = headEnd * (0.085 + hash2(s, 8.7) * 0.03);
    const cg = ctxC.createRadialGradient(sx, sy, rad * 0.1, sx, sy, rad);
    cg.addColorStop(0.0, `rgba(${pal.flank.join(',')}, 0.88)`);
    cg.addColorStop(0.7, `rgba(${pal.headAccent.join(',')}, 0.48)`);
    cg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctxC.fillStyle = cg;
    ctxC.beginPath();
    ctxC.arc(sx, sy, rad, 0, Math.PI * 2);
    ctxC.fill();

    ctxH.fillStyle = 'rgba(195, 195, 195, 0.45)';
    ctxH.beginPath();
    ctxH.arc(sx, sy, rad * 0.85, 0, Math.PI * 2);
    ctxH.fill();

    ctxRM.fillStyle = 'rgba(62, 168, 232, 0.72)';
    ctxRM.beginPath();
    ctxRM.arc(sx, sy, rad * 0.85, 0, Math.PI * 2);
    ctxRM.fill();
  }

  // Dark recessed posterior opercular seam & gill groove
  const grooveX = headEnd * 0.94;
  ctxC.strokeStyle = `rgba(${pal.scaleRim.join(',')}, 0.94)`;
  ctxC.lineWidth = Math.max(3, Wtex * 0.011);
  ctxC.beginPath();
  ctxC.moveTo(grooveX - Wtex * 0.025, Htex * 0.18);
  ctxC.quadraticCurveTo(grooveX + Wtex * 0.015, Htex * 0.52, grooveX - Wtex * 0.022, Htex * 0.86);
  ctxC.stroke();

  ctxH.strokeStyle = 'rgb(28, 28, 28)';
  ctxH.lineWidth = Math.max(3, Wtex * 0.012);
  ctxH.beginPath();
  ctxH.moveTo(grooveX - Wtex * 0.025, Htex * 0.18);
  ctxH.quadraticCurveTo(grooveX + Wtex * 0.015, Htex * 0.52, grooveX - Wtex * 0.022, Htex * 0.86);
  ctxH.stroke();
}

function paintBodyBaseAndHead(
  ctxC: CanvasRenderingContext2D,
  ctxH: CanvasRenderingContext2D,
  ctxRM: CanvasRenderingContext2D,
  pal: PairPalette,
  Wtex: number,
  Htex: number,
): number {
  // vCoord goes 0 (dorsal ridge) -> 1 (ventral keel) across Htex
  const baseGrad = ctxC.createLinearGradient(0, 0, 0, Htex);
  baseGrad.addColorStop(0.0, `rgb(${pal.dorsal.join(',')})`);
  baseGrad.addColorStop(0.45, `rgb(${pal.flank.join(',')})`);
  baseGrad.addColorStop(1.0, `rgb(${pal.belly.join(',')})`);
  ctxC.fillStyle = baseGrad;
  ctxC.fillRect(0, 0, Wtex, Htex);

  const bleedVentral = ctxC.createLinearGradient(0, Htex * 0.68, 0, Htex);
  bleedVentral.addColorStop(0.0, `rgba(${pal.finBleed.join(',')}, 0.0)`);
  bleedVentral.addColorStop(1.0, `rgba(${pal.finBleed.join(',')}, 0.58)`);
  ctxC.fillStyle = bleedVentral;
  ctxC.fillRect(Wtex * 0.34, Htex * 0.68, Wtex * 0.66, Htex * 0.32);

  const bleedPeduncle = ctxC.createLinearGradient(Wtex * 0.78, 0, Wtex, 0);
  bleedPeduncle.addColorStop(0.0, `rgba(${pal.finBleed.join(',')}, 0.0)`);
  bleedPeduncle.addColorStop(1.0, `rgba(${pal.finBleed.join(',')}, 0.64)`);
  ctxC.fillStyle = bleedPeduncle;
  ctxC.fillRect(Wtex * 0.78, 0, Wtex * 0.22, Htex);

  ctxH.fillStyle = 'rgb(122,122,122)';
  ctxH.fillRect(0, 0, Wtex, Htex);
  ctxRM.fillStyle = 'rgb(84, 108, 235)';
  ctxRM.fillRect(0, 0, Wtex, Htex);

  const headEnd = Math.floor(Wtex * 0.25);
  const headGrad = ctxC.createLinearGradient(0, 0, headEnd, Htex * 0.9);
  headGrad.addColorStop(0.0, `rgb(${pal.headDark.join(',')})`);
  headGrad.addColorStop(0.55, `rgb(${pal.headAccent.join(',')})`);
  headGrad.addColorStop(1.0, `rgb(${pal.headDark.join(',')})`);
  ctxC.fillStyle = headGrad;
  ctxC.fillRect(0, 0, headEnd, Htex);

  ctxRM.fillStyle = 'rgb(96, 86, 222)';
  ctxRM.fillRect(0, 0, headEnd, Htex);

  paintOperculumAndSnoutDetails(ctxC, ctxH, ctxRM, pal, headEnd, Wtex, Htex);
  return headEnd;
}

function drawSingleScale(
  ctxC: CanvasRenderingContext2D,
  ctxH: CanvasRenderingContext2D,
  ctxRM: CanvasRenderingContext2D,
  pal: PairPalette,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  uNorm: number,
  vNorm: number,
  seed: number,
): void {
  const rnd1 = hash2(seed, 13.7);
  const rnd2 = hash2(seed + 41.3, 19.7);
  const rnd3 = hash2(seed + 83.1, 57.2);

  // Dorsal scales darker navy-blue; lateral flank scales vivid royal sapphire with crisp darker pocket border
  const dorsalWeight = Math.max(0, 1.0 - vNorm * 1.45) * 0.55 + rnd2 * 0.18;
  const toneShift = (rnd1 - 0.5) * 32;
  const sr = clampByte(pal.flank[0] * (1 - dorsalWeight) + pal.dorsal[0] * dorsalWeight + 12 + toneShift * 0.5);
  const sg = clampByte(pal.flank[1] * (1 - dorsalWeight) + pal.dorsal[1] * dorsalWeight + 18 + toneShift * 0.7);
  const sb = clampByte(pal.flank[2] * (1 - dorsalWeight) + pal.dorsal[2] * dorsalWeight + 24 + toneShift);

  ctxC.save();
  ctxC.translate(cx, cy);
  ctxC.scale(1.0, ry / Math.max(1e-4, rx));

  const sGrad = ctxC.createRadialGradient(rx * 0.14, 0, rx * 0.06, 0, 0, rx);
  sGrad.addColorStop(0.0, `rgba(${sr}, ${sg}, ${sb}, 0.98)`);
  sGrad.addColorStop(0.68, `rgba(${pal.flank.join(',')}, 0.92)`);
  sGrad.addColorStop(0.88, `rgba(${pal.scaleRim.join(',')}, 0.96)`);
  sGrad.addColorStop(1.0, `rgba(${pal.scaleRim.join(',')}, 0.0)`);
  ctxC.fillStyle = sGrad;
  ctxC.beginPath();
  ctxC.arc(0, 0, rx, 0, Math.PI * 2);
  ctxC.fill();

  const hGrad = ctxH.createLinearGradient(-rx, 0, rx, 0);
  hGrad.addColorStop(0.0, 'rgb(104, 104, 104)');
  hGrad.addColorStop(0.55, 'rgb(220, 220, 220)');
  hGrad.addColorStop(0.84, 'rgb(250, 250, 250)');
  hGrad.addColorStop(1.0, 'rgb(38, 38, 38)');
  ctxH.save();
  ctxH.translate(cx, cy);
  ctxH.scale(1.0, ry / Math.max(1e-4, rx));
  ctxH.fillStyle = hGrad;
  ctxH.beginPath();
  ctxH.arc(0, 0, rx * 0.96, 0, Math.PI * 2);
  ctxH.fill();
  ctxH.restore();

  const flankBand = Math.sin(vNorm * Math.PI);
  const peduncleFade = 1.0 - Math.max(0, uNorm - 0.74) * 0.85;
  const guanine = clampByte(92 + flankBand * 84 * peduncleFade + rnd3 * 22);
  const rough = clampByte(78 - flankBand * 32 - rnd1 * 12);
  const rmGrad = ctxRM.createRadialGradient(rx * 0.14, 0, rx * 0.08, 0, 0, rx);
  rmGrad.addColorStop(0.0, `rgb(${rough}, ${guanine}, 248)`);
  rmGrad.addColorStop(0.76, `rgb(${rough + 14}, ${Math.round(guanine * 0.65)}, 210)`);
  rmGrad.addColorStop(1.0, 'rgb(148, 22, 92)');
  ctxRM.save();
  ctxRM.translate(cx, cy);
  ctxRM.scale(1.0, ry / Math.max(1e-4, rx));
  ctxRM.fillStyle = rmGrad;
  ctxRM.beginPath();
  ctxRM.arc(0, 0, rx * 0.98, 0, Math.PI * 2);
  ctxRM.fill();
  ctxRM.restore();

  ctxC.restore();
}

function paintScaleMosaic(
  ctxC: CanvasRenderingContext2D,
  ctxH: CanvasRenderingContext2D,
  ctxRM: CanvasRenderingContext2D,
  pal: PairPalette,
  headEnd: number,
  Wtex: number,
  Htex: number,
): void {
  // Prominent macro-photographic Betta cycloid scales (~20 columns along body, ~12 rows)
  const cols = 20;
  const rows = 12;
  const startX = headEnd - Wtex * 0.008;
  const spanW = Wtex - startX;
  const cellW = spanW / cols;
  const cellH = Htex / rows;

  // Iterate posterior-to-anterior so anterior scales overlap posterior bases naturally
  for (let c = cols; c >= 0; c--) {
    const uNorm = c / cols;
    const peduncleShrink = 1.0 - Math.pow(Math.max(0, uNorm - 0.62) / 0.38, 1.3) * 0.28;
    for (let r = 0; r <= rows; r++) {
      const vNorm = r / rows;
      const seed = c * 101 + r * 37;
      const jx = (hash2(c, r) - 0.5) * cellW * 0.08;
      const jy = (hash2(c + 17.3, r + 9.1) - 0.5) * cellH * 0.08;
      const cx = startX + (c + (r % 2) * 0.5) * cellW + jx;
      const cy = r * cellH + jy;
      const rx = cellW * (0.64 + (hash2(c + 5.7, r) - 0.5) * 0.05) * peduncleShrink;
      const ry = cellH * (0.62 + (hash2(c, r + 8.3) - 0.5) * 0.05) * peduncleShrink;

      drawSingleScale(ctxC, ctxH, ctxRM, pal, cx, cy, rx, ry, uNorm, vNorm, seed);
    }
  }
}

function convertHeightToNormal(ctxH: CanvasRenderingContext2D, Wtex: number, Htex: number): void {
  const hData = ctxH.getImageData(0, 0, Wtex, Htex).data;
  const nImg = ctxH.createImageData(Wtex, Htex);
  const nData = nImg.data;
  const strength = 4.6;

  for (let y = 0; y < Htex; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(Htex - 1, y + 1);
    for (let x = 0; x < Wtex; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(Wtex - 1, x + 1);

      const hL = hData[(y * Wtex + xm) * 4] / 255;
      const hR = hData[(y * Wtex + xp) * 4] / 255;
      const hU = hData[(ym * Wtex + x) * 4] / 255;
      const hD = hData[(yp * Wtex + x) * 4] / 255;

      let nx = (hL - hR) * strength;
      let ny = (hU - hD) * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;

      const idx = (y * Wtex + x) * 4;
      nData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;
    }
  }
  ctxH.putImageData(nImg, 0, 0);
}

function drawBranchingFinRay(
  ctxF: CanvasRenderingContext2D,
  Fsize: number,
  primaryRays: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  depth: number,
): void {
  // R = crisp ray bone intensity, G = subtle membrane/ray thickness mod, B = subtle root/outer pigment
  const intensity = depth === 0 ? 255 : depth === 1 ? 236 : depth === 2 ? 210 : 184;
  const thicknessMod = Math.round(150 + hash2(x0, y1 + depth) * 80);
  const laceWeight = depth === 0 ? 90 : depth === 1 ? 60 : 36;

  ctxF.strokeStyle = `rgba(${intensity}, ${thicknessMod}, ${laceWeight}, 0.96)`;
  ctxF.lineWidth = width;
  ctxF.beginPath();
  ctxF.moveTo(x0, y0);
  const midX = (x0 + x1) * 0.5;
  const midY = (y0 + y1) * 0.5 + (hash2(x0, y1) - 0.5) * (Fsize * 0.005);
  ctxF.quadraticCurveTo(midX, midY, x1, y1);
  ctxF.stroke();

  if (depth < 3) {
    const splitOffset =
      (Fsize / primaryRays) *
      (depth === 0 ? 0.24 : depth === 1 ? 0.13 : 0.062) *
      (0.86 + hash2(y1, depth) * 0.28);
    const nextX =
      depth === 0
        ? Fsize * (0.54 + hash2(y0, 5.1) * 0.05)
        : depth === 1
          ? Fsize * (0.78 + hash2(y0, 3.3) * 0.05)
          : Fsize * 0.995;
    drawBranchingFinRay(ctxF, Fsize, primaryRays, x1, y1, nextX, y1 - splitOffset, width * 0.68, depth + 1);
    drawBranchingFinRay(ctxF, Fsize, primaryRays, x1, y1, nextX, y1 + splitOffset, width * 0.68, depth + 1);
  }
}

function buildFinRayCanvas(finTexSize = 768): HTMLCanvasElement {
  const Fsize = finTexSize;
  const cFin = document.createElement('canvas');
  cFin.width = Fsize;
  cFin.height = Fsize;
  const ctxF = cFin.getContext('2d');
  if (!ctxF) return cFin;

  // Sheer inter-ray collagen webbing (R=6 clear contrast against R=255 rays)
  ctxF.fillStyle = 'rgb(6, 128, 18)';
  ctxF.fillRect(0, 0, Fsize, Fsize);

  for (let band = 1; band <= 24; band++) {
    const rx = (band / 25) * Fsize;
    const gMod = Math.round(108 + hash2(band, 3.7) * 92);
    ctxF.strokeStyle = `rgba(14, ${gMod}, 28, 0.20)`;
    ctxF.lineWidth = Math.max(1, Fsize * 0.0025);
    ctxF.beginPath();
    ctxF.moveTo(rx, 0);
    ctxF.lineTo(rx, Fsize);
    ctxF.stroke();
  }

  for (let i = 0; i < 96; i++) {
    const sy = (i / 96) * Fsize;
    const gShade = Math.round(92 + hash2(i, 9.1) * 116);
    ctxF.strokeStyle = `rgba(12, ${gShade}, 24, 0.16)`;
    ctxF.lineWidth = Math.max(1, Fsize * 0.0038);
    ctxF.beginPath();
    ctxF.moveTo(0, sy);
    ctxF.lineTo(Fsize, sy + (hash2(i, 2.3) - 0.5) * Fsize * 0.015);
    ctxF.stroke();
  }

  const primaryRays = 34;
  ctxF.lineCap = 'round';
  for (let r = 0; r <= primaryRays; r++) {
    const jitter = (hash2(r, 11.7) - 0.5) * (Fsize / primaryRays) * 0.14;
    const yRoot = (r / primaryRays) * Fsize + jitter;
    const split1X = Fsize * (0.26 + hash2(r, 2.9) * 0.07);
    const yMid = yRoot + (hash2(r, 6.4) - 0.5) * (Fsize * 0.008);
    drawBranchingFinRay(ctxF, Fsize, primaryRays, 0, yRoot, split1X, yMid, Math.max(1.6, Fsize * 0.0086), 0);
  }

  const laceGrad = ctxF.createLinearGradient(Fsize * 0.87, 0, Fsize, 0);
  laceGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
  laceGrad.addColorStop(0.7, 'rgba(12, 62, 165, 0.52)');
  laceGrad.addColorStop(1.0, 'rgba(8, 42, 220, 0.88)');
  ctxF.fillStyle = laceGrad;
  ctxF.fillRect(Fsize * 0.87, 0, Fsize * 0.13, Fsize);

  return cFin;
}

export function buildActorTextures(
  gl: WebGLRenderingContext,
  pal: PairPalette,
  aniso: AnisoState,
  dims?: { texWidth: number; texHeight: number; finTexSize: number },
): ActorTextureSet {
  const texAlbedo = gl.createTexture();
  const texNormal = gl.createTexture();
  const texRoughMetal = gl.createTexture();
  const texFinMap = gl.createTexture();

  const Wtex = dims?.texWidth ?? 1024;
  const Htex = dims?.texHeight ?? 512;

  const cCol = document.createElement('canvas');
  cCol.width = Wtex;
  cCol.height = Htex;
  const cHgt = document.createElement('canvas');
  cHgt.width = Wtex;
  cHgt.height = Htex;
  const cRM = document.createElement('canvas');
  cRM.width = Wtex;
  cRM.height = Htex;

  const ctxC = cCol.getContext('2d');
  const ctxH = cHgt.getContext('2d');
  const ctxRM = cRM.getContext('2d');
  if (ctxC && ctxH && ctxRM) {
    const headEnd = paintBodyBaseAndHead(ctxC, ctxH, ctxRM, pal, Wtex, Htex);
    paintScaleMosaic(ctxC, ctxH, ctxRM, pal, headEnd, Wtex, Htex);
    convertHeightToNormal(ctxH, Wtex, Htex);
    uploadTexture2D(gl, texAlbedo, cCol, aniso);
    uploadTexture2D(gl, texNormal, cHgt, aniso);
    uploadTexture2D(gl, texRoughMetal, cRM, aniso);
  }

  const cFin = buildFinRayCanvas(dims?.finTexSize ?? 768);
  uploadTexture2D(gl, texFinMap, cFin, aniso);

  return { a: texAlbedo, n: texNormal, r: texRoughMetal, f: texFinMap };
}

export function buildEnvCubeMap(gl: WebGLRenderingContext): WebGLTexture | null {
  const texEnvCube = gl.createTexture();
  if (!texEnvCube) return null;

  const faceSize = 128;
  const fCan = document.createElement('canvas');
  fCan.width = faceSize;
  fCan.height = faceSize;
  const fCtx = fCan.getContext('2d');
  if (!fCtx) return texEnvCube;

  const faces = [
    gl.TEXTURE_CUBE_MAP_POSITIVE_X,
    gl.TEXTURE_CUBE_MAP_NEGATIVE_X,
    gl.TEXTURE_CUBE_MAP_POSITIVE_Y,
    gl.TEXTURE_CUBE_MAP_NEGATIVE_Y,
    gl.TEXTURE_CUBE_MAP_POSITIVE_Z,
    gl.TEXTURE_CUBE_MAP_NEGATIVE_Z,
  ];

  gl.bindTexture(gl.TEXTURE_CUBE_MAP, texEnvCube);
  faces.forEach((target, i) => {
    if (i === 2) {
      const g = fCtx.createRadialGradient(faceSize * 0.5, faceSize * 0.5, 4, faceSize * 0.5, faceSize * 0.5, faceSize * 0.72);
      g.addColorStop(0.0, '#cfeffd');
      g.addColorStop(0.45, '#3aaec8');
      g.addColorStop(1.0, '#0c5266');
      fCtx.fillStyle = g;
      fCtx.fillRect(0, 0, faceSize, faceSize);
    } else if (i === 3) {
      const g = fCtx.createRadialGradient(faceSize * 0.5, faceSize * 0.5, 4, faceSize * 0.5, faceSize * 0.5, faceSize * 0.72);
      g.addColorStop(0.0, '#03151b');
      g.addColorStop(1.0, '#072a34');
      fCtx.fillStyle = g;
      fCtx.fillRect(0, 0, faceSize, faceSize);
    } else {
      const isBackWall = i === 5;
      const g = fCtx.createLinearGradient(0, 0, 0, faceSize);
      g.addColorStop(0.0, isBackWall ? '#8ad8eb' : '#4faec6');
      g.addColorStop(0.38, isBackWall ? '#135a6e' : '#0b4152');
      g.addColorStop(1.0, '#031218');
      fCtx.fillStyle = g;
      fCtx.fillRect(0, 0, faceSize, faceSize);

      // Soft diffuse surface light caustic sheen without hard geometric stripes
      const causticVeil = fCtx.createRadialGradient(
        faceSize * 0.35,
        faceSize * 0.14,
        4,
        faceSize * 0.45,
        faceSize * 0.36,
        faceSize * 0.6,
      );
      causticVeil.addColorStop(0.0, isBackWall ? 'rgba(205, 244, 255, 0.20)' : 'rgba(160, 224, 245, 0.12)');
      causticVeil.addColorStop(1.0, 'rgba(160, 224, 245, 0.0)');
      fCtx.fillStyle = causticVeil;
      fCtx.fillRect(0, 0, faceSize, faceSize);
    }
    gl.texImage2D(target, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fCan);
  });

  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texEnvCube;
}

export function disposeActorTextures(gl: WebGLRenderingContext, tex: ActorTextureSet | null): void {
  if (!tex) return;
  if (tex.a) gl.deleteTexture(tex.a);
  if (tex.n) gl.deleteTexture(tex.n);
  if (tex.r) gl.deleteTexture(tex.r);
  if (tex.f) gl.deleteTexture(tex.f);
}
