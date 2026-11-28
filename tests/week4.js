// node tests/week4.js — 외부 패키지가 필요 없는 증거 판정 및 진행 테스트
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const D = require('../week4/reports.js');
const E = require('../week4/engine.js');
const report = id => D.reports.find(r => r.id === id);
const initial = r => E.assess(r, r.records).verdict;
const expected = ['trust', 'open', 'refute', 'open', 'open', 'trust', 'refute', 'open', 'trust'];
const ore = (light, temp, wind) => wind ? { light, temp, wind } : { light, temp };
const study = (id, input) => {
  const r = report(id);
  const result = E.predict(r, D.worlds[id], input);
  return {
    result, design: E.decisiveDesign(r, r.records, input),
    ...E.assess(r, [...r.records, { input, result }])
  };
};

test('광석의 두 조건은 8개, 세 조건은 26개 후보이며 복합 법칙을 포함한다', () => {
  for (const [id, count] of [[1, 8], [8, 26]]) {
    const r = report(id), laws = E.allLaws(r.fields);
    assert.equal(laws.length, count);
    assert.equal(new Set(laws.map(x => JSON.stringify(x))).size, count);
    assert(laws.every(law => Object.values(law).some(v => v !== D.any)));
    for (const law of laws) {
      const records = E.allInputs(r).map(input => ({
        input, result: r.fields.every(k => law[k] === D.any || law[k] === input[k])
      }));
      assert.deepEqual(E.candidates(r, records), [law]);
    }
  }
});

test('로봇의 네 후보에서 교체 성공과 실패를 모두 반영한다', () => {
  const r = report(4);
  assert.deepEqual(E.candidates(r, []), D.parts);
  assert.deepEqual(E.candidates(r, r.records), ['배터리', '모터']);
  assert.deepEqual(E.candidates(report(9), report(9).records), ['제어 칩']);
  assert.equal(E.allInputs(r).length, 15);
});

test('아홉 최초 판정과 실제 장치의 전체 기록을 대조한다', () => {
  assert.deepEqual(D.reports.map(initial), expected);
  for (const r of D.reports) {
    for (const row of r.records) {
      assert(E.normalize(r, row.input));
      assert.equal(E.predict(r, D.worlds[r.id], row.input), row.result);
    }
    const full = E.allInputs(r).map(input => ({ input, result: E.predict(r, D.worlds[r.id], input) }));
    assert.notEqual(E.assess(r, full).verdict, 'open');
    if (r.kind === 'plant') {
      assert.equal(full.filter(row => row.result === Math.max(...full.map(x => x.result))).length, 1);
    }
  }
});

test('같은 공개 기록은 서로 다른 실제 법칙에서도 같은 판정과 실험 설계를 낸다', () => {
  const r = report(2), input = ore('빨강', '높음');
  const initialWorlds = D.worlds;
  try {
    D.worlds = new Proxy({}, { get() { throw Error('실제 법칙 접근'); } });
    assert.deepEqual(D.reports.map(initial), expected);
    assert.equal(E.decisiveDesign(r, r.records, input), false);
    assert.equal(E.decisiveDesign(report(5), report(5).records, { water: 150 }), true);
  } finally { D.worlds = initialWorlds; }
  for (const possible of E.candidates(r, r.records)) {
    const extended = [...r.records, { input, result: E.predict(r, possible, input) }];
    assert.equal(E.assess(r, extended).verdict, possible.temp === '높음' && possible.light === D.any ? 'refute' : 'open');
  }
  // 주장한 물을 재지 않았으면 다른 수확량이 아무리 커도 반증할 수 없다.
  assert.equal(E.assess(report(5), [{ input: { water: 50 }, result: 1000 }]).verdict, 'open');
});

test('모순된 기록, 결정성 위반, 최고 수확량 동률은 콘텐츠 오류다', () => {
  for (const id of [1, 4, 5]) {
    const r = report(id), row = r.records[0];
    const result = id === 5 ? row.result + 1 : !row.result;
    assert.throws(() => E.assess(r, [...r.records, { input: row.input, result }]), /데이터 오류/);
  }
  assert.throws(() => E.assess(report(5), [...report(5).records, { input: { water: 150 }, result: 6 }]), /동률/);
});

