// 새 회차의 공개 기록, 실제 장치와 이전 저장본 호환성을 확인한다. 실사용자 기록은 사용하지 않는다.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const D = require('../week4/reports.js');
const E = require('../week4/engine.js');
const S = require('../week4/session.js');

// 각 후보마다 모든 실험의 예측을 벡터로 만들어, 공개된 관측만으로 주장과 대조한다.
function possibleLaws(report) {
  if (report.kind === 'robot') return D.parts;
  let laws = [{}];
  for (const key of report.fields) {
    const options = [D.any, ...D.fields[key].values];
    laws = laws.flatMap(law => options.map(value => ({ ...law, [key]: value })));
  }
  return laws.filter(law => Object.values(law).some(value => value !== D.any));
}
function predict(report, model, input) {
  if (report.kind === 'robot') return input.parts.includes(model);
  if (report.kind === 'plant') return model[input.water];
  return Object.entries(model).every(([key, value]) => value === D.any || value === input[key]);
}
function independentVerdict(report, rows) {
  if (report.kind === 'plant') {
    const fruit = new Map(rows.map(row => [row.input.water, row.result]));
    const claimed = fruit.get(report.model);
    if (fruit.has(report.model) && [...fruit.values()].some(n => n > claimed)) return 'refute';
    return fruit.size === D.waters.length ? 'trust' : 'open';
  }
  const remaining = possibleLaws(report).filter(model => rows.every(r => predict(report, model, r.input) === r.result));
  assert(remaining.length > 0);
  if (!rows.every(r => predict(report, report.model, r.input) === r.result)) return 'refute';
  return remaining.length === 1 ? 'trust' : 'open';
}
function contradicts(report, rows, row) {
  if (report.kind !== 'plant') return predict(report, report.model, row.input) !== row.result;
  const claimed = rows.find(r => r.input.water === report.model);
  return !!claimed && row.result > claimed.result;
}
function visibleVerdicts(reports) { return reports.map(r => independentVerdict(r, r.records)); }

test('4주차 120회 연속 다시 하기 · 아홉 번호 모두 새 도장, 2+2 추가 실험, 모든 가능한 입력과 반례', () => {
  let previous = { logs: [S.newLog(D.reports[0])] }; // 원래 고정 보고서로 진행하던 저장본
  for (let play = 0; play < 120; play++) {
    const run = S.newRun(previous), reports = S.reportsFor(run), verdicts = visibleVerdicts(reports);
    const old = visibleVerdicts(S.reportsFor(previous));
    assert(verdicts.every((value, i) => value !== old[i]));
    assert.deepEqual(['trust', 'open', 'refute'].map(v => verdicts.filter(x => x === v).length), [3, 4, 2]);
    const resolved = [], authors = new Map();
    for (const [i, report] of reports.entries()) {
      assert.equal(report.id, i + 1);
      assert.equal(!!report.voice, i >= 7);
      const inputs = E.allInputs(report), world = run.deck.worlds[report.id];
      if (report.kind === 'plant') assert.equal(new Set(Object.values(world)).size, 3);
      const full = inputs.map(input => ({ input, result: predict(report, world, input) }));
      const final = independentVerdict(report, full);
      assert.notEqual(final, 'open');
      for (const row of report.records) assert.equal(row.result, predict(report, world, row.input));
      for (const observation of full) {
        const rows = [...report.records, observation];
        assert.equal(E.predict(report, world, observation.input), observation.result);
        assert.equal(E.assess(report, rows).verdict, independentVerdict(report, rows));
        for (const [j, row] of rows.entries()) assert.equal(E.isCounterexample(report, rows, j), contradicts(report, rows, row));
      }
      if (verdicts[i] === 'open') resolved.push(final);
      else assert.equal(final, verdicts[i]);
      if (!authors.has(report.author)) authors.set(report.author, { initial: new Set(), final: new Set() });
      authors.get(report.author).initial.add(verdicts[i]);
      authors.get(report.author).final.add(final);
      // 실제 세션에 새 입력을 한 번에 하나씩 보내서 모든 기록을 보존한 채 완주한다.
      const log = S.current(run);
      while (!log.completed) {
        const verdict = independentVerdict(report, log.records);
        assert(S.stamp(log, verdict, run).correct);
        if (verdict === 'refute') {
          const index = log.records.findIndex(row => contradicts(report, log.records, row));
          assert(index >= 0 && S.counter(log, index, run).correct);
        } else if (verdict === 'open') {
          const input = inputs.find(v => !log.records.some(r => E.sameInput(report, v, r.input)));
          assert(input);
          const event = S.experiment(log, input, run);
          assert.equal(event.result, predict(report, world, input));
        }
      }
      assert.equal(log.finalStamp, final);
      assert.equal(log.livesLost, 0);
      S.next(run);
    }
    assert.deepEqual(resolved.sort(), ['refute', 'refute', 'trust', 'trust']);
    assert.equal(authors.size, Object.keys(D.researchers).length);
    for (const { initial, final } of authors.values()) { assert(initial.size > 1); assert.equal(final.size, 2); }
    const exported = S.exportRun(run);
    assert.equal(exported.summary.withoutHints, 9);
    assert.deepEqual(exported.reports.map(log => log.firstJudgment.correctVerdict), verdicts);
    assert(!('worlds' in exported) && !('deck' in exported));
    previous = run;
  }
});

