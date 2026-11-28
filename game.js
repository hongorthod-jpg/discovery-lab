/* DISCOVERY LAB — 미지의 법칙을 찾는 자유 실험실
   서버·빌드·외부 라이브러리 없이 index.html만 열면 실행된다. */
(function () {
'use strict';

var FAST = /[?&]fast=1/.test(location.search);   // 점검용: 연출 시간을 줄인다
var KEY = 'discoveryLab.v2';
function ms(n) { return FAST ? 15 : n; }
function $(s) { return document.querySelector(s); }
function now() { return new Date().toISOString(); }

/* ───────── 조건과 광석 (게임 속 가상의 규칙이며 실제 자연법칙이 아니다) ───────── */
var CONDS = {
  light: { name: '조명', subj: '조명이', vals: ['빨강', '파랑'], cls: ['v-red', 'v-blue'] },
  temp:  { name: '온도', subj: '온도가', vals: ['낮음', '높음'], cls: ['v-cold', 'v-hot'] },
  wind:  { name: '바람', subj: '바람이', vals: ['약함', '강함'], cls: ['v-calm', 'v-windy'] }
};
// 원인은 광석마다 하나이고 서로 다르다. 에너지는 전체 조합 수보다 적다.
var ORES = [
  { id: 'ore1', conds: ['light', 'temp'],         cause: 'temp',  value: 1, energy: 3, art: 'a', hue: 0 },
  { id: 'ore2', conds: ['light', 'temp', 'wind'], cause: 'light', value: 1, energy: 6, art: 'b', hue: 0 },
  { id: 'ore3', conds: ['light', 'temp', 'wind'], cause: 'wind',  value: 1, energy: 6, art: 'a', hue: 70 }
];
function glows(ore, vals) { return vals[ore.cause] === ore.value; }
function combos(ore) {
  var out = [{}];
  ore.conds.forEach(function (c) { var nx = []; out.forEach(function (o) { [0, 1].forEach(function (v) { var n = {}; for (var k in o) n[k] = o[k]; n[c] = v; nx.push(n); }); }); out = nx; });
  return out;
}
function same(ore, x, y) { return ore.conds.every(function (c) { return x[c] === y[c]; }); }
function diffCount(ore, x, y) { return ore.conds.filter(function (c) { return x[c] !== y[c]; }).length; }
function tried(ore, recs, vals) { return recs.some(function (r) { return same(ore, r.vals, vals); }); }
function allLaws(ore) { var l = []; ore.conds.forEach(function (c) { [0, 1].forEach(function (v) { l.push({ cond: c, val: v }); }); }); return l; }
function predicts(law, vals) { return vals[law.cond] === law.val; }
// 지금까지의 기록과 어긋나지 않는 법칙들
function consistentLaws(ore, recs) {
  return allLaws(ore).filter(function (l) { return recs.every(function (r) { return predicts(l, r.vals) === r.r; }); });
}
function lawText(law) { return CONDS[law.cond].subj + ' ' + CONDS[law.cond].vals[law.val] + '일 때 빛난다'; }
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
function newOreLog(ore) {
  return { id: ore.id, found: false, law: null, energy: ore.energy, round: 1, records: [],
           experiments: [], submissions: [], hintLevel: 0, hints: [], energyDepletions: 0, firstSubmitSuccessNoHint: null };
}
function newRun() { return { id: Date.now(), startedAt: now(), lastAt: now(), oreIdx: 0, finished: false, ores: ORES.map(newOreLog) }; }
function load() {
  try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 2 && s.run && s.run.ores && s.run.ores.length === ORES.length) return s; } catch (e) {}
  return null;
}
var S = load() || { v: 2, run: newRun(), history: [], sound: true };
function save() { S.run.lastAt = now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

/* ───────── 효과음 ───────── */
var actx = null;
function tone(freqs, dur, type) {
  if (!S.sound) return;
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    actx = actx || new AC();
    var t = actx.currentTime;
    freqs.forEach(function (f, i) {
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * dur);
      g.gain.exponentialRampToValueAtTime(0.12, t + i * dur + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (i + 1) * dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t + i * dur); o.stop(t + (i + 1) * dur + 0.02);
    });
  } catch (e) {}
}
var sfx = {
  tap: function () { tone([520], 0.06, 'triangle'); },
  glow: function () { tone([523, 659, 784, 1047], 0.12); },
  dud: function () { tone([180, 140], 0.16, 'sawtooth'); },
  win: function () { tone([659, 784, 988, 1319, 1568], 0.12, 'triangle'); }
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
document.addEventListener('click', function (e) {
  var el = e.target.closest ? e.target.closest('[data-act]') : null;
  if (!el || el.disabled) return;
  var f = H[el.dataset.act] || G[el.dataset.act];
  if (f) { sfx.tap(); f(el); }
});
G.sound = function () { S.sound = !S.sound; sndIcon(); save(); };
function sndIcon() { $('#snd').classList.toggle('off', !S.sound); $('#snd').textContent = S.sound ? '🔊' : '🔇'; }

var ORE_SVG = '<svg viewBox="0 0 130 120"><polygon points="65,4 104,34 120,84 84,116 40,116 10,80 26,32" fill="currentColor"/>' +
  '<polygon points="65,4 104,34 70,56 26,32" fill="#fff" opacity=".35"/><polygon points="70,56 104,34 120,84 84,116" fill="#000" opacity=".18"/></svg>';
function chip(c, v) { return '<span class="chip ' + CONDS[c].cls[v] + '">' + CONDS[c].vals[v] + '</span>'; }
function resChip(r) { return '<span class="res ' + (r ? 'on' : 'off') + '">' + (r ? '✨ 빛남' : '● 안 빛남') + '</span>'; }

/* 화면 안의 일시적인 상태(고른 조건, 강조 줄 등) */
var ui = null;
function resetUi() { ui = { sel: {}, st: 'idle', busy: false, hlRows: [], hintMsg: '', suggest: null }; }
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
  drawTop();
  if (S.run.finished) { drawFinale(); return; }
  var c = cur(), ore = c.ore, L = c.log, sel = ui.sel;
  var ready = ore.conds.every(function (k) { return sel[k] != null; });
  var ctrl = ore.conds.map(function (k) {
    return '<div class="grp"><span>' + CONDS[k].name + '</span><div>' + [0, 1].map(function (v) {
      var sg = ui.suggest && ui.suggest[k] === v;
      return '<button class="opt ' + CONDS[k].cls[v] + (sel[k] === v ? ' sel' : '') + (sg ? ' suggest' : '') + '" data-act="set" data-k="' + k + '" data-v="' + v + '">' + CONDS[k].vals[v] + '</button>';
    }).join('') + '</div></div>';
  }).join('');
  var pips = ''; for (var i = 0; i < ore.energy; i++) pips += '<i class="' + (i < L.energy ? 'full' : '') + '">⚡</i>';
  var runBtn = L.found ? '<button class="big" data-act="next">' + (S.run.oreIdx < ORES.length - 1 ? '다음 광석 ▶' : '끝! ▶') + '</button>'
    : L.energy > 0 ? '<button class="big" data-act="run"' + (ready && !ui.busy ? '' : ' disabled') + '>실험 <small>⚡-1</small></button>'
    : '<button class="big refill" data-act="refill">🔋 새 에너지로 다시</button>';
  var recs = L.records.length ? L.records.map(function (r, i) {
    return '<li class="' + (ui.hlRows.indexOf(i) >= 0 ? 'hl' : '') + (r.verify ? ' ver' : '') + '"><b>' + (r.verify ? '검증' : (i + 1)) + '</b>' +
      ore.conds.map(function (k) { return chip(k, r.vals[k]); }).join('') + resChip(r.r) + '</li>';
  }).join('') : '<li class="empty">—</li>';
  stage.innerHTML =
    '<p id="goal">이 광석이 언제 빛나는지 법칙을 찾아라.<small>게임 속 규칙이에요</small></p>' +
    (L.found ? '<p class="found">✔ ' + lawText(L.law) + '</p>' : '') +
    '<div class="lab">' +
      '<section class="equip">' + benchHTML(ore, sel, ui.st) + '<div class="energy" aria-label="에너지 ' + L.energy + '">' + pips + '</div>' + ctrl + runBtn + '</section>' +
      '<section class="side"><h3>실험 기록</h3><ol class="recs">' + recs + '</ol>' +
        (ui.hintMsg ? '<p class="hintMsg">💡 ' + ui.hintMsg + '</p>' : '') +
        (L.found ? '' : '<div class="actions"><button class="big law" data-act="law">법칙 제출</button><button class="big alt" data-act="hint">💡 힌트</button></div>') +
      '</section></div>';
  H = labHandlers;
  var ol = stage.querySelector('.recs'); if (ol) ol.scrollTop = ol.scrollHeight;
}

