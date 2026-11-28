// 3주차(외계 식물 연구소) 자동 점검. 게임 실행에는 필요 없다.  실행: node tests/week3.js
// 번호는 docs/WEEK03_ALIEN_GREENHOUSE.md "21. 필수 테스트"의 번호다.
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const URL = 'file://' + ROOT + '/week3/index.html?fast=1';
const shots = process.env.SHOTS;
let fails = 0;
function ok(c, m) { console.log((c ? '  ok  ' : '  FAIL ') + m); if (!c) fails++; }

const info = (page) => page.evaluate(() => { const s = GH.state().run, p = GH.PLANTS[s.plant], L = s.plants[s.plant];
  return { view: s.view, plant: s.plant, id: p.id, model: p.model, lives: L.lives, found: L.found, records: L.records, exps: L.experiments.length, subs: L.submissions,
           locked: L.mustExperiment, ev: GH.evidence(p, L.records), found3: s.plants.map(x => x.found), recharges: L.recharges, hintLevel: L.hintLevel }; });
async function tap(page, sel) { await page.waitForSelector(sel + ':not([disabled])'); await page.click(sel); }
async function grow(page, water, light) {
  const n = (await info(page)).exps;
  await tap(page, `#stage [data-act=set][data-k=water][data-v="${water}"]`);
  if (light) await tap(page, `#stage [data-act=set][data-k=light][data-v="${light}"]`);
  await tap(page, '#stage [data-act=grow]');
  await page.waitForFunction((n) => { const s = GH.state().run; return s.plants[s.plant].experiments.length === n + 1; }, n);
  await page.waitForSelector('#stage .device.st-done');
}
async function submit(page, ans, stay) {
  await tap(page, '#stage [data-act=law]');
  for (const k of Object.keys(ans)) await tap(page, `#modal [data-act=lpick][data-k=${k}][data-v="${ans[k]}"]`);
  await tap(page, '#modal [data-act=lsubmit]'); await page.waitForSelector('#modal .verdict');
  const text = await page.innerText('#modal'), cls = await page.$eval('#modal .verdict', e => e.className);
  if (!stay) await tap(page, '#modal [data-act=vclose]');
  return { text, cls, outcome: /연구 성공/.test(text) ? '연구 성공' : /증거 부족/.test(text) ? '증거 부족' : '검증 실패' };
}
const next = (page) => tap(page, '#stage [data-act=next]');
const ANS = [{ water: 100 }, { water: 150, light: 8 }, { water: 50, light: 'same' }, { w4: 100, w8: 150 }];
const A = [[50, 4], [100, 4], [150, 4], [100, 8]];   // 직접 비교 전략
const B = [[50, 4], [100, 4], [100, 8], [150, 8]];   // 간접 비교 전략
const ALL6 = [[50, 4], [50, 8], [100, 4], [100, 8], [150, 4], [150, 8]];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const fresh = async (opt, init) => { const c = await browser.newContext(Object.assign({ reducedMotion: 'reduce', viewport: { width: 1024, height: 768 } }, opt || {})); const p = await c.newPage();
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    if (init) await p.addInitScript(init);
    await p.goto(URL); await p.waitForSelector('#goal');
    if (!init) {
      // 고정 사례로 작성된 수업의 회귀 점검은 문제 묶음 필드가 없던 배포 버전의 저장본으로 이어 한다.
      await p.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('discoveryLab.week3.v1'));
        delete saved.run.recipes;
        localStorage.setItem('discoveryLab.week3.v1', JSON.stringify(saved));
      });
      await p.reload(); await p.waitForSelector('#goal');
    }
    return p; };
  const goPlant = async (p, i) => { await p.evaluate((i) => { const s = GH.state(); for (let k = 0; k < Math.min(i, 3); k++) s.run.plants[k].found = true; s.run.plant = i; s.run.view = 'play'; localStorage.setItem(GH.KEY, JSON.stringify(s)); }, i); await p.reload(); await p.waitForSelector('#goal'); };

  console.log('규칙과 판정 로직');
  let page = await fresh();
  const model = await page.evaluate(() => {
    const P = GH.PLANTS, out = {};
    out.names = P.map(p => p.name + ':' + p.model).join(' / ');
    // 22. 가법 모형: 조명을 바꿨을 때의 변화가 물의 양과 상관없이 같은가
    out.additive = P.filter(p => p.model === 'additive').every(p => new Set(GH.WATERS.map(w => p.yields[w + '-8'] - p.yields[w + '-4'])).size === 1);
    out.lightEffect = P.filter(p => p.model === 'additive').map(p => p.yields['50-8'] - p.yields['50-4']);
    // 23. 심화: 조명별 최적 물이 서로 다른가
    const e = P[3], best = l => GH.WATERS.slice().sort((a, b) => e.yields[b + '-' + l] - e.yields[a + '-' + l])[0];
    out.advBest = [best(4), best(8)];
    // 정답이 실제 수확량 표와 맞는가, 최고값이 하나뿐인가(또는 전부 같은가), 차이가 2개 이상인가
    out.answersOk = P[0].answer.water === 100 && [2, 6, 4].join() === GH.WATERS.map(w => P[0].yields[w]).join() &&
      P[1].answer.water === 150 && P[1].answer.light === 8 && P[2].answer.water === 50 && P[2].answer.light === 'same' && e.answer.w4 === best(4) && e.answer.w8 === best(8);
    out.gaps = P.every(p => { const cols = p.model === 'single' ? [GH.WATERS.map(w => p.yields[w])] : GH.LIGHTS.map(l => GH.WATERS.map(w => p.yields[w + '-' + l]));
      return cols.every(c => { const s = c.slice().sort((a, b) => b - a); return s[0] - s[1] >= 2; }); });
    // 10. 기본 식물의 실험 기록 조합 64가지: 연결성 판정 = "가법 전제로 여섯 칸을 모두 채울 수 있는가"
    const cells = []; GH.WATERS.forEach(w => GH.LIGHTS.forEach(l => cells.push([w, l])));
    let mismatch = 0, sufficient = 0; const bySize = {};
    for (let m = 0; m < 64; m++) {
      const sub = cells.filter((c, i) => m >> i & 1), recs = sub.map(c => ({ water: c[0], light: c[1] }));
      const known = new Set(sub.map(c => c.join('-')));
      for (let ch = true; ch;) { ch = false;   // 직사각형의 세 칸을 알면 네 번째 칸을 알 수 있다 (가법 모형)
        for (const w1 of GH.WATERS) for (const w2 of GH.WATERS) if (w1 !== w2) { const k = [w1 + '-4', w1 + '-8', w2 + '-4', w2 + '-8'], have = k.filter(x => known.has(x));
          if (have.length === 3) { known.add(k.find(x => !known.has(x))); ch = true; } } }
      const j = GH.evidence(P[1], recs).sufficient;
      if (j !== (known.size === 6)) mismatch++;
      if (j) { sufficient++; bySize[sub.length] = (bySize[sub.length] || 0) + 1; }
    }
    out.mismatch = mismatch; out.sufficient = sufficient; out.bySize = bySize;
    const ev = (p, list) => GH.evidence(p, list.map(c => ({ water: c[0], light: c[1] })));
    out.A = ev(P[1], [[50, 4], [100, 4], [150, 4], [100, 8]]).sufficient;
    out.B = ev(P[1], [[50, 4], [100, 4], [100, 8], [150, 8]]).sufficient;
    out.bad = ev(P[1], [[50, 4], [100, 4], [150, 8]]);
    out.rep = ev(P[1], [[50, 4], [50, 4], [50, 4], [100, 4]]);
    out.onlyWater = ev(P[1], [[50, 4], [100, 4], [150, 4]]).lacking;
    out.onlyLight = ev(P[1], [[50, 4], [50, 8]]).lacking;
    // 11·12. 증거가 부족하면 어떤 답을 내도 같은 결과이고, 사유도 답과 무관한가
    const recs = [{ water: 50, light: 4 }, { water: 100, light: 4 }], res = new Set();
    [50, 100, 150, 'same'].forEach(w => [4, 8, 'same'].forEach(l => { const j = GH.judge(P[1], recs, { water: w, light: l }); res.add(j.outcome + '|' + j.correct + '|' + j.evidence.lacking); }));
    out.sameForAllAnswers = [...res];
    return out; });
  ok(/루미베리:single/.test(model.names) && /크리스탈 프루트:additive/.test(model.names) && /문스포어:additive/.test(model.names) && /이클립스 블룸:interaction/.test(model.names), '식물 4종: ' + model.names);
  ok(model.additive, '22. 기본 식물의 가법 모형이 모든 조합에서 성립 (조명 효과: 식물 2호 +' + model.lightEffect[0] + ', 식물 3호 +' + model.lightEffect[1] + ')');
  ok(model.advBest.join() === '100,150', '23. 심화 식물: 조명 4시간이면 100mL, 8시간이면 150mL로 최적 물이 서로 다름');
  ok(model.answersOk && model.gaps, '정답이 수확량 표와 일치하고, 최고와 그다음의 차이가 모두 2개 이상');
  ok(model.mismatch === 0, '10. 실험 기록 조합 64가지 모두에서 연결성 판정이 "가법 전제로 여섯 칸을 채울 수 있는가"와 일치 (충분한 조합 ' + model.sufficient + '가지: ' + JSON.stringify(model.bySize) + ')');
  ok(model.A && model.B, '직접 비교 전략 A와 간접 비교 전략 B가 모두 증거 충분으로 판정됨');
  ok(!model.bad.sufficient && model.bad.lacking === 'both', '5. 물 세 가지와 조명 두 가지가 모두 나왔지만 이어지지 않은 기록(50/4, 100/4, 150/8)은 증거 부족');
  ok(!model.rep.sufficient, '6. 같은 조건을 반복해 4번을 채워도 증거 부족');
  ok(model.onlyWater === 'light' && model.onlyLight === 'water', '부족 사유는 연결 구조로 정해짐: 물만 비교하면 "조명", 조명만 비교하면 "물"');
  ok(model.sameForAllAnswers.length === 1 && model.sameForAllAnswers[0] === '증거 부족|null|both', '11·12. 증거가 부족하면 12가지 답 모두 같은 결과·같은 사유 (정답 여부를 따지지 않음)');

  console.log('식물 1호 — 루미베리');
  let txt = await page.innerText('#stage');
  ok(/식물 1호 · 루미베리/.test(txt) && /열매가 가장 많이 열리는 재배법을 찾아라/.test(txt) && /새 씨앗/.test(txt) && /게임 속 식물/.test(txt), '화면: 식물 이름, 연구 목표 한 문장, 전제, 가상의 식물 표시');
  ok((await page.$$('#stage [data-k=light]')).length === 0 && (await page.$$('#stage [data-k=water]')).length === 3 && !/조명/.test(txt), '19. 식물 1호에는 조명 버튼이 없음');
  ok((await page.innerText('#stage [data-k=water][data-v="150"]')).replace(/\s/g, '') === '💧💧💧150mL', '물 버튼: 물방울 그림과 숫자를 함께 표시');
  await grow(page, 100);
  const shown = await page.evaluate(() => ({ svg: document.querySelectorAll('#stage .plant .fruit').length, row: document.querySelectorAll('#stage .yield .fr').length, text: document.querySelector('#stage .yield b').textContent }));
  ok(shown.svg === 6 && shown.row === 6 && shown.text === '열매 6개', '24. 식물 그림의 열매 6개 = 열매 줄 6개 = 숫자 6');
  ok(/100mL/.test(await page.innerText('#stage .recs')) && /6개/.test(await page.innerText('#stage .recs')), '실험 기록이 자동으로 쌓임');
  await grow(page, 50);
  let r = await submit(page, { water: 100 }, true);
  ok(r.outcome === '증거 부족' && /verdict mid/.test(r.cls) && /물의 양에 대한 증거가 부족해요/.test(r.text) && !/정답|맞았|틀렸|100mL/.test(r.text), '2. 두 조건만 실험하고 정답을 내면 주황 "증거 부족!" — 맞았는지는 알려 주지 않음');
  await tap(page, '#modal [data-act=vclose]');
  let i = await info(page);
  ok(i.lives === 2 && i.locked && await page.$eval('#stage [data-act=law]', e => e.disabled && /안 해 본 실험 먼저/.test(e.innerText)), '13·15. 증거 부족: 생명 1 차감, 새 실험을 해야 다시 제출 가능');
  await grow(page, 100);
  ok((await info(page)).locked && /이미 해 본 실험/.test(await page.innerText('.noteMsg')), '같은 조건을 다시 재배해서는 잠금이 풀리지 않음');
  ok((await info(page)).records.filter(x => x.water === 100).every(x => x.fruits === 6), '20·21. 같은 조건은 언제나 같은 수확량 (앞 실험의 효과가 쌓이지 않음)');
  await grow(page, 150);
  ok(!(await info(page)).locked, '새 조건으로 실험하면 다시 제출할 수 있음');
  r = await submit(page, { water: 150 }, true);
  ok(r.outcome === '검증 실패' && /verdict bad/.test(r.cls) && /기록을 다시 살펴봐요/.test(r.text) && !/100mL|정답은/.test(r.text), '14. 증거는 충분하지만 답이 틀림 → 붉은 "검증 실패!", 정답은 공개하지 않음');
  await tap(page, '#modal [data-act=vclose]');
  i = await info(page);
  ok(i.lives === 1 && !i.locked, '13·16. 검증 실패: 생명 1 차감, 새 실험 없이 바로 다시 제출 가능');
  r = await submit(page, { water: 'same' });
  i = await info(page);
  ok(r.outcome === '검증 실패' && i.lives === 0 && !(await page.$('#stage [data-act=law]')) && !!(await page.$('#stage [data-act=refill]')), '17. 생명이 0이 되면 제출 대신 "다시 채우기"');
  const before = i.records.length;
  await tap(page, '#stage [data-act=refill]');
  i = await info(page);
  ok(i.lives === 3 && i.records.length === before && i.recharges === 1, '17·18. 다시 채우면 생명 3, 실험 기록은 그대로');
  r = await submit(page, { water: 100 }, true);
  ok(r.outcome === '연구 성공' && /verdict ok/.test(r.cls) && /도감에 등록/.test(r.text) && /물 100mL/.test(r.text) && /열매 6개/.test(r.text) && (await page.$$('#modal .harvest .fruit')).length === 6, '1·25. 세 가지 물을 모두 실험하고 정답 → 초록 "연구 성공!" + 수확 장면(열매 6개)');
  await tap(page, '#modal [data-act=vclose]');
  ok(/도감 1\/3/.test(await page.innerText('#dexBtn')), '도감 진척도 표시: 1/3');
  await page.click('#dexBtn');
  ok(/루미베리/.test(await page.innerText('#modal')) && /물 100mL/.test(await page.innerText('#modal')) && /열매 6개/.test(await page.innerText('#modal')) && (await page.$$('#modal .card .unknown')).length === 2, '25. 도감(작은 창)에 찾아낸 재배법이 기록됨. 아직 연구하지 않은 식물은 "?"');
  await tap(page, '#modal [data-act=dclose]'); await next(page);

  console.log('식물 2호 — 크리스탈 프루트 (직접 비교 전략)');
  txt = await page.innerText('#stage');
  ok(/조명을 바꾸면 물을 얼마나 주었든 열매 개수는 똑같은 수만큼 달라져!/.test(txt) && /1개 → 4개/.test(txt) && /5개 → 8개/.test(txt) && (await page.$$('#stage [data-k=light]')).length === 2, '식물 2호: 가법 전제 문장과 그림 예시(실제 수확량과 다른 숫자), 조명 버튼 2개');
  ok(!/\d+mL|\d시간/.test(await page.innerText('#stage .premise')), '전제 예시에는 물의 양(mL)도 조명 시간도 적혀 있지 않음 (정답을 암시하지 않음)');
  r = await submit(page, { water: 100, light: 8 }, true);
  ok(r.outcome === '증거 부족' && /아직 실험 기록이 없어요/.test(r.text), '실험 없이 제출 → 증거 부족');
  await tap(page, '#modal [data-act=vclose]');
  for (const c of [[50, 4], [100, 4], [150, 8]]) await grow(page, c[0], c[1]);
  r = await submit(page, { water: 150, light: 8 });
  ok(r.outcome === '증거 부족' && /물과 조명의 영향을 아직 구별할 수 없어요/.test(r.text), '5. 열매가 가장 많은 조건(150mL·8시간)을 찾자마자 정답을 내도, 이어지지 않은 기록이면 증거 부족');
  await page.evaluate(() => { const s = GH.state(), L = s.run.plants[1]; L.records = []; L.experiments = []; L.submissions = []; L.lives = 3; L.mustExperiment = false; localStorage.setItem(GH.KEY, JSON.stringify(s)); });
  await page.reload(); await page.waitForSelector('#goal');
  for (const c of A) await grow(page, c[0], c[1]);
  i = await info(page);
  ok(i.exps === 4 && i.ev.sufficient && !/충분|후보/.test(await page.innerText('#stage')), '직접 비교 전략 4번 뒤 증거 충분 (제출 전에는 화면에 알려 주지 않음)');
  r = await submit(page, { water: 150, light: 8 }, true);
  ok(r.outcome === '연구 성공' && /물 150mL/.test(r.text) && /조명 8시간/.test(r.text) && /열매 10개/.test(r.text), '3. 직접 비교 전략으로 네 번 만에 성공 (150mL·8시간은 직접 재배한 적이 없어도 인정)');
  await tap(page, '#modal [data-act=vclose]'); await next(page);

  console.log('식물 3호 — 문스포어 (간접 비교 전략)');
  for (const c of B) await grow(page, c[0], c[1]);
  r = await submit(page, { water: 50, light: 8 });
  ok(r.outcome === '검증 실패', '조명이 중요하다는 상식대로 "8시간"을 내면 검증 실패');
  r = await submit(page, { water: 50, light: 'same' }, true);
  ok(r.outcome === '연구 성공' && /조명 상관없음/.test(r.text) && /열매 8개/.test(r.text), '4. 간접 비교 전략으로 네 번의 실험만으로 성공, 도감에는 "조명 상관없음"');
  await tap(page, '#modal [data-act=vclose]');
  ok(!(await page.$$('#tabs .tab')).length || (await page.$$('#tabs .tab')).length === 4, '26. 필수 3종을 마치면 희귀 식물(★) 칸이 생김');
  await next(page);
  i = await info(page);
  ok(i.view === 'dex' && (await page.$$('#stage .card.got')).length === 3 && !!(await page.$('#stage [data-act=adv]')), '26. 도감 화면: 3종 등록, 희귀 식물 도전은 선택');

  console.log('저장 · 보호자 기록');
  await page.reload(); await page.waitForSelector('#stage .dex');
  ok((await page.$$('#stage .card.got')).length === 3, '27. 새로 고침 뒤에도 진행 상태 유지');
  await page.click('#gear'); { const [x, y] = (await page.textContent('#overlay b')).match(/\d+/g).map(Number);
    await page.fill('#gateIn', String(x + y + 1)); await page.click('[data-act=gateOk]'); ok(!(await page.$('#overlay table')), '덧셈을 틀리면 보호자 화면이 열리지 않음');
    await page.fill('#gateIn', String(x + y)); await page.click('[data-act=gateOk]'); }
  const rep = await page.innerText('#overlay');
  const need = [/식물 1호 · 루미베리/, /증거 부족/, /검증 실패/, /미평가/, /연결 묶음 5→4/, /증거가 충분해진 시점/, /4번째 실험/, /반복 1회/, /같은 조명에서 물을 비교: 예 \(세 가지 모두\)/, /다시 채움/];
  const miss = need.filter(x => !x.test(rep));
  ok(miss.length === 0, '보호자 화면: 실험·연결 상태·직접 비교 여부·제출 결과·미평가·생명 기록이 표시됨 ' + miss.join(' '));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=pdown]')]);
  const data = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
  const p1 = data.current.plants[0], p2 = data.current.plants[1];
  const checks = { name: /discovery-lab-week3-record-\d{8}\.json/.test(dl.suggestedFilename()), plants: data.current.plants.length === 4, id: p1.plantId === 'lumi', total: p1.totalExperiments === 4, distinct: p1.distinctConditions === 3, repeated: p1.repeatedExperiments === 1,
     insufficient: p1.insufficientEvidenceCount === 1, verifyFail: p1.verificationFailCount === 2, recharges: p1.recharges === 1, success: p1.success === true, unrated: p1.submissionLog[0].answerCorrect === '미평가', wrong: p1.submissionLog[1].answerCorrect === false,
     suffAt: p2.experimentsWhenEvidenceBecameSufficient === 4, changed: p2.experiments[1].changedFromPrevious === 1, comp: p2.experiments[0].componentsBefore === 5, suffFlag: p2.experiments[3].evidenceSufficientAfter === true, times: !!(p2.startedAt && p2.endedAt) };
  const bad = Object.keys(checks).filter(k => !checks[k]);
  ok(bad.length === 0,
     '28. JSON 내려받기: ' + dl.suggestedFilename() + ' (식물별·실험별·제출별 항목 확인) ' + bad.join(' '));
  await page.click('[data-act=pclose]');

  console.log('심화 — 이클립스 블룸');
  await tap(page, '#stage [data-act=adv]');
  txt = await page.innerText('#stage');
  ok(/이번 식물은 조명 시간에 따라 가장 잘 자라는 물의 양이 달라질 수도 있어!/.test(txt) && !/똑같은 수만큼/.test(txt), '심화 식물: 가법 전제 대신 "달라질 수도 있어" 전제를 안내');
  for (const c of ALL6.slice(0, 5)) await grow(page, c[0], c[1]);
  r = await submit(page, { w4: 100, w8: 150 });
  ok(r.outcome === '증거 부족' && /조명 8시간일 때의 증거가 부족해요/.test(r.text), '8. 다섯 조합만 실험하면 증거 부족 (어느 조명 쪽이 모자란지만 알려 줌)');
  await tap(page, '#stage [data-act=hint]'); await tap(page, '#stage [data-act=hint]');
  ok(/따로따로 비교/.test(await page.innerText('.hintMsg')), '심화 힌트 2단계: 두 조명을 따로 비교하라고 안내');
  await tap(page, '#stage [data-act=hint]');
  const sg = await page.$$eval('#stage .opt.suggest', es => es.map(e => e.dataset.k + '=' + e.dataset.v).sort().join());
  ok(sg === 'light=8,water=150' && !/\d+개/.test(await page.innerText('.hintMsg')), '힌트 3단계: 모자란 실험 조건(150mL·8시간)을 표시하되 결과는 알려 주지 않음');
  await grow(page, 150, 8);
  r = await submit(page, { w4: 100, w8: 100 });
  ok(r.outcome === '검증 실패', '한 조명에서 찾은 답을 다른 조명에도 그대로 내면 검증 실패');
  r = await submit(page, { w4: 100, w8: 150 }, true);
  ok(r.outcome === '연구 성공' && /조명 4시간일 때 · 💧 물 100mL/.test(r.text) && /조명 8시간일 때 · 💧 물 150mL/.test(r.text), '9. 여섯 조합을 모두 실험하고 정답 → 성공, 조건별 재배법 두 가지를 보여 줌');
  await tap(page, '#modal [data-act=vclose]'); await next(page);
  ok((await page.$$('#stage .card.got')).length === 4 && await page.evaluate(() => { const L = GH.state().run.plants[3]; return L.hintLevel === 3 && L.submissions[2].hintLevelAtSubmit === 3; }), '도감에 희귀 식물 등록, 힌트 사용은 보호자 기록에 남음');

  console.log('그 밖의 경로');
  page = await fresh(); await goPlant(page, 1);
  for (const c of ALL6) await grow(page, c[0], c[1]);
  r = await submit(page, { water: 150, light: 8 });
  ok(r.outcome === '연구 성공', '7. 여섯 조합을 모두 실험해도 정상적으로 성공 (많이 실험한 아이가 불리하지 않음)');
  page = await fresh(); await goPlant(page, 2);
  for (const c of [[50, 4], [100, 4], [150, 4]]) await grow(page, c[0], c[1]);
  r = await submit(page, { water: 50, light: 'same' });
  ok(r.outcome === '증거 부족' && /조명 시간에 대한 증거가 부족해요/.test(r.text), '식물 3호: 조명을 바꿔 보지 않고 "상관없음"을 내면 증거 부족 (영향이 없다는 것도 증거가 필요)');
  await tap(page, '#stage [data-act=hint]');
  ok(/물을 바꿨을 때 열매가 어떻게 달라졌는지 살펴봐/.test(await page.innerText('.hintMsg')), '힌트 1단계: 기록을 다시 보게 함');
  await tap(page, '#stage [data-act=hint]');
  ok(/조명 시간을 그대로 두고 물의 양만 바꿔 보면 어떨까\?/.test(await page.innerText('.hintMsg')), '힌트 2단계: 공정한 비교를 떠올리게 함');
  await tap(page, '#stage [data-act=hint]');
  const s2 = await page.$$eval('#stage .opt.suggest', es => es.map(e => e.dataset.k + '=' + e.dataset.v));
  ok(s2.includes('light=8') && s2.length === 2, '힌트 3단계: 모자란 비교(조명 8시간)를 채우는 실험을 제안');
  page = await fresh();
  await tap(page, '#stage [data-act=set][data-k=water][data-v="50"]'); await tap(page, '#stage [data-act=grow]');
  ok(await page.evaluate(() => GH.state().run.plants[0].experiments.length) <= 1, '재배 연출이 끝나면 기록됨');
  const p3 = await browser.newContext({ viewport: { width: 1024, height: 768 } }).then(c => c.newPage());   // 실제 속도(약 1.6초)와 건너뛰기
  await p3.goto(URL.replace('?fast=1', '')); await p3.waitForSelector('#goal');
  await p3.click('#stage [data-act=set][data-k=water][data-v="150"]');
  let t0 = Date.now(); await p3.click('#stage [data-act=grow]'); await p3.waitForSelector('#stage .device.st-done'); const full = Date.now() - t0;
  t0 = Date.now(); await p3.click('#stage [data-act=grow]'); await p3.waitForSelector('#stage .device[data-act=skip]'); await p3.click('#stage .device'); await p3.waitForSelector('#stage .device.st-done'); const skipped = Date.now() - t0;
  ok(full >= 1000 && full <= 2400 && skipped < 900 && await p3.evaluate(() => GH.state().run.plants[0].experiments.length === 2), `재배 연출 약 ${(full / 1000).toFixed(1)}초, 누르면 건너뜀(${(skipped / 1000).toFixed(1)}초)`);

  console.log('처음부터 · 주차 분리');
  await page.waitForSelector('#stage .device.st-done');
  await page.evaluate(() => { localStorage.setItem('discoveryLab.v2', '{"keep":"week1"}'); localStorage.setItem('discoveryLab.week2.v1', '{"keep":"week2"}'); });
  await page.click('#restart'); await tap(page, '#modal [data-act=ryes]');
  ok(await page.evaluate(() => GH.state().history.length === 0 && GH.state().run.plants[0].experiments.length === 0), '"처음부터": 식물 1호로 돌아가고 새 플레이만 보관됨');
  page.on('dialog', d => d.accept());
  await page.click('#gear'); { const [x, y] = (await page.textContent('#overlay b')).match(/\d+/g).map(Number); await page.fill('#gateIn', String(x + y)); await page.click('[data-act=gateOk]'); }
  await page.click('[data-act=pwipe]');
  ok(await page.evaluate(() => GH.state().history.length === 0 && GH.state().run.plants.every(L => L.experiments.length === 0) && localStorage.getItem('discoveryLab.v2') === '{"keep":"week1"}' && localStorage.getItem('discoveryLab.week2.v1') === '{"keep":"week2"}'), '3주차 기록을 지우면 3주차만 비워지고 1·2주차 저장 내용은 그대로 (저장 키 분리)');
  await page.click('#wk'); await page.waitForSelector('#goal');
  ok(/고장 난 부품은 딱 하나/.test(await page.innerText('#goal')) && (await page.getAttribute('#wk3', 'href')) === '../week3/index.html', '29. 링크로 2주차가 열리고, 2주차에는 3주차로 가는 링크가 있음');
  await page.click('#wk'); await page.waitForSelector('#goal');
  ok(/미지의 광석 01/.test(await page.innerText('#goal')), '29. 2주차에서 1주차로도 이동됨');

  console.log('30. 화면 크기');
  for (const [w, h, name] of [[390, 800, '휴대폰 세로'], [768, 1024, '태블릿 세로'], [1024, 768, '태블릿 가로']]) {
    const p = await fresh({ viewport: { width: w, height: h }, hasTouch: true }); await goPlant(p, 1);
    const noScrollX = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    const sizes = await p.$$eval('#stage .opt, #stage [data-act=grow], #stage [data-act=law], #stage [data-act=hint]', es => es.map(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
    for (const c of A) { await p.tap(`#stage [data-k=water][data-v="${c[0]}"]`); await p.tap(`#stage [data-k=light][data-v="${c[1]}"]`); const n = (await info(p)).exps; await p.tap('#stage [data-act=grow]'); await p.waitForFunction((n) => GH.state().run.plants[1].experiments.length === n + 1, n); await p.waitForSelector('#stage .device.st-done'); }
    if (shots) await p.screenshot({ path: `${shots}/w3-${w}x${h}-play.png`, fullPage: true });
    await p.tap('#stage [data-act=law]'); await p.tap('#modal [data-act=lpick][data-k=water][data-v="150"]'); await p.tap('#modal [data-act=lpick][data-k=light][data-v="8"]');
    if (shots) await p.screenshot({ path: `${shots}/w3-${w}x${h}-law.png` });
    const fits = await p.$$eval('#modal .opt, #modal [data-act=lsubmit]', es => es.every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1 && Math.min(r.width, r.height) >= 44; }));
    await p.tap('#modal [data-act=lsubmit]'); await p.waitForSelector('#modal .verdict.ok');
    if (shots) await p.screenshot({ path: `${shots}/w3-${w}x${h}-success.png` });
    ok(noScrollX && Math.min(...sizes) >= 44 && fits, `${name} (${w}×${h}): 가로 넘침 없음, 버튼 최소 ${Math.round(Math.min(...sizes))}px, 손가락 누르기로 재배·제출·성공까지 진행`);
  }
  if (shots) { const p = await fresh(); await grow(p, 50); await grow(p, 100); await p.screenshot({ path: `${shots}/w3-plant1.png`, fullPage: true });
    await goPlant(p, 3); for (const c of ALL6) await grow(p, c[0], c[1]); await submit(p, { w4: 100, w8: 150 }, true); await p.screenshot({ path: `${shots}/w3-adv-success.png` });
    await tap(p, '#modal [data-act=vclose]'); await next(p); await p.screenshot({ path: `${shots}/w3-dex.png`, fullPage: true }); }
  const p2x = await fresh(null, () => { Storage.prototype.setItem = () => { throw new Error('quota'); }; Storage.prototype.getItem = () => { throw new Error('denied'); }; delete window.AudioContext; delete window.webkitAudioContext; });
  const offlineAnswers = await p2x.evaluate(() => GH.PLANTS.map(p => p.answer));
  for (const w of [50, 100, 150]) await grow(p2x, w); await submit(p2x, offlineAnswers[0]); await next(p2x);
  for (const c of A) await grow(p2x, c[0], c[1]); await submit(p2x, offlineAnswers[1]); await next(p2x);
  for (const c of B) await grow(p2x, c[0], c[1]); await submit(p2x, offlineAnswers[2]); await next(p2x);
  const fin = await p2x.evaluate(() => { const s = GH.state().run; return { dex: s.view === 'dex', total: s.plants.slice(0, 3).reduce((a, L) => a + L.experiments.length, 0), first: s.plants.slice(0, 3).every(L => L.submissions.length === 1) }; });
  ok(fin.dex && fin.total === 11 && fin.first, '저장과 소리가 모두 막혀도 끝까지 진행. 필수 과정은 실험 11번, 제출 3번으로 완료 가능');
  ok(errors.length === 0, '콘솔 오류 없음 ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `\n실패 ${fails}건` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
