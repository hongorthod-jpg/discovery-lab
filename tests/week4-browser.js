// 선택 실행: Playwright와 Chromium이 있는 환경에서 node tests/week4-browser.js
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const URL = pathToFileURL(path.join(ROOT, 'week4/index.html')).href;
const KEY = 'discoveryLab.week4.v1';
const oldKeys = ['discoveryLab.v2', 'discoveryLab.week2.v1', 'discoveryLab.week3.v1'];
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

async function open(t, width = 1024, height = 768, init) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, offline: true });
  t.after(() => context.close());
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push('외부 요청 ' + req.url()); });
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(URL);
  await page.locator('.stamp').first().waitFor();
  return page;
}
async function original(t, width, height) {
  // 실제 이전 버전의 저장 형식에는 deck이 없다. 그 회차가 그대로 이어지는지 점검한다.
  const p = await open(t, width, height);
  const log = require('../week4/session.js').newLog(require('../week4/reports.js').reports[0]);
  await p.evaluate(([key, log]) => localStorage.setItem(key, JSON.stringify({
    version: 1, startedAt: log.startedAt, sound: true, view: 'review', logs: [log]
  })), [KEY, log]);
  await p.reload();
  return p;
}
async function click(page, selector) {
  await page.locator(selector).tap();
  // 저장 잠금에 대기 중인 실제 클릭이 끝난 다음 화면을 검사한다.
  await page.evaluate(async key => { if (navigator.locks) await navigator.locks.request(key, () => {}); }, KEY);
}
const act = (p, name) => click(p, `[data-act="${name}"]`);
const stamp = (p, choice) => click(p, `[data-act="stamp"][data-choice="${choice}"]`);
const row = (p, n) => click(p, `.row-pick[data-index="${n - 1}"]`);
const option = (p, key, value) => click(p, `.option[data-key="${key}"][data-value="${value}"]`);
const text = (p, selector) => p.locator(selector).innerText();
const saved = p => p.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
async function runExperiment(page, choices) {
  for (const [key, value] of choices) await option(page, key, value);
  await act(page, 'experiment');
  await page.locator('.stamp').first().waitFor();
}
async function gate(page) {
  await act(page, 'parent');
  const digits = (await text(page, 'label[for="answer"]')).match(/[0-9]+/g).map(Number);
  await page.locator('#answer').fill('99');
  await page.locator('#answer').press('Enter');
  assert.match(await text(page, '#gate-note'), /다시/);
  await page.locator('#answer').fill(String(digits[0] + digits[1]));
  await page.locator('#answer').press('Enter');
  await page.locator('.metrics').waitFor();
}
async function checkLayout(page) {
  const layout = await page.evaluate(() => ({
    inner: innerWidth, width: document.documentElement.scrollWidth,
    tooSmall: [...document.querySelectorAll('.stamp,.row-pick,.option,.run,.weeks a,.hint,.icon-button,[data-act="replay"]')]
      .filter(e => e.getClientRects().length).filter(e => e.offsetHeight < 44 || e.offsetWidth < 44).map(e => e.outerHTML.slice(0, 80)),
    brokenImages: [...document.images].filter(img => img.complete && !img.naturalWidth).map(img => img.src)
  }));
  assert(layout.width <= layout.inner, JSON.stringify(layout));
  assert.deepEqual(layout.tooSmall, []);
  assert.deepEqual(layout.brokenImages, []);
}

