export const ENV_VS = `
  attribute vec2 aQuad;
  varying vec2 vUv;
  void main() {
    vUv = aQuad * 0.5 + 0.5;
    gl_Position = vec4(aQuad, 0.999, 1.0);
  }
`;

export const ENV_FS = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uParallax;
  uniform vec2 uFishScreenPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = vUv + uParallax * 0.03;

    vec3 topTeal   = vec3(0.032, 0.19, 0.25);
    vec3 midTeal   = vec3(0.011, 0.082, 0.12);
    vec3 abyssTeal = vec3(0.003, 0.024, 0.036);

    vec3 col = mix(abyssTeal, midTeal, smoothstep(0.0, 0.55, uv.y));
    col = mix(col, topTeal, smoothstep(0.55, 1.0, uv.y));

    float b1 = smoothstep(0.40, 0.05, length((uv - vec2(0.22, 0.36)) * vec2(1.2, 0.8)));
    float b2 = smoothstep(0.45, 0.05, length((uv - vec2(0.78, 0.28)) * vec2(1.0, 0.7)));
    col += vec3(0.015, 0.10, 0.14) * (b1 * 0.45 + b2 * 0.40);

    float rayCoord = uv.x * 7.5 - (1.0 - uv.y) * 1.6 + sin(uTime * 0.09) * 0.35;
    float shaft1 = pow(max(0.0, sin(rayCoord * 2.2 + noise(vec2(rayCoord, uTime * 0.06)) * 2.0)), 3.0);
    float shaft2 = pow(max(0.0, cos(rayCoord * 3.7 - uTime * 0.075)), 4.0);
    float verticalFade = smoothstep(0.18, 0.98, uv.y);
    col += vec3(0.07, 0.33, 0.40) * (shaft1 * 0.20 + shaft2 * 0.12) * verticalFade;

    vec2 shadowOffset = (vUv - vec2(uFishScreenPos.x, uFishScreenPos.y - 0.24)) * vec2(1.1, 3.2);
    float underShadow = smoothstep(0.32, 0.0, length(shadowOffset));
    col *= (1.0 - underShadow * 0.42);

    float vig = smoothstep(1.15, 0.35, length((vUv - 0.5) * vec2(1.3, 1.0)));
    col *= (0.56 + 0.44 * vig);

    float outAlpha = 0.94;
    gl_FragColor = vec4(col * outAlpha, outAlpha);
  }
