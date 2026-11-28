// node tests/week5.js · 원정대 명세의 조합과 모든 가능한 관측을 공개 능력표로 대조한다.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const D = require('../week5/missions.js');
const E = require('../week5/engine.js');
const S = require('../week5/session.js');

const abilities = ['swim', 'light', 'strong', 'fly', 'fire'];
const babies = ['pond', 'glint', 'pebble'];
const explorers = ['aqua', 'wing', 'magma', 'neon', 'phoenix', 'crystal'];
const names = ['퐁당', '반짝', '단단', '아쿠아곤', '썬더윙', '마그마록', '네온프로그', '피닉스', '크리스탈론'];
const roster = {
  pond: ['swim'], glint: ['light'], pebble: ['strong'],
  aqua: ['swim', 'strong'], wing: ['fly', 'light'], magma: ['fire', 'strong'],
  neon: ['swim', 'light'], phoenix: ['fire', 'fly'], crystal: ['strong', 'light']
};
const [first, second, third, review] = D.missions;

function subsets(items) {
  return items.reduce((sets, item) => sets.concat(sets.map(set => [...set, item])), [[]]);
}
function observations(plan, ability) {
  return plan.map(monster => ({ day: 1, monster, open: roster[monster].includes(ability) }));
}
function compatible(choices, records) {
  return choices.filter(a => records.every(r => roster[r.monster].includes(a) === r.open));
}
function missingPairs(plan, choices) {
  return subsets(choices).filter(pair => pair.length === 2 &&
    plan.every(monster => roster[monster].includes(pair[0]) === roster[monster].includes(pair[1])));
}

test('아기 3마리와 원정대 6마리의 공개 능력표, 시작 기록, 미션별 정답', () => {
  [...babies, ...explorers].forEach((monster, i) => {
    assert.equal(D.monsters[monster].name, names[i]);
    assert.deepEqual([...D.monsters[monster].abilities].sort(), [...roster[monster]].sort());
  });
  assert.deepEqual(D.missions.map(m => m.id), [1, 2, 3, 4]);
  assert.deepEqual([first.slots, second.slots, third.slots], [2, 3, 2]);
  assert.deepEqual(first.monsters, babies);
  assert.deepEqual(first.abilities, abilities.slice(0, 3));
  for (const m of [second, third, review]) {
    assert.deepEqual(m.monsters, explorers);
    assert.deepEqual(m.abilities, abilities);
  }
  assert.deepEqual([first.initial, second.initial], [[], []]);
  assert.deepEqual(third.initial.map(r => [r.monster, r.open]), [['phoenix', false]]);
  assert.deepEqual([D.answers[1], D.answers[2], D.answers[3]], ['strong', 'fire', 'swim']);
  for (const m of [first, second, third]) {
    assert(compatible(m.abilities, m.initial).includes(D.answers[m.id]));
  }
});

test('미션 1은 두 마리 조합 세 개가 모두 충분하고 문이 한 번도 열리지 않아도 성공한다', () => {
  const pairs = subsets(babies).filter(plan => plan.length === 2);
  assert.equal(pairs.length, 3);
  for (const pair of pairs) {
    assert(E.planIsSufficient(first, [], pair));
    for (const answer of first.abilities) {
      assert.deepEqual(E.candidates(first, observations(pair, answer)), [answer]);
    }
  }
  const closed = observations(['pond', 'glint'], 'strong');
  assert(closed.every(row => !row.open));
  assert.equal(E.judge(first, closed, 'strong').outcome, 'success');
});