const initial = ['trust', 'open', 'refute', 'open', 'open', 'trust', 'refute', 'open', 'trust'];
const types = ['ore', 'ore', 'ore', 'robot', 'plant', 'plant', 'ore', 'ore', 'robot'];
for (const [width, height] of [[390, 844], [1024, 768]]) {
  test(`오프라인 실제 완주 · ${width}×${height} · 세 장비, 재판정, 도장, 문서함, JSON`, async t => {
    const page = await original(t, width, height);
    const portraits = {};
    for (let i = 0; i < initial.length; i++) {
      const id = i + 1, kind = types[i], choice = initial[i];
      assert.match(await text(page, '.folder-tab'), new RegExp(String(id).padStart(2, '0')));
      const rules = await text(page, '.premise');
      assert.match(rules, { ore: /하나일 수도, 여러 개일 수도/, robot: /고장 난 부품은 딱 하나!/, plant: /실험마다 새 씨앗/ }[kind]);
      if (kind === 'ore') assert.match(rules, /하나라도 맞지 않으면/);
      if (kind === 'ore') {
        const domain = await text(page, '.domains');
        assert(domain.includes('빨강/파랑') && domain.includes('낮음/높음'));
        assert.equal(domain.includes('약함/강함'), id === 7 || id === 8);
      }
      if (kind === 'robot') for (const part of ['배터리', '모터', '센서', '제어 칩']) assert(rules.includes(part));
      if (kind === 'plant') assert.match(rules, /50mL, 100mL, 150mL/);
      assert.equal(await page.locator('.equipment,.hint-note,.seal').count(), 0);
      assert(!/후보|설계상 결정적/.test(await text(page, '#stage')));
      assert.equal(await page.locator('.voice').count(), id === 8 ? 1 : 0);
      assert.equal(await page.locator('.terms').count(), kind === 'ore' ? 1 : 0);
      const author = await text(page, 'figcaption b'), art = await page.locator('.scientist').getAttribute('src');
      if (portraits[author]) assert.equal(art, portraits[author]); else portraits[author] = art;
      assert.equal(await page.locator('.scientist').getAttribute('class'), 'scientist');
      await checkLayout(page);
      await stamp(page, choice);
      if (choice === 'open') {
        assert.equal(await page.locator('.equipment').getAttribute('data-kind'), kind);
        assert(await page.locator('.run').isDisabled());
        await checkLayout(page);
        if (id === 2) {
          await runExperiment(page, [['light', '빨강'], ['temp', '높음']]);
          assert.match(await text(page, '.records tbody tr:last-child'), /빛남/);
          await stamp(page, 'refute');
          await row(page, 3);
        }
        if (id === 4) {
          await runExperiment(page, [['parts', '센서'], ['parts', '배터리']]);
          assert.match(await text(page, '.observed'), /작동 안 함/);
          await stamp(page, 'trust');
        }
        if (id === 5) {
          assert.equal(await page.locator('[data-key="light"]').count(), 0);
          assert.deepEqual(await page.locator('.option').evaluateAll(els => els.map(el => el.dataset.value)), ['50', '100', '150']);
          await runExperiment(page, [['water', '150']]);
          assert.match(await text(page, '.observed'), /열매 3개/);
          await stamp(page, 'refute');
          assert.match(await text(page, '.counter-prompt'), /3개/);
          await row(page, 2);
        }
        if (id === 8) {
          await runExperiment(page, [['light', '빨강'], ['temp', '높음'], ['wind', '약함']]);
          await stamp(page, 'open');
          assert.equal(await page.locator('.lives .full').count(), 3);
          assert.match(await text(page, '.notice'), /맞아요! 아직은 결론을 내릴 수 없어요/);
          await runExperiment(page, []);
          assert.equal(await page.locator('.records tbody tr').count(), 4);
          assert.match(await text(page, '.notice'), /이미 확인한 조건/);
          await stamp(page, 'open');
          await runExperiment(page, [['temp', '낮음'], ['wind', '강함']]);
          await stamp(page, 'trust');
        }
      } else if (choice === 'refute') {
        assert.match(await text(page, '.counter-prompt'), /어느 기록/);
        await checkLayout(page);
        await row(page, 2);
      }
      assert.equal(await page.locator('.stamp-print .seal').count(), 1);
      assert.equal(await page.locator('.stamp-print .seal').evaluate(el => getComputedStyle(el).animationName), 'imprint');
      assert.equal(await page.locator('.lives .full').count(), 3);
      assert.equal(await text(page, '#file-count'), id + '/9');
      await act(page, 'next');
    }
    assert.match(await text(page, '.finale h2'), /연구 보고서 심사 완료!/);
    assert.equal(await page.locator('.finale .seal').count(), 9);
    await page.reload();
    assert.equal(await page.locator('.finale .filed').count(), 9);
    await click(page, '[data-act="file"][data-id="5"]');
    assert.match(await text(page, '.file-review .seal'), /틀렸다/);
    assert.equal(await page.locator('.file-review .records tbody tr').count(), 3);
    await page.keyboard.press('Escape');
    await gate(page);
    assert.equal(await page.locator('.log').count(), 9);
    const metrics = await text(page, '.metrics');
    for (const fraction of ['3/3', '4/4', '2/2', '9/9']) assert(metrics.includes(fraction));
    const downloadEvent = page.waitForEvent('download');
    await act(page, 'download');
    const download = await downloadEvent;
    assert.match(download.suggestedFilename(), /^discovery-lab-week4-record-\d{8}\.json$/);
    const data = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
    assert.equal(data.week, 4);
    assert.deepEqual(data.reports.map(log => log.firstJudgment.choice), initial);
    assert.deepEqual(data.reports.map(log => log.judgmentCount), [1, 2, 1, 2, 2, 1, 1, 4, 1]);
    assert.equal(data.summary.experiments, 6);
    assert.equal(data.summary.decisiveDesigns, 3);
    assert.equal(data.summary.resolvedExperiments, 4);
    assert.equal(data.summary.correctCounters, 4);
    assert.equal(data.summary.repeats, 1);
    assert.equal(data.summary.withoutHints, 9);
    assert.equal(data.reports[1].experiments[0].decisiveByDesign, false);
    assert(data.reports[1].experiments[0].resolvedByOutcome);
    assert(data.endedAt);
    assert.match(await text(page, '.parent'), /보고서 8[\s\S]*최초 도장 ‘아직 알 수 없다’[\s\S]*보고서 9[\s\S]*최초 도장 ‘믿을 수 있다’/);
    await page.keyboard.press('Escape');
    await checkLayout(page);
    await act(page, 'replay');
    await act(page, 'confirm-replay');
    await page.reload();
    assert.equal(await text(page, '.folder-tab b'), '01');
    assert.equal(await text(page, '#file-count'), '0/9');
    assert.equal(await page.locator('.lives .full').count(), 3);
    await stamp(page, 'open');
    await gate(page);
    assert.equal(await page.locator('.log').count(), 1);
    assert.match(await text(page, '.metrics'), /0\/3/);
    const secondDownload = page.waitForEvent('download');
    await act(page, 'download');
    const latest = JSON.parse(await fs.readFile(await (await secondDownload).path(), 'utf8'));
    assert.notEqual(latest.startedAt, data.startedAt);
    assert.deepEqual(latest.reports.map(r => r.firstJudgment.choice), ['open']);
    assert.equal(latest.summary.completed, 0);
    assert(!JSON.stringify(latest).includes(data.startedAt));
  });
}

