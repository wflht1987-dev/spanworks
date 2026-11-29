// Spanworks bridge model: joints, wooden beams, ropes and pins, all built
// on matter-js.
//
// The build and the test are two different modes on purpose. While the
// player builds, every beam is a static body that stays exactly where it
// was put, and a joint is just a point on the blueprint — nothing simulates,
// so a half-built bridge never wobbles or falls apart in the player's
// hands. When the test starts, the beams wake up, every joint grows a
// small heavy body of its own, and the beam ends are tied to those bodies
// (or to the rock, for sockets and pins). The physics then runs on a
// complete, triangulated structure, with one physical point per joint for
// the solver to pull toward — which is what keeps the truss square.
//
// Stress is read off the physics itself: how far each beam's ends have
// sagged below the shape the bridge had when the test started, and how far
// the beam has twisted from the angle it was placed at. A beam that stays
// past its limit for a short while snaps for real.

import { BEAM, COSTS, JOINT_R, PIN_RANGE, ROPE } from './config.js';

const { Bodies, Body, Composite, Constraint, Vector } = Matter;

let nextId = 1;

export class Bridge {
  constructor(engine, level, hooks) {
    this.engine = engine;
    this.world = engine.world;
    this.level = level;
    this.hooks = hooks; // { onBreak(piece, kind), onPlace(piece) }
    // One negative group: bridge parts never collide with each other, but
    // they still collide with the banks and the car.
    this.group = Body.nextGroup(true);
    // Joints: { id, x, y, body, socket, pinned, fresh }. x/y is where the
    // joint was placed; body is the small heavy body the joint grows when
    // a test starts (null while building, and for sockets and pins, which
    // are fixed points on the rock instead).
    this.joints = [];
    // Beams: { id, a, b, body, cA, cB, len, restAngle, x0, y0, x1, y1,
    //   cost, strain, bend, over }. The body is static while building and
    // dynamic while testing. x0/y0/x1/y1 is the designed shape, used to
    // put a surviving beam back after a failed test.
    this.beams = [];
    // Ropes: { id, a, b, con, len, cost, strain, over }. The constraint
    // only exists while testing.
    this.ropes = [];
    this.undoStack = [];
    // Breaking is armed only while a test runs.
    this.armed = false;
    this.activated = false;
    // How far a beam may flex before it snaps, for this level. A longer
    // span flexes more, so the wider levels allow more flex.
    this.breakSag = level.breakSag ?? BEAM.breakSag;
    this.breakBend = level.breakBend ?? BEAM.breakBend;
    // Pieces that broke during the current test, for the refund when the
    // player goes back to building.
    this.broken = [];
  }

  // ---- joints -----------------------------------------------------------

  jointPos(j) {
    return j.body ? j.body.position : { x: j.x, y: j.y };
  }

