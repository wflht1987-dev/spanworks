// Spanworks main: the game object. It owns the matter-js engine, the two
// banks, the bridge, the car, the particles, the build/test/pass/fail
// state machine, and the DOM around the canvas (toolbar, HUD, banners).
// The physics runs on a fixed 1/60 step so a staged screenshot and a live
// game advance the same way.

import { Bridge } from './bridge.js';
import { Car } from './car.js';
import { Sound } from './audio.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { ALL_LEVELS, scoreFor, starsFor } from './levels.js';
import { mulberry32, seedFromUrl } from './rng.js';
import { stageShot } from './shots.js';
import { COLORS, DECK_Y, SNAP_R, WATER_Y, WORLD } from './config.js';

const { Bodies, Composite, Engine } = Matter;

export class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.rng = mulberry32(seedFromUrl());
    this.renderer = new Renderer(this.canvas, this.rng);
    this.sound = new Sound();
    this.engine = Engine.create({ enableSleeping: false });
    this.engine.positionIterations = 8;
    this.engine.velocityIterations = 6;
    this.engine.constraintIterations = 4;
    this.engine.gravity.y = 1;
    this.particles = [];
    this.time = 0;
    this.phase = 'build';
    this.frozen = false;
    this.ghost = null;
    this.shake = 0;
    this.levelIndex = 0;
    this.levelScores = [0, 0, 0, 0];
    this.totalScore = 0;
    this.testTime = 0;
    this.splashed = new Set();
    this.input = new Input(this, this.canvas);
    this.loadLevel(0);
    this.wireUi();
    // A staged screenshot (?shot=...) builds its scene, steps the physics
    // a fixed number of ticks and freezes; a normal load starts the loop.
    const shot = new URLSearchParams(location.search).get('shot');
    if (shot) {
      stageShot(this, shot);
    } else {
      this.last = performance.now();
      const loop = (now) => {
        if (this.frozen) return;
        const dt = Math.min(0.1, (now - this.last) / 1000);
        this.last = now;
        this.acc = (this.acc || 0) + dt;
        let n = 0;
        while (this.acc >= 1 / 60 && n < 3) {
          this.step(1 / 60);
          this.acc -= 1 / 60;
          n++;
        }
        this.render();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    // Debug and test hook: the verification script drives the game
    // through this, and it is how the staged shots are checked, too.
    window.SPANWORKS = { game: this, Matter };
  }

  // ---- level setup ------------------------------------------------------

  loadLevel(i) {
    this.levelIndex = i;
    this.level = ALL_LEVELS[i];
    Composite.clear(this.engine.world, false);
    const { leftW, rightX } = this.level;
    const bankOpts = { isStatic: true, friction: 0.9, label: 'bank' };
    this.bankL = Bodies.rectangle(leftW / 2 - 50, DECK_Y + 260, leftW + 100, 520, bankOpts);
    this.bankR = Bodies.rectangle(rightX + (WORLD.w - rightX) / 2 + 50, DECK_Y + 260, WORLD.w - rightX + 100, 520, bankOpts);
    Composite.add(this.engine.world, [this.bankL, this.bankR]);
    this.bridge = new Bridge(this.engine, this.level, {
      onPlace: () => this.sound.place(),
      onBreak: (piece, how, at) => this.onPieceBreak(piece, how, at),
    });
    this.car = new Car(this.engine, this.level);
    this.particles = [];
    this.splashed = new Set();
    this.budget = this.level.budget;
    this.phase = 'build';
    this.testTime = 0;
    this.ghost = null;
    this.hideBanner();
    this.updateHud();
    document.getElementById('level-name').textContent =
      `${this.level.name} · ${this.level.sub}`;
  }

  // ---- placement (player tools) ------------------------------------------

  snapPoint(x, y) {
    const j = this.bridge.findJointNear(x, y, SNAP_R);
    if (j) return this.bridge.jointPos(j);
    const s = this.bridge.findSocketNear(x, y, SNAP_R);
    if (s) return { x: s.x, y: s.y };
    return { x, y };
  }

  // Resolve both ends, place, and clean up any fresh joint a failed
  // placement leaves behind.
  place(kind, x0, y0, x1, y1) {
    const b = this.bridge;
    const rA = b.resolveJoint(x0, y0, SNAP_R);
    const rB = b.resolveJoint(x1, y1, SNAP_R);
    const fail = (reason) => {
      if (rA.fresh) b.pruneJoint(rA.joint);
      if (rB.fresh) b.pruneJoint(rB.joint);
      return { ok: false, reason };
    };
    const pA = b.jointPos(rA.joint);
    const pB = b.jointPos(rB.joint);
    const len = Math.hypot(pB.x - pA.x, pB.y - pA.y);
    const cost = kind === 'beam' ? b.beamCost(len) : b.ropeCost(len);
    if (cost > this.budget) return fail('预算不够了');
    const r =
      kind === 'beam'
        ? b.placeBeam(rA.joint, rB.joint, rA.fresh, rB.fresh)
        : b.placeRope(rA.joint, rB.joint, rA.fresh, rB.fresh);
    if (!r.ok) return fail(r.reason);
    this.budget -= cost;
    this.updateHud();
    return { ok: true, piece: r.piece, cost };
  }

  tryBeam(x0, y0, x1, y1) {
    const r = this.place('beam', x0, y0, x1, y1);
    if (!r.ok) this.toast(r.reason);
    return r;
  }

  tryRope(x0, y0, x1, y1) {
    const r = this.place('rope', x0, y0, x1, y1);
    if (!r.ok) this.toast(r.reason);
    return r;
  }

  tryPin(x, y) {
    const j = this.bridge.findJointNear(x, y, 14);
    if (!j) {
      this.toast('点一个已有的节点打钉子');
      return { ok: false };
    }
    if (this.budget < 25) {
      this.toast('预算不够了');
      return { ok: false };
    }
    const r = this.bridge.placePin(j);
    if (!r.ok) {
      this.toast(r.reason);
      return r;
    }
    this.budget -= 25;
    this.updateHud();
    return r;
  }

  tryErase(x, y) {
    const r = this.bridge.eraseAt(x, y);
    if (!r.ok) this.toast(r.reason);
    else this.updateHud();
    return r;
  }

  undo() {
    const piece = this.bridge.undo();
    if (!piece) {
      this.toast('没什么可撤销的');
      return;
    }
    this.budget += piece.cost;
    this.updateHud();
    this.sound.click();
  }

  // ---- test run -----------------------------------------------------------

  // Wake the bridge up and put the car on the road. Shared by the test
  // button and by the staged screenshots, which drive the same test.
  beginTestRun() {
    this.bridge.activate();
    this.car.spawn();
    this.phase = 'testing';
    this.testTime = 0;
    this.hideBanner();
    this.updateHud();
  }

  startTest() {
    if (this.phase !== 'build') return;
    if (this.bridge.beams.length === 0) {
      this.toast('先搭点什么再测试');
      return;
    }
    this.beginTestRun();
    this.sound.click();
  }

  resetLevel() {
    this.loadLevel(this.levelIndex);
    this.sound.click();
  }

  pass() {
    this.phase = 'passed';
    this.bridge.armed = false;
    const left = this.budget;
    const pts = scoreFor(left);
    const stars = starsFor(left, this.level.budget);
    this.levelScores[this.levelIndex] = pts;
    this.totalScore = this.levelScores.reduce((a, b) => a + b, 0);
    this.updateHud();
    this.sound.win();
    const last = this.levelIndex >= 2;
    this.showBanner(
      '通关了！',
      `小车开过了${this.level.name}，得分 ${pts}（${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}），还剩预算 ¥${left}`,
      [
        last
          ? { label: '去自由搭建', fn: () => this.loadLevel(3) }
          : { label: '下一关', fn: () => this.loadLevel(this.levelIndex + 1) },
        { label: '再搭一次', fn: () => this.resetLevel() },
      ],
    );
  }

  fail(reason) {
    this.phase = 'failed';
    this.bridge.armed = false;
    this.sound.fail();
    this.showBanner('断桥了！', reason, [
      { label: '继续搭建', fn: () => {
        const refund = this.bridge.restoreToDesign();
        this.budget += refund;
        this.car.remove();
        this.phase = 'build';
        this.hideBanner();
        this.updateHud();
      } },
      { label: '重建', fn: () => this.resetLevel() },
    ]);
  }

  // ---- per-tick -----------------------------------------------------------

  step(dt) {
    this.time += dt;
    if (this.phase === 'testing') {
      this.testTime += dt;
      this.car.drive();
      if (this.car.finished) {
        this.pass();
      } else if (this.car.drowned) {
        this.splashAt(this.car.pos());
        this.sound.splash();
        this.fail('小车掉进水里了，桥没撑住。');
      } else if (this.testTime > 25) {
        this.fail('超时了，小车没能过桥。');
      }
    }
    Engine.update(this.engine, dt * 1000);
    this.bridge.update(dt);
    // Splashes when a piece first hits the water, and a creak when a beam
    // is straining hard.
    for (const b of this.bridge.beams) {
      const p = b.body.position;
      if (p.y > WATER_Y && !this.splashed.has(b.id)) {
        this.splashed.add(b.id);
        this.splashAt(p);
        this.sound.splash();
      }
      if (b.over > 0.08 && Math.random() < 0.06) this.sound.creak();
      if (p.y > 880) this.bridge.removeBeam(b, true);
    }
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.grav || 300) * dt;
      p.rot += p.vr * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
  }

  onPieceBreak(piece, how, at) {
    if (how === 'break' && at) {
      this.burst(at.x, at.y, '#b98a4e', 14, 'chip');
      this.shake = 7;
      this.sound.snap();
    }
  }

  burst(x, y, color, n, shape) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 40 + this.rng() * 160;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        rot: this.rng() * Math.PI,
        vr: (this.rng() - 0.5) * 12,
        life: 0.5 + this.rng() * 0.5,
        maxLife: 1,
        size: 4 + this.rng() * 7,
        color,
        shape,
        grav: 320,
      });
    }
  }

  splashAt(p) {
    this.burst(p.x, WATER_Y, '#bfe3f2', 18, 'drop');
    this.burst(p.x, WATER_Y, '#ffffff', 10, 'drop');
  }

  render() {
    const ctx = this.renderer.ctx;
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this.renderer.draw(this, 1 / 60);
    ctx.restore();
  }

  // ---- DOM ----------------------------------------------------------------

  wireUi() {
    const input = this.input;
    document.querySelectorAll('#toolbar [data-tool]').forEach((b) => {
      b.addEventListener('click', () => {
        this.sound.ensure();
        input.setTool(b.dataset.tool);
        this.sound.click();
      });
    });
    document.getElementById('btn-undo').addEventListener('click', () => this.undo());
    document.getElementById('btn-test').addEventListener('click', () => this.startTest());
    document.getElementById('btn-reset').addEventListener('click', () => this.resetLevel());
    document.getElementById('btn-sound').addEventListener('click', (e) => {
      const muted = this.sound.toggleMute();
      e.target.textContent = muted ? '音效：关' : '音效：开';
    });
    document.querySelectorAll('#levels [data-level]').forEach((b) => {
      b.addEventListener('click', () => {
        this.loadLevel(Number(b.dataset.level));
        document.querySelectorAll('#levels [data-level]').forEach((x) =>
          x.classList.toggle('active', x === b),
        );
      });
    });
  }

  updateHud() {
    document.getElementById('budget').textContent = `预算 ¥${this.budget}`;
    document.getElementById('score').textContent = `总分 ${this.totalScore}`;
    document.getElementById('pieces').textContent =
      `木梁 ${this.bridge.beams.length} · 绳索 ${this.bridge.ropes.length}`;
    document.getElementById('btn-test').disabled = this.phase !== 'build';
    document.getElementById('phase').textContent =
      this.phase === 'build' ? '搭建中' : this.phase === 'testing' ? '测试中…' : this.phase === 'passed' ? '已通关' : '失败';
  }

  showBanner(title, sub, buttons) {
    const el = document.getElementById('banner');
    document.getElementById('banner-title').textContent = title;
    document.getElementById('banner-sub').textContent = sub;
    const box = document.getElementById('banner-btns');
    box.innerHTML = '';
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.textContent = b.label;
      btn.addEventListener('click', b.fn);
      box.appendChild(btn);
    }
    el.classList.remove('hidden');
    el.style.borderColor = title === '通关了！' ? COLORS.bannerPass : COLORS.bannerFail;
  }

  hideBanner() {
    document.getElementById('banner').classList.add('hidden');
  }

  toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), 1600);
  }

  // ---- debug ------------------------------------------------------------

  state() {
    return {
      phase: this.phase,
      level: this.level.name,
      budget: this.budget,
      score: this.totalScore,
      counts: this.bridge.counts(),
      strains: this.bridge.strains(),
      car: this.car.chassis
        ? { x: Math.round(this.car.pos().x), y: Math.round(this.car.pos().y), finished: this.car.finished, drowned: this.car.drowned }
        : null,
    };
  }
}

// Boot.
new Game();
