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
const key = 'discoveryLab.week5.v2';
const previousKeys = ['discoveryLab.v2', 'discoveryLab.week2.v1', 'discoveryLab.week3.v1', 'discoveryLab.week4.v1', 'discoveryLab.week5.v1'];
const monsterNames = { pond: '퐁당', glint: '반짝', pebble: '단단', ember: '불씨', aqua: '아쿠아곤', wing: '썬더윙',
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
  if (init) await context.addInitScript(init, previousKeys);
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  p.on('request', request => { if (/^https?:/.test(request.url())) errors.push('외부 요청 ' + request.url()); });
  t.after(() => assert.deepEqual(errors, []));
  p.setDefaultTimeout(6500);
  await p.goto(motion ? address.split('?')[0] : address);
  await control(p, 'monster').first().waitFor();
  return p;
}
async function readSave(p) { return p.evaluate(k => JSON.parse(localStorage.getItem(k)), key); }
async function checkLayout(p) {
  const display = await p.evaluate(() => {
    const gameControls = [...document.querySelectorAll(
      '[data-act=monster],[data-act=slot],[data-act=depart],[data-act=guess],[data-act=ability],[data-act=again],' +
      '[data-act=stamp],[data-act=unknown],[data-act=memo],[data-act=predict],[data-act=check-prediction]'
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
const journalRows = p => p.locator('main .records tbody tr');
const roster = {
  pond: ['swim'], glint: ['light'], pebble: ['strong'], ember: ['fire'], aqua: ['swim', 'strong'],
  wing: ['fly', 'light'], magma: ['fire', 'strong'], neon: ['swim', 'light'],
  phoenix: ['fire', 'fly'], crystal: ['strong', 'light']
};
const abilities = { swim: '헤엄', light: '빛', strong: '힘', fly: '비행', fire: '불' };

// 화면의 공개된 기록에서만 결론과 다음 비교를 찾는다. 게임의 정답이나 판정 함수를 읽지 않는다.
const canOpen = (team, ability) => team.some(id => roster[id].includes(ability));
function possible(domain, rows) {
  const options = domain.filter(a => rows.every(row => canOpen(row.team, a) === row.open));
  assert(options.length, '공개된 모든 관측에는 가능한 답이 있다');
  return options;
}
function teams(ids) {
  return ids.flatMap((id, i) => ids.slice(i + 1).map(other => [id, other]));
}
async function visibleRows(p) {
  const rows = await journalRows(p).evaluateAll(elements => elements.map(row => {
    const cells = [...row.querySelectorAll('th,td')];
    return { text: row.innerText, value: cells.at(-1)?.innerText || '' };
  }));
  return rows.flatMap(({ text, value }) => {
    const team = Object.keys(roster).filter(id => text.includes(monsterNames[id]));
    if (!team.length) return [];
    assert.equal(team.length, 2, text);
    assert.match(value, /열|닫/);
    return [{ team, open: !/안\s*열|열리지 않|닫/.test(value) }];
  });
}
async function shownTeamAbilities(p) {
  const labels = await p.locator('.team-union .ability').allInnerTexts();
  return labels.map(label => Object.keys(abilities).find(id => label.includes(abilities[id]))).sort();
}
async function submit(p, ability) {
  await tap(p, 'guess');
  await tap(p, 'ability', ability);
}
async function pickTeam(p, team) {
  for (const id of team) await tap(p, 'monster', id);
}
async function depart(p, team) {
  await pickTeam(p, team);
  await tap(p, 'depart');
}
async function domain(p) {
  const ids = await control(p, 'memo').evaluateAll(els => els.map(el => el.dataset.id));
  assert(ids.length >= 3 && ids.every(id => abilities[id]), '공개된 능력 표');
  return ids;
}
function splitTeam(options, ids, seen) {
  const unused = teams(ids).filter(team => !seen.some(row => team.every(id => row.team.includes(id))));
  const splits = unused.map(team => {
    const opened = options.filter(a => canOpen(team, a)).length;
    return { team, smallerBranch: Math.min(opened, options.length - opened) };
  }).sort((a, b) => b.smallerBranch - a.smallerBranch);
  assert(splits[0]?.smallerBranch, '다른 공개 능력을 구별하는 새 팀이 있다');
  return splits[0].team;
}
async function solveAdaptive(p) {
  const choices = await domain(p);
  for (let day = 0; day <= choices.length; day++) {
    const rows = await visibleRows(p);
    const options = possible(choices, rows);
    if (options.length === 1) {
      await submit(p, options[0]);
      await control(p, 'next').waitFor();
      return options[0];
    }
    if (await control(p, 'again').count()) await tap(p, 'again');
    const ids = await control(p, 'monster').evaluateAll(els => els.map(el => el.dataset.id));
    const team = splitTeam(options, ids, rows);
    await depart(p, team);
    const current = await visibleRows(p);
    assert.equal(current.length, rows.length + 1, '두 몬스터의 원정 결과는 한 줄');
    assert(team.every(id => current.at(-1).team.includes(id)));
    const inside = options.filter(a => canOpen(team, a)).length;
    assert.equal(current.at(-1).open, inside > options.length - inside, '큰 후보 집합이 남으며 동률이면 닫힌다');
  }
  assert.fail('원정 횟수가 능력 수를 넘었다');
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

async function premise(p) {
  const rules = await p.locator('.premise').innerText();
  assert.match(rules, /두 마리/);
  assert.match(rules, /한 가지|하나/);
  assert.match(rules, /한 마리라도/);
}
async function toggleSelected(p, ids) {
  await pickTeam(p, ids);
  return control(p, 'monster').evaluateAll(elements => elements
    .filter(el => el.getAttribute('aria-pressed') === 'true').map(el => el.dataset.id).sort());
}
async function refillIfEmpty(p) {
  const button = control(p, 'refill');
  if (await button.count()) await tap(p, 'refill');
}
function traceOtherStorage(keys) {
  if (!location.pathname.includes('/week5/')) return;
  const raw = {
    get: Storage.prototype.getItem, set: Storage.prototype.setItem, remove: Storage.prototype.removeItem,
    clear: Storage.prototype.clear
  };
  if (!raw.get.call(sessionStorage, 'test.seeded')) {
    for (const k of keys) raw.set.call(localStorage, k, JSON.stringify({ synthetic: k, version: 1, id: 'previous-child-test' }));
    raw.set.call(sessionStorage, 'test.seeded', '1');
  }
  const ops = JSON.parse(raw.get.call(sessionStorage, 'test.ops') || '[]');
  function observe(op, k) {
    ops.push([op, k]);
    raw.set.call(sessionStorage, 'test.ops', JSON.stringify(ops));
  }
  for (const [method, original] of [['getItem', raw.get], ['setItem', raw.set], ['removeItem', raw.remove]]) {
    Storage.prototype[method] = function (k, ...rest) {
      if (this === localStorage && keys.includes(k)) observe(method, k);
      return original.call(this, k, ...rest);
    };
  }
  Storage.prototype.clear = function () {
    if (this === localStorage) observe('clear', '*');
    return raw.clear.call(this);
  };
  window.inspectOldSaves = () => ({
    ops, contents: keys.map(k => JSON.parse(raw.get.call(localStorage, k)))
  });
}

test('두 마리 팀 선택·취소·교체와 복원, 팀의 결과 한 줄, 공개 증거로 제출', async t => {
  const p = await open(t, { width: 390, height: 844 });
  assert(await control(p, 'depart').isDisabled());
  assert.deepEqual(await toggleSelected(p, ['pond']), ['pond']);
  assert.deepEqual(await shownTeamAbilities(p), []);
  assert(await control(p, 'depart').isDisabled());
  assert.deepEqual(await toggleSelected(p, ['glint', 'pebble']), ['glint', 'pebble']);
  assert.deepEqual(await shownTeamAbilities(p), ['light', 'strong']);
  assert(await control(p, 'depart').isEnabled());
  assert.deepEqual(await toggleSelected(p, ['glint']), ['pebble']);
  assert(await control(p, 'depart').isDisabled());
  assert.deepEqual(await toggleSelected(p, ['pond']), ['pebble', 'pond']);
  await p.reload();
  assert.deepEqual(await toggleSelected(p, []), ['pebble', 'pond']);
  await tap(p, 'depart');
  const result = await visibleRows(p);
  assert.deepEqual(result.map(r => [r.team.sort(), r.open]), [[['pebble', 'pond'], false]]);
  await p.reload();
  assert.deepEqual(await visibleRows(p), [{ team: ['pond', 'pebble'], open: false }]);
  await tap(p, 'again');
  await pickTeam(p, ['pond', 'pebble']);  // 같은 팀을 반대 순서로 선택한다.
  if (await control(p, 'depart').isEnabled()) await tap(p, 'depart');
  assert.match(await screen(p), /이미 다녀온 팀/);
  assert.equal((await visibleRows(p)).length, 1);
  const selected = await toggleSelected(p, []);
  await toggleSelected(p, selected);
  await depart(p, ['pond', 'glint']);
  assert.deepEqual(possible(await domain(p), await visibleRows(p)), ['fire']);
  await submit(p, 'fire');
  await control(p, 'next').waitFor();
});

test('다른 주차와 v1의 기록에는 처음 열기부터 삭제까지 접근하지 않는다', async t => {
  const p = await open(t, { width: 768, height: 1024 }, traceOtherStorage);
  await tap(p, 'monster', 'pond');
  await p.reload();
  await gate(p);
  const before = await download(p);
  const original = await readSave(p);
  assert.equal(before.version, 2);
  assert(!JSON.stringify(before).includes('previous-child-test'));
  await tap(p, 'delete');
  await p.keyboard.press('Escape');
  assert.deepEqual(await readSave(p), original);
  if (!(await control(p, 'download').count())) await gate(p);
  await tap(p, 'delete'); await tap(p, 'confirm-delete');
  if (await p.locator('#dialog[open]').count()) await tap(p, 'close');
  await p.reload();
  assert.deepEqual(await toggleSelected(p, []), []);
  const { ops, contents } = await p.evaluate(() => window.inspectOldSaves());
  assert.deepEqual(ops, []);
  assert.deepEqual(contents.map(item => item.synthetic), previousKeys);
});

test('저장이 차단되어도 팀 원정과 보호자 JSON은 동작한다', async t => {
  const p = await open(t, { width: 768, height: 1024 }, () => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await solveAdaptive(p);
  await tap(p, 'next');
  await gate(p);
  assert.match(await p.locator('#dialog').innerText(), /저장할 수 없|저장되지 않|저장.*실패/);
  const exported = await download(p);
  assert.deepEqual([exported.week, exported.version], [5, 2]);
  assert(exported.latest);
});

test('실제 연출 도중 팀을 바꿀 수 없고 두 마리의 결과는 한 줄만 남는다', async t => {
  const p = await open(t, { width: 768, height: 1024 }, null, true);
  await depart(p, ['pond', 'glint']);
  await control(p, 'skip').waitFor();
  assert.equal(await control(p, 'guess').count(), 0);
  assert.equal(await control(p, 'again').count(), 0);
  await tap(p, 'skip');
  const rows = await visibleRows(p);
  assert.deepEqual(rows, [{ team: ['pond', 'glint'], open: false }]);
  await control(p, 'guess').waitFor();
});

test('증거 부족 잠금, 빠른 재제출, 무료 생명과 답이 정해진 뒤의 원정을 따로 기록한다', async t => {
  const p = await open(t, { width: 390, height: 844 });
  await tap(p, 'hint'); await tap(p, 'hint'); await tap(p, 'hint');
  await tap(p, 'memo', 'fire');
  await submit(p, 'fire');
  assert.match(await screen(p), /증거.*부족|아직.*4개/);
  assert(await control(p, 'guess').isDisabled());
  await depart(p, ['pond', 'glint']);
  const rows = await visibleRows(p);
  await submit(p, 'swim');
  assert.match(await screen(p), /기록과 안 맞|어긋/);
  await tap(p, 'guess');
  assert.equal(await p.locator('#dialog .flash .records:visible').count(), 1);
  assert(await control(p, 'ability', 'swim').isEnabled(), '기록을 다시 보는 동안에도 제출을 막지 않는다');
  await tap(p, 'ability', 'swim');
  await tap(p, 'refill');
  assert.deepEqual(await visibleRows(p), rows);
  await tap(p, 'again');
  await depart(p, ['pond', 'pebble']);
  assert.deepEqual(possible(await domain(p), await visibleRows(p)), ['fire']);
  await tap(p, 'again');
  await depart(p, ['pebble', 'ember']);
  await submit(p, 'fire');
  await control(p, 'next').waitFor();
  await gate(p);
  const { latest } = await download(p);
  const [log] = latest.missions;
  const [entry] = log.entries;
  assert.deepEqual(entry.submissions.map(s => s.outcome), ['insufficient', 'conflict', 'conflict', 'success']);
  assert.equal(entry.submissions[2].quickRetry, true);
  assert.equal(entry.extraAfterSolved, 1);
  assert.equal(log.recharges, 1);
  assert.equal(log.livesLost, 3);
  assert.deepEqual(log.hints.map(h => h.level), [1, 2, 3]);
});

const journalFixtures = [
  { author: '리피', answer: 'fire', rows: [[['aqua', 'neon'], false], [['wing', 'crystal'], false]] },
  { author: '그루박', answer: 'light', rows: [[['neon', 'crystal'], true], [['wing', 'phoenix'], true]] },
  { author: '옥토박사', answer: 'fly', rows: [[['magma', 'phoenix'], true], [['aqua', 'neon'], false],
    [['neon', 'crystal'], false], [['aqua', 'wing'], true]] },
  { author: '크리스', answer: 'fire', rows: [[['aqua', 'wing'], false]] }
];
const proposals = [
  { team: ['magma', 'crystal'], stamp: 'no', open: true },
  { team: ['aqua', 'neon'], stamp: 'yes', open: true, prediction: true },
  { team: ['phoenix', 'wing'], stamp: 'yes', open: false },
  { team: ['aqua', 'magma'], stamp: 'no', open: true }
];

async function lives(p) {
  const label = await p.locator('[aria-label^="남은 생명"]').first().getAttribute('aria-label');
  return Number(label.match(/\d+/)[0]);
}
function assertRows(observed, expected) {
  assert.deepEqual(observed.map(r => [r.team.slice().sort(), r.open]), expected.map(([ids, value]) => [ids.slice().sort(), value]));
}
async function predict(p, branch, id) {
  await p.locator('[data-act=predict][data-branch="' + branch + '"][data-id="' + id + '"]:visible').tap();
  await p.evaluate(k => navigator.locks.request(k, () => {}), key);
}
async function journals(p, errors, fixtures = journalFixtures) {
  for (const [book, fixture] of fixtures.entries()) {
    await premise(p);
    assert((await screen(p)).includes(fixture.author));
    for (let i = 0; i < fixture.rows.length; i++) {
      const current = fixture.rows.slice(0, i + 1);
      assertRows(await visibleRows(p), current);
      const count = possible(await domain(p), await visibleRows(p)).length;
      if (i + 1 < fixture.rows.length) {
        assert(count > 1);
        if (book === 0 && i === 0 && errors) {
          await checkLayout(p);
          await tap(p, 'hint'); await tap(p, 'hint');
          const initialLives = await lives(p);
          await tap(p, 'guess');
          assert.match(await screen(p), /증거.*부족|기록에 맞는 능력/);
          assert.equal(await lives(p), initialLives - 1);
          assertRows(await visibleRows(p), current);
        }
        await tap(p, 'unknown');
        if (book === 2 && i === 1) await p.reload();
      } else {
        assert.equal(count, 1);
        if (book === 0 && errors) {
          const before = await lives(p);
          await tap(p, 'unknown');
          assert.equal(await lives(p), before - 1);
          assertRows(await visibleRows(p), current);
          await submit(p, 'swim');
          assertRows(await visibleRows(p), current);
          assert.equal(await lives(p), before - 2);
          await refillIfEmpty(p);
        }
        await submit(p, fixture.answer);
        await tap(p, 'next');
      }
    }
  }
}
async function twoPossibilities(p, tryUninformative, order = [1, 2]) {
  const cases = {
    1: { rows: [[['aqua', 'crystal'], false]], team: ['aqua', 'wing'], answer: 'fly' },
    2: { rows: [[['neon', 'crystal'], true], [['magma', 'phoenix'], false]], team: ['aqua', 'magma'], answer: 'swim' }
  };
  for (const id of order) {
    await premise(p);
    const item = cases[id];
    assertRows(await visibleRows(p), item.rows);
    if (tryUninformative && id === 1) {
      await depart(p, ['phoenix', 'magma']);
      assert.deepEqual(possible(await domain(p), await visibleRows(p)), ['fly', 'fire']);
      await tap(p, 'again');
    }
    await depart(p, item.team);
    await submit(p, item.answer); await tap(p, 'next');
  }
}
async function judgeProposals(p, errors, fixtures = proposals) {
  for (const [index, entry] of fixtures.entries()) {
    await premise(p);
    assertRows(await visibleRows(p), [[['wing', 'neon'], false]]);
    assert.equal(await control(p, 'stamp').count(), 2);
    if (index === 0) {
      await checkLayout(p);
      if (errors) { await tap(p, 'hint'); await tap(p, 'hint'); }
    }
    if (errors && index < 2) {
      const before = await lives(p);
      await tap(p, 'stamp', entry.stamp === 'yes' ? 'no' : 'yes');
      assert.equal(await lives(p), before - 1);
      assert.match(await screen(p), /남은.*능력.*이 팀/);
      assertRows(await visibleRows(p), [[['wing', 'neon'], false]]);
    }
    await tap(p, 'stamp', entry.stamp);
    if (entry.prediction) {
      await checkLayout(p);
      const before = await lives(p);
      await predict(p, 'open', errors ? 'fire' : 'strong');
      await p.reload();
      const remembered = p.locator('[data-act=predict][data-branch=open][data-id="' + (errors ? 'fire' : 'strong') + '"]');
      assert.equal(await remembered.getAttribute('aria-pressed'), 'true');
      assert(await control(p, 'check-prediction').isDisabled());
      await predict(p, 'closed', 'fire');
      await tap(p, 'check-prediction');
      if (errors) {
        assert.equal(await lives(p), before);
        assert.equal(await control(p, 'next').count(), 0);
        await predict(p, 'open', 'strong');
        await predict(p, 'closed', 'fire');
        await tap(p, 'check-prediction');
      }
    }
    assertRows(await visibleRows(p), [[['wing', 'neon'], false], [entry.team, entry.open]]);
    await tap(p, 'next');
  }
}
const expectedLengths = [1, 1, 4, 2, 4, 1];
for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }]) {
  test('공개된 팀 기록으로 여섯 미션 완주 · ' + viewport.width + '×' + viewport.height + ' 오프라인', async t => {
    const errors = viewport.width === 390;
    const p = await open(t, viewport);
    await checkLayout(p);
    await premise(p);
    await tap(p, 'sound');
    assert.equal((await readSave(p)).latest.sound, false);
    await solveAdaptive(p); await tap(p, 'next');
    await premise(p);
    await checkLayout(p);
    await solveAdaptive(p); await tap(p, 'next');
    await journals(p, errors);
    await twoPossibilities(p, errors);
    await judgeProposals(p, errors);
    await premise(p);
    assert.match(await screen(p), /힌트 없이/);
    assert.equal(await control(p, 'hint').count(), 0);
    await solveAdaptive(p); await tap(p, 'next');
    await p.reload();
    assert.match(await screen(p), /원정 일지|탐험 일지/);
    await gate(p);
    const export1 = await download(p);
    const { latest } = export1;
    assert.deepEqual([export1.week, export1.version], [5, 2]);
    assert(latest.endedAt);
    assert.deepEqual(latest.missions.map(m => m.entries.length), expectedLengths);
    const byMission = latest.missions.map(m => m.entries.flatMap(e => e.expeditions || []).length);
    assert.deepEqual(byMission, [2, 3, 0, errors ? 3 : 2, 0, 3]);
    const firstCave = latest.missions[0].entries[0];
    assert(firstCave.noPassSuccess);
    assert.equal(firstCave.sentWithAnswer, false);
    assert.equal(latest.missions[5].hints.length, 0);
    assert.equal(latest.summary.completed, 6);
    assert.equal(latest.summary.withoutHints, errors ? 3 : 5);
    assert(latest.summary.legendCompleted);
    assert.equal(latest.summary.firstCorrectCompleted, errors ? 4 : 6);
    assert.deepEqual(latest.summary.decisiveTeams, { chosen: 2, total: errors ? 3 : 2 });
    assert.deepEqual(latest.summary.journalCounts, { correct: 9, early: Number(errors), late: Number(errors), conflict: Number(errors) });
    assert.equal(latest.summary.firstPrediction.openCorrect, !errors);
    assert.equal(latest.summary.firstPrediction.closedCorrect, true);
    for (const type of ['yes', 'no']) assert.deepEqual(latest.summary.firstStamps[type], { correct: errors ? 1 : 2, total: 2 });
    const original = await readSave(p);
    await tap(p, 'close');
    await tap(p, 'replay');
    await p.keyboard.press('Escape');
    assert.deepEqual(await readSave(p), original);
    await tap(p, 'replay'); await tap(p, 'confirm-replay');
    await control(p, 'depart').waitFor();
    const replay = await readSave(p);
    assert.equal(replay.version, 2);
    const previous = original.latest.order;
    const changed = replay.latest.order;
    for (const group of ['journals', 'cases', 'proposals']) {
      assert.deepEqual([...changed[group]].sort(), [...previous[group]].sort());
      assert(changed[group].every((id, i) => id !== previous[group][i]));
    }
    await tap(p, 'monster', 'pond');
    await gate(p);
    const again = await download(p);
    assert.deepEqual(again.first.missions, latest.missions);
    assert.deepEqual(again.first.summary, latest.summary);
    assert.equal(again.latest.missions.length, 1);
    assert.notEqual(again.first.startedAt, again.latest.startedAt);
    await tap(p, 'history', 'first');
    assert.match(await p.locator('#dialog').innerText(), /전설의 동굴/);
    await tap(p, 'history', 'latest');
    assert.doesNotMatch(await p.locator('#dialog').innerText(), /전설의 동굴.*완료/);
    await tap(p, 'close');
    if (!errors) {
      await tap(p, 'monster', 'pond');  // 이 회차에서 보호자 화면을 열기 전 선택한 한 마리를 뺀다.
      await solveAdaptive(p); await tap(p, 'next');
      await solveAdaptive(p); await tap(p, 'next');
      await journals(p, false, changed.journals.map(id => journalFixtures[id - 1]));
      await twoPossibilities(p, false, changed.cases);
      await judgeProposals(p, false, changed.proposals.map(id => proposals[id - 1]));
      assert.equal(await control(p, 'hint').count(), 0);
    }
    await tap(p, 'replay'); await tap(p, 'confirm-replay');
    await p.reload(); await gate(p);
    const third = await download(p);
    assert.deepEqual(third.first, again.first);
    assert.notEqual(third.latest.startedAt, again.latest.startedAt);
    assert(!JSON.stringify(third).includes(String(again.latest.startedAt)), '중간 회차는 남기지 않는다');
  });
}

test('이전 네 주차와 새 게임 사이를 실제 링크로 왕복한다', async t => {
  const p = await open(t, { width: 390, height: 844 });
  for (const week of [1, 2, 3, 4]) {
    const target = pathToFileURL(path.join(root, week === 1 ? 'index.html' : 'week' + week + '/index.html'));
    await p.getByRole('link', { name: new RegExp(week + '주차') }).tap();
    await p.waitForURL(url => url.pathname === target.pathname);
    await p.getByRole('link', { name: /5주차/ }).tap();
    await control(p, 'monster').first().waitFor();
    assert.equal(new URL(p.url()).pathname, new URL(address).pathname);
  }
});

test('합계가 같은 서로 다른 팀은 그대로 출발하며 보호자 기록에만 비교가 남는다', async t => {
  const p = await open(t, { width: 390, height: 844 });
  await solveAdaptive(p); await tap(p, 'next');
  await pickTeam(p, ['aqua', 'neon']);
  assert.deepEqual(await shownTeamAbilities(p), ['light', 'strong', 'swim'], '두 마리가 가진 헤엄이 한 번만 나온다');
  await tap(p, 'depart'); await tap(p, 'again');
  await depart(p, ['aqua', 'crystal']);
  assertRows(await visibleRows(p), [[['aqua', 'neon'], true], [['aqua', 'crystal'], true]]);
  assert.doesNotMatch(await screen(p), /같은 능력이|능력이 같|능력 합계가 같|같은 팀이에요/);
  const remaining = teams(['aqua', 'wing', 'magma', 'neon', 'phoenix', 'crystal'])
    .filter(pair => ![['aqua', 'neon'], ['aqua', 'crystal']].some(sent => pair.every(id => sent.includes(id))));
  for (const team of remaining) {
    await tap(p, 'again');
    await depart(p, team);
  }
  const observed = await visibleRows(p);
  assert.equal(observed.length, 15, '서로 다른 팀 15개를 모두 보낼 수 있다');
  const only = possible(await domain(p), observed);
  assert.equal(only.length, 1);
  await submit(p, only[0]);
  await gate(p);
  const data = await download(p);
  const entries = data.latest.missions[1].entries[0].expeditions;
  assert.equal(entries.length, 15);
  const start = entries.slice(0, 2);
  assert.deepEqual(start.map(e => e.sameAbilitiesAsEarlier), [false, true]);
  assert.deepEqual(start.map(e => e.isInformative), [true, false]);
});

test('다른 탭에 남은 이전 팀 선택이 재시작된 탐험 기록으로 넘어오지 않는다', async t => {
  const first = await open(t, { width: 768, height: 1024 });
  await tap(first, 'monster', 'pond');
  const other = await first.context().newPage();
  await other.goto(address);
  await control(other, 'monster', 'glint').waitFor();
  assert.deepEqual(await toggleSelected(other, []), ['pond']);
  await tap(first, 'replay');
  await first.evaluate(k => new Promise(ready => {
    navigator.locks.request(k, () => new Promise(release => { window.releaseTestLock = release; ready(); }));
  }), key);
  try {
    await control(first, 'confirm-replay').tap();
    await control(other, 'monster', 'glint').tap();
  } finally {
    await first.evaluate(() => window.releaseTestLock());
  }
  await first.evaluate(k => navigator.locks.request(k, () => {}), key);
  const saved = await readSave(first);
  assert.deepEqual(saved.first.logs[0].entries[0].selected, ['pond']);
  assert.deepEqual(saved.latest.logs[0].entries[0].selected, []);
  await other.waitForFunction(() => !document.querySelector('[data-act=monster][aria-pressed=true]'));
});
