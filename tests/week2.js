// 2주차(로봇 수리소) 자동 점검. 게임 실행에는 필요 없다.  실행: node tests/week2.js
// 번호는 docs/WEEK02_ROBOT_REPAIR_LAB.md "19. 필수 테스트"의 번호다.
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const URL = 'file://' + ROOT + '/week2/index.html?fast=1';
const shots = process.env.SHOTS;
let fails = 0;
function ok(c, m) { console.log((c ? '  ok  ' : '  FAIL ') + m); if (!c) fails++; }

const info = (page) => page.evaluate(() => {
  const s = RL.state().run, bonus = s.view === 'bonus', def = bonus ? RL.BONUS : RL.LEVELS[s.level], L = bonus ? s.bonus : s.levels[s.level], c = L.cases[L.cases.length - 1];
  return { view: s.view, level: s.level, parts: def.parts, testsAllowed: def.tests, fault: c.fault, symptom: c.symptom, tests: c.tests, caseId: c.caseId, hintLevel: c.hintLevel,
           cands: RL.candidates(def, c), streak: L.streak, done: L.done, cases: L.cases.length, levelsDone: s.levels.map(l => l.done) };
});
async function tap(page, sel) { await page.waitForSelector(sel + ':not([disabled])'); await page.click(sel); }
async function test(page, parts) {
  const n = (await info(page)).tests.length;
  for (const p of parts) await tap(page, `#stage [data-act=part][data-p=${p}]`);
  await tap(page, '#stage [data-act=test]');
  await page.waitForFunction((n) => { const s = RL.state().run, L = s.view === 'bonus' ? s.bonus : s.levels[s.level]; return L.cases[L.cases.length - 1].tests.length === n + 1; }, n);
  await page.waitForSelector('#stage [data-act=diag]:not([disabled])');
}
async function diagnose(page, part, stay) {
  await tap(page, '#stage [data-act=diag]'); await tap(page, `#modal [data-act=dpick][data-p=${part}]`); await tap(page, '#modal [data-act=dgo]');
  await page.waitForSelector('#modal .verdict');
  const text = await page.innerText('#modal'), cls = await page.$eval('#modal .verdict', e => e.className);
  if (!stay) await tap(page, '#modal [data-act=rnext]');
  return { text, cls, outcome: /수리 성공/.test(text) ? '수리 성공' : /증거 부족/.test(text) ? '증거 부족' : '진단 실패' };
}
// 부품을 하나씩 검사해서 푼다 (증상이 있으면 증상이 남긴 후보만 검사)
async function solveSingles(page) {
  for (;;) { const i = await info(page); if (i.cands.length <= 1 || i.tests.length >= i.testsAllowed) break; await test(page, [i.cands[0]]); }
  const i = await info(page); return diagnose(page, i.cands[0]);
}
const other = (i) => i.parts.filter(p => p !== i.fault);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const fresh = async (opt, init) => { const c = await browser.newContext(Object.assign({ reducedMotion: 'reduce', viewport: { width: 1024, height: 768 } }, opt || {})); const p = await c.newPage();
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    if (init) await p.addInitScript(init); await p.goto(URL); await p.waitForSelector('#goal'); return p; };

  console.log('화면과 규칙');
  let page = await fresh();
  let txt = await page.innerText('#stage');
  ok(/고장 난 부품은 딱 하나!/.test(txt) && /검사해서 고장 난 부품을 찾아라/.test(txt) && /한 번뿐/.test(txt) && /게임 속 규칙/.test(txt), '전제를 처음부터 표시: 고장은 딱 하나, 진단은 한 번뿐, 게임 속 규칙');
  ok(/운반 로봇/.test(txt) && /남은 검사 3번/.test(txt) && (await page.$$('#stage .part')).length === 3 && !/후보/.test(txt) && !(await page.$('#pico')), 'LEVEL 1: 운반 로봇, 부품 3개, 검사 3번. 남은 후보 수나 캐릭터 대화는 화면에 없음');
  const model = await page.evaluate(() => {
    const out = { singles: true, bonus: true, symOk: true, symNotDecisive: true, counts: [] };
    const run = (def, c, sets) => { c.tests = []; for (const ps of sets) { if (RL.candidates(def, c).length <= 1) break; c.tests.push({ parts: ps, works: ps.indexOf(c.fault) >= 0 }); } return RL.candidates(def, c); };
    RL.LEVELS.forEach(def => { const opts = RL.caseOptions(def); out.counts.push(opts.length);
      opts.forEach(o => { const c = { fault: o.fault, symptom: o.symptom, tests: [] }, init = RL.initialCandidates(def, c);
        if (init.indexOf(o.fault) < 0) out.symOk = false;                       // 14. 증상 단서와 실제 고장이 어긋나지 않는가
        if (o.symptom && init.length < 2) out.symNotDecisive = false;           // 15. 증상만으로 확정되지 않는가
        if (o.symptom) { const ex = def.parts.filter(p => init.indexOf(p) < 0), lines = RL.SYMPTOMS[o.symptom].lines.map(l => l[2]).join(' ');
          if (!ex.every(p => lines.indexOf(RL.PARTS[p].name + '는 고장이 아니에요') >= 0 || lines.indexOf(RL.PARTS[p].name + '은 고장이 아니에요') >= 0)) out.symOk = false; }
        const left = run(def, c, def.parts.slice(0, def.tests).map(p => [p]));  // 부품을 앞에서부터 하나씩, 검사 횟수만큼
        if (left.length !== 1 || left[0] !== o.fault || c.tests.length > def.tests) out.singles = false; }); });
    RL.caseOptions(RL.BONUS).forEach(o => { const c = { fault: o.fault, symptom: null, tests: [] };   // 16. 묶음 → 하나
      c.tests.push({ parts: ['battery', 'motor'], works: ['battery', 'motor'].indexOf(o.fault) >= 0 });
      const two = RL.candidates(RL.BONUS, c); c.tests.push({ parts: [two[0]], works: two[0] === o.fault });
      const left = RL.candidates(RL.BONUS, c); if (left.length !== 1 || left[0] !== o.fault || c.tests.length > RL.BONUS.tests) out.bonus = false; });
    return out; });
  ok(model.singles, '필수 로봇의 모든 고장 사례는 부품을 하나씩 검사하면 검사 횟수 안에 확정됨 (사례 수: ' + model.counts.join(', ') + ')');
  ok(model.symOk, '14. 증상 단서와 실제 고장 원인이 일치하고, 증상으로 제외되는 부품은 화면 문구에 적혀 있음');
  ok(model.symNotDecisive, '15. 증상만으로 정답이 확정되는 사례가 없음 (항상 후보 2개가 남음)');
  ok(model.bonus, '16. 보너스 로봇: 두 개를 함께 검사 → 남은 둘 중 하나 검사로 모든 고장을 2번 안에 확정');

  console.log('검사와 진단 (LEVEL 1~3)');
  let i = await info(page);
  await tap(page, `#stage [data-act=part][data-p=${i.parts[0]}]`);
  ok(await page.$eval(`#stage [data-p=${i.parts[0]}]`, e => e.classList.contains('sel') && /시험 교체/.test(e.innerText)), '고른 부품은 눈에 띄게 표시됨');
  await tap(page, `#stage [data-act=part][data-p=${i.parts[0]}]`);
  ok(await page.$eval('#stage [data-act=test]', e => e.disabled), '부품을 하나도 안 고르면 검사할 수 없음');
  await test(page, [other(i)[0]]);
  ok((await page.$$('#stage .part.sel')).length === 0, '8. 검사가 끝나면 시험 교체 선택이 초기화됨');
  ok(await page.$eval('#stage .recs li', e => e.classList.contains('still') && /작동 안 함/.test(e.innerText)) && !/실패/.test(await page.innerText('#stage')), '검사의 "작동 안 함"은 실패 연출 없이 기록됨');
  await test(page, [other(i)[1]]);
  let r = await diagnose(page, i.fault, true);
  ok(r.outcome === '수리 성공' && /verdict ok/.test(r.cls) && /새것으로 바꿨어요/.test(r.text), '1. 부품을 하나씩 검사해 성공 (작동 안 한 검사 두 번만으로 남은 하나를 확정) — 초록 "수리 성공!"');
  await tap(page, '#modal [data-act=rnext]');
  i = await info(page);
  ok(i.level === 1 && i.levelsDone[0] && i.parts.length === 4 && i.tests.length === 0, '성공하면 다음 로봇(부품 4개)으로 넘어감');

  // LEVEL 2: 묶음 검사로 성공
  const pairA = [i.fault, other(i)[0]];
  await test(page, pairA);
  ok((await info(page)).cands.length === 2 && await page.$eval('#stage .recs li', e => e.classList.contains('works')), '두 부품을 함께 검사: 정상 작동하면 그 둘 중 하나로 좁혀짐');
  await test(page, [other(i)[0]]);
  r = await diagnose(page, i.fault);
  ok(r.outcome === '수리 성공', '2. 두 부품 이상을 묶어서 검사해 성공 (검사 2번)');

  // LEVEL 3: 실패 경로들
  i = await info(page);
  ok(i.level === 2, 'LEVEL 3 진입');
  await test(page, i.parts);
  ok((await info(page)).cands.length === 4, '3. 모든 부품을 한꺼번에 검사하면 정상 작동하지만 후보는 그대로');
  r = await diagnose(page, i.fault, true);
  ok(r.outcome === '증거 부족' && /verdict mid/.test(r.cls) && /아직 다른 부품이 원인일 수도 있었어요/.test(r.text), '3. 전부 한꺼번에 검사한 뒤 정답을 지목 → 주황 "증거 부족!"');
  await tap(page, '#modal [data-act=rnext]');
  let j = await info(page);
  ok(j.level === 2 && j.cases === 2 && j.tests.length === 0 && j.cands.length === 4 && (await page.$$('#stage .recs li.empty')).length === 1, '9·10. 실패하면 같은 단계에서 새 사례로 재도전하고, 이전 검사 기록은 넘어오지 않음');
  ok(j.fault !== i.fault, '재도전 사례는 직전과 다른 고장');
  ok(j.levelsDone[0] && j.levelsDone[1], '11. 이전 단계 완료 기록은 유지됨');
  r = await diagnose(page, j.fault);
  ok(r.outcome === '증거 부족', '4. 검사 없이 정답을 지목 → 증거 부족');
  j = await info(page);
  await test(page, [other(j)[0]]);
  r = await diagnose(page, other(j)[1], true);
  ok(r.outcome === '진단 실패' && /verdict bad/.test(r.cls) && r.text.includes('고장 난 부품은') && r.text.includes(await page.evaluate((p) => RL.PARTS[p].name, j.fault)), '5. 잘못된 부품을 지목 → 붉은 "진단 실패!", 실제 고장 부품을 보여 줌');
  await tap(page, '#modal [data-act=rnext]');
  j = await info(page);
  for (const p of other(j)) await test(page, [p]);
  ok((await info(page)).tests.length === 3 && await page.$eval('#stage [data-act=test]', e => e.disabled) && /남은 검사 0번/.test(await page.innerText('#stage')), '검사 3번을 다 쓰면 더 검사할 수 없음 (충전 없음)');
  ok(!(await page.$eval('#stage [data-act=diag]', e => e.disabled)), '검사 기회가 0이어도 최종 진단은 가능');
  await page.screenshot({ path: (shots || '/tmp') + '/w2-zero-tests.png' }).catch(() => {});
  // 7번을 먼저 확인하기 위해 일부러 다른 사례를 만든다: 같은 부품만 3번 검사
  await page.evaluate(() => { const s = RL.state().run, L = s.levels[s.level], c = L.cases[L.cases.length - 1]; c.tests = []; localStorage.setItem(RL.KEY, JSON.stringify(RL.state())); });
  await page.reload(); await page.waitForSelector('#goal');
  j = await info(page);
  for (let k = 0; k < 3; k++) await test(page, [other(j)[0]]);
  r = await diagnose(page, j.fault);
  ok(r.outcome === '증거 부족', '7. 검사 기회가 0이고 증거가 부족 → 통과하지 못함');
  j = await info(page);
  for (const p of other(j)) await test(page, [p]);
  r = await diagnose(page, j.fault);
  ok(r.outcome === '수리 성공', '6. 검사 기회가 0이지만 세 부품이 모두 원인이 아님을 확인 → 나머지 하나로 수리 성공');

  console.log('증상 (LEVEL 4)');
  i = await info(page);
  txt = await page.innerText('#stage');
  ok(i.level === 3 && i.symptom === 'avoid' && /장애물을 피하지 못해요/.test(txt) && /전원 ✔ 정상/.test(txt) && /배터리는 고장이 아니에요/.test(txt) && /모터는 고장이 아니에요/.test(txt) && /센서 또는 제어 칩이 고장이에요/.test(txt), 'LEVEL 4: 증상과 그 뜻(어느 부품이 제외되는지)을 화면에 그대로 표시');
  ok(i.cands.length === 2 && ['sensor', 'chip'].includes(i.fault), '증상으로 후보가 센서·제어 칩 둘로 좁혀지고, 실제 고장도 그 안에 있음');
  r = await diagnose(page, i.fault);
  ok(r.outcome === '증거 부족', '증상만 보고 찍으면 증거 부족');
  i = await info(page);
  await tap(page, '#stage [data-act=hint]');
  ok(/검사 기록/.test(await page.innerText('.hintMsg')), '힌트 1단계: 검사 기록을 보라고 안내');
  await tap(page, '#stage [data-act=hint]');
  ok(/어떤 부품이 원인일 수 없을까\?/.test(await page.innerText('.hintMsg')), '힌트 2단계: 어떤 부품이 원인일 수 없는지 생각하게 함');
  await tap(page, '#stage [data-act=hint]');
  const sg = await page.$$eval('#stage .part.suggest', es => es.map(e => e.dataset.p));
  ok(sg.length === 1 && /이 부품 하나만/.test(await page.innerText('.hintMsg')) && !/함께/.test(await page.innerText('.hintMsg')), '힌트 3단계: 부품 하나를 검사하는 시범 (묶음 검사는 가르치지 않음)');
  await test(page, sg);
  r = await diagnose(page, i.fault);
  let st = await page.evaluate(() => RL.state().run.levels[3]);
  const hinted = st.cases[st.cases.length - 1];
  ok(r.outcome === '수리 성공' && hinted.hintLevel === 3 && hinted.independentSuccess === false, '12. 힌트를 쓴 뒤 성공: 완료는 되지만 독립 성공으로 기록되지 않음 (증상을 읽으면 검사 1번으로 확정)');

  console.log('두 번 연속 (LEVEL 5)');
  i = await info(page);
  ok(i.level === 4 && i.symptom && i.streak === 0 && /연속 성공 0 \/ 2/.test(await page.innerText('#stage')), 'LEVEL 5: "연속 성공 0 / 2" 표시');
  const first = i;
  r = await solveSingles(page);
  i = await info(page);
  ok(r.outcome === '수리 성공' && /한 대 더/.test(r.text) && i.level === 4 && i.streak === 1 && !i.done, '13. 첫 성공: 아직 완료가 아니고 한 번 더 해야 함');
  ok(i.fault !== first.fault && i.symptom !== first.symptom, '두 번째 사례는 고장 부품도 증상도 다름 (기억만으로 통과 불가)');
  r = await diagnose(page, i.fault);
  i = await info(page);
  ok(r.outcome === '증거 부족' && i.streak === 0 && i.level === 4 && i.levelsDone.slice(0, 4).every(Boolean), '13. 중간에 실패하면 연속 성공만 0으로 돌아가고, 앞 단계 완료는 유지됨');
  await solveSingles(page); r = await solveSingles(page);
  i = await info(page);
  ok(r.outcome === '수리 성공' && i.view === 'dex' && i.levelsDone.every(Boolean), '13. 두 번 연속 성공하면 완료 → 로봇 도감');
  ok((await page.$$('#stage .dex .card.got')).length === 5 && !!(await page.$('#stage [data-act=bonus]')), '도감에 로봇 5종이 등록되고, 보너스 도전은 선택으로 제공됨');

  console.log('저장 · 보호자 기록');
  await page.reload(); await page.waitForSelector('#stage .dex');
  ok((await page.$$('#stage .dex .card.got')).length === 5, '17. 새로 고침 뒤에도 완료 상태 유지');
  await page.click('#gear'); { const [x, y] = (await page.textContent('#overlay b')).match(/\d+/g).map(Number);
    await page.fill('#gateIn', String(x + y + 1)); await page.click('[data-act=gateOk]'); ok(!(await page.$('#overlay table')), '덧셈을 틀리면 보호자 화면이 열리지 않음');
    await page.fill('#gateIn', String(x + y)); await page.click('[data-act=gateOk]'); }
  const rep = await page.innerText('#overlay');
  ok(/LEVEL 1 · 운반 로봇/.test(rep) && /증거 부족/.test(rep) && /진단 실패/.test(rep) && /수리 성공/.test(rep) && /3단계까지/.test(rep) && /없음/.test(rep) && /후보 4→4/.test(rep) && /여러 개 함께/.test(rep) && /전부 한꺼번에 1회/.test(rep) && /그때 남은 후보/.test(rep),
     '보호자 화면: 사례별 검사·후보 수 변화·진단·결과·힌트 단계가 구분되어 표시됨');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=pdown]')]);
  const data = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
  const c0 = data.current.levels[0].cases[0];
  ok(/discovery-lab-week2-record-\d{8}\.json/.test(dl.suggestedFilename()) && data.current.levels.length === 5 && c0.firstTestParts.length === 1 && c0.singlePartTests === 2 && c0.multiPartTests === 0 && c0.candidatesAtDiagnosis === 1 && c0.outcome === '수리 성공' && c0.startedAt && c0.endedAt && 'retryIndex' in c0 && c0.tests[0].candidatesBefore === 3,
     '18. JSON 내려받기: ' + dl.suggestedFilename() + ' (사례 ID, 실제 고장, 첫 검사, 한 개/여러 개 검사 수, 후보 수, 진단, 결과, 힌트, 재도전, 시각)');
  await page.click('[data-act=pclose]');

  console.log('보너스 도전');
  await tap(page, '#stage [data-act=bonus]');
  i = await info(page);
  ok(i.view === 'bonus' && i.testsAllowed === 2 && /남은 검사 2번/.test(await page.innerText('#stage')), '보너스: 부품 4개, 검사 2번');
  await tap(page, '#stage [data-act=hint]'); await tap(page, '#stage [data-act=hint]');
  ok(/두 개를 함께/.test(await page.innerText('.hintMsg')), '묶음 검사 안내는 보너스에서만 나옴');
  await tap(page, '#stage [data-act=hint]');
  const pair = await page.$$eval('#stage .part.suggest', es => es.map(e => e.dataset.p));
  ok(pair.length === 2, '보너스 힌트 3단계: 두 부품을 함께 검사하는 시범');
  await test(page, pair); i = await info(page);
  ok(i.cands.length === 2, '두 개를 함께 검사하면 후보가 절반(2개)으로 줄어듦');
  await test(page, [i.cands[0]]); i = await info(page);
  r = await diagnose(page, i.cands[0]);
  ok(r.outcome === '수리 성공' && (await info(page)).view === 'dex' && (await page.$$('#stage .dex .card.got')).length === 6, '16. 보너스 로봇을 검사 2번으로 해결 → 도감에 ★ 등록');

  console.log('처음부터 · 1주차와의 분리');
  await page.evaluate(() => localStorage.setItem('discoveryLab.v2', '{"keep":"week1"}'));
  await page.click('#restart'); await tap(page, '#modal [data-act=ryes]');
  i = await info(page);
  ok(i.level === 0 && i.view === 'play' && !i.levelsDone[0] && await page.evaluate(() => RL.state().history.length === 1), '"처음부터": LEVEL 1로 돌아가고 이전 기록은 보관됨');
  page.on('dialog', d => d.accept());
  await page.click('#gear'); { const [x, y] = (await page.textContent('#overlay b')).match(/\d+/g).map(Number); await page.fill('#gateIn', String(x + y)); await page.click('[data-act=gateOk]'); }
  await page.click('[data-act=pwipe]');
  ok(await page.evaluate(() => localStorage.getItem('discoveryLab.week2.v1') === null && localStorage.getItem('discoveryLab.v2') === '{"keep":"week1"}'), '2주차 기록을 지워도 1주차 저장 내용은 그대로 (저장 키 분리)');
  ok((await page.getAttribute('#wk', 'href')) === '../index.html', '2주차 화면에 1주차로 가는 링크');
  await page.click('#wk'); await page.waitForSelector('#goal');
  ok(/미지의 광석 01/.test(await page.innerText('#goal')) && (await page.getAttribute('#wk2', 'href')) === 'week2/index.html', '19. 링크로 1주차 화면이 열리고, 1주차에는 2주차로 가는 링크가 있음');

  console.log('여러 번 끝까지 (무작위 고장)');
  for (let k = 0; k < 4; k++) {
    page = await fresh();
    for (let n = 0; n < 6; n++) await solveSingles(page);
    const s = await page.evaluate(() => RL.state().run);
    if (!(s.view === 'dex' && s.levels.every(l => l.done && l.cases.every(c => c.outcome === '수리 성공' && c.tests.length <= c.testsAllowed)))) { ok(false, '하나씩 검사하는 아이가 끝까지 진행 (' + (k + 1) + '번째)'); break; }
    if (k === 3) ok(true, '하나씩 검사하는 아이: 4번 반복 모두 재도전 없이 5종 완료');
  }
  page = await fresh();                                   // 계속 찍기만 하는 아이: 끝나지는 않지만 멈추지도 않는다
  for (let n = 0; n < 8; n++) await diagnose(page, (await info(page)).parts[0]);
  i = await info(page);
  ok(i.level === 0 && i.cases === 9 && !i.done, '검사 없이 찍기만 하면 운이 좋아도 통과하지 못함 (8번 모두 실패 처리, 계속 재도전 가능)');
  ok(await page.$eval('#stage [data-act=hint]', e => e.classList.contains('pulse')), '여러 번 실패하면 힌트 버튼이 눈에 띄게 됨 (자동으로 열리지는 않음)');

  console.log('20. 화면 크기');
  for (const [w, h, name] of [[390, 800, '휴대폰 세로'], [768, 1024, '태블릿 세로'], [1024, 768, '태블릿 가로']]) {
    const p = await fresh({ viewport: { width: w, height: h }, hasTouch: true });
    const noScrollX = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    const sizes = await p.$$eval('#stage .part, #stage [data-act=test], #stage [data-act=diag], #stage [data-act=hint]', es => es.map(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
    const q = await info(p);
    await p.tap(`#stage [data-act=part][data-p=${other(q)[0]}]`); await p.tap('#stage [data-act=test]'); await p.waitForSelector('#stage .recs li.still');
    await p.tap(`#stage [data-act=part][data-p=${other(q)[1]}]`); await p.tap('#stage [data-act=test]'); await p.waitForFunction(() => RL.state().run.levels[0].cases[0].tests.length === 2);
    if (shots) await p.screenshot({ path: `${shots}/w2-${w}x${h}-play.png`, fullPage: true });
    await p.tap('#stage [data-act=diag]'); await p.tap(`#modal [data-act=dpick][data-p=${q.fault}]`);
    if (shots) await p.screenshot({ path: `${shots}/w2-${w}x${h}-diag.png` });
    await p.tap('#modal [data-act=dgo]'); await p.waitForSelector('#modal .verdict.ok');
    if (shots) await p.screenshot({ path: `${shots}/w2-${w}x${h}-success.png` });
    ok(noScrollX && Math.min(...sizes) >= 44, `${name} (${w}×${h}): 가로 넘침 없음, 버튼 최소 ${Math.round(Math.min(...sizes))}px, 손가락 누르기로 검사·진단까지 진행`);
  }
  if (shots) {
    const p = await fresh();
    await p.evaluate(() => { const s = RL.state().run; s.levels.slice(0, 4).forEach(l => { l.done = true; }); s.level = 4; s.levels[4].cases = [RL.pickCase(RL.LEVELS[4], s.levels[4])]; localStorage.setItem(RL.KEY, JSON.stringify(RL.state())); });
    await p.reload(); await p.waitForSelector('#goal'); await p.screenshot({ path: `${shots}/w2-level5.png`, fullPage: true });
  }
  const p2 = await fresh(null, () => { Storage.prototype.setItem = () => { throw new Error('quota'); }; Storage.prototype.getItem = () => { throw new Error('denied'); }; delete window.AudioContext; delete window.webkitAudioContext; });
  for (let n = 0; n < 6; n++) await solveSingles(p2);
  ok((await info(p2)).view === 'dex', '저장과 소리가 모두 막혀도 끝까지 진행');
  ok(errors.length === 0, '콘솔 오류 없음 ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `\n실패 ${fails}건` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
