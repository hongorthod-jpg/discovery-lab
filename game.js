/* DISCOVERY LAB — 에피소드 1: 멈춰버린 우주선
   서버·빌드·외부 라이브러리 없이 index.html만 열면 실행된다. */
(function () {
'use strict';

var FAST = /[?&]fast=1/.test(location.search);   // 점검용: 연출 시간을 줄인다
var KEY = 'discoveryLab.v1';
function ms(n) { return FAST ? 20 : n; }
function $(s) { return document.querySelector(s); }
function now() { return new Date().toISOString(); }

/* ───────── 가상 실험 규칙 (게임 속 규칙이며 실제 자연법칙이 아니다) ───────── */
var ORES = {
  A: function (light, temp) { return temp === 'H'; },   // 원인: 온도
  B: function (light, temp) { return light === 'B'; }   // 원인: 조명
};
var LAB = {
  a: { name: '조명', topic: '조명은', vals: { R: '빨강', B: '파랑' }, order: ['R', 'B'] },
  b: { name: '온도', topic: '온도는', vals: { L: '낮음', H: '높음' }, order: ['L', 'H'] },
  yes: '✨ 빛나요', no: '안 빛나요'
};
var DOOR = {
  a: { name: '손잡이', vals: { U: '위', D: '아래' }, order: ['U', 'D'] },
  b: { name: '스위치', vals: { L: '왼쪽', R: '오른쪽' }, order: ['L', 'R'] },
  yes: '🚪 열려요', no: '🔒 안 열려요'
};
function mk(ore, a, b, by) { return { a: a, b: b, r: ORES[ore](a, b), by: by || 'pico' }; }
function diffOf(x, y) { var d = []; if (x.a !== y.a) d.push('a'); if (x.b !== y.b) d.push('b'); return d; }

/* ───────── 검증 과제 ─────────
   D: 증거가 모자라 실험을 설계해야 하는 과제 / S: 증거가 이미 충분한 과제 */
var TASKS = {
  m1: [],   // 미션 1은 PICO가 시범을 보이는 학습 단계라 독립 수행을 판단하지 않는다
  m2: [
    { id: 'm2t1', type: 'D', ore: 'B', label: 'PICO의 주장 “온도가 낮아서 빛난다” 확인하기',
      board: [['R', 'H'], ['B', 'L']],
      intro: [],
      q: '온도가 낮아서 빛난 거야! 내 말이 맞지?', yes: '맞아! 온도가 낮아서야.',
      judgeHint: ['음… 그런데 두 카드는 온도도 다르고 조명도 달라.', '조명 때문일 수도 있지 않을까? 실험을 하나 더 해 보자.'],
      lead: '시작 카드와 딱 하나만 다르게 하려면, 무엇을 그대로 두어야 할까?',
      demo: { base: 0, nw: ['R', 'L'] },
      verdict: '“온도가 낮아서”라고 한 건 내가 성급했어!' },
    { id: 'm2t2', type: 'S', ore: 'B', label: '파랑·낮음과 빨강·낮음 두 장으로 판단하기',
      board: [['B', 'L'], ['R', 'L']], cause: 'a',
      intro: ['나도 두 번 해 봤어!', '이번엔 조명만 바꿨어.'],
      q: '조명 때문에 빛난 것 같아. 내 말이 맞을까?', yes: '맞아! 조명 때문이야.',
      right: '그렇지! 두 카드에서 다른 건 조명 하나뿐이니까.',
      teach: '이 두 장에서는 조명 때문이야!',
      scope: '온도가 낮을 때는, 파란빛이어야 빛난다는 걸 알았어.' },
    { id: 'm2t3', type: 'D', ore: 'B', label: '온도가 높을 때도 조명 때문에 달라지는지 확인하기',
      board: [['B', 'L'], ['R', 'L'], ['R', 'H']], need: ['B', 'H'], cond: 'a',
      intro: ['예비 엔진은 뜨거워서 온도가 높아.', '온도가 높을 때도 파란빛이면 빛나겠지?'],
      q: '이제 예비 엔진으로 출발해도 될까?', yes: '응, 출발하자!',
      judgeHint: ['앗, 그런데 온도가 높으면서 파란빛인 카드는 아직 없어.', '아직 확인을 못 했네. 실험을 하나 더 해 보자.'],
      wrong: function (b, n) {
        if (n.b !== 'H') return '이건 온도가 낮을 때의 실험이야. 온도가 높을 때는 아직 모르겠어…';
        if (n.a === 'R') return '빨간빛에 온도가 높은 카드는 벌써 있어. 새로 알게 된 게 없어…';
        return '새 실험은 좋아 보여! 그런데 시작 카드랑은 온도가 달라. 조명만 다른 짝이어야 비교할 수 있어.';
      },
      lead: '온도가 높을 때를 알고 싶어. 온도는 높음 그대로 두려면, 어느 카드에서 시작해서 무엇을 바꿔야 할까?',
      demo: { base: 2, nw: ['B', 'H'] },
      verdict: '온도가 낮을 때도 높을 때도, 파란빛이어야 빛나!' }
  ]
};

var AGREE = 'PICO의 말에 동의', MORE = '실험을 더 해 보자';   // 기록에 남는 말
/* 설계가 적절한가: 기준 카드와 조건 하나만 다르고, 과제가 요구하는 조건·조합에 맞는가 */
function evalDesign(task, base, nw) {
  var d = diffOf(base, nw);
  var ok = d.length === 1;
  if (ok && task.cond && d[0] !== task.cond) ok = false;
  if (ok && task.need && (nw.a !== task.need[0] || nw.b !== task.need[1])) ok = false;
  return { valid: ok, changed: d };
}

/* ───────── 저장 (실패해도 게임은 계속된다) ───────── */
function newMission() {
  return { started: false, done: false, picoClaimResponse: null, freeExperiments: [], comparisons: [],
           beliefAnswer: null, tasks: {}, engineTries: [] };
}
function newRun() {
  return { id: Date.now(), startedAt: now(), lastAt: now(), pos: 'title',
           cards: { m1: [], m2: [], freeA: [], freeB: [] },
           log: { prologue: { firstCauseAnswer: null, nextExperiment: null },
                  m1: newMission(), m2: newMission(),
                  ending: { reached: false, realWorld: {} } },
           events: [] };
}
function load() {
  try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1 && s.run) return s; } catch (e) {}
  return null;
}
var S = load() || { v: 1, run: newRun(), history: [], voice: true };
function save() {
  S.run.lastAt = now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
}
function ev(type, data) { var o = data || {}; o.type = type; o.at = now(); S.run.events.push(o); save(); }

/* ───────── 소리 ───────── */
var lastSaid = '';
function speak(t) {
  lastSaid = t;
  if (!S.voice) return;
  try {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(t.replace(/[“”…]/g, ' '));
    u.lang = 'ko-KR'; u.rate = 0.95; u.pitch = 1.35;
    var vs = speechSynthesis.getVoices().filter(function (v) { return /^ko/i.test(v.lang); });
    if (vs[0]) u.voice = vs[0];
    speechSynthesis.speak(u);
  } catch (e) {}
}
function hush() { try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) {} }
var actx = null;
function tone(freqs, dur, type) {
  if (!S.voice) return;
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
  glow: function () { tone([523, 659, 784, 1047], 0.13, 'sine'); },
  dud: function () { tone([180, 140], 0.18, 'sawtooth'); },
  tool: function () { tone([659, 784, 988, 1319, 1568], 0.12, 'triangle'); },
  lift: function () { tone([90, 110, 140, 180, 240, 320], 0.3, 'sawtooth'); }
};

/* ───────── 이미지 에셋 (없거나 못 불러오면 기존 CSS·SVG 그림을 그대로 쓴다) ───────── */
var ART = {
  bg_crash: 'assets/backgrounds/bg_crash.webp', bg_lab: 'assets/backgrounds/bg_lab.webp', bg_launch: 'assets/backgrounds/bg_launch.webp',
  pico_normal: 'assets/characters/pico_normal.png', pico_happy: 'assets/characters/pico_happy.png', pico_thinking: 'assets/characters/pico_thinking.png',
  pico_confused: 'assets/characters/pico_confused.png', pico_surprised: 'assets/characters/pico_surprised.png',
  crystal_a_off: 'assets/crystals/crystal_a_off.png', crystal_a_on: 'assets/crystals/crystal_a_on.png',
  crystal_b_off: 'assets/crystals/crystal_b_off.png', crystal_b_on: 'assets/crystals/crystal_b_on.png',
  reactor: 'assets/equipment/reactor.png', logo: 'assets/ui/logo.png'
};
var ART_OK = {};
function art(name) { return ART_OK[name] ? ART[name] : null; }
function loadArt(done) {
  var names = Object.keys(ART), left = names.length, fired = false;
  function fin() { if (!fired) { fired = true; done(); } }
  names.forEach(function (n) {
    var im = new Image();
    im.onload = function () { ART_OK[n] = im.naturalWidth > 0; if (--left === 0) fin(); };
    im.onerror = function () { ART_OK[n] = false; if (--left === 0) fin(); };
    im.src = ART[n];
  });
  setTimeout(fin, 2500);   // 너무 오래 걸리면 기다리지 않고 시작한다
}
function setBg(name) {
  var src = art('bg_' + name);
  document.body.style.backgroundImage = src ? 'linear-gradient(#0b123099, #0b1230cc), url("' + src + '")' : '';
  document.body.classList.toggle('artBg', !!src);
}
function mood(m) {
  var src = art('pico_' + m) || art('pico_normal'), im = $('#picoImg');
  if (!im) return;
  if (src) { if (im.getAttribute('src') !== src) im.setAttribute('src', src); im.hidden = false; $('#pico').classList.add('art'); }
  else { im.hidden = true; $('#pico').classList.remove('art'); }
}
function moodFor(t) {
  if (/어라|어\?|어, |예측과 달라/.test(t)) return 'surprised';
  if (/헷갈|모르겠|성급|왜 안/.test(t)) return 'confused';
  if (/멋져|빛난다|빛났다|맞아|고마워|덕분|출발|좋아|예측대로|가득/.test(t)) return 'happy';
  if (/\?$|까\?|볼래/.test(t)) return 'thinking';
  return 'normal';
}