const ambiguousTriples = {
  'aqua,wing,magma': ['light', 'fly'],
  'aqua,wing,phoenix': ['swim', 'strong'],
  'aqua,neon,phoenix': ['fly', 'fire'],
  'aqua,neon,crystal': ['fly', 'fire'],
  'aqua,phoenix,crystal': ['fly', 'fire'],
  'wing,magma,neon': ['strong', 'fire'],
  'magma,neon,phoenix': ['swim', 'light'],
  'neon,phoenix,crystal': ['fly', 'fire']
};
test('미션 2의 충분한 계획 수와 부족한 세 마리 조합 여덟 개의 능력 쌍', () => {
  const all = subsets(explorers);
  for (const [n, total, sufficient] of [[2, 15, 0], [3, 20, 12], [4, 15, 14]]) {
    const plans = all.filter(plan => plan.length === n);
    assert.equal(plans.length, total);
    assert.equal(plans.filter(plan => E.planIsSufficient(second, [], plan)).length, sufficient);
  }
  const triples = all.filter(plan => plan.length === 3);
  let unresolvedFire = 0;
  for (const plan of triples) {
    const pair = ambiguousTriples[plan.join(',')];
    assert.deepEqual(missingPairs(plan, abilities), pair ? [pair] : []);
    assert.equal(E.planIsSufficient(second, [], plan), !pair);
    const left = E.candidates(second, observations(plan, 'fire'));
    assert.deepEqual(left, pair?.includes('fire') ? pair : ['fire']);
    if (left.length === 2) unresolvedFire++;
  }
  assert.equal(unresolvedFire, 5);
  assert.equal(triples.length - unresolvedFire, 15);
});

test('미션 3의 어제 기록을 사용하면 두 마리 계획 8/10, 빼면 0/15가 충분하다', () => {
  assert.deepEqual(E.candidates(third, third.initial), ['swim', 'light', 'strong']);
  const available = explorers.filter(m => m !== 'phoenix');
  assert(available.every(m => !E.planIsSufficient(third, third.initial, [m])));
  const pairs = subsets(available).filter(plan => plan.length === 2);
  assert.equal(pairs.length, 10);
  assert.deepEqual(pairs.filter(p => !E.planIsSufficient(third, third.initial, p)),
    [['aqua', 'wing'], ['magma', 'neon']]);
  const noHistory = subsets(explorers).filter(plan => plan.length === 2);
  assert.equal(noHistory.length, 15);
  assert(noHistory.every(plan => !E.planIsSufficient(third, [], plan)));
  // 같은 계획이라도 실제 결과에 따라 당일 확정될 수 있다. 둘 다 연 아쿠아곤과 네온프로그의 공통 능력은 헤엄뿐이다.
  assert.deepEqual(E.candidates(third, observations(['aqua', 'neon'], 'swim')), ['swim']);
  assert.equal(noHistory.filter(plan => E.candidates(third, observations(plan, 'swim')).length === 1).length, 7);
});

const reviews = [
  { id: 'A', plan: ['aqua', 'wing', 'neon'], sufficient: true, answer: 'strong', opens: [true, false, false], left: ['strong'], repair: [] },
  { id: 'B', plan: ['aqua', 'neon', 'crystal'], sufficient: false, answer: 'fly', opens: [false, false, false], left: ['fly', 'fire'], repair: ['wing', 'magma'] },
  { id: 'C', plan: ['aqua', 'wing', 'phoenix'], sufficient: false, answer: 'strong', opens: [true, false, false], left: ['swim', 'strong'], repair: ['magma', 'neon', 'crystal'] },
  { id: 'D', plan: ['magma', 'wing', 'crystal'], sufficient: true, answer: 'swim', opens: [false, false, false], left: ['swim'], repair: [] },
  { id: 'E', plan: ['aqua', 'neon', 'phoenix', 'crystal'], sufficient: false, answer: 'fire', opens: [false, false, true, false], left: ['fly', 'fire'], repair: ['wing', 'magma'] }
];
test('미션 4의 도장, 시연 순서, 남은 후보와 고칠 수 있는 몬스터를 전부 대조한다', () => {
  assert.deepEqual(D.plans.map(p => p.id), reviews.map(r => r.id));
  for (const [i, expected] of reviews.entries()) {
    const plan = D.plans[i].monsters;
    assert.deepEqual(plan, expected.plan);
    assert.equal(D.demoAnswers[expected.id], expected.answer);
    assert.equal(E.planIsSufficient(review, [], plan), expected.sufficient);
    assert.deepEqual(E.pattern(plan, expected.answer), expected.opens);
    const records = observations(plan, expected.answer);
    assert.deepEqual(E.candidates(review, records), expected.left);
    if (expected.sufficient) continue;
    const remaining = explorers.filter(m => !plan.includes(m));
    assert.deepEqual(remaining.filter(m => E.planIsSufficient(review, records, [m])), expected.repair);
    for (const m of remaining) {
      const after = E.candidates(review, [...records, ...observations([m], expected.answer)]);
      assert.deepEqual(after, expected.repair.includes(m) ? [expected.answer] : expected.left);
    }
  }
  const b = D.plans[1].monsters;
  assert(!E.planIsSufficient(review, [], [...b, 'phoenix']));
  assert.deepEqual(E.candidates(review, observations([...b, 'phoenix'], 'fly')), ['fly', 'fire']);
  assert.match(D.plans[0].quote, /알 수 있어/);
  assert.match(D.plans[2].quote, /틀림없어/);
  assert.match(D.plans[3].quote, /될까/);
});

