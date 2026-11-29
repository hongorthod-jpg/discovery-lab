// node tests/week5.js · 실제 아이의 기록 없이 두 마리 원정의 모든 조합과 진행 경로를 검사한다.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const D = require('../week5/missions.js');
const E = require('../week5/engine.js');
const S = require('../week5/session.js');

const abilities = ['swim', 'light', 'strong', 'fly', 'fire'];
const babies = ['pond', 'glint', 'pebble', 'ember'];
const explorers = ['aqua', 'wing', 'magma', 'neon', 'phoenix', 'crystal'];
// 엔진의 union, 후보, 결과 생성 함수를 사용하지 않는 독립 기준표.
const roster = {
  pond: ['swim'], glint: ['light'], pebble: ['strong'], ember: ['fire'],
  aqua: ['swim', 'strong'], wing: ['fly', 'light'], magma: ['fire', 'strong'],
  neon: ['swim', 'light'], phoenix: ['fire', 'fly'], crystal: ['strong', 'light']
};
function pairs(items) {
  return items.flatMap((left, i) => items.slice(i + 1).map(right => [left, right]));
}
function signature(team) { return team.slice().sort().join('/'); }
function union(team) { return abilities.filter(a => team.some(monster => roster[monster].includes(a))); }
function compatible(initial, records) {
  return initial.filter(a => records.every(row => union(row.team).includes(a) === row.open));
}
function outcome(remaining, team) {
  const group = union(team);
  const inside = remaining.filter(a => group.includes(a));
  const outside = remaining.filter(a => !group.includes(a));
  return { inside, outside, open: inside.length > outside.length };
}
function observe(mission, records, team) {
  const before = compatible(mission.abilities, records);
  const split = outcome(before, team);
  assert.deepEqual(E.split(mission, records, team), { inside: split.inside.length, outside: split.outside.length });
  assert.equal(E.adaptiveResult(mission, records, team), split.open);
  const next = [...records, { team, open: split.open }];
  const after = compatible(mission.abilities, next);
  assert(after.length >= 1);
  assert.deepEqual(E.candidates(mission, next), after);
  return { before, after, records: next };
}
function range(first, last) {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

test('아기와 원정대의 능력표, 두 마리 팀의 순서와 중복, 능력의 합집합', () => {
  assert.equal(D.missions.length, 6);
  for (const [monster, expected] of Object.entries(roster)) {
    assert.deepEqual([...D.monsters[monster].abilities].sort(), expected.slice().sort());
  }
  for (const [m, members] of [[D.missions[0], babies], [D.missions[1], explorers]]) {
    assert.deepEqual(m.monsters, members);
    const expectedTeams = pairs(members);
    const received = E.allTeams(m);
    assert.deepEqual(received.map(signature).sort(), expectedTeams.map(signature).sort());
    for (const team of expectedTeams) {
      assert.deepEqual(E.teamAbilities(team), union(team));
      assert.deepEqual(E.teamAbilities([...team].reverse()), union(team));
    }
  }
  const adult = pairs(explorers);
  assert.equal(adult.filter(team => union(team).length === 3).length, 9);
  assert.equal(adult.filter(team => union(team).length === 4).length, 6);
});

test('첫 원정에서 두 번 만에 해결되는 24개 순서에서는 문이 모두 닫히고 답 몬스터를 한 번도 보내지 않는다', () => {
  const mission = D.missions[0], teams = pairs(babies);
  assert.deepEqual(new Set(mission.abilities), new Set(babies.flatMap(id => roster[id])));
  let solved = 0, explored = 0;
  for (const first of teams) {
    const dayOne = observe(mission, [], first);
    assert.equal(dayOne.records[0].open, false);
    assert.equal(dayOne.after.length, 2);
    for (const second of teams) {
      if (signature(first) === signature(second)) continue;
      explored++;
      const dayTwo = observe(mission, dayOne.records, second);
      if (dayTwo.after.length > 1) continue;
      solved++;
      assert(dayTwo.records.every(row => !row.open));
      assert(!union([...first, ...second]).includes(dayTwo.after[0]));
      assert.equal(E.judge(mission, dayTwo.records, dayTwo.after[0]).outcome, 'success');
    }
  }
  assert.deepEqual([explored, solved], [30, 24]);
});

test('성체 팀을 중복 없이 무작위로 보낼 때 3·4·5번 안에 확정될 정확한 확률을 전수 계산한다', () => {
  const teams = pairs(explorers), covered = teams.map(union);
  const visits = new Array(6).fill(0), solved = new Array(6).fill(0);
  const mission = D.missions[1], records = [];
  // 서로 다른 팀을 순서 있게 고르는 경로는 모두 같은 확률이다. 확정된 경로도 분모에 끝까지 포함한다.
  function walk(remaining, used, depth) {
    visits[depth]++;
    if (remaining.length === 1) solved[depth]++;
    if (depth === 5) return;
    covered.forEach((group, i) => {
      if (used & (1 << i)) return;
      const inside = remaining.filter(a => group.includes(a)), outside = remaining.filter(a => !group.includes(a));
      const team = teams[i], open = E.adaptiveResult(mission, records, team);
      assert.equal(open, inside.length > outside.length);
      records.push({team, open});
      walk(open ? inside : outside, used | (1 << i), depth + 1);
      records.pop();
    });
  }
  walk(abilities, 0, 0);
  assert.deepEqual(visits.slice(3), [2730, 32760, 360360]);
  assert.deepEqual(solved.slice(3), [912, 22376, 314636]);
  assert.equal(solved[3] * 455, visits[3] * 152);
  assert.equal(solved[4] * 4095, visits[4] * 2797);
  assert.equal(solved[5] * 12870, visits[5] * 11237);
});

test('고정 시드로 만든 1,000개 원정 경로에서 남은 능력 하나가 지금까지의 모든 결과를 설명한다', () => {
  let seed = 20261129;
  function nextInt(limit) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 0x100000000) * limit);
  }
  for (let n = 0; n < 1000; n++) {
    const m = D.missions[n % 2], options = pairs(m.monsters);
    const length = 1 + nextInt(options.length);
    let rows = [], left = m.abilities;
    for (let i = 0; i < length || left.length > 1; i++) {
      assert(options.length);
      const [team] = options.splice(nextInt(options.length), 1);
      const observed = observe(m, rows, team);
      assert(observed.after.every(a => observed.before.includes(a)));
      rows = observed.records;
      left = observed.after;
    }
    const answers = E.candidates(m, rows);
    assert.equal(answers.length, 1);
    assert(rows.every(r => union(r.team).includes(answers[0]) === r.open));
  }
});

