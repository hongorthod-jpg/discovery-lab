/* DISCOVERY LAB — 미지의 법칙을 찾는 자유 실험실
   서버·빌드·외부 라이브러리 없이 index.html만 열면 실행된다. */
(function () {
'use strict';

var FAST = /[?&]fast=1/.test(location.search);   // 점검용: 연출 시간을 줄인다
var KEY = 'discoveryLab.v2';
var slot = DiscoveryReplay.latestSlot(KEY);
function ms(n) { return FAST ? 15 : n; }
function $(s) { return document.querySelector(s); }
function now() { return new Date().toISOString(); }

/* ───────── 조건과 광석 (게임 속 가상의 규칙이며 실제 자연법칙이 아니다) ───────── */
var CONDS = {
  light: { name: '조명', subj: '조명이', topic: '조명은', vals: ['빨강', '파랑'], cls: ['v-red', 'v-blue'] },
  temp:  { name: '온도', subj: '온도가', topic: '온도는', vals: ['낮음', '높음'], cls: ['v-cold', 'v-hot'] },
  wind:  { name: '바람', subj: '바람이', topic: '바람은', vals: ['약함', '강함'], cls: ['v-calm', 'v-windy'] }
};
var ANY = -1;   // "상관없음": 그 조건은 빛나는 데 영향을 주지 않는다
/* ── 조정할 수 있는 수치 ──────────────────────────────────────────
   실제로 해 보면서 바꾸는 값. 보호자 화면의 "에너지 설정"에서도 바꿀 수 있고,
   거기서 바꾼 값은 그 기기에 저장되어 아래 기본값보다 먼저 쓰인다. */
var DEFAULTS = {
  energy: [3, 3, 3, 3],   // 광석 1~4의 생명(❤️) 수. 실험은 생명을 쓰지 않는다.
  failCost: 1             // 법칙 제출이 실패(법칙 오류·증거 부족)했을 때 줄어드는 생명
};
/* 법칙은 "필요한 조건이 모두 맞으면 빛난다"는 한 가지 모양뿐이다 (조건 1~3개의 동시 충족).
   law: 조건마다 필요한 값(0 또는 1), 또는 ANY(상관없음).
   single: true 이면 "필요한 조건은 딱 하나"라고 미리 알려 주고, 후보도 조건 하나짜리로 한정한다. */
var BASE_ORES = [
  { id: 'ore1', conds: ['light', 'temp'],         law: { light: ANY, temp: 1 },          single: true, art: 'a', hue: 0 },
  { id: 'ore2', conds: ['light', 'temp', 'wind'], law: { light: 1, temp: ANY, wind: ANY },             art: 'b', hue: 0 },
  { id: 'ore3', conds: ['light', 'temp', 'wind'], law: { light: ANY, temp: ANY, wind: 1 },             art: 'a', hue: 70 },
  { id: 'ore4', conds: ['light', 'temp', 'wind'], law: { light: 0, temp: ANY, wind: 1 },               art: 'b', hue: 150 }
];
function predicts(law, vals) { for (var k in law) if (law[k] !== ANY && vals[k] !== law[k]) return false; return true; }
function needed(ore, law) { return ore.conds.filter(function (c) { return law[c] !== ANY; }); }
function lawEq(ore, x, y) { return ore.conds.every(function (c) { return x[c] === y[c]; }); }
function glows(ore, vals) { return predicts(ore.law, vals); }
function combos(ore) {
  var out = [{}];
  ore.conds.forEach(function (c) { var nx = []; out.forEach(function (o) { [0, 1].forEach(function (v) { var n = {}; for (var k in o) n[k] = o[k]; n[c] = v; nx.push(n); }); }); out = nx; });
  return out;
}
function same(ore, x, y) { return ore.conds.every(function (c) { return x[c] === y[c]; }); }
function diffCount(ore, x, y) { return ore.conds.filter(function (c) { return x[c] !== y[c]; }).length; }
function tried(ore, recs, vals) { return recs.some(function (r) { return same(ore, r.vals, vals); }); }
// 이 광석에서 가능한 법칙 후보 전부 (조건 하나 이상이 필요한 것만)
function allLaws(ore) {
  var out = [{}];
  ore.conds.forEach(function (c) { var nx = []; out.forEach(function (o) { [0, 1, ANY].forEach(function (v) { var n = {}; for (var k in o) n[k] = o[k]; n[c] = v; nx.push(n); }); }); out = nx; });
  return out.filter(function (l) { var n = needed(ore, l).length; return ore.single ? n === 1 : n >= 1; });
}
// 지금까지의 기록과 어긋나지 않는 법칙들
function consistentLaws(ore, recs) {
  return allLaws(ore).filter(function (l) { return recs.every(function (r) { return predicts(l, r.vals) === r.r; }); });
}
function lawText(law, ore) {
  var need = needed(ore, law), free = ore.conds.filter(function (c) { return law[c] === ANY; });
  return need.map(function (c) { return CONDS[c].subj + ' ' + CONDS[c].vals[law[c]]; }).join('이고 ') + '일 때 빛난다' +
    (free.length ? ' (' + free.map(function (c) { return CONDS[c].name; }).join('·') + '은 상관없음)' : '');
}
function valsText(ore, vals) { return ore.conds.map(function (c) { return CONDS[c].name + ' ' + CONDS[c].vals[vals[c]]; }).join(' · '); }
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

/* 검증 실험 고르기: 아직 해 보지 않은 조합 2~3개(모자라면 해 본 조합으로 채운다).
   틀린 법칙이 우연히 통과하지 않도록, 법칙의 예측과 실제가 갈리는 조합을 반드시 하나 넣는다. */
function pickTests(ore, recs, law) {
  var all = shuffle(combos(ore));
  var fresh = all.filter(function (v) { return !tried(ore, recs, v); });
  var old = all.filter(function (v) { return tried(ore, recs, v); });
  var breaks = function (v) { return predicts(law, v) !== glows(ore, v); };
  var want = ore.conds.length >= 3 ? 3 : 2, tests = [];
  var killer = fresh.filter(breaks)[0] || old.filter(breaks)[0];
  if (killer) tests.push(killer);
  fresh.concat(old).forEach(function (v) { if (tests.length < want && tests.indexOf(v) < 0) tests.push(v); });
  return shuffle(tests).map(function (v) { return { vals: v, predicted: predicts(law, v), actual: glows(ore, v), untried: !tried(ore, recs, v) }; });
}

/* ───────── 저장 (실패해도 게임은 계속된다) ───────── */
function newOreLog(ore, i) {
  return { id: ore.id, found: false, law: null, energy: maxEnergy(i), records: [], mustExperiment: false,
           experiments: [], submissions: [], hintLevel: 0, hints: [], energyDepletions: 0, recharges: 0, firstSubmitSuccessNoHint: null };
}
function oresFor(run) {
  return BASE_ORES.map((ore, i) => ({ ...ore, law: run.laws ? run.laws[i] : ore.law }));
}
function newRun(previous) {
  var last = previous && oresFor(previous);
  var used = new Set();
  var laws = BASE_ORES.map(function (ore, i) {
    function signature(law) { return needed(ore, law).map(k => k + law[k]).join('/'); }
    var options = allLaws(ore).filter(law => needed(ore, law).length === needed(ore, ore.law).length &&
      (!last || !lawEq(ore, law, last[i].law)) && !used.has(signature(law)));
    var law = DiscoveryReplay.pick(options);
    used.add(signature(law));
    return law;
  });
  return { fmt: 5, id: Date.now(), startedAt: now(), lastAt: now(), oreIdx: 0, finished: false, laws, ores: BASE_ORES.map(newOreLog) };
}
function cfg() { return (S && S.config && S.config.kind === 'lives') ? S.config : DEFAULTS; }
function maxEnergy(i) { var e = cfg().energy; return (e && e[i] > 0) ? e[i] : DEFAULTS.energy[i]; }
function failCost() { var c = cfg().failCost; return c >= 0 ? c : DEFAULTS.failCost; }
function load() {
  try { var s = slot.read(); if (s && s.v === 2 && s.run && s.run.ores) return s; } catch (e) {}
  return null;
}
var S = load() || { v: 2, history: [], sound: true };
if (!S.run || S.run.fmt !== 5) { S.run = newRun(); slot.write(S); }
var ORES = oresFor(S.run);
if (S.history.length) { S.history = []; slot.write(S, true); }
function save(replacing) { S.run.lastAt = now(); slot.write(S, replacing); }

/* ───────── 효과음 (파일 없이 브라우저에서 바로 만든다. 소리를 못 내는 기기에서는 조용히 넘어간다) ───────── */
var actx = null;
function audio() {
  if (!S.sound) return null;
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    actx = actx || new AC();
    if (actx.state === 'suspended' && actx.resume) actx.resume();   // 아이패드·사파리는 누른 뒤에야 소리가 켜진다
    return actx;
  } catch (e) { return null; }
}
// notes: [주파수, 시작(초), 길이(초), 끝 주파수(미끄러짐, 선택)]
function play(notes, type, vol) {
  var ac = audio(); if (!ac) return;
  try {
    var t0 = ac.currentTime + 0.01;
    notes.forEach(function (n) {
      var o = ac.createOscillator(), g = ac.createGain(), st = t0 + n[1], en = st + n[2];
      o.type = type || 'sine';
      o.frequency.setValueAtTime(n[0], st);
      if (n[3]) o.frequency.exponentialRampToValueAtTime(n[3], en);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(vol || 0.2, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, en);
      o.connect(g); g.connect(ac.destination);
      o.start(st); o.stop(en + 0.03);
    });
  } catch (e) {}
}
var sfx = {
  tap:    function () { play([[660, 0, 0.07]], 'triangle', 0.14); },                                            // 버튼
  pick:   function () { play([[520, 0, 0.06], [780, 0.05, 0.08]], 'triangle', 0.16); },                         // 조건 고르기
  charge: function () { play([[180, 0, 0.6, 720]], 'sawtooth', 0.07); },                                        // 실험 중 (올라가는 소리)
  glow:   function () { play([[523, 0, 0.14], [659, 0.1, 0.14], [784, 0.2, 0.14], [1047, 0.3, 0.4]], 'sine', 0.22); },   // 빛남
  dud:    function () { play([[220, 0, 0.22, 110]], 'triangle', 0.22); },                                       // 안 빛남
  empty:  function () { play([[330, 0, 0.12], [247, 0.12, 0.12], [165, 0.24, 0.25]], 'square', 0.08); },        // 에너지 끝
  refill: function () { play([[262, 0, 0.08], [330, 0.07, 0.08], [392, 0.14, 0.08], [523, 0.21, 0.08], [659, 0.28, 0.18]], 'square', 0.08); },   // 충전
  hint:   function () { play([[988, 0, 0.1], [1319, 0.09, 0.25]], 'sine', 0.18); },                             // 힌트
  submit: function () { play([[392, 0, 0.1], [392, 0.14, 0.1], [523, 0.28, 0.2]], 'triangle', 0.18); },         // 법칙 제출
  ok:     function () { play([[880, 0, 0.09], [1175, 0.08, 0.14]], 'sine', 0.2); },                             // 검증 맞음
  bad:    function () { play([[196, 0, 0.3, 98]], 'sawtooth', 0.12); },                                         // 검증 틀림 (반례)
  lose:   function () { play([[392, 0, 0.16], [330, 0.16, 0.16], [262, 0.32, 0.35]], 'triangle', 0.2); },       // 법칙 오류·증거 부족
  win:    function () { play([[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.2], [784, 0.56, 0.1], [1047, 0.66, 0.5]], 'triangle', 0.22);
                        play([[262, 0, 0.36], [392, 0.36, 0.3], [523, 0.66, 0.5]], 'sine', 0.14); },            // 연구 성공
  finale: function () { play([[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.15], [1319, 0.6, 0.15], [1568, 0.75, 0.6]], 'triangle', 0.22); }
};

/* ───────── 이미지 에셋 (없으면 CSS·SVG 그림을 그대로 쓴다) ───────── */
var ART = {
  bg_lab: 'assets/backgrounds/bg_lab.webp', reactor: 'assets/equipment/reactor.png', logo: 'assets/ui/logo.png',
  crystal_a_off: 'assets/crystals/crystal_a_off.png', crystal_a_on: 'assets/crystals/crystal_a_on.png',
  crystal_b_off: 'assets/crystals/crystal_b_off.png', crystal_b_on: 'assets/crystals/crystal_b_on.png'
};
var ART_OK = {};
function art(n) { return ART_OK[n] ? ART[n] : null; }
function loadArt(done) {
  var names = Object.keys(ART), left = names.length, fired = false;
  function fin() { if (!fired) { fired = true; done(); } }
  names.forEach(function (n) {
    var im = new Image();
    im.onload = function () { ART_OK[n] = im.naturalWidth > 0; if (--left === 0) fin(); };
    im.onerror = function () { ART_OK[n] = false; if (--left === 0) fin(); };
    im.src = ART[n];
  });
  setTimeout(fin, 2500);
}

/* ───────── 화면 ───────── */
var stage = $('#stage'), modal = $('#modal');
var H = {}, G = {};
var QUIET = { set: 1, run: 1, refill: 1, hint: 1, lsubmit: 1, lc: 1, lv: 1 };
document.addEventListener('click', function (e) {
  var el = e.target.closest ? e.target.closest('[data-act]') : null;
  if (!el || el.disabled) return;
  var f = H[el.dataset.act] || G[el.dataset.act];
  if (f) { if (!QUIET[el.dataset.act]) sfx.tap(); f(el); }
});
G.restart = function () {
  modal.hidden = false;
  modal.innerHTML = '<div class="sheet"><p class="sentence">새 광석을 연구할까?</p><p class="sub">빛나는 법칙이 달라져요. 이전 플레이 기록은 지워져요.</p><div class="actions"><button class="big alt" data-act="rno">취소</button><button class="big" data-act="ryes">새 문제로 시작</button></div></div>';
  var keep = H;
  H = { rno: function () { modal.hidden = true; modal.innerHTML = ''; H = keep; },
        ryes: function () { S.run = newRun(S.run); ORES = oresFor(S.run); save(true); modal.hidden = true; modal.innerHTML = ''; resetUi(); drawLab(); } };
};
G.sound = function () { S.sound = !S.sound; sndIcon(); save(); if (S.sound) sfx.pick(); };
function sndIcon() { $('#snd').classList.toggle('off', !S.sound); $('#snd').textContent = S.sound ? '🔊' : '🔇'; }

var ORE_SVG = '<svg viewBox="0 0 130 120"><polygon points="65,4 104,34 120,84 84,116 40,116 10,80 26,32" fill="currentColor"/>' +
  '<polygon points="65,4 104,34 70,56 26,32" fill="#fff" opacity=".35"/><polygon points="70,56 104,34 120,84 84,116" fill="#000" opacity=".18"/></svg>';
function chip(c, v) { return '<span class="chip ' + CONDS[c].cls[v] + '">' + CONDS[c].vals[v] + '</span>'; }
function resChip(r) { return '<span class="res ' + (r ? 'on' : 'off') + '">' + (r ? '✨ 빛남' : '● 안 빛남') + '</span>'; }

/* 화면 안의 일시적인 상태(고른 조건, 강조 줄 등) */
var ui = null;
function resetUi() { ui = { sel: {}, st: 'idle', busy: false, hlRows: [], hintMsg: '', suggest: null, note: '' }; }
function cur() { return { ore: ORES[S.run.oreIdx], log: S.run.ores[S.run.oreIdx] }; }

function drawTop() {
  $('#ores').innerHTML = ORES.map(function (o, i) {
    var L = S.run.ores[i];
    return '<span class="oreTab' + (i === S.run.oreIdx && !S.run.finished ? ' cur' : '') + (L.found ? ' done' : '') + '">' + (L.found ? '✔' : '◆') + ' ' + (i + 1) + '</span>';
  }).join('');
}
function benchHTML(ore, sel, st) {
  var k = 'crystal_' + ore.art, on = art(k + '_on'), off = art(k + '_off'), reactor = art('reactor'), useArt = !!(on && off);
  var inner = useArt ? '<img class="oreImg off" alt="" src="' + off + '"><img class="oreImg on" alt="" src="' + on + '">' : ORE_SVG;
  return '<div class="bench st-' + st + (reactor ? ' hasReactor' : '') + '">' +
    (reactor ? '<img class="reactor" alt="" src="' + reactor + '">' : '') +
    '<div class="lamp l-' + (sel.light == null ? 'x' : sel.light) + '"><div class="lampHead"></div><div class="beam"></div></div>' +
    (sel.wind === 1 ? '<div class="windy">💨</div>' : '') +
    '<div class="ore ore-' + ore.id + (useArt ? ' art' : '') + '"' + (useArt && ore.hue ? ' style="--hue:' + ore.hue + 'deg"' : '') + '>' + inner + '</div>' +
    '<div class="plate p-' + (sel.temp == null ? 'x' : sel.temp) + '">' + (sel.temp === 1 ? '🔥' : sel.temp === 0 ? '❄️' : '') + '</div>' +
    '<div class="resTag">' + (st === 'lit' ? '✨ 빛남!' : st === 'dark' ? '안 빛남' : '') + '</div></div>';
}
function drawLab() {
  $('#restart').disabled = ui.busy;
  drawTop();
  if (S.run.finished) { drawFinale(); return; }
  var c = cur(), ore = c.ore, L = c.log, sel = ui.sel, maxE = maxEnergy(S.run.oreIdx);
  var ready = ore.conds.every(function (k) { return sel[k] != null; });
  var ctrl = ore.conds.map(function (k) {
    return '<div class="grp"><span>' + CONDS[k].name + '</span><div>' + [0, 1].map(function (v) {
      var sg = ui.suggest && ui.suggest[k] === v;
      return '<button class="opt ' + CONDS[k].cls[v] + (sel[k] === v ? ' sel' : '') + (sg ? ' suggest' : '') + '" data-act="set" data-k="' + k + '" data-v="' + v + '">' + CONDS[k].vals[v] + '</button>';
    }).join('') + '</div></div>';
  }).join('');
  var pips = ''; for (var i = 0; i < Math.max(maxE, L.energy); i++) pips += '<i class="' + (i < L.energy ? 'full' : '') + '">❤️</i>';
  var runBtn = L.found ? '<button class="big" data-act="next">' + (S.run.oreIdx < ORES.length - 1 ? '다음 광석 ▶' : '끝! ▶') + '</button>'
    : '<button class="big" data-act="run"' + (ready && !ui.busy ? '' : ' disabled') + '>실험</button>';
  var recs = L.records.length ? L.records.map(function (r, i) {
    return '<li class="' + (ui.hlRows.indexOf(i) >= 0 ? 'hl' : '') + (r.verify ? ' ver' : '') + '"><b>' + (r.verify ? '검증' : (i + 1)) + '</b>' +
      ore.conds.map(function (k) { return chip(k, r.vals[k]); }).join('') + resChip(r.r) + '</li>';
  }).join('') : '<li class="empty">—</li>';
  stage.innerHTML =
    // 판정에 쓰는 전제(법칙의 모양과 범위)는 처음부터 알려 준다. 숨기는 것은 정답뿐이다.
    '<div id="goal"><h2>미지의 광석 0' + (S.run.oreIdx + 1) + '</h2>' +
      (ore.single ? '<p>' + ore.conds.map(function (k) { return CONDS[k].name; }).join(', ') + ' 중 <b>딱 한 가지 조건만</b> 광석이 빛나는 데 영향을 줍니다. 어떤 조건인지 알아내세요.</p>'
                  : '<p>광석이 빛나는 데 필요한 조건은 <b>하나일 수도, 여러 개일 수도</b> 있습니다. 필요한 조건이 모두 맞으면 빛납니다.</p>') +
      '<p class="form"><small>찾아야 하는 법칙</small>' + ore.conds.map(function (k) { return '<span class="nw">' + CONDS[k].name + ' <span class="blank">?</span></span>'; }).join(' ') + ' 일 때 빛난다.</p>' +
      '<small class="fict">게임 속 규칙이에요</small></div>' +
    (L.found ? '<p class="found">✔ ' + lawText(L.law, ore) + '</p>' : '') +
    '<div class="lab">' +
      '<section class="equip">' + benchHTML(ore, sel, ui.st) + ctrl + runBtn + '</section>' +
      '<section class="side"><h3>실험 기록</h3><div class="recHead"><b></b>' + ore.conds.map(function (k) { return '<span>' + CONDS[k].name + '</span>'; }).join('') + '<span class="r">결과</span></div><ol class="recs">' + recs + '</ol>' +
        (ui.hintMsg ? '<p class="hintMsg">💡 ' + ui.hintMsg + '</p>' : '') +
        (ui.note ? '<p class="noteMsg">↻ ' + ui.note + '</p>' : '') +
        (L.found ? '' : '<div class="energy" aria-label="생명 ' + L.energy + '">' + pips + '</div><div class="actions">' +
          (L.energy <= 0 ? '<button class="big refill" data-act="refill">❤️ 다시 채우기</button>'
            : '<button class="big law" data-act="law"' + (L.mustExperiment ? ' disabled' : '') + '>법칙 제출' + (L.mustExperiment ? '<small>안 해 본 실험 먼저</small>' : '') + '</button>') + '<button class="big alt" data-act="hint">💡 힌트</button></div>') +
      '</section></div>';
  H = labHandlers;
  var ol = stage.querySelector('.recs'); if (ol) ol.scrollTop = ol.scrollHeight;
}

var labHandlers = {
  set: function (el) { if (ui.busy) return; sfx.pick(); ui.sel[el.dataset.k] = +el.dataset.v; ui.st = 'idle'; drawLab(); },
  run: function () {
    var c = cur(), ore = c.ore, L = c.log;
    if (ui.busy || L.found) return;
    if (!ore.conds.every(function (k) { return ui.sel[k] != null; })) return;
    ui.busy = true; ui.st = 'run'; ui.hlRows = []; ui.suggest = null; ui.hintMsg = ''; ui.note = ''; sfx.charge(); drawLab();
    setTimeout(function () {
      if (cur().log !== L) return;
      var vals = {}; ore.conds.forEach(function (k) { vals[k] = ui.sel[k]; });
      var r = glows(ore, vals);
      var mine = L.records.filter(function (x) { return !x.verify; }), prev = mine[mine.length - 1];
      var before = consistentLaws(ore, L.records).length, isNew = !tried(ore, L.records, vals);
      L.records.push({ vals: vals, r: r });
      var after = consistentLaws(ore, L.records).length;
      // 실험 횟수가 아니라, 이 실험이 가능한 법칙 후보를 얼마나 줄였는지를 적는다
      L.experiments.push({ n: L.experiments.length + 1, conditions: valsText(ore, vals), glow: r,
                           changedFromPrevious: prev ? diffCount(ore, prev.vals, vals) : null,
                           oneStepFromGlow: L.records.slice(0, -1).some(function (x) { return x.r && diffCount(ore, x.vals, vals) === 1; }),
                           candidatesBefore: before, candidatesAfter: after, repeated: !isNew, at: now() });
      if (isNew) L.mustExperiment = false; else ui.note = '이미 해 본 실험이야.' + (L.mustExperiment ? ' 안 해 본 실험을 해야 법칙을 낼 수 있어.' : '');   // 실패한 뒤에는 새로운 실험을 해야 다시 제출할 수 있다
      save();
      ui.busy = false; ui.st = r ? 'lit' : 'dark'; (r ? sfx.glow : sfx.dud)(); drawLab();
    }, ms(700));
  },
  refill: function () {   // 충전해도 지금까지의 실험 기록은 그대로 둔다
    var c = cur(); c.log.energy = maxEnergy(S.run.oreIdx); c.log.recharges++; save(); sfx.refill();
    ui.st = 'idle'; drawLab();
  },
  hint: function () {
    var c = cur(), ore = c.ore, L = c.log;
    L.hintLevel = Math.min(3, L.hintLevel + 1);
    L.hints.push({ level: L.hintLevel, at: now() }); save(); sfx.hint();
    ui.hlRows = []; ui.suggest = null;
    if (L.hintLevel === 1) {   // 1단계: 조건 하나만 다른 두 줄 강조
      var pair = null, weak = null;   // 결과가 달라진 두 줄을 먼저 고른다
      for (var i = 0; i < L.records.length && !pair; i++) for (var j = i + 1; j < L.records.length && !pair; j++)
        if (diffCount(ore, L.records[i].vals, L.records[j].vals) === 1) { if (L.records[i].r !== L.records[j].r) pair = [i, j]; else weak = weak || [i, j]; }
      pair = pair || weak;
      if (pair) { ui.hlRows = pair; ui.hintMsg = '이 두 줄을 봐.'; } else ui.hintMsg = '하나만 다른 두 줄이 아직 없어.';
    } else if (L.hintLevel === 2) ui.hintMsg = '하나만 바꿔 보면 어떨까?';   // 2단계
    else {                                                                    // 3단계: 다음 실험 하나 추천
      ui.suggest = suggestNext(ore, L.records);
      ui.hintMsg = ui.suggest ? '이 실험 어때?' : '이제 법칙을 내 봐!';
    }
    drawLab();
  },
  law: function () { openLaw(); },
  next: function () {
    if (S.run.oreIdx < ORES.length - 1) S.run.oreIdx++; else { S.run.finished = true; sfx.finale(); }
    save(); resetUi(); drawLab();
  }
};
/* 다음 실험 추천: 이미 한 실험(빛난 실험 먼저)에서 조건 하나만 바꾼, 아직 안 해 본 실험 */
function suggestNext(ore, recs) {
  if (!recs.length) return combos(ore)[0];
  var order = recs.filter(function (r) { return r.r; }).reverse().concat(recs.filter(function (r) { return !r.r; }).reverse());
  for (var i = 0; i < order.length; i++) for (var k = 0; k < ore.conds.length; k++) {
    var v = {}; ore.conds.forEach(function (c) { v[c] = order[i].vals[c]; });
    v[ore.conds[k]] = 1 - v[ore.conds[k]];
    if (!tried(ore, recs, v)) return v;
  }
  return combos(ore).filter(function (c) { return !tried(ore, recs, c); })[0] || null;
}

/* ── 법칙 만들기: 조건마다 [값 / 값 / 상관없음] 중 하나를 직접 고른다. 처음에는 아무것도 골라져 있지 않다. ── */
function openLaw() {
  var c = cur(), ore = c.ore, pick = {};
  function draw() {
    var all = ore.conds.every(function (k) { return pick[k] != null; });
    var some = ore.conds.some(function (k) { return pick[k] === 0 || pick[k] === 1; });
    var rows = ore.conds.map(function (k) {
      return '<div class="grp"><span>' + CONDS[k].name + '</span><div>' + [0, 1, ANY].map(function (v) {
        return '<button class="opt ' + (v === ANY ? 'v-any' : CONDS[k].cls[v]) + (pick[k] === v ? ' sel' : '') + '" data-act="lv" data-k="' + k + '" data-v="' + (v === ANY ? 'x' : v) + '">' + (v === ANY ? '상관없음' : CONDS[k].vals[v]) + '</button>';
      }).join('') + '</div></div>';
    }).join('');
    var mine = ore.conds.map(function (k) {
      return '<span class="nw">' + CONDS[k].name + ' <span class="blank' + (pick[k] != null ? ' fill' : '') + '">' + (pick[k] == null ? '?' : pick[k] === ANY ? '상관없음' : CONDS[k].vals[pick[k]]) + '</span></span>';
    }).join(' ');
    modal.hidden = false;
    modal.innerHTML = '<div class="sheet"><p class="sentence small2"><small>나의 발견</small>' + mine + '</p>' + rows +
      (all && !some ? '<p class="note">필요한 조건은 하나 이상이어야 해요.</p>' : '') +
      '<div class="actions"><button class="big alt" data-act="lclose">닫기</button><button class="big law" data-act="lsubmit"' + (all && some ? '' : ' disabled') + '>제출' + (failCost() ? '<small>틀리면 ❤️-' + failCost() + '</small>' : '') + '</button></div></div>';
  }
  H = { lv: function (el) { sfx.pick(); pick[el.dataset.k] = el.dataset.v === 'x' ? ANY : +el.dataset.v; draw(); },
        lclose: function () { closeModal(); },
        lsubmit: function () { var law = {}; ore.conds.forEach(function (k) { law[k] = pick[k]; }); submitLaw(law); } };
  draw();
}
function closeModal() { modal.hidden = true; modal.innerHTML = ''; drawLab(); }

/* ── 법칙 제출 ──
   결과는 세 가지다.
   · 법칙 오류: 법칙이 실제와 다르다. 반례를 보여 준다.
   · 증거 부족: 법칙은 맞지만, 내 실험 기록에 맞는 법칙이 아직 여러 개다. 맞혔어도 성공이 아니다.
   · 연구 성공: 법칙이 맞고, 내 실험 기록이 가능한 법칙을 이것 하나로 좁혔다.
   실패(법칙 오류·증거 부족)하면 에너지가 줄고, 새로운 실험을 해야 다시 제출할 수 있다. */
function judge(ore, recs, law) {
  var cons = consistentLaws(ore, recs);
  var right = lawEq(ore, law, ore.law);
  return { candidates: cons.length, right: right,
           fitsRecords: cons.some(function (l) { return lawEq(ore, l, law); }),
           outcome: !right ? '법칙 오류' : cons.length === 1 ? '연구 성공' : '증거 부족' };
}
function submitLaw(law) {
  var c = cur(), ore = c.ore, L = c.log;
  var j = judge(ore, L.records, law), success = j.outcome === '연구 성공';
  var tests = j.outcome === '증거 부족' ? [] : pickTests(ore, L.records, law);   // 증거 부족일 때는 검증 실험으로 새 정보를 주지 않는다
  var cost = success ? 0 : Math.min(failCost(), L.energy);
  L.submissions.push({ n: L.submissions.length + 1, law: lawText(law, ore), conditionsInLaw: needed(ore, law).length, at: now(), outcome: j.outcome,
    recordsAtSubmit: L.records.length, lawsStillPossible: j.candidates, evidence: j.candidates === 1 ? '충분' : '부족',
    lawFitsRecords: j.fitsRecords, hintLevelAtSubmit: L.hintLevel, energyBefore: L.energy, energyLost: cost,
    tests: tests.map(function (t) { return { conditions: valsText(ore, t.vals), predicted: t.predicted, actual: t.actual, untried: t.untried }; }),
    success: success });
  if (L.firstSubmitSuccessNoHint === null) L.firstSubmitSuccessNoHint = success && L.hintLevel === 0;
  if (success) { L.found = true; L.law = law; L.foundAt = now(); }
  else {
    var was = L.energy; L.energy -= cost; if (was > 0 && L.energy === 0) { L.energyDepletions++; setTimeout(sfx.empty, ms(1400)); }
        tests.forEach(function (t) { if (t.predicted !== t.actual && !tried(ore, L.records, t.vals)) L.records.push({ vals: t.vals, r: t.actual, verify: true }); });
    // 새로운 실험을 해야 다시 제출할 수 있다 (해 볼 실험이 남아 있지 않으면 막지 않는다)
    L.mustExperiment = combos(ore).some(function (v) { return !tried(ore, L.records, v); });
  }
  save();

  var shown = 0;   // 검증 실험을 하나씩 보여 준다
  function draw() {
    var rows = tests.map(function (t, i) {
      if (i >= shown) return '<li class="wait"><b>검증 ' + (i + 1) + '</b><span class="dots">…</span></li>';
      var ok = t.predicted === t.actual;
      return '<li class="' + (ok ? 'ok' : 'bad') + '"><b>검증 ' + (i + 1) + '</b>' + ore.conds.map(function (k) { return chip(k, t.vals[k]); }).join('') +
        '<span class="vs"><small>내 법칙</small>' + resChip(t.predicted) + '</span><span class="vs"><small>결과</small>' + resChip(t.actual) + '</span><span class="mark">' + (ok ? '✔' : '✘') + '</span></li>';
    }).join('');
    var done = shown >= tests.length;
    var verdict = success ? '<p class="verdict ok">🎉 연구 성공!</p>'
      : j.outcome === '법칙 오류' ? '<p class="verdict bad">법칙 오류 <small>반례가 있어</small></p>'
      : '<p class="verdict mid">증거 부족 <small>내 기록에 맞는 법칙이 아직 ' + j.candidates + '개</small></p>';
    modal.hidden = false;
    modal.innerHTML = '<div class="sheet"><p class="sentence small2">' + lawText(law, ore) + '.</p>' + (tests.length ? '<ol class="recs tests">' + rows + '</ol>' : '') +
      (done ? verdict + (cost ? '<p class="cost">❤️ -' + cost + '</p>' : '') +
        '<div class="actions"><button class="big" data-act="vclose">' + (success ? '좋아!' : '실험 더 하기') + '</button></div>' : '') + '</div>';
  }
  H = { vclose: function () { resetUi(); if (success) ui.st = 'lit'; closeModal(); } };
  sfx.submit(); draw();
  if (!tests.length) { setTimeout(sfx.lose, ms(600)); return; }
  (function step() {
    setTimeout(function () {
      if (cur().log !== L) return;
      shown++; var t = tests[shown - 1];
      (t.predicted === t.actual ? sfx.ok : sfx.bad)(); draw();
      if (shown < tests.length) step(); else setTimeout(success ? sfx.win : sfx.lose, ms(450));
    }, ms(900));
  })();
}

function drawFinale() {
  stage.innerHTML = '<div class="finale"><p class="bigEmoji">🎉</p><h2>법칙 ' + S.run.ores.filter(function (L) { return L.law; }).length + '개 발견!</h2>' +
    S.run.ores.map(function (L, i) { return L.law ? '<p class="found">◆ ' + (i + 1) + ' — ' + lawText(L.law, ORES[i]) + '</p>' : ''; }).join('') +
    '<div class="actions"><button class="big alt" data-act="again">처음부터 다시</button></div></div>';
  H = { again: G.restart };
}

/* ───────── 보호자 화면 (기록은 여기에만 보인다) ───────── */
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
function oreReport(ore, L, i) {
  var ex = L.experiments, changed = ex.filter(function (e) { return e.changedFromPrevious != null; });
  var one = changed.filter(function (e) { return e.changedFromPrevious === 1; }).length;
  var h = '<h2>광석 ' + (i + 1) + ' <span class="small">조건 ' + ore.conds.length + '개 · 생명 ' + maxEnergy(i) + ' · 정답: ' + lawText(ore.law, ore) + ' · 후보 ' + allLaws(ore).length + '개' + (ore.single ? ' (“딱 한 가지”라고 알려 줌)' : ' (조건 개수는 알려 주지 않음)') + '</span></h2>';
  if (!ex.length && !L.submissions.length && !L.hints.length) return h + '<p>아직 시작하지 않았습니다.</p>';
  h += '<table><tr><th>법칙 발견</th><td>' + (L.found ? '예 (' + when(L.foundAt) + ')' : '아직') + '</td></tr>' +
    '<tr><th>힌트 없이 첫 제출에 성공</th><td>' + (L.firstSubmitSuccessNoHint === null ? '제출 전' : L.firstSubmitSuccessNoHint ? '예' : '아니요') + '</td></tr>' +
    '<tr><th>실험 횟수</th><td>' + ex.length + '회</td></tr>' +
    '<tr><th>실험이 법칙 후보를 줄인 정도</th><td>' + (ex.length ? '후보 ' + ex[0].candidatesBefore + '개 → ' + ex.map(function (e) { return e.candidatesAfter; }).join(' → ') +
      ' <span class="small">(후보를 줄인 실험 ' + ex.filter(function (e) { return e.candidatesAfter < e.candidatesBefore; }).length + '회 / 전체 ' + ex.length + '회. 1개가 되면 증거 충분)</span>' : '-') + '</td></tr>' +
    '<tr><th>직전 실험에서 바꾼 조건 수</th><td>' + (changed.length ? changed.map(function (e) { return e.changedFromPrevious; }).join(', ') + ' <span class="small">(하나만 바꾼 실험 ' + one + '회 / 직전 실험이 있는 실험 ' + changed.length + '회)</span>' : '-') + '</td></tr>' +
    '<tr><th>법칙 제출 횟수</th><td>' + L.submissions.length + '회</td></tr>' +
    '<tr><th>힌트 사용</th><td>' + (L.hints.length ? L.hintLevel + '단계까지 (' + L.hints.length + '번 누름)' : '없음') + '</td></tr>' +
    '<tr><th>빛난 실험에서 조건 하나만 바꾼 실험</th><td>' + ex.filter(function (e) { return e.oneStepFromGlow; }).length + '회</td></tr>' +
    '<tr><th>생명을 다 씀 / 다시 채움</th><td>' + L.energyDepletions + '회 / ' + L.recharges + '회 <span class="small">(실험은 생명을 쓰지 않습니다. 생명은 제출이 틀렸을 때만 줄어듭니다.)</span></td></tr></table>';
  if (L.submissions.length) h += '<h3>법칙 제출</h3><table><tr><th>#</th><th>제출한 법칙</th><th>그때까지의 증거</th><th>힌트</th><th>결과</th><th>생명</th></tr>' + L.submissions.map(function (s) {
    return '<tr><td>' + s.n + '</td><td>' + esc(s.law) + '</td><td>' + s.evidence + ' <span class="small">(기록 ' + s.recordsAtSubmit + '줄, 가능한 법칙 ' + s.lawsStillPossible + '개' + (s.lawFitsRecords ? '' : ', 제출한 법칙이 기록과 어긋남') + ')</span></td><td>' +
      (s.hintLevelAtSubmit ? s.hintLevelAtSubmit + '단계' : '없음') + '</td><td>' + esc(s.outcome) + '</td><td>' + (s.energyLost ? '-' + s.energyLost : '-') + '</td></tr>'; }).join('') + '</table>';
  if (ex.length) h += '<h3>실험 기록</h3><p class="small">' + ex.map(function (e) {
    return e.n + ') ' + esc(e.conditions) + (e.glow ? ' → 빛남' : ' → 안 빛남') + (e.changedFromPrevious != null ? ' [바꾼 조건 ' + e.changedFromPrevious + '개]' : ' [첫 실험]') + ' [후보 ' + e.candidatesBefore + '→' + e.candidatesAfter + ']' + (e.oneStepFromGlow ? ' [빛난 실험에서 하나만 바꿈]' : '') + (e.repeated ? ' [이미 한 실험]' : ''); }).join('<br>') + '</p>';
  return h;
}
function showReport() {
  var run = S.run;
  ov.innerHTML = '<div class="wrap"><h1>DISCOVERY LAB — 플레이 관찰 기록</h1>' +
    '<p class="small">아이가 실제로 한 행동만 적습니다. 점수나 등급이 아니며, 한 번의 플레이로 능력을 단정할 수 없습니다. “증거 충분”은 제출하던 때의 기록만으로 가능한 법칙이 하나로 좁혀졌다는 뜻입니다. 법칙을 맞혔어도 증거가 부족하면 “연구 성공”이 아니라 “증거 부족”으로 남습니다.</p>' +
    '<button class="pbtn" data-act="pdown">기록 내려받기 (JSON)</button><button class="pbtn warn" data-act="pwipe">기록 지우기</button><button class="pbtn gray" data-act="pclose">닫기</button>' +
    '<table><tr><th>시작</th><td>' + when(run.startedAt) + '</td></tr><tr><th>마지막 활동</th><td>' + when(run.lastAt) + '</td></tr>' +
    '<tr><th>광석 ' + ORES.length + '개 모두 발견</th><td>' + (run.finished ? '예' : '아니요') + '</td></tr></table>' +
    '<h2>생명 설정 <span class="small">해 보면서 조정하세요. 저장하면 아직 못 찾은 광석의 생명이 새 값으로 채워집니다.</span></h2>' +
    '<p>' + ORES.map(function (o, i) { return '광석 ' + (i + 1) + ' <input class="cfgE" type="number" min="1" max="20" value="' + maxEnergy(i) + '"> '; }).join('') +
    ' 제출이 틀렸을 때 줄어드는 생명 <input id="cfgC" type="number" min="0" max="10" value="' + failCost() + '"> ' +
    '<button class="pbtn" data-act="pcfg">저장</button><button class="pbtn gray" data-act="pcfgReset">기본값</button> <span id="cfgMsg" class="small"></span></p>' +
    ORES.map(function (o, i) { return oreReport(o, run.ores[i], i); }).join('') +
    '<p class="small">기록은 이 기기의 이 브라우저에만 저장됩니다.</p></div>';
}
function applyCfg(c, msg) {
  if (c) { c.kind = 'lives'; S.config = c; } else delete S.config;
  S.run.ores.forEach(function (L, i) { if (!L.found) L.energy = maxEnergy(i); });
  save(); showReport(); $('#cfgMsg').textContent = msg; resetUi(); drawLab();
}
G.pcfg = function () {
  var e = [].map.call(document.querySelectorAll('.cfgE'), function (x) { return Math.max(1, Math.min(20, parseInt(x.value, 10) || 1)); });
  applyCfg({ energy: e, failCost: Math.max(0, Math.min(10, parseInt($('#cfgC').value, 10) || 0)) }, '저장했습니다.');
};
G.pcfgReset = function () { applyCfg(null, '기본값으로 되돌렸습니다.'); };
G.pdown = function () {
  try {
    var data = { exportedAt: now(), note: '관찰 기록입니다. 점수나 등급이 아닙니다.', settings: { energy: ORES.map(function (o, i) { return maxEnergy(i); }), failCost: failCost() }, current: S.run, previousRuns: S.history };
    var a = document.createElement('a'), d = new Date();   // file:// 로 열어도 파일 이름이 지켜지도록 data: 주소를 쓴다
    a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2));
    a.download = 'discovery-lab-record-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { alert('내려받기에 실패했습니다.'); }
};
G.pwipe = function () {
  if (!confirm('이 기기에 저장된 플레이 기록을 모두 지울까요? 되돌릴 수 없습니다.')) return;
  try { slot.clear(); localStorage.removeItem('discoveryLab.v1'); } catch (e) {}
  S = { v: 2, history: [], sound: S.sound, config: S.config }; S.run = newRun();
  ORES = oresFor(S.run);
  G.pclose(); resetUi(); drawLab();
};

/* ───────── 시작 ───────── */
window.DL = { ANY: ANY, allLaws: allLaws, lawEq: lawEq, judge: judge, maxEnergy: maxEnergy, failCost: failCost, get ORES() { return ORES; }, CONDS: CONDS, glows: glows, combos: combos, consistentLaws: consistentLaws, pickTests: pickTests, state: function () { return S; } };
sndIcon(); resetUi();
loadArt(function () {
  if (art('bg_lab')) { document.body.style.backgroundImage = 'linear-gradient(#0b1230b3, #0b1230d9), url("' + art('bg_lab') + '")'; document.body.classList.add('artBg'); }
  if (art('logo')) $('#brand').innerHTML = '<img alt="DISCOVERY LAB" src="' + art('logo') + '">';
  drawLab();
});
})();
