// Stormhaven verification harness: counts, every ability, every map, full
// simulated battles (greedy player vs the real enemy AI) to a conclusion.
import { HEROES, FOES, TERRAIN, CHAPTERS, BOONS, SUMMONS } from '../game/src/data.js';
import * as E from '../game/src/engine.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.error('FAIL:', msg); } };

// ---- counted scope ----
ok(HEROES.length === 8, '8 hero classes');
ok(HEROES.every(h => h.abilities.length === 3), '3 abilities each');
ok(HEROES.reduce((n, h) => n + h.abilities.length, 0) === 24, '24 abilities');
ok(Object.keys(FOES).length === 12, '12 foe types');
ok(Object.values(FOES).filter(f => f.boss).length === 3, '3 bosses');
ok(Object.keys(TERRAIN).length === 10, '10 terrain rules');
ok(CHAPTERS.length === 9, '9 chapters');
ok(BOONS.length === 9, '9 boons');
ok(new Set(CHAPTERS.map(c => c.objective)).size === 4, '4 objective types');
for (const ch of CHAPTERS) {
  ok(ch.map.length === 7 && ch.map.every(r => r.length === 10), ch.title + ' map is 10x7');
  ok(ch.foes.every(f => FOES[f]), ch.title + ' foes exist');
  for (const row of ch.map) for (const c of row) ok(c === 'H' || TERRAIN[c], ch.title + ' terrain ' + c);
}

// ---- every ability exercised on a real battle ----
const deployed = HEROES.slice(0, 6).map(h => h.id);
for (const hero of HEROES) {
  const s = E.createBattle(0, [hero.id, ...deployed.filter(id => id !== hero.id)].slice(0, 6), {}, 42);
  const u = s.units.find(x => x.id === hero.id);
  const foe = E.alive(s, 'foe')[0];
  const ally = E.alive(s, 'hero').find(x => x !== u);
  for (const ab of hero.abilities) {
    // Stage: hero mid-board, foe and ally adjacent, clear the neighbourhood.
    u.x = 4; u.y = 3; u.hp = u.maxHp; u.cds = {}; u.acted = false;
    foe.x = 5; foe.y = 3; foe.hp = foe.maxHp;
    ally.x = 4; ally.y = 4; ally.hp = Math.max(1, ally.maxHp - 8);
    for (const other of s.units) {
      if (other !== u && other !== foe && other !== ally && Math.abs(other.x - 4) + Math.abs(other.y - 3) <= 2) { other.x = 0; other.y = 0; }
    }
    const targets = E.abilityTargets(s, u, ab);
    ok(targets.length > 0, `${hero.name} ${ab.name} has legal targets`);
    const t = targets.find(tg => tg.unit === foe) || targets.find(tg => tg.unit === ally) || targets[0];
    const ev = E.useAbility(s, u, ab, t.x, t.y);
    ok(Array.isArray(ev) && ev.length > 0, `${hero.name} ${ab.name} resolves`);
    if (ab.kind === 'summon') ok(s.units.some(x => x.id === ab.summon && x.hp > 0), ab.name + ' summons ' + ab.summon);
    if (ab.kind === 'heal') ok(ev.some(e => e.type === 'heal'), ab.name + ' heals');
    if (ab.kind === 'blink') ok(u.x === t.x && u.y === t.y, ab.name + ' moves hero');
  }
}

// ---- forecast, movement, terrain ----
{
  const s = E.createBattle(0, deployed, {}, 7);
  const hero = E.alive(s, 'hero')[0], foe = E.alive(s, 'foe')[0];
  const f = E.forecast(s, hero, foe);
  ok(f.dmg >= 1 && f.hit >= 35 && f.hit <= 100, 'forecast sane');
  ok(E.reachable(s, hero).size > 5, 'hero has movement options');
  const reach = E.reachable(s, hero);
  for (const [, tile] of reach) ok(!E.terrainAt(s, tile.x, tile.y).blocks, 'no moving into blocked terrain');
}