const keys = ['', 'discoveryLab.v2', 'discoveryLab.week2.v1', 'discoveryLab.week3.v1'];
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

// 브라우저에서 실제로 활성화한 장치와 판정을 읽는다. 무작위 생성기를 대체하지 않는다.
function inspectWeek(week) {
  if (week === 1) return DL.ORES.map(ore => {
    const rows = DL.combos(ore).map(vals => ({ vals, r: DL.glows(ore, vals) }));
    return { answer: ore.law, rows, remaining: DL.consistentLaws(ore, rows), outcome: DL.judge(ore, rows, ore.law).outcome };
  });
  if (week === 2) {
    const run = RL.state().run;
    return [...run.levels, run.bonus].map((stage, i) => {
      const def = RL.LEVELS[i] || RL.BONUS;
      const log = { ...stage, cases: [] };
      return stage.opening.map(() => {
        const c = RL.pickCase(def, log);
        log.cases.push(c);
        const allowed = RL.initialCandidates(def, c);
        c.tests = [{ parts: [c.fault], works: true }];
        return { answer: c.fault, symptom: c.symptom, allowed, remaining: RL.candidates(def, c), outcome: RL.judge(def, c, c.fault).outcome };
      });
    });
  }
  return GH.PLANTS.map(p => {
    const rows = GH.allConds(p).map(input => ({ ...input, fruit: GH.yieldOf(p, input) }));
    return { answer: p.answer, rows, outcome: GH.judge(p, rows, p.answer).outcome };
  });
}
function verifyCases(week, cases) {
  if (week === 1) {
    cases.forEach(({ answer, rows, remaining, outcome }, i) => {
      const terms = Object.entries(answer).filter(([, value]) => value !== -1);
      assert.equal(terms.length, i === 3 ? 2 : 1);
      assert(rows.every(r => r.r === terms.every(([key, v]) => r.vals[key] === v)));
      assert.deepEqual(remaining, [answer]);
      assert.equal(outcome, '연구 성공');
    });
  } else if (week === 2) {
    assert.deepEqual(cases.map(s => s.length), [1, 1, 1, 1, 2, 1]);
    for (const { answer, allowed, remaining, outcome } of cases.flat()) {
      assert(allowed.includes(answer));
      assert.deepEqual(remaining, [answer]); assert.equal(outcome, '수리 성공');
    }
    assert.notEqual(cases[4][0].answer, cases[4][1].answer);
    assert.notEqual(cases[4][0].symptom, cases[4][1].symptom);
  } else {
    cases.forEach(({ answer, rows, outcome }, i) => {
      const top = rows.filter(r => r.fruit === Math.max(...rows.map(r => r.fruit)));
      assert.equal(outcome, '연구 성공');
      if (!i) assert.deepEqual(answer, { water: top[0].water });
      if (i === 1 || i === 2) {
        const byLight = l => rows.filter(r => r.light === l);
        const change = byLight(4).map(r => byLight(8).find(s => s.water === r.water).fruit - r.fruit);
        assert.equal(new Set(change).size, 1);
        assert.equal(top.length, i === 1 ? 1 : 2);
        assert.equal(new Set(top.map(r => r.water)).size, 1);
        assert.deepEqual(answer, { water: top[0].water, light: i === 1 ? top[0].light : 'same' });
      }
      if (i === 3) {
        const best = l => rows.filter(r => r.light === l).sort((a, b) => b.fruit - a.fruit)[0].water;
        assert.notEqual(best(4), best(8)); assert.deepEqual(answer, { w4: best(4), w8: best(8) });
      }
    });
    assert.equal(new Set(cases.slice(0, 3).map(p => p.answer.water)).size, 3);
  }
}