test('공개 기록이 같은 모든 경우에 후보·제출·다음 팀의 구별력을 몬스터 표로 대조한다', () => {
  const m = { monsters: explorers, abilities,
    get answer() { throw new Error('비공개 능력 접근'); },
    get truth() { throw new Error('비공개 능력 접근'); } };
  const teams = pairs(explorers);
  for (const assumed of abilities) {
    for (const chosen of [[], ...teams.map(t => [t]), ...pairs(teams)]) {
      const records = chosen.map(team => ({ team, open: union(team).includes(assumed) }));
      const possible = compatible(abilities, records);
      assert.deepEqual(E.candidates(m, records), possible);
      assert.deepEqual(E.candidates(m, [...records].reverse()), possible);
      for (const choice of abilities) {
        const judgment = E.judge(m, records, choice);
        assert.equal(judgment.count, possible.length);
        if (!possible.includes(choice)) {
          assert.equal(judgment.outcome, 'conflict');
          const row = records[judgment.row];
          assert(row && union(row.team).includes(choice) !== row.open);
        } else {
          assert.equal(judgment.outcome, possible.length === 1 ? 'success' : 'insufficient');
        }
      }
      if (possible.length < 2) continue;
      for (const next of teams) {
        const { inside, outside } = outcome(possible, next);
        assert.equal(E.isInformative(m, records, next), inside.length > 0 && outside.length > 0);
        assert.equal(E.isDecisive(m, records, next), inside.length === 1 && outside.length === 1);
      }
      const fresh = teams.filter(team => !chosen.some(old => signature(old) === signature(team)));
      const gaps = fresh.map(team => {
        const { inside, outside } = outcome(possible, team);
        return Math.abs(inside.length - outside.length);
      });
      assert.deepEqual(E.recommend(m, records), fresh[gaps.indexOf(Math.min(...gaps))]);
    }
  }
});

const journalSpecs = [
  { author: 'leafy', teams: [['aqua', 'neon'], ['wing', 'crystal']], opens: [false, false],
    candidates: [['fly', 'fire'], ['fire']] },
  { author: 'grubak', teams: [['neon', 'crystal'], ['wing', 'phoenix']], opens: [true, true],
    candidates: [['swim', 'light', 'strong'], ['light']] },
  { author: 'octo', teams: [['magma', 'phoenix'], ['aqua', 'neon'], ['neon', 'crystal'], ['aqua', 'wing']],
    opens: [true, false, false, true], candidates: [['strong', 'fly', 'fire'], ['fly', 'fire'], ['fly', 'fire'], ['fly']] },
  { author: 'kris', teams: [['aqua', 'wing']], opens: [false], candidates: [['fire']] }
];
const caseSpecs = [
  { teams: [['aqua', 'crystal']], opens: [false], left: ['fly', 'fire'], answer: 'fly',
    decisive: [['aqua', 'wing'], ['aqua', 'magma'], ['wing', 'neon'], ['wing', 'crystal'], ['magma', 'neon'], ['magma', 'crystal']] },
  { teams: [['neon', 'crystal'], ['phoenix', 'magma']], opens: [true, false], left: ['swim', 'light'], answer: 'swim',
    decisive: [['aqua', 'magma'], ['aqua', 'phoenix'], ['wing', 'magma'], ['wing', 'phoenix'], ['wing', 'crystal'], ['magma', 'crystal'], ['phoenix', 'crystal']] }
];
const proposalSpecs = [
  { team: ['magma', 'crystal'], author: 'grubak', yes: false, open: true },
  { team: ['aqua', 'neon'], author: 'leafy', yes: true, open: true },
  { team: ['phoenix', 'wing'], author: 'kris', yes: true, open: false },
  { team: ['aqua', 'magma'], author: 'octo', yes: false, open: true }
];
function checkRows(actual, teams, opens) {
  assert.deepEqual(actual.map(r => signature(r.team)), teams.map(signature));
  assert.deepEqual(actual.map(r => r.open), opens);
}

