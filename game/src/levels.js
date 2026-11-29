// Spanworks levels: each one is a gap to span, a car to carry across it,
// a materials budget, and the anchor sockets the banks offer. The deck
// level and the water line come from config; the banks are placed from the
// gap width so the river always sits in the middle of the screen.

import { DECK_Y, WORLD } from './config.js';

// Anchor sockets sit on the road near the cliff edge and down the cliff
// face, so a bridge can hang a truss below the deck or rise above it.
function socketsFor(leftW, gap) {
  const rightX = leftW + gap;
  const out = [];
  for (const [x, y] of [
    [leftW - 12, DECK_Y],
    [leftW - 70, DECK_Y],
    [leftW - 130, DECK_Y],
    [leftW, DECK_Y + 62],
    [leftW, DECK_Y + 132],
    [leftW, DECK_Y + 202],
  ]) out.push({ x, y, side: 'left' });
  for (const [x, y] of [
    [rightX + 12, DECK_Y],
    [rightX + 70, DECK_Y],
    [rightX + 130, DECK_Y],
    [rightX, DECK_Y + 62],
    [rightX, DECK_Y + 132],
    [rightX, DECK_Y + 202],
  ]) out.push({ x, y, side: 'right' });
  return out;
}

function makeLevel(def) {
  const leftW = def.leftW;
  const rightX = leftW + def.gap;
  return {
    ...def,
    leftW,
    rightX,
    finishX: rightX + 90,
    startX: 110,
    sockets: socketsFor(leftW, def.gap),
    // The road the car starts on and must reach.
    roadY: DECK_Y,
    waterY: 700,
  };
}

export const LEVELS = [
  makeLevel({
    id: 0,
    name: '小溪',
    sub: '缺口 300 · 轻型小车',
    gap: 300,
    leftW: 250,
    carMass: 1.0,
    budget: 800,
    // How far a beam may flex before it snaps. A longer span flexes more
    // under its own weight, so the wider levels allow more flex — the
    // line still sits between a sound truss and a flat deck.
    breakSag: 28,
    breakBend: 15,
  }),
  makeLevel({
    id: 1,
    name: '峡谷',
    sub: '缺口 460 · 中型货车',
    gap: 460,
    leftW: 200,
    carMass: 1.55,
    budget: 1250,
    breakSag: 28,
    breakBend: 15,
  }),
  makeLevel({
    id: 2,
    name: '大江',
    sub: '缺口 600 · 重型卡车',
    gap: 600,
    leftW: 170,
    carMass: 2.1,
    budget: 2000,
    breakSag: 30,
    breakBend: 16,
  }),
];

export const FREE_BUILD = makeLevel({
  id: 3,
  name: '自由搭建',
  sub: '缺口 520 · 不计分，随便搭',
  gap: 520,
  leftW: 200,
  carMass: 1.55,
  budget: 2000,
  breakSag: 28,
  breakBend: 15,
  free: true,
});

export const ALL_LEVELS = [...LEVELS, FREE_BUILD];

// Stars for a passed level: 3 when more than half the budget is left,
// 2 for a quarter, else 1.
export function starsFor(budgetLeft, budget) {
  const f = budgetLeft / budget;
  if (f >= 0.5) return 3;
  if (f >= 0.25) return 2;
  return 1;
}

// Points for a pass: a base plus twice the budget left over.
export function scoreFor(budgetLeft) {
  return 500 + Math.round(budgetLeft * 2);
}

export { WORLD };
