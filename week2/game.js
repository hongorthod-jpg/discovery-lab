/* DISCOVERY LAB — WEEK 02 : 로봇 수리소
   고장 난 부품 하나를, 검사 결과를 증거로 삼아 찾아내는 게임.
   서버·빌드·외부 라이브러리 없이 index.html만 열면 실행된다.
   기준 문서: docs/WEEK02_ROBOT_REPAIR_LAB.md */
(function () {
'use strict';

var FAST = /[?&]fast=1/.test(location.search);   // 점검용: 연출 시간을 줄인다
var KEY = 'discoveryLab.week2.v1';               // 1주차(discoveryLab.v2)와 분리
var slot = DiscoveryReplay.latestSlot(KEY);
function ms(n) { return FAST ? 15 : n; }
function $(s) { return document.querySelector(s); }
function now() { return new Date().toISOString(); }

/* ───────── 부품 · 증상 · 로봇 (게임 속 가상의 규칙) ───────── */
var PARTS = {
  battery: { name: '배터리', desc: '전기를 준다' },
  motor:   { name: '모터', desc: '움직이게 한다' },
  sensor:  { name: '센서', desc: '주변을 살핀다' },
  chip:    { name: '제어 칩', desc: '생각하고 명령한다', obj: '제어 칩을' }
};
var ALL = ['battery', 'motor', 'sensor', 'chip'];
/* 증상 규칙: 화면에 그대로 보여 주는 것만 판정에 쓴다. 숨은 규칙은 없다.
   lines: [살펴본 것, 정상 여부, 그래서 알 수 있는 것] */
var SYMPTOMS = {
  avoid: { title: '장애물을 피하지 못해요', cands: ['sensor', 'chip'],
           lines: [['전원', true, '배터리는 고장이 아니에요'], ['이동', true, '모터는 고장이 아니에요'], ['장애물 피하기', false, '센서 또는 제어 칩이 고장이에요']] },
  move:  { title: '움직이지 못해요', cands: ['motor', 'chip'],
           lines: [['전원', true, '배터리는 고장이 아니에요'], ['장애물 살피기', true, '센서는 고장이 아니에요'], ['이동', false, '모터 또는 제어 칩이 고장이에요']] }
};
/* need: 이 로봇을 끝내려면 연속으로 성공해야 하는 사례 수 */
var LEVELS = [
  { id: 'carrier', name: '운반 로봇',     parts: ['battery', 'motor', 'sensor'], tests: 3, need: 1 },
  { id: 'rover',   name: '행성 탐사 로봇', parts: ALL, tests: 3, need: 1 },
  { id: 'rescue',  name: '구조 로봇',     parts: ALL, tests: 3, need: 1 },
  { id: 'flyer',   name: '비행 탐사 로봇', parts: ALL, tests: 3, need: 1, syms: ['avoid'] },
  { id: 'special', name: '특수 탐사 로봇', parts: ALL, tests: 3, need: 2, syms: ['avoid', 'move'] }
];
var BONUS = { id: 'bonus', name: '보너스 도전 로봇', parts: ALL, tests: 2, need: 1, bonus: true };
function defOf(id) { return id === 'bonus' ? BONUS : LEVELS.filter(function (l) { return l.id === id; })[0]; }

/* ───────── 판정 로직 ─────────
   후보 = (증상이 있으면 증상이 남긴 부품, 없으면 모든 부품)에서
   · 정상 작동한 검사: 교체한 부품에 들어 있는 후보만 남긴다
   · 작동 안 한 검사: 교체한 부품에 들어 있는 후보를 뺀다 */
function initialCandidates(def, c) { return (c.symptom ? SYMPTOMS[c.symptom].cands : def.parts).slice(); }
function candidates(def, c) {
  var cs = initialCandidates(def, c);
  c.tests.forEach(function (t) { cs = cs.filter(function (p) { return (t.parts.indexOf(p) >= 0) === t.works; }); });
  return cs;
}
function judge(def, c, part) {
  var cs = candidates(def, c);
  return { candidates: cs.length, outcome: part !== c.fault ? '진단 실패' : cs.length === 1 ? '수리 성공' : '증거 부족' };
}
/* 이 로봇에서 나올 수 있는 고장 사례 전부 */
function caseOptions(def) {
  var out = [];
  if (def.syms) def.syms.forEach(function (s) { SYMPTOMS[s].cands.forEach(function (p) { out.push({ fault: p, symptom: s }); }); });
  else def.parts.forEach(function (p) { out.push({ fault: p, symptom: null }); });
  return out;
}
function faultOptions(def, previous) {
  return caseOptions(def).filter(o => !previous || (o.fault !== previous.fault &&
    (!def.syms || def.syms.length < 2 || o.symptom !== previous.symptom)));
}
function pickCase(def, L) {
  var index = L.cases.length;
  var o = L.opening?.[index] || DiscoveryReplay.pick(faultOptions(def, L.cases[index - 1]));
  return { caseId: def.id + '-' + (L.cases.length + 1), robot: def.name, fault: o.fault, symptom: o.symptom, testsAllowed: def.tests,
           tests: [], hintLevel: 0, hints: [], diagnosis: null, candidatesAtDiagnosis: null, outcome: null, retryIndex: L.failsSinceDone,
           startedAt: now(), endedAt: null };
}

/* ───────── 저장 (1주차와 따로, 실패해도 게임은 계속된다) ───────── */
function newLevelLog(def, previous) {
  let plans = [[]];
  for (let i = 0; i < def.need; i++) {
    const old = previous?.cases[i] || previous?.opening?.[i];
    plans = plans.flatMap(plan => faultOptions(def, plan[i - 1])
      .filter(o => !old || o.fault !== old.fault).map(o => [...plan, o]));
  }
  const last = previous?.cases.at(-1);
  const differentLast = plans.filter(plan => !last || plan[0].fault !== last.fault);
  const opening = DiscoveryReplay.pick(differentLast.length ? differentLast : plans);
  return { id: def.id, done: false, streak: 0, failsSinceDone: 0, cases: [], opening };
}
function newRun(previous) {
  var levels = LEVELS.map((def, i) => newLevelLog(def, previous?.levels[i]));
  var r = { fmt: 1, id: Date.now(), startedAt: now(), lastAt: now(), level: 0, view: 'play', levels, bonus: newLevelLog(BONUS, previous?.bonus) };
  r.levels[0].cases.push(pickCase(LEVELS[0], r.levels[0]));
  return r;
}
function load() { try { var s = slot.read(); if (s && s.v === 1 && s.run && s.run.fmt === 1) return s; } catch (e) {} return null; }
var S = load() || { v: 1, sound: true, history: [], run: null };
if (!S.run) { S.run = newRun(); slot.write(S); }
if (S.history.length) { S.history = []; slot.write(S, true); }
function save(replacing) { S.run.lastAt = now(); slot.write(S, replacing); }

function curDef() { return S.run.view === 'bonus' ? BONUS : LEVELS[S.run.level]; }
function curLog() { return S.run.view === 'bonus' ? S.run.bonus : S.run.levels[S.run.level]; }
function curCase() { var L = curLog(); return L.cases[L.cases.length - 1]; }

/* ───────── 효과음 (1주차와 같은 방식: 파일 없이 브라우저에서 만든다) ───────── */
var actx = null;
function audio() {
  if (!S.sound) return null;
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    actx = actx || new AC();
    if (actx.state === 'suspended' && actx.resume) actx.resume();
    return actx;
  } catch (e) { return null; }
}
function play(notes, type, vol) {   // notes: [주파수, 시작(초), 길이(초), 끝 주파수(선택)]
  var ac = audio(); if (!ac) return;
  try {
    var t0 = ac.currentTime + 0.01;
    notes.forEach(function (n) {
      var o = ac.createOscillator(), g = ac.createGain(), st = t0 + n[1], en = st + n[2];
      o.type = type || 'sine'; o.frequency.setValueAtTime(n[0], st);
      if (n[3]) o.frequency.exponentialRampToValueAtTime(n[3], en);
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(vol || 0.2, st + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, en);
      o.connect(g); g.connect(ac.destination); o.start(st); o.stop(en + 0.03);
    });
  } catch (e) {}
}
var sfx = {
  tap:    function () { play([[660, 0, 0.07]], 'triangle', 0.14); },
  pick:   function () { play([[520, 0, 0.06], [780, 0.05, 0.08]], 'triangle', 0.16); },
  unpick: function () { play([[620, 0, 0.06], [440, 0.05, 0.08]], 'triangle', 0.12); },
  test:   function () { play([[140, 0, 0.12], [200, 0.14, 0.12], [140, 0.28, 0.12], [200, 0.42, 0.12]], 'square', 0.07); },   // 검사 중 (드르륵)
  works:  function () { play([[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.12], [1047, 0.3, 0.35]], 'sine', 0.22); },       // 검사: 정상 작동
  still:  function () { play([[330, 0, 0.14], [294, 0.14, 0.2]], 'sine', 0.14); },                                             // 검사: 작동 안 함 (실패가 아니다. 부드러운 소리)
  hint:   function () { play([[988, 0, 0.1], [1319, 0.09, 0.25]], 'sine', 0.18); },
  submit: function () { play([[392, 0, 0.1], [392, 0.14, 0.1], [523, 0.28, 0.2]], 'triangle', 0.18); },
  win:    function () { play([[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.2], [784, 0.56, 0.1], [1047, 0.66, 0.5]], 'triangle', 0.22);
                        play([[262, 0, 0.36], [392, 0.36, 0.3], [523, 0.66, 0.5]], 'sine', 0.14); },
  short:  function () { play([[440, 0, 0.14], [392, 0.14, 0.14], [349, 0.28, 0.3]], 'triangle', 0.18); },                      // 증거 부족
  lose:   function () { play([[262, 0, 0.18, 196], [196, 0.2, 0.4, 110]], 'sawtooth', 0.14); },                               // 진단 실패
  finale: function () { play([[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.15], [1319, 0.6, 0.15], [1568, 0.75, 0.6]], 'triangle', 0.22); }
};

/* ───────── 이미지 에셋 (있으면 쓰고, 없으면 SVG 그림을 쓴다. 목록: docs/WEEK02_ART_ASSETS.md) ───────── */
var ART = { bg: 'assets/backgrounds/bg_repair.webp' };
LEVELS.concat([BONUS]).forEach(function (l) { ART[l.id + '_broken'] = 'assets/robots/' + l.id + '_broken.png'; ART[l.id + '_fixed'] = 'assets/robots/' + l.id + '_fixed.png'; });
ALL.forEach(function (p) { ART['part_' + p] = 'assets/parts/' + p + '.png'; });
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

/* ───────── 그림 (SVG) ───────── */
var LOOK = {   // 로봇마다 색과 달린 것이 다르다
  carrier: { c: '#ffb347', d: '#b86a00', top: 'box',   foot: 'wheels' },
  rover:   { c: '#7ed957', d: '#2f7d1c', top: 'dish',  foot: 'wheels3' },
  rescue:  { c: '#ff6b6b', d: '#a31919', top: 'siren', foot: 'tracks' },
  flyer:   { c: '#5bc0ff', d: '#0e5c94', top: 'props', foot: 'skids' },
  special: { c: '#b98cff', d: '#5a2fa8', top: 'ant2',  foot: 'tracks' },
  bonus:   { c: '#ffd54a', d: '#9a7400', top: 'star',  foot: 'wheels' }
};
function robotSVG(id, on) {
  var k = LOOK[id], c = on ? k.c : '#8b93a8', d = on ? k.d : '#555c70', eye = on ? '#6ff0ff' : '#2b3147';
  var top = { box: '<rect x="62" y="6" width="56" height="30" rx="5" fill="' + d + '"/><path d="M62 20h56M90 6v30" stroke="' + c + '" stroke-width="3"/>',
              dish: '<path d="M90 36V16" stroke="' + d + '" stroke-width="5"/><path d="M66 18a24 14 0 0 1 48 0z" fill="' + d + '"/><circle cx="90" cy="10" r="5" fill="' + (on ? '#ffe86b' : '#666') + '"/>',
              siren: '<rect x="76" y="20" width="28" height="16" rx="6" fill="' + (on ? '#ffe86b' : '#666') + '"/><path d="M90 6v10M72 12l8 8M108 12l-8 8" stroke="' + (on ? '#ffe86b' : '#666') + '" stroke-width="4" stroke-linecap="round"/>',
              props: '<path d="M50 36V22M130 36V22" stroke="' + d + '" stroke-width="5"/><ellipse cx="50" cy="20" rx="26" ry="5" fill="' + d + '"/><ellipse cx="130" cy="20" rx="26" ry="5" fill="' + d + '"/>',
              ant2: '<path d="M70 36L60 12M110 36l10-24" stroke="' + d + '" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="10" r="6" fill="' + (on ? '#ffe86b' : '#666') + '"/><circle cx="120" cy="10" r="6" fill="' + (on ? '#ffe86b' : '#666') + '"/>',
              star: '<path d="M90 2l7 14 15 2-11 11 3 15-14-7-14 7 3-15-11-11 15-2z" fill="' + (on ? '#fff3a8' : '#666') + '"/>' }[k.top];
  var foot = { wheels: '<circle cx="62" cy="168" r="14" fill="' + d + '"/><circle cx="118" cy="168" r="14" fill="' + d + '"/>',
               wheels3: '<circle cx="54" cy="168" r="12" fill="' + d + '"/><circle cx="90" cy="168" r="12" fill="' + d + '"/><circle cx="126" cy="168" r="12" fill="' + d + '"/>',
               tracks: '<rect x="40" y="154" width="100" height="26" rx="13" fill="' + d + '"/><circle cx="56" cy="167" r="6" fill="' + c + '"/><circle cx="90" cy="167" r="6" fill="' + c + '"/><circle cx="124" cy="167" r="6" fill="' + c + '"/>',
               skids: '<path d="M52 150v18M128 150v18M36 170h108" stroke="' + d + '" stroke-width="7" stroke-linecap="round"/>' }[k.foot];
  return '<svg viewBox="0 0 180 184" class="robot ' + (on ? 'on' : 'off') + '">' + top +
    '<rect x="42" y="36" width="96" height="62" rx="20" fill="' + c + '" stroke="' + d + '" stroke-width="5"/>' +
    '<rect x="56" y="50" width="68" height="32" rx="14" fill="#1b2a4e"/>' +
    (on ? '<circle cx="76" cy="66" r="8" fill="' + eye + '"/><circle cx="104" cy="66" r="8" fill="' + eye + '"/>'
        : '<path d="M69 59l14 14M83 59l-14 14M97 59l14 14M111 59l-14 14" stroke="#7b849c" stroke-width="4" stroke-linecap="round"/>') +
    '<rect x="50" y="104" width="80" height="48" rx="12" fill="' + c + '" stroke="' + d + '" stroke-width="5"/>' +
    '<circle cx="90" cy="128" r="10" fill="' + (on ? '#7fdca8' : '#444b5e') + '"/>' +
    '<rect x="26" y="108" width="18" height="34" rx="9" fill="' + d + '"/><rect x="136" y="108" width="18" height="34" rx="9" fill="' + d + '"/>' + foot + '</svg>';
}
var PART_SVG = {
  battery: '<svg viewBox="0 0 48 48"><rect x="8" y="12" width="28" height="26" rx="5" fill="#7fdca8" stroke="#1f7a4d" stroke-width="3"/><rect x="36" y="20" width="6" height="10" rx="2" fill="#1f7a4d"/><path d="M24 16l-7 11h6l-2 8 8-12h-6z" fill="#fff"/></svg>',
  motor:   '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="10" fill="#ffb347" stroke="#b86a00" stroke-width="3"/><circle cx="24" cy="24" r="3.5" fill="#fff"/><g stroke="#b86a00" stroke-width="5" stroke-linecap="round"><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11 11l4 4M33 33l4 4M37 11l-4 4M15 33l-4 4"/></g></svg>',
  sensor:  '<svg viewBox="0 0 48 48"><circle cx="24" cy="30" r="6" fill="#5bc0ff" stroke="#0e5c94" stroke-width="3"/><g fill="none" stroke="#0e5c94" stroke-width="3.5" stroke-linecap="round"><path d="M13 22a14 14 0 0 1 22 0"/><path d="M7 15a23 23 0 0 1 34 0"/></g><path d="M24 36v6" stroke="#0e5c94" stroke-width="4" stroke-linecap="round"/></svg>',
  chip:    '<svg viewBox="0 0 48 48"><rect x="13" y="13" width="22" height="22" rx="4" fill="#b98cff" stroke="#5a2fa8" stroke-width="3"/><rect x="19" y="19" width="10" height="10" rx="2" fill="#fff"/><g stroke="#5a2fa8" stroke-width="3" stroke-linecap="round"><path d="M18 6v6M24 6v6M30 6v6M18 36v6M24 36v6M30 36v6M6 18h6M6 24h6M6 30h6M36 18h6M36 24h6M36 30h6"/></g></svg>'
};
function partIcon(p) { return art('part_' + p) ? '<img alt="" src="' + art('part_' + p) + '">' : PART_SVG[p]; }
function robotPic(id, on) { var a = art(id + (on ? '_fixed' : '_broken')); return a ? '<img class="robot ' + (on ? 'on' : 'off') + '" alt="" src="' + a + '">' : robotSVG(id, on); }
function names(ps) { return ps.map(function (p) { return PARTS[p].name; }).join(' + '); }

/* ───────── 화면 ───────── */
var stage = $('#stage'), modal = $('#modal');
var H = {}, G = {};
var QUIET = { part: 1, test: 1, hint: 1, dpick: 1, dgo: 1 };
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
  modal.innerHTML = '<div class="sheet"><p class="sentence">새 로봇을 수리할까?</p><p class="sub">고장 난 부품이 달라져요. 이전 플레이 기록은 지워져요.</p><div class="actions"><button class="big alt" data-act="rno">취소</button><button class="big" data-act="ryes">새 문제로 시작</button></div></div>';
  var keep = H;
  H = { rno: function () { closeModal(); H = keep; },
        ryes: function () { S.run = newRun(S.run); save(true); closeModal(); resetUi(); draw(); } };
};