test('합집합이 같은 팀 묶음은 정확히 두 개이며 후보가 없는 모순은 데이터 오류다', () => {
  const groupByAbilities = new Map();
  for (const team of E.allTeams(D.missions[1])) {
    const key = E.teamAbilities(team).join('/');
    const members = groupByAbilities.get(key) || [];
    members.push(signature(team));
    groupByAbilities.set(key, members);
  }
  const repeated = Object.fromEntries([...groupByAbilities].filter(([, members]) => members.length > 1)
    .map(([key, members]) => [key, members.sort()]));
  assert.deepEqual(repeated, {
    'swim/light/strong': [['aqua', 'neon'], ['aqua', 'crystal'], ['neon', 'crystal']].map(signature).sort(),
    'light/strong/fly/fire': [['wing', 'magma'], ['phoenix', 'crystal']].map(signature).sort()
  });
  const impossible = [{ team: ['aqua', 'neon'], open: true }, { team: ['neon', 'crystal'], open: false }];
  assert.throws(() => E.candidates(D.missions[1], impossible));
});

test('비공개 설정이 없는 별도 엔진에서도 후보, 원정 결과, 팀 추천과 제출을 판정한다', () => {
  const { readFileSync } = require('node:fs');
  const { runInNewContext } = require('node:vm');
  const source = readFileSync(require.resolve('../week5/engine.js'), 'utf8');
  const publicData = { abilities: D.abilities, monsters: D.monsters,
    get settings() { throw new Error('비공개 설정 접근'); } };
  const engine = runInNewContext(source + '\nWeek5Engine', { Week5Data: publicData });
  const m = { abilities, monsters: explorers };
  const rows = [{ team: ['wing', 'neon'], open: false }];
  assert.deepEqual([...engine.candidates(m, rows)], ['strong', 'fire']);
  assert.equal(engine.isDecisive(m, rows, ['aqua', 'neon']), true);
  assert.equal(engine.adaptiveResult(m, rows, ['aqua', 'neon']), false);
  assert.equal(engine.judge(m, rows, 'fire').outcome, 'insufficient');
  assert(engine.recommend(m, rows));
});

test('탐험 몬스터의 두 동굴은 어떤 두 팀으로도 못 풀고 세 번이면 확정하는 실제 경로가 있다', () => {
  for (const m of [D.missions[1], D.missions[5]]) {
    assert.deepEqual(m.monsters, explorers);
    const teams = pairs(explorers);
    for (const a of teams) {
      const first = observe(m, [], a);
      for (const b of teams) {
        if (signature(a) !== signature(b)) assert(observe(m, first.records, b).after.length >= 2);
      }
    }
    let records = [];
    const witness = [['aqua', 'magma'], ['aqua', 'wing'], ['wing', 'magma']];
    for (const team of witness) records = observe(m, records, team).records;
    assert.deepEqual(E.candidates(m, records), ['swim']);
  }
});

test('원정 일지 4권의 회차별 후보와 결론 시점, 대장이 말하는 회차가 모두 알맞다', () => {
  const m = D.missions[2];
  assert.deepEqual(D.journals.map(j => j.id), [1, 2, 3, 4]);
  for (const [index, j] of D.journals.entries()) {
    const spec = journalSpecs[index];
    assert.equal(j.author, spec.author);
    checkRows(j.records, spec.teams, spec.opens);
    spec.candidates.forEach((expected, i) => {
      const rows = j.records.slice(0, i + 1);
      assert.deepEqual(E.candidates(m, rows), expected);
      assert.equal(expected.length === 1, i === j.records.length - 1);
    });
  }
  assert(journalSpecs[0].teams.every(team => !union(team).includes('fire')));
  assert.deepEqual(union(journalSpecs[2].teams[1]), union(journalSpecs[2].teams[2]));
  assert.deepEqual(D.journals.map(j => j.records.map((r, i) => r.quote ? i + 1 : 0).filter(Boolean)), [[], [1], [3], [1]]);
});

