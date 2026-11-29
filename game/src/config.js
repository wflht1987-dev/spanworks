// Spanworks shared constants: world size, piece costs, physics tuning and
// the palette. Everything the other modules agree on lives here so a tweak
// in one place moves the whole game.

export const WORLD = { w: 1280, h: 800 };

// The road surface the car drives on, and the water line that ends a run.
export const DECK_Y = 330;
export const WATER_Y = 700;

// What each piece costs. Beams and ropes charge by the pixel; a pin is flat.
export const COSTS = {
  beamPerPx: 0.75,
  ropePerPx: 0.35,
  pin: 25,
};

// Wooden beam rules: how long a beam may be, how thick it draws, and how
// much it may bend before the wood gives way. A beam is judged by how its
// two ends move apart from where the player put them: if one end sags much
// further than the other, the beam is bending; if the beam itself has
// twisted far from the angle it was placed at, it is bending too.
export const BEAM = {
  minLen: 28,
  maxLen: 180,
  thick: 10,
  // Differential sag (px) between the beam's two ends that counts as failing.
  // Measured from the settled shape the bridge has when a test starts, so
  // a bridge is judged on the load the car adds, not on its own weight.
  // A sound truss sags about 20px under the car and a flat deck about 45px,
  // so the line sits between the two.
  breakSag: 28,
  // Twist (px of arc at the beam's ends) that counts as failing.
  breakBend: 15,
  // ...and it must stay past a limit for this long (seconds) before it snaps.
  breakTime: 0.25,
};

// Rope rules: ropes only pull, never push, and they snap when stretched.
export const ROPE = {
  minLen: 20,
  maxLen: 280,
  // Fractional stretch past the rest length that breaks a rope.
  breakStrain: 0.1,
  breakTime: 0.2,
};

export const JOINT_R = 5;
// How close the cursor must be to snap to a joint or an anchor socket.
export const SNAP_R = 26;
// How close a free joint must be to bank rock to take a pin.
export const PIN_RANGE = 34;

// The car: size, wheel radius, and how hard the motor drives the wheels.
// The axles sit wide apart and close under the chassis centre, so the car
// stays level when it accelerates instead of rearing up into a wheelie:
// a narrow wheelbase and a centre of mass high above the axles is what
// used to flip it onto its roof.
export const CAR = {
  bodyW: 78,
  bodyH: 26,
  wheelR: 17,
  axleX: 30,
  axleY: 6,
  wheelSpeed: 0.26
};

// Palette, kept muted and warm so the wood and the water read clearly.
export const COLORS = {
  skyTop: '#7fb2e0',
  skyMid: '#bcd9ef',
  skyBot: '#f2e3c2',
  sun: '#ffd977',
  hillFar: '#9db98a',
  hillNear: '#7ba468',
  rock: '#8a7a68',
  rockDark: '#6e6154',
  grass: '#69a84f',
  grassDark: '#4e8a3a',
  road: '#5d5d66',
  roadLine: '#e8e8e8',
  water: '#3f8fbf',
  waterDeep: '#2a6a94',
  wood: '#b98a4e',
  woodDark: '#8a6534',
  woodLight: '#d9ab6d',
  rope: '#7a5230',
  joint: '#3d3d46',
  socket: '#c8c8d0',
  pin: '#d7d7de',
  carBody: '#d94f3d',
  carDark: '#a83528',
  carGlass: '#bfe3f2',
  tire: '#26262b',
  hub: '#9a9aa5',
  text: '#2b2b33',
  bannerPass: '#2e7d32',
  bannerFail: '#b3261e',
};