var labHandlers = {
  set: function (el) { if (ui.busy) return; ui.sel[el.dataset.k] = +el.dataset.v; ui.st = 'idle'; drawLab(); },
  run: function () {
    var c = cur(), ore = c.ore, L = c.log;
    if (ui.busy || L.energy <= 0 || L.found) return;
    if (!ore.conds.every(function (k) { return ui.sel[k] != null; })) return;
    ui.busy = true; ui.st = 'run'; ui.hlRows = []; ui.suggest = null; ui.hintMsg = ''; drawLab();
    setTimeout(function () {
      var vals = {}; ore.conds.forEach(function (k) { vals[k] = ui.sel[k]; });
      var r = glows(ore, vals);
      var mine = L.records.filter(function (x) { return !x.verify; }), prev = mine[mine.length - 1];
      L.energy--;
      L.records.push({ vals: vals, r: r });
      L.experiments.push({ n: L.experiments.length + 1, round: L.round, conditions: valsText(ore, vals), glow: r,
                           changedFromPrevious: prev ? diffCount(ore, prev.vals, vals) : null, at: now() });
      if (L.energy === 0) L.energyDepletions++;
      save();
      ui.busy = false; ui.st = r ? 'lit' : 'dark'; (r ? sfx.glow : sfx.dud)(); drawLab();
    }, ms(700));
  },
  refill: function () {   // 벌 없이 같은 광석을 새 에너지로 다시 시작한다
    var c = cur(); c.log.energy = c.ore.energy; c.log.records = []; c.log.round++; save();
    resetUi(); drawLab();
  },
  hint: function () {
    var c = cur(), ore = c.ore, L = c.log;
    L.hintLevel = Math.min(3, L.hintLevel + 1);
    L.hints.push({ level: L.hintLevel, at: now() }); save();
    ui.hlRows = []; ui.suggest = null;
    if (L.hintLevel === 1) {   // 1단계: 조건 하나만 다른 두 줄 강조
      var pair = null;
      for (var i = 0; i < L.records.length && !pair; i++) for (var j = i + 1; j < L.records.length && !pair; j++)
        if (diffCount(ore, L.records[i].vals, L.records[j].vals) === 1) pair = [i, j];
      if (pair) { ui.hlRows = pair; ui.hintMsg = '이 두 줄을 봐.'; } else ui.hintMsg = '하나만 다른 두 줄이 아직 없어.';
    } else if (L.hintLevel === 2) ui.hintMsg = '하나만 바꿔 보면 어떨까?';   // 2단계
    else {                                                                    // 3단계: 다음 실험 하나 추천
      ui.suggest = L.energy > 0 ? suggestNext(ore, L.records) : null;
      ui.hintMsg = ui.suggest ? '이 실험 어때?' : '이제 법칙을 내 봐!';
    }
    drawLab();
  },
  law: function () { openLaw(); },
  next: function () {
    if (S.run.oreIdx < ORES.length - 1) S.run.oreIdx++; else S.run.finished = true;
    save(); resetUi(); drawLab();
  }
};
/* 다음 실험 추천: 이미 한 실험에서 조건 하나만 바꾼, 아직 안 해 본 실험 */
function suggestNext(ore, recs) {
  if (!recs.length) return combos(ore)[0];
  for (var i = recs.length - 1; i >= 0; i--) for (var k = 0; k < ore.conds.length; k++) {
    var v = {}; ore.conds.forEach(function (c) { v[c] = recs[i].vals[c]; });
    v[ore.conds[k]] = 1 - v[ore.conds[k]];
    if (!tried(ore, recs, v)) return v;
  }
  return null;
}