test('마지막 두 가능성은 각각 6/14팀과 7/13팀이 결정적이다. 그 외 팀은 두 고정 답 모두 같은 결과다', () => {
  const m = D.missions[3];
  assert.deepEqual(D.cases.map(c => c.id), [1, 2]);
  for (const [i, c] of D.cases.entries()) {
    const spec = caseSpecs[i];
    checkRows(c.initial, spec.teams, spec.opens);
    assert.equal(D.settings.caseAnswers[c.id], spec.answer);
    assert.deepEqual(E.candidates(m, c.initial), spec.left);
    const seen = c.initial.map(r => signature(r.team));
    const available = E.allTeams(m).filter(t => !seen.includes(signature(t)));
    assert.equal(available.length, i === 0 ? 14 : 13);
    const decisive = available.filter(team => E.isDecisive(m, c.initial, team));
    assert.deepEqual(decisive.map(signature).sort(), spec.decisive.map(signature).sort());
    for (const team of available) {
      const open = union(team).includes(spec.answer);
      const after = E.candidates(m, [...c.initial, { team, open }]);
      const informative = E.isInformative(m, c.initial, team);
      const inside = spec.left.filter(a => union(team).includes(a)).length;
      assert.deepEqual(E.split(m, c.initial, team), { inside, outside: 2 - inside });
      assert.equal(informative, inside === 1);
      assert.deepEqual(after, informative ? [spec.answer] : spec.left);
      if (!informative) assert.equal(open, E.adaptiveResult(m, c.initial, team));
    }
  }
});

test('원정 검토관의 네 제안은 말투와 무관하게 두 남은 능력을 구별하는지로 도장과 시연을 정한다', () => {
  const m = D.missions[4], rows = [{ team: ['wing', 'neon'], open: false }];
  assert.deepEqual(E.candidates(m, rows), ['strong', 'fire']);
  assert.deepEqual(D.proposals.map(p => p.id), [1, 2, 3, 4]);
  assert.equal(D.settings.demoAbility, 'strong');
  D.proposals.forEach((p, i) => {
    const spec = proposalSpecs[i];
    assert.equal(signature(p.team), signature(spec.team));
    assert.equal(p.author, spec.author);
    assert.equal(Boolean(p.prediction), i === 1);
    assert.equal(E.isDecisive(m, rows, p.team), spec.yes);
    assert.equal(E.isInformative(m, rows, p.team), spec.yes);
    assert.equal(union(p.team).includes(D.settings.demoAbility), spec.open);
    assert.deepEqual(E.candidates(m, [...rows, { team: p.team, open: spec.open }]), spec.yes ? ['strong'] : ['strong', 'fire']);
    assert.match(p.quote, [/완벽/, /확실/, /될까/, /틀림없어/][i]);
  });
  const team = D.proposals[1].team;
  assert.deepEqual(E.candidates(m, [...rows, { team, open: true }]), ['strong']);
  assert.deepEqual(E.candidates(m, [...rows, { team, open: false }]), ['fire']);
});

const restore = value => JSON.parse(JSON.stringify(value));
const currentMission = run => D.missions[run.logs.length - 1];
function sendTeam(run, team, at) {
  for (const monster of team) S.select(run, monster);
  const event = S.depart(run, at);
  assert(event, '두 마리가 출발해야 합니다.');
  assert.equal(signature(event.team), signature(team));
  return event;
}
function guess(run, ability, at) {
  S.openGuess(run, at);
  return S.submit(run, ability, at + 1);
}
function until(run, ready, strategy = 'best') {
  for (let step = 0; step < 150; step++) {
    if (ready(run)) return;
    const m = currentMission(run), item = S.entry(run), at = run.startedAt + (step + 1) * 1000;
    if (item.phase === 'success') {
      S.next(run, at);
    } else if (m.kind === 'journal') {
      const left = compatible(m.abilities, item.records);
      if (left.length > 1) S.unknown(run, at);
      else guess(run, left[0], at);
    } else if (m.kind === 'review') {
      if (item.phase === 'prediction') {
        S.predict(run, 'open', 'strong'); S.predict(run, 'closed', 'fire'); S.checkPrediction(run, at);
      } else {
        const expected = proposalSpecs[item.id - 1];
        S.stamp(run, expected.yes ? 'yes' : 'no', at);
      }
    } else {
      const left = compatible(m.abilities, item.records);
      const seen = item.records.map(row => signature(row.team));
      const available = pairs(m.monsters).filter(team => !seen.includes(signature(team)));
      if (left.length === 1 && (strategy !== 'all' || !available.length)) {
        guess(run, left[0], at);
      } else {
        if (item.phase === 'decision') S.another(run, at);
        const team = strategy === 'all' ? available[0] : E.recommend(m, item.records);
        assert(team);
        sendTeam(run, team, at + 1);
      }
    }
  }
  assert.fail('원정 진행이 끝나지 않았습니다.');
}
function startMission(id) {
  const run = S.newRun(undefined, 1000);
  until(run, r => currentMission(r).id === id);
  return run;
}

