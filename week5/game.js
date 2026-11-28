(() => {
  'use strict';
  const D = Week5Data, E = Week5Engine, S = Week5Session;
  const $ = selector => document.querySelector(selector);
  const stage = $('#stage'), dialog = $('#dialog');
  const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const fast = new URLSearchParams(location.search).get('fast') === '1';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const act = (name, label, cls = '', attrs = '') => '<button type="button" class="' + cls + '" data-act="' + name + '" ' + attrs + '>' + label + '</button>';
  const ability = id => '<span class="ability"><i aria-hidden="true">' + D.abilities[id].icon + '</i>' + D.abilities[id].name + '</span>';
  const face = id => '<img class="face" src="assets/' + id + '.svg" alt="">';
  const names = ids => ids.map(id => D.monsters[id].name).join(' · ');
  const passed = open => open ? '문 열림' : '안 열림';
  const result = open => '<span class="result ' + (open ? 'open' : 'shut') + '">' + (open ? '◇ ' : '× ') + passed(open) + '</span>';
  const stampName = choice => choice === 'yes' ? '충분해요' : '부족해요';
  const stampBadge = choice => '<span class="seal ' + choice + '">' + (choice === 'yes' ? '✓ ' : '△ ') + stampName(choice) + '</span>';
  const time = t => t == null ? '—' : new Date(t).toLocaleTimeString('ko-KR');
  let run, stored = null, storageOK = true, hintText = '', gateSum, animation = null, timer;
  let lastFocus = null, audio;
  function read() {
    try {
      const raw = localStorage.getItem(S.KEY);
      if (raw === stored) return false;
      const s = raw && JSON.parse(raw);
      run = s && s.version === 1 && Array.isArray(s.logs) && s.logs.length && s.doors && s.order ? s : S.newRun();
      stored = raw; storageOK = true; return true;
    } catch { storageOK = false; return false; }
  }
  function save(replace = false) {
    try {
      const raw = JSON.stringify(run);
      localStorage.setItem(S.KEY, raw); stored = raw; storageOK = true;
      return true;
    } catch {
      storageOK = false;
      if (replace) { try { localStorage.removeItem(S.KEY); stored = null; } catch {} }
      return false;
    }
  }
  read();
  if (!run) { run = S.newRun(); if (storageOK) save(); }
  function sound(kind) {
    if (!run.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio ||= new AC();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      const notes = kind === 'win' ? [[523,0,.12],[659,.12,.12],[784,.24,.12],[1047,.36,.65]]
        : kind === 'error' ? [[330,0,.09],[262,.10,.16]] : kind === 'gate' ? [[392,0,.09],[523,.09,.14]] : [[550,0,.06]];
      for (const [freq, delay, length] of notes) {
        const o = audio.createOscillator(), g = audio.createGain(), st = audio.currentTime + delay;
        o.type = 'triangle'; o.frequency.value = freq; g.gain.setValueAtTime(.001,st);
        g.gain.exponentialRampToValueAtTime(.14,st+.012); g.gain.exponentialRampToValueAtTime(.001,st+length);
        o.connect(g); g.connect(audio.destination); o.start(st); o.stop(st+length+.01);
      }
    } catch {}
  }
  function modal(title, contents, wide = false) {
    if (!dialog.open) lastFocus = document.activeElement;
    dialog.className = wide ? 'wide' : '';
    dialog.innerHTML = '<header><h2 id="dialog-title">' + title + '</h2>' + act('close','×','x','aria-label="닫기"') + '</header>' + contents;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    (dialog.querySelector('input') || dialog.querySelector('[data-act=ability]') || dialog.querySelector('button')).focus();
  }
  function close() {
    if (dialog.open) dialog.close();
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  }
  function hearts(log) {
    return '<span class="hearts" role="img" aria-label="남은 생명 ' + log.lives + '개">' +
      '<span>♥</span>'.repeat(log.lives) + '<span class="used">♡</span>'.repeat(S.LIVES-log.lives) + '</span>';
  }
  function hero(m, log) {
    const won = log.phase === 'success' || (m.id === 4 && S.review(log).stage === 'done');
    const visiting = animation && animation.rows[animation.index];
    const opened = visiting ? visiting.open : won;
    const picture = '<img class="gate" src="assets/gate.svg' + (opened ? '#open' : '') + '" alt="수수께끼 문">' +
      (visiting ? '<div class="visitor ' + (visiting.open ? 'passed' : 'puzzled') + '">' + face(visiting.monster) + result(visiting.open) + '</div>' : '');
    return '<section class="hero mission-' + m.id + '"><div class="hero-art">' + picture + '</div><div class="hero-copy">' +
      '<div class="eyebrow"><span class="orbit" aria-hidden="true"></span>몬스터 원정대 <span>미션 ' + m.id + ' / 4</span></div>' +
      '<h1 tabindex="-1">' + m.name + '</h1><p>' + m.instruction + '</p></div>' + hearts(log) + '</section>' +
      '<aside class="premise"><b><span aria-hidden="true">◇</span> 문의 규칙</b><span>이 문을 여는 건 <strong>딱 한 가지 능력</strong>이에요. 그 능력이 있는 몬스터는 누구든 문을 열어요. <small>게임 속 규칙이에요.</small></span></aside>';
  }
  function card(id, action, attrs = '', extra = '', label = '') {
    const monster = D.monsters[id];
    const content = face(id) + '<b>' + monster.name + '</b><span class="badges">' + monster.abilities.map(ability).join('') + '</span>' + extra;
    if (!action) return '<div class="card fixed">' + content + '</div>';
    return act(action, content, 'card', 'data-id="' + id + '" ' + attrs + (label ? ' aria-label="' + esc(label) + '"' : ''));
  }
  function records(rows, highlight = -1) {
    return '<div class="table-wrap"><table class="records"><caption class="sr">원정 기록</caption><thead><tr><th>날짜</th><th>몬스터</th><th>능력</th><th>결과</th></tr></thead><tbody>' +
      (rows.length ? rows.map((r,i) => '<tr' + (i === highlight ? ' class="look"' : '') + '><td>' + (r.day ? r.day + '일째' : '어제') + '</td><td>' +
        D.monsters[r.monster].name + '</td><td>' + D.monsters[r.monster].abilities.map(id => D.abilities[id].name).join(' · ') + '</td><td>' + result(r.open) + '</td></tr>').join('')
      : '<tr><td colspan="4" class="empty">원정 결과가 여기에 쌓여요.</td></tr>') + '</tbody></table></div>';
  }
  function ledger(m, log) {
    let rows = S.recordsFor(log);
    if (animation) rows = rows.slice(0, rows.length - animation.rows.length + animation.index + 1);
    return '<aside class="journal panel"><div class="panel-head"><h2>원정 기록</h2><span class="count">' + rows.length + '건</span></div>' +
      records(rows, log.highlight) + '<div class="memo"><h3>능력 메모</h3><p>누르면 줄을 긋고, 다시 누르면 지워요.</p><div class="memo-chips">' +
      m.abilities.map(id => act('memo', ability(id), 'chip', 'data-id="' + id + '" aria-pressed="' + log.memo.includes(id) + '"')).join('') +
      '</div></div></aside>';
  }
  function helper(log) {
    if (log.endedAt) return '';
    return '<div class="help">' + act('hint','💡 힌트','quiet') + (hintText ? '<p role="status">' + esc(hintText) + '</p>' : '') + '</div>';
  }
  function refill(log) { return log.lives ? '' : act('refill','♥ 생명 다시 채우기','main gold'); }
  function guessButton(log) {
    const locked = log.locked && E.unvisited(S.mission(run),log.records).length > 0;
    return act('guess','알아냈어요<small>' + (locked ? '원정 먼저' : '틀리면 ♥−1') + '</small>', 'main guess', (!log.lives || locked ? 'disabled ' : '') + 'aria-label="문을 여는 능력을 알아냈어요"');
  }
  function expedition(m, log) {
    const left = E.unvisited(m,log.records), planning = log.phase === 'plan', day = log.expeditions.length + (planning ? 1 : 0);
    let actions;
    if (animation) actions = '<div class="actions"><strong role="status">원정대가 문을 확인하고 있어요.</strong>' + act('skip','결과 바로 보기','quiet') + '</div>';
    else if (log.phase === 'success') actions = '<div class="success"><b>문을 열었어요! ' + ability(log.found) + '</b><p>' + day + '일 만에 알아냈어요.</p>' + act('next','다음 미션','main') + '</div>';
    else if (!planning) actions = '<div class="decide"><h3>어떻게 할까요?</h3><div class="actions">' + guessButton(log) +
      act('again','한 번 더 원정 보내기','main secondary',left.length ? '' : 'disabled') + refill(log) + '</div></div>';
    else actions = '<div class="command"><div class="panel-head"><h3>원정 명령</h3><span>' + day + '일째</span></div><div class="slots">' +
      Array.from({ length: m.slots }, (_,i) => act('slot', log.plan[i] ? '<b>' + D.monsters[log.plan[i]].name + '</b> ×' : '<span>＋</span> 빈칸',
        'slot', 'data-index="' + i + '" ' + (log.plan[i] ? 'aria-label="' + D.monsters[log.plan[i]].name + ' 빼기"' : 'disabled'))).join('') +
      '</div><div class="actions">' + act('depart','원정 출발! <small>' + day + '일째</small>','main gold',log.plan.length ? '' : 'disabled') + guessButton(log) + refill(log) + '</div></div>';
    const cards = m.monsters.map(id => {
      const row = log.records.find(r => r.monster === id), chosen = log.plan.includes(id);
      const badge = row ? result(row.open) : chosen ? '<span class="selected-mark">✓ 명령 ' + (log.plan.indexOf(id)+1) + '</span>' : '';
      const visibleRow = !animation || !animation.rows.some((r,i) => r.monster === id && i > animation.index);
      return card(id, planning ? 'monster' : null, 'aria-pressed="' + chosen + '"' + (row ? ' aria-disabled="true"' : ''), visibleRow ? badge : '');
    }).join('');
    return '<div class="columns"><div class="work panel"><div class="panel-head"><h2>원정대</h2>' + (planning ? '<span>보낼 몬스터를 골라요</span>' : '') + '</div>' +
      '<div class="cards ' + (m.monsters.length === 3 ? 'babies' : '') + '">' + cards + '</div>' +
      (log.notice ? '<p class="notice" role="status">' + esc(log.notice) + '</p>' : '') + actions + helper(log) + '</div>' + ledger(m,log) + '</div>';
  }
  function reviewPanel(m, log) {
    const item = S.review(log), plan = S.planFor(item);
    const captain = '<div class="captain"><img src="../week4/assets/' + plan.author + '.svg" alt=""><div><small>' + D.authors[plan.author] + ' 대장의 계획</small><p>“' + plan.quote + '”</p></div></div>';
    let controls;
    if (item.stage === 'stamp') {
      controls = '<h3>이 계획이면 충분할까요?</h3><div class="actions stamps">' +
        act('stamp','<b>✓ 충분해요</b><small>어떤 결과든 알 수 있어요</small>','stamp yes','data-id="yes" ' + (!log.lives ? 'disabled' : '')) +
        act('stamp','<b>△ 부족해요</b><small>아직 모를 수도 있어요</small>','stamp no','data-id="no" ' + (!log.lives ? 'disabled' : '')) + refill(log) + '</div>';
      if (log.hints.length >= 2) {
        const last = item.imagined.at(-1);
        controls += '<div class="imagine"><h3>상상 원정</h3><div class="memo-chips">' + m.abilities.map(id => act('imagine',ability(id),'chip','data-id="' + id + '" aria-pressed="' + (last?.ability === id) + '"')).join('') +
          '</div>' + (last ? '<p>만약 ' + D.abilities[last.ability].name + '이라면</p><ul>' + plan.monsters.map((id,i) => '<li>' + D.monsters[id].name + ' · ' + passed(last.pattern[i]) + '</li>').join('') + '</ul>' : '') + '</div>';
      }
    } else if (item.stage === 'repair') {
      controls = '<div class="repair-area"><p>이 결과로는 아직 몰라요.</p><h3>한 마리를 더 보낸다면 누구?</h3><div class="cards repair-cards">' +
        E.unvisited(m,item.records).map(id => card(id,'repair')).join('') + '</div></div>';
    } else {
      const answer = E.candidates(m,item.records)[0], choice = item.stamps.at(-1).choice;
      controls = '<div class="success">' + stampBadge(choice) + '<h3>이 결과로 알 수 있어요. ' + ability(answer) + '!</h3><p>' +
        D.authors[plan.author] + ' 대장　“' + (choice === 'yes' ? '내 계획을 살펴봐 줘서 고마워!' : '그렇구나, 이렇게 한 마리 더 보내면 되겠어!') + '”</p>' +
        act('next',log.reviews.length < D.plans.length ? '다음 계획' : '원정 일지 보기','main') + '</div>';
    }
    if (animation) controls = '<div class="actions"><strong role="status">시연 원정 중이에요.</strong>' + act('skip','결과 바로 보기','quiet') + '</div>';
    return '<div class="columns"><section class="work panel"><div class="panel-head"><h2>대장의 작전</h2><span>계획 ' + log.reviews.length + ' / 5</span></div>' +
      captain + '<div class="cards plan-cards">' + plan.monsters.map(id => card(id,null)).join('') + '</div>' +
      (log.notice ? '<p class="notice" role="status">' + esc(log.notice) + '</p>' : '') + '<div class="review-controls">' + controls + '</div>' + helper(log) + '</section>' + ledger(m,log) + '</div>';
  }
  function finale() {
    return '<section class="hero final"><div class="hero-art"><img class="gate" src="assets/gate.svg#open" alt="열린 수수께끼 문"></div><div class="hero-copy"><div class="eyebrow">몬스터 원정대</div><h1 tabindex="-1">원정 일지</h1><p>네 미션을 마쳤어요.</p></div></section><section class="panel archive"><h2>우리가 열어 본 문</h2><ul>' +
      run.logs.slice(0,3).map(l => '<li><b>' + D.missions[l.id-1].name + '</b>' + ability(l.found) + '<span>' + l.conclusionDay + '일 만에 발견</span></li>').join('') +
      '</ul><h2>작전 검토관의 도장</h2><div class="final-stamps">' + run.logs[3].reviews.map((r,i) => '<div>계획 ' + (i+1) + ' · ' + D.authors[S.planFor(r).author] + stampBadge(r.stamps.at(-1).choice) + '</div>').join('') + '</div>' + act('replay','↺ 처음부터','main') + '</section>';
  }
  function draw(focus = false) {
    const log = S.current(run), m = S.mission(run);
    const snd = $('[data-act="sound"]'); snd.textContent = run.sound ? '🔊' : '🔇'; snd.setAttribute('aria-pressed',String(run.sound));
    snd.setAttribute('aria-label',run.sound ? '효과음 끄기' : '효과음 켜기');
    stage.innerHTML = run.endedAt ? finale() : hero(m,log) + (m.id === 4 ? reviewPanel(m,log) : expedition(m,log));
    if (focus) stage.querySelector('h1')?.focus();
  }
  function askAbility() {
    const log = S.current(run);
    modal('어떤 능력이 문을 열까요?', (log.guess.quickRetry ? '<div class="flash reminder">원정 기록을 다시 살펴봐요.' + records(log.records, log.highlight) + '</div>' : '') +
      '<div class="choices">' + S.mission(run).abilities.map(id => act('ability',ability(id),'chip','data-id="' + id + '"')).join('') + '</div>');
    if (log.guess.quickRetry) $('.journal .table-wrap')?.classList.add('flash');
  }
  function parentGate() {
    const a = 2 + Math.floor(Math.random()*8), b = 2 + Math.floor(Math.random()*8); gateSum = a+b;
    modal('보호자 확인','<form id="math"><label for="answer">' + a + ' + ' + b + ' = </label><input id="answer" type="text" inputmode="numeric" autocomplete="off" maxlength="3" required>' +
      '<button class="main" type="submit" data-act="unlock">확인</button><p role="status" id="gate-note"></p></form>');
  }
  const yesNo = value => value ? '예' : '아니요';
  const outcomes = { success:'원정 성공', insufficient:'증거 부족', conflict:'기록과 안 맞음' };
  const list = (title, items) => items.length ? '<h4>' + title + '</h4><ul>' + items.map(t => '<li>' + t + '</li>').join('') + '</ul>' : '';
  function parentLog(log) {
    const m = D.missions[log.id-1];
    const trips = log.expeditions.map(e => e.day + '일째 · ' + names(e.monsters) + ' · ' + (e.full ? '모든 칸 사용' : '일부 칸 사용') +
      ' · 후보 ' + e.before + '→' + e.after + ' · 설계상 충분 ' + yesNo(e.decisiveByDesign) + ' · 결과로 확정 ' + yesNo(e.resolvedByOutcome) +
      (e.noInformationMonsters.length ? ' · 이미 제외된 능력만 가진 몬스터 ' + names(e.noInformationMonsters) : '') +
      (e.decision ? ' · ' + (e.decision.choice === 'guess' ? '알아냈어요' : '한 번 더 원정') + '까지 ' + (e.decision.elapsedMs/1000).toFixed(1) + '초' : ''));
    const submissions = log.submissions.map(e => time(e.at) + ' · ' + D.abilities[e.ability].name + ' · ' + outcomes[e.outcome] +
      ' · 후보 ' + e.count + '개' + (e.quickRetry ? ' · 3초 이내 다시 제출' : ''));
    const reviews = log.reviews.map(r => {
      const p = S.planFor(r);
      return '<h4>계획 ' + r.id + ' · ' + D.authors[p.author] + '</h4><p>' + names(p.monsters) + '</p>' +
        list('도장',r.stamps.map((e,i) => (i+1) + '차 ' + stampName(e.choice) + ' · ' + (e.correct ? '정답' : '오답') + ' · ' + (e.elapsedMs/1000).toFixed(1) + '초')) +
        list('추가 원정', r.repairs.map(e => D.monsters[e.monster].name + ' · ' + passed(e.open) + ' · 구별되는 선택 ' + yesNo(e.sufficient))) +
        list('상상한 능력',r.imagined.map(e => D.abilities[e.ability].name + ' · ' + time(e.at)));
    }).join('');
    return '<details class="log"><summary>미션 ' + m.id + ' · ' + m.name + (log.endedAt ? ' · 완료' : ' · 진행 중') + '</summary>' +
      (m.id < 4 ? '<p>원정 ' + log.expeditions.length + '일 · 답이 정해진 날 ' + (log.resolvedDay ?? '—') + ' · 결론을 낸 날 ' + (log.conclusionDay ?? '—') +
      '<br>확정 후 추가 원정 선택 ' + log.extraAfterSolved + '회 · 열린 문 없이 성공 ' + yesNo(log.noPassSuccess) + ' · 성공한 능력의 몬스터를 직접 보냄 ' + yesNo(log.sentWithAnswer) + '</p>' : '') +
      list('원정', trips) + list('제출', submissions) + reviews + '<p>생명 차감 ' + log.livesLost + '회 · 충전 ' + log.recharges + '회</p>' +
      list('힌트',log.hints.map(h => h.level + '단계 · ' + time(h.at))) + list('능력 메모',log.memoLog.map(e => time(e.at) + ' · ' + D.abilities[e.ability].name +
        ' · ' + (e.crossed ? '줄 긋기' : '풀기') + ' · 당시 기록과 일치 ' + yesNo(e.agreesWithEvidence))) + '</details>';
  }
  function parentReport(message = '') {
    const s = S.summary(run);
    const metrics = [['힌트 없이 완료한 미션',s.withoutHints+'/4'],['첫 제출에 성공한 원정 미션',s.firstSubmissionSuccess+'/3'],
      ['첫 판단이 정확했고 완료한 미션',s.firstCorrectCompleted+'/4'],['답이 정해진 뒤 한 번 더 원정 선택',s.extraAfterSolved+'회'],
      ['열린 문 없이 결론을 내린 미션',yesNo(s.noPassSuccess)],['충분한 계획의 첫 도장 정답',s.firstStamps.yes.correct+'/2'],
      ['부족한 계획의 첫 도장 정답',s.firstStamps.no.correct+'/3']];
    modal('5주차 보호자 기록','<div class="parent-body">' + (message ? '<p role="status">'+esc(message)+'</p>' : '') +
      (storageOK ? '' : '<p class="notice">이 브라우저에 기록을 저장할 수 없어요. 현재 기록은 내려받을 수 있어요.</p>') +
      '<p>이 기기의 가장 최근 플레이를 보여 줍니다.</p><div class="actions">' + act('download','기록 내려받기 (JSON)','main') + act('delete','5주차 기록 지우기','quiet') +
      '</div><table class="metrics"><tbody>' + metrics.map(([a,b]) => '<tr><th>' + a + '</th><td>' + b + '</td></tr>').join('') + '</tbody></table>' + run.logs.map(parentLog).join('') + '</div>',true);
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(S.exportRun(run),null,2)], {type:'application/json'}));
    const a = document.createElement('a'); a.href = url; a.download = 'discovery-lab-week5-record-' + new Date().toISOString().slice(0,10) + '.json';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  function stopAnimation() { clearTimeout(timer); animation = null; }
  function finishAnimation() {
    if (!animation) return;
    const event = animation.event;
    stopAnimation();
    function finish() {
      if (sync()) return;
      if (event && S.current(run).expeditions.includes(event) && !event.decision) { event.shownAt = Date.now(); save(); }
      draw();
    }
    if (storageOK && navigator.locks) navigator.locks.request(S.KEY, finish);
    else finish();
  }
  function animate(rows, event) {
    if (!rows.length || reduced() || fast) return;
    animation = { rows, event, index:0 };
    function step() {
      if (!animation) return;
      if (animation.index + 1 >= rows.length) { finishAnimation(); return; }
      animation.index++; sound('gate'); draw(); timer = setTimeout(step,600);
    }
    timer = setTimeout(step,600);
  }
  function sync() {
    if (!read()) return false;
    stopAnimation(); close(); hintText = ''; draw();
    if (S.current(run).guess) askAbility();
    return true;
  }
  function handle(button) {
    const action = button.dataset.act, id = button.dataset.id, log = S.current(run);
    if (button.disabled || (animation && !['skip','sound','replay','parent','close','unlock','download','delete','confirm-delete','confirm-replay','back-parent'].includes(action))) return;
    switch (action) {
      case 'close': if (log.guess) { log.guess = null; save(); } close(); return;
      case 'parent': parentGate(); return;
      case 'unlock':
        if ($('#answer').value.trim() === String(gateSum)) parentReport();
        else { $('#gate-note').textContent = '덧셈 답을 다시 확인해 주세요.'; $('#answer').select(); }
        return;
      case 'download': download(); return;
      case 'back-parent': parentReport(); return;
      case 'delete':
        modal('5주차 기록을 지울까요?','<p>이 기기의 5주차 원정 일지가 지워져요.</p><div class="actions">' +
          act('back-parent','취소','quiet') + act('confirm-delete','기록 지우기','main') + '</div>'); return;
      case 'confirm-delete': {
        stopAnimation(); let message = '5주차 기록을 지웠어요.';
        try { localStorage.removeItem(S.KEY); stored = null; } catch { storageOK = false; message = '이 창의 기록을 지웠어요. 브라우저의 저장 기록을 확인할 수 없어요.'; }
        run = S.newRun(); hintText = ''; draw(); parentReport(message); return;
      }
      case 'replay':
        modal('처음부터 다시 할까요?','<p>새 원정에서는 문을 여는 능력이 달라져요. 이전 플레이 기록은 지워져요.</p><div class="actions">' +
          act('close','취소','quiet') + act('confirm-replay','새 원정 시작','main') + '</div>'); return;
      case 'confirm-replay': {
        const previous = run;
        run = S.newRun(previous);
        if (!save(true) && stored !== null) {
          run = previous;
          modal('기록을 바꿀 수 없어요','<p>브라우저에서 저장을 허용한 뒤 다시 시작해 주세요.</p>');
          return;
        }
        stopAnimation(); hintText = ''; close(); draw(true); return;
      }
      case 'sound': run.sound = !run.sound; break;
      case 'monster': S.select(run,id); break;
      case 'slot': S.select(run,log.plan[Number(button.dataset.index)]); break;
      case 'memo': S.memo(run,id); break;
      case 'hint': { const h = S.hint(run); if (h) hintText = h.text; break; }
      case 'depart': {
        const event = S.depart(run); if (!event) return;
        hintText = ''; animate(event.rows,event); sound('gate'); break;
      }
      case 'skip': finishAnimation(); return;
      case 'again': S.another(run); hintText = ''; break;
      case 'guess': if (S.openGuess(run)) { save(); askAbility(); } return;
      case 'ability': {
        const event = S.submit(run,id); close(); if (!event) return;
        hintText = ''; sound(event.outcome === 'success' ? 'win' : 'error'); break;
      }
      case 'refill': S.refill(run); break;
      case 'imagine': S.imagine(run,id); break;
      case 'stamp': {
        const event = S.stamp(run,id); if (!event) return;
        hintText = ''; sound(event.correct ? 'win' : 'error'); if (event.correct) animate(S.review(log).records); break;
      }
      case 'repair': {
        const e = S.repair(run,id); if (!e) return;
        animate(S.review(log).records.slice(-1)); sound(e.after === 1 ? 'win' : 'gate'); break;
      }
      case 'next': S.next(run); hintText = ''; save(); draw(true); return;
      default: return;
    }
    if (['monster','slot','memo','hint','sound','again','refill','imagine'].includes(action)) sound('pick');
    save(); draw();
    if (button.matches(':focus-visible') && !dialog.open) stage.querySelector('[data-act="'+action+'"]' + (id ? '[data-id="'+id+'"]' : ''))?.focus({ preventScroll:true });
  }
  function dispatch(button) {
    const work = () => { if (!sync() && button.isConnected) handle(button); };
    if (storageOK && navigator.locks) navigator.locks.request(S.KEY, work);
    else work();
  }
  document.addEventListener('click', e => {
    const button = e.target.closest('button[data-act]'); if (!button || button.type === 'submit') return;
    dispatch(button);
  });
  document.addEventListener('submit', e => { if (e.target.id === 'math') { e.preventDefault(); dispatch(e.target.querySelector('[data-act=unlock]')); } });
  dialog.addEventListener('cancel', e => { e.preventDefault(); dispatch(dialog.querySelector('[data-act=close]')); });
  window.addEventListener('storage', e => { if (e.key === S.KEY || e.key === null) sync(); });
  draw();
  if (S.current(run).guess) askAbility();
})();