`;

export const FISH_VS = `
  attribute vec3 aPos;
  attribute vec3 aNormal;
  attribute vec4 aUvType;
  attribute vec4 aSkinData;

  uniform mat4 uProj;
  uniform mat4 uView;
  uniform vec4 uSpinePos[32];
  uniform vec4 uSpineRot[32];
  uniform vec2 uEyeRot;
  uniform vec3 uEyeCenter;
  uniform float uActScale;
  uniform vec3 uActOrigin;
  uniform float uTurnSquash;
  uniform float uGillPump;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec3 vTangent;
  varying vec4 vUvType;
  varying float vAo;

  vec3 applySpineTransform(int idx, vec3 localPos, vec3 localNorm, float morphMask, out vec3 outNorm, out vec3 outTan) {
    vec4 spP = uSpinePos[idx];
    vec4 spR = uSpineRot[idx];
    float yaw = spR.x;
    float pitch = spP.w;
    float roll = spR.y;
    float jawOpen = spR.z;
    float flare = spR.w;

    vec3 p = localPos;
    vec3 n = localNorm;

    if (aUvType.z > 1.5 && aUvType.z < 3.5) {
      float sideSign = sign(p.z);
      vec3 center = vec3(0.0, uEyeCenter.x, sideSign * uEyeCenter.y);
      vec3 rel = p - center;

      float ey = uEyeRot.x;
      float ep = uEyeRot.y;
      float cey = cos(ey), sey = sin(ey);
      float cep = cos(ep), sep = sin(ep);

      vec3 r1 = vec3(rel.x * cep - rel.y * sep, rel.x * sep + rel.y * cep, rel.z);
      vec3 r2 = vec3(r1.x * cey + r1.z * sey, r1.y, -r1.x * sey + r1.z * cey);
      p = center + r2;

      vec3 n1 = vec3(n.x * cep - n.y * sep, n.x * sep + n.y * cep, n.z);
      n = vec3(n1.x * cey + n1.z * sey, n1.y, -n1.x * sey + n1.z * cey);
    }

    if (morphMask > 0.5 && morphMask < 1.5) {
      float ang = -jawOpen * 0.42;
      float ca = cos(ang), sa = sin(ang);
      float dy = p.y + 0.08;
      p.x = p.x * ca - dy * sa;
      p.y = -0.08 + p.x * sa + dy * ca;
    }

    if (morphMask > 1.5 && morphMask < 2.5) {
      float gillExpand = flare + uGillPump * 0.26;
      p.z += sign(p.z) * gillExpand * 0.11;
      p.y -= gillExpand * 0.025 * max(0.0, -p.y * 4.0);
    }

    if (morphMask > 2.5 && morphMask < 3.5) {
      float beardExpand = flare + uGillPump * 0.18;
      p.y -= beardExpand * 0.16;
      p.z *= (1.0 + beardExpand * 1.35);
    }

    float cr = cos(roll), sr = sin(roll);
    float cp = cos(pitch), sp = sin(pitch);
    float cy = cos(yaw), sy = sin(yaw);

    float y1 = p.y * cr - p.z * sr;
    float z1 = p.y * sr + p.z * cr;
    float x2 = p.x * cp - y1 * sp;
    float y2 = p.x * sp + y1 * cp;

    float ny1 = n.y * cr - n.z * sr;
    float nz1 = n.y * sr + n.z * cr;
    float nx2 = n.x * cp - ny1 * sp;
    float ny2 = n.x * sp + ny1 * cp;
    outNorm = normalize(vec3(nx2 * cy + nz1 * sy, ny2, -nx2 * sy + nz1 * cy));
    outTan = normalize(vec3(cp * cy, sp, -cp * sy));

    return vec3(
      spP.x + x2 * cy + z1 * sy,
      spP.y + y2,
      spP.z - x2 * sy + z1 * cy
    );
  }

  void main() {
    vUvType = aUvType;
    float matType = aUvType.z;
    float squashX = 1.0 - clamp(uTurnSquash, 0.0, 1.0) * 0.35;

    if (matType > 1.5 && matType < 3.5) {
      vUvType.x = aUvType.x - uEyeRot.x * 0.58;
      vUvType.y = aUvType.y - uEyeRot.y * 0.58;
    }

    if ((matType > 0.5 && matType < 1.5) || matType > 3.5) {
      vec3 wp = aPos;
      if (matType < 1.5) {
        vec3 rel = (aPos - uActOrigin) * uActScale;
        rel.x *= squashX;
        wp = uActOrigin + rel;
      }
      vWorldPos = wp;
      vNormal = aNormal;
      vTangent = vec3(1.0, 0.0, 0.0);
      vAo = 1.0;
      gl_Position = uProj * uView * vec4(wp, 1.0);
      if (matType > 3.5) gl_PointSize = aUvType.w;
      return;
    }

    int i0 = int(aSkinData.x);
    int i1 = int(aSkinData.y);
    float w1 = aSkinData.z;
    float morph = aSkinData.w;

    vec3 n0, n1, t0, t1;
    vec3 p0 = applySpineTransform(i0, aPos, aNormal, morph, n0, t0);
    vec3 p1 = applySpineTransform(i1, aPos, aNormal, morph, n1, t1);
    vec3 worldPos = mix(p0, p1, w1);
    vec3 relBody = (worldPos - uActOrigin) * uActScale;
    relBody.x *= squashX;
    worldPos = uActOrigin + relBody;

    vNormal = normalize(mix(n0, n1, w1));
    vTangent = normalize(mix(t0, t1, w1));
    vWorldPos = worldPos;

    float underShadow = smoothstep(-0.22, 0.08, aPos.y);
    vAo = 0.64 + 0.36 * underShadow;

    gl_Position = uProj * uView * vec4(worldPos, 1.0);
  }
