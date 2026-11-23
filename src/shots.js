// Preset kamera tetap per shot. yaw diukur dari utara (-z) searah jarum jam, dalam derajat.
// fov = fov vertikal. sun = azimut/elevasi matahari dalam derajat.
export const SHOTS = {
  S01: { pos: [0, 1.6, 0], target: [-230, 560, -6000], fov: 37.8, sun: { az: 265, el: 6.5 }, rocks: true },
  S02: { pos: [-2600, 900, -2600], target: [1500, 600, -9000], fov: 27, sun: { az: 250, el: 6 } },
  S03: { pos: [200, 60, -1500], target: [900, 500, -6000], fov: 53, sun: { az: 222, el: 12 } },
  S04: { pos: [-300, 300, -600], target: [1300, 1900, -6400], fov: 10, sun: { az: 222, el: 12 } },
  MAP: { pos: [0, 26000, -7000], target: [0, 0, -7001], fov: 50, sun: { az: 238, el: 25 } },
};