test('빈 팀·한 마리·세 마리·중복 팀을 차단하고 세 번째 선택은 첫 몬스터를 교체한다', () => {
  let run = S.newRun(undefined, 1000);
  assert.equal(S.KEY, 'discoveryLab.week5.v2');
  assert.equal(S.depart(run, 1100), undefined);
  S.select(run, 'pond');
  assert.equal(S.depart(run, 1200), undefined);
  run = restore(run);
  assert.deepEqual(S.entry(run).selected, ['pond']);
  S.select(run, 'glint'); S.select(run, 'pebble');
  assert.deepEqual(S.entry(run).selected, ['glint', 'pebble']);
  S.select(run, 'glint');
  assert.deepEqual(S.entry(run).selected, ['pebble']);
  S.select(run, 'pebble');
  const invalid = restore(run);
  S.entry(invalid).selected = ['pond', 'glint', 'pebble'];
  assert.equal(S.depart(invalid, 1300), undefined);
  const trip = sendTeam(run, ['pond', 'glint'], 1400);
  assert.equal(trip.open, false);
  assert.deepEqual(trip.abilities, ['swim', 'light']);
  assert.deepEqual(trip.split, { inside: 2, outside: 2 });
  assert.deepEqual(trip.before, D.missions[0].abilities);
  assert.deepEqual(trip.after, ['strong', 'fire']);
  assert.deepEqual([trip.beforeCount, trip.afterCount, trip.isInformative, trip.isDecisive, trip.sameAbilitiesAsEarlier],
    [4, 2, true, false, false]);
  run = restore(run);
  const item = S.entry(run), before = restore(item.records);
  assert.equal(item.phase, 'decision');
  assert.deepEqual(item.records.map(row => row.open), [false]);
  assert.equal(S.depart(run, 1410), undefined);
  S.another(run, 1500);
  S.select(run, 'glint'); S.select(run, 'pond');
  assert.equal(S.depart(run, 1600), undefined);
  assert.deepEqual(item.records, before);
  assert.equal(S.current(run).lives, 3);
});

test('다른 두 마리인데 능력 합계가 같은 팀은 실제 원정이 되며 같은 정보였음을 기록한다', () => {
  const run = startMission(2), item = S.entry(run);
  const before = sendTeam(run, ['aqua', 'neon'], 10000);
  S.another(run, 10200);
  const after = sendTeam(run, ['aqua', 'crystal'], 10500);
  assert.equal(before.open, true);
  assert.equal(after.open, true);
  assert.equal(after.sameAbilitiesAsEarlier, true);
  assert.equal(after.isInformative, false);
  assert.equal(after.isDecisive, false);
  assert.deepEqual(after.before, after.after);
  assert.equal(item.records.length, 2);
  assert.equal(S.current(run).lives, 3);
});

test('찍은 능력이 나중에 정답이 되어도 참작하지 않고 증거 부족 잠금, 반례, 생명, 빠른 재제출을 구별한다', () => {
  const notices = new Set();
  for (const ability of D.missions[0].abilities) {
    const run = S.newRun(undefined, 1000);
    assert.equal(guess(run, ability, 1100).outcome, 'insufficient');
    assert.equal(S.current(run).lives, 2);
    notices.add(S.entry(run).notice);
    S.openGuess(run, 1200);
    assert(!S.entry(run).guess);
    assert.equal(S.entry(run).submissions.length, 1);
  }
  assert.equal(notices.size, 1);
  assert.match([...notices][0], /4개/);
  assert.doesNotMatch([...notices][0], /헤엄|빛|힘|불/);

  const run = S.newRun(undefined, 1000), log = S.current(run), item = S.entry(run);
  guess(run, 'fire', 1100);
  sendTeam(run, ['pond', 'glint'], 1200);
  let conflict = guess(run, 'swim', 1300);
  assert.deepEqual([conflict.outcome, conflict.count, log.lives], ['conflict', 2, 1]);
  assert.equal(signature(item.records[conflict.row].team), signature(['pond', 'glint']));
  assert.equal(guess(run, 'swim', 1400).outcome, 'conflict');
  assert.equal(log.lives, 0);
  const earlier = restore(item.submissions);
  S.another(run, 1500);
  sendTeam(run, ['pond', 'pebble'], 1600);
  const records = restore(item.records);
  assert.equal(log.lives, 0);
  S.refill(run); S.refill(run);
  assert.deepEqual([log.lives, log.livesLost, log.recharges], [3, 3, 1]);
  assert.deepEqual(item.records, records);
  assert.deepEqual(item.submissions, earlier);

  conflict = guess(run, 'strong', 1700);
  assert.deepEqual([conflict.outcome, conflict.count], ['conflict', 1]);
  assert(!item.records[conflict.row].open && union(item.records[conflict.row].team).includes('strong'));
  for (const [delay, quick] of [[0, true], [2999, true], [3000, true], [3001, false]]) {
    const copy = restore(run), openedAt = 1701 + delay;
    S.openGuess(copy, openedAt);
    const success = S.submit(copy, 'fire', openedAt + 10000);
    assert.deepEqual([success.outcome, success.quickRetry], ['success', quick]);
    assert.equal(S.current(copy).lives, 2);
    assert.equal(S.entry(copy).expeditions.length, 2);
  }
});