test('진행 중 다시 하기는 확인 뒤에만 현재 기록을 바꾸며 다른 탭의 보호자 화면도 갱신한다', async t => {
  const p = await original(t, 320, 640);
  await p.evaluate(keys => keys.forEach(key => localStorage.setItem(key, '그대로')), oldKeys);
  await act(p, 'sound');
  await stamp(p, 'trust'); await act(p, 'next');
  await act(p, 'hint'); await stamp(p, 'open');
  await runExperiment(p, [['light', '빨강'], ['temp', '높음']]);
  const previous = await saved(p);
  await act(p, 'replay');
  await click(p, '#dialog button.plain-button');
  assert.deepEqual(await saved(p), previous);
  assert.equal(await p.locator('.records tbody tr').count(), 3);

  const other = await p.context().newPage();
  await other.goto(URL); await gate(other);
  assert.equal(await other.locator('dialog .log').count(), 2);
  await act(p, 'replay'); await act(p, 'confirm-replay');
  await other.waitForFunction(() => !document.querySelector('dialog').open && document.querySelector('.folder-tab b').textContent === '01');
  assert.equal(await other.locator('dialog .log').count(), 0);
  await gate(other);
  assert.equal(await other.locator('dialog .log').count(), 1);
  await p.reload();
  const latest = await saved(p);
  assert.equal(latest.sound, false);
  assert.deepEqual(latest.logs.map(l => l.id), [1]);
  const log = latest.logs[0];
  assert.deepEqual(log.records, log.initialRecords);
  for (const key of ['attempts', 'experiments', 'counterexamples', 'hints']) assert.deepEqual(log[key], []);
  assert(!JSON.stringify(latest).includes(previous.startedAt));
  assert.deepEqual(await p.evaluate(keys => keys.map(k => localStorage.getItem(k)), oldKeys), oldKeys.map(() => '그대로'));
});

test('새 기록을 쓸 용량이 부족해도 새로고침으로 이전 기록이 돌아오지 않는다', async t => {
  const p = await open(t);
  await stamp(p, 'trust');
  await p.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await act(p, 'replay'); await act(p, 'confirm-replay');
  assert.equal(await saved(p), null);
  assert.equal(await text(p, '#file-count'), '0/9');
  await p.reload();
  assert.deepEqual((await saved(p)).logs[0].attempts, []);
});

