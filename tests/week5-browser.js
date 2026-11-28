// 인터넷을 끈 Chromium에서 실제 버튼, 기록 표, 저장 및 다운로드를 검증한다.
// 실행: node tests/week5-browser.js
'use strict';
const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const address = pathToFileURL(path.join(root, 'week5', 'index.html')).href + '?fast=1';
const key = 'discoveryLab.week5.v1';
const previousKeys = ['discoveryLab.v2', 'discoveryLab.week2.v1', 'discoveryLab.week3.v1', 'discoveryLab.week4.v1'];
const monsterNames = { pond: '퐁당', glint: '반짝', pebble: '단단', aqua: '아쿠아곤', wing: '썬더윙',
  magma: '마그마록', neon: '네온프로그', phoenix: '피닉스', crystal: '크리스탈론' };
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

function control(page, action, id) {
  const extra = id === undefined ? '' : '[data-id="' + id + '"]';
  return page.locator('[data-act="' + action + '"]' + extra + ':visible');
}
async function tap(page, action, id) {
  await control(page, action, id).first().tap();
  // 저장 잠금에서 대기 중인 입력도 UI 검사 전에 반영한다.
  await page.evaluate(async k => { if (navigator.locks) await navigator.locks.request(k, () => {}); }, key);
}
async function open(t, viewport, init, motion = false) {
  const context = await browser.newContext({ viewport, offline: true, hasTouch: true, reducedMotion: motion ? 'no-preference' : 'reduce' });
  t.after(() => context.close());
  if (init) await context.addInitScript(init);
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  p.on('request', request => { if (/^https?:/.test(request.url())) errors.push('외부 요청 ' + request.url()); });
  t.after(() => assert.deepEqual(errors, []));
  p.setDefaultTimeout(6500);
  await p.goto(motion ? address.split('?')[0] : address);
  await control(p, 'monster', 'pond').waitFor();
  return p;
}
async function readSave(p) { return p.evaluate(k => JSON.parse(localStorage.getItem(k)), key); }
async function checkLayout(p) {
  const display = await p.evaluate(() => {
    const gameControls = [...document.querySelectorAll(
      '[data-act=monster],[data-act=slot],[data-act=depart],[data-act=guess],[data-act=ability],[data-act=again],' +
      '[data-act=stamp],[data-act=repair],[data-act=memo],[data-act=imagine]'
    )].filter(el => el.getClientRects().length);
    return {
      width: document.documentElement.scrollWidth, viewport: innerWidth,
      small: gameControls.filter(el => el.offsetWidth < 44 || el.offsetHeight < 44)
        .map(el => [el.dataset.act, el.innerText, el.offsetWidth, el.offsetHeight]),
      missingNames: gameControls.filter(el => !el.textContent.trim() && !el.getAttribute('aria-label')).map(el => el.dataset.act),
      broken: [...document.images].filter(el => el.complete && !el.naturalWidth).map(el => el.src)
    };
  });
  assert(display.width <= display.viewport, JSON.stringify(display));
  assert.deepEqual(display.small, [], '명령·몬스터·판정 버튼은 가로세로 44px 이상');
  assert.deepEqual(display.missingNames, []);
  assert.deepEqual(display.broken, []);
}
const screen = p => p.locator('main').innerText();
const records = p => p.locator('main .records tbody').innerText();
async function premise(p) {
  assert.match(await p.locator('.premise').innerText(), /딱 한 가지 능력/);
}
async function depart(p, ids) {
  for (const id of ids) await tap(p, 'monster', id);
  await tap(p, 'depart');
  await p.waitForFunction(name => [...document.querySelectorAll('.records tbody tr')].some(row => row.textContent.includes(name)),
    monsterNames[ids.at(-1)]);
  await control(p, 'guess').first().waitFor();
}
async function submit(p, ability) {
  await tap(p, 'guess');
  await tap(p, 'ability', ability);
}
async function finish(p, ability) {
  await submit(p, ability);
  await control(p, 'next').waitFor();
  await tap(p, 'next');
}
async function gate(p) {
  await tap(p, 'parent');
  await p.locator('#answer:visible').waitFor();
  const nums = (await p.locator('label[for=answer]').innerText()).match(/(\d+)\s*\+\s*(\d+)/);
  assert(nums, '덧셈으로 보호자 화면에 들어간다');
  await p.locator('#answer').fill('99');
  await tap(p, 'unlock');
  assert.equal(await control(p, 'download').count(), 0);
  await p.locator('#answer').fill(String(Number(nums[1]) + Number(nums[2])));
  await tap(p, 'unlock');
  await control(p, 'download').waitFor();
}
async function download(p) {
  const pending = p.waitForEvent('download');
  await tap(p, 'download');
  const file = await pending;
  assert.match(file.suggestedFilename(), /\.json$/i);
  return JSON.parse(await fs.readFile(await file.path(), 'utf8'));
}