/* ───────── 화면 기본 ───────── */
var stage = $('#stage'), tt = $('#tt'), tb = $('#tb'), talk = $('#talk');
var H = {};   // 현재 장면의 버튼 처리
var G = {};   // 전역 버튼 처리
document.addEventListener('click', function (e) {
  var el = e.target.closest ? e.target.closest('[data-act]') : null;
  if (!el || el.disabled) return;
  var f = H[el.dataset.act] || G[el.dataset.act];
  if (f) { sfx.tap(); f(el); }
});
function setStage(html, handlers) { stage.innerHTML = html; H = handlers || {}; window.scrollTo(0, 0); }
function where(t) { $('#where').textContent = t || ''; }
function hop() { var p = $('#pico'); p.classList.remove('hop'); void p.offsetWidth; p.classList.add('hop'); }

/* PICO가 차례로 말한다. 다시 듣기 · 건너뛰기 · 다음 */
function say(lines, then) {
  lines = (lines || []).filter(Boolean);
  if (!lines.length) { then(); return; }
  var i = 0;
  stage.classList.add('wait'); talk.classList.remove('empty');
  function end() {
    hush(); stage.classList.remove('wait'); tb.innerHTML = '';
    G.next = G.skip = null; then();
  }
  function show() {
    tt.textContent = lines[i]; mood(moodFor(lines[i])); hop();
    tb.innerHTML = '<button data-act="replay">🔊 다시 듣기</button>' +
      (i < lines.length - 1 ? '<button data-act="skip">⏭ 건너뛰기</button>' : '') +
      '<button class="go" data-act="next">다음 ▶</button>';
    speak(lines[i]);
  }
  G.next = function () { hush(); i++; if (i >= lines.length) end(); else show(); };
  G.skip = end;
  show();
}
/* PICO가 묻고 기다린다 (아이가 생각하는 동안은 조용하다) */
function ask(text) {
  stage.classList.remove('wait'); talk.classList.remove('empty');
  tt.textContent = text; mood('thinking'); hop();
  tb.innerHTML = '<button data-act="replay">🔊 다시 듣기</button>';
  var ch = stage.querySelector('.choices.q');
  if (ch && !stage.querySelector('.qbox')) { var q = document.createElement('p'); q.className = 'qbox'; q.textContent = text; ch.parentNode.insertBefore(q, ch); }
  speak(text);
}
function quiet() { mood('normal'); hush(); stage.classList.remove('wait'); talk.classList.add('empty'); tt.textContent = ''; tb.innerHTML = ''; }
G.replay = function () { speak(lastSaid); };
G.sound = function () { S.voice = !S.voice; if (!S.voice) hush(); $('#snd').classList.toggle('off', !S.voice); $('#snd').textContent = S.voice ? '🔊' : '🔇'; save(); };

/* ───────── 그리기 도구 ───────── */
var ORE_SVG = '<svg viewBox="0 0 130 120"><polygon points="65,4 104,34 120,84 84,116 40,116 10,80 26,32" fill="currentColor"/>' +
  '<polygon points="65,4 104,34 70,56 26,32" fill="#fff" opacity=".35"/><polygon points="70,56 104,34 120,84 84,116" fill="#000" opacity=".18"/>' +
  '<polygon points="70,56 84,116 40,116 10,80" fill="#000" opacity=".08"/></svg>';
function bench(sel, ore, st, label) {
  var k = 'crystal_' + ore.toLowerCase(), on = art(k + '_on'), off = art(k + '_off'), reactor = art('reactor');
  var oreIn = (on && off) ? '<img class="oreImg off" alt="" src="' + off + '"><img class="oreImg on" alt="" src="' + on + '">' : ORE_SVG;
  return '<div class="bench st-' + st + (reactor ? ' hasReactor' : '') + '"><span class="benchLabel">' + (label || '실험대') + '</span>' +
    (reactor ? '<img class="reactor" alt="" src="' + reactor + '">' : '') +
    '<div class="lamp l-' + (sel.a || 'x') + '"><div class="lampHead"></div><div class="beam"></div></div>' +
    '<div class="ore ore-' + ore + ((on && off) ? ' art' : '') + '">' + oreIn + '</div>' +
    '<div class="plate p-' + (sel.b || 'x') + '">' + (sel.b === 'H' ? '🔥 온도 높음' : sel.b === 'L' ? '❄️ 온도 낮음' : '온도') + '</div>' +
    '<div class="resTag">' + (st === 'lit' ? '✨ 빛나요!' : st === 'dark' ? '안 빛나요' : st === 'run' ? '두근두근…' : '') + '</div></div>';
}
function stepsBar(items, cur, goal) {   // 지금 무엇을 할 차례인지 보여 준다 (방법만 알려 주고 답은 알려 주지 않는다)
  return '<div class="guide">' + (goal ? '<div class="goal">🎯 ' + goal + '</div>' : '') + '<div class="stepsBar">' + items.map(function (t, i) {
    return '<span class="stp' + (i === cur ? ' cur' : i < cur ? ' past' : '') + '">' + '①②③④'.charAt(i) + ' ' + t + '</span>'; }).join('<i>›</i>') + '</div></div>';
}
function ctrl(sel, dom, runLabel, lock) {
  lock = lock || {};
  function grp(k) {
    return '<div class="grp' + (sel[k] || lock[k] ? '' : ' todo') + (lock[k] ? ' locked' : '') + '"><span>' + dom[k].name + (lock[k] ? ' 🔒 그대로' : '') + '</span><div>' + dom[k].order.map(function (v) {
      return '<button class="opt v-' + v + (sel[k] === v ? ' sel' : '') + '"' + (lock[k] ? ' disabled' : '') + ' data-act="set" data-k="' + k + '" data-v="' + v + '">' + dom[k].vals[v] + '</button>';
    }).join('') + '</div></div>';
  }
  return '<div class="ctrl">' + grp('a') + grp('b') +
    (runLabel ? '<button class="big' + (sel.a && sel.b ? ' pulse' : '') + '" data-act="run"' + (sel.a && sel.b ? '' : ' disabled') + '>' + runLabel + '</button>' : '') + '</div>';
}
function has(v, k) { return !!v && String(v).indexOf(k) >= 0; }
function cardHTML(c, dom, i, o) {
  o = o || {};
  var dot = dom === LAB ? '<i class="dot ' + c.a + '"></i>' : '';
  return '<button class="card ' + (c.r ? 'on' : 'off') + ' ' + (o.cls || '') + '" data-act="' + (o.act || 'card') + '" data-i="' + i + '">' +
    '<span class="cn">' + (o.tag || ('실험 ' + (i + 1))) + '</span>' +
    '<span class="row' + (has(o.hl, 'a') ? ' hl' : '') + (has(o.same, 'a') ? ' same' : '') + '">' + dot + dom.a.name + ' <b>' + dom.a.vals[c.a] + '</b></span>' +
    '<span class="row' + (has(o.hl, 'b') ? ' hl' : '') + (has(o.same, 'b') ? ' same' : '') + '">' + dom.b.name + ' <b>' + dom.b.vals[c.b] + '</b></span>' +
    '<span class="res">' + (c.r ? dom.yes : dom.no) + '</span></button>';
}
function cardsHTML(cards, dom, optFn) {
  return '<div class="cards">' + cards.map(function (c, i) { return cardHTML(c, dom, i, optFn ? optFn(c, i) : null); }).join('') + '</div>';
}
function label(c, dom) { dom = dom || LAB; return dom.a.vals[c.a] + '·' + dom.b.vals[c.b]; }

/* ───────── 장면 진행 ───────── */
var steps = {};
function bgFor(id) { return /^pro/.test(id) ? 'crash' : /^end/.test(id) ? 'launch' : 'lab'; }
function go(id) { S.run.pos = id; save(); setBg(bgFor(id)); steps[id](); }

/* 타이틀 */
steps.title = function () {
  where(''); quiet(); setBg('crash');
  var saved = S.run.events.length > 0;
  setStage('<div class="title">' + (art('logo') ? '<img class="logo" alt="DISCOVERY LAB" src="' + art('logo') + '">' : '<div class="rocket">🚀</div><h1>DISCOVERY LAB</h1>') + '<h2>멈춰버린 우주선</h2>' +
    '<div class="choices">' +
    (saved ? '<button class="big" data-act="resume">이어서 하기</button><button class="big alt" data-act="fresh">처음부터 하기</button>'
           : '<button class="big" data-act="start">시작하기</button>') +
    '</div><p class="note">소리가 나와요. 🔊 를 누르면 끌 수 있어요.</p></div>', {
    start: function () { ev('start'); go('pro1'); },
    resume: function () { var p = S.run.resume || 'pro1'; if (!steps[p]) p = /^m1/.test(p) ? 'm1g1' : 'pro1'; go(p); },
    fresh: function () { S.history.push(S.run); S.run = newRun(); ev('start'); go('pro1'); }
  });
};
function goStep(id) { S.run.resume = id; go(id); }