test('작은 화면에서 오답·힌트·충전·반례와 단계별 새로고침을 거쳐 복구한다', async t => {
  const p = await original(t, 320, 640);
  await checkLayout(p);
  await act(p, 'hint'); assert.match(await text(p, '.hint-note'), /어떻게 됐어야/);
  await stamp(p, 'open');
  assert.equal(await p.locator('.lives .full').count(), 2);
  await stamp(p, 'trust'); await act(p, 'next');
  await stamp(p, 'open');
  await option(p, 'light', '파랑'); await p.reload();
  assert.equal(await p.locator('[data-value="파랑"]').getAttribute('aria-pressed'), 'true');
  await runExperiment(p, [['temp', '낮음']]); await p.reload();
  assert.equal(await p.locator('.records tbody tr').count(), 3);
  await stamp(p, 'refute');
  for (let i = 0; i < 3; i++) await row(p, 1);
  assert.equal(await p.locator('.lives .full').count(), 0);
  await p.reload(); await act(p, 'refill'); await p.reload();
  assert.equal(await p.locator('.row-pick').count(), 3);
  assert.equal(await text(p, '#file-count'), '1/9');
  await row(p, 3); await p.reload();
  await act(p, 'archive');
  assert.equal(await p.locator('#dialog .filed').count(), 2);
  assert.equal(await p.locator('#dialog .waiting').count(), 7);
  await p.keyboard.press('Escape');
  const logs = (await saved(p)).logs;
  assert.equal(logs[0].attempts[0].correct, false);
  assert(logs[0].completed && logs[0].attempts[0].usedHint);
  assert.equal(logs[1].hints.length, 0);
  assert.deepEqual([logs[1].livesLost, logs[1].recharges, logs[1].counterexamples.length], [3, 1, 4]);
  assert.deepEqual(logs[1].experiments[0].input, { light: '파랑', temp: '낮음' });
});

test('힌트 3단계는 확인한 조건만 안내하며 보호자 기록은 주차별로 지운다', async t => {
  const p = await original(t, 768, 1024);
  await p.evaluate(keys => keys.forEach(k => localStorage.setItem(k, '이전 주차 테스트')), oldKeys);
  await stamp(p, 'trust'); await act(p, 'next'); await stamp(p, 'open');
  await act(p, 'hint'); await act(p, 'hint');
  assert.match(await text(p, '.hint-note'), /다른 설명도/);
  await act(p, 'hint');
  assert.match(await text(p, '.hint-note'), /이미 확인한 조건/);
  assert.deepEqual((await saved(p)).logs[1].hints.map(e => e.level), [1, 2, 3]);
  await gate(p);
  await act(p, 'delete'); await act(p, 'cancel-delete');
  assert.equal((await saved(p)).logs.length, 2);
  await act(p, 'delete'); await act(p, 'confirm-delete');
  assert.equal(await saved(p), null);
  assert.deepEqual(await p.evaluate(keys => keys.map(k => localStorage.getItem(k)), oldKeys), oldKeys.map(() => '이전 주차 테스트'));
  await act(p, 'close'); await p.reload();
  assert.equal(await text(p, '#file-count'), '0/9');
});

test('저장소 접근이 막힌 브라우저에서 심사와 보호자 내려받기가 동작한다', async t => {
  const p = await open(t, 768, 1024, () => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('disabled', 'SecurityError'); } });
    Object.defineProperty(navigator, 'locks', { value: undefined });
  });
  await solveVisible(p); await act(p, 'next'); await solveVisible(p);
  await gate(p);
  assert.match(await text(p, '.warning'), /저장할 수 없어요/);
  const event = p.waitForEvent('download'); await act(p, 'download');
  const file = await event;
  const data = JSON.parse(await fs.readFile(await file.path(), 'utf8'));
  assert.equal(data.summary.completed, 2);
  await act(p, 'close'); await act(p, 'replay'); await act(p, 'confirm-replay');
  assert.equal(await text(p, '#file-count'), '0/9');
  await gate(p);
  assert.equal(await p.locator('.log').count(), 1);
});

test('두 탭에서 같은 판정을 동시에 눌러도 한 번만 기록된다', async t => {
  const left = await original(t), right = await left.context().newPage();
  await right.goto(URL);
  // 두 탭 모두 같은 보고서를 보고 누른 뒤에 저장 경쟁을 시작한다.
  await left.evaluate(key => new Promise(ready => {
    navigator.locks.request(key, () => new Promise(release => { window.releaseTestLock = release; ready(); }));
  }), KEY);
  const selector = '[data-act="stamp"][data-choice="trust"]';
  await Promise.all([left.locator(selector).click(), right.locator(selector).click()]);
  await left.evaluate(() => window.releaseTestLock());
  await Promise.all([left, right].map(p => p.locator('[data-act="next"]').waitFor()));
  assert.equal((await saved(left)).logs[0].attempts.length, 1);
  await act(right, 'next');
  await left.waitForFunction(() => document.querySelector('.folder-tab b').textContent === '02');
  assert.equal((await saved(left)).logs.length, 2);
});

