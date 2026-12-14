// Stormhaven — pure tactics engine. No DOM, no rendering: the browser UI and the
// Node harness (tools/harness.mjs) both drive this same code.
import { HEROES, FOES, SUMMONS, TERRAIN, CHAPTERS } from './data.js';

export const W = 10, H = 7;
export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

export function mulberry(seed) {
  let a = seed >>> 0 || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

let uid = 1;
function makeUnit(side, def, x, y, mods = {}) {
  return {
    uid: uid++, side, id: def.id || def.name, name: def.name, cls: def.cls || def.name,
    kind: def.kind || 'hero', weapon: def.weapon || null, boss: !!def.boss, big: !!def.big,
    flying: !!def.flying, special: def.special || null,
    coat: def.coat, trim: def.trim, cape: def.cape || def.coat, hair: def.hair || '#222', skin: def.skin || '#e8b08a',
    x, y, hp: def.hp + (mods.hp || 0), maxHp: def.hp + (mods.hp || 0),
    atk: def.atk + (mods.atk || 0), def: def.def + (mods.def || 0),
    move: def.move + (mods.move || 0), range: [def.range[0], def.range[1] + (mods.range && def.range[1] > 1 ? mods.range : 0)],
    speed: def.speed, shield: mods.shield || 0, acted: false, moved: false,
    statuses: {}, cds: {}, buffAtk: 0, buffTurns: 0, summoned: !!def.summoned,
    abilities: def.abilities || [], intent: null,
  };
}

// mods: {atk,hp,def,move,range,shield,cdFast} from boons. deployed: hero ids (6 of 8).
export function createBattle(chapterIdx, deployed, mods = {}, seed = 1) {
  const ch = CHAPTERS[chapterIdx];
  const rng = mulberry(seed * 7919 + chapterIdx * 131);
  const tiles = [];
  const heroSpots = [], foeSpots = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = ch.map[y][x];
    if (c === 'H') { heroSpots.push([x, y]); c = '.'; }
    tiles.push(c);
  }
  // Foes deploy on the far half, spread deterministically, never on blocked tiles.
  const taken = new Set(heroSpots.map(([x, y]) => key(x, y)));
  const candidates = [];
  for (let y = 0; y < H - 2; y++) for (let x = 0; x < W; x++) {
    const c = tiles[y * W + x];
    if (!TERRAIN[c].blocks && !taken.has(key(x, y))) candidates.push([x, y]);
  }
  candidates.sort((a, b) => (a[1] - b[1]) || (Math.abs(a[0] - 4.5) - Math.abs(b[0] - 4.5)));
  const bossIdx = ch.foes.findIndex(f => FOES[f].boss);
  const ordered = ch.foes.map((f, i) => [f, i]).sort((a, b) => (FOES[b[0]].boss ? 1 : 0) - (FOES[a[0]].boss ? 1 : 0));
  const placed = new Array(ch.foes.length);
  let ci = 0;
  for (const [fid, i] of ordered) {
    // Boss takes the most central far tile; others fan out with stride 2.
    let spot = null;
    while (ci < candidates.length) {
      const c = candidates[ci]; ci += (FOES[fid].boss ? 1 : 2);
      if (!taken.has(key(c[0], c[1]))) { spot = c; break; }
    }
    if (!spot) spot = candidates.find(c => !taken.has(key(c[0], c[1])));
    taken.add(key(spot[0], spot[1])); placed[i] = spot;
  }
  void bossIdx;
  // Heroes fill the two H tiles then the back row outward.
  const backRow = [];
  for (let y = H - 1; y >= H - 2; y--) for (let x = 0; x < W; x++)
    if (!TERRAIN[tiles[y * W + x]].blocks && !heroSpots.some(([hx, hy]) => hx === x && hy === y)) backRow.push([x, y]);
  backRow.sort((a, b) => Math.abs(a[0] - 4.5) - Math.abs(b[0] - 4.5) || b[1] - a[1]);
  const spots = [...heroSpots, ...backRow];
  const units = [];
  deployed.forEach((hid, i) => {
    const def = HEROES.find(h => h.id === hid);
    units.push(makeUnit('hero', def, spots[i][0], spots[i][1], mods));
  });
  ch.foes.forEach((fid, i) => units.push(makeUnit('foe', { ...FOES[fid], id: fid }, placed[i][0], placed[i][1])));
  const state = {
    chapter: chapterIdx, ch, tiles, units, turn: 1, phase: 'player', rng,
    beacon: ch.beacon ? { x: ch.beacon[0], y: ch.beacon[1] } : null,
    telegraph: null, log: [], over: null, kills: 0, falls: 0, cdFast: mods.cdFast || 0,
  };
  planIntents(state);
  return state;
}

