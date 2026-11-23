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
uniform float uMie;
#define BM uMie
#define BME (uMie * 1.11)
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
    sumMS += (BR * d.x + vec3(BM * d.y + uHaze * d.z)) * tView * dt * mix(vec3(1.0), ts * 2.2, 0.42);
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

// Port persis dari world.js height(). Hash integer 32-bit sama dengan noise.js,
// jadi normal per piksel cocok dengan geometri mesh, lalu menambah detail di bawah resolusi mesh.
export const HEIGHT_GLSL = /* glsl */`
const int HSEED = 1337;
uniform highp sampler2D uEro;
uniform vec4 uEroR;
float eroSample(vec2 p) {
  vec2 f = (p - uEroR.xy) / uEroR.z;
  ivec2 sz = textureSize(uEro, 0);
  if (f.x < 0.0 || f.y < 0.0 || f.x >= float(sz.x - 1) || f.y >= float(sz.y - 1)) return 0.0;
  ivec2 i = ivec2(floor(f));
  vec2 t = f - vec2(i);
  float a = texelFetch(uEro, i, 0).r, b = texelFetch(uEro, i + ivec2(1, 0), 0).r;
  float c = texelFetch(uEro, i + ivec2(0, 1), 0).r, d = texelFetch(uEro, i + ivec2(1, 1), 0).r;
  return (a * (1.0 - t.x) + b * t.x) * (1.0 - t.y) + (c * (1.0 - t.x) + d * t.x) * t.y;
}
uint hashU(int ix, int iz, int s) {
  uint h = (uint(ix) * 0x27d4eb2du) ^ (uint(iz) * 0x165667b1u) ^ (uint(s) * 0x9e3779b1u);
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h = (h ^ (h >> 13u)) * 0xc2b2ae35u;
  return h ^ (h >> 16u);
}
vec2 gdir(int ix, int iz, int s) {
  float a = float(hashU(ix, iz, s)) * 1.4629180792671596e-9;
  return vec2(cos(a), sin(a));
}
// gradient noise 2D + turunan: (nilai, d/dx, d/dz)
vec3 gnoised(vec2 p, int s) {
  vec2 i = floor(p);
  vec2 f = p - i;
  int ix = int(i.x), iz = int(i.y);
  int sd = HSEED + s;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 ga = gdir(ix, iz, sd), gb = gdir(ix + 1, iz, sd), gc = gdir(ix, iz + 1, sd), gd = gdir(ix + 1, iz + 1, sd);
  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));
  float k = va - vb - vc + vd;
  float v = va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k;
  vec2 d = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * k + vec2(vb, vc) - va);
  return vec3(v, d);
}
float gnoise(vec2 p, int s) { return gnoised(p, s).x; }
float gfbm(vec2 p, int oct, int s) {
  float a = 0.0, b = 0.5, f = 1.0, n = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    a += b * gnoise(p * f, s + i * 17);
    n += b; b *= 0.5; f *= 2.03;
  }
  return a / n;
}
float hsmooth(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float gErosion(vec2 p, int oct) {
  float a = 0.0, b = 1.0;
  vec2 d = vec2(0.0);
  for (int i = 0; i < 11; i++) {
    if (i >= oct) break;
    vec3 n = gnoised(p, i * 31);
    d += n.yz;
    a += b * n.x / (1.0 + dot(d, d));
    b *= i < 4 ? 0.5 : 0.42;
    p = vec2(1.6 * p.x - 1.2 * p.y, 1.2 * p.x + 1.6 * p.y);
  }
  return a;
}
float gRidged(vec2 p, int oct) {
  float a = 0.0, b = 0.5, f = 1.0, w = 1.0;
  for (int i = 0; i < 7; i++) {
    if (i >= oct) break;
    float n = 1.0 - abs(gnoise(p * f, 100 + i) * 1.4);
    n *= n; n *= w;
    w = clamp(n * 1.6, 0.0, 1.0);
    a += n * b; b *= 0.5; f *= 2.13;
  }
  return a;
}
float gSegRidge(vec2 p, vec2 a, vec2 b, float w, float h) {
  vec2 v = b - a;
  float t = clamp(dot(p - a, v) / dot(v, v), 0.0, 1.0);
  float d = length(p - a - v * t);
  return h * exp(-(d / w) * (d / w));
}
float gHorn(vec2 p, vec2 c, float r, float h) { return h * exp(-pow(length(p - c) / r, 1.25)); }
float p4(float v) { float v2 = v * v; return v2 * v2; }
float gUplift(vec2 p) {
  float s4 = 0.0;
  s4 += p4(gSegRidge(p, vec2(-2300, 400), vec2(-3200, -5600), 1500.0, 1250.0));
  s4 += p4(gSegRidge(p, vec2(2500, 200), vec2(3400, -5200), 1400.0, 1350.0));
  s4 += p4(gSegRidge(p, vec2(-4200, -6900), vec2(5200, -6200), 1500.0, 1900.0));
  s4 += p4(gHorn(p, vec2(900, -6450), 1900.0, 3050.0));
  s4 += p4(gHorn(p, vec2(-2000, -7100), 1500.0, 2350.0));
  s4 += p4(gHorn(p, vec2(3900, -6000), 1400.0, 2250.0));
  s4 += p4(gSegRidge(p, vec2(-9000, -11500), vec2(9000, -12500), 2500.0, 2300.0));
  s4 += p4(1500.0 * hsmooth(4500.0, 9000.0, abs(p.x)));
  return 60.0 + sqrt(sqrt(s4));
}
float gLakeDist(vec2 p) {
  vec2 l = vec2(p.x / 760.0, (p.y + 520.0) / 560.0);
  return length(l) + 0.1 * gfbm(p / 320.0, 3, 900) + 0.07 * gfbm(p / 110.0, 3, 901);
}
// p = (x, z). oE / oR = jumlah oktaf erosion / ridged (LOD)
float gHeight(vec2 p, int oE, int oR) {
  vec2 up = p + 900.0 * vec2(gfbm(p / 5000.0, 3, 21), gfbm(p / 5000.0 + vec2(7.7, 0.0), 3, 22));
  float u = gUplift(up);
  vec2 wq = p + 600.0 * vec2(gnoise(p / 6000.0, 7), gnoise(p / 6000.0 + vec2(3.1, 0.0), 8));
  float e = gErosion(wq / 4200.0, oE);
  float apex = exp(-pow(length(up - vec2(900.0, -6450.0)) / 900.0, 2.0));
  float h = u * (0.78 + 0.32 * e * (1.0 - 0.7 * apex) + 0.12 * apex) + 160.0 * e;
  float r = gRidged(vec2(wq.x / 2100.0 + e * 0.6, wq.y / 2100.0), oR);
  h += u * 0.3 * (r - 0.4) * hsmooth(600.0, 1800.0, u);
  float crz = 1.0 - abs(gnoise(wq / 750.0, 60));
  h += hsmooth(1300.0, 2300.0, u) * 130.0 * (crz * crz * crz - 0.35);
  float tilt = 160.0 * gnoise(p / 1400.0, 41);
  float hw = h + tilt, kT = hw / 95.0, fT = kT - floor(kT);
  float terr = (floor(kT) + hsmooth(0.15, 0.85, fT)) * 95.0;
  float tm = hsmooth(1100.0, 1800.0, u) * max(0.0, 0.12 + 0.35 * gnoise(p / 1500.0, 42));
  h += (terr - hw) * tm;
  h = h > 200.0 ? h + 2.5 : 10.0 * log(1.0 + exp(h / 10.0)) + 2.5;
  float dl = gLakeDist(p);
  h += eroSample(p);
  if (dl < 1.6) {
    float m = min(dl, 1.0);
    float lakeH = -0.4 - 32.0 * pow(1.0 - m, 1.5);
    h = lakeH + (h - lakeH) * hsmooth(0.9, 1.6, dl);
  }
  return h;
}
`;
