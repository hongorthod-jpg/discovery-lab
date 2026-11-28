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

// kind: 'one' 처음부터 하나만 바꾸는 아이 / 'both' 두 조건을 한꺼번에 바꾸는 아이 / 'notyet' 계속 "아직 몰라요"만 고르는 아이
async function play(page, kind) {
  await tap(page, '[data-act=start], [data-act=fresh]');
  await tap(page, `[data-act=ans][data-v=${kind === 'both' ? 'both' : 'unknown'}]`);
  await set(page, kind === 'both' ? 'D' : 'D', kind === 'both' ? 'R' : 'L'); await tap(page, '[data-act=run]');
  await tap(page, `[data-act=ans][data-v=${kind === 'both' ? 'go' : 'wait'}]`);
  // 미션 1 자유 실험 + 카드 비교
  await set(page, 'R', 'H'); await tap(page, '[data-act=run]');
  await set(page, 'B', 'L'); await tap(page, '[data-act=run]');
  await tap(page, '[data-act=card][data-i="0"]'); await tap(page, '[data-act=card][data-i="1"]');
  await tap(page, `[data-act=cmp][data-v=${kind === 'notyet' ? 'unknown' : 'a'}]`); await tap(page, '[data-act=closeCmp]');
  await tap(page, '[data-act=nextStep]');
  await tap(page, `[data-act=ans]:nth-child(${kind === 'notyet' ? 3 : 2})`);
  const D = async (good, bad) => {
    await judge(page, 'need');
    if (kind === 'both') for (let i = 0; i < 3; i++) await design(page, ...bad); else await design(page, ...good);
  };
  const Sx = async (cause) => {
    if (kind === 'notyet') for (let i = 0; i < 3; i++) await judge(page, 'need');
    else { await judge(page, 'enough'); await tap(page, `[data-act=cause][data-v=${cause}]`); }
  };
  await D([0, 'B', 'L', 'no'], [0, 'B', 'H', 'yes']);
  await Sx('b');
  await D([2, 'B', 'L', 'no'], [0, 'B', 'H', 'yes']);
  await set(page, 'B', 'L'); await tap(page, '[data-act=run]');   // 엔진: 먼저 틀려 본다
  await set(page, 'R', 'H'); await tap(page, '[data-act=run]');
  // 미션 2
  await D([0, 'R', 'L', 'no'], [0, 'B', 'L', 'yes']);
  await tap(page, '[data-act=nextStep]');
  await Sx('a');
  await D([2, 'B', 'H', 'yes'], [0, 'R', 'H', 'no']);
  await set(page, 'B', 'L'); await tap(page, '[data-act=run]');
  await tap(page, '[data-act=did][data-k=ice]');
  return page.evaluate(() => { const s = DL.state().run; return { pos: s.pos, reached: s.log.ending.reached, m1: DL.status(s.log.m1, 'm1'), m2: DL.status(s.log.m2, 'm2'), log: s.log }; });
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
    console.log('     M1', JSON.stringify(r.m1), '\n     M2', JSON.stringify(r.m2));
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
  ok(one.m1.oneChange === '혼자서 수행' && one.m2.oneChange === '혼자서 수행' && one.m2.notYet === '혼자서 수행', '하나만 바꾼 아이: 혼자서 수행');
  ok(both.m1.oneChange === '도움 받아 수행' && both.m2.oneChange === '도움 받아 수행', '두 조건을 바꾼 아이: 도움 받아 수행');
  ok(both.log.m2.tasks.m2t1.attempts[0].hintLevelBefore === 0 && both.log.m2.tasks.m2t1.attempts[0].conditionsChangedCount === 2 && both.log.m2.tasks.m2t1.demoShown, '미션 2 첫 시도가 힌트 없이 그대로 기록되고, 3번 뒤 시범');
  ok(ny.m1.notYet === '도움 받아 수행' && ny.m2.notYet === '도움 받아 수행', '"아직 몰라요"만 고른 아이: 아직 몰라요 도구는 혼자서 수행이 아님');
  ok(/받은 힌트[\s\S]*없음/.test(res.oneRep.text) && !/단계:/.test(res.oneRep.text), '힌트 없는 경로: 보호자 화면에 힌트 "없음"');
  ok(/3단계: 직접 시범/.test(res.bothRep.text) && /PICO가 시범을 보임/.test(res.bothRep.text), '힌트 받은 경로: 보호자 화면에 힌트 단계가 표시됨');
  ok(/3단계: 직접 설명/.test(res.notyetRep.text), '"아직 몰라요" 경로: 직접 설명 단계가 표시됨');

  console.log('그 밖');
  page = await fresh();                       // 과제 도중 새로 고침 → 힌트 기록 유지
  await tap(page, '[data-act=start]'); await tap(page, '[data-act=ans][data-v=unknown]'); await set(page, 'U', 'R'); await tap(page, '[data-act=run]');
  await tap(page, '[data-act=ans][data-v=wait]'); await tap(page, '[data-act=nextStep]'); await tap(page, '[data-act=ans]');
  await judge(page, 'enough'); await until(page, '[data-act=base]');
  await page.reload(); await tap(page, '[data-act=resume]'); await judge(page, 'need'); await design(page, 0, 'B', 'L', 'no'); await until(page, '[data-act=judge]');
  ok(await page.evaluate(() => { const s = DL.state().run; return s.pos === 'm1t2' && s.log.m1.tasks.m1t1.hintLevel === 1 && s.log.m1.tasks.m1t1.firstJudgment === '이 카드로 알 수 있어' && DL.status(s.log.m1, 'm1').oneChange === '도움 받아 수행'; }), '과제 도중 새로 고침해도 첫 답과 힌트 기록이 유지됨');
  if (shots) {
    for (const [w, h, n] of [[1024, 768, 'tablet'], [390, 800, 'phone']]) {
      const p = await fresh({ viewport: { width: w, height: h } });
      await p.goto(URL.replace('?fast=1', '')); await p.screenshot({ path: `${shots}/${n}-title.png` });
      await p.goto(URL); await tap(p, '[data-act=start]'); await until(p, '[data-act=ans]'); await p.screenshot({ path: `${shots}/${n}-prologue.png` });
      await tap(p, '[data-act=ans][data-v=unknown]'); await set(p, 'U', 'R'); await tap(p, '[data-act=run]'); await tap(p, '[data-act=ans][data-v=go]');
      await set(p, 'R', 'H'); await tap(p, '[data-act=run]'); await p.waitForTimeout(200); await p.screenshot({ path: `${shots}/${n}-lab.png`, fullPage: true });
      await tap(p, '[data-act=card][data-i="0"]'); await tap(p, '[data-act=card][data-i="1"]'); await p.screenshot({ path: `${shots}/${n}-compare.png` });
      await tap(p, '[data-act=closeCmp]'); await tap(p, '[data-act=nextStep]'); await tap(p, '[data-act=ans]'); await judge(p, 'need'); await tap(p, '[data-act=base][data-i="0"]'); await set(p, 'B', 'L');
      await p.screenshot({ path: `${shots}/${n}-task.png`, fullPage: true });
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
