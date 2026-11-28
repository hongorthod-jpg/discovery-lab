/* DISCOVERY LAB — WEEK 03 : 외계 식물 연구소
   물의 양과 조명 시간을 바꿔 가며 재배해서, 열매가 가장 많이 열리는 재배법을 증거로 찾아내는 게임.
   서버·빌드·외부 라이브러리 없이 index.html만 열면 실행된다.
   기준 문서: docs/WEEK03_ALIEN_GREENHOUSE.md */
(function () {
'use strict';

var FAST = /[?&]fast=1/.test(location.search);   // 점검용: 연출 시간을 줄인다
var KEY = 'discoveryLab.week3.v1';               // 1·2주차와 분리
var LIVES = 3;
var slot = DiscoveryReplay.latestSlot(KEY);
function ms(n) { return FAST ? 12 : n; }
function $(s) { return document.querySelector(s); }
function now() { return new Date().toISOString(); }

/* ───────── 식물 (가상의 교육용 식물. 수확량 표는 개발자 전용이며 화면에 미리 보여 주지 않는다) ───────── */
var WATERS = [50, 100, 150], LIGHTS = [4, 8], SAME = 'same';
var BASE_PLANTS = [
  { id: 'lumi', name: '루미베리', model: 'single',            // 물 하나만. 적정량 발견
    yields: { '50': 2, '100': 6, '150': 4 }, answer: { water: 100 } },
  { id: 'crystal', name: '크리스탈 프루트', model: 'additive',  // 물과 조명이 따로따로 영향을 준다
    yields: { '50-4': 2, '50-8': 4, '100-4': 5, '100-8': 7, '150-4': 8, '150-8': 10 }, answer: { water: 150, light: 8 } },
  { id: 'moon', name: '문스포어', model: 'additive',           // 조명은 영향이 없다
    yields: { '50-4': 8, '50-8': 8, '100-4': 5, '100-8': 5, '150-4': 2, '150-8': 2 }, answer: { water: 50, light: SAME } },
  { id: 'eclipse', name: '이클립스 블룸', model: 'interaction', bonus: true,   // 조명에 따라 가장 좋은 물의 양이 달라진다
    yields: { '50-4': 2, '50-8': 4, '100-4': 6, '100-8': 6, '150-4': 4, '150-8': 9 }, answer: { w4: 100, w8: 150 } }
];
function hasLight(p) { return p.model !== 'single'; }
function keyOf(p, c) { return hasLight(p) ? c.water + '-' + c.light : String(c.water); }
function yieldOf(p, c) { return p.yields[keyOf(p, c)]; }   // 같은 조건이면 언제나 같은 결과. 무작위도, 누적도 없다
function allConds(p) { var o = []; WATERS.forEach(function (w) { if (!hasLight(p)) o.push({ water: w, light: null }); else LIGHTS.forEach(function (l) { o.push({ water: w, light: l }); }); }); return o; }
function distinct(p, recs) { var seen = {}; recs.forEach(function (r) { seen[keyOf(p, r)] = 1; }); return Object.keys(seen); }
function tried(p, recs, c) { return distinct(p, recs).indexOf(keyOf(p, c)) >= 0; }

/* ───────── 증거 충분 판정 (가장 중요한 로직) ─────────
   횟수가 아니라 실험한 조건의 구조만 본다. 정답이나 제출한 답은 여기서 쓰지 않는다.
   · single      : 물 세 가지를 모두 해 봤는가
   · additive    : 노드 W50·W100·W150·L4·L8, 실험 하나 = 물 노드와 조명 노드를 잇는 간선. 다섯 노드가 한 덩어리로 이어졌는가
   · interaction : 여섯 조합을 모두 해 봤는가 */
function components(recs) {
  var nodes = ['W50', 'W100', 'W150', 'L4', 'L8'], par = {};
  nodes.forEach(function (n) { par[n] = n; });
  function find(x) { while (par[x] !== x) x = par[x]; return x; }
  recs.forEach(function (r) { var a = find('W' + r.water), b = find('L' + r.light); if (a !== b) par[a] = b; });
  var roots = {}; nodes.forEach(function (n) { roots[find(n)] = 1; });
  return { find: find, count: Object.keys(roots).length };
}
function evidence(p, recs) {
  var d = distinct(p, recs), out = { distinct: d.length, sufficient: false, lacking: null, components: null };
  if (p.model === 'additive') out.components = components(recs).count;   // 실험이 없으면 다섯 노드가 모두 떨어져 있다(5)
  if (!recs.length) { out.lacking = 'none'; return out; }
  if (p.model === 'single') { out.sufficient = d.length === 3; if (!out.sufficient) out.lacking = 'water'; return out; }
  if (p.model === 'additive') {
    var g = components(recs), wOk = g.find('W50') === g.find('W100') && g.find('W100') === g.find('W150'), lOk = g.find('L4') === g.find('L8');
    out.components = g.count; out.sufficient = g.count === 1;
    if (!out.sufficient) out.lacking = !wOk && !lOk ? 'both' : !wOk ? 'water' : 'light';
    return out;
  }
  var n4 = d.filter(function (k) { return /-4$/.test(k); }).length, n8 = d.filter(function (k) { return /-8$/.test(k); }).length;
  out.sufficient = n4 === 3 && n8 === 3;
  if (!out.sufficient) out.lacking = n4 < 3 && n8 < 3 ? 'l4l8' : n4 < 3 ? 'l4' : 'l8';
  return out;
}
var LACK_TEXT = {
  none: '아직 실험 기록이 없어요.',
  water: '물의 양에 대한 증거가 부족해요.',
  light: '조명 시간에 대한 증거가 부족해요.',
  both: '물과 조명의 영향을 아직 구별할 수 없어요.',
  l4: '조명 4시간일 때의 증거가 부족해요.',
  l8: '조명 8시간일 때의 증거가 부족해요.',
  l4l8: '조명 4시간일 때와 8시간일 때 모두 증거가 부족해요.'
};
function answerKeys(p) { return p.model === 'single' ? ['water'] : p.model === 'additive' ? ['water', 'light'] : ['w4', 'w8']; }
function answerEq(p, a, b) { return answerKeys(p).every(function (k) { return a[k] === b[k]; }); }
/* 제출 판정: ① 증거가 충분한가 → 부족하면 답이 맞는지는 따지지도, 알려 주지도 않는다 ② 충분할 때만 답을 정답과 견준다 */
function judge(p, recs, ans) {
  var ev = evidence(p, recs);
  if (!ev.sufficient) return { outcome: '증거 부족', evidence: ev, correct: null };
  var ok = answerEq(p, ans, p.answer);
  return { outcome: ok ? '연구 성공' : '검증 실패', evidence: ev, correct: ok };
}
function waterText(v) { return v === SAME ? '어느 양이든 똑같다' : v + 'mL'; }
function lightText(v) { return v === SAME ? '어느 시간이든 똑같다' : v + '시간'; }
function answerText(p, a) {
  if (p.model === 'single') return '물 ' + waterText(a.water);
  if (p.model === 'additive') return '물 ' + waterText(a.water) + ' · 조명 ' + lightText(a.light);
  return '조명 4시간일 때 물 ' + waterText(a.w4) + ' · 조명 8시간일 때 물 ' + waterText(a.w8);
}
function maxYield(p) { return Math.max.apply(null, Object.keys(p.yields).map(function (k) { return p.yields[k]; })); }

/* ───────── 저장 (주차별로 따로, 실패해도 게임은 계속된다) ───────── */
function newPlantLog(p) {
  return { id: p.id, model: p.model, found: false, startedAt: null, endedAt: null, lives: LIVES, mustExperiment: false,
           records: [], experiments: [], submissions: [], hintLevel: 0, hints: [], lifeDepletions: 0, recharges: 0 };
}
function plantsFor(run) {
  return BASE_PLANTS.map((plant, i) => run.recipes ? { ...plant, ...run.recipes[i] } : plant);
}
function plantRecipes(plant, waterOrders) {
  return waterOrders.flatMap(waters => {
    const water = original => waters[WATERS.indexOf(original)];
    return (hasLight(plant) ? [LIGHTS, LIGHTS.slice().reverse()] : [LIGHTS]).map(lights => {
      const light = original => lights[LIGHTS.indexOf(original)];
      const yields = {};
      for (const c of allConds(plant)) {
        yields[keyOf(plant, { water: water(c.water), light: light(c.light) })] = yieldOf(plant, c);
      }
      const base = plant.answer;
      let answer;
      if (plant.model === 'interaction') {
        answer = { ['w' + light(4)]: water(base.w4), ['w' + light(8)]: water(base.w8) };
      } else {
        answer = { water: water(base.water) };
        if (hasLight(plant)) answer.light = base.light === SAME ? SAME : light(base.light);
      }
      return { yields, answer };
    });
  });
}
function newRun(previous) {
  const last = previous && plantsFor(previous);
  const orders = DiscoveryReplay.permutations(WATERS);
  // 세 기본 식물의 적정량을 서로 다르게 배정한다. 직전 회차와도 각각 다르다.
  const bestWaters = DiscoveryReplay.pick(orders.filter(order => !last || order.every((w, i) => w !== last[i].answer.water)));
  const recipes = BASE_PLANTS.map((p, i) => DiscoveryReplay.pick(plantRecipes(p, orders).filter(recipe =>
    p.model === 'interaction' ? !last || !answerEq(p, recipe.answer, last[i].answer) : recipe.answer.water === bestWaters[i])));
  return { fmt: 1, id: Date.now(), startedAt: now(), lastAt: now(), plant: 0, view: 'play', recipes, plants: BASE_PLANTS.map(newPlantLog) };
}
function load() { try { var s = slot.read(); if (s && s.v === 1 && s.run && s.run.fmt === 1) return s; } catch (e) {} return null; }
var S = load() || { v: 1, sound: true, history: [], run: null };
if (!S.run) { S.run = newRun(); slot.write(S); }
var PLANTS = plantsFor(S.run);
if (S.history.length) { S.history = []; slot.write(S, true); }
function save(replacing) { S.run.lastAt = now(); slot.write(S, replacing); }
function cur() { return { p: PLANTS[S.run.plant], L: S.run.plants[S.run.plant] }; }
function basicsDone() { return S.run.plants.slice(0, 3).every(function (L) { return L.found; }); }

/* ───────── 효과음 (1·2주차와 같은 방식) ───────── */
var actx = null;
function audio() {
  if (!S.sound) return null;
  try { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = actx || new AC(); if (actx.state === 'suspended' && actx.resume) actx.resume(); return actx; } catch (e) { return null; }
}
function play(notes, type, vol) {
  var ac = audio(); if (!ac) return;
  try {
    var t0 = ac.currentTime + 0.01;
    notes.forEach(function (n) {
      var o = ac.createOscillator(), g = ac.createGain(), st = t0 + n[1], en = st + n[2];
      o.type = type || 'sine'; o.frequency.setValueAtTime(n[0], st); if (n[3]) o.frequency.exponentialRampToValueAtTime(n[3], en);
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(vol || 0.2, st + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, en);
      o.connect(g); g.connect(ac.destination); o.start(st); o.stop(en + 0.03);
    });
  } catch (e) {}
}
var sfx = {
  tap:     function () { play([[660, 0, 0.07]], 'triangle', 0.14); },
  pick:    function () { play([[520, 0, 0.06], [780, 0.05, 0.08]], 'triangle', 0.16); },
  grow:    function () { play([[196, 0, 0.5, 392], [392, 0.5, 0.5, 784]], 'sine', 0.12); play([[880, 0.1, 0.05], [988, 0.3, 0.05], [1047, 0.5, 0.05]], 'triangle', 0.08); },   // 물 주고 자라는 소리
  harvest: function (n) { var a = []; for (var i = 0; i < Math.min(n, 10); i++) a.push([660 + i * 60, i * 0.05, 0.08]); play(a, 'triangle', 0.16); },                              // 열매 톡톡 (적어도 실패 소리는 아니다)
  hint:    function () { play([[988, 0, 0.1], [1319, 0.09, 0.25]], 'sine', 0.18); },
  submit:  function () { play([[392, 0, 0.1], [392, 0.14, 0.1], [523, 0.28, 0.2]], 'triangle', 0.18); },
  win:     function () { play([[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.2], [784, 0.56, 0.1], [1047, 0.66, 0.5]], 'triangle', 0.22); play([[262, 0, 0.36], [392, 0.36, 0.3], [523, 0.66, 0.5]], 'sine', 0.14); },
  short:   function () { play([[440, 0, 0.14], [392, 0.14, 0.14], [349, 0.28, 0.3]], 'triangle', 0.18); },      // 증거 부족
  lose:    function () { play([[262, 0, 0.18, 196], [196, 0.2, 0.4, 110]], 'sawtooth', 0.14); },               // 검증 실패
  empty:   function () { play([[330, 0, 0.12], [247, 0.12, 0.12], [165, 0.24, 0.25]], 'square', 0.08); },
  refill:  function () { play([[262, 0, 0.08], [330, 0.07, 0.08], [392, 0.14, 0.08], [523, 0.21, 0.08], [659, 0.28, 0.18]], 'square', 0.08); },
  finale:  function () { play([[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.15], [1319, 0.6, 0.15], [1568, 0.75, 0.6]], 'triangle', 0.22); }
};

/* ───────── 이미지 에셋 (있으면 쓰고 없으면 SVG. 목록: docs/WEEK03_ART_ASSETS.md) ───────── */
var ART = { bg: 'assets/backgrounds/bg_greenhouse.webp' };
PLANTS.forEach(function (p) { ART[p.id + '_fruit'] = 'assets/fruits/' + p.id + '.png'; });   // 식물 본체는 열매 개수를 정확히 얹기 위해 SVG로 그린다
var ART_OK = {};
function art(n) { return ART_OK[n] ? ART[n] : null; }
function loadArt(done) {
  var names = Object.keys(ART), left = names.length, fired = false;
  function fin() { if (!fired) { fired = true; done(); } }
  names.forEach(function (n) { var im = new Image(); im.onload = function () { ART_OK[n] = im.naturalWidth > 0; if (--left === 0) fin(); }; im.onerror = function () { ART_OK[n] = false; if (--left === 0) fin(); }; im.src = ART[n]; });
  setTimeout(fin, 2500);
}

/* ───────── 그림 (SVG) ─────────
   식물의 키와 잎은 조건과 상관없이 같다. 달라지는 것은 열매 개수뿐이다 (겉모습이 정답을 암시하지 않게). */
var LOOK = {
  lumi:    { stem: '#3fa96b', leaf: '#5fd08a' },
  crystal: { stem: '#2aa3a3', leaf: '#58d6d0' },
  moon:    { stem: '#8a6fc0', leaf: '#b79bea' },
  eclipse: { stem: '#56708f', leaf: '#8fb0d6' }
};
function fruitShape(id, x, y, s) {   // 열매 하나 (좌표 x,y, 크기 s)
  if (id === 'lumi') return '<circle cx="' + x + '" cy="' + y + '" r="' + s + '" fill="#ff9a3c" stroke="#c45f00" stroke-width="2"/><circle cx="' + (x - s * 0.3) + '" cy="' + (y - s * 0.3) + '" r="' + s * 0.3 + '" fill="#ffe2b8"/>';
  if (id === 'crystal') return '<polygon points="' + x + ',' + (y - s * 1.2) + ' ' + (x + s) + ',' + y + ' ' + x + ',' + (y + s * 1.2) + ' ' + (x - s) + ',' + y + '" fill="#5bc0ff" stroke="#0e5c94" stroke-width="2"/><polygon points="' + x + ',' + (y - s * 1.2) + ' ' + (x + s * 0.4) + ',' + y + ' ' + x + ',' + (y + s * 0.2) + ' ' + (x - s * 0.4) + ',' + y + '" fill="#e2f4ff"/>';
  if (id === 'moon') return '<rect x="' + (x - s * 0.3) + '" y="' + y + '" width="' + s * 0.6 + '" height="' + s + '" rx="2" fill="#efe6ff"/><path d="M' + (x - s) + ' ' + y + 'a' + s + ' ' + s * 0.9 + ' 0 0 1 ' + s * 2 + ' 0z" fill="#a66bff" stroke="#5a2fa8" stroke-width="2"/><circle cx="' + (x - s * 0.35) + '" cy="' + (y - s * 0.4) + '" r="' + s * 0.18 + '" fill="#fff"/>';
  return '<circle cx="' + x + '" cy="' + y + '" r="' + s + '" fill="#ffd54a" stroke="#3b2f73" stroke-width="2"/><path d="M' + x + ' ' + (y - s) + 'a' + s + ' ' + s + ' 0 0 1 0 ' + s * 2 + 'a' + s * 0.55 + ' ' + s + ' 0 0 0 0 ' + (-s * 2) + 'z" fill="#3b2f73"/>';
}
var SPOTS = [[90, 70], [62, 88], [118, 88], [76, 112], [104, 112], [48, 116], [132, 116], [90, 96], [64, 136], [116, 136]];   // 열매가 달리는 자리 (최대 10개)
function plantSVG(id, stage, fruits) {   // stage: seed | sprout | grown
  var k = LOOK[id], h = '<svg viewBox="0 0 180 210" class="plant stage-' + stage + '">';
  h += '<path d="M48 170h84l-10 34H58z" fill="#8a5a3c" stroke="#5a3620" stroke-width="3"/><rect x="42" y="162" width="96" height="12" rx="5" fill="#a56d48" stroke="#5a3620" stroke-width="3"/><ellipse cx="90" cy="166" rx="40" ry="5" fill="#3a2414"/>';
  if (stage === 'seed') h += '<ellipse cx="90" cy="160" rx="7" ry="5" fill="#d9b382" stroke="#7a5630" stroke-width="2"/>';
  else if (stage === 'sprout') h += '<path d="M90 164V138" stroke="' + k.stem + '" stroke-width="5" stroke-linecap="round"/><path d="M90 142c-14-12-22-4-22 2 10 6 18 4 22-2z" fill="' + k.leaf + '"/><path d="M90 142c14-12 22-4 22 2-10 6-18 4-22-2z" fill="' + k.leaf + '"/>';
  else {
    h += '<path d="M90 164V70" stroke="' + k.stem + '" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M90 118C66 104 46 112 42 122c16 10 36 8 48-4z" fill="' + k.leaf + '"/><path d="M90 118c24-14 44-6 48 4-16 10-36 8-48-4z" fill="' + k.leaf + '"/>' +
      '<path d="M90 90C70 76 54 82 50 92c14 8 30 6 40-2z" fill="' + k.leaf + '"/><path d="M90 90c20-14 36-8 40 2-14 8-30 6-40-2z" fill="' + k.leaf + '"/>' +
      (id === 'moon' ? '<path d="M62 70a28 22 0 0 1 56 0z" fill="#7b4fd6" stroke="#3f2a86" stroke-width="3"/>' : id === 'eclipse' ? '<circle cx="90" cy="60" r="16" fill="#ffd54a" stroke="#3b2f73" stroke-width="3"/><path d="M90 44a16 16 0 0 1 0 32a9 16 0 0 0 0-32z" fill="#3b2f73"/>' : '<path d="M90 70c-10-16-4-26 0-28 4 2 10 12 0 28z" fill="' + k.leaf + '"/>');
    for (var i = 0; i < fruits; i++) h += '<g class="fruit" style="animation-delay:' + (i * 0.05) + 's">' + fruitShape(id, SPOTS[i][0], SPOTS[i][1], 9) + '</g>';
  }
  return h + '</svg>';
}
function fruitIcon(id) { return art(id + '_fruit') ? '<img alt="" src="' + art(id + '_fruit') + '">' : '<svg viewBox="0 0 28 28">' + fruitShape(id, 14, 15, 9) + '</svg>'; }
function fruitRow(id, n) { var h = ''; for (var i = 0; i < n; i++) h += '<i class="fr">' + fruitIcon(id) + '</i>'; return h; }
function drops(w) { var n = w / 50, h = ''; for (var i = 0; i < n; i++) h += '💧'; return h; }
function suns(l) { return l === 8 ? '☀️☀️' : '☀️'; }

/* ───────── 화면 ───────── */
var stage = $('#stage'), modal = $('#modal');
var H = {}, G = {};
var QUIET = { set: 1, grow: 1, skip: 1, hint: 1, refill: 1, lpick: 1, lsubmit: 1 };
document.addEventListener('click', function (e) {
  var el = e.target.closest ? e.target.closest('[data-act]') : null;
  if (!el || el.disabled) return;
  var f = H[el.dataset.act] || G[el.dataset.act];
  if (f) { if (!QUIET[el.dataset.act]) sfx.tap(); f(el); }
});
G.sound = function () { S.sound = !S.sound; sndIcon(); save(); if (S.sound) sfx.pick(); };
function sndIcon() { $('#snd').classList.toggle('off', !S.sound); $('#snd').textContent = S.sound ? '🔊' : '🔇'; }
function closeModal() { modal.hidden = true; modal.innerHTML = ''; }
G.restart = function () {
  modal.hidden = false;
  modal.innerHTML = '<div class="sheet"><p class="sentence">새 씨앗을 연구할까?</p><p class="sub">가장 잘 자라는 조건이 달라져요. 이전 플레이 기록은 지워져요.</p><div class="actions"><button class="big alt" data-act="rno">취소</button><button class="big" data-act="ryes">새 문제로 시작</button></div></div>';
  var keep = H;
  H = { rno: function () { closeModal(); H = keep; },
        ryes: function () { S.run = newRun(S.run); PLANTS = plantsFor(S.run); save(true); closeModal(); resetUi(); draw(); } };
};

var ui = null, growTimers = [];
function resetUi() { growTimers.forEach(clearTimeout); growTimers = []; ui = { sel: { water: null, light: null }, st: 'idle', fruits: 0, busy: false, hintMsg: '', suggest: null, note: '', hlRecs: false }; }

function drawTabs() {
  var r = S.run, n = r.plants.filter(function (L) { return L.found; }).length;
  $('#tabs').innerHTML = PLANTS.map(function (p, i) {
    if (p.bonus && !basicsDone()) return '';
    var L = r.plants[i];
    return '<span class="tab' + (r.view === 'play' && i === r.plant ? ' cur' : '') + (L.found ? ' done' : '') + '">' + (L.found ? '✔' : '') + (p.bonus ? '★' : (i + 1)) + '</span>';
  }).join('');
  $('#dexBtn').textContent = '📖 도감 ' + n + '/' + (basicsDone() ? 4 : 3);
}
function draw() { drawTabs(); if (S.run.view === 'dex') drawDexPage(); else drawPlay(); }

/* 가법 전제를 보여 주는 그림 예시. 실제 식물의 수확량과 다르고, 물의 양(mL)도 조명 시간도 적지 않는다 */
function premiseHTML(p) {
  var base = '<p class="pre">실험마다 새 씨앗으로 시작해요. 고른 것 말고는 모두 똑같아요.</p>';
  if (p.model === 'additive') return base + '<div class="premise"><p><b>조명을 바꾸면</b> 물을 얼마나 주었든 열매 개수는 <b>똑같은 수만큼</b> 달라져!</p>' +
    '<div class="ex"><span>예) 물이 적을 때 <em>1개 → 4개</em></span><span>물이 많을 때 <em>5개 → 8개</em></span><small>둘 다 3개씩 달라졌어요 (다른 식물의 예시)</small></div></div>';
  if (p.model === 'interaction') return base + '<div class="premise"><p>이번 식물은 <b>조명 시간에 따라</b> 가장 잘 자라는 물의 양이 <b>달라질 수도</b> 있어!</p></div>';
  return base;
}
function drawPlay() {
  $('#restart').disabled = ui.busy;
  var c = cur(), p = c.p, L = c.L, sel = ui.sel;
  if (!L.startedAt) { L.startedAt = now(); save(); }
  var ready = sel.water != null && (!hasLight(p) || sel.light != null);
  function opt(k, v, label) { var sg = ui.suggest && ui.suggest[k] === v; return '<button class="opt o-' + k + (sel[k] === v ? ' sel' : '') + (sg ? ' suggest' : '') + '" data-act="set" data-k="' + k + '" data-v="' + v + '">' + label + '</button>'; }
  var ctrl = '<div class="grp"><span>물</span><div>' + WATERS.map(function (w) { return opt('water', w, '<i>' + drops(w) + '</i><b>' + w + 'mL</b>'); }).join('') + '</div></div>' +
    (hasLight(p) ? '<div class="grp"><span>조명</span><div>' + LIGHTS.map(function (l) { return opt('light', l, '<i>' + suns(l) + '</i><b>' + l + '시간</b>'); }).join('') + '</div></div>' : '');
  var stg = ui.st === 'idle' ? 'seed' : ui.st === 'water' ? 'seed' : ui.st === 'sprout' ? 'sprout' : 'grown';
  var showFruits = ui.st === 'done' ? ui.fruits : 0;
  var hearts = ''; for (var i = 0; i < LIVES; i++) hearts += '<i class="' + (i < L.lives ? 'full' : '') + '">❤️</i>';
  var recs = L.records.length ? L.records.map(function (r, i) {
    return '<li class="' + (ui.hlRecs ? 'hl' : '') + '"><b>' + (i + 1) + '</b><span class="c w">' + drops(r.water) + ' ' + r.water + 'mL</span>' +
      (hasLight(p) ? '<span class="c l">' + suns(r.light) + ' ' + r.light + '시간</span>' : '') + '<span class="res"><i class="fr">' + fruitIcon(p.id) + '</i> ' + r.fruits + '개</span></li>'; }).join('') : '<li class="empty">—</li>';
  stage.innerHTML =
    '<div id="goal"><h2>' + (p.bonus ? '★ 희귀 식물 · ' : '식물 ' + (S.run.plant + 1) + '호 · ') + p.name + '</h2>' +
      '<p class="rule"><b>열매가 가장 많이 열리는 재배법을 찾아라.</b></p>' + premiseHTML(p) + '<small class="fict">게임 속 식물이에요</small></div>' +
    (L.found ? '<p class="found">✔ ' + answerText(p, p.answer) + '</p>' : '') +
    '<div class="lab">' +
      '<section class="bay">' +
        '<div class="device st-' + ui.st + (sel.light ? ' lit-' + sel.light : '') + '"' + (ui.busy ? ' data-act="skip"' : '') + '>' +
          '<div class="lampBar">' + (hasLight(p) && sel.light ? suns(sel.light) + ' <small>' + sel.light + '시간</small>' : hasLight(p) ? '<small>조명</small>' : '') + '</div>' +
          '<div class="rain">' + (ui.st === 'water' ? drops(sel.water) : '') + '</div>' +
          plantSVG(p.id, stg, showFruits) +
          '<div class="yield">' + (ui.st === 'done' ? '<div class="frs">' + fruitRow(p.id, ui.fruits) + '</div><b>열매 ' + ui.fruits + '개</b>' : ui.busy ? '<small>눌러서 빨리 보기</small>' : '') + '</div>' +
        '</div>' + ctrl +
        (L.found ? '<button class="big" data-act="next">' + nextLabel() + '</button>'
                 : '<button class="big" data-act="grow"' + (ready && !ui.busy ? '' : ' disabled') + '>🌱 재배 실험</button>') +
      '</section>' +
      '<section class="side"><h3>실험 기록</h3><div class="recHead"><b></b><span>물</span>' + (hasLight(p) ? '<span>조명</span>' : '') + '<span class="r">열매</span></div><ol class="recs">' + recs + '</ol>' +
        (ui.hintMsg ? '<p class="hintMsg">💡 ' + ui.hintMsg + '</p>' : '') + (ui.note ? '<p class="noteMsg">↻ ' + ui.note + '</p>' : '') +
        (L.found ? '' : '<div class="hearts" aria-label="생명 ' + L.lives + '">' + hearts + '</div><div class="actions">' +
          (L.lives <= 0 ? '<button class="big refill" data-act="refill">❤️ 다시 채우기</button>'
            : '<button class="big law" data-act="law"' + (L.mustExperiment || ui.busy ? ' disabled' : '') + '>법칙 제출' + (L.mustExperiment ? '<small>안 해 본 실험 먼저</small>' : '<small>틀리면 ❤️-1</small>') + '</button>') +
          '<button class="big alt" data-act="hint">💡 힌트</button></div>') +
      '</section></div>';
  H = playHandlers;
  var ol = stage.querySelector('.recs'); if (ol) ol.scrollTop = ol.scrollHeight;
}
function nextLabel() { var i = S.run.plant; return i < 2 ? '다음 식물 ▶' : '도감 보기 ▶'; }

function finishGrow() {   // 재배가 끝났다: 결과를 기록하고 보여 준다
  growTimers.forEach(clearTimeout); growTimers = [];
  var c = cur(), p = c.p, L = c.L, cond = { water: ui.sel.water, light: hasLight(p) ? ui.sel.light : null };
  var fruits = yieldOf(p, cond), isNew = !tried(p, L.records, cond), prev = L.records[L.records.length - 1];
  var before = evidence(p, L.records);
  L.records.push({ water: cond.water, light: cond.light, fruits: fruits });
  var after = evidence(p, L.records);
  L.experiments.push({ n: L.experiments.length + 1, water: cond.water, light: cond.light, fruits: fruits,
    changedFromPrevious: prev ? (prev.water !== cond.water ? 1 : 0) + (hasLight(p) && prev.light !== cond.light ? 1 : 0) : null,
    isNewCondition: isNew, componentsBefore: before.components, componentsAfter: after.components,
    evidenceSufficientBefore: before.sufficient, evidenceSufficientAfter: after.sufficient, at: now() });
  if (isNew) L.mustExperiment = false; else ui.note = '이미 해 본 실험이야.' + (L.mustExperiment ? ' 안 해 본 실험을 해야 법칙을 낼 수 있어.' : '');
  save();
  ui.busy = false; ui.st = 'done'; ui.fruits = fruits; sfx.harvest(fruits); drawPlay();
}
var playHandlers = {
  set: function (el) { if (ui.busy) return; sfx.pick(); ui.sel[el.dataset.k] = +el.dataset.v; ui.st = 'idle'; ui.suggest = null; drawPlay(); },
  grow: function () {
    var p = cur().p;
    if (ui.busy || ui.sel.water == null || (hasLight(p) && ui.sel.light == null)) return;
    ui.busy = true; ui.hintMsg = ''; ui.note = ''; ui.hlRecs = false; ui.suggest = null; sfx.grow();
    // 씨앗 심기 → 물·조명 → 새싹 → 성장 → 열매. 모두 합쳐 약 1.6초. 누르면 건너뛴다.
    var steps = [['water', 0], ['sprout', 450], ['grow', 900], [null, 1600]];
    steps.forEach(function (s) { growTimers.push(setTimeout(function () { if (s[0]) { ui.st = s[0]; drawPlay(); } else finishGrow(); }, ms(s[1]))); });
    ui.st = 'water'; drawPlay();
  },
  skip: function () { if (ui.busy) finishGrow(); },
  refill: function () { var L = cur().L; L.lives = LIVES; L.recharges++; save(); sfx.refill(); drawPlay(); },
  hint: function () {
    var c = cur(), p = c.p, L = c.L;
    L.hintLevel = Math.min(3, L.hintLevel + 1); L.hints.push({ level: L.hintLevel, experimentsDone: L.experiments.length, at: now() }); save(); sfx.hint();
    ui.suggest = null; ui.hlRecs = false;
    if (L.hintLevel === 1) { ui.hlRecs = true; ui.hintMsg = L.records.length ? '물을 바꿨을 때 열매가 어떻게 달라졌는지 살펴봐.' : '아직 기록이 없어. 물을 골라 재배해 봐.'; }
    else if (L.hintLevel === 2) ui.hintMsg = p.model === 'single' ? '물의 양을 하나씩 다 해 봤을까?' : p.model === 'additive' ? '조명 시간을 그대로 두고 물의 양만 바꿔 보면 어떨까?' : '조명 4시간일 때와 8시간일 때를 따로따로 비교해 봐.';
    else { var s = suggest(p, L.records); if (s) { ui.suggest = s; ui.sel = { water: null, light: null }; ui.st = 'idle'; ui.hintMsg = '이 조건으로 재배해 봐.'; } else ui.hintMsg = '기록에서 열매가 가장 많은 줄을 찾아봐.'; }
    drawPlay();
  },
  law: function () { openLaw(); },
  next: function () {
    var r = S.run;
    if (r.plant < 2) r.plant++; else { r.view = 'dex'; sfx.finale(); }
    save(); resetUi(); draw();
  }
};
/* 힌트 3단계: 지금 기록에서 모자란 비교를 채우는, 아직 안 해 본 조건 하나 (결과나 정답은 알려 주지 않는다) */
function suggest(p, recs) {
  if (evidence(p, recs).sufficient) return null;
  var un = allConds(p).filter(function (c) { return !tried(p, recs, c); });
  if (p.model !== 'additive' || !recs.length) return un[0] || null;
  var g = components(recs);
  var link = un.filter(function (c) { return g.find('W' + c.water) !== g.find('L' + c.light); });           // 떨어진 두 묶음을 잇는 실험
  var prev = recs[recs.length - 1];
  var near = link.filter(function (c) { return c.water === prev.water || c.light === prev.light; });         // 되도록 직전 실험에서 하나만 바꾼 것
  return near[0] || link[0] || un[0] || null;
}

/* ── 법칙 제출: 가장 좋은 조건을 고른다. 처음에는 아무것도 골라져 있지 않다 ── */
function questions(p) {
  var wOpts = WATERS.map(function (w) { return [w, drops(w) + ' ' + w + 'mL']; }).concat([[SAME, '어느 양이든 똑같다']]);
  var lOpts = LIGHTS.map(function (l) { return [l, suns(l) + ' ' + l + '시간']; }).concat([[SAME, '어느 시간이든 똑같다']]);
  if (p.model === 'single') return [{ k: 'water', q: '물을 얼마나 주었을 때 열매가 가장 많이 열릴까?', opts: wOpts }];
  if (p.model === 'additive') return [{ k: 'water', q: '물은 얼마가 가장 좋을까?', opts: wOpts }, { k: 'light', q: '조명은 몇 시간이 가장 좋을까?', opts: lOpts }];
  return [{ k: 'w4', q: '조명이 4시간일 때 가장 좋은 물의 양은?', opts: wOpts }, { k: 'w8', q: '조명이 8시간일 때 가장 좋은 물의 양은?', opts: wOpts }];
}
function openLaw() {
  var p = cur().p, qs = questions(p), pick = {};
  function d() {
    var all = qs.every(function (q) { return pick[q.k] != null; });
    modal.hidden = false;
    modal.innerHTML = '<div class="sheet">' + qs.map(function (q) {
      return '<div class="q"><p class="qt">' + q.q + '</p><div class="qopts n' + q.opts.length + '">' + q.opts.map(function (o) {
        return '<button class="opt' + (o[0] === SAME ? ' o-same' : '') + (pick[q.k] === o[0] ? ' sel' : '') + '" data-act="lpick" data-k="' + q.k + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>'; }).join('') +
      '<div class="actions"><button class="big alt" data-act="lclose">닫기</button><button class="big law" data-act="lsubmit"' + (all ? '' : ' disabled') + '>제출<small>틀리면 ❤️-1</small></button></div></div>';
  }
  H = { lpick: function (el) { sfx.pick(); pick[el.dataset.k] = el.dataset.v === SAME ? SAME : +el.dataset.v; d(); },
        lclose: function () { closeModal(); drawPlay(); },
        lsubmit: function () { submitLaw(pick); } };
  d();
}
function submitLaw(ans) {
  var c = cur(), p = c.p, L = c.L, j = judge(p, L.records, ans), ok = j.outcome === '연구 성공';
  var prevPlant = S.run.plant > 0 && S.run.plant < 3 ? PLANTS[S.run.plant - 1] : null;
  L.submissions.push({ n: L.submissions.length + 1, answer: answerText(p, ans), experimentsAtSubmit: L.experiments.length, distinctConditionsAtSubmit: j.evidence.distinct,
    evidenceSufficient: j.evidence.sufficient, lackingScope: j.evidence.lacking ? LACK_TEXT[j.evidence.lacking] : null,
    answerCorrect: j.correct === null ? '미평가' : j.correct,       // 증거가 부족하면 답이 맞았는지는 따지지 않는다
    sameWaterAsPreviousPlant: prevPlant && ans.water != null ? ans.water === prevPlant.answer.water : null,
    hintLevelAtSubmit: L.hintLevel, livesBefore: L.lives, outcome: j.outcome, at: now() });
  if (ok) { L.found = true; L.endedAt = now(); }
  else {
    L.lives = Math.max(0, L.lives - 1); if (L.lives === 0) L.lifeDepletions++;
    // 증거 부족: 안 해 본 조건으로 실험해야 다시 낼 수 있다. 검증 실패: 증거는 충분하니 기록을 다시 읽고 바로 다시 낼 수 있다.
    L.mustExperiment = j.outcome === '증거 부족' && allConds(p).some(function (x) { return !tried(p, L.records, x); });
  }
  save(); sfx.submit();
  var body, cls = ok ? 'ok' : j.outcome === '증거 부족' ? 'mid' : 'bad';
  if (ok) body = harvestHTML(p) + '<p class="sub">도감에 등록!</p>';
  else if (j.outcome === '증거 부족') body = '<p class="sub">' + LACK_TEXT[j.evidence.lacking] + '</p><p class="cost">❤️ -1</p>';
  else body = '<p class="sub">실험 기록을 다시 살펴봐요.</p><p class="cost">❤️ -1</p>';
  modal.hidden = false;
  modal.innerHTML = '<div class="sheet result ' + cls + '"><p class="verdict ' + cls + '">' + j.outcome + '!</p>' + body +
    '<div class="actions"><button class="big" data-act="vclose">' + (ok ? '좋아!' : j.outcome === '증거 부족' ? '실험 더 하기' : '기록 다시 보기') + '</button></div></div>';
  setTimeout(ok ? sfx.win : j.outcome === '증거 부족' ? sfx.short : sfx.lose, ms(450));
  if (!ok && L.lives === 0) setTimeout(sfx.empty, ms(1300));
  H = { vclose: function () { closeModal(); var keepSel = ui.sel; resetUi(); if (!ok) ui.sel = keepSel; draw(); } };
}
/* 연구 성공 뒤의 수확 장면: 찾아낸 재배법으로 풍성하게 열린 모습 */
function recipeLines(p) {
  if (p.model === 'single') return [{ t: '💧 물 ' + p.answer.water + 'mL', n: p.yields[p.answer.water] }];
  if (p.model === 'additive') { var l = p.answer.light === SAME ? 8 : p.answer.light;
    return [{ t: '💧 물 ' + p.answer.water + 'mL · ☀️ ' + (p.answer.light === SAME ? '조명 상관없음' : '조명 ' + p.answer.light + '시간'), n: p.yields[p.answer.water + '-' + l] }]; }
  return [{ t: '☀️ 조명 4시간일 때 · 💧 물 ' + p.answer.w4 + 'mL', n: p.yields[p.answer.w4 + '-4'] }, { t: '☀️☀️ 조명 8시간일 때 · 💧 물 ' + p.answer.w8 + 'mL', n: p.yields[p.answer.w8 + '-8'] }];
}
function harvestHTML(p) {
  return '<div class="harvest">' + plantSVG(p.id, 'grown', maxYield(p)) + '<div class="recipes">' + recipeLines(p).map(function (r) {
    return '<div class="recipe"><b>' + r.t + '</b><div class="frs">' + fruitRow(p.id, r.n) + '</div><span>열매 ' + r.n + '개</span></div>'; }).join('') + '</div></div>';
}

/* ── 식물 도감: 내가 찾아낸 재배법이 남는다 ── */
function dexCards() {
  return '<div class="dexGrid">' + PLANTS.map(function (p, i) {
    var L = S.run.plants[i];
    if (p.bonus && !basicsDone()) return '';
    if (!L.found) return '<div class="card"><div class="unknown">?</div><b>' + (p.bonus ? '★ 희귀 식물' : '식물 ' + (i + 1) + '호') + '</b><small>아직 연구 중</small></div>';
    return '<div class="card got">' + plantSVG(p.id, 'grown', maxYield(p)) + '<b>' + (p.bonus ? '★ ' : '') + p.name + '</b>' +
      recipeLines(p).map(function (r) { return '<small>' + r.t + '</small>'; }).join('') + '<em>가장 많을 때 열매 ' + maxYield(p) + '개</em><small class="ok">✔ 연구 완료</small></div>'; }).join('') + '</div>';
}
G.dex = function () {
  modal.hidden = false;
  modal.innerHTML = '<div class="sheet"><p class="sentence">📖 식물 도감</p>' + dexCards() + '<div class="actions"><button class="big alt" data-act="dclose">닫기</button></div></div>';
  var keep = H; H = { dclose: function () { closeModal(); H = keep; } };
};
function drawDexPage() {
  var r = S.run, adv = r.plants[3];
  stage.innerHTML = '<div class="dex"><h2>📖 식물 도감</h2>' + dexCards() + '<div class="actions">' +
    (adv.found ? '' : '<button class="big" data-act="adv">★ 희귀 식물 연구하기<small>' + PLANTS[3].name + ' (하고 싶을 때만)</small></button>') +
    '<button class="big alt" data-act="restart">↺ 처음부터</button></div></div>';
  H = { adv: function () { r.plant = 3; r.view = 'play'; save(); resetUi(); draw(); } };
}

/* ───────── 보호자 화면 ───────── */
var ov = $('#overlay');
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function when(t) { if (!t) return '-'; try { return new Date(t).toLocaleString('ko-KR'); } catch (e) { return t; } }
G.parent = function () {
  var x = 11 + Math.floor(Math.random() * 30), y = 11 + Math.floor(Math.random() * 30);
  ov.hidden = false;
  ov.innerHTML = '<div class="wrap"><h1>보호자 확인</h1><p>어른만 볼 수 있는 화면입니다. 답을 적어 주세요.</p>' +
    '<p style="font-size:22px"><b>' + x + ' + ' + y + ' = </b> <input id="gateIn" inputmode="numeric" autocomplete="off"></p>' +
    '<button class="pbtn" data-act="gateOk">확인</button><button class="pbtn gray" data-act="pclose">돌아가기</button><p id="gateMsg" class="small"></p></div>';
  G.gateOk = function () { if (parseInt($('#gateIn').value, 10) === x + y) showReport(); else $('#gateMsg').textContent = '답이 맞지 않습니다.'; };
};
G.pclose = function () { ov.hidden = true; ov.innerHTML = ''; };
var MODEL_TEXT = { single: '조건 하나(물)', additive: '가법 모형(물과 조명이 따로 영향)', interaction: '상호작용(조명에 따라 최적 물이 달라짐)' };
/* 식물 하나를 사실만 요약한다 (내려받기 파일에도 같은 값이 들어간다) */
function plantFacts(p, L) {
  var ex = L.experiments, d = distinct(p, L.records).length;
  var firstSuff = ex.filter(function (e) { return e.evidenceSufficientAfter; })[0];
  var byLight = {}, byWater = {};
  L.records.forEach(function (r) { (byLight[r.light] = byLight[r.light] || {})[r.water] = 1; (byWater[r.water] = byWater[r.water] || {})[r.light] = 1; });
  var subs = L.submissions;
  return { plantId: p.id, plantName: p.name, model: MODEL_TEXT[p.model], correctAnswer: answerText(p, p.answer), startedAt: L.startedAt, endedAt: L.endedAt,
    totalExperiments: ex.length, distinctConditions: d, repeatedExperiments: ex.length - d,
    changedOneConditionCount: ex.filter(function (e) { return e.changedFromPrevious === 1; }).length,
    comparedWaterUnderSameLight: Object.keys(byLight).some(function (k) { return Object.keys(byLight[k]).length >= 2; }),
    comparedAllThreeWatersUnderSameLight: Object.keys(byLight).some(function (k) { return Object.keys(byLight[k]).length === 3; }),
    comparedLightUnderSameWater: hasLight(p) ? Object.keys(byWater).some(function (k) { return Object.keys(byWater[k]).length === 2; }) : null,
    experimentsWhenEvidenceBecameSufficient: firstSuff ? firstSuff.n : null,
    experimentsAfterEvidenceSufficient: firstSuff ? ex.length - firstSuff.n : 0,
    submissions: subs.length, insufficientEvidenceCount: subs.filter(function (s) { return s.outcome === '증거 부족'; }).length,
    verificationFailCount: subs.filter(function (s) { return s.outcome === '검증 실패'; }).length,
    hintLevel: L.hintLevel, hintsPressed: L.hints.length, lifeDepletions: L.lifeDepletions, recharges: L.recharges, success: L.found,
    firstSubmissionSuccessWithoutHint: subs.length ? (subs[0].outcome === '연구 성공' && subs[0].hintLevelAtSubmit === 0) : null,
    experiments: ex, submissionLog: subs };
}
function plantReport(p, L, title) {
  var f = plantFacts(p, L), h = '<h2>' + title + ' <span class="small">' + f.model + ' · 정답: ' + esc(f.correctAnswer) + '</span></h2>';
  if (!f.totalExperiments && !f.submissions && !L.hints.length) return h + '<p>아직 시작하지 않았습니다.</p>';
  h += '<table><tr><th>연구 성공</th><td>' + (f.success ? '예 (' + when(f.endedAt) + ')' : '아직') + '</td></tr>' +
    '<tr><th>힌트 없이 첫 제출에 성공</th><td>' + (f.firstSubmissionSuccessWithoutHint === null ? '제출 전' : f.firstSubmissionSuccessWithoutHint ? '예' : '아니요') + '</td></tr>' +
    '<tr><th>실험</th><td>전체 ' + f.totalExperiments + '회 · 서로 다른 조건 ' + f.distinctConditions + '가지 · 반복 ' + f.repeatedExperiments + '회</td></tr>' +
    '<tr><th>직전 실험에서 조건 하나만 바꾼 실험</th><td>' + f.changedOneConditionCount + '회</td></tr>' +
    '<tr><th>직접 비교</th><td>같은 조명에서 물을 비교: ' + (f.comparedWaterUnderSameLight ? '예' + (f.comparedAllThreeWatersUnderSameLight ? ' (세 가지 모두)' : '') : '아니요') +
      (hasLight(p) ? ' · 같은 물에서 조명을 비교: ' + (f.comparedLightUnderSameWater ? '예' : '아니요') : '') + '</td></tr>' +
    '<tr><th>증거가 충분해진 시점</th><td>' + (f.experimentsWhenEvidenceBecameSufficient ? f.experimentsWhenEvidenceBecameSufficient + '번째 실험 (그 뒤 추가 실험 ' + f.experimentsAfterEvidenceSufficient + '회)' : '아직 충분하지 않음') + '</td></tr>' +
    '<tr><th>제출</th><td>' + f.submissions + '회 · 증거 부족 ' + f.insufficientEvidenceCount + '회 · 검증 실패 ' + f.verificationFailCount + '회</td></tr>' +
    '<tr><th>힌트</th><td>' + (f.hintsPressed ? f.hintLevel + '단계까지 (' + f.hintsPressed + '번 누름)' : '없음') + '</td></tr>' +
    '<tr><th>생명을 다 씀 / 다시 채움</th><td>' + f.lifeDepletions + '회 / ' + f.recharges + '회</td></tr></table>';
  if (f.submissionLog.length) h += '<table><tr><th>#</th><th>제출한 답</th><th>그때의 실험</th><th>증거</th><th>답의 정확성</th><th>힌트</th><th>결과</th></tr>' + f.submissionLog.map(function (s) {
    return '<tr><td>' + s.n + '</td><td>' + esc(s.answer) + (s.sameWaterAsPreviousPlant ? '<br><span class="small">앞 식물의 정답과 같은 물의 양</span>' : '') + '</td><td>' + s.experimentsAtSubmit + '회 (서로 다른 조건 ' + s.distinctConditionsAtSubmit + '가지)</td><td>' +
      (s.evidenceSufficient ? '충분' : '부족<br><span class="small">' + esc(s.lackingScope) + '</span>') + '</td><td>' + (s.answerCorrect === '미평가' ? '미평가' : s.answerCorrect ? '맞음' : '틀림') + '</td><td>' +
      (s.hintLevelAtSubmit ? s.hintLevelAtSubmit + '단계' : '없음') + '</td><td>' + esc(s.outcome) + '</td></tr>'; }).join('') + '</table>';
  if (f.experiments.length) h += '<p class="small">' + f.experiments.map(function (e) {
    return e.n + ') 물 ' + e.water + 'mL' + (e.light ? ' · 조명 ' + e.light + '시간' : '') + ' → 열매 ' + e.fruits + '개' +
      (e.changedFromPrevious != null ? ' [바꾼 조건 ' + e.changedFromPrevious + '개]' : ' [첫 실험]') + (e.isNewCondition ? '' : ' [반복]') +
      (e.componentsAfter != null ? ' [연결 묶음 ' + e.componentsBefore + '→' + e.componentsAfter + ']' : '') + (e.evidenceSufficientAfter ? ' [증거 충분]' : ''); }).join('<br>') + '</p>';
  return h;
}
function showReport() {
  var r = S.run;
  ov.innerHTML = '<div class="wrap"><h1>외계 식물 연구소 (3주차) — 플레이 관찰 기록</h1>' +
    '<p class="small">아이가 실제로 한 행동만 적습니다. 점수나 등급이 아니며, 한 번의 성공이나 적은 실험 횟수로 능력을 단정할 수 없습니다. “연결 묶음”은 물 세 가지와 조명 두 가지가 실험으로 몇 덩어리로 이어졌는지이며, 1이 되면 증거가 충분합니다. 증거가 부족한 제출은 답이 맞았는지 따지지 않아 “미평가”로 남습니다.</p>' +
    '<button class="pbtn" data-act="pdown">기록 내려받기 (JSON)</button><button class="pbtn warn" data-act="pwipe">3주차 기록 지우기</button><button class="pbtn gray" data-act="pclose">닫기</button>' +
    '<table><tr><th>시작</th><td>' + when(r.startedAt) + '</td></tr><tr><th>마지막 활동</th><td>' + when(r.lastAt) + '</td></tr>' +
    '<tr><th>필수 식물 3종 완료</th><td>' + (basicsDone() ? '예' : '아니요 (' + r.plants.slice(0, 3).filter(function (L) { return L.found; }).length + ' / 3)') + '</td></tr>' +
    '</table>' +
    PLANTS.map(function (p, i) { return plantReport(p, r.plants[i], (p.bonus ? '심화(선택) · ' : '식물 ' + (i + 1) + '호 · ') + p.name); }).join('') +
    '<p class="small">기록은 이 기기의 이 브라우저에만 저장됩니다.</p></div>';
}
function exportRun(r) { return { startedAt: r.startedAt, lastAt: r.lastAt, plants: PLANTS.map(function (p, i) { return plantFacts(p, r.plants[i]); }) }; }
G.pdown = function () {
  try {
    var data = { exportedAt: now(), game: 'Discovery Lab WEEK 03 — Alien Greenhouse', note: '관찰 기록입니다. 점수나 등급이 아닙니다.', current: exportRun(S.run), previousRuns: S.history.map(exportRun) };
    var a = document.createElement('a'), d = new Date();
    a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2));
    a.download = 'discovery-lab-week3-record-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { alert('내려받기에 실패했습니다.'); }
};
G.pwipe = function () {
  if (!confirm('이 기기에 저장된 3주차 플레이 기록을 모두 지울까요? 되돌릴 수 없습니다. (1·2주차 기록은 지워지지 않습니다.)')) return;
  try { slot.clear(); } catch (e) {}
  S = { v: 1, sound: S.sound, history: [], run: newRun() };
  PLANTS = plantsFor(S.run);
  G.pclose(); resetUi(); draw();
};

/* ───────── 시작 ───────── */
window.GH = { get PLANTS() { return PLANTS; }, WATERS: WATERS, LIGHTS: LIGHTS, SAME: SAME, KEY: KEY, yieldOf: yieldOf, allConds: allConds, evidence: evidence, judge: judge, suggest: suggest,
              LACK_TEXT: LACK_TEXT, maxYield: maxYield, state: function () { return S; } };
sndIcon(); resetUi();
loadArt(function () {
  if (art('bg')) { document.body.style.backgroundImage = 'linear-gradient(#0b1230b3, #0b1230d9), url("' + art('bg') + '")'; document.body.classList.add('artBg'); }
  draw();
});
})();