`;

export const FISH_FS = `
  precision highp float;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec3 vTangent;
  varying vec4 vUvType;
  varying float vAo;

  uniform vec3 uCamPos;
  uniform float uTime;
  uniform float uFlare;

  uniform sampler2D uAlbedoMap;
  uniform sampler2D uNormalMap;
  uniform sampler2D uRoughMetalMap;
  uniform sampler2D uFinMap;
  uniform samplerCube uEnvMap;

  uniform vec3 uIridBase;
  uniform vec3 uIridShift;
  uniform vec3 uFinRoot;
  uniform vec3 uFinMid;
  uniform vec3 uFinEdge;
  uniform vec3 uFinLace;
  uniform vec3 uIrisCol;

  float projectCaustics(vec2 xz, float t) {
    vec2 p = xz * 1.25;
    float c1 = sin(p.x * 3.1 + t * 0.48 + cos(p.y * 2.7 - t * 0.38));
    float c2 = cos(p.y * 3.4 - t * 0.44 + sin(p.x * 2.5 + t * 0.36));
    float v = abs(c1 + c2);
    return pow(clamp(1.0 - v * 0.62, 0.0, 1.0), 3.2);
  }

  vec3 thinFilmIridescence(float cosTheta, float filmThickness) {
    float royalBand = clamp(cosTheta * 1.15, 0.0, 1.0);
    float turqBand = sin(clamp(cosTheta * 1.35 + filmThickness * 0.18, 0.0, 1.0) * 3.14159);
    float violetBand = pow(clamp(1.0 - cosTheta, 0.0, 1.0), 2.15);
    vec3 coreTone = mix(uFinMid * 1.15, uIridBase, 0.28);
    vec3 col = mix(coreTone, uIridBase, clamp(turqBand * 0.72, 0.0, 1.0));
    col = mix(col, uIridShift, clamp(violetBand * 0.68 + (1.0 - royalBand) * 0.22, 0.0, 0.82));
    return col;
  }

  void main() {
    float matType = vUvType.z;
    vec3 N = normalize(vNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(uCamPos - vWorldPos);
    float camDist = length(uCamPos - vWorldPos);

    // Soft overhead underwater light angled slightly forward for legible side/scale lighting
    vec3 L1 = normalize(vec3(0.22, 0.80, 0.56));
    vec3 L2 = normalize(vec3(-0.28, -0.78, 0.36));
    vec3 H1 = normalize(L1 + V);

    float NdotL1 = max(dot(N, L1), 0.0);
    float NdotV  = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - NdotV, 3.0);
    float caust = projectCaustics(vWorldPos.xz + vWorldPos.y * 0.22, uTime);

    if (matType > 3.5) {
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      if (d > 0.5) discard;
      float soft = smoothstep(0.5, 0.06, d);
      float a = soft * vUvType.x;
      gl_FragColor = vec4(vec3(0.58, 0.84, 0.90) * a, a);
      return;
    }

    if (matType > 2.5) {
      vec3 R = reflect(-V, N);
      vec3 envRefl = textureCube(uEnvMap, R).rgb;
      float spec = pow(max(dot(N, H1), 0.0), 140.0);
      float catchLight = pow(max(dot(N, normalize(vec3(0.14, 0.48, 0.86) + V)), 0.0), 86.0) * 0.86;
      float bloom = pow(max(dot(N, H1), 0.0), 26.0) * 0.24;
      float alpha = clamp(0.16 + fresnel * 0.44 + spec * 0.90 + catchLight * 0.68 + bloom, 0.0, 0.95);
      vec3 col = envRefl * 0.70 + vec3(0.95, 0.99, 1.0) * (spec * 1.9 + catchLight * 1.3 + bloom);
      gl_FragColor = vec4(col * alpha, alpha);
      return;
    }

    if (matType > 1.5) {
      float r = length(vUvType.xy);
      float ang = atan(vUvType.y, vUvType.x);
      float fibers = 0.84 + 0.16 * sin(ang * 32.0 + r * 6.0);
      vec3 sclera = vec3(0.09, 0.16, 0.28);
      vec3 iris = uIrisCol * fibers;
      float irisMask = smoothstep(0.88, 0.68, r);
      float limbalRing = smoothstep(0.45, 0.54, r) * smoothstep(0.84, 0.66, r);
      float pupilMask = smoothstep(0.44, 0.34, r);

      vec3 eyeCol = mix(sclera, iris * (0.95 + 0.35 * limbalRing), irisMask);
      eyeCol = mix(eyeCol, vec3(0.010, 0.015, 0.028), pupilMask);
      eyeCol *= (0.58 + 0.72 * NdotL1);
      gl_FragColor = vec4(eyeCol, 1.0);
      return;
    }

    if (matType < 0.5) {
      vec2 uv = vUvType.xy;
      vec3 texCol = texture2D(uAlbedoMap, uv).rgb;
      vec3 mapN = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;
      vec3 rmAo = texture2D(uRoughMetalMap, uv).rgb;

      float roughness = clamp(rmAo.r, 0.16, 0.56);
      float guanine   = rmAo.g;
      float pocketAo  = rmAo.b;

      vec3 rawT = vTangent - N * dot(N, vTangent);
      float rawTLen = length(rawT);
      vec3 T = rawTLen > 1e-4 ? rawT / rawTLen : normalize(vec3(0.0, 1.0, 0.0) - N * N.y);
      vec3 B = cross(N, T);
      vec3 bumpedN = normalize(N + (T * mapN.x + B * mapN.y) * 0.85);

      float wrapDiff1 = max(0.0, (dot(bumpedN, L1) + 0.28) / 1.28);
      float diff2 = max(dot(bumpedN, L2), 0.0);
      float bumpedNdotV = max(dot(bumpedN, V), 0.0);
      float scaleFresnel = pow(1.0 - bumpedNdotV, 3.0);

      float filmAngle = clamp(bumpedNdotV * 0.70 + wrapDiff1 * 0.30, 0.0, 1.0);
      vec3 filmCol = thinFilmIridescence(filmAngle, 1.15 + uv.x * 0.65 + uFlare * 0.25);
      float iridWeight = guanine * (0.24 + 0.44 * scaleFresnel + 0.14 * uFlare);
      vec3 baseAlbedo = mix(texCol, filmCol, iridWeight);

      vec3 R = reflect(-V, bumpedN);
      vec3 envRefl = textureCube(uEnvMap, R).rgb;
      float gloss = 1.0 - roughness;
      float specExp = mix(24.0, 92.0, gloss);
      float wetSpec = pow(max(dot(bumpedN, H1), 0.0), specExp) * (0.34 + 0.38 * gloss);
      float clearcoatSheen = (0.05 + 0.24 * pow(1.0 - bumpedNdotV, 4.0)) * gloss;

      float totalAo = vAo * (0.64 + 0.36 * pocketAo);
      float rimSep = pow(1.0 - bumpedNdotV, 3.0) * smoothstep(-0.35, 0.65, bumpedN.y) * 0.34;
      vec3 lit = baseAlbedo * (0.32 + 0.84 * wrapDiff1 + 0.26 * diff2) * totalAo;
      lit += baseAlbedo * caust * 0.28 * smoothstep(-0.15, 0.85, bumpedN.y);
      lit += envRefl * (0.08 + 0.22 * scaleFresnel) * clearcoatSheen * totalAo;
      lit += mix(uIridBase, vec3(0.30, 0.60, 0.92), 0.45) * rimSep;
      lit += vec3(0.76, 0.92, 0.98) * wetSpec * totalAo;

      float fog = smoothstep(7.5, 28.0, camDist);
      vec3 fogCol = vec3(0.012, 0.075, 0.105);
      lit = mix(lit, fogCol, fog * 0.38);

      gl_FragColor = vec4(lit, 1.0);
      return;
    }

    float radial = vUvType.x;
    float span   = vUvType.y;
    float finId  = vUvType.w;

    vec3 finSample = texture2D(uFinMap, vec2(radial, span)).rgb;
    float distFade = 1.0 - smoothstep(12.0, 24.0, camDist);
    float raySignal = smoothstep(0.14, 0.72, finSample.r) * distFade;
    float pigmentVar = finSample.g;
    float darkBorder = finSample.b;

    float isMedian = step(finId, 2.5);
    float scallopWave = 0.5 + 0.5 * cos(span * 6.28318 * 34.0);
    float organicWave = 0.008 * sin(span * 19.0 + pigmentVar * 4.0);
    float edgeCutoff = 1.0 - ((1.0 - scallopWave) * 0.026 + organicWave) * isMedian;
    float outerEdgeMask = smoothstep(edgeCutoff + 0.012, edgeCutoff - 0.032, radial);
    if (outerEdgeMask < 0.01) discard;
    float tipProx = clamp(radial / max(edgeCutoff, 0.01), 0.0, 1.0);

    vec3 webCol = mix(uFinRoot, uFinMid, smoothstep(0.0, 0.46, tipProx));
    float ribbonStreak = 0.5 + 0.5 * sin(span * 36.0 + pigmentVar * 3.5);
    webCol = mix(webCol, uIridShift * 0.72, smoothstep(0.28, 0.82, tipProx) * ribbonStreak * 0.28);
    webCol = mix(webCol, uFinEdge, smoothstep(0.72, 0.96, tipProx) * (0.62 + 0.34 * pigmentVar));
    webCol = mix(webCol, uFinLace, darkBorder * 0.52);

    vec3 iridRay = thinFilmIridescence(NdotV, 1.45 + tipProx * 0.7);
    vec3 rayCol = mix(uFinMid * 1.15, iridRay, 0.54 + 0.32 * fresnel);

    if (finId > 3.5) {
      // Crystal-sheer pectoral wings delicately tinted by fish fin edge pigment
      webCol = mix(vec3(0.24, 0.36, 0.56), uFinEdge, 0.42);
      rayCol = mix(vec3(0.56, 0.72, 0.88), uFinEdge, 0.48);
    }

    vec3 finAlbedo = mix(webCol, rayCol, raySignal * 0.84);

    float backLight = pow(max(dot(-V, L1), 0.0), 1.6);
    float wrapDiff = max(0.0, (dot(N, L1) + 0.70) / 1.70);
    float tissueTransmit = (1.18 - raySignal * 0.44);
    float foldSpec = pow(max(dot(N, H1), 0.0), 36.0) * 0.24;
    vec3 R = reflect(-V, N);
    vec3 envRefl = textureCube(uEnvMap, R).rgb;

    vec3 litFin = finAlbedo * (0.28 + wrapDiff * 0.80 + backLight * 0.94 * tissueTransmit);
    litFin += finAlbedo * caust * 0.22;
    litFin += envRefl * (0.06 + 0.18 * fresnel);
    litFin += vec3(0.68, 0.88, 0.98) * (foldSpec * raySignal + pow(1.0 - NdotV, 3.0) * 0.12);

    float baseMembraneAlpha = (finId > 3.5) ? 0.06 : (finId > 2.5 ? 0.44 : 0.30);
    float rayOpaqueBoost    = (finId > 3.5) ? 0.28 : 0.52;
    float rootFeather       = smoothstep(0.0, 0.07, radial);
    float edgeThinning      = 1.0 - smoothstep(0.82, 1.0, tipProx) * 0.34;
    float alpha = clamp((baseMembraneAlpha + raySignal * rayOpaqueBoost) * edgeThinning * outerEdgeMask * (0.35 + 0.65 * rootFeather), 0.0, 0.92);

    gl_FragColor = vec4(litFin * alpha, alpha);
  }
