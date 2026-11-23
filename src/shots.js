// Preset kamera tetap per shot. yaw diukur dari utara (-z) searah jarum jam, dalam derajat.
// fov = fov vertikal. sun = azimut/elevasi matahari dalam derajat.
export const SHOTS = {
  S01: { pos: [0, 1.6, 0], target: [-230, 520, -6000], fov: 44, sun: { az: 245, el: 3.5 }, rocks: true },
  S02: { pos: [-2350, 0, -1450], agl: 3, target: [1100, 1500, -6800], fov: 30, sun: { az: 245, el: 3.5 } },
  S03: { pos: [-600, 0, -4600], agl: 1.2, target: [760, 1500, -6515], fov: 55, sun: { az: 245, el: 3.5 }, grass: true },
  S04: { pos: [-150, 0, -300], agl: 1.6, target: [880, 2500, -6480], fov: 14, sun: { az: 245, el: 3.5 } },
  MAP: { pos: [0, 26000, -7000], target: [0, 0, -7001], fov: 50, sun: { az: 238, el: 25 } },
};
