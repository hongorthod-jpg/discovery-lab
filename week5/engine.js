/* 공개된 몬스터 능력과 관측 기록으로만 추론한다. */
const Week5Engine = (data => {
  'use strict';
  const { monsters } = data;
  const has = (monster, ability) => monsters[monster].abilities.includes(ability);
  const pattern = (plan, ability) => plan.map(monster => has(monster, ability));
  function candidates(mission, records) {
    const remaining = mission.abilities.filter(a => records.every(r => has(r.monster, a) === r.open));
    if (!remaining.length) throw new Error('모든 능력과 모순되는 원정 기록입니다.');
    return remaining;
  }
  function planIsSufficient(mission, records, plan) {
    const possible = candidates(mission, records);
    return new Set(possible.map(a => pattern(plan, a).join(','))).size === possible.length;
  }
  function judge(mission, records, ability) {
    const possible = candidates(mission, records);
    const row = records.findIndex(r => has(r.monster, ability) !== r.open);
    return { outcome: row >= 0 ? 'conflict' : possible.length === 1 && possible[0] === ability ? 'success' : 'insufficient',
      count: possible.length, row };
  }
  function unvisited(mission, records) {
    return mission.monsters.filter(id => !records.some(r => r.monster === id));
  }
  function recommend(mission, records) {
    const possible = candidates(mission, records);
    let best = null, gap = Infinity;
    for (const id of unvisited(mission, records)) {
      const open = possible.filter(a => has(id, a)).length;
      const difference = Math.abs(possible.length - 2 * open);
      if (difference < gap) { best = id; gap = difference; }
    }
    return best;
  }
  return { pattern, candidates, planIsSufficient, judge, unvisited, recommend };
})(typeof module === 'undefined' ? Week5Data : require('./missions.js'));
if (typeof module !== 'undefined') module.exports = Week5Engine;