test('정답을 메모에서 지워도 증거가 우선이며, 결론 뒤 더 보낸 원정과 통과 없는 성공을 따로 기록한다', () => {
  const base = S.newRun(undefined, 1000), first = S.entry(base);
  S.memo(base, 'fire', 1050);
  sendTeam(base, ['pond', 'glint'], 1100);
  S.another(base, 1200);
  sendTeam(base, ['pond', 'pebble'], 1300);
  assert.deepEqual(E.candidates(D.missions[0], first.records), ['fire']);
  for (const [team, passed] of [[['glint', 'pebble'], false], [['glint', 'ember'], true]]) {
    const run = restore(base), item = S.entry(run);
    S.another(run, 1800);
    const extra = sendTeam(run, team, 2000);
    assert.deepEqual([extra.beforeCount, extra.afterCount, extra.isInformative, extra.open], [1, 1, false, passed]);
    assert.equal(guess(run, 'fire', 2500).outcome, 'success');
    assert.deepEqual([item.extraAfterSolved, item.noPassSuccess, item.sentWithAnswer, S.current(run).lives],
      [1, !passed, passed, 3]);
    assert.deepEqual(item.memo, ['fire']);
    assert.equal(item.expeditions.length, 3);
  }
});

test('일지에서 일찍·정확·늦음·잘못된 능력을 따로 기록하고 맞는 시점에만 다음 줄 또는 다음 책으로 간다', () => {
  let run = startMission(3);
  const log = S.current(run), item = S.entry(run);
  assert.equal(item.id, 1);
  assert.equal(item.records.length, 1);
  S.openGuess(run, 21000);
  assert.equal(log.lives, 2);
  assert.equal(item.records.length, 1);
  assert.equal(item.phase, 'journal');
  S.unknown(run, 22000);
  assert.equal(log.lives, 2);
  assert.equal(item.records.length, 2);
  const snapshot = restore(run);
  S.unknown(run, 23000);
  assert.equal(log.lives, 1);
  assert.equal(item.records.length, 2);
  const wrong = guess(run, 'fly', 23500);
  assert.equal(wrong.outcome, 'conflict');
  assert.equal(log.lives, 0);
  assert(union(item.records[wrong.row].team).includes('fly') !== item.records[wrong.row].open);
  S.refill(run);
  guess(run, 'fire', 24000);
  assert.equal(item.phase, 'success');
  const outcomes = item.choices.map(e => e.outcome);
  for (const event of ['early', 'correct', 'late', 'conflict']) assert(outcomes.includes(event));
  S.next(run, 24500);
  assert.deepEqual([S.entry(run).id, S.entry(run).records.length], [2, 1]);
  run = restore(snapshot);
  assert.deepEqual([S.entry(run).id, S.entry(run).records.length, S.current(run).lives], [1, 2, 2]);
  guess(run, 'fire', 25000);
  assert.equal(S.entry(run).phase, 'success');
});

test('늘 아직 또는 늘 알아냈어요만 고르면 일지 심사가 멈추고 새 생명으로 정정하면 계속할 수 있다', () => {
  for (const only of ['unknown', 'guess']) {
    const run = startMission(3);
    if (only === 'unknown') S.unknown(run, 20000);
    const item = S.entry(run);
    for (let i = 0; i < 5; i++) {
      if (only === 'unknown') S.unknown(run, 21000 + i);
      else S.openGuess(run, 21000 + i);
      S.next(run, 21500 + i);
    }
    assert.equal(S.current(run).lives, 0);
    assert.equal(item.id, 1);
    assert.equal(item.phase, 'journal');
    assert.equal(item.records.length, only === 'unknown' ? 2 : 1);
    S.refill(run);
    if (item.records.length === 1) S.unknown(run, 22500);
    guess(run, 'fire', 23000);
    S.next(run, 24000);
    assert.equal(S.entry(run).id, 2);
  }
});

test('두 고정 동굴에서 결정적이지 않은 팀도 출발하고 각 고정 능력의 실제 결과로만 결론을 낸다', () => {
  const run = startMission(4);
  for (const [i, spec] of caseSpecs.entries()) {
    const item = S.entry(run);
    assert.equal(item.id, i + 1);
    checkRows(item.records, spec.teams, spec.opens);
    const first = sendTeam(run, i ? ['neon', 'phoenix'] : ['magma', 'phoenix'], 30000);
    assert.deepEqual([first.isDecisive, first.afterCount, first.open], [false, 2, true]);
    S.another(run, 30100);
    const decisive = sendTeam(run, i ? ['wing', 'crystal'] : ['aqua', 'wing'], 30200);
    assert.deepEqual([decisive.isDecisive, decisive.after, decisive.open], [true, [spec.answer], !i]);
    assert.equal(guess(run, spec.answer, 30300).outcome, 'success');
    assert.equal(S.current(run).lives, 3);
    S.next(run, 30400);
  }
  assert.equal(currentMission(run).id, 5);
});