test('기존 세 주차에서 4주차로, 4주차에서 이전 주차로 실제 이동한다', async t => {
  const p = await open(t, 390, 844);
  for (const [index, game] of ['index.html', 'week2/index.html', 'week3/index.html'].entries()) {
    await p.locator('.weeks a').nth(index).click();
    await p.locator('#goal').waitFor();
    assert.equal(p.url(), pathToFileURL(path.join(ROOT, game)).href);
    await p.locator('#wk4').click();
    await p.locator('.stamp').first().waitFor();
    assert.equal(p.url(), URL);
  }
});

// 보이는 주장과 표만 읽어 해결한다. 저장소와 실제 장치의 정답에는 접근하지 않는다.
async function solveVisible(p) {
  for (let step = 0; step < 20; step++) {
    const decision = await p.evaluate(() => {
      const E = Week4Engine, D = Week4Data;
      const kind = {광석:'ore',로봇:'robot',식물:'plant'}[document.querySelector('figcaption .subject').textContent.split(' ')[0]];
      const claim = document.querySelector('blockquote').textContent;
      const r = { kind };
      if (kind === 'ore') {
        r.fields = []; r.model = {};
        for (const el of document.querySelectorAll('.terms span')) {
          const [name,value] = el.textContent.split(' ');
          const field = Object.keys(D.fields).find(k => D.fields[k].name === name);
          r.fields.push(field); r.model[field] = value;
        }
      } else r.model = kind === 'plant' ? parseInt(claim.match(/[0-9]+/)[0]) : D.parts.find(part => claim.includes(part));
      const rows = [...document.querySelectorAll('.records tbody tr')].map(tr => {
        const cells = [...tr.querySelectorAll('td')].map(td => td.textContent);
        const result = tr.querySelector('.result').textContent;
        const input = kind === 'ore' ? Object.fromEntries(r.fields.map((k, i) => [k,cells[i]]))
          : kind === 'robot' ? { parts: cells[0].split(' + ') } : { water: parseInt(cells[0]) };
        return { input, result: kind === 'plant' ? Number(result.match(/[0-9]+/)[0]) : ['빛남','정상 작동'].includes(result) };
      });
      const verdict = E.assess(r, rows).verdict;
      const inputs = E.allInputs(r).filter(input => !rows.some(row => E.sameInput(r, row.input, input)));
      const input = inputs.find(v => E.decisiveDesign(r, rows, v)) || inputs[0];
      return { verdict, input, counter: rows.findIndex((_, i) => E.isCounterexample(r, rows, i)) };
    });
    await stamp(p, decision.verdict);
    if (decision.verdict === 'refute') await row(p, decision.counter + 1);
    if (decision.verdict !== 'open') return;
    for (const [key, value] of Object.entries(decision.input)) {
      if (key === 'parts') {
        for (const btn of await p.locator('[data-key="parts"]').all()) {
          if ((await btn.getAttribute('aria-pressed') === 'true') !== value.includes(await btn.getAttribute('data-value'))) {
            await option(p, key, await btn.getAttribute('data-value'));
          }
        }
      } else await option(p, key, value);
    }
    await act(p, 'experiment');
  }
  assert.fail('관측한 증거로 보고서를 끝낼 수 있어야 한다.');
}

test('새 보고서 두 묶음을 공개된 증거만으로 완주하고 다시 하기 전후 아홉 최초 도장을 비교한다', async t => {
  const p = await open(t, 390, 844);
  let previous = [];
  for (let play = 0; play < 2; play++) {
    for (let i = 0; i < 9; i++) {
      await solveVisible(p);
      assert.equal(await p.locator('.lives .full').count(), 3);
      await act(p, 'next');
    }
    const logs = (await saved(p)).logs, verdicts = logs.map(l => l.attempts[0].correctVerdict);
    assert(logs.every(l => l.completed));
    assert.equal(await p.locator('.finale .filed').count(), 9);
    if (play) assert(verdicts.every((v,i) => v !== previous[i]));
    else { await act(p,'replay'); await act(p,'confirm-replay'); await p.reload(); }
    previous = verdicts;
  }
});