export const tileAt = (s, x, y) => s.tiles[y * W + x];
export const terrainAt = (s, x, y) => TERRAIN[tileAt(s, x, y)];
export const unitAt = (s, x, y) => s.units.find(u => u.hp > 0 && u.x === x && u.y === y);
export const alive = (s, side) => s.units.filter(u => u.hp > 0 && (!side || u.side === side));

// BFS movement with terrain costs. Flying units ignore terrain cost (not walls).
export function reachable(s, u) {
  let movePts = u.move + (u.statuses.swift ? 2 : 0);
  if (u.statuses.slow) movePts = Math.max(1, Math.ceil(movePts / 2));
  if (u.statuses.root || movePts <= 0) return new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, from: null }]]);
  const seen = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, from: null }]]);
  const queue = [{ x: u.x, y: u.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(s, x, y);
      if (t.blocks) continue;
      const occ = unitAt(s, x, y);
      if (occ && occ.side !== u.side) continue;
      const cost = cur.cost + (u.flying ? 1 : t.cost);
      if (cost > movePts) continue;
      const k = key(x, y);
      if (!seen.has(k) || seen.get(k).cost > cost) {
        seen.set(k, { x, y, cost, from: key(cur.x, cur.y) });
        queue.push({ x, y, cost });
      }
    }
  }
  // Occupied tiles stay in the map (paths may pass through allies) but are
  // flagged so callers never stop on them.
  for (const [, v] of seen) { const occ = unitAt(s, v.x, v.y); v.occupied = !!(occ && occ !== u); }
  return seen;
}

export function pathTo(reach, x, y) {
  const path = []; let k = key(x, y);
  while (k) { const n = reach.get(k); if (!n) return null; path.unshift({ x: n.x, y: n.y }); k = n.from; }
  return path;
}

export function targetsInRange(s, u, minR, maxR, side) {
  return alive(s, side).filter(t => { const d = dist(u, t); return d >= minR && d <= maxR; });
}

export function forecast(s, attacker, defender, power = 0) {
  const aTerr = terrainAt(s, attacker.x, attacker.y), dTerr = terrainAt(s, defender.x, defender.y);
  const dmg = Math.max(1, attacker.atk + attacker.buffAtk + power + aTerr.atk - defender.def - dTerr.def);
  const hit = Math.max(35, 100 - dTerr.evade - (defender.flying ? 10 : 0));
  const crit = 12;
  const d = dist(attacker, defender);
  const counter = defender.hp - dmg > 0 && d >= defender.range[0] && d <= defender.range[1]
    ? Math.max(1, Math.round((defender.atk + defender.buffAtk + dTerr.atk - attacker.def - aTerr.def) * 0.7)) : 0;
  return { dmg, hit, crit, counter, kill: dmg >= defender.hp + defender.shield };
}

function hurt(s, u, amount, events, source) {
  let left = amount;
  if (u.shield > 0) { const absorbed = Math.min(u.shield, left); u.shield -= absorbed; left -= absorbed; }
  u.hp -= left;
  events.push({ type: 'damage', unit: u, amount, hpLeft: Math.max(0, u.hp), source });
  if (u.hp <= 0) {
    u.hp = 0;
    events.push({ type: 'fall', unit: u });
    if (u.side === 'foe') s.kills++; else s.falls++;
  }
  return left;
}

export function moveUnit(s, u, x, y) {
  const reach = reachable(s, u);
  if (!reach.has(key(x, y)) || reach.get(key(x, y)).occupied) return null;
  const path = pathTo(reach, x, y);
  u.x = x; u.y = y; u.moved = true;
  const events = [{ type: 'move', unit: u, path }];
  const t = terrainAt(s, x, y);
  if (t.hazard) hurt(s, u, t.hazard, events, 'vent');
  if (t.heal && u.hp > 0) { u.hp = Math.min(u.maxHp, u.hp + t.heal); events.push({ type: 'heal', unit: u, amount: t.heal }); }
  checkEnd(s);
  return events;
}