/* ── 프롤로그 (사전 관찰: 정답·해설·힌트 없음) ── */
var DOOR_CARDS = [{ a: 'U', b: 'L', r: false }, { a: 'D', b: 'R', r: true }];
steps.pro1 = function () {
  where('프롤로그');
  setStage('<div class="scene">' + (art('bg_crash') ? '' : '<span class="crash">🚀</span>💥') + '<small>낯선 별에 불시착!</small></div>');
  say(['쿵! 우주선이 낯선 별에 떨어졌어.', '나는 탐사 로봇 PICO야. 너는 우리 대장 연구원!', '연구실에 가야 하는데, 문이 고장 났어.'], function () { goStep('pro2'); });
};
function doorView(extra) {
  return '<div class="center"><div class="door">🚪</div><div class="panel"><h3>PICO가 해 본 것</h3>' +
    cardsHTML(DOOR_CARDS, DOOR, function (c, i) { return { tag: (i ? '두 번째' : '첫 번째'), act: 'none' }; }) + '</div>' + (extra || '') + '</div>';
}
steps.pro2 = function () {
  where('프롤로그');
  setStage(doorView());
  say(['문에는 손잡이와 스위치가 있어.', '처음엔 손잡이는 위, 스위치는 왼쪽. 문이 안 열렸어.', '그래서 손잡이는 아래로, 스위치는 오른쪽으로 둘 다 바꿨지.', '그랬더니 문이 열렸어!'], function () { goStep('pro3'); });
};
steps.pro3 = function () {
  where('프롤로그');
  var opts = [['handle', '손잡이를 내려서'], ['switch', '스위치를 오른쪽으로 해서'], ['both', '둘 다 바꿔야 해서'], ['unknown', '더 해 봐야 알 수 있어']];
  setStage(doorView('<div class="choices q">' + opts.map(function (o) {
    return '<button class="choice" data-act="ans" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'), {
    ans: function (el) {
      if (!S.run.log.prologue.firstCauseAnswer) S.run.log.prologue.firstCauseAnswer = { value: el.dataset.v, text: el.textContent, at: now() };
      ev('prologue.cause', { value: el.dataset.v });
      goStep('pro4');
    }
  });
  ask('문은 왜 열렸을까? 네 생각을 골라 줘.');
};
steps.pro4 = function () {
  where('프롤로그');
  var sel = { a: null, b: null };
  function draw() {
    setStage(doorView('<p class="qbox">다음엔 어떻게 해 볼까? 손잡이와 스위치를 하나씩 골라요.</p><div class="panel" style="max-width:520px;margin:12px auto">' + ctrl(sel, DOOR, '이렇게 해 볼래') + '</div>'), {
      set: function (el) { sel[el.dataset.k] = el.dataset.v; draw(); },
      run: function () {
        var rec = { handle: DOOR.a.vals[sel.a], switch: DOOR.b.vals[sel.b],
                    changedFromFirstTry: diffOf(sel, DOOR_CARDS[0]).length, changedFromSecondTry: diffOf(sel, DOOR_CARDS[1]).length, at: now() };
        if (!S.run.log.prologue.nextExperiment) S.run.log.prologue.nextExperiment = rec;
        ev('prologue.next', rec);
        setStage('<div class="scene">🚪✨<small>연구실로!</small></div>');
        say(['좋아, 수첩에 적어 뒀어!', '문이 열려 있을 때 얼른 들어가자!'], function () { goStep('m1a'); });
      }
    });
  }
  draw();
  ask('확실히 알려면 한 번 더 해 봐야겠어. 다음엔 어떻게 해 볼까?');
};

/* ── 자유 실험 화면 (미션 1·2, 엔딩 뒤 공통) ── */
function freeLab(o) {
  // o: {key, ore, mission(log 또는 null), feedback(bool), nextLabel, onNext, prompt, extraTop}
  var cards = S.run.cards[o.key], sel = { a: null, b: null }, st = 'idle', picked = [], busy = false, modal = '';
  function draw() {
    var cur = st === 'lit' || st === 'dark' ? 3 : !sel.a ? 0 : !sel.b ? 1 : 2;
    setStage((o.extraTop || '') + stepsBar(['조명 고르기', '온도 고르기', '실험하기 누르기', !o.hideCards && cards.length >= 2 ? '카드 두 장 눌러 비교하기' : '또 해 보기'], cur, o.goal) + '<div class="lab">' + bench(sel, o.ore, st) + ctrl(sel, LAB, '실험하기') +
      (o.hideCards ? '<div class="cardsWrap center"><button class="big alt" data-act="nextStep">' + o.nextLabel + '</button></div></div>' :
      '<div class="cardsWrap panel tappable"><div class="cardsHead"><h3>실험 카드 — 두 장을 누르면 나란히 볼 수 있어요</h3>' +
      (o.nextLabel ? '<button class="nextBtn" data-act="nextStep">' + o.nextLabel + '</button>' : '') + '</div>' +
      (cards.length ? cardsHTML(cards, LAB, function (c, i) { return { cls: picked.indexOf(i) >= 0 ? 'pick' : '' }; }) : '<p class="note">아직 카드가 없어요.</p>') + '</div></div>') +
      modal, handlers);
  }
  var handlers = {
    set: function (el) { if (busy) return; sel[el.dataset.k] = el.dataset.v; st = 'idle'; draw(); },
    run: function () {
      if (busy || !sel.a || !sel.b) return;
      busy = true; st = 'run'; draw(); quiet();   // 아이가 실험하는 동안 PICO는 조용하다
      setTimeout(function () {
        var c = mk(o.ore, sel.a, sel.b, 'child'); c.at = now();
        var prev = cards[cards.length - 1];
        cards.push(c);
        var rec = { light: LAB.a.vals[c.a], temp: LAB.b.vals[c.b], glow: c.r, changedFromPrevious: prev ? diffOf(prev, c).length : null, at: c.at };
        if (o.mission) o.mission.freeExperiments.push(rec);
        ev('free.experiment', { where: o.key, light: rec.light, temp: rec.temp, glow: c.r });
        st = c.r ? 'lit' : 'dark'; (c.r ? sfx.glow : sfx.dud)(); busy = false; draw();
      }, ms(900));
    },
    card: function (el) {
      var i = +el.dataset.i, k = picked.indexOf(i);
      if (k >= 0) picked.splice(k, 1); else picked.push(i);
      if (picked.length === 2) openCompare(); else draw();
    },
    cmp: function (el) {
      var x = cards[picked[0]], y = cards[picked[1]], d = diffOf(x, y), v = el.dataset.v, fb = '적어 뒀어!';
      if (o.feedback) {   // 미션 1에서만 PICO가 짧게 반응한다
        if (v === 'unknown') fb = (d.length === 1 && x.r !== y.r) ? '두 카드에서 다른 곳이 몇 군데인지 세어 볼래?' : '그렇구나. 어떤 실험을 더 하면 좋을까?';
        else if (d.length === 0) fb = '두 카드는 똑같은 실험이야.';
        else if (x.r === y.r) fb = '어? 두 카드는 결과가 같은데?';
        else if (d.length === 2) fb = '그런데 두 카드는 조명도 온도도 달라. 나는 헷갈려…';
        else if (d[0] === v) fb = '오! 두 카드에서 다른 건 그것 하나뿐이네.';
        else fb = '두 카드에서 무엇이 다른지 다시 볼래?';
      }
      var rec = { cardA: label(x), cardB: label(y), glowA: x.r, glowB: y.r, conditionsDifferent: d.length,
                  answer: v === 'a' ? '조명 때문' : v === 'b' ? '온도 때문' : '더 해 봐야 알 수 있어', picoFeedbackShown: !!o.feedback, at: now() };
      if (o.mission) o.mission.comparisons.push(rec);
      ev('free.compare', rec);
      modal = compareHTML('<div class="fb">PICO: ' + fb + '</div><div class="choices"><button class="big alt" data-act="closeCmp">닫기</button></div>');
      draw();
    },
    closeCmp: function () { picked = []; modal = ''; draw(); },
    nextStep: function () { o.onNext(); }
  };
  if (o.handlers) Object.keys(o.handlers).forEach(function (k) { handlers[k] = o.handlers[k]; });
  function compareHTML(inner) {
    return '<div class="modal"><div><h3>두 카드 나란히 보기</h3><div class="pair">' +
      cardHTML(cards[picked[0]], LAB, picked[0], { act: 'none' }) + cardHTML(cards[picked[1]], LAB, picked[1], { act: 'none' }) + '</div>' + inner + '</div></div>';
  }
  function openCompare() {
    modal = compareHTML('<p class="center">두 카드를 보고 어떻게 생각해?</p><div class="choices">' +
      '<button class="choice" data-act="cmp" data-v="a">조명 때문에 달라졌어</button>' +
      '<button class="choice" data-act="cmp" data-v="b">온도 때문에 달라졌어</button>' +
      '<button class="choice" data-act="cmp" data-v="unknown">더 해 봐야 알 수 있어</button></div>' +
      '<div class="center"><button class="done" data-act="closeCmp">그냥 닫기</button></div>');
    draw();
  }
  draw();
  if (o.prompt) ask(o.prompt); else quiet();
}

/* ── 검증 과제 ── */
function runTask(mkey, T, done) {
  var M = S.run.log[mkey];
  var R = M.tasks[T.id] || (M.tasks[T.id] = { id: T.id, kind: T.type === 'D' ? '실험 설계가 필요한 과제' : '증거가 이미 충분한 과제', label: T.label,
    firstJudgment: null, judgments: [], firstCauseAnswer: null, firstDifferenceAnswer: null, attempts: [], hintLevel: 0, hints: [], demoShown: false, done: false });
  if (R.done) { done(); return; }
  var board = T.board.map(function (p) { return mk(T.ore, p[0], p[1]); });
  var ph = 'intro', base = null, sel = { a: null, b: null }, pred = null, st = 'idle', hl = null, sFails = 0, newCard = null;
  var fails = R.attempts.filter(function (a) { return !a.valid; }).length;
  save();

  function hint(level, kind) {
    R.hintLevel = Math.max(R.hintLevel, level);
    R.hints.push({ level: level, kind: kind, at: now() });
    ev('task.hint', { task: T.id, level: level, kind: kind });
  }
  function finish() { R.done = true; R.doneAt = now(); ev('task.done', { task: T.id }); done(); }

  function draw() {
    var designing = ph === 'base' || ph === 'set' || ph === 'predict' || (ph === 'show' && !newCard);
    var names = [], order = [];
    if (T.fixedBase == null) { names.push('시작할 카드 한 장 고르기'); order.push('base'); }
    names.push('바꿀 것 정하기'); order.push('set');
    if (!T.noPredict) { names.push('빛날지 맞혀 보기'); order.push('predict'); }
    names.push('결과 보기'); order.push('show');
    var bar = designing ? stepsBar(names, order.indexOf(ph), T.goal) : '';
    var preview = (ph === 'set' || ph === 'predict') ? '<div class="card ghost"><span class="cn">새 실험</span>' +
      '<span class="row">' + (sel.a ? '<i class="dot ' + sel.a + '"></i>' : '') + '조명 <b>' + (sel.a ? LAB.a.vals[sel.a] : '?') + '</b></span>' +
      '<span class="row">온도 <b>' + (sel.b ? LAB.b.vals[sel.b] : '?') + '</b></span><span class="res">?</span></div>' : '';
    var boardHTML = bar + '<div class="panel' + (ph === 'base' ? ' tappable pickme' : '') + '"><h3>' + (T.boardTitle || '👀 PICO가 본 실험') + (ph === 'base' ? ' — 카드 한 장을 눌러요' : '') + '</h3><div class="boardRow">' +
      cardsHTML(board, LAB, function (c, i) {
        return { act: ph === 'base' ? 'base' : 'none', cls: (base === i ? 'base' : '') + (c === newCard ? ' new' : ''), hl: hl, tag: c === newCard ? '새 실험' : null };
      }) + (preview ? '<span class="vs">→</span>' + preview : '') + '</div></div>';
    var body = '';
    if (ph === 'judge') body = '<div class="choices q">' +
      '<button class="choice" data-act="judge" data-v="enough">' + T.yes + '</button>' +
      '<button class="choice" data-act="judge" data-v="need">잠깐! 실험을 더 해 보자.</button></div>';
    else if (ph === 'cause') body = '<div class="choices q">' +
      '<button class="choice" data-act="cause" data-v="a">조명 때문이야</button>' +
      '<button class="choice" data-act="cause" data-v="b">온도 때문이야</button></div>';
    else if (ph === 'set') body = '<div class="lab mini" style="margin-top:10px">' + bench(sel, T.ore, 'idle') + ctrl(sel, LAB, '정했어!') + '</div>';
    else if (ph === 'predict') body = '<div class="lab mini" style="margin-top:10px">' + bench(sel, T.ore, 'idle') +
      '<div class="ctrl"><p class="qbox">새 실험을 하면 광석이 빛날까?</p><button class="big" data-act="pred" data-v="yes">✨ 빛날 거야</button><button class="big alt" data-act="pred" data-v="no">안 빛날 거야</button></div></div>';
    else if (ph === 'show') body = '<div class="lab mini" style="margin-top:10px">' + bench(sel, T.ore, st) + '<div></div></div>';
    else if (ph === 'diff') body = DIFFQ;
    setStage(boardHTML + body, handlers);
  }

  var handlers = {
    judge: function (el) {
      var v = el.dataset.v, txt = v === 'enough' ? AGREE : MORE;
      R.judgments.push({ answer: txt, at: now() });
      if (!R.firstJudgment) R.firstJudgment = txt;
      ev('task.judge', { task: T.id, answer: txt });
      if (T.type === 'D') {
        if (v === 'need') toBase();
        else { hint(1, '반례 제시(증거 판단)'); ph = 'wait'; draw(); say(T.judgeHint, toBase); }
      } else {
        if (v === 'enough') {   // PICO의 말이 두 장으로 뒷받침될 때: 동의하면 된다
          if (!R.firstCauseAnswer) R.firstCauseAnswer = sFails === 0 ? LAB[T.cause].name + ' 때문 (PICO의 말에 동의)' : '도움 뒤 동의';
          ph = 'wait'; hl = T.cause; draw(); say([T.right, T.scope], finish);
        } else sEscalate();
      }
    },
    cause: function (el) {
      var v = el.dataset.v, txt = LAB[v].name + ' 때문';
      if (!R.firstCauseAnswer) R.firstCauseAnswer = txt;
      ev('task.cause', { task: T.id, answer: txt });
      if (v === T.cause) { ph = 'wait'; draw(); say([T.right, T.scope], finish); }
      else sEscalate();
    },
    base: function (el) {
      base = +el.dataset.i; sel = { a: board[base].a, b: board[base].b }; ph = 'set'; draw();
      ask('이 카드에서 무엇을 바꿔 볼까? 바꾸고 싶은 것을 누르고 “정했어!”를 눌러 줘.');
    },
    set: function (el) { sel[el.dataset.k] = el.dataset.v; draw(); },
    run: function () { if (!sel.a || !sel.b) return; if (T.noPredict) { pred = null; execute(false); return; } ph = 'predict'; draw(); ask('빛날까? 먼저 맞혀 봐.'); },
    ans: function (el) {   // 학습 단계: 방금 두 장에서 다른 것 찾기
      var v = el.dataset.v;
      if (!R.firstDifferenceAnswer) R.firstDifferenceAnswer = el.textContent;
      ev('task.diff', { task: T.id, answer: el.textContent });
      hl = afterDiff.key; ph = 'wait'; draw();
      if (v === afterDiff.key) say(afterDiff.lines, finish);
      else { hint(Math.max(R.hintLevel, 1), '다른 곳 표시'); say(['다시 보자. 다른 곳에 표시해 봤어.'].concat(afterDiff.lines), finish); }
    },
    pred: function (el) { pred = el.dataset.v === 'yes'; execute(false); }
  };

  function sEscalate() {
    sFails++; ph = 'wait';
    if (sFails === 1) { hint(1, '유도 질문'); draw(); say(['두 카드에서 다른 곳이 몇 군데인지 세어 볼래?'], toJudge); }
    else if (sFails === 2) { hint(2, '다른 조건 강조 표시'); hl = T.cause; draw(); say(['다른 곳에 표시를 해 봤어.', '다른 건 ' + LAB[T.cause].name + ' 하나뿐이야. 그럼 내 말이 맞을까?'], toJudge); }
    else { hint(3, '직접 설명'); hl = T.cause; draw(); say(['다른 게 하나뿐이면, 그것 때문이라고 말할 수 있어.', T.teach, T.scope], finish); }
  }
  function toJudge() { ph = 'judge'; draw(); ask(T.q); }
  var afterDiff = null;
  function toBase() {
    newCard = null; pred = null; st = 'idle';
    if (T.fixedBase != null) {   // 따라 하기: 시작 카드는 정해져 있고, 바꿀 것만 아이가 정한다
      base = T.fixedBase; sel = { a: board[base].a, b: board[base].b }; ph = 'set'; draw();
      ask('이 카드에서 무엇을 바꿔 볼까? 누르고 “정했어!”를 눌러 줘.');
      return;
    }
    ph = 'base'; base = null; sel = { a: null, b: null }; draw();
    ask(T.baseAsk || '실험을 하나 더 해 보자. 어느 카드에서 시작할까? 한 장 눌러 줘.');
  }

  function explain(b, n, d) {
    var name = LAB[d[0]].name;
    return b.r !== n.r ? name + '만 바꿨더니 결과가 달라졌어! 이때는 ' + name + ' 때문이야.'
                       : name + '만 바꿨는데 결과가 그대로야. 이때는 ' + name + ' 때문이 아니야.';
  }
  function execute(isDemo) {
    ph = 'show'; st = 'run'; draw(); quiet();
    setTimeout(function () {
      var b = board[base], n = mk(T.ore, sel.a, sel.b, isDemo ? 'pico-demo' : 'child');
      var e = evalDesign(T, b, n);
      st = n.r ? 'lit' : 'dark'; (n.r ? sfx.glow : sfx.dud)();
      if (isDemo) {
        R.demoShown = true; newCard = n; board.push(n); draw();
        say([explain(b, n, e.changed), T.verdict, '이렇게 하나만 바꾸면 알 수 있구나!'], finish);
        return;
      }
      var att = { baseline: label(b), baselineGlow: b.r, newExperiment: label(n), newGlow: n.r,
                  conditionsChanged: e.changed.map(function (k) { return LAB[k].name; }), conditionsChangedCount: e.changed.length,
                  prediction: pred == null ? null : pred ? '빛난다' : '안 빛난다', predictionMatched: pred == null ? null : pred === n.r,
                  appropriateDesign: e.valid, valid: e.valid, hintLevelBefore: R.hintLevel, at: now() };
      R.attempts.push(att);
      ev('task.attempt', { task: T.id, baseline: att.baseline, newExperiment: att.newExperiment, valid: e.valid });
      var predLine = pred == null ? '' : pred === n.r ? '예측대로야!' : '어, 예측과 달라! 그래서 직접 해 봐야 하나 봐.';
      if (e.valid) {
        newCard = n; board.push(n);
        if (T.askDiff) {   // 방금 한 두 장을 나란히 두고 아이가 직접 비교한다
          board = [b, n]; base = 0; afterDiff = { key: e.changed[0], lines: [explain(b, n, e.changed), T.verdict] };
          ph = 'diff'; draw(); ask('두 카드에서 다른 것은 무엇일까?');
          return;
        }
        draw();
        var praise = R.hintLevel === 0 && R.attempts.length === 1
          ? (R.firstJudgment === MORE ? '실험을 더 하자고 하고, 딱 맞는 실험까지 골랐네. 멋져, 대장!' : '하나만 바꿔서 딱 알 수 있었어. 멋져, 대장!') : '';
        say([predLine, explain(b, n, e.changed), T.verdict, praise], finish);
        return;
      }
      draw(); fails++;
      var why = e.changed.length === 2 ? '어? 시작 카드랑 조명도 온도도 달라. 결과가 달라도 어느 쪽 때문인지 나는 헷갈려…'
              : e.changed.length === 0 ? '시작 카드랑 똑같은 실험이네. 새로 알게 된 게 없어…'
              : T.wrong(b, n);
      if (fails === 1) { hint(1, '반례 제시(실험 결과)'); say([why, '다시 해 볼까?'], toBase); }
      else if (fails === 2) { hint(2, '유도 질문'); say([why, T.lead], toBase); }
      else { hint(3, '직접 시범'); say([why, '이번엔 내가 한번 해 볼게.'], demo); }
    }, ms(1000));
  }
  function demo() {
    base = T.demo.base; sel = { a: T.demo.nw[0], b: T.demo.nw[1] };
    var d = diffOf(board[base], sel)[0], keep = d === 'a' ? 'b' : 'a';
    ph = 'show'; st = 'idle'; draw();
    say(['이 카드에서 시작할게.', LAB[keep].topic + ' 그대로 두고, ' + LAB[d].name + '만 바꿨어.'], function () { execute(true); });
  }

  draw();
  say(T.intro, T.noJudge ? toBase : toJudge);
}

/* ── 엔진에 넣기 (미션 마무리) ── */
function engine(mkey, ore, promptText, okLines, done) {
  var M = S.run.log[mkey], sel = { a: null, b: null }, st = 'idle', busy = false;
  function draw() {
    setStage(stepsBar(['조명 고르기', '온도 고르기', '엔진 켜기 누르기'], !sel.a ? 0 : !sel.b ? 1 : 2, '목표: 광석이 빛나게 해서 엔진 켜기') +
      '<div class="lab">' + bench(sel, ore, st, '엔진') + ctrl(sel, LAB, '엔진 켜기') + '</div>', {
      set: function (el) { if (busy) return; sel[el.dataset.k] = el.dataset.v; st = 'idle'; draw(); },
      run: function () {
        if (busy || !sel.a || !sel.b) return; busy = true; st = 'run'; draw(); quiet();
        setTimeout(function () {
          var r = ORES[ore](sel.a, sel.b);
          M.engineTries.push({ light: LAB.a.vals[sel.a], temp: LAB.b.vals[sel.b], glow: r, at: now() });
          ev('engine.try', { mission: mkey, glow: r });
          st = r ? 'lit' : 'dark'; busy = false; draw();
          if (r) { sfx.glow(); say(okLines, done); }
          else { sfx.dud(); ask('어, 안 빛나. 다시 정해 볼까?'); }
        }, ms(1000));
      }
    });
  }
  draw(); ask(promptText);
}
function toolCard(name, desc, lines, done) {
  sfx.tool();
  setStage('<div class="center" style="padding-top:4vh"><p>새 생각 도구를 얻었어요!</p><div class="tool pop"><b>🧰 ' + name + '</b><span>' + desc + '</span></div></div>');
  say(lines, done);
}
var TOOLS = {
  one: ['하나만 바꾸기', '알고 싶은 것 하나만 바꾸고, 나머지는 그대로!'],
  notyet: ['잠깐! 더 해 보자', '아직 알 수 없을 땐 서두르지 않기. 실험을 하나 더 하기!']
};

/* ── 미션 1: 주 에너지 광석 (광석 A) — 학습 단계 ──
   직접 해 보기 → "뭘 바꿨지?" → 카드 등장 → PICO가 먼저 비교 → 아이가 비교.
   여기서는 독립 수행을 판단하지 않고, 한 일만 기록한다. */
function picoRuns(key, ore, list, lines, done, hideCards) {
  var cards = S.run.cards[key]; cards.length = 0;
  var i = 0;
  function one() {
    if (i >= list.length) { say(lines, done); return; }
    var sel = { a: list[i][0], b: list[i][1] };
    function v(st) {
      setStage(hideCards ? '<div class="solo">' + bench(sel, ore, st) + '</div>'
        : '<div class="lab">' + bench(sel, ore, st) + '<div class="cardsWrap panel" style="grid-column:auto"><h3>PICO의 실험 카드</h3>' + (cards.length ? cardsHTML(cards, LAB, function () { return { act: 'none' }; }) : '<p class="note">PICO가 실험하는 중…</p>') + '</div></div>');
    }
    v('run');
    setTimeout(function () { var c = mk(ore, sel.a, sel.b, 'pico'); cards.push(c); (c.r ? sfx.glow : sfx.dud)(); v(c.r ? 'lit' : 'dark'); i++; setTimeout(one, ms(1300)); }, ms(900));
  }
  one();
}
function L1() { var M = S.run.log.m1; if (!M.learning) M.learning = { helps: [] }; if (!M.learning.helps) M.learning.helps = []; return M.learning; }
function first(o, k, v) { if (o[k] == null) o[k] = v; }
function help(kind) { L1().helps.push({ kind: kind, at: now() }); ev('m1.help', { kind: kind }); }
function pairHTML(x, y, o) {
  o = o || {};
  return '<div class="pair big2">' + cardHTML(x, LAB, 0, { act: 'none', tag: o.t1 || '첫 번째 실험', hl: o.hl, same: o.same }) +
    cardHTML(y, LAB, 1, { act: 'none', tag: o.t2 || '두 번째 실험', hl: o.hl, same: o.same }) + '</div>';
}
var DIFFQ = '<div class="choices q"><button class="choice" data-act="ans" data-v="a">조명</button><button class="choice" data-act="ans" data-v="b">온도</button><button class="choice" data-act="ans" data-v="both">둘 다</button></div>';

steps.m1a = function () {
  where('미션 1 · 주 에너지 광석');
  S.run.log.m1.started = true;
  setStage('<div class="lab">' + bench({}, 'A', 'idle') + '<div class="panel"><h3>주 에너지 광석</h3><p>이 광석이 빛나면 엔진에 에너지가 생겨요.</p><p class="note">이 광석은 게임 속에만 있는 돌이에요. 진짜 돌은 이렇지 않아요.</p></div></div>');
  say(['여기가 연구실이야! 우주선 엔진이 꺼졌어.', '이 광석이 빛나면 에너지가 나와.', '이 별에만 있는, 게임 속 광석이야.', '내가 먼저 해 볼게! 조명도 바꾸고 온도도 바꿔야지.'], function () {
    picoRuns('m1', 'A', [['R', 'L'], ['B', 'H']], ['빛났다! 처음엔 빨간빛, 이번엔 파란빛이었지.', '파란빛 때문이야! 엔진에 파란빛을 켜자!'], function () { goStep('m1b'); }, true);
  });
};
steps.m1b = function () {
  where('미션 1 · 주 에너지 광석');
  var cards = S.run.cards.m1;
  if (cards.length < 2) { cards.length = 0; cards.push(mk('A', 'R', 'L'), mk('A', 'B', 'H')); }
  setStage('<div class="solo">' + bench({ a: 'B', b: 'H' }, 'A', 'lit') + '</div><div class="choices q">' +
    '<button class="choice" data-act="ans" data-v="go">좋아, 켜 보자!</button><button class="choice" data-act="ans" data-v="wait">잠깐! 실험을 더 해 보자.</button></div>', {
    ans: function (el) {
      var v = el.dataset.v;
      if (!S.run.log.m1.picoClaimResponse) S.run.log.m1.picoClaimResponse = { answer: el.textContent, at: now() };
      ev('m1.claim', { answer: el.textContent });
      if (v === 'go') {
        // 예상과 다른 결과: 엔진실은 차갑다. 파란빛만 켜면 빛나지 않는다.
        var sel = { a: 'B', b: 'L' };
        setStage('<div class="solo">' + bench(sel, 'A', 'run', '엔진') + '</div>');
        setTimeout(function () {
          if (cards.length < 3) cards.push(mk('A', 'B', 'L', 'pico-engine'));
          sfx.dud();
          setStage('<div class="solo">' + bench(sel, 'A', 'dark', '엔진') + '</div>');
          say(['어라? 파란빛을 켰는데 안 빛나!', '엔진실은 추워서 온도가 낮아.', '뭐가 문제일까? 같이 알아보자.'], function () { goStep('m1p'); });
        }, ms(1100));
      } else {
        say(['어? 실험을 더 하자고?', '좋아, 같이 알아보자!'], function () { goStep('m1p'); });
      }
    }
  });
  ask('엔진에 파란빛을 켤까?');
};

/* ① 직접 해 보기: 조명은 그대로 두고 온도만 바꾼다 */
steps.m1g1 = function () {
  where('미션 1 · 하나씩 해 보기');
  var l = L1(), sel = { a: 'R', b: 'L' }, st = 'idle', phase = 0, busy = false, cards = S.run.cards.m1;
  function draw() {
    setStage(stepsBar(phase === 0 ? ['실험하기 누르기'] : ['온도를 높음으로 바꾸기', '실험하기 누르기'], phase === 0 ? 0 : (sel.b === 'H' ? 1 : 0), '조명은 빨강 그대로! 온도만 바꿔 보기') +
      '<div class="lab">' + bench(sel, 'A', st) + ctrl(sel, LAB, '실험하기', { a: true, b: phase === 0 }) + '</div>', {
      set: function (el) { if (busy) return; sel[el.dataset.k] = el.dataset.v; st = 'idle'; draw(); },
      run: function () {
        if (busy) return; busy = true; st = 'run'; draw(); quiet();
        setTimeout(function () {
          var c = mk('A', sel.a, sel.b, 'child-guided'); busy = false; st = c.r ? 'lit' : 'dark'; (c.r ? sfx.glow : sfx.dud)(); draw();
          if (phase === 0) { cards.push(c); phase = 1; say(['안 빛나네.'], function () { draw(); ask('이번엔 온도만 “높음”으로 바꾸고, 실험하기를 눌러 줘.'); }); }
          else if (sel.b === 'L') ask('아까랑 똑같네. 온도를 “높음”으로 바꿔 볼래?');
          else { cards.push(c); l.guidedDoneAt = now(); ev('m1.guided'); say(['와, 빛났다!'], function () { goStep('m1g2'); }); }
        }, ms(900));
      }
    });
  }
  draw();
  say(['이번엔 하나씩 천천히 해 보자.', '먼저 빨간빛에, 온도는 낮게 해 볼게.'], function () { draw(); ask('“실험하기”를 눌러 줘.'); });
};
/* ② "방금 우리가 뭘 바꿨지?" → 카드가 필요한 이유 */
steps.m1g2 = function () {
  where('미션 1 · 하나씩 해 보기');
  var l = L1();
  setStage('<div class="solo">' + bench({ a: 'R', b: 'H' }, 'A', 'lit') + '</div>' + DIFFQ, {
    ans: function (el) {
      first(l, 'whatChangedFirstAnswer', el.textContent); ev('m1.whatChanged', { answer: el.textContent });
      say(el.dataset.v === 'b' ? ['맞아, 온도만 바꿨지!', '그런데 나는 자꾸 잊어버려.', '그래서 실험할 때마다 카드에 적어 뒀어!']
                               : ['어, 그랬나? 나도 헷갈려.', '다행히 실험할 때마다 카드에 적어 뒀어. 같이 보자!'], function () { goStep('m1g3'); });
    }
  });
  ask('방금 우리가 뭘 바꿨지?');
};
/* ③ 첫 비교는 PICO가 시범을 보인다 */
steps.m1g3 = function () {
  where('미션 1 · 카드 나란히 보기');
  var l = L1(), x = mk('A', 'R', 'L'), y = mk('A', 'R', 'H');
  function v(o) { setStage('<h3 class="center">방금 한 실험 두 장</h3>' + pairHTML(x, y, o)); }
  v({});
  say(['방금 한 실험 두 장이야.', '두 장을 나란히 놓고, 내가 먼저 볼게.'], function () {
    v({ same: 'a' });
    say(['조명은 빨강, 빨강. 똑같아.'], function () {
      v({ same: 'a', hl: 'b' });
      l.picoDemoShownAt = l.picoDemoShownAt || now(); ev('m1.picoDemo');
      say(['온도는 낮음, 높음. 달라!', '다른 건 온도 하나뿐이야.', '그러니까 온도 때문에 빛난 거야!', '빨간빛일 때는 말이야.'], function () { goStep('m1j'); });
    });
  });
};
/* ④ 두 번째 비교는 아이가 한다: PICO가 처음에 한 두 장 (둘 다 바뀐 경우) */
steps.m1h = function () {
  where('미션 1 · 카드 나란히 보기');
  var l = L1(), x = mk('A', 'R', 'L'), y = mk('A', 'B', 'H'), hl = '';
  function top() { return '<h3 class="center">PICO가 맨 처음 한 실험 두 장</h3>' + pairHTML(x, y, { hl: hl }); }
  function q1() {
    setStage(top() + DIFFQ, { ans: function (el) {
      first(l, 'picoPairDifferenceFirstAnswer', el.textContent); ev('m1.picoPair.diff', { answer: el.textContent });
      if (el.dataset.v === 'both') { hl = 'ab'; q2(); }
      else { help('PICO의 두 장: 다른 곳 표시'); hl = 'ab'; setStage(top()); say(['다시 보자. 다른 곳에 표시해 봤어.', '조명도 다르고, 온도도 달라. 둘 다야!'], q2); }
    } });
    ask('두 카드에서 다른 것은 무엇일까?');
  }
  function q2() {
    setStage(top() + '<div class="choices q"><button class="choice" data-act="ans" data-v="enough">맞아! 파란빛 때문이야.</button><button class="choice" data-act="ans" data-v="need">잠깐! 실험을 더 해 보자.</button></div>', { ans: function (el) {
      first(l, 'picoPairJudgmentFirstAnswer', el.textContent); ev('m1.picoPair.judge', { answer: el.textContent });
      if (el.dataset.v === 'need') say(['그래! 조명도 온도도 바꿔서, 무엇 때문인지 알 수 없었어.', '내가 성급했네.'], nx);
      else { help('PICO의 두 장: 알 수 없는 이유 설명'); say(['음… 그런데 조명도 온도도 달랐잖아.', '파란빛 때문인지 온도 때문인지 알 수 없어.', '실험을 더 해 봐야겠어!'], nx); }
    } });
    ask('나는 “파란빛 때문”이라고 했었지. 내 말이 맞을까?');
  }
  function nx() { goStep('m1k'); }
  setStage(top());
  say(['내가 맨 처음 한 실험도 카드에 있어.', '이번엔 대장이 봐 줘!'], q1);
};
/* 학습 단계에서 쓰는 두 과제 (독립 수행 판단에 넣지 않는다) */
var LEARN = {
  follow: { id: 'm1follow', type: 'D', ore: 'A', label: '따라 하기 — 시작 카드(파랑·높음)가 정해진 채 새 실험 정하기',
    board: [['B', 'H']], fixedBase: 0, noJudge: true, noPredict: true, askDiff: true, need: ['B', 'L'], cond: 'b',
    boardTitle: '시작 카드', goal: '파란빛일 때도 온도 때문일까?',
    intro: ['빨간빛일 때는 온도 때문이었어.', '파란빛일 때도 그럴까?', '이 카드에서 시작해서, 대장이 새 실험을 정해 줘!'],
    wrong: function () { return '조명을 바꿨네. 이건 빨간빛일 때야. 파란빛일 때가 궁금해!'; },
    lead: '파란빛일 때를 알고 싶어. 조명은 파랑 그대로 두면, 무엇을 바꿔야 할까?',
    demo: { base: 0, nw: ['B', 'L'] },
    verdict: '파란빛일 때도 온도가 높아야 빛나!' },
  solo: { id: 'm1solo', type: 'D', ore: 'A', label: '혼자 해 보기(연습) — PICO의 처음 두 장 중 시작 카드를 고르고 새 실험 정하기',
    board: [['R', 'L'], ['B', 'H']], noJudge: true, noPredict: true, askDiff: true,
    boardTitle: 'PICO가 맨 처음 한 실험', goal: '“파란빛 때문”이 맞는지 다시 해 보기',
    intro: ['그럼 다시 해 보자!', '이번엔 대장이 시작 카드도 고르고, 새 실험도 정해 줘.'],
    baseAsk: '어느 카드에서 시작할까? 한 장 눌러 줘.',
    lead: '시작 카드와 딱 하나만 다르게 하려면, 무엇을 그대로 두어야 할까?',
    demo: { base: 0, nw: ['R', 'H'] },
    verdict: '“파란빛 때문”이라고 한 건 내가 성급했어!' }
};
/* 처음에 장비를 자유롭게 만져 본다 (카드는 아직 보여 주지 않는다) */
steps.m1p = function () {
  where('미션 1 · 장비 만져 보기');
  freeLab({ key: 'm1', ore: 'A', mission: S.run.log.m1, feedback: false, hideCards: true, goal: '장비를 마음껏 만져 보기', nextLabel: '다 해 봤어 ▶',
    prompt: '먼저 장비를 마음껏 만져 봐. 다 해 봤으면 “다 해 봤어”를 눌러 줘!',
    onNext: function () { goStep('m1g1'); } });
};
steps.m1j = function () { where('미션 1 · 따라 하기'); runTask('m1', LEARN.follow, function () { goStep('m1h'); }); };
steps.m1k = function () { where('미션 1 · 혼자 해 보기'); runTask('m1', LEARN.solo, function () { goStep('m1e'); }); };
steps.m1e = function () {
  where('미션 1 · 엔진실');
  engine('m1', 'A', '이제 엔진에 광석을 넣자. 조명과 온도를 어떻게 할까?', ['빛난다! 주 에너지가 돌아왔어!', '대장 덕분이야!'], function () { goStep('m1f'); });
};
steps.m1f = function () {
  where('미션 1 완료');
  S.run.log.m1.done = true; save();
  toolCard(TOOLS.one[0], TOOLS.one[1], ['우리가 쓴 방법에 이름을 붙이자. “하나만 바꾸기”!', '그런데 예비 에너지도 필요해. 광석이 하나 더 있어!'], function () { goStep('m2a'); });
};

/* ── 미션 2: 예비 에너지 광석 (광석 B) — 힌트 없이 시작한다 ── */
steps.m2a = function () {
  where('미션 2 · 예비 에너지 광석');
  S.run.log.m2.started = true;
  setStage('<div class="lab">' + bench({}, 'B', 'idle') + '<div class="panel"><h3>예비 에너지 광석</h3><p>색이 다른 새 광석이에요.</p><p class="note">이것도 게임 속에만 있는 돌이에요.</p></div></div>');
  say(['이건 예비 에너지 광석이야. 아까 광석과 다를 수도 있어.', '내가 또 두 번 해 볼게!'], function () {
    picoRuns('m2', 'B', [['R', 'H'], ['B', 'L']], ['빛났다! 이번엔 온도가 낮았지.', '온도가 낮아서 빛난 거야! 맞지?'], function () { goStep('m2t1'); });
  });
};
steps.m2t1 = function () { where('미션 2 · PICO와 확인하기 ①'); runTask('m2', TASKS.m2[0], function () { goStep('m2c'); }); };
steps.m2c = function () {
  where('미션 2 · 자유 실험');
  var cards = S.run.cards.m2;
  if (cards.length < 2) { cards.length = 0; cards.push(mk('B', 'R', 'H'), mk('B', 'B', 'L')); }
  freeLab({ key: 'm2', ore: 'B', mission: S.run.log.m2, feedback: false, goal: '목표: 새 광석이 무엇 때문에 빛나는지 알아내기', nextLabel: '실험 끝! PICO 부르기 ▶',
    prompt: '더 해 보고 싶은 실험이 있으면 마음껏 해 봐. 다 되면 나를 불러 줘!',
    onNext: function () { goStep('m2t2'); } });
};
steps.m2t2 = function () { where('미션 2 · PICO와 확인하기 ②'); runTask('m2', TASKS.m2[1], function () { goStep('m2t3'); }); };
steps.m2t3 = function () { where('미션 2 · PICO와 확인하기 ③'); runTask('m2', TASKS.m2[2], function () { goStep('m2e'); }); };
steps.m2e = function () {
  where('미션 2 · 예비 엔진실');
  engine('m2', 'B', '예비 엔진에 광석을 넣자. 조명과 온도를 어떻게 할까?', ['빛난다! 예비 에너지도 가득 찼어!'], function () { goStep('m2f'); });
};
steps.m2f = function () {
  where('미션 2 완료');
  S.run.log.m2.done = true; save();
  toolCard(TOOLS.notyet[0], TOOLS.notyet[1], ['아직 알 수 없을 땐 “잠깐!” 하고, 실험을 더 했지.', '이것도 연구 노트에 넣자. 자, 이제 출발이야!'], function () { goStep('end1'); });
};

/* ── 엔딩 ── */
steps.end1 = function () {
  where('우주선 이륙');
  S.run.log.ending.reached = true; S.run.log.ending.reachedAt = S.run.log.ending.reachedAt || now(); save();
  sfx.lift();
  setStage('<div class="scene">' + (art('bg_launch') ? '' : '<span class="liftoff">🚀</span>') + '<small>3, 2, 1… 출발!</small></div>');
  say(['우주선이 날아오른다!', '대장이 하나씩 확인해 준 덕분이야. 고마워!', '연구 노트를 같이 볼까?'], function () { goStep('end2'); });
};
var REAL = [
  ['ice', '🧊 얼음은 어디서 빨리 녹을까?', '같은 크기 얼음 두 개를 같은 접시에 놓아요. 놓는 곳 하나만 다르게! (창가 / 그늘)'],
  ['plane', '✈️ 종이비행기 날개', '같은 종이로 똑같이 두 개를 접어요. 한 개만 날개 끝을 살짝 접어 올려요. 어느 쪽이 멀리 갈까요?'],
  ['ball', '⚽ 공은 어디서 잘 튈까?', '같은 공을 같은 높이에서 떨어뜨려요. 바닥 하나만 다르게! (마루 / 이불 위)']
];
steps.end2 = function () {
  where('연구 노트');
  var rw = S.run.log.ending.realWorld;
  function draw() {
    setStage('<h3 class="center">📒 나의 연구 노트</h3>' +
      '<div class="tool"><b>🧰 ' + TOOLS.one[0] + '</b><span>' + TOOLS.one[1] + '</span></div>' +
      '<div class="tool"><b>🧰 ' + TOOLS.notyet[0] + '</b><span>' + TOOLS.notyet[1] + '</span></div>' +
      '<h3 class="center" style="margin-top:22px">🏠 집에서 해 볼 수 있는 실험 (하고 싶은 것만!)</h3><div class="real">' +
      REAL.map(function (r) { return '<div class="panel"><b>' + r[1] + '</b><p>' + r[2] + '</p><button class="done' + (rw[r[0]] ? ' yes' : '') + '" data-act="did" data-k="' + r[0] + '">' + (rw[r[0]] ? '✔ 해 봤어요!' : '해 봤어요') + '</button></div>'; }).join('') +
      '</div><div class="choices"><button class="big alt" data-act="lab">연구실에서 더 실험하기</button></div>', {
      did: function (el) { var k = el.dataset.k; if (rw[k]) delete rw[k]; else rw[k] = now(); ev('realworld', { item: k, done: !!rw[k] }); draw(); },
      lab: function () { goStep('free'); }
    });
  }
  draw(); quiet();
};
steps.free = function () {
  where('자유 연구실');
  var ore = 'A';
  function open() {
    freeLab({ key: 'free' + ore, ore: ore, mission: null, feedback: false, goal: '마음껏 실험해 보기', nextLabel: '📒 연구 노트 보기',
      extraTop: '<div class="choices" style="margin-top:0"><button class="choice" data-act="ore" data-v="A"' + (ore === 'A' ? ' disabled' : '') + '>주 에너지 광석</button><button class="choice" data-act="ore" data-v="B"' + (ore === 'B' ? ' disabled' : '') + '>예비 에너지 광석</button></div>',
      handlers: { ore: function (el) { ore = el.dataset.v; open(); } },
      onNext: function () { goStep('end2'); } });
  }
  open();
};

/* ───────── 관찰된 수행 상태 (가설 검증 과제에서만 판단한다) ───────── */
function status(M, mkey) {
  var defs = TASKS[mkey], recs = defs.map(function (t) { return M.tasks[t.id]; });
  var anyHint = recs.some(function (r) { return r && r.hintLevel > 0; });
  function clean(r) { return r && r.hintLevel === 0; }
  var indepDesigns = 0, needThenDesign = false, enoughRight = false, appropriate = 0;
  defs.forEach(function (t, i) {
    var r = recs[i]; if (!r) return;
    if (t.type === 'D') {
      appropriate += r.attempts.filter(function (a) { return a.valid; }).length;
      if (clean(r) && r.attempts[0] && r.attempts[0].valid) { indepDesigns++; if (r.firstJudgment === MORE) needThenDesign = true; }
    } else if (clean(r) && r.done && r.firstJudgment === AGREE) enoughRight = true;
  });
  return {
    oneChange: indepDesigns >= 2 ? '혼자서 수행' : anyHint ? '도움 받아 수행' : '아직 확인되지 않음',
    notYet: (needThenDesign && enoughRight) ? '혼자서 수행' : anyHint ? '도움 받아 수행' : '아직 확인되지 않음',
    appropriateDesigns: appropriate, independentDesigns: indepDesigns
  };
}

/* ───────── 보호자 화면 ───────── */
var ov = $('#overlay');
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function when(t) { if (!t) return '-'; try { return new Date(t).toLocaleString('ko-KR'); } catch (e) { return t; } }
G.parent = function () {
  hush();
  var x = 11 + Math.floor(Math.random() * 30), y = 11 + Math.floor(Math.random() * 30);
  ov.hidden = false;
  ov.innerHTML = '<div class="wrap"><h1>보호자 확인</h1><p>어른만 볼 수 있는 화면입니다. 답을 적어 주세요.</p>' +
    '<p style="font-size:22px"><b>' + x + ' + ' + y + ' = </b> <input id="gateIn" inputmode="numeric" autocomplete="off"></p>' +
    '<button class="pbtn" data-act="gateOk">확인</button><button class="pbtn gray" data-act="pclose">돌아가기</button><p id="gateMsg" class="small"></p></div>';
  G.gateOk = function () {
    if (parseInt($('#gateIn').value, 10) === x + y) showReport(); else $('#gateMsg').textContent = '답이 맞지 않습니다.';
  };
};
G.pclose = function () { ov.hidden = true; ov.innerHTML = ''; };
function stTag(s) { return '<span class="st ' + (s === '혼자서 수행' ? 's2' : s === '도움 받아 수행' ? 's1' : '') + '">' + s + '</span>'; }
function learnTask(M, id, title) {
  var r = M.tasks[id];
  if (!r) return '<tr><th>' + title + '</th><td>아직 하지 않음</td></tr>';
  return '<tr><th>' + title + '</th><td>' + (r.attempts.map(function (a, k) {
    return (k + 1) + '번째 — 시작: ' + esc(a.baseline) + ' / 새 실험: ' + esc(a.newExperiment) + ' / 바꾼 조건: ' + (a.conditionsChanged.join(', ') || '없음') + ' / ' + (a.valid ? '목적에 맞는 실험' : '다시 함');
  }).join('<br>') || '시도 없음') + (r.demoShown ? '<br>PICO가 대신 해 보임' : '') +
    '<br>두 장에서 “다른 것은?” 첫 답: ' + esc(r.firstDifferenceAnswer || '-') +
    '<br>PICO의 도움: ' + (r.hints.length ? r.hints.map(function (x) { return esc(x.kind); }).join(', ') : '없음') + '</td></tr>';
}
function learnReport(run) {
  var M = run.log.m1, l = M.learning || {}, hp = l.helps || [];
  var h = '<h2>미션 1 · 주 에너지 광석 (원인: 온도) — 학습 단계</h2>';
  if (!M.started) return h + '<p>아직 시작하지 않았습니다.</p>';
  h += '<p class="small">PICO가 시범을 보이며 함께 배우는 단계입니다. 여기서는 “혼자서 수행” 여부를 판단하지 않고, 아이가 한 일만 적습니다.</p><table>' +
    '<tr><th>진행</th><td>' + (M.done ? '완료' : '진행 중') + '</td></tr>' +
    '<tr><th>PICO의 첫 주장(“파란빛 때문”)에 대한 답</th><td>' + esc(M.picoClaimResponse ? M.picoClaimResponse.answer : '-') + '</td></tr>' +
    '<tr><th>온도만 바꿔 본 뒤 “방금 뭘 바꿨지?”</th><td>' + esc(l.whatChangedFirstAnswer || '-') + '</td></tr>' +
    '<tr><th>첫 카드 비교</th><td>' + (l.picoDemoShownAt ? 'PICO가 시범을 보임' : '-') + '</td></tr>' +
    '<tr><th>PICO의 처음 두 장(둘 다 바뀜)에서 “다른 것은?”</th><td>' + esc(l.picoPairDifferenceFirstAnswer || '-') + '</td></tr>' +
    '<tr><th>“파란빛 때문이라는 내 말이 맞을까?”</th><td>' + esc(l.picoPairJudgmentFirstAnswer || '-') + '</td></tr>' +
    learnTask(M, 'm1follow', '따라 하기 (시작 카드 지정)') + learnTask(M, 'm1solo', '혼자 해 보기 (연습, 판단하지 않음)') +
    '<tr><th>PICO가 도와준 것</th><td>' + (hp.length ? hp.map(function (x) { return esc(x.kind); }).join('<br>') : '없음') + '</td></tr>' +
    '<tr><th>처음 장비 만져 보기</th><td>실험 ' + M.freeExperiments.length + '회</td></tr>' +
    '<tr><th>엔진 시도</th><td>' + (M.engineTries.map(function (e) { return esc(e.light + '·' + e.temp) + (e.glow ? ' → 빛남' : ' → 안 빛남'); }).join(', ') || '-') + '</td></tr></table>';
  if (M.comparisons.length) h += '<h3>자유 실험 중 카드 비교</h3><table><tr><th>고른 두 카드</th><th>서로 다른 조건 수</th><th>아이의 답</th></tr>' + M.comparisons.map(function (c) {
    return '<tr><td>' + esc(c.cardA) + (c.glowA ? ' (빛남)' : ' (안 빛남)') + ' ↔ ' + esc(c.cardB) + (c.glowB ? ' (빛남)' : ' (안 빛남)') + '</td><td>' + c.conditionsDifferent + '</td><td>' + esc(c.answer) + '</td></tr>'; }).join('') + '</table>';
  return h;
}
function missionReport(run, mkey, title) {
  var M = run.log[mkey], st = status(M, mkey);
  var h = '<h2>' + title + '</h2>';
  if (!M.started) return h + '<p>아직 시작하지 않았습니다.</p>';
  h += '<table><tr><th>진행</th><td>' + (M.done ? '완료' : '진행 중') + '</td></tr>' +
    '<tr><th>하나만 바꾸기</th><td>' + stTag(st.oneChange) + ' <span class="small">힌트 없이 첫 시도에 연구 목적에 맞는 실험을 정한 과제 ' + st.independentDesigns + '개 (2개 이상이면 “혼자서 수행”). 조건을 하나만 바꿨는지가 아니라, 알아보려는 것에 맞는 조건을 바꿨는지를 봅니다.</span></td></tr>' +
    '<tr><th>판단 보류 (잠깐! 더 해 보자)</th><td>' + stTag(st.notYet) + ' <span class="small">증거가 모자란 과제에서 “실험을 더 해 보자”를 고른 뒤 목적에 맞는 실험까지 정하고, 증거가 충분한 과제에서는 PICO의 말에 동의한 경우 (모두 힌트 없이). 버튼을 고른 것만으로는 인정하지 않습니다.</span></td></tr>' +
    '<tr><th>적절한 실험 설계 횟수</th><td>' + st.appropriateDesigns + '회 (검증 과제 안에서)</td></tr>' +
    '<tr><th>자유 실험 횟수</th><td>' + M.freeExperiments.length + '회</td></tr>' +
    (M.picoClaimResponse ? '<tr><th>PICO의 첫 주장에 대한 답</th><td>' + esc(M.picoClaimResponse.answer) + '</td></tr>' : '') +
    (M.beliefAnswer ? '<tr><th>자유 실험 뒤 생각</th><td>' + esc(M.beliefAnswer.answer) + '</td></tr>' : '') +
    '<tr><th>엔진 시도</th><td>' + (M.engineTries.map(function (e) { return esc(e.light + '·' + e.temp) + (e.glow ? ' → 빛남' : ' → 안 빛남'); }).join(', ') || '-') + '</td></tr></table>';
  h += '<h3>검증 과제</h3><table><tr><th>과제</th><th>PICO의 말에 대한 첫 반응</th><th>시도 내용</th><th>받은 힌트</th></tr>';
  TASKS[mkey].forEach(function (t, i) {
    var r = M.tasks[t.id];
    if (!r) { h += '<tr><td>' + (i + 1) + '. ' + esc(t.label) + '</td><td colspan="3">아직 하지 않음</td></tr>'; return; }
    var att = t.type === 'S' ? '실험 설계 없음 (두 장이 이미 조건 하나만 다름)' :
      (r.attempts.map(function (a, k) {
        return (k + 1) + '번째 — 시작 카드: ' + esc(a.baseline) + ' / 새 실험: ' + esc(a.newExperiment) + ' / 바꾼 조건: ' + (a.conditionsChanged.join(', ') || '없음') +
          ' / 설계: ' + (a.valid ? '목적에 맞음' : '목적에 맞지 않음') + '<br>&nbsp;&nbsp;예측(설계와 별도): ' + (a.prediction == null ? '없음' : a.prediction + (a.predictionMatched ? ' — 결과와 같음' : ' — 결과와 다름'));
      }).join('<br>') || '시도 없음') + (r.demoShown ? '<br>PICO가 시범을 보임' : '');
    var hints = r.hints.length ? r.hints.map(function (x) { return x.level + '단계: ' + esc(x.kind); }).join('<br>') : '없음';
    h += '<tr><td>' + (i + 1) + '. ' + esc(t.label) + '<br><span class="small">' + esc(r.kind) + (r.done ? '' : ' · 진행 중') + '</span></td><td>' + esc(r.firstJudgment || '-') + '</td><td>' + att + '</td><td>' + hints + '</td></tr>';
  });
  h += '</table>';
  if (M.freeExperiments.length) h += '<h3>자유 실험 기록</h3><p class="small">' + M.freeExperiments.map(function (e, i) {
    return (i + 1) + ') ' + esc(e.light + '·' + e.temp) + (e.glow ? ' 빛남' : ' 안 빛남') + (e.changedFromPrevious != null ? ' [직전과 다른 조건 ' + e.changedFromPrevious + '개]' : ''); }).join(' · ') + '</p>';
  if (M.comparisons.length) h += '<h3>카드 비교 기록</h3><table><tr><th>고른 두 카드</th><th>서로 다른 조건 수</th><th>아이의 답</th></tr>' + M.comparisons.map(function (c) {
    return '<tr><td>' + esc(c.cardA) + (c.glowA ? ' (빛남)' : ' (안 빛남)') + ' ↔ ' + esc(c.cardB) + (c.glowB ? ' (빛남)' : ' (안 빛남)') + '</td><td>' + c.conditionsDifferent + '</td><td>' + esc(c.answer) + '</td></tr>'; }).join('') + '</table>';
  return h;
}
function showReport() {
  var run = S.run, P = run.log.prologue, E = run.log.ending;
  var h = '<div class="wrap"><h1>DISCOVERY LAB — 플레이 관찰 기록</h1>' +
    '<p class="small">이 화면은 아이가 실제로 한 행동만 적습니다. 점수나 등급이 아니며, 한 번의 플레이로 능력을 단정할 수 없습니다. 프롤로그와 미션 2는 난이도가 같다고 보장할 수 없으니 단순 비교는 조심해 주세요.</p>' +
    '<button class="pbtn" data-act="pdown">기록 내려받기 (JSON)</button><button class="pbtn warn" data-act="pwipe">기록 지우기</button><button class="pbtn gray" data-act="pclose">닫기</button>' +
    '<table><tr><th>시작</th><td>' + when(run.startedAt) + '</td></tr><tr><th>마지막 활동</th><td>' + when(run.lastAt) + '</td></tr>' +
    '<tr><th>엔딩 도달</th><td>' + (E.reached ? '예 (' + when(E.reachedAt) + ')' : '아니요') + '</td></tr>' +
    '<tr><th>이전 플레이</th><td>' + S.history.length + '회 (내려받기 파일에 포함)</td></tr></table>' +
    '<h2>프롤로그 (도움·정답 없이 받은 첫 답)</h2><table>' +
    '<tr><th>“문은 왜 열렸을까?”</th><td>' + esc(P.firstCauseAnswer ? P.firstCauseAnswer.text : '-') + '</td></tr>' +
    '<tr><th>다음에 해 보겠다고 정한 것</th><td>' + (P.nextExperiment ? '손잡이 ' + esc(P.nextExperiment.handle) + ' · 스위치 ' + esc(P.nextExperiment.switch) +
      ' <span class="small">(첫 번째 시도와 다른 조건 ' + P.nextExperiment.changedFromFirstTry + '개, 두 번째 시도와 다른 조건 ' + P.nextExperiment.changedFromSecondTry + '개)</span>' : '-') + '</td></tr></table>' +
    learnReport(run) +
    missionReport(run, 'm2', '미션 2 · 예비 에너지 광석 (원인: 조명) — 혼자 해 보는 단계, 힌트 없이 시작') +
    '<h2>현실 세계 실험</h2><p>' + (REAL.filter(function (r) { return E.realWorld[r[0]]; }).map(function (r) { return esc(r[1]) + ' — 해 봤어요 (' + when(E.realWorld[r[0]]) + ')'; }).join('<br>') || '“해 봤어요”를 누른 항목이 없습니다.') + '</p>' +
    '<p class="small">기록은 이 기기의 이 브라우저에만 저장됩니다. 다른 기기로 옮기려면 내려받기를 이용해 주세요.</p></div>';
  ov.innerHTML = h;
}
G.pdown = function () {
  try {
    var data = { exportedAt: now(), note: '관찰 기록입니다. 점수나 등급이 아닙니다.', current: S.run, previousRuns: S.history,
                 observedStatus: { m1: '학습 단계 (판단하지 않음)', m2: status(S.run.log.m2, 'm2') } };
    // file:// 로 열었을 때도 파일 이름이 지켜지도록 data: 주소를 쓴다
    var a = document.createElement('a'), d = new Date();
    a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2));
    a.download = 'discovery-lab-record-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { alert('내려받기에 실패했습니다.'); }
};
G.pwipe = function () {
  if (!confirm('이 기기에 저장된 플레이 기록을 모두 지울까요? 되돌릴 수 없습니다.')) return;
  try { localStorage.removeItem(KEY); } catch (e) {}
  S = { v: 1, run: newRun(), history: [], voice: S.voice };
  G.pclose(); steps.title();
};

/* ───────── 시작 ───────── */
window.DL = { art: ART_OK, ORES: ORES, TASKS: TASKS, evalDesign: evalDesign, status: status, state: function () { return S; } };
$('#snd').classList.toggle('off', !S.voice); $('#snd').textContent = S.voice ? '🔊' : '🔇';
loadArt(function () { mood('normal'); steps.title(); });
})();