test('두 도장의 오답 안내는 같고 2번 제안에서만 실행 전 예측을 저장하며 틀린 예측은 생명을 쓰지 않는다', () => {
  let run = startMission(5);
  S.stamp(run, 'yes', 30000);
  const notice = S.entry(run).notice;
  assert.equal(S.current(run).lives, 2);
  assert.equal(S.entry(run).phase, 'stamp');
  S.stamp(run, 'no', 30100);
  assert.equal(S.entry(run).phase, 'success');
  S.next(run, 30200);
  S.stamp(run, 'no', 30300);
  assert.equal(S.entry(run).notice, notice);
  S.stamp(run, 'yes', 30400);
  assert.equal(S.entry(run).phase, 'prediction');
  S.predict(run, 'open', 'fire');
  run = restore(run);
  const item = S.entry(run);
  assert.equal(item.prediction.open, 'fire');
  assert.equal(item.predictions.length, 0);
  S.predict(run, 'closed', 'strong'); S.checkPrediction(run, 30500);
  assert.equal(S.current(run).lives, 1);
  assert.equal(item.phase, 'prediction');
  S.predict(run, 'open', 'strong'); S.predict(run, 'closed', 'fire'); S.checkPrediction(run, 30600);
  assert.equal(S.current(run).lives, 1);
  assert.deepEqual(item.predictions.map(p => [p.openCorrect, p.closedCorrect, p.correct]), [[false, false, false], [true, true, true]]);
  assert.deepEqual(item.stamps.map(s => s.correct), [false, true]);
  assert.equal(item.phase, 'success');
  S.next(run, 30700);
  for (const [index, stamp] of [[3, 'yes'], [4, 'no']]) {
    const p = S.entry(run);
    assert.equal(p.id, index);
    S.stamp(run, stamp, 31000 + index);
    assert.equal(p.phase, 'success');
    assert.deepEqual(p.predictions, []);
    const observation = p.records.at(-1);
    assert.equal(observation.open, proposalSpecs[index - 1].open);
    S.next(run, 32000 + index);
  }
  assert.equal(currentMission(run).id, 6);
});

test('지난 기록이 있는 동굴에서도 원정 없이 찍기만 하면 충전은 가능하지만 성공에는 새 증거가 필요하다', () => {
  const run = startMission(4), log = S.current(run), item = S.entry(run);
  const initial = restore(item.records);
  for (const at of [30000, 31000, 32000]) {
    assert.equal(guess(run, 'swim', at).outcome, 'conflict');
  }
  assert.deepEqual([log.lives, log.livesLost, item.expeditions.length], [0, 3, 0]);
  assert.equal(S.openGuess(run, 33000), undefined);
  S.refill(run, 33500);
  assert.deepEqual(item.records, initial);
  assert.equal(guess(run, 'fly', 34000).outcome, 'insufficient');
  assert(item.locked);
  assert.equal(S.openGuess(run, 34500), undefined);
  sendTeam(run, ['aqua', 'wing'], 35000);
  assert.equal(guess(run, 'fly', 35500).outcome, 'success');
  assert.deepEqual([log.lives, log.recharges, item.resolvedAtTrip, item.conclusionTrip, item.conclusionAt], [2, 1, 1, 1, 35501]);
  assert.deepEqual(log.lifeEvents.map(e => e.reason), ['conflict', 'conflict', 'conflict', 'refill', 'insufficient']);
});

test('힌트는 요청한 단계만, 동굴의 마지막 기록과 가장 고른 새 팀을 사용하며 미션 6에서는 기록하지 않는다', () => {
  const levels = [3, 3, 2, 3, 2, 0];
  for (const id of range(1, 6)) {
    const run = startMission(id), m = S.mission(run), e = S.entry(run), log = S.current(run);
    if (id === 1) sendTeam(run, ['pond', 'glint'], 20000);
    if (id === 2) sendTeam(run, ['aqua', 'neon'], 20000);
    assert.equal(log.hints.length, 0);
    const phase = e.phase, lives = log.lives, before = restore(e.records);
    for (let n = 1; n <= levels[id - 1]; n++) {
      const h = S.hint(run, 21000 + n);
      assert.deepEqual([h.level, h.entryId, h.at], [n, e.id, 21000 + n]);
      if (n === 1 && (id === 1 || id === 2)) {
        assert.equal(h.row, e.records.length - 1);
        assert.match(h.text, id === 1 ? /못 열었으면/ : /어느 것/);
      }
      if (n === 3) {
        assert.deepEqual(h.suggested, E.recommend(m, e.records));
        assert(!e.records.some(r => signature(r.team) === signature(h.suggested)));
        assert(h.suggested.every(name => h.text.includes(D.monsters[name].name)));
      }
    }
    assert.equal(S.hint(run, 22000), undefined);
    assert.deepEqual([log.hints.length, log.lives, e.phase, e.records], [levels[id - 1], lives, phase, before]);
  }
});