/* ── 법칙 만들기: "[조건]이 [값]일 때 빛난다." ── */
function openLaw() {
  var c = cur(), ore = c.ore, pick = { cond: null, val: null };
  function draw() {
    var sentence = '<span class="blank' + (pick.cond ? ' fill' : '') + '">' + (pick.cond ? CONDS[pick.cond].subj : '?') + '</span> ' +
      '<span class="blank' + (pick.val != null ? ' fill' : '') + '">' + (pick.val != null ? CONDS[pick.cond].vals[pick.val] : '?') + '</span>일 때 빛난다.';
    modal.hidden = false;
    modal.innerHTML = '<div class="sheet"><p class="sentence">' + sentence + '</p>' +
      '<div class="blocks">' + ore.conds.map(function (k) { return '<button class="opt' + (pick.cond === k ? ' sel' : '') + '" data-act="lc" data-k="' + k + '">' + CONDS[k].name + '</button>'; }).join('') + '</div>' +
      '<div class="blocks">' + (pick.cond ? [0, 1].map(function (v) { return '<button class="opt ' + CONDS[pick.cond].cls[v] + (pick.val === v ? ' sel' : '') + '" data-act="lv" data-v="' + v + '">' + CONDS[pick.cond].vals[v] + '</button>'; }).join('') : '') + '</div>' +
      '<div class="actions"><button class="big alt" data-act="lclose">닫기</button><button class="big law" data-act="lsubmit"' + (pick.cond && pick.val != null ? '' : ' disabled') + '>제출</button></div></div>';
  }
  H = { lc: function (el) { pick.cond = el.dataset.k; pick.val = null; draw(); },
        lv: function (el) { pick.val = +el.dataset.v; draw(); },
        lclose: function () { closeModal(); },
        lsubmit: function () { submitLaw({ cond: pick.cond, val: pick.val }); } };
  draw();
}
function closeModal() { modal.hidden = true; modal.innerHTML = ''; drawLab(); }