export function basicAttack(s, attacker, defender) {
  const f = forecast(s, attacker, defender);
  const events = [{ type: 'attack', unit: attacker, target: defender }];
  const roll = s.rng() * 100;
  if (roll > f.hit) events.push({ type: 'miss', unit: defender });
  else {
    const crit = s.rng() * 100 < f.crit;
    hurt(s, defender, crit ? Math.round(f.dmg * 1.5) : f.dmg, events, attacker);
    if (crit) events[events.length - 1].crit = true;
    if (attacker.special === 'poison' && defender.hp > 0) defender.statuses.poison = 2;
  }
  if (defender.hp > 0 && f.counter > 0) {
    events.push({ type: 'counter', unit: defender, target: attacker });
    hurt(s, attacker, f.counter, events, defender);
  }
  attacker.acted = true;
  checkEnd(s);
  return events;
}

// Ability kinds: strike, blast (plus), heal, ward, rally, hex, shove, chain, blink, summon.
export function abilityTargets(s, u, ab) {
  if (ab.kind === 'rally' || (ab.kind === 'ward' && ab.range === 0)) return [{ x: u.x, y: u.y, unit: u }];
  if (ab.kind === 'heal' || ab.kind === 'ward')
    return alive(s, 'hero').filter(t => dist(u, t) <= ab.range).map(t => ({ x: t.x, y: t.y, unit: t }));
  if (ab.kind === 'blink' || ab.kind === 'summon') {
    const out = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if (dist(u, { x, y }) <= ab.range && dist(u, { x, y }) > 0 && !terrainAt(s, x, y).blocks && !unitAt(s, x, y)) out.push({ x, y });
    return out;
  }
  if (ab.kind === 'blast') {
    const out = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if (dist(u, { x, y }) <= ab.range && !terrainAt(s, x, y).blocks) out.push({ x, y });
    return out;
  }
  return alive(s, 'foe').filter(t => dist(u, t) >= 1 && dist(u, t) <= ab.range).map(t => ({ x: t.x, y: t.y, unit: t }));
}

export function useAbility(s, u, ab, tx, ty) {
  const legal = abilityTargets(s, u, ab).some(t => t.x === tx && t.y === ty);
  if (!legal || (u.cds[ab.id] || 0) > 0) return null;
  const events = [{ type: 'ability', unit: u, ability: ab, x: tx, y: ty }];
  const target = unitAt(s, tx, ty);
  const dmgOf = (t, power) => Math.max(1, u.atk + u.buffAtk + power - t.def - terrainAt(s, t.x, t.y).def);
  switch (ab.kind) {
    case 'strike': if (target) hurt(s, target, dmgOf(target, ab.power - u.atk + 6), events, u); break;
    case 'hex': if (target) { hurt(s, target, Math.max(1, ab.power + Math.floor(u.atk / 3) - target.def), events, u); if (target.hp > 0) target.statuses[ab.status] = 2; } break;
    case 'blast': {
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const t = unitAt(s, tx + dx, ty + dy);
        if (t && t.side === 'foe') hurt(s, t, Math.max(1, ab.power + Math.floor(u.atk / 3) - t.def), events, u);
      } break; }
    case 'heal': if (target) { const n = Math.min(ab.power, target.maxHp - target.hp); target.hp += n; events.push({ type: 'heal', unit: target, amount: n }); } break;
    case 'ward': { const t = ab.range === 0 ? u : target; if (t) { t.shield += ab.power; if (ab.id === 'smoke') t.statuses.swift = 1; events.push({ type: 'ward', unit: t, amount: ab.power }); } break; }
    case 'rally': for (const t of alive(s, 'hero')) if (dist(u, t) <= ab.radius) { t.buffAtk = Math.max(t.buffAtk, ab.power); t.buffTurns = 2; events.push({ type: 'buff', unit: t, amount: ab.power }); } break;
    case 'shove': if (target) {
      hurt(s, target, Math.max(1, ab.power + Math.floor(u.atk / 3) - target.def), events, u);
      const steps = ab.id === 'surge' ? 2 : 1;
      const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y);
      for (let i = 0; i < steps && target.hp > 0; i++) {
        const nx = target.x + dx, ny = target.y + dy;
        if (!inBounds(nx, ny) || terrainAt(s, nx, ny).blocks || unitAt(s, nx, ny)) { hurt(s, target, 3, events, 'slam'); break; }
        target.x = nx; target.y = ny; events.push({ type: 'shove', unit: target });
      } break; }
    case 'chain': {
      let from = u; const hitSet = new Set();
      for (let i = 0; i < 3; i++) {
        const cands = alive(s, 'foe').filter(t => !hitSet.has(t.uid) && dist(from, t) <= (i === 0 ? ab.range : 2))
          .sort((a, b) => dist(from, a) - dist(from, b));
        if (!cands.length) break;
        const t = cands[0]; hitSet.add(t.uid);
        hurt(s, t, Math.max(1, ab.power + Math.floor(u.atk / 3) - t.def), events, u);
        from = t;
      } break; }
    case 'blink': u.x = tx; u.y = ty; u.moved = true; events.push({ type: 'blink', unit: u }); break;
    case 'summon': {
      const def = { ...SUMMONS[ab.summon], summoned: true };
      const nu = makeUnit('hero', def, tx, ty);
      nu.acted = true; s.units.push(nu);
      events.push({ type: 'summon', unit: nu }); break; }
  }
  if (ab.cd > 0) u.cds[ab.id] = Math.max(1, ab.cd - s.cdFast);
  u.acted = true;
  checkEnd(s);
  return events;
}