test('상상 원정은 선택한 능력과 명령 순서로 계산하며 여섯 마리의 패턴은 모두 다르다', () => {
  assert.deepEqual(missingPairs(explorers, abilities), []);
  for (const ability of abilities) {
    assert.deepEqual(E.candidates(second, observations(explorers, ability)), [ability]);
    for (const selection of subsets(explorers)) {
      for (const plan of [selection, [...selection].reverse()]) {
        assert.deepEqual(E.pattern(plan, ability), observations(plan, ability).map(r => r.open));
      }
    }
  }
});

test('실제 정답과 시연 정답에 접근할 수 없어도 후보, 계획, 상상 원정, 제출을 판정한다', () => {
  const publicData = {
    monsters: D.monsters,
    get answers() { throw new Error('실제 정답 접근'); },
    get demoAnswers() { throw new Error('시연 정답 접근'); }
  };
  const source = readFileSync(require.resolve('../week5/engine.js'), 'utf8');
  const engine = runInNewContext(source + '\nWeek5Engine', { Week5Data: publicData });
  const mission = { abilities, monsters: explorers };
  const records = observations(['aqua', 'neon'], 'swim');
  assert.deepEqual([...engine.candidates(mission, records)], ['swim']);
  assert.equal(engine.planIsSufficient(mission, [], D.plans[0].monsters), true);
  assert.deepEqual([...engine.pattern(D.plans[1].monsters, 'strong')], [true, false, true]);
  assert.equal(engine.judge(mission, records, 'swim').outcome, 'success');
});

test('모든 관측에서 제출과 반례는 공개 기록에만 따르고 충분한 다음 계획은 모든 결과를 구별한다', () => {
  const publicMission = { abilities, monsters: explorers };
  for (const world of abilities) {
    for (const visited of subsets(explorers)) {
      const records = observations(visited, world);
      const left = compatible(abilities, records);
      assert.deepEqual(E.candidates(publicMission, records), left);
      for (const choice of abilities) {
        const j = E.judge(publicMission, records, choice);
        assert.equal(j.count, left.length);
        if (!left.includes(choice)) {
          assert.equal(j.outcome, 'conflict');
          const row = records[j.row];
          assert(row && roster[row.monster].includes(choice) !== row.open);
        } else {
          assert.equal(j.outcome, left.length === 1 ? 'success' : 'insufficient');
        }
      }
      const remaining = explorers.filter(m => !visited.includes(m));
      for (const next of subsets(remaining).filter(plan => plan.length && plan.length <= second.slots)) {
        const alwaysOne = left.every(assumed => compatible(left, observations(next, assumed)).length === 1);
        assert.equal(E.planIsSufficient(publicMission, records, next), alwaysOne);
      }
      // 후보를 가장 고르게 나누는 미방문 몬스터. 동률은 원정대 표의 첫 번째 몬스터.
      const worstRemaining = m => Math.max(...[true, false].map(open =>
        left.filter(ability => roster[m].includes(ability) === open).length));
      const best = Math.min(...remaining.map(worstRemaining));
      const suggested = remaining.find(m => worstRemaining(m) === best) || null;
      assert.equal(E.recommend(publicMission, records), suggested);
    }
  }
});