/* ── 법칙 제출 → 실험실의 검증 실험 ── */
function submitLaw(law) {
  var c = cur(), ore = c.ore, L = c.log;
  var cons = consistentLaws(ore, L.records);
  var tests = pickTests(ore, L.records, law);
  var success = tests.every(function (t) { return t.predicted === t.actual; });
  L.submissions.push({ n: L.submissions.length + 1, law: lawText(law), at: now(),
    recordsAtSubmit: L.records.length, lawsStillPossible: cons.length,
    evidence: cons.length === 1 ? '충분' : '부족',
    lawFitsRecords: cons.some(function (l) { return l.cond === law.cond && l.val === law.val; }),
    hintLevelAtSubmit: L.hintLevel, energyLeft: L.energy,
    tests: tests.map(function (t) { return { conditions: valsText(ore, t.vals), predicted: t.predicted, actual: t.actual, untried: t.untried }; }),
    success: success });
  if (L.firstSubmitSuccessNoHint === null) L.firstSubmitSuccessNoHint = success && L.hintLevel === 0;
  if (success) { L.found = true; L.law = law; L.foundAt = now(); }
  else tests.forEach(function (t) { if (t.predicted !== t.actual && !tried(ore, L.records, t.vals)) L.records.push({ vals: t.vals, r: t.actual, verify: true }); });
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
    modal.hidden = false;
    modal.innerHTML = '<div class="sheet"><p class="sentence">' + lawText(law) + '.</p><ol class="recs tests">' + rows + '</ol>' +
      (done ? '<p class="verdict ' + (success ? 'ok' : 'bad') + '">' + (success ? '🎉 법칙 발견!' : '반례가 있어!') + '</p>' +
        '<div class="actions"><button class="big" data-act="vclose">' + (success ? '좋아!' : '계속 연구하기') + '</button></div>' : '') + '</div>';
  }
  H = { vclose: function () { resetUi(); if (success) ui.st = 'lit'; closeModal(); } };
  draw();
  (function step() {
    setTimeout(function () {
      shown++; var t = tests[shown - 1];
      (t.predicted === t.actual ? sfx.tap : sfx.dud)(); draw();
      if (shown < tests.length) step(); else if (success) sfx.win();
    }, ms(800));
  })();
}