export function usePotion(s, u) {
  const n = Math.min(14, u.maxHp - u.hp);
  u.hp += n; u.acted = true;
  return [{ type: 'heal', unit: u, amount: n }];
}

// ---- Enemy AI -------------------------------------------------------------
// Intent = what the foe plans to do next phase, shown as an icon bubble so the
// player can read the board (Into-the-Breach style telegraphing).
export function planIntents(s) {
  for (const f of alive(s, 'foe')) {
    const heroes = alive(s, 'hero');
    if (!heroes.length) { f.intent = null; continue; }
    const nearest = heroes.sort((a, b) => dist(f, a) - dist(f, b))[0];
    if (f.special === 'mend' && alive(s, 'foe').some(t => t.hp < t.maxHp * 0.6)) f.intent = { icon: '✚', label: 'mend ally' };
    else if (f.special === 'summon' && s.turn % 2 === 0) f.intent = { icon: '♞', label: 'summon husk' };
    else if (f.boss && s.turn % 3 === 0) f.intent = { icon: '⚠', label: 'SLAM — leave the red!' };
    else f.intent = { icon: '⚔', label: 'attack ' + nearest.name, target: nearest.uid };
  }
}

export function foeTurn(s, f) {
  const events = [];
  if (f.hp <= 0) return events;
  const heroes = alive(s, 'hero');
  if (!heroes.length) return events;
  // Boss slam: telegraphed the turn before, resolves now on the marked plus.
  if (s.telegraph && s.telegraph.uid === f.uid) {
    events.push({ type: 'slam', unit: f, x: s.telegraph.x, y: s.telegraph.y });
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const t = unitAt(s, s.telegraph.x + dx, s.telegraph.y + dy);
      if (t && t.side === 'hero') hurt(s, t, Math.max(1, f.atk + 4 - t.def), events, f);
    }
    s.telegraph = null;
    f.acted = true;
    return events;
  }
  if (f.special === 'mend') {
    const hurtAlly = alive(s, 'foe').filter(t => t !== f && t.hp < t.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurtAlly && dist(f, hurtAlly) <= 3) {
      hurtAlly.hp = Math.min(hurtAlly.maxHp, hurtAlly.hp + 10);
      events.push({ type: 'heal', unit: hurtAlly, amount: 10 });
      f.acted = true; return events;
    }
  }
  if (f.special === 'summon' && s.turn % 2 === 0 && alive(s, 'foe').length < 10) {
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [f.x + dx, f.y + dy])
      .find(([x, y]) => inBounds(x, y) && !terrainAt(s, x, y).blocks && !unitAt(s, x, y));
    if (spot) {
      const nu = makeUnit('foe', { ...FOES.husk, id: 'husk' }, spot[0], spot[1]);
      s.units.push(nu); events.push({ type: 'summon', unit: nu });
      f.acted = true; return events;
    }
  }
  // Move toward the best target: prefer heroes we can hit, then weakest in reach.
  const reach = reachable(s, f);
  let best = null;
  for (const [, tile] of reach) {
    if (tile.occupied) continue;
    for (const h of heroes) {
      const d = Math.abs(tile.x - h.x) + Math.abs(tile.y - h.y);
      if (d >= f.range[0] && d <= f.range[1]) {
        const score = (h.hp <= f.atk ? 100 : 0) + (40 - h.hp) - tile.cost;
        if (!best || score > best.score) best = { tile, target: h, score };
      }
    }
  }
  if (best) {
    const path = pathTo(reach, best.tile.x, best.tile.y);
    f.x = best.tile.x; f.y = best.tile.y;
    if (path.length > 1) events.push({ type: 'move', unit: f, path });
    events.push(...basicAttack(s, f, best.target));
    return events;
  }
  // No attack available: advance toward nearest hero (or mark a slam).
  const nearest = heroes.sort((a, b) => dist(f, a) - dist(f, b))[0];
  let dest = { x: f.x, y: f.y }, bestScore = dist(f, nearest) * 10;
  for (const [, tile] of reach) {
    if (tile.occupied) continue;
    const d = Math.abs(tile.x - nearest.x) + Math.abs(tile.y - nearest.y);
    const score = d * 10 + tile.cost;
    if (score < bestScore) { bestScore = score; dest = tile; }
  }
  const path = pathTo(reach, dest.x, dest.y);
  f.x = dest.x; f.y = dest.y;
  if (path && path.length > 1) events.push({ type: 'move', unit: f, path });
  if (f.boss && s.turn % 3 === 2) {
    s.telegraph = { uid: f.uid, x: nearest.x, y: nearest.y };
    events.push({ type: 'telegraph', unit: f, x: nearest.x, y: nearest.y });
  }
  f.acted = true;
  return events;
}