test('2번의 두 새 조합은 모두 반증하며 사전 구별력은 다르다', () => {
  const blue = study(2, ore('파랑', '낮음')), red = study(2, ore('빨강', '높음'));
  assert.deepEqual([blue.result, blue.design, blue.verdict], [false, true, 'refute']);
  assert.deepEqual([red.result, red.design, red.verdict], [true, false, 'refute']);
});

test('4번에서 배터리와 모터를 구별하는 여덟 가지 검사를 모두 인정한다', () => {
  for (const input of E.allInputs(report(4))) {
    const s = study(4, input), hasMotor = input.parts.includes('모터');
    const splits = hasMotor !== input.parts.includes('배터리');
    assert.equal(s.result, hasMotor);
    assert.equal(s.verdict, splits ? 'trust' : 'open');
    assert.equal(s.design, splits);
  }
});

test('5번 마지막 수확, 8번 낮음·강함과 높음·약함을 구별한다', () => {
  assert.deepEqual(study(5, { water: 150 }), { result: 3, design: true, verdict: 'refute', candidateCount: null });
  assert.equal(E.candidates(report(8), report(8).records).length, 3);
  for (const light of D.fields.light.values) {
    assert.equal(study(8, ore(light, '낮음', '강함')).verdict, 'trust');
    assert.equal(study(8, ore(light, '낮음', '강함')).design, true);
    assert.equal(study(8, ore(light, '높음', '약함')).candidateCount, 2);
    assert.equal(study(8, ore(light, '높음', '약함')).verdict, 'open');
  }
});

test('어긋난 줄만 반례다. 식물은 주장한 양보다 많은 수확을 고른다', () => {
  for (const id of [3, 7]) {
    const r = report(id);
    assert.deepEqual(r.records.map((_, i) => E.isCounterexample(r, r.records, i)), [false, true]);
  }
  const r = report(5), records = [...r.records, { input: { water: 150 }, result: 3 }];
  assert.deepEqual(records.map((_, i) => E.isCounterexample(r, records, i)), [false, true, false]);
  const rr = report(2), more = [...rr.records, { input: ore('파랑', '낮음'), result: false }, { input: ore('빨강', '높음'), result: true }];
  assert.deepEqual(more.map((_, i) => E.isCounterexample(rr, more, i)), [false, false, true, true]);
});

const S = require('../week4/session.js');
function originalRun() {
  const log = S.newLog(D.reports[0]);
  return { version: 1, startedAt: log.startedAt, sound: true, view: 'review', logs: [log] };
}
const plan = {
  2: ore('빨강', '높음'), 4: { parts: ['배터리', '센서'] }, 5: { water: 150 }, 8: ore('파랑', '낮음', '강함')
};
function solve(log) {
  const r = S.definition(log);
  S.stamp(log, E.assess(r, log.records).verdict);
  if (log.phase === 'experiment') {
    S.experiment(log, plan[r.id]);
    S.stamp(log, E.assess(r, log.records).verdict);
  }
  if (log.phase === 'counter') S.counter(log, log.records.findIndex((_, i) => E.isCounterexample(r, log.records, i)));
  assert(log.completed);
}

test('아홉 보고서의 완주와 보호자 집계, 시각, 도장, 기록 스냅샷', () => {
  const run = originalRun();
  for (const r of D.reports) {
    const log = S.current(run);
    assert.equal(log.id, r.id);
    solve(log);
    assert(log.attempts[0].correct && !log.attempts[0].usedHint);
    assert.deepEqual(log.attempts[0].records, r.records);
    assert.deepEqual(log.initialRecords, r.records);
    assert.equal(log.lives, 3);
    assert(log.startedAt && log.endedAt && log.attempts.every(e => e.at));
    assert.notEqual(log.finalStamp, 'open');
    S.next(run);
  }
  assert.equal(run.view, 'archive');
  const exported = S.exportRun(run), stats = exported.summary;
  assert.deepEqual(stats.firstByVerdict, { trust: { correct: 3, total: 3 }, open: { correct: 4, total: 4 }, refute: { correct: 2, total: 2 } });
  assert.deepEqual([stats.experiments, stats.decisiveDesigns, stats.resolvedExperiments, stats.correctCounters], [4, 3, 4, 4]);
  assert.deepEqual([stats.withoutHints, stats.firstCorrectCompleted], [9, 9]);
  assert.equal(exported.endedAt, run.logs[8].endedAt);
  const second = exported.reports[1];
  assert.equal(second.judgmentCount, 2);
  assert.equal(second.experimentCount, 1);
  assert.equal(second.firstJudgment.records.length, 2);
  assert.equal(second.attempts[1].records.length, 3);
  assert.equal(second.experiments[0].decisiveByDesign, false);
  assert.equal(second.experiments[0].resolvedByOutcome, true);
});