var ui = null;   // 화면 안에서만 쓰는 일시 상태
function resetUi() { ui = { sel: [], st: 'idle', busy: false, hintMsg: '', suggest: [], hlRecs: false }; }

function drawTabs() {
  var r = S.run;
  $('#tabs').innerHTML = LEVELS.map(function (l, i) {
    var L = r.levels[i];
    return '<span class="tab' + (r.view === 'play' && i === r.level ? ' cur' : '') + (L.done ? ' done' : '') + '">' + (L.done ? '✔' : '') + (i + 1) + '</span>';
  }).join('') + (r.levels.every(function (L) { return L.done; }) ? '<span class="tab' + (r.view === 'bonus' ? ' cur' : '') + (r.bonus.done ? ' done' : '') + '">★</span>' : '');
}
function draw() { drawTabs(); if (S.run.view === 'dex') drawDex(); else drawPlay(); }

function drawPlay() {
  $('#restart').disabled = ui.busy;
  var def = curDef(), L = curLog(), c = curCase(), left = def.tests - c.tests.length;
  var wrenches = ''; for (var i = 0; i < def.tests; i++) wrenches += '<i class="' + (i < left ? 'full' : '') + '">🔧</i>';
  var parts = def.parts.map(function (p) {
    var on = ui.sel.indexOf(p) >= 0, sg = ui.suggest.indexOf(p) >= 0;
    return '<button class="part' + (on ? ' sel' : '') + (sg ? ' suggest' : '') + '" data-act="part" data-p="' + p + '" aria-pressed="' + on + '">' +
      '<span class="pi">' + partIcon(p) + '</span><b>' + PARTS[p].name + '</b><small>' + PARTS[p].desc + '</small><em>' + (on ? '시험 교체 ✔' : '') + '</em></button>';
  }).join('');
  var sym = c.symptom ? '<div class="symptoms"><h4>🔎 증상: ' + SYMPTOMS[c.symptom].title + '</h4><ul>' + SYMPTOMS[c.symptom].lines.map(function (l) {
    return '<li class="' + (l[1] ? 'ok' : 'bad') + '"><b>' + l[0] + ' ' + (l[1] ? '✔ 정상' : '✘ 안 됨') + '</b><span>→ ' + l[2] + '</span></li>'; }).join('') + '</ul></div>' : '';
  var recs = c.tests.length ? c.tests.map(function (t, i) {
    return '<li class="' + (t.works ? 'works' : 'still') + '"><b>' + (i + 1) + '</b><span class="tp">' + t.parts.map(function (p) { return '<i class="chip p-' + p + '">' + PARTS[p].name + '</i>'; }).join('') + '</span>' +
      '<span class="res">' + (t.works ? '✔ 정상 작동' : '작동 안 함') + '</span></li>'; }).join('') : '<li class="empty">—</li>';
  var streak = def.need > 1 ? '<span class="streak">연속 성공 ' + L.streak + ' / ' + def.need + '</span>' : '';
  var nudge = L.failsSinceDone >= 2 && c.hintLevel === 0;
  stage.innerHTML =
    '<div id="goal"><p class="rule"><b>고장 난 부품은 딱 하나!</b> 검사해서 고장 난 부품을 찾아라.</p>' +
      '<small>진단은 로봇마다 한 번뿐 · 게임 속 규칙이에요</small></div>' +
    '<div class="lab">' +
      '<section class="bay"><h3>' + (def.bonus ? '★ ' : '') + def.name + streak + '</h3>' +
        '<div class="robotBox st-' + ui.st + '">' + robotPic(def.id, ui.st === 'works') +
          '<p class="state">' + (ui.st === 'works' ? '✔ 정상 작동!' : ui.st === 'run' ? '검사 중…' : ui.st === 'still' ? '작동 안 함' : (c.symptom ? SYMPTOMS[c.symptom].title : '작동하지 않아요')) + '</p></div>' + sym +
        '<p class="pick">시험 삼아 바꿔 볼 부품을 골라요 <small>(하나도, 여러 개도 돼요)</small></p>' +
        '<div class="parts n' + def.parts.length + '">' + parts + '</div>' +
        '<div class="testRow"><div class="wrenches" aria-label="남은 검사 ' + left + '번">' + wrenches + '<small>남은 검사 ' + left + '번</small></div>' +
          '<button class="big" data-act="test"' + (ui.sel.length && left > 0 && !ui.busy ? '' : ' disabled') + '>검사하기</button></div>' +
      '</section>' +
      '<section class="side' + (ui.hlRecs ? ' hl' : '') + '"><h3>검사 기록</h3><div class="recHead"><b></b><span>시험 교체한 부품</span><span class="r">결과</span></div><ol class="recs">' + recs + '</ol>' +
        (ui.hintMsg ? '<p class="hintMsg">💡 ' + ui.hintMsg + '</p>' : '') +
        '<div class="actions"><button class="big diag" data-act="diag"' + (ui.busy ? ' disabled' : '') + '>최종 진단<small>기회는 한 번!</small></button>' +
          '<button class="big alt' + (nudge ? ' pulse' : '') + '" data-act="hint">💡 힌트</button></div>' +
      '</section></div>';
  H = playHandlers;
}