test('1~3주차 이전 버전의 진행·힌트는 복구하고 지난 회차 기록은 삭제한다', async t => {
  const ctx = await browser.newContext({ offline: true, reducedMotion: 'reduce' });
  t.after(() => ctx.close());
  const expected = {
    1: [{ light: -1, temp: 1 }, { light: 1, temp: -1, wind: -1 }, { light: -1, temp: -1, wind: 1 }, { light: 0, temp: -1, wind: 1 }],
    3: [{ water: 100 }, { water: 150, light: 8 }, { water: 50, light: 'same' }, { w4: 100, w8: 150 }]
  };
  for (const week of [1, 2, 3]) {
    const p = await ctx.newPage();
    const directory = week === 1 ? '.' : 'week' + week;
    await p.goto(pathToFileURL(path.resolve(__dirname, '..', directory, 'index.html')).href + '?fast=1');
    await p.locator('#stage [data-act=hint]').click();
    const original = await stored(p, week);
    const marker = 'synthetic-archived-run-' + week;
    await p.evaluate(([key, week, marker]) => {
      const state = JSON.parse(localStorage.getItem(key));
      if (week === 1) delete state.run.laws;
      if (week === 2) [...state.run.levels, state.run.bonus].forEach(l => { delete l.opening; });
      if (week === 3) delete state.run.recipes;
      state.history.push({ id: marker });
      localStorage.setItem(key, JSON.stringify(state));
    }, [keys[week], week, marker]);
    await p.reload(); await p.locator('#goal').waitFor();
    const restored = await stored(p, week);
    assert.equal(restored.run.id, original.run.id);
    assert(!JSON.stringify(restored).includes(marker));
    const firstLog = [
      null, r => r.ores[0], r => r.levels[0].cases[0], r => r.plants[0]
    ][week];
    assert.deepEqual(firstLog(restored.run).hints, firstLog(original.run).hints);
    assert.equal(firstLog(restored.run).hints.length, 1);
    if (week === 2) assert.equal(firstLog(restored.run).fault, firstLog(original.run).fault);
    else assert.deepEqual(answers(week, await p.evaluate(inspectWeek, week)), expected[week]);
    await restart(p);
    const next = await stored(p, week);
    assert.deepEqual(firstLog(next.run).hints, []);
    if (week === 2) assert.notEqual(firstLog(next.run).fault, firstLog(original.run).fault);
    else answers(week, await p.evaluate(inspectWeek, week)).forEach((a, i) => assert.notDeepEqual(a, expected[week][i]));
    await p.close();
  }
});
const answers = (week, cases) => (week === 2 ? cases.flat() : cases).map(c => c.answer);
const stored = (page, week) => page.evaluate(key => JSON.parse(localStorage.getItem(key)), keys[week]);
async function restart(page) {
  await page.locator('#restart').click();
  await page.locator('[data-act=ryes]').click();
}
for (const week of [1, 2, 3]) {
  test(week + '주차 실제 브라우저에서 32회 다시 하기 · 새 정답, 이전 탭, 새로고침, 보호자 JSON', async t => {
    const ctx = await browser.newContext({ offline: true, reducedMotion: 'reduce', viewport: { width: 800, height: 1000 } });
    t.after(() => ctx.close());
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    const url = pathToFileURL(path.resolve(__dirname, '..', week === 1 ? '.' : 'week' + week, 'index.html')).href + '?fast=1';
    await p.goto(url); await p.locator('#goal').waitFor();
    const oldTab = await ctx.newPage();
    await oldTab.goto(url); await oldTab.locator('#goal').waitFor();
    let previous = null, oldTime;
    for (let n = 0; n <= 32; n++) {
      const cases = await p.evaluate(inspectWeek, week);
      verifyCases(week, cases);
      const values = answers(week, cases);
      if (previous) values.forEach((value, i) => assert.notDeepEqual(value, previous[i]));
      previous = values;
      if (!n) {
        await p.locator('#stage [data-act=hint]').click();
        const first = await stored(p, week);
        oldTime = first.run.startedAt;
        await p.locator('#restart').click(); await p.locator('[data-act=rno]').click();
        assert.deepEqual(await stored(p, week), first);
      }
      if (n === 1) {
        const id = (await stored(p, week)).run.id;
        await oldTab.waitForFunction(([w, id]) => {
          const api = [null, window.DL, window.RL, window.GH][w];
          return api && api.state().run.id === id;
        }, [week, id]);
        await oldTab.close();
      }
      if (n < 32) await restart(p);
    }
    const latest = await stored(p, week);
    assert.deepEqual(latest.history, []);
    assert(!JSON.stringify(latest).includes(oldTime));
    await p.reload(); await p.locator('#goal').waitFor();
    assert.deepEqual(answers(week, await p.evaluate(inspectWeek, week)), previous);
    await p.locator('#gear').click();
    const [a, b] = (await p.locator('#overlay b').first().innerText()).match(/\d+/g).map(Number);
    await p.locator('#gateIn').fill(String(a + b)); await p.locator('[data-act=gateOk]').click();
    const pending = p.waitForEvent('download');
    await p.locator('[data-act=pdown]').click();
    const data = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    assert.deepEqual(data.previousRuns, []);
    assert.equal(data.current.startedAt, latest.run.startedAt);
    assert(!JSON.stringify(data).includes(oldTime));
    assert.deepEqual(errors, []);
  });
}