// ---- boss telegraph resolves ----
{
  const s = E.createBattle(5, deployed, {}, 9); // Vesskar
  const boss = s.units.find(u => u.boss);
  ok(boss && boss.id === 'vesskar', 'leviathan present');
  const hero = E.alive(s, 'hero')[0];
  hero.x = 5; hero.y = 4; const hpBefore = hero.hp;
  s.telegraph = { uid: boss.uid, x: 5, y: 4 };
  const ev = E.foeTurn(s, boss);
  ok(ev.some(e => e.type === 'slam'), 'telegraph slam resolves');
  ok(hero.hp < hpBefore, 'slam damages hero who stayed');
  ok(s.telegraph === null, 'telegraph cleared');
}

// ---- full simulated battles: greedy player vs real AI, every chapter ----
function simulate(chIdx, seed) {
  const s = E.createBattle(chIdx, deployed, { atk: 2, hp: 6 }, seed);
  let guard = 0;
  while (!s.over && guard++ < 60) {
    for (const h of E.alive(s, 'hero')) {
      if (s.over || h.hp <= 0) continue;
      // use a ready damage ability if a foe is in range
      let acted = false;
      for (const ab of h.abilities) {
        if ((h.cds[ab.id] || 0) > 0) continue;
        if (['strike', 'hex', 'blast', 'chain', 'shove'].includes(ab.kind)) {
          const tg = E.abilityTargets(s, h, ab).find(t => t.unit && t.unit.side === 'foe')
            || (ab.kind === 'blast' ? E.abilityTargets(s, h, ab).find(t => E.unitAt(s, t.x, t.y)?.side === 'foe') : null);
          if (tg) { E.useAbility(s, h, ab, tg.x, tg.y); acted = true; break; }
        }
        if (ab.kind === 'heal') {
          const hurt = E.alive(s, 'hero').find(x => x.hp < x.maxHp * 0.55 && E.dist(h, x) <= ab.range);
          if (hurt) { E.useAbility(s, h, ab, hurt.x, hurt.y); acted = true; break; }
        }
        if (ab.kind === 'summon' && s.turn === 1) {
          const tg = E.abilityTargets(s, h, ab)[0];
          if (tg) { E.useAbility(s, h, ab, tg.x, tg.y); acted = true; break; }
        }
      }
      if (acted) continue;
      // move toward nearest foe / beacon, then strike if possible
      const foes = E.alive(s, 'foe');
      if (!foes.length) break;
      const goal = s.beacon && s.turn > 3 ? s.beacon : foes.sort((a, b) => E.dist(h, a) - E.dist(h, b))[0];
      const reach = E.reachable(s, h);
      let best = null, bestScore = 1e9;
      for (const [, tile] of reach) {
        if (tile.occupied) continue;
        const d = Math.abs(tile.x - goal.x) + Math.abs(tile.y - goal.y);
        const canHit = foes.some(f => { const dd = Math.abs(tile.x - f.x) + Math.abs(tile.y - f.y); return dd >= h.range[0] && dd <= h.range[1]; });
        const score = d * 10 - (canHit ? 50 : 0) + tile.cost;
        if (score < bestScore) { bestScore = score; best = tile; }
      }
      if (best && (best.x !== h.x || best.y !== h.y)) E.moveUnit(s, h, best.x, best.y);
      if (s.over) break;
      const target = E.targetsInRange(s, h, h.range[0], h.range[1], 'foe').sort((a, b) => a.hp - b.hp)[0];
      if (target) E.basicAttack(s, h, target);
      else h.acted = true;
    }
    if (s.over) break;
    E.endPlayerPhase(s);
  }
  return s;
}
for (let i = 0; i < CHAPTERS.length; i++) {
  const s = simulate(i, 100 + i);
  ok(s.over === 'victory' || s.over === 'defeat', `chapter ${i + 1} ${CHAPTERS[i].title} concludes (${s.over}, turn ${s.turn}, kills ${s.kills}, falls ${s.falls})`);
  console.log(`  ch${i + 1} ${CHAPTERS[i].title}: ${s.over} in ${s.turn} turns, kills ${s.kills}, falls ${s.falls}`);
}

console.log(`\nharness: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