const reviews = [
  { stamp: 'yes', monsters: ['aqua', 'wing', 'neon'], open: ['aqua'] },
  { stamp: 'no', monsters: ['aqua', 'neon', 'crystal'], open: [], repair: 'wing' },
  { stamp: 'no', monsters: ['aqua', 'wing', 'phoenix'], open: ['aqua'], repair: 'magma' },
  { stamp: 'yes', monsters: ['magma', 'wing', 'crystal'], open: [] },
  { stamp: 'no', monsters: ['aqua', 'neon', 'phoenix', 'crystal'], open: ['phoenix'], repair: 'wing' }
];
async function assertOutcomes(p, monsters, opened) {
  const rows = p.locator('main .records tbody tr');
  const results = await rows.allTextContents();
  assert.equal(results.length, monsters.length);
  for (const [index, id] of monsters.entries()) {
    assert(results[index].includes(monsterNames[id]), JSON.stringify(results));
    const result = await rows.nth(index).locator('td').last().innerText();
    const closed = /안\s*열|열리지 않/.test(result);
    assert.equal(closed, !opened.includes(id), monsterNames[id] + ' · ' + result);
    if (!closed) assert.match(result, /열/);
  }
}

for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }]) {
  test('오프라인 전체 원정과 작전 심사 · ' + viewport.width + '×' + viewport.height, async t => {
    const p = await open(t, viewport);
    await premise(p);
    await checkLayout(p);
    await tap(p, 'sound');
    assert.equal((await readSave(p)).sound, false);
    assert(await control(p, 'depart').isDisabled());
    await tap(p, 'monster', 'pond');
    await p.reload();
    assert.equal((await readSave(p)).sound, false);
    assert(await control(p, 'depart').isEnabled(), '새로고침 직후에도 채운 명령 칸으로 출발할 수 있다');
    await tap(p, 'slot');
    assert(await control(p, 'depart').isDisabled(), '채운 칸을 누르면 뺄 수 있다');
    await depart(p, ['pond', 'glint']);
    await assertOutcomes(p, ['pond', 'glint'], []);
    await p.reload();
    await control(p, 'again').waitFor();
    await assertOutcomes(p, ['pond', 'glint'], []);
    assert.equal(await control(p, 'guess').count(), 1);
    await finish(p, 'strong');

    await premise(p);
    assert.equal(await control(p, 'monster').count(), 6);
    await checkLayout(p);
    await depart(p, ['aqua', 'wing', 'neon']);
    await assertOutcomes(p, ['aqua', 'wing', 'neon'], []);
    await finish(p, 'fire');

    await premise(p);
    assert.match(await records(p), /어제[\s\S]*피닉스/);
    await control(p, 'monster', 'phoenix').tap({ force: true });
    await p.locator('main').getByText('이미 다녀왔어요.', { exact: true }).waitFor();
    assert(await control(p, 'depart').isDisabled());
    await depart(p, ['aqua', 'magma']);
    await assertOutcomes(p, ['phoenix', 'aqua', 'magma'], ['aqua']);
    await finish(p, 'swim');

    const usualStamp = viewport.width < 600 ? 'yes' : 'no';
    for (const [index, review] of reviews.entries()) {
      await premise(p);
      await checkLayout(p);
      assert.equal(await control(p, 'stamp').count(), 2);
      assert.doesNotMatch(await records(p), /문 열림|안 열림/, '도장을 찍기 전에는 시연 결과를 볼 수 없다');
      if (index === 0) {
        const evidence = await records(p);
        await tap(p, 'hint'); await tap(p, 'hint');
        await tap(p, 'imagine', 'fire');
        await tap(p, 'imagine', 'swim');
        assert.equal(await records(p), evidence, '상상한 패턴이 실제 기록에 섞이지 않는다');
        await tap(p, 'hint');
      }
      if (usualStamp !== review.stamp) {
        await tap(p, 'stamp', usualStamp);
        assert.match(await screen(p), /다시 생각해 볼까/);
        if (await control(p, 'refill').count()) await tap(p, 'refill');
      }
      await tap(p, 'stamp', review.stamp);
      await control(p, review.repair ? 'repair' : 'next').first().waitFor();
      await assertOutcomes(p, review.monsters, review.open);
      if (review.repair) {
        if (index === 1) {
          await p.reload();
          await control(p, 'repair', 'phoenix').waitFor();
          await tap(p, 'repair', 'phoenix');
          await control(p, 'repair', review.repair).waitFor();
          assert.match(await records(p), /피닉스/);
          assert.equal(await control(p, 'next').count(), 0);
        }
        await tap(p, 'repair', review.repair);
      }
      await tap(p, 'next');
    }
    assert.match(await screen(p), /원정 일지/);
    await p.reload();
    assert.match(await screen(p), /원정 일지/);
    await gate(p);
    const report = await download(p);
    assert.equal(report.week, 5);
    assert.equal(report.missions.length, 4);
    assert.deepEqual(report.missions.slice(0, 3).map(l => l.found), ['strong', 'fire', 'swim']);
    for (const mission of report.missions.slice(0, 3)) {
      assert.equal(mission.expeditions.length, 1);
      const [day] = mission.expeditions;
      assert(day.decisiveByDesign && day.resolvedByOutcome && day.full);
      assert(day.decision.elapsedMs >= 0 && day.decision.choice === 'guess');
      assert.equal(mission.livesLost, 0);
    }
    assert.deepEqual(report.missions.slice(0, 3).map(l => l.noPassSuccess), [true, true, false]);
    assert.deepEqual(report.missions.slice(0, 3).map(l => l.sentWithAnswer), [false, false, true]);
    assert.equal(report.summary.completed, 4);
    assert.equal(report.summary.withoutHints, 3);
    assert.equal(report.summary.firstCorrectCompleted, 3);
    assert.equal(report.summary.firstSubmissionSuccess, 3);
    assert.equal(report.summary.firstStamps[usualStamp].correct, usualStamp === 'yes' ? 2 : 3);
    assert.equal(report.summary.firstStamps[usualStamp === 'yes' ? 'no' : 'yes'].correct, 0);
    const judged = report.missions[3].reviews;
    assert.deepEqual(judged.map(r => r.stamps[0].choice), Array(5).fill(usualStamp));
    assert.deepEqual(judged.map(r => r.stamps.at(-1).choice), reviews.map(r => r.stamp));
    assert.deepEqual(judged[0].imagined.map(e => e.pattern), [[false, false, false], [true, false, true]]);
    assert.deepEqual(judged[1].repairs.map(e => [e.monster, e.sufficient, e.after]),
      [['phoenix', false, 2], ['wing', true, 1]]);
    const previous = await readSave(p);
    await tap(p, 'close');
    await tap(p, 'replay');
    await p.keyboard.press('Escape');
    assert.deepEqual(await readSave(p), previous);
    await tap(p, 'replay'); await tap(p, 'confirm-replay');
    await control(p, 'depart').waitFor();
    assert(await control(p, 'depart').isDisabled());
    await gate(p);
    const latest = await download(p);
    assert.notEqual(latest.startedAt, report.startedAt);
    assert.equal(latest.summary.completed, 0);
    assert.equal(latest.missions.length, 1);
    assert.deepEqual(latest.missions[0].submissions, []);
    assert.deepEqual(latest.missions[0].expeditions, []);
    assert.equal(latest.summary.noPassSuccess, false);
    assert(!JSON.stringify(latest).includes(String(report.startedAt)));
    await tap(p, 'close');
    // 새 문은 실제로 다른 능력에 열린다. 보호자 데이터나 숨은 정답을 읽지 않고 원정대로 푼다.
    await depart(p, ['pond', 'glint']);
    const display = await p.locator('.records tbody tr td:last-child').allTextContents();
    const pass = display.findIndex(value => !/안\s*열|열리지 않/.test(value));
    assert(pass === 0 || pass === 1);
    await finish(p, pass === 0 ? 'swim' : 'light');
  });
}