const restore = run => JSON.parse(JSON.stringify(run));
function departWith(run, ids, at) {
  for (const id of ids) S.select(run, id);
  const event = S.depart(run, at);
  assert.deepEqual(event.monsters, ids);
  return event;
}
function guess(run, ability, openedAt, at = openedAt + 1) {
  assert(S.openGuess(run, openedAt));
  const event = S.submit(run, ability, at);
  assert(event);
  return event;
}
function completeExplorations(run, oneAtATime = false) {
  const plans = [['pond', 'glint'], ['magma', 'wing', 'crystal'], ['aqua', 'magma']];
  let at = run.startedAt + 100;
  for (const plan of plans) {
    const mission = S.mission(run), log = S.current(run);
    if (oneAtATime) {
      do {
        const id = mission.monsters.find(m => !log.records.some(r => r.monster === m));
        assert(id);
        departWith(run, [id], ++at);
        if (E.candidates(mission, log.records).length > 1) S.another(run, ++at);
      } while (log.phase === 'plan');
    } else {
      departWith(run, plan, ++at);
    }
    const left = E.candidates(mission, log.records);
    assert.equal(left.length, 1);
    assert.equal(guess(run, left[0], ++at, ++at).outcome, 'success');
    S.next(run, ++at);
  }
  assert.equal(S.mission(run).id, 4);
  return run;
}
function reviewFromStart() { return completeExplorations(S.newRun(undefined, 1000)); }

test('명령의 추가·취소·칸 한도와 한 칸 출발, 어제와 오늘 다녀온 몬스터, 메모·힌트와 새로고침', () => {
  let run = S.newRun(undefined, 1000);
  assert.equal(S.depart(run, 1100), undefined);
  S.select(run, 'wing');
  S.select(run, 'glint'); S.select(run, 'pond'); S.select(run, 'pebble');
  assert.deepEqual(S.current(run).plan, ['glint', 'pond']);
  S.select(run, 'glint'); S.memo(run, 'strong', 1200);
  assert.equal(S.hint(run, 1300).level, 1);
  run = restore(run);
  const log = S.current(run);
  assert.deepEqual(log.plan, ['pond']);
  assert.deepEqual(log.memo, ['strong']);
  assert.equal(log.memoLog[0].agreesWithEvidence, false);
  assert.equal(S.hint(run, 1350).level, 2);
  const trip = S.depart(run, 1400);
  assert.deepEqual(trip.rows, [{ monster: 'pond', open: false, day: 1 }]);
  assert.deepEqual([trip.full, trip.before, trip.after, trip.decisiveByDesign, trip.resolvedByOutcome], [false, 3, 2, false, false]);
  assert.equal(log.lives, 3);
  S.memo(run, 'swim', 1450); S.memo(run, 'swim', 1460);
  assert.deepEqual(log.memoLog.map(e => [e.at, e.ability, e.crossed, e.agreesWithEvidence]),
    [[1200, 'strong', true, false], [1450, 'swim', true, true], [1460, 'swim', false, false]]);
  S.another(run, 2000);
  assert.deepEqual(trip.decision, { choice: 'another', at: 2000, elapsedMs: 600 });
  assert.equal(log.extraAfterSolved, 0);
  S.select(run, 'pond'); assert.deepEqual(log.plan, []); assert.match(log.notice, /이미 다녀/);
  const hint = S.hint(run, 2100);
  assert.deepEqual([hint.level, hint.suggested, hint.at], [3, 'glint', 2100]);
  const finish = departWith(run, ['glint'], 2200);
  assert.deepEqual([finish.before, finish.after, finish.decisiveByDesign, finish.resolvedByOutcome], [2, 1, true, true]);
  assert.equal(guess(run, 'strong', 2400).outcome, 'success');
  assert(log.noPassSuccess && !log.sentWithAnswer);
  assert.deepEqual([log.resolvedDay, log.conclusionDay, log.lives, log.memo], [2, 2, 3, ['strong']]);
  S.next(run, 2500);
  assert.equal(S.current(run).hints.length, 0);
  departWith(run, ['aqua', 'wing', 'neon'], 2600); guess(run, 'fire', 2700); S.next(run, 2800);
  S.select(run, 'phoenix');
  assert.deepEqual(S.current(run).plan, []);
  assert.deepEqual(S.current(run).records.map(r => [r.day, r.monster, r.open]), [[0, 'phoenix', false]]);
});