function drawFinale() {
  stage.innerHTML = '<div class="finale"><p class="bigEmoji">🎉</p><h2>법칙 ' + ORES.length + '개 발견!</h2>' +
    S.run.ores.map(function (L, i) { return '<p class="found">◆ ' + (i + 1) + ' — ' + lawText(L.law) + '</p>'; }).join('') +
    '<div class="actions"><button class="big alt" data-act="again">처음부터 다시</button></div></div>';
  H = { again: function () { S.history.push(S.run); S.run = newRun(); save(); resetUi(); drawLab(); } };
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
  var h = '<h2>광석 ' + (i + 1) + ' <span class="small">조건 ' + ore.conds.length + '개 · 에너지 ' + ore.energy + ' · 정답: ' + lawText({ cond: ore.cause, val: ore.value }) + '</span></h2>';
  if (!ex.length && !L.submissions.length && !L.hints.length) return h + '<p>아직 시작하지 않았습니다.</p>';
  h += '<table><tr><th>법칙 발견</th><td>' + (L.found ? '예 (' + when(L.foundAt) + ')' : '아직') + '</td></tr>' +
    '<tr><th>힌트 없이 첫 제출에 성공</th><td>' + (L.firstSubmitSuccessNoHint === null ? '제출 전' : L.firstSubmitSuccessNoHint ? '예' : '아니요') + '</td></tr>' +
    '<tr><th>실험 횟수</th><td>' + ex.length + '회</td></tr>' +
    '<tr><th>직전 실험에서 바꾼 조건 수</th><td>' + (changed.length ? changed.map(function (e) { return e.changedFromPrevious; }).join(', ') + ' <span class="small">(하나만 바꾼 실험 ' + one + '회 / 직전 실험이 있는 실험 ' + changed.length + '회)</span>' : '-') + '</td></tr>' +
    '<tr><th>법칙 제출 횟수</th><td>' + L.submissions.length + '회</td></tr>' +
    '<tr><th>힌트 사용</th><td>' + (L.hints.length ? L.hintLevel + '단계까지 (' + L.hints.length + '번 누름)' : '없음') + '</td></tr>' +
    '<tr><th>에너지 소진</th><td>' + L.energyDepletions + '회</td></tr></table>';
  if (L.submissions.length) h += '<h3>법칙 제출</h3><table><tr><th>#</th><th>제출한 법칙</th><th>그때까지의 증거</th><th>힌트</th><th>검증 결과</th></tr>' + L.submissions.map(function (s) {
    return '<tr><td>' + s.n + '</td><td>' + esc(s.law) + '</td><td>' + s.evidence + ' <span class="small">(기록 ' + s.recordsAtSubmit + '줄, 가능한 법칙 ' + s.lawsStillPossible + '개' + (s.lawFitsRecords ? '' : ', 제출한 법칙이 기록과 어긋남') + ')</span></td><td>' +
      (s.hintLevelAtSubmit ? s.hintLevelAtSubmit + '단계' : '없음') + '</td><td>' + (s.success ? '성공' : '반례 나옴') + '</td></tr>'; }).join('') + '</table>';
  if (ex.length) h += '<h3>실험 기록</h3><p class="small">' + ex.map(function (e) {
    return e.n + ') ' + esc(e.conditions) + (e.glow ? ' → 빛남' : ' → 안 빛남') + (e.changedFromPrevious != null ? ' [바꾼 조건 ' + e.changedFromPrevious + '개]' : ' [첫 실험]'); }).join('<br>') + '</p>';
  return h;
}
function showReport() {
  var run = S.run;
  ov.innerHTML = '<div class="wrap"><h1>DISCOVERY LAB — 플레이 관찰 기록</h1>' +
    '<p class="small">아이가 실제로 한 행동만 적습니다. 점수나 등급이 아니며, 한 번의 플레이로 능력을 단정할 수 없습니다. “증거 충분”은 제출하던 때의 기록만으로 가능한 법칙이 하나로 좁혀졌다는 뜻입니다.</p>' +
    '<button class="pbtn" data-act="pdown">기록 내려받기 (JSON)</button><button class="pbtn warn" data-act="pwipe">기록 지우기</button><button class="pbtn gray" data-act="pclose">닫기</button>' +
    '<table><tr><th>시작</th><td>' + when(run.startedAt) + '</td></tr><tr><th>마지막 활동</th><td>' + when(run.lastAt) + '</td></tr>' +
    '<tr><th>세 광석 모두 발견</th><td>' + (run.finished ? '예' : '아니요') + '</td></tr><tr><th>이전 플레이</th><td>' + S.history.length + '회 (내려받기 파일에 포함)</td></tr></table>' +
    ORES.map(function (o, i) { return oreReport(o, run.ores[i], i); }).join('') +
    '<p class="small">기록은 이 기기의 이 브라우저에만 저장됩니다.</p></div>';
}
G.pdown = function () {
  try {
    var data = { exportedAt: now(), note: '관찰 기록입니다. 점수나 등급이 아닙니다.', current: S.run, previousRuns: S.history };
    var a = document.createElement('a'), d = new Date();   // file:// 로 열어도 파일 이름이 지켜지도록 data: 주소를 쓴다
    a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2));
    a.download = 'discovery-lab-record-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { alert('내려받기에 실패했습니다.'); }
};
G.pwipe = function () {
  if (!confirm('이 기기에 저장된 플레이 기록을 모두 지울까요? 되돌릴 수 없습니다.')) return;
  try { localStorage.removeItem(KEY); localStorage.removeItem('discoveryLab.v1'); } catch (e) {}
  S = { v: 2, run: newRun(), history: [], sound: S.sound };
  G.pclose(); resetUi(); drawLab();
};

/* ───────── 시작 ───────── */
window.DL = { ORES: ORES, CONDS: CONDS, glows: glows, combos: combos, consistentLaws: consistentLaws, pickTests: pickTests, state: function () { return S; } };
sndIcon(); resetUi();
loadArt(function () {
  if (art('bg_lab')) { document.body.style.backgroundImage = 'linear-gradient(#0b1230b3, #0b1230d9), url("' + art('bg_lab') + '")'; document.body.classList.add('artBg'); }
  if (art('logo')) $('#brand').innerHTML = '<img alt="DISCOVERY LAB" src="' + art('logo') + '">';
  drawLab();
});
})();