test('한 마리씩 원정, 근거 없는 제출, 빠른 재제출, 생명 충전, 결론이 난 뒤 한 번 더 원정', async t => {
  const p = await open(t, { width: 390, height: 844 });
  await tap(p, 'hint'); await tap(p, 'hint'); await tap(p, 'hint');
  await tap(p, 'memo', 'strong');
  await submit(p, 'strong');
  assert.match(await screen(p), /3개/);
  assert(await control(p, 'guess').isDisabled());
  await depart(p, ['pond']);
  await submit(p, 'swim');
  assert.match(await screen(p), /퐁당/);
  await submit(p, 'swim');
  await control(p, 'refill').waitFor();
  const evidence = await records(p);
  await tap(p, 'refill');
  assert.equal(await records(p), evidence);
  await tap(p, 'again');
  await depart(p, ['glint']);
  await tap(p, 'again');
  await depart(p, ['pebble']);
  await assertOutcomes(p, ['pond', 'glint', 'pebble'], ['pebble']);
  await finish(p, 'strong');
  await depart(p, ['aqua']);
  await tap(p, 'again');
  await depart(p, ['wing']);
  await finish(p, 'fire');
  await depart(p, ['neon']);
  await tap(p, 'again');
  await depart(p, ['wing']);
  await finish(p, 'swim');
  await gate(p);
  const report = await download(p);
  const first = report.missions[0];
  assert.deepEqual(first.submissions.map(s => s.outcome), ['insufficient', 'conflict', 'conflict', 'success']);
  assert(first.submissions[2].quickRetry);
  assert.equal(first.livesLost, 3);
  assert.equal(first.recharges, 1);
  assert.equal(first.resolvedDay, 2);
  assert.equal(first.conclusionDay, 3);
  assert.equal(first.extraAfterSolved, 1);
  assert.equal(report.summary.extraAfterSolved, 1);
  assert.deepEqual(first.hints.map(h => h.level), [1, 2, 3]);
  assert.deepEqual(first.memoLog.map(m => [m.ability, m.crossed, m.agreesWithEvidence]), [['strong', true, false]]);
  assert(first.expeditions.every(day => !day.full));
  assert.deepEqual(report.missions.slice(0, 3).map(l => l.expeditions.length), [3, 2, 2]);
});

