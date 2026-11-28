// 개발자용 자동 점검. 게임 실행에는 필요 없다.  실행: node tests/playthrough.js
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?fast=1';
const shots = process.env.SHOTS;
let fails = 0;
function ok(c, m) { console.log((c ? '  ok  ' : '  FAIL ') + m); if (!c) fails++; }

async function until(page, sel) {           // 대사를 넘기며 sel이 누를 수 있을 때까지 기다린다
  for (let i = 0; i < 400; i++) {
    const ready = await page.evaluate(s => { const e = document.querySelector('#stage ' + s); return !!e && !e.disabled && !document.querySelector('#stage').classList.contains('wait'); }, sel);
    if (ready) return;
    const nx = await page.$('#tb [data-act=skip]') || await page.$('#tb [data-act=next]');
    if (nx) await nx.click().catch(() => {}); else await page.waitForTimeout(25);
  }
  throw new Error('멈춤: ' + sel + ' @ ' + await page.evaluate(() => DL.state().run.pos));
}
async function tap(page, sel) { await until(page, sel); await page.click('#stage ' + sel); }
const set = (p, a, b) => tap(p, `[data-k=a][data-v=${a}]`).then(() => tap(p, `[data-k=b][data-v=${b}]`));

async function design(page, base, a, b, pred) {
  await tap(page, `[data-act=base][data-i="${base}"]`);
  await set(page, a, b); await tap(page, '[data-act=run]'); await tap(page, `[data-act=pred][data-v=${pred}]`);
}
async function judge(page, v) { await tap(page, `[data-act=judge][data-v=${v}]`); }