test('가장 적은 원정과 모든 팀을 보내는 경로 모두 여섯 미션을 완주하고 서로 다른 수행 기록을 남긴다', () => {
  for (const strategy of ['best', 'all']) {
    const run = S.newRun(undefined, 1000);
    until(run, r => r.endedAt !== null, strategy);
    const stats = S.summary(run);
    const trips = Object.values(stats.expeditionsByMission);
    assert.deepEqual(trips, strategy === 'best' ? [2, 3, 0, 2, 0, 3] : [6, 15, 0, 27, 0, 15]);
    assert.deepEqual([stats.completed, stats.withoutHints, stats.legendCompleted, stats.firstCorrectCompleted], [6, 5, true, 6]);
    assert.deepEqual(stats.journalCounts, {early: 0, correct: 9, late: 0, conflict: 0});
    assert.deepEqual(stats.firstStamps, {yes: {correct: 2, total: 2}, no: {correct: 2, total: 2}});
    assert(stats.firstPrediction.correct && stats.firstPrediction.openCorrect && stats.firstPrediction.closedCorrect);
    const caseLogs = run.logs[3].entries.flatMap(e => e.expeditions);
    assert.deepEqual(stats.decisiveTeams, {chosen: caseLogs.filter(e => e.isDecisive).length, total: caseLogs.length});
    assert.equal(stats.decisiveTeams.chosen, 2);
    if (strategy === 'best') {
      assert.equal(stats.extraAfterSolved, 0);
      assert(run.logs[0].entries[0].noPassSuccess);
    } else {
      assert(stats.extraAfterSolved > 0);
      assert.equal(run.logs[0].entries[0].sentWithAnswer, true);
    }
    for (const log of run.logs) {
      assert(log.endedAt >= log.startedAt);
      assert.equal(log.livesLost, 0);
      for (const e of log.entries) {
        assert.equal(e.phase, 'success');
        for (const trip of e.expeditions) {
          assert.deepEqual(trip.decision.elapsedMs, trip.decision.at - trip.shownAt);
          assert(trip.beforeCount >= trip.afterCount);
        }
      }
    }
  }
});

test('다시 하기는 최초 관찰을 보존하고 중간 회차를 버리며 최근 진행과 일지·사례·계획의 순서를 복원한다', () => {
  const state = S.newState(11000), initial = state.latest;
  assert.equal(state.version, 2);
  assert.deepEqual(initial.order, {journals: [1, 2, 3, 4], cases: [1, 2], proposals: [1, 2, 3, 4]});
  initial.sound = false;
  guess(initial, 'strong', 11200);
  S.hint(initial, 11500);
  until(initial, r => r.endedAt !== null);
  const first = restore(S.exportState(state).latest);
  assert.deepEqual([first.summary.withoutHints, first.summary.firstCorrectCompleted], [4, 5]);
  assert.deepEqual(first, S.exportState(state).first);
  let priorOrder = initial.order;
  for (const n of range(1, 25)) {
    S.restart(state, 100000 + n * 1000);
    const run = state.latest;
    assert.equal(run.sound, false);
    assert.deepEqual(state, restore(state));
    assert.deepEqual(run.logs.map(l => l.id), [1]);
    const e = S.entry(run);
    assert.deepEqual([e.records, e.selected, e.expeditions, e.submissions, e.memo, run.logs[0].hints], [[], [], [], [], [], []]);
    assert.deepEqual([run.logs[0].lives, run.endedAt, e.found], [3, null, null]);
    for (const key of ['journals', 'cases', 'proposals']) {
      assert.deepEqual([...run.order[key]].sort(), [...priorOrder[key]].sort());
      assert(run.order[key].every((id, i) => id !== priorOrder[key][i]));
    }
    priorOrder = run.order;
    // 같은 선택은 같은 관측을 낸다. 첫 회차와 다른 최종 답은 팀 선택에 따라 만들어진다.
    const team = n % 2 ? ['pond', 'glint'] : ['pebble', 'ember'];
    assert.equal(sendTeam(run, team, run.startedAt + 1).open, false);
    const data = S.exportState(state);
    assert.deepEqual(data.first, first);
    assert.deepEqual(data.latest.missions[0].entries[0].expeditions[0].after,
      n % 2 ? ['strong', 'fire'] : ['swim', 'light']);
    assert.deepEqual(data.latest.missions.map(l => l.id), [1]);
    assert.deepEqual([data.week, data.version, data.latest.startedAt, data.latest.summary.completed], [5, 2, run.startedAt, 0]);
    assert(!('settings' in data) && !('history' in data));
    data.first.missions.length = 0;
    assert.equal(state.first.logs.length, 6);
  }

  const partial = S.newState(50000);
  S.select(partial.latest, 'glint');
  S.restart(partial, 51000);
  assert.deepEqual(S.entry(partial.first).selected, ['glint']);
  assert.deepEqual(S.entry(partial.latest).selected, []);
});
