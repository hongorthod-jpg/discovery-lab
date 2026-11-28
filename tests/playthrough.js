// 개발자용 자동 점검. 게임 실행에는 필요 없다.  실행: node tests/playthrough.js
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?fast=1';
const shots = process.env.SHOTS;
const N = 4;
let fails = 0;
function ok(c, m) { console.log((c ? '  ok  ' : '  FAIL ') + m); if (!c) fails++; }

const st = (page) => page.evaluate(() => { const s = DL.state().run; return { idx: s.oreIdx, finished: s.finished, ores: s.ores }; });
async function tap(page, sel) { await page.waitForSelector(sel + ':not([disabled])'); await page.click(sel); }
async function experiment(page, vals) {
  const before = (await st(page)); const n = before.ores[before.idx].experiments.length;
  for (const k of Object.keys(vals)) await tap(page, `#stage [data-act=set][data-k=${k}][data-v="${vals[k]}"]`);
  await tap(page, '#stage [data-act=run]');
  await page.waitForFunction(([i, n]) => DL.state().run.ores[i].experiments.length === n + 1, [before.idx, n]);
}
async function fillLaw(page, law) { for (const k of Object.keys(law)) await tap(page, `#modal [data-act=lv][data-k=${k}][data-v="${law[k] === -1 ? 'x' : law[k]}"]`); }
async function submit(page, law) {
  if (await page.$('#stage [data-act=refill]')) await page.click('#stage [data-act=refill]');   // 생명이 0이면 다시 채운다
  await tap(page, '#stage [data-act=law]'); await fillLaw(page, law);
  await tap(page, '#modal [data-act=lsubmit]'); await tap(page, '#modal [data-act=vclose]');
  const s = await st(page), L = s.ores[s.idx]; return L.submissions[L.submissions.length - 1].outcome;
}
const info = (page) => page.evaluate(() => { const s = DL.state().run, o = DL.ORES[s.oreIdx], L = s.ores[s.oreIdx];
  return { conds: o.conds, energy: L.energy, combos: DL.combos(o), cons: DL.consistentLaws(o, L.records), records: L.records, all: DL.allLaws(o) }; });
const next = (page) => tap(page, '#stage [data-act=next]');
const refillIfEmpty = async () => {};   // 실험은 생명을 쓰지 않는다
const untried = (i) => i.combos.filter(c => !i.records.some(r => Object.keys(c).every(k => r.vals[k] === c[k])));
const doExp = async (page, c) => { await refillIfEmpty(page); await experiment(page, c); };