test('증거 부족은 실제 정답에도 같고, 새 원정만 재제출을 열며, 생명 0에서도 원정과 충전으로 복구한다', () => {
  const notices = [];
  for (const candidate of first.abilities) {
    const run = S.newRun(undefined, 1000), log = S.current(run);
    const event = guess(run, candidate, 1100);
    assert.deepEqual([event.outcome, event.count, log.lives, log.livesLost, log.locked], ['insufficient', 3, 2, 1, true]);
    notices.push(log.notice);
    assert.equal(S.openGuess(run, 1200), undefined);
  }
  assert.equal(new Set(notices).size, 1);
  assert.match(notices[0], /3개/);
  assert.doesNotMatch(notices[0], /헤엄|빛|힘/);

  const run = S.newRun(undefined, 1000), log = S.current(run);
  guess(run, 'strong', 1100);
  departWith(run, ['pond'], 1200);
  assert(!log.locked);
  for (const at of [1300, 1400]) {
    const event = guess(run, 'swim', at);
    assert.equal(event.outcome, 'conflict');
    assert.equal(log.highlight, event.row);
    assert(!log.records[event.row].open && roster[log.records[event.row].monster].includes(event.ability));
    assert(!log.locked);
  }
  assert.equal(log.lives, 0);
  assert.equal(S.openGuess(run, 1500), undefined);
  S.another(run, 1600);
  const trip = departWith(run, ['glint'], 1700);
  assert(trip.resolvedByOutcome);
  assert.equal(log.lives, 0);
  const records = restore(log.records), submissions = restore(log.submissions);
  S.refill(run); S.refill(run);
  assert.deepEqual([log.lives, log.recharges], [3, 1]);
  assert.deepEqual(log.records, records);
  assert.deepEqual(log.submissions, submissions);
  assert.equal(guess(run, 'strong', 1800).outcome, 'success');
  assert.equal(log.lives, 3);
  assert.deepEqual([S.summary(run).firstSubmissionSuccess, S.summary(run).withoutHints, S.summary(run).firstCorrectCompleted], [0, 1, 0]);
});

test('재제출 창을 연 시각으로 3초 이내를 기록하고 기록과 어긋난 직후에도 바로 제출할 수 있다', () => {
  const base = S.newRun(undefined, 1000);
  departWith(base, ['pond', 'glint'], 1500);
  const wrong = guess(base, 'light', 2000, 2050);
  assert.equal(wrong.outcome, 'conflict');
  assert.equal(S.current(base).records[wrong.row].monster, 'glint');
  assert.equal(S.current(base).lives, 2);
  for (const [interval, quick] of [[0, true], [2999, true], [3000, true], [3001, false]]) {
    const run = restore(base);
    const event = guess(run, 'strong', 2050 + interval, 10000);
    assert.deepEqual([event.outcome, event.quickRetry, event.openedAt], ['success', quick, 2050 + interval]);
    const log = S.current(run);
    assert.deepEqual([log.lives, log.expeditions.length, log.submissions.length], [2, 1, 2]);
    assert.equal(S.exportRun(run).missions[0].submissions[1].quickRetry, quick);
  }
});