for (const choice of Object.keys(E.stamps)) {
  test('한 도장만 누르는 경로는 완주할 수 없다 · ' + E.stamps[choice], () => {
    const run = originalRun();
    for (let i = 0; i < 48; i++) {
      const log = S.current(run);
      if (!log.lives) S.refill(log);
      if (log.phase === 'stamp') S.stamp(log, choice);
      if (log.phase === 'experiment') S.experiment(log, plan[log.id]);
      if (log.phase === 'counter') S.counter(log, 1);
      if (log.completed) S.next(run);
    }
    assert.equal(run.view, 'review');
    assert.equal(run.logs.length, choice === 'trust' ? 2 : 1);
    assert(S.current(run).livesLost > 3);
  });
}

test('첫 판정 오답을 고쳐도 최초 기록은 보존되고 힌트 없이 완료한 수와 구별된다', () => {
  const run = originalRun(), log = S.current(run);
  assert.equal(S.stamp(log, 'open').correct, false);
  assert.equal(log.lives, 2);
  assert.equal(log.notice, S.feedback.open);
  assert(!log.notice.includes(E.stamps.trust));
  solve(log);
  assert.equal(log.lives, 2);
  assert.equal(log.attempts[0].correct, false);
  assert.deepEqual([S.summarize(run).withoutHints, S.summarize(run).firstCorrectCompleted], [1, 0]);
  for (const r of D.reports) {
    for (const wrong of Object.keys(E.stamps).filter(v => v !== initial(r))) {
      const attempt = S.newLog(r);
      S.stamp(attempt, wrong);
      assert.equal(attempt.livesLost, 1);
      assert(!attempt.notice.includes(E.stamps[initial(r)]));
    }
  }
});

test('반례 오답만 차감하며, 소진·충전·재선택 뒤에도 모은 증거를 잃지 않는다', () => {
  const run = originalRun(); solve(S.current(run)); S.next(run);
  const log = S.current(run);
  S.stamp(log, 'open');
  S.experiment(log, plan[2]);
  S.stamp(log, 'refute');
  const snapshot = JSON.stringify(log.records);
  assert.equal(log.lives, 3);
  for (let i = 0; i < 3; i++) assert.equal(S.counter(log, 0).correct, false);
  assert.equal(log.notice, S.feedback.counter);
  assert.equal(log.lives, 0);
  assert.equal(S.counter(log, 2), undefined);
  S.refill(log);
  assert.equal(log.lives, 3);
  assert.equal(log.recharges, 1);
  assert.equal(JSON.stringify(log.records), snapshot);
  assert(run.logs[0].completed);
  assert(S.counter(log, 2).correct);
  assert.equal(log.counterexamples.length, 4);
  assert.equal(log.livesLost, 3);
});

