// Spanworks staged shots: the four screenshots the entry ships with.
// Each scene builds a legal bridge through the same placement calls a
// player uses, then advances the physics a fixed number of ticks and
// freezes, so the picture is the same on every run. The car is driven by
// the same motor the test run uses, so the shots show real gameplay, not
// a mock-up.
//
// The level is loaded first, and only then is the bridge captured: loading
// a level replaces the bridge object, so a bridge grabbed before the load
// would be a stale one the game no longer draws.

export function stageShot(game, name) {
  const levelIndex = { cover: 0, crossing: 1, collapse: 2, freebuild: 3 }[name];
  if (levelIndex === undefined) return;
  game.loadLevel(levelIndex);
  game.sound.muted = true;
  game.budget = 99999; // staging is not scored (set after the load, which resets it)
  const b = game.bridge;

  const beam = (x0, y0, x1, y1) => {
    const rA = b.resolveJoint(x0, y0, 26);
    const rB = b.resolveJoint(x1, y1, 26);
    const r = b.placeBeam(rA.joint, rB.joint, rA.fresh, rB.fresh);
    if (!r.ok) console.warn('shot beam failed:', r.reason, x0, y0, x1, y1);
    return r;
  };
  const rope = (x0, y0, x1, y1) => {
    const rA = b.resolveJoint(x0, y0, 26);
    const rB = b.resolveJoint(x1, y1, 26);
    const r = b.placeRope(rA.joint, rB.joint, rA.fresh, rB.fresh);
    if (!r.ok) console.warn('shot rope failed:', r.reason, x0, y0, x1, y1);
    return r;
  };
  const step = (n) => {
    for (let i = 0; i < n; i++) game.step(1 / 60);
  };
  // Drive until the car reaches targetX (or finishes, drowns, or runs out
  // of ticks). Driving to a position, not a tick count, keeps the car in
  // frame: it starts at x=110, behind the toolbar, and the shot wants it
  // out on the bridge where it can be seen.
  const drive = (targetX, maxTicks = 400) => {
    game.beginTestRun();
    for (let i = 0; i < maxTicks; i++) {
      game.car.drive();
      game.step(1 / 60);
      if (game.car.finished || game.car.drowned) break;
      if (game.car.pos().x >= targetX) break;
    }
    game.phase = 'build';
    game.bridge.armed = false;
  };

  if (name === 'cover') {
    // Level 1, a tidy Warren truss, car halfway across.
    beam(238, 330, 360, 330);
    beam(360, 330, 480, 330);
    beam(480, 330, 562, 330);
    beam(238, 330, 300, 400);
    beam(300, 400, 360, 330);
    beam(360, 330, 420, 400);
    beam(420, 400, 480, 330);
    beam(300, 400, 420, 400);
    beam(250, 392, 300, 400);
    beam(420, 400, 550, 392);
    step(30);
    drive(380);
  } else if (name === 'crossing') {
    // Level 2, a longer truss, car mid-span with the deck flexing.
    beam(188, 330, 300, 330);
    beam(300, 330, 415, 330);
    beam(415, 330, 530, 330);
    beam(530, 330, 648, 330);
    beam(188, 330, 250, 410);
    beam(250, 410, 300, 330);
    beam(300, 330, 370, 410);
    beam(370, 410, 415, 330);
    beam(415, 330, 490, 410);
    beam(490, 410, 530, 330);
    beam(250, 410, 370, 410);
    beam(370, 410, 490, 410);
    beam(200, 392, 250, 410);
    beam(490, 410, 656, 392);
    step(30);
    drive(400);
  } else if (name === 'collapse') {
    // Level 3, a flat deck with no truss at all: it sags, snaps, and the
    // car tips into the river.
    beam(158, 330, 320, 330);
    beam(320, 330, 480, 330);
    beam(480, 330, 640, 330);
    beam(640, 330, 782, 330);
    step(20);
    drive(99999, 190);
  } else if (name === 'freebuild') {
    // Free build, an arch with the deck hung from it by ropes.
    beam(188, 330, 320, 330);
    beam(320, 330, 450, 330);
    beam(450, 330, 580, 330);
    beam(580, 330, 732, 330);
    beam(188, 330, 270, 250);
    beam(270, 250, 360, 210);
    beam(360, 210, 470, 210);
    beam(470, 210, 560, 250);
    beam(560, 250, 650, 290);
    beam(650, 290, 732, 330);
    rope(270, 250, 320, 330);
    rope(360, 210, 320, 330);
    rope(360, 210, 450, 330);
    rope(470, 210, 450, 330);
    rope(470, 210, 580, 330);
    rope(560, 250, 580, 330);
    step(90);
  }
  // No banner in a screenshot: a pass/fail during staging would put one up.
  // Refresh the HUD too, so the beam/rope counts and the staging budget
  // match the scene (a shot that never drives never updates it otherwise).
  game.hideBanner();
  game.updateHud();
  game.frozen = true;
  game.render();
}