test('저장소가 차단되어도 원정을 진행하고 보호자 JSON을 받는다', async t => {
  const p = await open(t, { width: 768, height: 1024 }, () => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await depart(p, ['pond', 'glint']);
  await finish(p, 'strong');
  await gate(p);
  assert.match(await p.locator('#dialog').innerText(), /저장할 수 없|저장되지 않|저장.*실패/);
  const report = await download(p);
  assert(report.missions[0].noPassSuccess && report.missions[0].endedAt);
});

test('5주차 기록만 확인 후 삭제하고 각 주차의 실제 링크로 왕복한다', async t => {
  const p = await open(t, { width: 390, height: 844 });
  await p.evaluate(keys => keys.forEach(k => localStorage.setItem(k, '이전 주차 테스트')), previousKeys);
  await depart(p, ['pond']);
  await gate(p);
  const beforeDelete = await readSave(p);
  await tap(p, 'delete');
  await p.keyboard.press('Escape');
  assert.deepEqual(await readSave(p), beforeDelete);
  await gate(p); await tap(p, 'delete'); await tap(p, 'confirm-delete');
  assert.deepEqual(await p.evaluate(keys => keys.map(k => localStorage.getItem(k)), previousKeys), previousKeys.map(() => '이전 주차 테스트'));
  if (await p.locator('#dialog[open]').count()) await tap(p, 'close');
  await control(p, 'monster', 'pond').waitFor();
  assert.doesNotMatch(await records(p), /퐁당/);
  for (const week of [1, 2, 3, 4]) {
    const target = week === 1 ? 'index.html' : 'week' + week + '/index.html';
    const file = path.join(root, target);
    await p.getByRole('link', { name: new RegExp(week + '주차') }).tap();
    await p.waitForURL(url => url.pathname === pathToFileURL(file).pathname);
    await p.getByRole('link', { name: /5주차/ }).tap();
    await control(p, 'monster', 'pond').waitFor();
    assert.equal(new URL(p.url()).pathname, new URL(address).pathname);
  }
});

test('원정 연출 도중에는 명령을 고칠 수 없고 결과를 본 뒤에 결론을 고른다', async t => {
  const p = await open(t, { width: 768, height: 1024 }, null, true);
  const closed = await p.locator('.hero .gate').getAttribute('src');
  await tap(p, 'monster', 'pebble'); await tap(p, 'monster', 'pond');
  await tap(p, 'depart');
  await control(p, 'skip').waitFor();
  assert.equal(await control(p, 'again').count(), 0);
  assert.equal(await control(p, 'guess').count(), 0);
  assert.equal(await control(p, 'slot').count(), 0);
  await tap(p, 'skip');
  await assertOutcomes(p, ['pebble', 'pond'], ['pebble']);
  assert.equal(await p.locator('.hero .gate').getAttribute('src'), closed);
  await submit(p, 'strong');
  await control(p, 'next').waitFor();
  assert.equal(await p.locator('.hero .gate').getAttribute('src'), closed + '#open');
  assert.match(await screen(p), /1일 만에 알아냈어요/);
});

test('다른 탭에서 새로 시작하면 이전 탭의 연출이 예전 플레이를 복원하지 않는다', async t => {
  const left = await open(t, { width: 768, height: 1024 }, undefined, true);
  const right = await left.context().newPage();
  await right.goto(left.url());
  await tap(left, 'monster', 'pond');
  await tap(left, 'monster', 'glint');
  await tap(left, 'depart');
  await control(right, 'again').waitFor();
  await tap(right, 'replay'); await tap(right, 'confirm-replay');
  await control(left, 'monster', 'pond').waitFor();
  const fresh = await readSave(right);
  await tap(left, 'monster', 'pebble');
  await right.waitForFunction(k => JSON.parse(localStorage.getItem(k)).logs[0].plan[0] === 'pebble', key);
  await left.reload();
  assert.equal((await readSave(left)).id, fresh.id);
  assert.equal((await readSave(left)).logs[0].expeditions.length, 0);
  assert.equal((await readSave(left)).logs[0].plan[0], 'pebble');
  assert.doesNotMatch(await records(left), /퐁당|반짝/);
});