var playHandlers = {
  part: function (el) {
    if (ui.busy) return;
    var p = el.dataset.p, i = ui.sel.indexOf(p);
    if (i >= 0) { ui.sel.splice(i, 1); sfx.unpick(); } else { ui.sel.push(p); sfx.pick(); }
    ui.st = 'idle'; ui.suggest = []; drawPlay();
  },
  test: function () {
    var def = curDef(), c = curCase();
    if (ui.busy || !ui.sel.length || c.tests.length >= def.tests) return;
    ui.busy = true; ui.st = 'run'; ui.hintMsg = ''; ui.hlRecs = false; sfx.test(); drawPlay();
    setTimeout(function () {
      if (curCase() !== c) return;
      var parts = def.parts.filter(function (p) { return ui.sel.indexOf(p) >= 0; });
      var before = candidates(def, c).length, works = parts.indexOf(c.fault) >= 0;
      c.tests.push({ n: c.tests.length + 1, parts: parts, works: works, candidatesBefore: before, candidatesAfter: 0, at: now() });
      c.tests[c.tests.length - 1].candidatesAfter = candidates(def, c).length;
      save();
      // 검사에 쓴 부품은 원래대로 돌아간다. 선택도 비운다. "작동 안 함"은 실패가 아니라 정보다.
      ui.busy = false; ui.sel = []; ui.st = works ? 'works' : 'still'; (works ? sfx.works : sfx.still)(); drawPlay();
    }, ms(1100));
  },
  hint: function () {
    var def = curDef(), c = curCase();
    c.hintLevel = Math.min(3, c.hintLevel + 1); c.hints.push({ level: c.hintLevel, testsDone: c.tests.length, at: now() }); save(); sfx.hint();
    ui.suggest = []; ui.hlRecs = false;
    var cs = candidates(def, c), left = def.tests - c.tests.length;
    if (c.hintLevel === 1) { ui.hlRecs = true; ui.hintMsg = c.tests.length ? '검사 기록을 다시 살펴봐.' : '아직 검사 기록이 없어. 부품을 골라 검사해 봐.'; }
    else if (c.hintLevel === 2) ui.hintMsg = def.bonus ? '부품 두 개를 함께 바꿔 보면 어떨까?' : '어떤 부품이 원인일 수 없을까?';
    else if (left <= 0 || cs.length <= 1) ui.hintMsg = '기록을 보고, 남은 부품을 생각해 봐.';
    else if (def.bonus && cs.length >= 3) { ui.suggest = cs.slice(0, 2); ui.hintMsg = '이 두 개를 함께 바꿔서 검사해 봐. 후보가 절반으로 줄어.'; }   // 묶음 검사 시범은 보너스에서만
    else { ui.suggest = [cs[0]]; ui.hintMsg = '이 부품 하나만 바꿔서 검사해 봐.'; }
    drawPlay();
  },
  diag: function () { openDiagnosis(); }
};