`;

export function createProgram(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!vs || !fs) return null;

  gl.shaderSource(vs, vsSrc);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    console.error('VS Error:', gl.getShaderInfoLog(vs));
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.shaderSource(fs, fsSrc);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    console.error('FS Error:', gl.getShaderInfoLog(fs));
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('Link Error:', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export const PairMat4 = {
  create: () => new Float32Array(16),
  perspective(out: Float32Array, fovy: number, aspect: number, near: number, far: number): Float32Array {
    const f = 1.0 / Math.tan(fovy / 2);
    const nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  },
  lookAt(out: Float32Array, eye: readonly number[], center: readonly number[], up: readonly number[]): Float32Array {
    let zx = eye[0] - center[0];
    let zy = eye[1] - center[1];
    let zz = eye[2] - center[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len;
    zy /= len;
    zz /= len;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len;
    xy /= len;
    xz /= len;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  },
  projectPoint(
    x: number,
    y: number,
    z: number,
    view: Float32Array,
    proj: Float32Array,
    outUv: Float32Array,
  ): Float32Array {
    const vx = view[0] * x + view[4] * y + view[8] * z + view[12];
    const vy = view[1] * x + view[5] * y + view[9] * z + view[13];
    const vz = view[2] * x + view[6] * y + view[10] * z + view[14];
    const vw = view[3] * x + view[7] * y + view[11] * z + view[15];

    const cx = proj[0] * vx + proj[4] * vy + proj[8] * vz + proj[12] * vw;
    const cy = proj[1] * vx + proj[5] * vy + proj[9] * vz + proj[13] * vw;
    const cw = proj[3] * vx + proj[7] * vy + proj[11] * vz + proj[15] * vw;

    const invW = Math.abs(cw) > 1e-6 ? 1.0 / cw : 1.0;
    outUv[0] = cx * invW * 0.5 + 0.5;
    outUv[1] = cy * invW * 0.5 + 0.5;
    return outUv;
  },
};
