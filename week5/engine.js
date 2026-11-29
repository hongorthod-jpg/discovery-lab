/* 팀에 포함된 능력과 공개된 열림/안 열림만으로 추론한다. */
const Week5Engine = (data => {
  'use strict';
  const { monsters, abilities } = data;
  const order = Object.keys(abilities);

  function validTeam(roster, team) {
    return Array.isArray(team) && team.length === 2 && team[0] !== team[1] && team.every(id => roster.includes(id));
  }
  function teamAbilities(team) {
    if (!validTeam(Object.keys(monsters), team)) throw new Error('팀에는 서로 다른 몬스터 두 마리가 필요합니다.');
    return order.filter(a => team.some(id => monsters[id].abilities.includes(a)));
  }
  function sameTeam(a, b) { return a.length === b.length && a.every(id => b.includes(id)); }
  function allTeams(mission) {
    return mission.monsters.flatMap((first, i) => mission.monsters.slice(i + 1).map(second => [first, second]));
  }
  function visited(records, team) { return records.some(row => sameTeam(row.team, team)); }
  function unvisited(mission, records) { return allTeams(mission).filter(team => !visited(records, team)); }
  function candidates(mission, records) {
    let possible = mission.abilities.slice();
    for (const row of records) {
      if (!validTeam(mission.monsters, row.team) || typeof row.open !== 'boolean') throw new Error('잘못된 원정 기록입니다.');
      const union = teamAbilities(row.team);
      possible = possible.filter(a => union.includes(a) === row.open);
    }
    if (!possible.length) throw new Error('모든 능력과 모순되는 원정 기록입니다.');
    return possible;
  }
  function split(mission, records, team) {
    const union = teamAbilities(team), possible = candidates(mission, records);
    const inside = possible.filter(a => union.includes(a)).length;
    return { inside, outside: possible.length - inside };
  }
  function isInformative(mission, records, team) {
    const {inside, outside} = split(mission, records, team);
    return inside > 0 && outside > 0;
  }
  function isDecisive(mission, records, team) {
    const {inside, outside} = split(mission, records, team);
    return inside === 1 && outside === 1;
  }
  function adaptiveResult(mission, records, team) {
    const {inside, outside} = split(mission, records, team);
    return inside > outside;
  }
  function judge(mission, records, ability) {
    const possible = candidates(mission, records);
    if (!mission.abilities.includes(ability)) throw new Error('이 미션에 없는 능력입니다.');
    const row = records.findIndex(r => teamAbilities(r.team).includes(ability) !== r.open);
    const outcome = row >= 0 ? 'conflict' : possible.length === 1 ? 'success' : 'insufficient';
    return { outcome, count: possible.length, row };
  }
  function recommend(mission, records) {
    let best = null, gap = Infinity;
    for (const team of unvisited(mission, records)) {
      const {inside, outside} = split(mission, records, team);
      const distance = Math.abs(inside - outside);
      if (distance < gap) { best = team; gap = distance; }
    }
    return best;
  }
  return { validTeam, teamAbilities, allTeams, sameTeam, visited, unvisited, candidates, split, isInformative,
    isDecisive, adaptiveResult, judge, recommend };
})(typeof module === 'undefined' ? Week5Data : require('./missions.js'));
if (typeof module !== 'undefined') module.exports = Week5Engine;