/* ── 최종 진단: 고장 난 부품 하나를 지목한다. 기회는 한 번. 증거가 충분한지는 미리 알려 주지 않는다. ── */
function openDiagnosis() {
  var def = curDef(), pick = null;
  function d() {
    modal.hidden = false;
    modal.innerHTML = '<div class="sheet"><p class="sentence">고장 난 부품은?<small>진단 기회는 한 번뿐!</small></p><div class="parts n' + def.parts.length + '">' + def.parts.map(function (p) {
      return '<button class="part' + (pick === p ? ' sel' : '') + '" data-act="dpick" data-p="' + p + '"><span class="pi">' + partIcon(p) + '</span><b>' + PARTS[p].name + '</b></button>'; }).join('') + '</div>' +
      '<div class="actions"><button class="big alt" data-act="dclose">돌아가기</button><button class="big diag" data-act="dgo"' + (pick ? '' : ' disabled') + '>진단하기</button></div></div>';
  }
  H = { dpick: function (el) { sfx.pick(); pick = el.dataset.p; d(); },
        dclose: function () { closeModal(); drawPlay(); },
        dgo: function () { submitDiagnosis(pick); } };
  d();
}
function submitDiagnosis(part) {
  var def = curDef(), L = curLog(), c = curCase(), j = judge(def, c, part), ok = j.outcome === '수리 성공';
  c.diagnosis = part; c.candidatesAtDiagnosis = j.candidates; c.outcome = j.outcome; c.endedAt = now();
  c.independentSuccess = ok && c.hintLevel === 0;
  if (ok) { L.streak++; if (L.streak >= def.need) { L.done = true; L.doneAt = now(); L.failsSinceDone = 0; } }
  else { L.streak = 0; L.failsSinceDone++; }
  save(); sfx.submit();
  var cls = ok ? 'ok' : j.outcome === '증거 부족' ? 'mid' : 'bad';
  var more = ok && !L.done;   // 연속 성공이 더 필요한 로봇
  var body = ok ? '<div class="robotBox st-works">' + robotPic(def.id, true) + '</div><p class="sub">' + (PARTS[part].obj || PARTS[part].name + '를') + ' 새것으로 바꿨어요.' + (L.done ? (def.bonus ? '' : ' 도감에 등록!') : ' 한 대 더! (' + L.streak + ' / ' + def.need + ')') + '</p>'
    : j.outcome === '증거 부족' ? '<p class="sub">아직 다른 부품이 원인일 수도 있었어요.</p>'
    : '<p class="sub">고장 난 부품은 <b>' + PARTS[c.fault].name + '</b>였어요.</p>';
  var btn = ok ? (L.done ? (def.bonus || S.run.level === LEVELS.length - 1 ? '도감 보기 ▶' : '다음 로봇 ▶') : '다음 고장 ▶') : '새 로봇으로 다시 ▶';
  modal.hidden = false;
  modal.innerHTML = '<div class="sheet result ' + cls + '"><p class="verdict ' + cls + '">' + (ok ? '수리 성공!' : j.outcome + '!') + '</p>' + body +
    '<div class="actions"><button class="big" data-act="rnext">' + btn + '</button></div></div>';
  setTimeout(ok ? sfx.win : j.outcome === '증거 부족' ? sfx.short : sfx.lose, ms(500));
  H = { rnext: function () {
    closeModal(); resetUi();
    if (L.done) {
      if (def.bonus || S.run.level === LEVELS.length - 1) { S.run.view = 'dex'; if (!def.bonus) sfx.finale(); }
      else { S.run.level++; var nl = S.run.levels[S.run.level]; if (!nl.cases.length || curCase().outcome) nl.cases.push(pickCase(LEVELS[S.run.level], nl)); }
    } else L.cases.push(pickCase(def, L));   // 실패했거나 연속 성공이 더 필요하면: 같은 단계에서 새 고장 사례 (이전 기록은 증거로 쓰이지 않는다)
    save(); draw();
  } };
}