test('반복과 미확정 실험을 거친 뒤에도 보류하고 새 조건을 확인할 수 있다', () => {
  let log = S.newLog(report(8));
  for (const input of [ore('파랑', '높음', '강함'), ore('빨강', '높음', '약함'), ore('빨강', '높음', '약함')]) {
    assert(S.stamp(log, 'open').correct);
    assert.equal(log.notice, S.feedback.again);
    const before = log.records.length;
    const exp = S.experiment(log, input);
    if (exp.repeated) {
      assert.equal(log.notice, S.feedback.repeat);
      assert.equal(log.records.length, before);
      assert.deepEqual(exp.before, exp.after);
      assert.equal(exp.decisiveByDesign, false);
    }
    assert.equal(exp.after.verdict, 'open');
    assert.equal(exp.resolvedByOutcome, false);
    log = JSON.parse(JSON.stringify(log));
    assert.equal(log.phase, 'stamp');
    assert.equal(log.lives, 3);
  }
  S.stamp(log, 'open');
  S.experiment(log, plan[8]);
  const observed = S.stamp(log, 'trust');
  assert(observed.correct && log.completed);
  assert.equal(log.experiments.length, 4);
  assert.equal(log.records.length, 5);
  assert.equal(log.livesLost, 0);
});

test('각 보고서의 모든 유효한 장치 입력은 그 결과만으로 재심사된다', () => {
  for (const r of D.reports.filter(r => initial(r) === 'open')) {
    for (const input of E.allInputs(r)) {
      const log = S.newLog(r);
      const s = study(r.id, input);
      S.stamp(log, 'open');
      const exp = S.experiment(log, input);
      assert.deepEqual([exp.result, exp.after.verdict, exp.decisiveByDesign], [s.result, s.verdict, s.design]);
      assert(S.stamp(log, s.verdict).correct);
      if (s.verdict === 'refute') {
        const index = log.records.findIndex((_, i) => E.isCounterexample(r, log.records, i));
        assert(S.counter(log, index).correct);
      }
      assert.equal(log.completed, s.verdict !== 'open');
      assert.equal(log.lives, 3);
    }
  }
  const log = S.newLog(report(4));
  S.stamp(log, 'open');
  const repeat = S.experiment(log, { parts: ['모터', '배터리'] });
  assert(repeat.repeated);
  assert.deepEqual(repeat.input.parts, ['배터리', '모터']);
});

test('수동 힌트의 단계·시각과 최초 판정 전후를 구별한다', () => {
  const run = originalRun(), first = S.current(run);
  assert.deepEqual(first.hints, []);
  S.hint(first); S.hint(first); S.hint(first);
  solve(first); S.next(run);
  assert(first.attempts[0].usedHint);
  assert.deepEqual(first.hints.map(h => h.level), [1, 2, 3]);
  assert(first.hints.every(h => h.at && h.phase === 'stamp'));
  const second = S.current(run);
  S.stamp(second, 'open'); S.hint(second);
  assert(!second.attempts[0].usedHint);
  assert.equal(second.hints[0].phase, 'experiment');
  S.experiment(second, plan[2]); solve(second);
  assert(second.attempts[1].usedHint);
  assert.equal(S.summarize(run).withoutHints, 0);
  assert.equal(S.summarize(run).firstCorrectCompleted, 2);
});

test('부적절한 시점의 중복 클릭이나 미완성 입력이 기록을 늘리지 않는다', () => {
  const log = S.newLog(report(4));
  assert.equal(S.experiment(log, plan[4]), undefined);
  S.stamp(log, 'open');
  assert.equal(S.stamp(log, 'open'), undefined);
  for (const input of [{}, { parts: [] }, { parts: ['모터', '모터'] }]) assert.equal(S.experiment(log, input), undefined);
  assert.equal(log.experiments.length, 0);
  S.experiment(log, plan[4]);
  assert.equal(S.experiment(log, plan[4]), undefined);
  S.stamp(log, 'trust');
  assert.equal(log.completed, true);
  assert.equal(S.stamp(log, 'trust'), undefined);
  assert.equal(log.attempts.length, 2);
});

test('연구원마다 실제로 맞는 주장과 틀린 주장이 있고 최초 도장도 둘 이상이다', () => {
  for (const author of Object.keys(D.researchers)) {
    const reports = D.reports.filter(r => r.author === author);
    assert(new Set(reports.map(initial)).size >= 2);
    const final = reports.map(r => E.assess(r, E.allInputs(r).map(input => ({ input, result: E.predict(r, D.worlds[r.id], input) }))).verdict);
    assert.deepEqual(new Set(final), new Set(['trust', 'refute']));
  }
});
