// Spanworks input: mouse and touch on the canvas, plus the toolbar.
// One tool at a time: beam, rope, pin, erase. Dragging with beam or rope
// shows a ghost of the piece and its price; releasing places it if it is
// legal and the budget covers it. Everything here talks to the game object,
// never straight to the physics.

import { BEAM, COSTS, ROPE, SNAP_R } from './config.js';

export class Input {
  constructor(game, canvas) {
    this.game = game;
    this.canvas = canvas;
    this.tool = 'beam';
    this.drag = null; // { x0, y0 } in world coords while dragging
    this.hover = null;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointerleave', () => {
      this.hover = null;
      this.game.ghost = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.canvas.width,
      y: ((e.clientY - r.top) / r.height) * this.canvas.height,
    };
  }

  down(e) {
    const game = this.game;
    game.sound.ensure();
    if (game.phase !== 'build') return;
    const p = this.pos(e);
    if (this.tool === 'pin') {
      game.tryPin(p.x, p.y);
      return;
    }
    if (this.tool === 'erase') {
      game.tryErase(p.x, p.y);
      return;
    }
    if (this.tool === 'beam' || this.tool === 'rope') {
      this.drag = p;
      this.updateGhost(p);
    }
  }

  move(e) {
    const p = this.pos(e);
    this.hover = p;
    if (this.drag) this.updateGhost(p);
  }

  up(e) {
    if (!this.drag) return;
    const p = this.pos(e);
    const start = this.drag;
    this.drag = null;
    this.game.ghost = null;
    if (this.game.phase !== 'build') return;
    if (this.tool === 'beam') this.game.tryBeam(start.x, start.y, p.x, p.y);
    else if (this.tool === 'rope') this.game.tryRope(start.x, start.y, p.x, p.y);
  }

  updateGhost(p) {
    const game = this.game;
    const start = this.drag;
    const snap = game.snapPoint(start.x, start.y);
    const end = game.snapPoint(p.x, p.y);
    const len = Math.hypot(end.x - snap.x, end.y - snap.y);
    let valid = true;
    let label = '';
    let cost = null;
    if (this.tool === 'beam') {
      cost = Math.max(4, Math.round(len * COSTS.beamPerPx));
      label = '木梁';
      if (len < BEAM.minLen) {
        valid = false;
        label = '太短了';
      } else if (len > BEAM.maxLen) {
        valid = false;
        label = '太长了';
      } else if (cost > game.budget) {
        valid = false;
        label = '预算不够';
      }
    } else {
      cost = Math.max(3, Math.round(len * COSTS.ropePerPx));
      label = '绳索';
      if (len < ROPE.minLen) {
        valid = false;
        label = '太短了';
      } else if (len > ROPE.maxLen) {
        valid = false;
        label = '太长了';
      } else if (cost > game.budget) {
        valid = false;
        label = '预算不够';
      }
    }
    game.ghost = {
      active: true,
      x0: snap.x,
      y0: snap.y,
      x1: end.x,
      y1: end.y,
      valid,
      cost: valid ? cost : null,
      label,
    };
  }

  setTool(tool) {
    this.tool = tool;
    this.drag = null;
    this.game.ghost = null;
    document.querySelectorAll('#toolbar [data-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
  }
}