test('남은 몬스터가 없는 시험용 미션에서도 증거 부족 안내가 뜨고 재제출을 막지 않는다', () => {
  // 실제 원정대는 전원을 보내면 항상 확정된다. 마지막 몬스터 뒤의 방어 경로를 작은 원정대로 확인한다.
  const original = D.missions[0];
  try {
    D.missions[0] = { ...original, monsters: ['pond'] };
    const run = S.newRun(undefined, 1000);
    departWith(run, ['pond'], 1100);
    assert.equal(guess(run, 'strong', 1200).outcome, 'insufficient');
    assert(!S.current(run).locked);
    assert.match(S.current(run).notice, /2개/);
    assert(S.openGuess(run, 1300));
  } finally { D.missions[0] = original; }
});

test('이미 정해진 답을 미루어도 생명은 그대로이고 추가 원정과 결론 내린 날을 따로 기록한다', () => {
  let run = S.newRun(undefined, 1000);
  const firstDay = departWith(run, ['pond', 'glint'], 1500);
  assert(firstDay.full && firstDay.resolvedByOutcome && firstDay.decisiveByDesign);
  run = restore(run);
  const log = S.current(run);
  assert.equal(log.phase, 'decision');
  assert.deepEqual(log.expeditions[0].decision, null);
  S.another(run, 1800); S.another(run, 1850);
  assert.deepEqual(log.expeditions[0].decision, { choice: 'another', at: 1800, elapsedMs: 300 });
  const secondDay = departWith(run, ['pebble'], 2200);
  assert.deepEqual([secondDay.before, secondDay.after, secondDay.resolvedByOutcome], [1, 1, false]);
  assert.equal(guess(run, 'strong', 2700).outcome, 'success');
  assert.deepEqual(secondDay.decision, { choice: 'guess', at: 2700, elapsedMs: 500 });
  assert.deepEqual([log.extraAfterSolved, log.resolvedDay, log.conclusionDay, log.lives, log.noPassSuccess, log.sentWithAnswer],
    [1, 1, 2, 3, false, true]);
  assert.equal(S.summary(run).extraAfterSolved, 1);

  const other = S.newRun(undefined, 3000);
  const lucky = departWith(other, ['pebble'], 3100);
  assert.deepEqual([lucky.decisiveByDesign, lucky.resolvedByOutcome], [false, true]);
  S.another(other, 3200);
  const noInformation = departWith(other, ['pond', 'glint'], 3300);
  assert.deepEqual(noInformation.noInformationMonsters, ['pond', 'glint']);
  assert.deepEqual([noInformation.before, noInformation.after], [1, 1]);
});

