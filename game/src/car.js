// Spanworks car: a little chassis on two wheels, built fresh for every
// test run. The wheels are driven by holding a steady angular velocity,
// which keeps the speed readable and the test fair across levels — the only
// thing that changes between levels is how heavy the car is.

import { CAR } from './config.js';

const { Bodies, Body, Composite, Constraint } = Matter;

export class Car {
  constructor(engine, level) {
    this.engine = engine;
    this.world = engine.world;
    this.level = level;
    this.alive = false;
    this.finished = false;
    this.drowned = false;
    this.parts = [];
  }

  spawn() {
    this.remove();
    const x = this.level.startX;
    // Wheels exactly on the road (no drop on spawn): the chassis centre
    // sits one wheel radius plus the axle offset above the road.
    const y = this.level.roadY - CAR.wheelR - CAR.axleY;
    const mass = this.level.carMass;
    // A heavier car for the later levels: same shape, more density.
    const chassis = Bodies.rectangle(x, y, CAR.bodyW, CAR.bodyH, {
      density: 0.0022 * mass,
      friction: 0.4,
      frictionAir: 0.02,
      restitution: 0,
      chamfer: { radius: 8 },
      label: 'car-body',
    });
    const wheelOpts = {
      density: 0.0016 * mass,
      friction: 1,
      frictionStatic: 1,
      restitution: 0,
      label: 'car-wheel',
    };
    const wL = Bodies.circle(x - CAR.axleX, y + CAR.axleY, CAR.wheelR, wheelOpts);
    const wR = Bodies.circle(x + CAR.axleX, y + CAR.axleY, CAR.wheelR, wheelOpts);
    const axle = (wheel, sx) =>
      Constraint.create({
        bodyA: chassis,
        pointA: { x: sx, y: CAR.axleY },
        bodyB: wheel,
        pointB: { x: 0, y: 0 },
        stiffness: 1,
        damping: 0.1,
        length: 0,
      });
    const aL = axle(wL, -CAR.axleX);
    const aR = axle(wR, CAR.axleX);
    Composite.add(this.world, [chassis, wL, wR, aL, aR]);
    this.parts = [chassis, wL, wR, aL, aR];
    this.chassis = chassis;
    this.wheels = [wL, wR];
    this.alive = true;
    this.finished = false;
    this.drowned = false;
    return this;
  }

  // One tick of driving: hold the wheels at cruising speed, and report
  // where the car ended up.
  drive() {
    if (!this.alive) return;
    for (const w of this.wheels) {
      // Rolling right is a clockwise turn, which in matter-js (y down)
      // is a positive angular velocity.
      if (w.angularVelocity < CAR.wheelSpeed) {
        Body.setAngularVelocity(w, CAR.wheelSpeed);
      }
    }
    const p = this.chassis.position;
    if (p.x >= this.level.finishX) {
      this.finished = true;
      this.alive = false;
    } else if (p.y > this.level.waterY - 14 || p.y > 790) {
      this.drowned = true;
      this.alive = false;
    }
  }

  remove() {
    if (this.parts.length) {
      Composite.remove(this.world, this.parts);
      this.parts = [];
    }
    this.alive = false;
  }

  pos() {
    return this.chassis ? this.chassis.position : { x: 0, y: 0 };
  }

  angle() {
    return this.chassis ? this.chassis.angle : 0;
  }
}