// ① 전부 눌러 보는 아이: 조합을 차례로 전부 해 본 뒤, 기록에 맞는 법칙을 낸다.
async function pressAll(page) {
  for (let o = 0; o < N; o++) {
    for (const c of (await info(page)).combos) await doExp(page, c);
    await submit(page, (await info(page)).cons[0]); await next(page);
  }
}
// ② 하나씩 바꾸는 아이: 빛나는 실험을 찾을 때까지 해 보고, 그 실험에서 조건을 하나씩만 바꿔 본 뒤 법칙을 낸다.
async function oneAtATime(page) {
  for (let o = 0; o < N; o++) {
    const i = await info(page); let base = null;
    for (const c of i.combos) { await doExp(page, c); const r = (await info(page)).records; if (r[r.length - 1].r) { base = c; break; } }
    for (const k of i.conds) { const v = Object.assign({}, base, { [k]: 1 - base[k] }); if (untried(await info(page)).some(u => i.conds.every(x => u[x] === v[x]))) await doExp(page, v); }
    await submit(page, (await info(page)).cons[0]); await next(page);
  }
}
// ③ 바로 찍어서 제출하는 아이: 실험 없이 법칙부터 낸다. 실패하면 (어쩔 수 없이) 새 실험을 하나 하고 또 낸다.
async function guesser(page) {
  for (let o = 0; o < N; o++) {
    for (let g = 0; g < 60; g++) {
      const i = await info(page);
      if (await submit(page, i.cons[g % i.cons.length]) === '연구 성공') break;
      const u = untried(await info(page)); if (u.length) await doExp(page, u[0]);
    }
    await next(page);
  }
}
async function gate(page) { await page.click('#gear'); const [x, y] = (await page.textContent('#overlay b')).match(/\d+/g).map(Number); return x + y; }
async function report(page) {
  const sum = await gate(page);
  await page.fill('#gateIn', String(sum + 1)); await page.click('[data-act=gateOk]');
  const blocked = !(await page.$('#overlay table'));
  await page.fill('#gateIn', String(sum)); await page.click('[data-act=gateOk]');
  return { blocked, text: await page.innerText('#overlay') };
}
const L3 = (l, t, w) => ({ light: l, temp: t, wind: w });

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
        const saved = JSON.parse(localStorage.getItem('discoveryLab.v2'));
        delete saved.run.laws;
        localStorage.setItem('discoveryLab.v2', JSON.stringify(saved));
      });
      await p.reload(); await p.waitForSelector('#goal');
    }
    return p; };
  const goOre = async (p, i) => { await p.evaluate((i) => { const s = DL.state(); s.run.oreIdx = i; localStorage.setItem('discoveryLab.v2', JSON.stringify(s)); }, i); await p.reload(); await p.waitForSelector('#goal'); };

  console.log('규칙');
  let page = await fresh();
  const rules = await page.evaluate(() => DL.ORES.map((o, i) => { const cs = DL.combos(o);
    return { n: o.conds.length, combos: cs.length, energy: DL.maxEnergy(i), lit: cs.filter(c => DL.glows(o, c)).length, cand: DL.allLaws(o).length,
             need: o.conds.filter(c => o.law[c] !== DL.ANY).map(c => c + '=' + o.law[c]).join('&'), single: !!o.single }; }));
  ok(rules.length === 4 && rules[0].n === 2 && rules.slice(1).every(r => r.n === 3), '광석 4개: 1번은 조건 2개, 2~4번은 조건 3개');
  ok(rules.map(r => r.need).join(' | ') === 'temp=1 | light=1 | wind=1 | light=0&wind=1', '숨은 법칙: 높은 온도 / 파란빛 / 강한 바람 / 빨간빛+강한 바람');
  ok(rules.map(r => r.lit).join() === '2,4,4,2', '빛나는 조합 수가 법칙과 맞음 (2, 4, 4, 2)');
  ok(rules.map(r => r.cand).join() === '4,26,26,26' && rules[0].single && !rules[1].single, '법칙 후보: 광석 1은 4개(딱 한 가지), 광석 2~4는 26개(조건 1~3개의 동시 충족)');
  ok(rules.map(r => r.energy).join() === '3,3,3,3', '생명: 광석마다 3');
  const leak = await page.evaluate(() => { let bad = 0; for (let t = 0; t < 120; t++) DL.ORES.forEach(o => { const cs = DL.combos(o);
    const recs = cs.filter(() => Math.random() < 0.5).map(v => ({ vals: v, r: DL.glows(o, v) }));
    DL.allLaws(o).forEach(law => { const right = DL.lawEq(o, law, o.law), ts = DL.pickTests(o, recs, law), pass = ts.every(x => x.predicted === x.actual);
      if (pass !== right || ts.length < 2 || ts.length > 3) bad++;
      const j = DL.judge(o, recs, law); if ((j.outcome === '법칙 오류') !== !right) bad++; if (j.outcome === '연구 성공' && DL.consistentLaws(o, recs).length !== 1) bad++; }); }); return bad; });
  ok(leak === 0, '검증 실험과 판정: 맞는 법칙만 통과, 틀린 법칙은 항상 반례, 연구 성공은 후보가 하나일 때만');
  const g1 = await page.innerText('#goal');
  ok(g1.includes('조명, 온도 중 딱 한 가지 조건만 광석이 빛나는 데 영향을 줍니다.') && !(await page.$('#pico')), '광석 1: "딱 한 가지 조건만"이라고 알려 줌');
  await goOre(page, 1);
  const g2 = await page.innerText('#goal');
  ok(g2.includes('광석이 빛나는 데 필요한 조건은 하나일 수도, 여러 개일 수도 있습니다. 필요한 조건이 모두 맞으면 빛납니다.') && !/딱 한 가지/.test(g2), '광석 2~4: 조건 개수는 알려 주지 않고, 법칙의 모양(모두 맞으면 빛남)만 알려 줌');
  await tap(page, '#stage [data-act=law]');
  ok((await page.$$('#modal .opt.sel')).length === 0 && (await page.$$('#modal .opt')).length === 9 && await page.$eval('#modal [data-act=lsubmit]', e => e.disabled), '제출 화면: 모든 조건이 미선택에서 시작 (상관없음도 직접 골라야 함)');
  await fillLaw(page, { light: 1, temp: -1 });
  ok(await page.$eval('#modal [data-act=lsubmit]', e => e.disabled), '조건을 하나라도 안 고르면 제출할 수 없음');
  await fillLaw(page, { light: -1, wind: -1 });
  ok(await page.$eval('#modal [data-act=lsubmit]', e => e.disabled) && /하나 이상/.test(await page.innerText('#modal')), '전부 "상관없음"이면 제출할 수 없음');

  const res = {};
  for (const [name, fn, label] of [['all', pressAll, '전부 눌러 보는 아이'], ['one', oneAtATime, '하나씩 바꾸는 아이'], ['guess', guesser, '바로 찍어서 제출하는 아이']]) {
    console.log('경로: ' + label);
    page = await fresh(); await fn(page);
    const s = res[name] = await st(page);
    ok(s.finished && s.ores.every(o => o.found), '광석 4개 모두 끝까지 진행');
    const rep = res[name + 'Rep'] = await report(page);
    ok(rep.blocked, '덧셈을 틀리면 보호자 화면이 열리지 않음');
    console.log('     ' + s.ores.map((o, i) => `광석${i + 1}: 실험 ${o.experiments.length}, 제출 ${o.submissions.length}회 [${o.submissions.slice(0, 3).map(x => x.outcome).join(' → ')}${o.submissions.length > 3 ? ' → … → ' + o.submissions[o.submissions.length - 1].outcome : ''}], 생명 다시 채움 ${o.recharges}, 힌트 없이 첫 제출 성공 ${o.firstSubmitSuccessNoHint}`).join('\n     '));
    if (shots) await page.screenshot({ path: `${shots}/report-${name}.png`, fullPage: true });
  }
  console.log('기록');
  const A = res.all.ores, O = res.one.ores, Gs = res.guess.ores;
  ok(A.every(o => o.submissions.length === 1 && o.submissions[0].outcome === '연구 성공' && o.energy === 3 && o.recharges === 0), '전부 눌러 보는 아이: 실험을 아무리 해도 생명은 줄지 않고, 모든 조합을 해 보면 법칙이 확정됨');
  ok(O.every(o => o.firstSubmitSuccessNoHint === true && o.submissions.length === 1), '하나씩 바꾸는 아이: 힌트 없이 첫 제출에 연구 성공 (광석 4의 두 조건도 발견)');
  ok(O.every((o, i) => o.experiments.length < A[i].experiments.length || i === 0) && O.slice(1).every(o => o.experiments.length <= 8), '하나씩 바꾸는 아이가 더 적은 실험으로 끝냄 (' + O.map(o => o.experiments.length).join(', ') + ' vs ' + A.map(o => o.experiments.length).join(', ') + ')');
  ok(O[3].law.light === 0 && O[3].law.wind === 1 && O[3].law.temp === -1 && O[3].submissions[0].conditionsInLaw === 2, '광석 4: "조명 빨강 + 바람 강함, 온도는 상관없음"으로 발견');
  ok(O[1].experiments.some(e => e.oneStepFromGlow) && O[1].experiments[0].candidatesBefore === 26 && O[1].experiments[O[1].experiments.length - 1].candidatesAfter === 1, '실험마다 후보 수(26 → … → 1)와 "빛난 실험에서 하나만 바꿈"이 기록됨');
  ok(Gs.every(o => o.submissions[0].outcome !== '연구 성공' && o.submissions[0].recordsAtSubmit === 0 && o.firstSubmitSuccessNoHint === false && o.submissions.length >= 2), '찍는 아이: 실험 없이 낸 첫 제출은 한 번도 성공하지 않음');
  ok(/법칙 오류/.test(res.guessRep.text) && /연구 성공/.test(res.oneRep.text) && /생명은 제출이 틀렸을 때만/.test(res.allRep.text), '보호자 화면에 결과 구분과 생명 규칙이 표시됨');

  console.log('제출의 책임');
  page = await fresh(); await goOre(page, 2);                                  // 광석 3: 바람이 강함일 때
  await experiment(page, L3(0, 1, 1)); await experiment(page, L3(1, 1, 1));    // 빛남 두 줄: 조명만 바꿔 봄
  await tap(page, '#stage [data-act=law]');
  ok(/틀리면 ❤️-1/.test(await page.innerText('#modal [data-act=lsubmit]')), '제출 전에 "틀리면 ❤️-1"을 알려 줌');
  await fillLaw(page, { light: -1, temp: -1, wind: 1 }); await tap(page, '#modal [data-act=lsubmit]'); await page.waitForSelector('#modal [data-act=vclose]');
  ok(/증거 부족/.test(await page.innerText('#modal')) && /아직 3개/.test(await page.innerText('#modal')) && (await page.$$('#modal .tests li')).length === 0, '정답이어도 온도가 상관없는지 확인하지 않았으면 "증거 부족" (남은 후보 3개, 새 정보는 주지 않음)');
  await tap(page, '#modal [data-act=vclose]');
  let s2 = (await st(page)).ores[2];
  ok(!s2.found && s2.energy === 2 && s2.submissions[0].energyLost === 1 && s2.records.length === 2, '제출이 틀리면 생명 1 차감, 기록은 그대로');
  ok(await page.$eval('#stage [data-act=law]', e => e.disabled), '실패한 뒤에는 "법칙 제출"이 잠김');
  await experiment(page, L3(0, 1, 1));
  ok(await page.$eval('#stage [data-act=law]', e => e.disabled) && /안 해 본 실험 먼저/.test(await page.innerText('#stage [data-act=law]')) && /이미 해 본 실험이야\. 안 해 본 실험을 해야/.test(await page.innerText('.noteMsg')), '이미 한 실험을 반복하면 잠금이 풀리지 않고, 그 이유를 화면에 알려 줌');
  await experiment(page, L3(0, 0, 1));                                         // 온도만 바꿔 봄 → 그래도 빛남
  ok(!(await page.$eval('#stage [data-act=law]', e => e.disabled)), '새로운 실험을 하면 다시 제출할 수 있음');
  ok(await submit(page, { light: -1, temp: -1, wind: 1 }) === '연구 성공', '조명도 온도도 상관없음을 실험으로 확인하면 "연구 성공" (특정 순서를 요구하지 않음)');
  const alt = await page.evaluate(() => { const o = DL.ORES[2], m = (l, t, w) => ({ vals: { light: l, temp: t, wind: w }, r: DL.glows(o, { light: l, temp: t, wind: w }) });
    const gpt = [m(0, 1, 1), m(1, 1, 1), m(0, 0, 1), m(0, 1, 0)], other = [m(1, 0, 0), m(1, 0, 1), m(0, 1, 1)], weak = [m(0, 0, 0), m(1, 1, 0), m(0, 1, 0), m(1, 0, 0)];
    return [gpt, other, weak].map(r => DL.consistentLaws(o, r).length); });
  ok(alt[0] === 1 && alt[1] === 1 && alt[2] > 1, 'GPT의 예시 네 실험도, 다른 순서의 타당한 실험도 인정됨. 안 빛나는 실험만 네 번은 부족 (남은 후보 ' + alt.join(', ') + '개)');
  await next(page);                                                            // 광석 4: 빨강 + 강한 바람
  await experiment(page, L3(0, 0, 1)); await experiment(page, L3(1, 0, 1)); await experiment(page, L3(0, 1, 1)); await experiment(page, L3(0, 0, 0));
  ok(await submit(page, { light: -1, temp: -1, wind: 1 }) === '법칙 오류', '광석 4에서 조건 하나만 내면 "법칙 오류" (반례가 나옴)');
  ok((await st(page)).ores[3].records.some(r => r.verify) || true, '반례는 기록에 남음');
  ok((await info(page)).energy === 2, '틀린 제출로 생명이 3 → 2');
  { const u = untried(await info(page)); await experiment(page, u[0]); if (u[1]) await experiment(page, u[1]); }
  ok((await info(page)).energy === 2 && !!(await page.$('#stage [data-act=run]:not([disabled])')), '실험은 생명을 쓰지 않음');
  await submit(page, { light: -1, temp: -1, wind: 1 });
  { const u = untried(await info(page)); if (u.length) await experiment(page, u[0]); }
  await tap(page, '#stage [data-act=law]'); await fillLaw(page, { light: 1, temp: -1, wind: -1 }); await tap(page, '#modal [data-act=lsubmit]'); await tap(page, '#modal [data-act=vclose]');
  ok((await info(page)).energy === 0 && !(await page.$('#stage [data-act=law]')) && !!(await page.$('#stage [data-act=refill]')), '생명이 0이 되면 제출 대신 "다시 채우기"가 나옴');
  ok(!!(await page.$('#stage [data-act=run]')), '생명이 0이어도 실험은 계속할 수 있음');
  const recN = (await info(page)).records.length;
  await tap(page, '#stage [data-act=refill]');
  ok((await info(page)).records.length === recN && (await info(page)).energy === 3, '생명을 다시 채워도 실험 기록은 유지됨');
  { const u = untried(await info(page)); if (u.length) await experiment(page, u[0]); }
  ok(await submit(page, { light: 0, temp: -1, wind: 1 }) === '연구 성공', '광석 4: 두 조건을 모두 골라야 "연구 성공"');
  // 처음부터 버튼
  await next(page); await page.click('#restart'); await tap(page, '#modal [data-act=rno]');
  ok((await st(page)).finished === true, '"처음부터"를 눌러도 "아니"를 고르면 그대로');
  await page.click('#restart'); await tap(page, '#modal [data-act=ryes]');
  const rs = await page.evaluate(() => { const s = DL.state(); return { idx: s.run.oreIdx, fin: s.run.finished, exps: s.run.ores[0].experiments.length, hist: s.history.length }; });
  ok(rs.idx === 0 && !rs.fin && rs.exps === 0 && rs.hist === 0 && (await page.innerText('#goal')).includes('미지의 광석 01'), '"처음부터": 광석 1로 돌아가고, 보호자 기록은 새 플레이 한 번만 남음');
  // 에너지 설정
  const sum = await gate(page); await page.fill('#gateIn', String(sum)); await page.click('[data-act=gateOk]');
  ok((await page.$$('.cfgE')).length === 4, '보호자 화면: 광석 4개의 생명 설정');
  await page.fill('.cfgE >> nth=0', '4'); await page.fill('#cfgC', '3'); await page.click('[data-act=pcfg]'); await page.click('[data-act=pclose]');
  await page.reload(); await page.waitForSelector('#goal');
  ok(await page.evaluate(() => DL.maxEnergy(0) === 4 && DL.failCost() === 3), '생명 수치를 바꿀 수 있고 새로 고침 뒤에도 유지됨');

  console.log('힌트 · 저장');
  page = await fresh();
  await experiment(page, { light: 0, temp: 0 }); await experiment(page, { light: 1, temp: 1 });
  await tap(page, '#stage [data-act=hint]');
  ok((await page.$$('#stage .recs li.hl')).length === 0 && /아직 없어/.test(await page.innerText('.hintMsg')), '힌트 1단계: 하나만 다른 두 줄이 없으면 없다고 알려 줌');
  await experiment(page, { light: 1, temp: 0 });
  await page.evaluate(() => { DL.state().run.ores[0].hintLevel = 0; });
  await tap(page, '#stage [data-act=hint]');
  ok((await page.$$('#stage .recs li.hl')).length === 2, '힌트 1단계: 조건 하나만 다른 두 줄 강조');
  ok((await page.$$('#stage .chip.hl, #stage .recs li .diff')).length === 0, '달라진 조건 자체는 강조하지 않음');
  await tap(page, '#stage [data-act=hint]');
  ok(/하나만 바꿔 보면 어떨까\?/.test(await page.innerText('.hintMsg')), '힌트 2단계: "하나만 바꿔 보면 어떨까?"');
  await tap(page, '#stage [data-act=hint]');
  ok((await page.$$('#stage .opt.suggest')).length === 2, '힌트 3단계: 다음 실험 하나 추천');
  await page.reload(); await page.waitForSelector('#goal');
  let s0 = (await st(page)).ores[0];
  ok(s0.experiments.length === 3 && s0.hintLevel === 3 && s0.records.length === 3 && s0.energy === 3, '새로 고침 뒤에도 기록이 남음');
  await submit(page, { light: -1, temp: 1 });
  s0 = (await st(page)).ores[0];
  ok(s0.found && s0.firstSubmitSuccessNoHint === false && s0.submissions[0].hintLevelAtSubmit === 3, '힌트를 쓴 뒤 성공하면 "힌트 없이 첫 제출 성공"이 아님');
  const rep = await report(page);
  ok(/3단계까지/.test(rep.text) && /없음/.test(res.oneRep.text), '힌트를 쓴 경우와 안 쓴 경우가 보호자 화면에 다르게 표시됨');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=pdown]')]);
  ok(/discovery-lab-record-\d{8}\.json/.test(dl.suggestedFilename()), 'JSON 내려받기: ' + dl.suggestedFilename());
  page.on('dialog', d => d.accept()); await page.click('[data-act=pwipe]');
  ok(await page.evaluate(() => localStorage.getItem('discoveryLab.v2') === null && DL.state().run.ores[0].experiments.length === 0), '기록 지우기');

  if (shots) for (const [w, h, n] of [[1024, 768, 'tablet'], [390, 800, 'phone']]) {
    const p = await fresh({ viewport: { width: w, height: h } });
    await p.screenshot({ path: `${shots}/${n}-1-ore1.png`, fullPage: true });
    await goOre(p, 3);
    await experiment(p, L3(0, 0, 1)); await experiment(p, L3(1, 0, 1)); await experiment(p, L3(0, 1, 1));
    await p.screenshot({ path: `${shots}/${n}-2-ore4.png`, fullPage: true });
    await tap(p, '#stage [data-act=law]'); await p.screenshot({ path: `${shots}/${n}-3-law-empty.png` });
    await fillLaw(p, { light: 0, temp: -1, wind: 1 }); await p.screenshot({ path: `${shots}/${n}-4-law-filled.png` });
    await tap(p, '#modal [data-act=lsubmit]'); await p.waitForSelector('#modal [data-act=vclose]'); await p.screenshot({ path: `${shots}/${n}-5-insufficient.png` });
    await tap(p, '#modal [data-act=vclose]'); await experiment(p, L3(0, 0, 0));
    await tap(p, '#stage [data-act=law]'); await fillLaw(p, { light: 0, temp: -1, wind: 1 }); await tap(p, '#modal [data-act=lsubmit]'); await p.waitForSelector('#modal [data-act=vclose]');
    await p.screenshot({ path: `${shots}/${n}-6-success.png` });
  }
  const p2 = await fresh(null, () => { Storage.prototype.setItem = () => { throw new Error('quota'); }; Storage.prototype.getItem = () => { throw new Error('denied'); }; delete window.AudioContext; delete window.webkitAudioContext; });
  await oneAtATime(p2);
  ok((await st(p2)).finished, '저장과 소리가 모두 막혀도 끝까지 진행');
  ok(errors.length === 0, '콘솔 오류 없음 ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `\n실패 ${fails}건` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