test('원정 세 번과 계획 다섯 개로 완주하고 실제 플레이에서 관측한 내용만 내려받는다', () => {
  const run = reviewFromStart(), log = S.current(run);
  let at = 5000;
  for (const expected of reviews) {
    const item = S.review(log);
    assert.equal(item.id, expected.id);
    assert.deepEqual(item.records, []);
    assert.deepEqual(item.repairs, []);
    const choice = expected.sufficient ? 'yes' : 'no';
    const event = S.stamp(run, choice, ++at);
    assert(event.correct);
    assert.equal(event.elapsedMs, at - item.startedAt);
    assert.deepEqual(item.records.map(r => r.open), expected.opens);
    assert.equal(S.stamp(run, choice, ++at), undefined);
    if (!expected.sufficient) {
      const repair = S.repair(run, expected.repair[0], ++at);
      assert.deepEqual([repair.sufficient, repair.after], [true, 1]);
    }
    assert.equal(item.stage, 'done');
    S.next(run, ++at);
  }
  const exported = S.exportRun(run);
  assert.deepEqual(exported.summary, {
    completed: 4, withoutHints: 4, firstSubmissionSuccess: 3, firstCorrectCompleted: 4, extraAfterSolved: 0,
    noPassSuccess: true, firstStamps: { yes: { total: 2, correct: 2 }, no: { total: 3, correct: 3 } }
  });
  assert.equal(exported.endedAt, run.endedAt);
  assert.deepEqual(exported.missions.slice(0, 3).map(l => [l.expeditions.length, l.found, l.sentWithAnswer]),
    [[1, 'strong', false], [1, 'fire', true], [1, 'swim', true]]);
  assert.deepEqual(exported.missions[3].reviews.map(r => r.stamps.length), [1, 1, 1, 1, 1]);
  for (const privateKey of ['doors', 'order', 'demoAnswers', 'answers']) assert(!Object.hasOwn(exported, privateKey));
  exported.missions[0].submissions.length = 0;
  assert.equal(run.logs[0].submissions.length, 1);

  const slow = completeExplorations(S.newRun(undefined, 1000), true);
  assert.deepEqual(slow.logs.slice(0, 3).map(l => l.expeditions.length), [2, 2, 3]);
  assert(slow.logs.slice(0, 3).every(l => l.lives === 3 && l.expeditions.every(e => e.monsters.length === 1)));
});

test('두 도장의 오답 안내는 같고 부족한 계획 B의 피닉스는 생명 차감 없이 관측 후 다시 고른다', () => {
  let run = reviewFromStart(), log = S.current(run);
  S.stamp(run, 'no', 2000);
  const wrongNotice = log.notice;
  assert.equal(log.lives, 2);
  assert.equal(S.review(log).stage, 'stamp');
  assert.deepEqual(S.review(log).records, []);
  assert.equal(S.imagine(run, 'fly', 2010), undefined);
  S.hint(run, 2020); S.hint(run, 2030); S.hint(run, 2040);
  assert.deepEqual(log.hints.map(h => [h.level, h.planId]), [[1, 'A'], [2, 'A'], [3, 'A']]);
  const demoAnswers = D.demoAnswers;
  try {
    D.demoAnswers = new Proxy({}, { get() { throw new Error('상상 원정이 시연 정답에 접근했습니다.'); } });
    for (const ability of abilities) {
      const imagined = S.imagine(run, ability, 2100);
      assert.deepEqual(imagined.pattern, observations(reviews[0].plan, ability).map(r => r.open));
    }
  } finally { D.demoAnswers = demoAnswers; }
  assert.deepEqual(S.review(log).imagined.map(e => e.ability), abilities);
  assert.deepEqual(S.review(log).records, []);
  S.stamp(run, 'yes', 2200); S.next(run, 2300);
  assert.equal(S.review(log).id, 'B');
  S.stamp(run, 'yes', 2350);
  assert.equal(log.notice, wrongNotice);
  S.stamp(run, 'no', 2400);
  run = restore(run); log = S.current(run);
  assert.equal(S.review(log).stage, 'repair');
  const lives = log.lives;
  assert.equal(S.repair(run, 'aqua', 2450), undefined);
  const fail = S.repair(run, 'phoenix', 2500);
  assert.deepEqual([fail.sufficient, fail.after, fail.open], [false, 2, true]);
  assert.deepEqual(E.candidates(review, S.review(log).records), ['fly', 'fire']);
  assert.equal(log.lives, lives);
  assert.equal(S.repair(run, 'phoenix', 2550), undefined);
  S.memo(run, 'fly', 2600);
  assert.deepEqual([log.memoLog.at(-1).agreesWithEvidence, log.memoLog.at(-1).planId], [false, 'B']);
  const success = S.repair(run, 'wing', 2700);
  assert.deepEqual([success.sufficient, success.after, success.open], [true, 1, true]);
  assert.equal(S.review(log).stage, 'done');
  assert.equal(log.lives, lives);
  const exported = S.exportRun(run);
  const b = exported.missions[3].reviews[1];
  assert.deepEqual(b.stamps.map(s => [s.choice, s.correct]), [['yes', false], ['no', true]]);
  assert.deepEqual(b.repairs.map(r => r.monster), ['phoenix', 'wing']);
  assert.equal(exported.summary.withoutHints, 3);
});