/* ── 로봇 도감 (마무리) ── */
function drawDex() {
  var r = S.run;
  stage.innerHTML = '<div class="dex"><h2>🤖 로봇 도감</h2><div class="dexGrid">' + LEVELS.map(function (l, i) {
    var L = r.levels[i], last = L.cases.filter(function (c) { return c.outcome === '수리 성공'; }).pop();
    return '<div class="card' + (L.done ? ' got' : '') + '">' + robotPic(l.id, L.done) + '<b>' + l.name + '</b><small>' + (L.done && last ? '고친 부품: ' + PARTS[last.fault].name : '아직') + '</small></div>'; }).join('') +
    (r.bonus.done ? '<div class="card got">' + robotPic('bonus', true) + '<b>★ ' + BONUS.name + '</b><small>검사 2번으로 성공!</small></div>' : '') + '</div>' +
    '<div class="actions">' + (r.bonus.done ? '' : '<button class="big" data-act="bonus">★ 보너스 도전<small>검사 2번으로 찾기 (하고 싶을 때만)</small></button>') +
    '<button class="big alt" data-act="restart">↺ 처음부터</button></div></div>';
  H = { bonus: function () { var B = S.run.bonus; S.run.view = 'bonus'; if (!B.cases.length || B.cases[B.cases.length - 1].outcome) B.cases.push(pickCase(BONUS, B)); save(); resetUi(); draw(); } };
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
/* 사례 하나를 사실만 요약한다 (내려받기 파일에도 같은 값이 들어간다) */
function caseFacts(def, c) {
  var single = c.tests.filter(function (t) { return t.parts.length === 1; }).length;
  return { robot: def.name, caseId: c.caseId, fault: PARTS[c.fault].name, symptom: c.symptom ? SYMPTOMS[c.symptom].title : null,
    initialCandidates: initialCandidates(def, c).length, firstTestParts: c.tests[0] ? c.tests[0].parts.map(function (p) { return PARTS[p].name; }) : null,
    tests: c.tests.map(function (t) { return { n: t.n, parts: t.parts.map(function (p) { return PARTS[p].name; }), result: t.works ? '정상 작동' : '작동 안 함', candidatesBefore: t.candidatesBefore, candidatesAfter: t.candidatesAfter }; }),
    totalTests: c.tests.length, singlePartTests: single, multiPartTests: c.tests.length - single,
    allPartsAtOnceTests: c.tests.filter(function (t) { return t.parts.length === def.parts.length; }).length,
    diagnosis: c.diagnosis ? PARTS[c.diagnosis].name : null, candidatesAtDiagnosis: c.candidatesAtDiagnosis, outcome: c.outcome,
    hintLevel: c.hintLevel, hintsPressed: c.hints.length, retryIndex: c.retryIndex, startedAt: c.startedAt, endedAt: c.endedAt };
}
function levelReport(def, L, title) {
  var h = '<h2>' + title + ' <span class="small">부품 ' + def.parts.length + '개 · 검사 ' + def.tests + '회' + (def.need > 1 ? ' · 서로 다른 고장을 ' + def.need + '번 연속 성공해야 완료' : '') + '</span></h2>';
  var closed = L.cases.filter(function (c) { return c.outcome; });
  if (!L.cases.length) return h + '<p>아직 시작하지 않았습니다.</p>';
  var first = L.cases[0];
  h += '<table><tr><th>완료</th><td>' + (L.done ? '예 (' + when(L.doneAt) + ')' : '아직') + '</td></tr>' +
    '<tr><th>도움 없이 첫 제출에 성공</th><td>' + (first.outcome ? (first.outcome === '수리 성공' && first.hintLevel === 0 ? '예' : '아니요') : '제출 전') + '</td></tr>' +
    '<tr><th>사례 수 / 재도전</th><td>' + L.cases.length + '개 / 실패 뒤 다시 한 횟수 ' + closed.filter(function (c) { return c.outcome !== '수리 성공'; }).length + '회</td></tr></table>';
  h += '<table><tr><th>사례</th><th>실제 고장</th><th>검사 (시험 교체 → 결과, 후보 수 변화)</th><th>진단</th><th>결과</th><th>힌트</th></tr>' + L.cases.map(function (c) {
    var f = caseFacts(def, c);
    return '<tr><td>' + esc(f.caseId) + (f.symptom ? '<br><span class="small">증상: ' + esc(f.symptom) + ' (처음 후보 ' + f.initialCandidates + '개)</span>' : '') + '</td><td>' + esc(f.fault) + '</td><td>' +
      (f.tests.map(function (t) { return t.n + ') ' + esc(t.parts.join(' + ')) + ' → ' + t.result + ' <span class="small">[후보 ' + t.candidatesBefore + '→' + t.candidatesAfter + ']</span>'; }).join('<br>') || '검사 없음') +
      '<br><span class="small">부품 하나 검사 ' + f.singlePartTests + '회 · 여러 개 함께 ' + f.multiPartTests + '회' + (f.allPartsAtOnceTests ? ' (전부 한꺼번에 ' + f.allPartsAtOnceTests + '회)' : '') + '</span></td><td>' +
      (f.diagnosis ? esc(f.diagnosis) + '<br><span class="small">그때 남은 후보 ' + f.candidatesAtDiagnosis + '개</span>' : '아직') + '</td><td>' + esc(f.outcome || '진행 중') + '</td><td>' +
      (f.hintLevel ? f.hintLevel + '단계까지' : '없음') + '</td></tr>'; }).join('') + '</table>';
  return h;
}
function showReport() {
  var r = S.run;
  ov.innerHTML = '<div class="wrap"><h1>로봇 수리소 (2주차) — 플레이 관찰 기록</h1>' +
    '<p class="small">아이가 실제로 한 행동만 적습니다. 점수나 등급이 아니며, 한 번의 성공으로 능력을 단정할 수 없습니다. “후보 수”는 그때까지의 검사 결과(와 화면에 보여 준 증상)로 고장일 수 있는 부품의 수입니다. 정답을 맞혀도 후보가 하나로 좁혀지지 않았으면 “증거 부족”으로 남습니다. 1주차 기록은 1주차 화면의 ⚙에서 따로 봅니다.</p>' +
    '<button class="pbtn" data-act="pdown">기록 내려받기 (JSON)</button><button class="pbtn warn" data-act="pwipe">2주차 기록 지우기</button><button class="pbtn gray" data-act="pclose">닫기</button>' +
    '<table><tr><th>시작</th><td>' + when(r.startedAt) + '</td></tr><tr><th>마지막 활동</th><td>' + when(r.lastAt) + '</td></tr>' +
    '<tr><th>필수 로봇 5종 완료</th><td>' + (r.levels.every(function (L) { return L.done; }) ? '예' : '아니요 (' + r.levels.filter(function (L) { return L.done; }).length + ' / 5)') + '</td></tr>' +
    '</table>' +
    LEVELS.map(function (l, i) { return levelReport(l, r.levels[i], 'LEVEL ' + (i + 1) + ' · ' + l.name); }).join('') +
    levelReport(BONUS, r.bonus, '보너스 · ' + BONUS.name + ' (선택)') +
    '<p class="small">기록은 이 기기의 이 브라우저에만 저장됩니다.</p></div>';
}
function exportRun(r) {
  return { startedAt: r.startedAt, lastAt: r.lastAt,
    levels: LEVELS.map(function (l, i) { var L = r.levels[i]; return { level: i + 1, robot: l.name, done: L.done, cases: L.cases.map(function (c) { return caseFacts(l, c); }) }; }),
    bonus: { robot: BONUS.name, done: r.bonus.done, cases: r.bonus.cases.map(function (c) { return caseFacts(BONUS, c); }) } };
}
G.pdown = function () {
  try {
    var data = { exportedAt: now(), game: 'Discovery Lab WEEK 02 — Robot Repair Lab', note: '관찰 기록입니다. 점수나 등급이 아닙니다.', current: exportRun(S.run), previousRuns: S.history.map(exportRun) };
    var a = document.createElement('a'), d = new Date();
    a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2));
    a.download = 'discovery-lab-week2-record-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { alert('내려받기에 실패했습니다.'); }
};
G.pwipe = function () {
  if (!confirm('이 기기에 저장된 2주차 플레이 기록을 모두 지울까요? 되돌릴 수 없습니다. (1주차 기록은 지워지지 않습니다.)')) return;
  try { slot.clear(); } catch (e) {}
  S = { v: 1, sound: S.sound, history: [], run: newRun() };
  G.pclose(); resetUi(); draw();
};

/* ───────── 시작 ───────── */
window.RL = { PARTS: PARTS, LEVELS: LEVELS, BONUS: BONUS, SYMPTOMS: SYMPTOMS, candidates: candidates, initialCandidates: initialCandidates, judge: judge,
              caseOptions: caseOptions, pickCase: pickCase, newLevelLog: newLevelLog, KEY: KEY, state: function () { return S; } };
sndIcon(); resetUi();
loadArt(function () {
  if (art('bg')) { document.body.style.backgroundImage = 'linear-gradient(#0b1230b3, #0b1230d9), url("' + art('bg') + '")'; document.body.classList.add('artBg'); }
  draw();
});
})();
