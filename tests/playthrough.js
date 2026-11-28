// 개발자용 자동 점검. 게임 실행에는 필요 없다.  실행: node tests/playthrough.js
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?fast=1';
const shots = process.env.SHOTS;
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
async function submit(page, cond, val) {
  await tap(page, '#stage [data-act=law]');
  await tap(page, `#modal [data-act=lc][data-k=${cond}]`); await tap(page, `#modal [data-act=lv][data-v="${val}"]`);
  await tap(page, '#modal [data-act=lsubmit]'); await tap(page, '#modal [data-act=vclose]');
  const s = await st(page); return s.ores[s.idx].found;
}
const info = (page) => page.evaluate(() => { const s = DL.state().run, o = DL.ORES[s.oreIdx], L = s.ores[s.oreIdx];
  return { conds: o.conds, energy: L.energy, combos: DL.combos(o), cons: DL.consistentLaws(o, L.records), records: L.records }; });
const next = (page) => tap(page, '#stage [data-act=next]');

// ① 전부 눌러 보는 아이: 조합을 차례로 전부 해 보려 한다. 에너지가 끝나면 기록에 맞는 법칙을 내고, 틀리면 새 에너지로 다시 한다.
async function pressAll(page) {
  for (let o = 0; o < 3; o++) {
    for (let guard = 0; guard < 10; guard++) {
      let i = await info(page);
      for (const c of i.combos) { if ((await info(page)).energy === 0) break; await experiment(page, c); }
      i = await info(page);
      if (await submit(page, i.cons[0].cond, i.cons[0].val)) break;
      if ((await info(page)).energy === 0) await tap(page, '#stage [data-act=refill]');
    }
    await next(page);
  }
}
// ② 하나씩 바꾸는 아이: 기준 실험을 하고 조건을 하나씩만 바꾼 뒤, 결과가 달라진 조건으로 법칙을 낸다.
async function oneAtATime(page) {
  for (let o = 0; o < 3; o++) {
    const i = await info(page), base = {}; i.conds.forEach(k => base[k] = 0);
    await experiment(page, base);
    for (const k of i.conds) await experiment(page, Object.assign({}, base, { [k]: 1 }));
    const j = await info(page);
    await submit(page, j.cons[0].cond, j.cons[0].val); await next(page);
  }
}
// ③ 바로 찍어서 제출하는 아이: 실험 없이 법칙을 차례로 낸다.
async function guesser(page) {
  for (let o = 0; o < 3; o++) {
    const i = await info(page); let found = false;
    for (const k of i.conds) for (const v of [0, 1]) { if (!found) found = await submit(page, k, v); }
    await next(page);
  }
}
async function report(page) {
  await page.click('#gear');
  const [x, y] = (await page.textContent('#overlay b')).match(/\d+/g).map(Number);
  await page.fill('#gateIn', String(x + y + 1)); await page.click('[data-act=gateOk]');
  const blocked = !(await page.$('#overlay table'));
  await page.fill('#gateIn', String(x + y)); await page.click('[data-act=gateOk]');
  return { blocked, text: await page.innerText('#overlay') };
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const fresh = async (opt, init) => { const c = await browser.newContext(Object.assign({ reducedMotion: 'reduce', viewport: { width: 1024, height: 768 } }, opt || {})); const p = await c.newPage();
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    if (init) await p.addInitScript(init); await p.goto(URL); await p.waitForSelector('#goal'); return p; };

  console.log('규칙');
  let page = await fresh();
  const rules = await page.evaluate(() => DL.ORES.map(o => { const cs = DL.combos(o); const g = cs.filter(c => DL.glows(o, c));
    return { n: o.conds.length, combos: cs.length, energy: o.energy, cause: o.cause, single: cs.every(c => DL.glows(o, c) === (c[o.cause] === o.value)), lit: g.length }; }));
  ok(rules[0].n === 2 && rules[1].n === 3 && rules[2].n === 3, '광석 1은 조건 2개, 광석 2·3은 조건 3개');
  ok(rules.every(r => r.single && r.lit === r.combos / 2), '모든 광석에서 원인은 조건 하나뿐');
  ok(new Set(rules.map(r => r.cause)).size === 3, '광석마다 원인이 다름 (' + rules.map(r => r.cause).join(', ') + ')');
  ok(rules.every(r => r.energy < r.combos), '에너지가 전체 조합 수보다 적음 (' + rules.map(r => r.energy + '/' + r.combos).join(', ') + ')');
  const leak = await page.evaluate(() => { let bad = 0; for (let t = 0; t < 300; t++) DL.ORES.forEach(o => { const cs = DL.combos(o);
    const recs = cs.filter(() => Math.random() < 0.5).map(v => ({ vals: v, r: DL.glows(o, v) }));
    o.conds.forEach(c => [0, 1].forEach(v => { const law = { cond: c, val: v }, right = c === o.cause && v === o.value;
      const ts = DL.pickTests(o, recs, law), pass = ts.every(x => x.predicted === x.actual);
      if (pass !== right || ts.length < 2 || ts.length > 3) bad++; })); }); return bad; });
  ok(leak === 0, '검증 실험: 맞는 법칙만 통과하고, 틀린 법칙은 항상 반례가 나옴 (검증 2~3개)');
  ok((await page.innerText('#stage')).includes('이 광석이 언제 빛나는지 법칙을 찾아라.') && !(await page.$('#pico')), '한 화면: 목표 한 줄, PICO 대화 없음');

  const res = {};
  for (const [name, fn, label] of [['all', pressAll, '전부 눌러 보는 아이'], ['one', oneAtATime, '하나씩 바꾸는 아이'], ['guess', guesser, '바로 찍어서 제출하는 아이']]) {
    console.log('경로: ' + label);
    page = await fresh(); await fn(page);
    const s = res[name] = await st(page);
    ok(s.finished && s.ores.every(o => o.found), '세 광석 모두 끝까지 진행');
    const rep = res[name + 'Rep'] = await report(page);
    ok(rep.blocked, '덧셈을 틀리면 보호자 화면이 열리지 않음');
    console.log('     ' + s.ores.map((o, i) => `광석${i + 1}: 실험 ${o.experiments.length}, 제출 ${o.submissions.length}, 소진 ${o.energyDepletions}, 첫 제출 증거 ${o.submissions[0].evidence}, 힌트 없이 첫 제출 성공 ${o.firstSubmitSuccessNoHint}`).join('\n     '));
    if (shots) await page.screenshot({ path: `${shots}/report-${name}.png`, fullPage: true });
  }
  console.log('기록');
  const A = res.all.ores, O = res.one.ores, Gs = res.guess.ores;
  ok(A.every(o => o.energyDepletions >= 1), '전부 눌러 보는 아이: 에너지 소진이 기록됨');
  ok(O.every(o => o.firstSubmitSuccessNoHint === true && o.submissions.length === 1 && o.submissions[0].evidence === '충분' && o.energyDepletions <= 1), '하나씩 바꾸는 아이: 증거 충분, 힌트 없이 첫 제출 성공');
  ok(O[1].experiments.slice(1).every((e, i) => e.changedFromPrevious === (i === 0 ? 1 : 2)) && O[1].experiments[0].changedFromPrevious === null, '실험마다 직전 실험에서 바꾼 조건 수가 기록됨');
  ok(Gs.every(o => o.experiments.length === 0 && o.submissions[0].evidence === '부족'), '찍는 아이: 실험 0회, 증거 부족으로 기록됨');
  ok(Gs.some(o => o.submissions.length > 1 && o.firstSubmitSuccessNoHint === false), '찍는 아이: 틀린 제출은 반례가 나오고 첫 제출 성공이 아님');
  ok(/증거[\s\S]*부족/.test(res.guessRep.text) && /충분/.test(res.oneRep.text) && /에너지 소진/.test(res.allRep.text), '보호자 화면에 증거 충분/부족, 에너지 소진이 표시됨');

  console.log('힌트 · 에너지 · 저장');
  page = await fresh();
  await experiment(page, { light: 0, temp: 0 }); await experiment(page, { light: 1, temp: 1 });
  await tap(page, '#stage [data-act=hint]');
  ok((await page.$$('#stage .recs li.hl')).length === 0 && /아직 없어/.test(await page.innerText('.hintMsg')), '힌트 1단계: 하나만 다른 두 줄이 없으면 없다고 알려 줌');
  await experiment(page, { light: 1, temp: 0 });
  ok(!(await page.$('#stage [data-act=run]')) && !!(await page.$('#stage [data-act=refill]')), '에너지를 다 쓰면 실험 대신 "새 에너지로 다시"가 나옴');
  await page.evaluate(() => { DL.state().run.ores[0].hintLevel = 0; });
  await tap(page, '#stage [data-act=hint]');
  ok((await page.$$('#stage .recs li.hl')).length === 2, '힌트 1단계: 조건 하나만 다른 두 줄 강조');
  ok((await page.$$('#stage .chip.hl, #stage .recs li .diff')).length === 0, '달라진 조건 자체는 강조하지 않음');
  await tap(page, '#stage [data-act=hint]');
  ok(/하나만 바꿔 보면 어떨까\?/.test(await page.innerText('.hintMsg')), '힌트 2단계: "하나만 바꿔 보면 어떨까?"');
  await tap(page, '#stage [data-act=refill]');
  let s0 = (await st(page)).ores[0];
  ok(s0.energy === 3 && s0.records.length === 0 && s0.experiments.length === 3 && s0.energyDepletions === 1, '새 에너지로 다시: 기록판은 비우고 관찰 기록은 남김');
  await experiment(page, { light: 0, temp: 0 });
  await tap(page, '#stage [data-act=hint]');
  ok((await page.$$('#stage .opt.suggest')).length === 2, '힌트 3단계: 다음 실험 하나 추천');
  await page.reload(); await page.waitForSelector('#goal');
  s0 = (await st(page)).ores[0];
  ok(s0.experiments.length === 4 && s0.hintLevel === 3 && s0.records.length === 1 && s0.energy === 2, '새로 고침 뒤에도 기록이 남음');
  await experiment(page, { light: 0, temp: 1 }); await submit(page, 'temp', 1);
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
    await p.screenshot({ path: `${shots}/${n}-1-start.png`, fullPage: true });
    await experiment(p, { light: 0, temp: 0 }); await experiment(p, { light: 0, temp: 1 }); await tap(p, '#stage [data-act=hint]');
    await p.screenshot({ path: `${shots}/${n}-2-records-hint.png`, fullPage: true });
    await tap(p, '#stage [data-act=law]'); await tap(p, '#modal [data-act=lc][data-k=light]'); await tap(p, '#modal [data-act=lv][data-v="1"]');
    await p.screenshot({ path: `${shots}/${n}-3-law.png` });
    await tap(p, '#modal [data-act=lsubmit]'); await p.waitForSelector('#modal [data-act=vclose]'); await p.screenshot({ path: `${shots}/${n}-4-counter.png` });
    await tap(p, '#modal [data-act=vclose]'); await submit(p, 'temp', 1); await next(p);
    await experiment(p, { light: 1, temp: 0, wind: 1 }); await p.screenshot({ path: `${shots}/${n}-5-ore2.png`, fullPage: true });
  }
  const p2 = await fresh(null, () => { Storage.prototype.setItem = () => { throw new Error('quota'); }; Storage.prototype.getItem = () => { throw new Error('denied'); }; delete window.AudioContext; delete window.webkitAudioContext; });
  await oneAtATime(p2);
  ok((await st(p2)).finished, '저장과 소리가 모두 막혀도 끝까지 진행');
  ok(errors.length === 0, '콘솔 오류 없음 ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `\n실패 ${fails}건` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