for (const fixed of ['yes', 'no']) {
  test('하나의 도장만 고르면 멈추고 첫 오답을 보존한 채 수정을 거쳐 완주한다 · ' + (fixed === 'yes' ? '충분' : '부족'), () => {
    const run = reviewFromStart(), log = S.current(run);
    let at = 5000, wrongPlans = 0;
    for (const expected of reviews) {
      const correct = expected.sufficient ? 'yes' : 'no';
      if (correct !== fixed) {
        wrongPlans++;
        for (let n = 0; n < S.LIVES; n++) assert.equal(S.stamp(run, fixed, ++at).correct, false);
        assert.equal(log.lives, 0);
        assert.equal(S.stamp(run, fixed, ++at), undefined);
        S.next(run, ++at);
        assert.equal(S.review(log).id, expected.id);
        S.refill(run);
      }
      assert(S.stamp(run, correct, ++at).correct);
      if (!expected.sufficient) S.repair(run, expected.repair[0], ++at);
      S.next(run, ++at);
    }
    const summary = S.summary(run);
    assert.deepEqual([summary.completed, summary.withoutHints, summary.firstCorrectCompleted], [4, 4, 3]);
    assert.equal(summary.firstStamps[fixed].correct, summary.firstStamps[fixed].total);
    assert.equal(summary.firstStamps[fixed === 'yes' ? 'no' : 'yes'].correct, 0);
    assert.deepEqual([log.livesLost, log.recharges], [3 * wrongPlans, wrongPlans]);
  });
}

test('새로고침은 문제와 부분 기록을 보존하고, 다시 하기는 다른 가능한 정답과 새 일지를 만든다', () => {
  let previous = reviewFromStart();
  previous.sound = false;
  S.stamp(previous, 'no', 2000);
  for (let n = 0; n < 40; n++) {
    const run = S.newRun(previous, 10000 + n);
    assert.deepEqual(run, restore(run));
    assert.deepEqual(run.logs.map(l => l.id), [1]);
    assert.equal(run.sound, false);
    const log = S.current(run);
    assert.deepEqual([log.plan, log.records, log.submissions, log.hints, log.expeditions], [[], [], [], [], []]);
    assert.deepEqual([log.lives, log.recharges, log.extraAfterSolved, log.noPassSuccess], [3, 0, 0, false]);
    for (const m of D.missions.slice(0, 3)) {
      assert.notEqual(run.doors[m.id], previous.doors[m.id]);
      assert(E.candidates(m, m.initial).includes(run.doors[m.id]));
    }
    assert.deepEqual([...run.order].sort(), ['A', 'B', 'C', 'D', 'E']);
    assert(run.order.every((id, i) => previous.order[i] !== id));
    assert(run.order.some((id, i) => reviews.find(r => r.id === id).sufficient !==
      reviews.find(r => r.id === previous.order[i]).sufficient));
    const exported = S.exportRun(run);
    assert.deepEqual(exported.missions.map(m => m.id), [1]);
    assert.equal(exported.summary.completed, 0);
    assert.equal(exported.missions[0].found, null);
    // 각 새 문제도 실제 보인 기록에서 답을 하나로 좁혀 완주할 수 있다.
    completeExplorations(run);
    let at = run.startedAt + 1000;
    for (const id of run.order) {
      const expected = reviews.find(r => r.id === id);
      S.stamp(run, expected.sufficient ? 'yes' : 'no', ++at);
      if (!expected.sufficient) S.repair(run, expected.repair[0], ++at);
      S.next(run, ++at);
    }
    assert.equal(S.summary(run).completed, 4);
    previous = restore(run);
  }
});