  findJointNear(x, y, r) {
    let best = null;
    let bestD = r;
    for (const j of this.joints) {
      const p = this.jointPos(j);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        best = j;
        bestD = d;
      }
    }
    return best;
  }

  findSocketNear(x, y, r) {
    let best = null;
    let bestD = r;
    for (const s of this.level.sockets) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD) {
        best = s;
        bestD = d;
      }
    }
    return best;
  }

  // Resolve a cursor point to a joint: snap to a nearby joint or socket,
  // otherwise make a new free joint there. A socket resolves to a fixed
  // joint that never moves.
  resolveJoint(x, y, snapR) {
    const near = this.findJointNear(x, y, snapR);
    if (near) return { joint: near, fresh: false };
    const sock = this.findSocketNear(x, y, snapR);
    if (sock) {
      const j = { id: nextId++, x: sock.x, y: sock.y, body: null, socket: true, pinned: false, fresh: false };
      this.joints.push(j);
      return { joint: j, fresh: false };
    }
    const j = { id: nextId++, x, y, body: null, socket: false, pinned: false, fresh: true };
    this.joints.push(j);
    return { joint: j, fresh: true };
  }

  // A joint that nothing attaches to anymore, and that is not a socket or
  // a pin, is removed.
  pruneJoint(j) {
    if (j.socket || j.pinned) return;
    const attached =
      this.beams.some((b) => b.a === j || b.b === j) ||
      this.ropes.some((r) => r.a === j || r.b === j);
    if (attached) return;
    if (j.body) {
      Composite.remove(this.world, j.body);
      j.body = null;
    }
    this.joints.splice(this.joints.indexOf(j), 1);
  }

  // ---- beams ------------------------------------------------------------

  beamCost(len) {
    return Math.max(4, Math.round(len * COSTS.beamPerPx));
  }

  placeBeam(jA, jB, freshA, freshB) {
    const len = Math.hypot(jB.x - jA.x, jB.y - jA.y);
    if (jA === jB) return { ok: false, reason: '两端不能是同一个点' };
    if (freshA && freshB) return { ok: false, reason: '木梁至少一端要连在已有的结构上' };
    if (len < BEAM.minLen) return { ok: false, reason: '木梁太短了' };
    if (len > BEAM.maxLen) return { ok: false, reason: '木梁太长了，够不着' };
    const cost = this.beamCost(len);
    const mid = { x: (jA.x + jB.x) / 2, y: (jA.y + jB.y) / 2 };
    const angle = Math.atan2(jB.y - jA.y, jB.x - jA.x);
    // Static while building: it stays exactly where the player put it.
    // (Created dynamic first, then frozen: a body born static never gets
    // its mass back when it is woken up again.)
    const body = Bodies.rectangle(mid.x, mid.y, len, BEAM.thick, {
      angle,
      density: 0.0006,
      friction: 0.9,
      frictionStatic: 1,
      frictionAir: 0.03,
      restitution: 0,
      chamfer: { radius: 2 },
      collisionFilter: { group: this.group },
    });
    Body.setStatic(body, true);
    Composite.add(this.world, body);
    const beam = {
      id: nextId++,
      kind: 'beam',
      a: jA,
      b: jB,
      body,
      cA: null,
      cB: null,
      len,
      restAngle: angle,
      x0: jA.x,
      y0: jA.y,
      x1: jB.x,
      y1: jB.y,
      cost,
      strain: 0,
      bend: 0,
      over: 0,
      broken: false,
    };
    this.beams.push(beam);
    this.undoStack.push(beam);
    this.hooks.onPlace && this.hooks.onPlace(beam);
    return { ok: true, piece: beam, cost };
  }

  // ---- ropes ------------------------------------------------------------

  ropeCost(len) {
    return Math.max(3, Math.round(len * COSTS.ropePerPx));
  }

  placeRope(jA, jB, freshA, freshB) {
    const len = Math.hypot(jB.x - jA.x, jB.y - jA.y);
    if (jA === jB) return { ok: false, reason: '两端不能是同一个点' };
    if (freshA && freshB) return { ok: false, reason: '绳索至少一端要连在已有的结构上' };
    if (len < ROPE.minLen) return { ok: false, reason: '绳索太短了' };
    if (len > ROPE.maxLen) return { ok: false, reason: '绳索太长了，够不着' };
    const cost = this.ropeCost(len);
    const rope = {
      id: nextId++,
      kind: 'rope',
      a: jA,
      b: jB,
      con: null,
      len,
      cost,
      strain: 0,
      over: 0,
      broken: false,
    };
    this.ropes.push(rope);
    this.undoStack.push(rope);
    this.hooks.onPlace && this.hooks.onPlace(rope);
    return { ok: true, piece: rope, cost };
  }

  // ---- pins -------------------------------------------------------------

  // A pin anchors a free joint to the bank rock it sits on. It takes
  // effect when the test starts: beam ends at a pinned joint are tied to
  // the rock instead of to a joint body.
  canPin(j) {
    if (j.socket || j.pinned) return false;
    const { leftW, rightX } = this.level;
    const onBank = (j.x <= leftW || j.x >= rightX) && j.y >= 330 - 4;
    if (!onBank) return false;
    const edgeX = j.x <= leftW ? leftW : rightX;
    return Math.abs(j.x - edgeX) <= PIN_RANGE + 60;
  }

  placePin(j) {
    if (!this.canPin(j)) return { ok: false, reason: '钉子只能打在岸边的岩石上' };
    j.pinned = true;
    const pin = { id: nextId++, kind: 'pin', joint: j, cost: COSTS.pin };
    this.undoStack.push(pin);
    this.hooks.onPlace && this.hooks.onPlace(pin);
    return { ok: true, piece: pin, cost: COSTS.pin };
  }

  // ---- erase / undo -----------------------------------------------------

  eraseAt(x, y) {
    for (const b of this.beams) {
      if (this.distToBeam(x, y, b) < 14) {
        this.removeBeam(b, false);
        return { ok: true, piece: b };
      }
    }
    for (const r of this.ropes) {
      const pA = this.jointPos(r.a);
      const pB = this.jointPos(r.b);
      if (this.distToSeg(x, y, pA, pB) < 10) {
        this.removeRope(r, false);
        return { ok: true, piece: r };
      }
    }
    const j = this.findJointNear(x, y, 12);
    if (j && !j.socket) {
      const attached =
        this.beams.some((b) => b.a === j || b.b === j) ||
        this.ropes.some((r) => r.a === j || r.b === j);
      if (attached) return { ok: false, reason: '这个节点还连着东西，先拆掉它们' };
      this.joints.splice(this.joints.indexOf(j), 1);
      return { ok: true, piece: j };
    }
    return { ok: false, reason: '这里没什么可擦的' };
  }

  undo() {
    const piece = this.undoStack.pop();
    if (!piece) return null;
    if (piece.kind === 'beam') this.removeBeam(piece, true);
    else if (piece.kind === 'rope') this.removeRope(piece, true);
    else if (piece.kind === 'pin') {
      piece.joint.pinned = false;
      this.pruneJoint(piece.joint);
    }
    return piece;
  }

  removeBeam(b, silent) {
    if (b.cA) Composite.remove(this.world, b.cA);
    if (b.cB) Composite.remove(this.world, b.cB);
    Composite.remove(this.world, b.body);
    this.beams.splice(this.beams.indexOf(b), 1);
    const i = this.undoStack.indexOf(b);
    if (i >= 0) this.undoStack.splice(i, 1);
    if (!silent) this.hooks.onBreak && this.hooks.onBreak(b, 'erase');
    this.pruneJoint(b.a);
    this.pruneJoint(b.b);
  }

  removeRope(r, silent) {
    if (r.con) Composite.remove(this.world, r.con);
    this.ropes.splice(this.ropes.indexOf(r), 1);
    const i = this.undoStack.indexOf(r);
    if (i >= 0) this.undoStack.splice(i, 1);
    if (!silent) this.hooks.onBreak && this.hooks.onBreak(r, 'erase');
    this.pruneJoint(r.a);
    this.pruneJoint(r.b);
  }

  distToSeg(px, py, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    let t = l2 === 0 ? 0 : ((px - a.x) * dx + (py - a.y) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
  }

  distToBeam(px, py, b) {
    const pA = this.jointPos(b.a);
    const pB = this.jointPos(b.b);
    return this.distToSeg(px, py, pA, pB);
  }

  // ---- test mode: wake the bridge up ------------------------------------

  // One beam end's constraint: to the rock for a socket or a pin, to the
  // joint's own body otherwise. The joint body is heavy for its size on
  // purpose — a joint that weighs almost nothing next to the beams it
  // holds gets yanked around by the solver and the whole truss starts to
  // wobble; near beam weight, the corrections split evenly and the truss
  // sits still.
  //
  // Note the local point: matter-js reads pointA as the offset from the
  // body centre in the frame the body has when the constraint is made,
  // and then tracks how far the body has turned since (angleA). A beam
  // end is local {±len/2, 0} only before the beam is turned; once the
  // beam sits at its angle, the end is that vector rotated by the angle.
  // Passing the unrotated vector pins a point on the unrotated beam axis
  // and the solver twists the beam until that point lands on the joint —
  // which is why a diagonal used to settle at twice its angle.
  endConstraint(body, local, joint) {
    const opts = {
      bodyA: body,
      pointA: Vector.rotate(local, body.angle),
      stiffness: 0.9,
      damping: 0.2,
      length: 0,
    };
    if (joint.body) {
      opts.bodyB = joint.body;
      opts.pointB = { x: 0, y: 0 };
    } else {
      opts.pointB = { x: joint.x, y: joint.y };
    }
    const c = Constraint.create(opts);
    Composite.add(this.world, c);
    return c;
  }

  // Wake every beam up, grow a body for every free joint, and tie the
  // beam ends to them. Called when a test starts (and by the staged
  // screenshots, which drive the same test).
  activate() {
    this.activated = true;
    this.broken = [];
    for (const j of this.joints) {
      if (!j.socket && !j.pinned && !j.body) {
        j.body = Bodies.circle(j.x, j.y, JOINT_R, {
          density: 0.005,
          frictionAir: 0.08,
          collisionFilter: { group: this.group },
        });
        Composite.add(this.world, j.body);
      }
    }
    for (const b of this.beams) {
      Body.setStatic(b.body, false);
      Body.setVelocity(b.body, { x: 0, y: 0 });
      Body.setAngularVelocity(b.body, 0);
      b.cA = this.endConstraint(b.body, { x: -b.len / 2, y: 0 }, b.a);
      b.cB = this.endConstraint(b.body, { x: b.len / 2, y: 0 }, b.b);
    }
    for (const r of this.ropes) {
      r.con = this.ropeConstraint(r);
    }
    this.rebase();
    this.armed = true;
  }

  ropeConstraint(r) {
    const end = (joint) => {
      if (joint.body) return { body: joint.body, point: { x: 0, y: 0 } };
      return { body: null, point: { x: joint.x, y: joint.y } };
    };
    const A = end(r.a);
    const B = end(r.b);
    const c = Constraint.create({
      bodyA: A.body,
      pointA: A.point,
      bodyB: B.body,
      pointB: B.point,
      stiffness: 0.9,
      damping: 0.05,
      length: r.len,
    });
    Composite.add(this.world, c);
    return c;
  }

  // Put every surviving beam back where the player designed it and freeze
  // the bridge again, so the player can keep building after a failed
  // test. Returns the cost of the pieces that broke, to refund.
  restoreToDesign() {
    this.armed = false;
    this.activated = false;
    let refund = 0;
    for (const p of this.broken) refund += p.cost;
    this.broken = [];
    for (const b of this.beams) {
      if (b.cA) Composite.remove(this.world, b.cA);
      if (b.cB) Composite.remove(this.world, b.cB);
      b.cA = b.cB = null;
      Body.setStatic(b.body, true);
      Body.setPosition(b.body, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
      Body.setAngle(b.body, b.restAngle);
      Body.setVelocity(b.body, { x: 0, y: 0 });
      Body.setAngularVelocity(b.body, 0);
      b.strain = 0;
      b.bend = 0;
      b.over = 0;
    }
    for (const r of this.ropes) {
      if (r.con) Composite.remove(this.world, r.con);
      r.con = null;
      r.strain = 0;
      r.over = 0;
    }
    for (const j of this.joints) {
      if (j.body) {
        Composite.remove(this.world, j.body);
        j.body = null;
      }
    }
    return refund;
  }

  // Re-zero every joint and beam on the shape the bridge has right now,
  // so the next test judges the car's load, not the shape the bridge
  // settled into.
  rebase() {
    for (const j of this.joints) {
      if (j.body) {
        j.x = j.body.position.x;
        j.y = j.body.position.y;
      }
    }
    for (const b of this.beams) {
      b.restAngle = b.body.angle;
      b.strain = 0;
      b.bend = 0;
      b.over = 0;
    }
    for (const r of this.ropes) {
      r.strain = 0;
      r.over = 0;
    }
  }

  // ---- stress, run once per tick ----------------------------------------
  //
  // A beam is judged by how its two ends move apart from where they were
  // when the test started: if one end sags much further than the other,
  // the beam is bending; if the beam itself has twisted far from the
  // angle it started at, it is bending too.

  beamEnds(b) {
    const eA = Vector.add(b.body.position, Vector.rotate({ x: -b.len / 2, y: 0 }, b.body.angle));
    const eB = Vector.add(b.body.position, Vector.rotate({ x: b.len / 2, y: 0 }, b.body.angle));
    return { eA, eB };
  }

  update(dt) {
    for (const b of [...this.beams]) {
      const { eA, eB } = this.beamEnds(b);
      const sagA = eA.y - b.y0;
      const sagB = eB.y - b.y1;
      const diff = Math.abs(sagA - sagB);
      let dAng = b.body.angle - b.restAngle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      const bend = Math.abs(dAng) * b.len * 0.5;
      b.strain = diff;
      b.bend = bend;
      if (!this.armed) {
        b.over = 0;
      } else if (diff > this.breakSag || bend > this.breakBend) {
        b.over += dt;
        if (b.over >= BEAM.breakTime) {
          this.breakBeam(b);
          continue;
        }
      } else {
        b.over = Math.max(0, b.over - dt * 2);
      }
    }
    // Ropes: tension only — slack when the ends are closer than the rest
    // length, taut and stretchable when they are pulled apart.
    for (const r of [...this.ropes]) {
      if (!r.con) continue;
      const pA = this.jointPos(r.a);
      const pB = this.jointPos(r.b);
      const len = Math.hypot(pB.x - pA.x, pB.y - pA.y);
      r.con.stiffness = len <= r.len * 1.001 ? 0 : 0.9;
      const strain = Math.max(0, (len - r.len) / r.len);
      r.strain = strain;
      if (!this.armed) {
        r.over = 0;
      } else if (strain > ROPE.breakStrain) {
        r.over += dt;
        if (r.over >= ROPE.breakTime) {
          this.breakRope(r);
          continue;
        }
      } else {
        r.over = Math.max(0, r.over - dt * 2);
      }
    }
  }

  breakBeam(b) {
    const { eA, eB } = this.beamEnds(b);
    const mid = { x: (eA.x + eB.x) / 2, y: (eA.y + eB.y) / 2 };
    this.broken.push(b);
    this.removeBeam(b, true);
    this.hooks.onBreak && this.hooks.onBreak(b, 'break', mid);
  }

  breakRope(r) {
    const pA = this.jointPos(r.a);
    const pB = this.jointPos(r.b);
    const mid = { x: (pA.x + pB.x) / 2, y: (pA.y + pB.y) / 2 };
    this.broken.push(r);
    this.removeRope(r, true);
    this.hooks.onBreak && this.hooks.onBreak(r, 'break', mid);
  }

  // ---- debug ------------------------------------------------------------

  strains() {
    return {
      beams: this.beams.map((b) => ({ id: b.id, sag: +b.strain.toFixed(2), bend: +b.bend.toFixed(2), over: +b.over.toFixed(2) })),
      ropes: this.ropes.map((r) => ({ id: r.id, strain: +r.strain.toFixed(3), over: +r.over.toFixed(2) })),
    };
  }

  counts() {
    return { beams: this.beams.length, ropes: this.ropes.length, joints: this.joints.length };
  }
}
