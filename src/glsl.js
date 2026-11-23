// Potongan GLSL bersama: noise 3D dan model atmosfer (Rayleigh, Mie, ozon, kabut lembah).
// Langit dan perspektif udara memakai fungsi yang sama, jadi gunung jauh menyatu dengan langit.

export const NOISE_GLSL = /* glsl */`
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
// value noise 3D dengan gradien analitik: .x nilai [-1,1], .yzw gradien
vec4 noised3(vec3 x) {
  vec3 p = floor(x);
  vec3 w = fract(x);
  vec3 u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  vec3 du = 30.0 * w * w * (w * (w - 2.0) + 1.0);
  float a = hash13(p + vec3(0, 0, 0)), b = hash13(p + vec3(1, 0, 0));
  float c = hash13(p + vec3(0, 1, 0)), d = hash13(p + vec3(1, 1, 0));
  float e = hash13(p + vec3(0, 0, 1)), f = hash13(p + vec3(1, 0, 1));
  float g = hash13(p + vec3(0, 1, 1)), h = hash13(p + vec3(1, 1, 1));
  float k0 = a, k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d;
  float k5 = a - c - e + g, k6 = a - b - e + f, k7 = -a + b + c - d + e - f - g + h;
  float v = k0 + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z;
  vec3 grad = du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z,
                        k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x,
                        k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y);
  return vec4(v * 2.0 - 1.0, grad * 2.0);
}
float vnoise3(vec3 x) { return noised3(x).x; }
float fbm3(vec3 p, int oct) {
  float a = 0.0, b = 0.5;
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    a += b * vnoise3(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    b *= 0.5;
  }
  return a;
}
`;

export const ATMOS_GLSL = /* glsl */`
uniform vec3 uSunDir;
uniform float uSunI;
uniform float uAltBase;
uniform float uHaze;
uniform float uHazeH;
uniform float uHazeBase;
uniform float uMS;
uniform float uClip;

const float RP = 6371e3;
const float RA = 6471e3;
const vec3 BR = vec3(5.802e-6, 13.558e-6, 33.1e-6);
const float BM = 3.996e-6;
const float BME = 4.440e-6;
const vec3 BO = vec3(0.650e-6, 1.881e-6, 0.085e-6);
const float HR = 8000.0;
const float HM = 1200.0;

vec3 atmDens(float alt) {
  return vec3(exp(-alt / HR), exp(-alt / HM), exp(-max(alt - uHazeBase, 0.0) / uHazeH));
}
float airmassKY(float cosZ) {
  float z = degrees(acos(clamp(cosZ, -1.0, 1.0)));
  return 1.0 / (max(cosZ, 0.0) + 0.50572 * pow(max(96.07995 - z, 0.01), -1.6364));
}
vec3 sunTrans(float alt) {
  float m = airmassKY(uSunDir.y);
  vec3 tau = BR * HR * exp(-alt / HR) + vec3(BME * HM * exp(-alt / HM))
           + vec3(uHaze * 1.11 * uHazeH * exp(-max(alt - uHazeBase, 0.0) / uHazeH)) + BO * 15000.0;
  return exp(-tau * m);
}
float phaseR(float mu) { return 0.0596831 * (1.0 + mu * mu); }
float phaseM(float mu, float g) {
  float g2 = g * g;
  return 0.1193662 * (1.0 - g2) * (1.0 + mu * mu) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}
float altOf(vec3 p) { return length(p + vec3(0.0, RP + uAltBase, 0.0)) - RP; }

// hamburan sepanjang sinar dari ro, arah rd, sejauh tMax. trans = transmitansi.
vec3 scatterRay(vec3 ro, vec3 rd, float tMax, out vec3 trans, const int STEPS) {
  float mu = dot(rd, uSunDir);
  float pr = phaseR(mu), pm = phaseM(mu, 0.8), ph = phaseM(mu, 0.65);
  vec3 tau = vec3(0.0);
  vec3 sumR = vec3(0.0), sumM = vec3(0.0), sumMS = vec3(0.0);
  float tPrev = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= STEPS) break;
    float f = (float(i) + 1.0) / float(STEPS);
    float t = tMax * f * f;
    float dt = t - tPrev;
    float tm = 0.5 * (t + tPrev);
    tPrev = t;
    vec3 p = ro + rd * tm;
    float alt = altOf(p);
    vec3 d = atmDens(alt);
    float ozo = max(0.0, 1.0 - abs(alt - 25000.0) / 15000.0);
    vec3 ext = BR * d.x + vec3(BME * d.y + uHaze * 1.11 * d.z) + BO * ozo;
    vec3 tView = exp(-(tau + ext * dt * 0.5));
    tau += ext * dt;
    vec3 ts = sunTrans(alt);
    sumR += d.x * tView * ts * dt;
    sumM += (BM * d.y * pm + uHaze * d.z * ph) * tView * ts * dt;
    sumMS += (BR * d.x + vec3(BM * d.y + uHaze * d.z)) * tView * dt;
  }
  trans = exp(-tau);
  vec3 msCol = vec3(0.32, 0.5, 0.95) * uMS * (0.15 + max(uSunDir.y, 0.0) * 2.0);
  return uSunI * (BR * pr * sumR + sumM) + uSunI * msCol * sumMS;
}

float rayTop(vec3 ro, vec3 rd) {
  vec3 c = ro + vec3(0.0, RP + uAltBase, 0.0);
  float b = dot(c, rd);
  float cc = dot(c, c) - RA * RA;
  float disc = b * b - cc;
  return -b + sqrt(max(disc, 0.0));
}

vec3 aerial(vec3 col, vec3 wpos) {
  vec3 v = wpos - cameraPosition;
  float t = length(v);
  vec3 tr;
  vec3 ins = scatterRay(cameraPosition, v / t, t, tr, 12);
  return col * tr + ins;
}
`;