export function endPlayerPhase(s) {
  const events = [];
  s.phase = 'foe';
  const foes = alive(s, 'foe').sort((a, b) => b.speed - a.speed);
  for (const f of foes) {
    if (s.over) break;
    events.push(...foeTurn(s, f));
    checkEnd(s);
  }
  events.push(...finishTurn(s));
  return events;
}

// Status ticks and cooldowns at the top of the new turn (also called by the UI
// after it animates each foe turn separately).
export function finishTurn(s) {
  const events = [];
  s.turn++;
  for (const u of alive(s)) {
    if (u.statuses.poison) { hurt(s, u, 3, events, 'poison'); u.statuses.poison--; if (!u.statuses.poison) delete u.statuses.poison; }
    for (const k of ['slow', 'root', 'swift']) if (u.statuses[k]) { u.statuses[k]--; if (!u.statuses[k]) delete u.statuses[k]; }
    if (u.buffTurns > 0) { u.buffTurns--; if (!u.buffTurns) u.buffAtk = 0; }
    for (const k in u.cds) if (u.cds[k] > 0) u.cds[k]--;
    u.acted = false; u.moved = false;
    if (u.statuses.slow) u.move = Math.max(1, u.move); // slow applied in reachable via status check below
  }
  s.phase = 'player';
  planIntents(s);
  checkEnd(s);
  return events;
}

export function checkEnd(s) {
  if (s.over) return s.over;
  const heroes = alive(s, 'hero'), foes = alive(s, 'foe');
  if (!heroes.length) s.over = 'defeat';
  else if (s.ch.objective === 'boss' && !foes.some(f => f.boss)) s.over = 'victory';
  else if (!foes.length) s.over = 'victory'; // routing the Armada wins any objective
  else if (s.ch.objective === 'reach' && s.beacon && heroes.some(h => h.x === s.beacon.x && h.y === s.beacon.y)) s.over = 'victory';
  else if (s.ch.objective === 'survive' && s.turn > (s.ch.turns || 5)) s.over = 'victory';
  return s.over;
}
