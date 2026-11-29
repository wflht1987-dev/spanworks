// Spanworks renderer: everything the player sees, drawn on one canvas.
// The world is a river valley — sky, hills, two rocky banks, water below —
// with the player's bridge and the little car on top of it. Beams blush
// toward red as the load strains them, so a bridge about to fail warns the
// player before it does.

import { BEAM, COLORS, DECK_Y, JOINT_R, WATER_Y, WORLD } from './config.js';

export class Renderer {
  constructor(canvas, rng) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.rng = rng;
    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      this.clouds.push({
        x: rng() * WORLD.w,
        y: 40 + rng() * 130,
        s: 0.6 + rng() * 0.9,
        v: 4 + rng() * 7,
      });
    }
  }

  draw(game, dt) {
    const ctx = this.ctx;
    const { level } = game;
    this.drawSky(ctx, dt);
    this.drawHills(ctx);
    this.drawBanks(ctx, level);
    this.drawWater(ctx, game.time);
    this.drawSockets(ctx, level);
    this.drawBridge(ctx, game.bridge);
    this.drawCar(ctx, game.car);
    this.drawParticles(ctx, game.particles, dt);
    this.drawGhost(ctx, game.ghost);
  }

  drawSky(ctx, dt) {
    const g = ctx.createLinearGradient(0, 0, 0, WORLD.h);
    g.addColorStop(0, COLORS.skyTop);
    g.addColorStop(0.55, COLORS.skyMid);
    g.addColorStop(1, COLORS.skyBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD.w, WORLD.h);
    // Sun.
    ctx.fillStyle = COLORS.sun;
    ctx.beginPath();
    ctx.arc(1080, 90, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 119, 0.25)';
    ctx.beginPath();
    ctx.arc(1080, 90, 62, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of this.clouds) {
      c.x += c.v * dt;
      if (c.x > WORLD.w + 120) c.x = -120;
      const s = c.s;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 52 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 34 * s, c.y + 8 * s, 34 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 36 * s, c.y + 8 * s, 36 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawHills(ctx) {
    ctx.fillStyle = COLORS.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, 330);
    for (let x = 0; x <= WORLD.w; x += 40) {
      ctx.lineTo(x, 300 - Math.sin(x * 0.004 + 1.2) * 26 - Math.sin(x * 0.011) * 10);
    }
    ctx.lineTo(WORLD.w, 330);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, 340);
    for (let x = 0; x <= WORLD.w; x += 40) {
      ctx.lineTo(x, 322 - Math.sin(x * 0.006 + 4) * 14);
    }
    ctx.lineTo(WORLD.w, 340);
    ctx.closePath();
    ctx.fill();
  }

  drawBanks(ctx, level) {
    const { leftW, rightX } = level;
    for (const [x0, x1] of [
      [0, leftW],
      [rightX, WORLD.w],
    ]) {
      // Rock face.
      ctx.fillStyle = COLORS.rock;
      ctx.fillRect(x0, DECK_Y, x1 - x0, WORLD.h - DECK_Y);
      // Strata lines.
      ctx.strokeStyle = COLORS.rockDark;
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const y = DECK_Y + 46 + i * 62;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.bezierCurveTo(
          x0 + (x1 - x0) * 0.3, y + 8,
          x0 + (x1 - x0) * 0.6, y - 8,
          x1, y + 4,
        );
        ctx.stroke();
      }
      // Grass cap.
      ctx.fillStyle = COLORS.grass;
      ctx.fillRect(x0, DECK_Y - 10, x1 - x0, 12);
      ctx.fillStyle = COLORS.grassDark;
      for (let x = x0 + 6; x < x1; x += 18) {
        ctx.fillRect(x, DECK_Y - 16, 3, 7);
      }
      // Road.
      ctx.fillStyle = COLORS.road;
      ctx.fillRect(x0, DECK_Y - 2, x1 - x0, 6);
      ctx.fillStyle = COLORS.roadLine;
      for (let x = x0 + 10; x < x1 - 10; x += 34) {
        ctx.fillRect(x, DECK_Y, 18, 2);
      }
    }
  }

  drawWater(ctx, t) {
    const g = ctx.createLinearGradient(0, WATER_Y, 0, WORLD.h);
    g.addColorStop(0, COLORS.water);
    g.addColorStop(1, COLORS.waterDeep);
    ctx.fillStyle = g;
    ctx.fillRect(0, WATER_Y, WORLD.w, WORLD.h - WATER_Y);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      const y = WATER_Y + 16 + row * 26;
      ctx.beginPath();
      for (let x = 0; x <= WORLD.w; x += 16) {
        const yy = y + Math.sin(x * 0.02 + t * 1.6 + row * 2.1) * 4;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  drawSockets(ctx, level) {
    for (const s of level.sockets) {
      ctx.fillStyle = COLORS.socket;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.joint;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  beamColor(strain, over) {
    // Wood warms toward red as the strain climbs to the breaking sag.
    const f = Math.min(1, strain / BEAM.breakSag);
    const pulse = over > 0 ? 0.25 + 0.25 * Math.sin(performance.now() / 60) : 0;
    const r = Math.round(185 + (214 - 185) * f + pulse * 40);
    const g = Math.round(138 - (138 - 60) * f);
    const b = Math.round(78 - (78 - 50) * f);
    return `rgb(${r},${g},${b})`;
  }

  drawBridge(ctx, bridge) {
    // Ropes first, under the beams.
    for (const r of bridge.ropes) {
      const pA = bridge.jointPos(r.a);
      const pB = bridge.jointPos(r.b);
      // A rope with no constraint yet (the bridge has not been tested) is
      // drawn at its designed length, which is straight.
      const taut = !r.con || r.con.stiffness > 0;
      ctx.strokeStyle = r.over > 0 ? '#c0392b' : COLORS.rope;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      if (taut) {
        ctx.lineTo(pB.x, pB.y);
      } else {
        const sag = Math.min(26, (r.len - Math.hypot(pB.x - pA.x, pB.y - pA.y)) * 0.5 + 6);
        ctx.quadraticCurveTo((pA.x + pB.x) / 2, Math.max(pA.y, pB.y) + sag, pB.x, pB.y);
      }
      ctx.stroke();
    }
    for (const b of bridge.beams) {
      const p = b.body.position;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(b.body.angle);
      ctx.fillStyle = this.beamColor(b.strain, b.over);
      ctx.strokeStyle = COLORS.woodDark;
      ctx.lineWidth = 1.5;
      const w = b.len;
      const h = BEAM.thick;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(138,101,52,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4, 0);
      ctx.lineTo(w / 2 - 4, 0);
      ctx.stroke();
      ctx.restore();
    }
    // Joints: free ones are dark bolts, pinned ones get a metal plate.
    for (const j of bridge.joints) {
      const p = bridge.jointPos(j);
      if (j.socket) continue; // sockets already drew themselves
      if (j.pinned) {
        ctx.fillStyle = COLORS.pin;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = COLORS.joint;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = COLORS.joint;
      ctx.beginPath();
      ctx.arc(p.x, p.y, JOINT_R, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCar(ctx, car) {
    if (!car.chassis) return;
    const c = car.chassis.position;
    const a = car.angle();
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(a);
    // Body.
    ctx.fillStyle = COLORS.carBody;
    ctx.strokeStyle = COLORS.carDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-39, -13, 78, 26, 7);
    ctx.fill();
    ctx.stroke();
    // Cab + window.
    ctx.fillStyle = COLORS.carBody;
    ctx.beginPath();
    ctx.roundRect(-14, -26, 34, 16, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.carGlass;
    ctx.beginPath();
    ctx.roundRect(-9, -23, 24, 10, 3);
    ctx.fill();
    // Headlight.
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath();
    ctx.arc(38, -6, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Wheels with spokes, rotating with the body.
    for (const w of car.wheels) {
      const p = w.position;
      ctx.fillStyle = COLORS.tire;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.hub;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = COLORS.hub;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(w.angle) * 8, p.y + Math.sin(w.angle) * 8);
      ctx.lineTo(p.x - Math.cos(w.angle) * 8, p.y - Math.sin(w.angle) * 8);
      ctx.moveTo(p.x + Math.cos(w.angle + Math.PI / 2) * 8, p.y + Math.sin(w.angle + Math.PI / 2) * 8);
      ctx.lineTo(p.x - Math.cos(w.angle + Math.PI / 2) * 8, p.y - Math.sin(w.angle + Math.PI / 2) * 8);
      ctx.stroke();
    }
  }

  drawParticles(ctx, particles) {
    for (const p of particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      if (p.shape === 'chip') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawGhost(ctx, ghost) {
    if (!ghost || !ghost.active) return;
    const { x0, y0, x1, y1, valid, cost, label } = ghost;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = valid ? 'rgba(46,125,50,0.9)' : 'rgba(179,38,30,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
    // End markers.
    for (const [x, y] of [[x0, y0], [x1, y1]]) {
      ctx.fillStyle = valid ? '#2e7d32' : '#b3261e';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cost tag near the cursor.
    ctx.font = 'bold 15px system-ui, sans-serif';
    const text = cost != null ? `${label} · ¥${cost}` : label;
    const w = ctx.measureText(text).width + 16;
    const tx = Math.min(Math.max(x1 + 12, 8), WORLD.w - w - 8);
    const ty = Math.max(y1 - 34, 8);
    ctx.fillStyle = 'rgba(30,30,40,0.85)';
    ctx.beginPath();
    ctx.roundRect(tx, ty, w, 26, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(text, tx + 8, ty + 18);
    ctx.restore();
  }
}