// kind: 'one' 목적에 맞게 하나만 바꾸는 아이 / 'both' 두 조건을 한꺼번에 바꾸는 아이 / 'notyet' 계속 "아직 몰라요"만 고르는 아이
const pick = (p, k, v) => tap(p, `[data-k=${k}][data-v=${v}]`);
async function playM1(page, kind) {
  await tap(page, '[data-act=start], [data-act=fresh]');
  await tap(page, `[data-act=ans][data-v=${kind === 'both' ? 'both' : 'unknown'}]`);
  await set(page, 'D', kind === 'both' ? 'R' : 'L'); await tap(page, '[data-act=run]');
  await tap(page, `[data-act=ans][data-v=${kind === 'both' ? 'go' : 'wait'}]`);
  // 처음 장비 만져 보기 (카드는 보이지 않아야 한다)
  await set(page, 'R', 'H'); await tap(page, '[data-act=run]'); await page.waitForFunction(() => DL.state().run.log.m1.freeExperiments.length === 1);
  if (await page.$('#stage .card')) throw new Error('처음 자유 조작에서 카드가 보임');
  await tap(page, '[data-act=nextStep]');
  // 시범: 온도만 바꾸기 (조명은 잠겨 있어야 한다)
  await tap(page, '[data-act=run]'); await pick(page, 'b', 'H');
  if (!(await page.$eval('#stage [data-k=a][data-v=B]', e => e.disabled))) throw new Error('시범에서 조명이 잠기지 않음');
  await tap(page, '[data-act=run]');
  await tap(page, `[data-act=ans][data-v=${kind === 'both' ? 'both' : 'b'}]`);          // 방금 뭘 바꿨지?
  // 따라 하기: 시작 카드 지정, 두 조건 모두 바꿀 수 있어야 한다
  if (kind === 'both') { for (let i = 0; i < 3; i++) { await pick(page, 'a', 'R'); await pick(page, 'b', 'L'); await tap(page, '[data-act=run]'); } }
  else { await pick(page, 'b', 'L'); await tap(page, '[data-act=run]'); }
  if (kind !== 'both') await tap(page, '[data-act=ans][data-v=b]');                     // 두 카드에서 다른 것은? (PICO가 대신 한 경우에는 묻지 않는다)
  // "아직 몰라요" 판단: PICO의 처음 두 장
  await tap(page, `[data-act=ans][data-v=${kind === 'both' ? 'a' : 'both'}]`);
  await tap(page, `[data-act=ans][data-v=${kind === 'both' ? 'enough' : 'need'}]`);
  // 혼자 해 보기(연습)
  if (kind === 'both') { for (let i = 0; i < 3; i++) { await tap(page, '[data-act=base][data-i="0"]'); await pick(page, 'a', 'B'); await pick(page, 'b', 'H'); await tap(page, '[data-act=run]'); } }
  else { await tap(page, '[data-act=base][data-i="0"]'); await pick(page, 'b', 'H'); await tap(page, '[data-act=run]'); }
  if (kind !== 'both') await tap(page, '[data-act=ans][data-v=b]');
  await set(page, 'B', 'L'); await tap(page, '[data-act=run]');   // 엔진: 먼저 틀려 본다
  await set(page, 'R', 'H'); await tap(page, '[data-act=run]');
}
async function play(page, kind) {
  await playM1(page, kind);
  const D = async (good, bad) => {
    await judge(page, 'need');
    if (kind === 'both') for (let i = 0; i < 3; i++) await design(page, ...bad); else await design(page, ...good);
  };
  const Sx = async (cause) => {
    if (kind === 'notyet') for (let i = 0; i < 3; i++) await judge(page, 'need');
    else await judge(page, 'enough');
  };
  await D([0, 'R', 'L', 'no'], [0, 'B', 'L', 'yes']);
  await set(page, 'B', 'H'); await tap(page, '[data-act=run]'); await set(page, 'R', 'L'); await tap(page, '[data-act=run]');
  await tap(page, '[data-act=card][data-i="0"]'); await tap(page, '[data-act=card][data-i="1"]');
  await tap(page, `[data-act=cmp][data-v=${kind === 'notyet' ? 'unknown' : 'a'}]`); await tap(page, '[data-act=closeCmp]');
  await tap(page, '[data-act=nextStep]');
  await Sx('a');
  await D([2, 'B', 'H', 'yes'], [0, 'R', 'H', 'no']);
  await set(page, 'B', 'L'); await tap(page, '[data-act=run]');
  await tap(page, '[data-act=did][data-k=ice]');
  return page.evaluate(() => { const s = DL.state().run; return { pos: s.pos, reached: s.log.ending.reached, m2: DL.status(s.log.m2, 'm2'), log: s.log }; });
}
async function report(page) {
  await page.click('#gear');
  const q = await page.textContent('#overlay b'); const [x, y] = q.match(/\d+/g).map(Number);
  await page.fill('#gateIn', String(x + y + 1)); await page.click('[data-act=gateOk]');
  const blocked = !(await page.$('#overlay table'));
  await page.fill('#gateIn', String(x + y)); await page.click('[data-act=gateOk]');
  const text = await page.innerText('#overlay');
  return { blocked, text };
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const fresh = async (opt) => { const c = await browser.newContext(Object.assign({ reducedMotion: 'reduce', viewport: { width: 1024, height: 768 } }, opt || {})); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text())); await p.goto(URL); return p; };

  console.log('규칙표');
  let page = await fresh();
  const rules = await page.evaluate(() => ['R', 'B'].flatMap(l => ['L', 'H'].map(t => l + t + ':' + (DL.ORES.A(l, t) ? 'O' : 'X') + (DL.ORES.B(l, t) ? 'O' : 'X'))).join(' '));
  ok(rules === 'RL:XX RH:OX BL:XO BH:OO', '광석 A는 온도만, 광석 B는 조명만 원인 (' + rules + ')');

  const res = {};
  for (const kind of ['one', 'both', 'notyet']) {
    console.log('경로: ' + kind);
    page = await fresh();
    const r = res[kind] = await play(page, kind);
    ok(r.reached && r.pos === 'end2', '엔딩까지 진행');
    const rep = res[kind + 'Rep'] = await report(page);
    ok(rep.blocked, '덧셈을 틀리면 보호자 화면이 열리지 않음');
    console.log('     M2', JSON.stringify(r.m2));
    if (shots) { await page.screenshot({ path: `${shots}/report-${kind}.png`, fullPage: true }); }
    if (kind === 'one') {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=pdown]')]);
      ok(/discovery-lab-record-\d{8}\.json/.test(dl.suggestedFilename()), 'JSON 내려받기: ' + dl.suggestedFilename());
      // 새로 고침 뒤에도 기록이 남는가
      await page.reload();
      const kept = await page.evaluate(() => { const s = DL.state().run; return s.log.ending.reached && Object.keys(s.log.m2.tasks).length === 3 && !!s.log.ending.realWorld.ice; });
      ok(kept, '새로 고침 뒤에도 기록이 남음');
      ok(!!(await page.$('[data-act=resume]')), '새로 고침 뒤 "이어서 하기"가 보임');
      await page.click('[data-act=resume]'); await tap(page, '[data-act=lab]'); await set(page, 'B', 'H'); await tap(page, '[data-act=run]');
      await until(page, '[data-act=card]'); await tap(page, '[data-act=ore][data-v=B]'); await set(page, 'R', 'H'); await tap(page, '[data-act=run]');
      await page.waitForFunction(() => DL.state().run.cards.freeB.length > 0);
      ok(await page.evaluate(() => { const c = DL.state().run.cards; return c.freeA[0].r === true && c.freeB[0].r === false; }), '엔딩 뒤 자유 실험 가능');
      // 기록 지우기
      page.on('dialog', d => d.accept());
      await page.click('#gear'); const q = (await page.textContent('#overlay b')).match(/\d+/g).map(Number);
      await page.fill('#gateIn', String(q[0] + q[1])); await page.click('[data-act=gateOk]'); await page.click('[data-act=pwipe]');
      ok(await page.evaluate(() => localStorage.getItem('discoveryLab.v1') === null && DL.state().run.events.length === 0), '기록 지우기');
    }
  }
  console.log('판정');
  const one = res.one, both = res.both, ny = res.notyet;
  ok(one.m2.oneChange === '혼자서 수행' && one.m2.notYet === '혼자서 수행', '목적에 맞게 바꾼 아이: 미션 2 혼자서 수행');
  ok(both.m2.oneChange === '도움 받아 수행', '두 조건을 바꾼 아이: 미션 2 도움 받아 수행');
  const a0 = both.log.m2.tasks.m2t1.attempts[0];
  ok(a0.hintLevelBefore === 0 && a0.conditionsChangedCount === 2 && both.log.m2.tasks.m2t1.demoShown, '미션 2 첫 시도가 힌트 없이 그대로 기록되고(두 조건 변경 가능), 3번 뒤 시범');
  ok(ny.m2.notYet === '도움 받아 수행' && ny.m2.oneChange === '혼자서 수행', '"아직 몰라요"만 고른 아이: 아직 몰라요 도구는 혼자서 수행이 아님');
  ok(one.log.m2.tasks.m2t1.attempts[0].prediction === '안 빛난다' && one.log.m1.tasks.m1follow.attempts[0].prediction === null, '예측: 미션 2에서만 기록, 미션 1에서는 없음');
  ok(both.log.m1.tasks.m1follow.demoShown && both.log.m1.tasks.m1solo.demoShown && both.log.m1.done, '미션 1은 계속 틀려도 PICO 시범으로 끝까지 진행');
  ok(/학습 단계/.test(res.oneRep.text) && /판단하지 않/.test(res.oneRep.text), '보호자 화면: 미션 1은 학습 단계로 표시');
  ok(/받은 힌트[\s\S]*없음/.test(res.oneRep.text) && !/단계:/.test(res.oneRep.text), '힌트 없는 경로: 보호자 화면에 힌트 "없음"');
  ok(/3단계: 직접 시범/.test(res.bothRep.text) && /PICO가 시범을 보임/.test(res.bothRep.text), '힌트 받은 경로: 보호자 화면에 힌트 단계가 표시됨');
  ok(/3단계: 직접 설명/.test(res.notyetRep.text), '"아직 몰라요" 경로: 직접 설명 단계가 표시됨');
  const pv = await page.evaluate(() => { const T = DL.TASKS.m2[2], m = (a, b) => ({ a, b }); return [DL.evalDesign(T, m('R', 'H'), m('B', 'H')).valid, DL.evalDesign(T, m('R', 'L'), m('R', 'H')).valid, DL.evalDesign(T, m('B', 'L'), m('B', 'H')).valid]; });
  ok(pv[0] === true && pv[1] === false && pv[2] === false, '하나만 바꿨어도 목적과 다른 조건이면 적절하지 않음으로 판단');

  console.log('그 밖');
  page = await fresh();                       // 과제 도중 새로 고침 → 첫 답과 힌트 기록 유지
  await playM1(page, 'one'); await judge(page, 'enough'); await until(page, '[data-act=base]');
  await page.reload(); await tap(page, '[data-act=resume]'); await judge(page, 'need'); await design(page, 0, 'R', 'L', 'no'); await until(page, '[data-act=set]');
  ok(await page.evaluate(() => { const s = DL.state().run, r = s.log.m2.tasks.m2t1; return s.pos === 'm2c' && r.hintLevel === 1 && r.firstJudgment === 'PICO의 말에 동의' && DL.status(s.log.m2, 'm2').oneChange === '도움 받아 수행'; }), '과제 도중 새로 고침해도 첫 답과 힌트 기록이 유지됨');
  if (shots) {
    for (const [w, h, n] of [[1024, 768, 'tablet'], [390, 800, 'phone']]) {
      const p = await fresh({ viewport: { width: w, height: h } });
      const shot = (name) => p.waitForTimeout(150).then(() => p.screenshot({ path: `${shots}/${n}-${name}.png`, fullPage: true }));
      await tap(p, '[data-act=start]'); await tap(p, '[data-act=ans][data-v=unknown]'); await set(p, 'U', 'R'); await tap(p, '[data-act=run]'); await tap(p, '[data-act=ans][data-v=go]');
      await set(p, 'R', 'H'); await tap(p, '[data-act=run]'); await shot('1-freeplay');
      await tap(p, '[data-act=nextStep]'); await tap(p, '[data-act=run]'); await until(p, '[data-k=b][data-v=H]'); await shot('2-demo-temp');
      await pick(p, 'b', 'H'); await tap(p, '[data-act=run]'); await until(p, '[data-act=ans]'); await shot('3-whatchanged');
      await tap(p, '[data-act=ans][data-v=b]');
      for (let i = 0; i < 60 && !(await p.$('#stage .row.hl')); i++) { const nx = await p.$('#tb [data-act=next]'); if (nx) await nx.click(); await p.waitForTimeout(30); }
      await shot('4-pico-compare');
      await until(p, '[data-k=b][data-v=L]'); await shot('5-follow');
      await pick(p, 'b', 'L'); await tap(p, '[data-act=run]'); await until(p, '[data-act=ans]'); await shot('6-follow-diff');
      await tap(p, '[data-act=ans][data-v=b]'); await until(p, '[data-act=ans]'); await shot('7-notyet');
      await tap(p, '[data-act=ans][data-v=both]'); await until(p, '[data-act=ans][data-v=need]'); await shot('7b-judge'); await tap(p, '[data-act=ans][data-v=need]'); await until(p, '[data-act=base]'); await shot('8-solo');
      await tap(p, '[data-act=base][data-i="0"]'); await pick(p, 'b', 'H'); await tap(p, '[data-act=run]'); await tap(p, '[data-act=ans][data-v=b]');
      await set(p, 'R', 'H'); await tap(p, '[data-act=run]'); await until(p, '[data-act=judge]'); await shot('9-m2-judge');
      await judge(p, 'need'); await tap(p, '[data-act=base][data-i="0"]'); await until(p, '[data-act=set]'); await shot('10-m2-design');
    }
  }
  // localStorage가 막혀도 진행되는가
  const c = await browser.newContext({ reducedMotion: 'reduce' }); const p2 = await c.newPage(); p2.on('pageerror', e => errors.push(e.message));
  await p2.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('quota'); }; Storage.prototype.getItem = () => { throw new Error('denied'); }; delete window.speechSynthesis; });
  await p2.goto(URL); const r2 = await play(p2, 'one');
  ok(r2.reached, '저장과 음성이 모두 막혀도 끝까지 진행');
  ok(errors.length === 0, '콘솔 오류 없음 ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `\n실패 ${fails}건` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
