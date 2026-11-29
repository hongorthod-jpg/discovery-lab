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
  const stampName = choice => choice === 'yes' ? '알 수 있어요' : '알 수 없어요';
  const stampBadge = choice => '<span class="seal ' + choice + '">' + (choice === 'yes' ? '✓ ' : '△ ') + stampName(choice) + '</span>';
  const time = t => t == null ? '—' : new Date(t).toLocaleString('ko-KR');
  const seconds = ms => (ms / 1000).toFixed(1) + '초';
  const namesOf = ids => ids.map(id => D.abilities[id].name).join(' · ');
  const idAttr = id => 'data-id="' + id + '"';
  const press = value => 'aria-pressed="' + value + '"';
  let state, run, stored = null, storageOK = true, gateSum, animation = null, timer;
  let lastFocus = null, audio, parentView = 'latest';
  function read() {
    try {
      const raw = localStorage.getItem(S.KEY);
      if (raw === stored) return false;
      const data = raw && JSON.parse(raw);
      state = data?.version === 2 && data.latest?.logs?.length ? data : S.newState();
      run = state.latest; stored = raw; storageOK = true;
      return true;
    } catch { storageOK = false; return false; }
  }
  function save() {
    try {
      const raw = JSON.stringify(state);
      localStorage.setItem(S.KEY, raw); stored = raw; storageOK = true;
    } catch { storageOK = false; }
  }
  read();
  if (!state) { state = S.newState(); run = state.latest; if (storageOK) save(); }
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
  function parentGate() {
    const a = 2 + Math.floor(Math.random()*8), b = 2 + Math.floor(Math.random()*8); gateSum = a+b;
    modal('보호자 확인','<form id="math"><label for="answer">' + a + ' + ' + b + ' = </label><input id="answer" type="text" inputmode="numeric" autocomplete="off" maxlength="3" required>' +
      '<button class="main" type="submit" data-act="unlock">확인</button><p role="status" id="gate-note"></p></form>');
  }
  function hero(m, e) {
    const last = e.records.at(-1);
    const atGate = last && (animation || e.phase === 'decision' || (e.phase === 'success' && last.source === 'demo'));
    const pads = '<div class="footpads" aria-hidden="true">' + [0,1].map(i =>
      '<div class="footpad">' + (atGate ? face(last.team[i]) : '') + '</div>').join('') + '</div>';
    return '<section class="hero mission-' + m.id + '"><div class="hero-art"><img class="gate" src="assets/gate.svg' +
      (atGate && last.open ? '#open' : '') + '" alt="발판 두 개가 있는 동굴 입구">' + pads + '</div><div class="hero-copy">' +
      '<div class="eyebrow"><span class="orbit" aria-hidden="true"></span>몬스터 탐험대 · 비밀의 동굴</div>' +
      '<h1 tabindex="-1">' + m.name + '</h1><p>' + m.instruction + '</p></div></section>' +
      '<aside class="premise"><b><span aria-hidden="true">◇</span> 동굴의 규칙</b><div>몬스터 <strong>두 마리가 한 팀</strong>으로 가요. 동굴을 여는 능력은 <strong>딱 한 가지</strong>예요.<br>팀에 그 능력을 가진 몬스터가 한 마리라도 있으면 열려요. <small>(게임 속 규칙이에요)</small></div></aside>';
  }
  function card(id, interactive = false, chosen = false) {
    const monster = D.monsters[id];
    const content = face(id) + '<b>' + monster.name + '</b><span class="badges">' + monster.abilities.map(ability).join('') + '</span>' +
      (chosen ? '<span class="selected-mark" aria-hidden="true">✓</span>' : '');
    return interactive ? act('monster', content, 'card', idAttr(id) + ' ' + press(chosen)) : '<div class="card fixed">' + content + '</div>';
  }
  function records(rows, highlight = -1) {
    const table = rows.map((r, i) => '<tr' + (i === highlight ? ' class="look"' : '') + '><td>' +
      (r.source === 'prior' ? '지난 원정' : r.source === 'demo' ? '시연' : r.round + '회') + '</td><td>' +
      r.team.map(id => '<span class="team-name">' + D.monsters[id].name + '</span>').join(' + ') + '</td><td class="row-abilities">' +
      E.teamAbilities(r.team).map(ability).join(' ') + '</td><td>' + result(r.open) + '</td></tr>').join('');
    return '<div class="table-wrap"><table class="records"><caption class="sr">원정 기록</caption><thead><tr><th>회차</th><th>팀</th><th>팀이 가진 능력</th><th>결과</th></tr></thead><tbody>' +
      (table || '<tr><td colspan="4" class="empty">두 마리가 다녀오면 팀의 결과가 여기에 남아요.</td></tr>') + '</tbody></table></div>';
  }
  function ledger(m, e) {
    return '<aside class="journal panel"><div class="panel-head"><h2>원정 기록</h2><span>' + e.records.length + '건</span></div>' +
      records(e.records, e.highlight) + '<div class="memo"><h3>능력 메모</h3><p>누르면 줄을 긋고, 다시 누르면 풀어요.</p><div class="memo-chips">' +
      m.abilities.map(id => act('memo', ability(id), 'chip', idAttr(id) + ' ' + press(e.memo.includes(id)) + (e.phase === 'success' ? ' disabled' : ''))).join('') + '</div></div></aside>';
  }
  function helper(m, log, e) {
    if (m.id === 6 || e.phase === 'success') return '';
    const h = log.hints.at(-1), max = ['journal','review'].includes(m.kind) ? 2 : 3;
    return '<div class="help">' + act('hint', '💡 힌트', 'quiet', log.hints.length >= max ? 'disabled' : '') +
      (h && h.entryId === e.id && h.round === e.records.length ? '<p role="status">' + esc(h.text) + '</p>' : '') + '</div>';
  }
  const notice = e => e.notice ? '<p class="notice" role="status">' + esc(e.notice) + '</p>' : '';
  const refill = log => log.lives ? '' : act('refill', '♥ 생명 다시 채우기', 'main gold');
  const guessButton = (log, e, title) => act('guess', (title || '🔑 필요한 능력을 알아냈어요') + '<small>' +
    (e.locked ? '원정 먼저' : '틀리면 ♥−1') + '</small>', 'main guess', log.lives && !e.locked ? '' : 'disabled');
  function nextButton(m, log) {
    let text = '다음 미션';
    if (log.entries.length < S.sessionOrder(m, run).length) text = ({journal:'다음 일지', case:'다음 동굴', review:'다음 제안'})[m.kind];
    if (m.id === 6) text = '원정 일지 보기';
    return act('next', text, 'main');
  }
  function unionChips(team) {
    return '<div class="team-union"><b>이번 팀이 가진 능력</b><div class="badges">' + E.teamAbilities(team).map(ability).join('') + '</div></div>';
  }
  function progressNotice() {
    return '<div class="actions transit" role="status"><b>두 마리가 함께 발판을 밟아요.</b>' + act('skip','결과 바로 보기','quiet') + '</div>';
  }
  function expedition(m, log, e) {
    const planning = e.phase === 'team', chosen = e.selected, available = E.unvisited(m, e.records);
    const cards = m.monsters.map(id => card(id, planning, chosen.includes(id))).join('');
    let controls;
    if (animation) controls = progressNotice();
    else if (e.phase === 'success') controls = '<div class="success"><b>문을 여는 능력을 알아냈어요! ' + ability(e.found) +
      '</b><p>원정 ' + e.expeditions.length + '회의 기록으로 찾았어요.</p>' + nextButton(m, log) + '</div>';
    else if (e.phase === 'decision') {
      const last = e.records.at(-1);
      controls = '<div class="decide"><p class="outcome">' + names(last.team) + ' ' + result(last.open) + '</p><h3>어떻게 할까요?</h3>' +
        '<div class="actions">' + guessButton(log, e, '🔑 알아냈어요') + act('again', '한 번 더 원정', 'main secondary', available.length ? '' : 'disabled') + refill(log) + '</div></div>';
    } else {
      const full = chosen.length === 2, visited = full && E.visited(e.records, chosen);
      controls = '<div class="team-select"><h3>원정대 (' + chosen.length + '/2)</h3>' +
        (chosen.length ? '<p class="team-picked">' + names(chosen) + '</p>' : '<p class="team-picked">함께 갈 몬스터 두 마리를 골라요.</p>') +
        (full ? unionChips(chosen) : '') + '<div class="actions">' + act('depart','두 마리 출발!<small>생명은 그대로</small>', 'main gold', full && !visited ? '' : 'disabled') +
        guessButton(log, e) + refill(log) + '</div></div>';
    }
    return '<div class="columns"><section class="work panel"><div class="panel-head"><h2>함께 갈 몬스터</h2>' +
      (m.kind === 'case' ? '<span>동굴 ' + log.entries.length + ' / 2</span>' : '') + '</div><div class="cards ' +
      (m.id === 1 ? 'babies' : '') + '">' + cards + '</div>' + controls + notice(e) + helper(m, log, e) + '</section>' + ledger(m, e) + '</div>';
  }
  function captain(author, quote) {
    return '<div class="captain"><img src="../week4/assets/' + author + '.svg" alt=""><div><b>' + D.authors[author] + ' 대장</b>' +
      (quote ? '<p>“' + esc(quote) + '”</p>' : '') + '</div></div>';
  }
  function journalPanel(m, log, e) {
    const book = S.journal(e.id), row = e.records.at(-1);
    const task = e.phase === 'success' ? '<div class="success"><h3>' + ability(e.found) + ' 능력이었어요.</h3><p>' +
      D.authors[book.author] + ' 대장　“그렇구나, 그때 이미 알 수 있었네!”</p>' + nextButton(m, log) + '</div>' :
      '<div class="review-controls"><h3>지금 알 수 있을까?</h3><div class="actions">' +
      act('unknown', '아직 몰라요<small>다음 기록 →</small>', 'main secondary', log.lives ? '' : 'disabled') +
      guessButton(log, e, '알아냈어요') + refill(log) + '</div></div>';
    return '<div class="columns reading">' + ledger(m, e) + '<section class="work panel"><div class="panel-head"><h2>대장의 일지</h2>' +
      '<span>일지 ' + log.entries.length + ' / 4</span></div>' + captain(book.author, row.quote) + task + notice(e) + helper(m, log, e) + '</section></div>';
  }
  function reviewPanel(m, log, e) {
    const p = S.proposal(e.id);
    let controls;
    if (animation) controls = progressNotice();
    else if (e.phase === 'success') {
      const decisive = e.stamps.at(-1).expected === 'yes', remaining = E.candidates(m, e.records), row = e.records.at(-1);
      const conclusion = decisive ? '이 결과로 알 수 있어요. ' + ability(remaining[0]) + '!' :
        (row.open ? '열렸지만 ' : '안 열렸지만 ') + remaining.map(id => D.abilities[id].name).join('인지 ') + '인지 아직 몰라요.';
      controls = '<div class="success">' + stampBadge(e.stamps.at(-1).choice) + '<h3>' + conclusion + '</h3><p>' + D.authors[p.author] + ' 대장　“' +
        (decisive ? '내 계획을 살펴봐 줘서 고마워!' : '그렇구나, 둘 다 가진 팀은 늘 열리네!') + '”</p>' + nextButton(m, log) + '</div>';
    } else if (e.phase === 'prediction') controls = act('show-prediction', '출발 전에 예측해 봐요', 'main');
    else controls = '<h3>이 팀을 보내면 답을 알 수 있을까요?</h3><div class="actions stamps">' +
      act('stamp','<b>✓ 알 수 있어요</b><small>열려도 안 열려도 알 수 있어요</small>', 'stamp yes', idAttr('yes') + (log.lives ? '' : ' disabled')) +
      act('stamp','<b>△ 알 수 없어요</b><small>결과에 따라 아직 모를 수 있어요</small>', 'stamp no', idAttr('no') + (log.lives ? '' : ' disabled')) + refill(log) + '</div>';
    return '<div class="columns"><section class="work panel"><div class="panel-head"><h2>다음 팀 제안</h2><span>제안 ' + log.entries.length +
      ' / 4</span></div>' + captain(p.author, p.quote) + '<div class="cards plan-cards">' + p.team.map(id => card(id)).join('') +
      '</div>' + unionChips(p.team) + '<div class="review-controls">' + controls + '</div>' + notice(e) + helper(m, log, e) + '</section>' + ledger(m, e) + '</div>';
  }
  function finale() {
    const lines = run.logs.map(log => {
      const m = D.missions[log.id - 1];
      const what = m.kind === 'review' ? log.entries.map(e => stampBadge(e.stamps.at(-1).choice)).join(' ') :
        log.entries.map(e => ability(e.found)).join(' · ');
      return '<li><b>' + m.name + '</b><span>' + what + '</span></li>';
    });
    return '<section class="hero final"><div class="hero-art"><img class="gate" src="assets/gate.svg#open" alt="열린 동굴 문"></div>' +
      '<div class="hero-copy"><div class="eyebrow">몬스터 탐험대</div><h1 tabindex="-1">원정 일지</h1><p>여섯 미션을 모두 마쳤어요!</p></div></section>' +
      '<section class="panel archive"><h2>우리 탐험대가 알아낸 것</h2><ul>' + lines.join('') + '</ul>' + act('replay', '↺ 처음부터', 'main') + '</section>';
  }
  function draw(focus = false) {
    const log = S.current(run), m = S.mission(run), e = S.entry(run), snd = $('[data-act=sound]');
    snd.textContent = run.sound ? '🔊' : '🔇'; snd.setAttribute('aria-pressed', String(run.sound));
    snd.setAttribute('aria-label', run.sound ? '효과음 끄기' : '효과음 켜기');
    $('#mission-status').innerHTML = run.endedAt === null ? '<span class="mission-number"><span class="mission-label">미션 </span>' + m.id + ' / 6</span>' + hearts(log) : '<span>탐험 완료</span>';
    stage.innerHTML = run.endedAt !== null ? finale() : hero(m, e) +
      (m.kind === 'journal' ? journalPanel(m, log, e) : m.kind === 'review' ? reviewPanel(m, log, e) : expedition(m, log, e));
    if (focus) stage.querySelector('h1')?.focus();
  }
  function askAbility() {
    const e = S.entry(run), quick = e.guess.quickRetry;
    const evidence = e.records.length ? '<div class="reminder' + (quick ? ' flash' : '') + '"><b>원정 기록</b>' +
      records(e.records, quick ? e.highlight : -1) + '</div>' : '';
    modal('어떤 능력이 동굴을 열까요?', evidence + '<div class="choices">' +
      S.mission(run).abilities.map(id => act('ability', ability(id), 'chip', idAttr(id))).join('') + '</div>');
    if (quick) $('.journal .table-wrap')?.classList.add('flash');
  }
  function askPrediction(focusBranch, focusId) {
    const e = S.entry(run), m = S.mission(run);
    const sides = [['open','열리면'], ['closed','안 열리면']].map(([branch, label]) => '<fieldset><legend>' + label +
      ' → 어떤 능력?</legend><div class="memo-chips">' + m.abilities.map(id => act('predict', ability(id), 'chip',
      'data-branch="' + branch + '" ' + idAttr(id) + ' ' + press(e.prediction[branch] === id))).join('') + '</div></fieldset>').join('');
    modal('출발 전에 예측해 봐요', '<div class="prediction">' + sides + notice(e) +
      act('check-prediction', '예측 확인', 'main', e.prediction.open && e.prediction.closed ? '' : 'disabled') + '</div>');
    if (focusBranch) dialog.querySelector('[data-branch="' + focusBranch + '"][data-id="' + focusId + '"]')?.focus({preventScroll:true});
  }
  const yesNo = value => value ? '예' : '아니요';
  const accuracy = ok => ok ? '정답' : '오답';
  const outcomes = {success:'성공', insufficient:'증거 부족', conflict:'기록과 안 맞음', early:'일찍', correct:'정확', late:'늦음'};
  const list = (title, items) => items.length ? '<h4>' + title + '</h4><ul>' + items.map(t => '<li>' + t + '</li>').join('') + '</ul>' : '';
  function parentEntry(m, e) {
    let body = '';
    if (m.kind === 'cave' || m.kind === 'case') {
      body += '<p>원정 ' + e.expeditions.length + '회 · 후보가 하나가 된 원정 ' + (e.resolvedAtTrip ?? '—') +
        ' · 결론을 낸 원정 ' + (e.conclusionTrip ?? '—') + ' · 확정 후 추가 원정 선택 ' + e.extraAfterSolved + '회</p>';
      if (e.conclusionAt !== null) body += '<p>' + time(e.conclusionAt) + ' 결론 · 문이 한 번도 열리지 않고 성공 ' + yesNo(e.noPassSuccess) +
        ' · 답을 가진 몬스터를 직접 보냄 ' + yesNo(e.sentWithAnswer) + '</p>';
      body += list('보낸 팀과 결정', e.expeditions.map(t => t.round + '회 · ' + names(t.team) + ' (' + namesOf(t.abilities) + ') · ' + passed(t.open) +
        ' · 출발 전 ' + namesOf(t.before) + ' (' + t.beforeCount + '개), 결과 뒤 ' + t.afterCount + '개 · 팀 안 ' + t.split.inside + ', 밖 ' + t.split.outside +
        ' · 가능성을 나눔 ' + yesNo(t.isInformative) + ' · 어느 결과든 확정 ' + yesNo(t.isDecisive) + ' · 이전 팀과 같은 능력 ' + yesNo(t.sameAbilitiesAsEarlier) +
        (t.decision ? ' · ' + (t.decision.choice === 'guess' ? '알아냈어요' : '한 번 더 원정') + '까지 ' + seconds(t.decision.elapsedMs) : '')));
      body += list('능력 제출', e.submissions.map(s => time(s.at) + ' · ' + D.abilities[s.ability].name + ' · ' + outcomes[s.outcome] +
        ' · 후보 ' + s.candidateCount + '개' + (s.quickRetry ? ' · 3초 안에 다시 제출' : '')));
    } else if (m.kind === 'journal') {
      const counts = S.countChoices(e);
      body += '<h4>' + D.authors[S.journal(e.id).author] + ' 대장의 일지</h4><p>일찍 ' + counts.early + '회 · 정확 ' +
        counts.correct + '회 · 늦음 ' + counts.late + '회 · 능력 오답 ' + counts.conflict + '회</p>' +
        list('회차별 판단', e.choices.map(c => c.round + '회차 · ' + (c.choice === 'unknown' ? '아직 몰라요' : '알아냈어요') +
          (c.ability ? ' · ' + D.abilities[c.ability].name + ' ' + accuracy(c.correct) : '') + ' · ' + outcomes[c.outcome] +
          ' · 후보 ' + c.candidateCount + '개 · ' + seconds(c.elapsedMs)));
    } else {
      const p = S.proposal(e.id);
      body += '<h4>' + D.authors[p.author] + ' 대장 · ' + names(p.team) + '</h4>' +
        list('도장', e.stamps.map((s,i) => (i+1) + '차 · ' + stampName(s.choice) + ' · ' + accuracy(s.correct) + ' · ' + seconds(s.elapsedMs))) +
        list('결과 예측', e.predictions.map((s,i) => (i+1) + '차 · 열리면 ' + D.abilities[s.open].name + ' ' + accuracy(s.openCorrect) +
          ' · 안 열리면 ' + D.abilities[s.closed].name + ' ' + accuracy(s.closedCorrect)));
    }
    return '<div class="entry-detail">' + (m.kind === 'case' ? '<h4>사례 ' + e.id + '</h4>' : '') + body + '</div>';
  }
  function parentLog(log) {
    const m = D.missions[log.id - 1];
    return '<details class="log"><summary>미션 ' + m.id + ' · ' + m.name + (log.endedAt !== null ? ' · 완료' : ' · 진행 중') + '</summary>' +
      '<p>시작 ' + time(log.startedAt) + ' · 완료 ' + time(log.endedAt) + '</p>' + log.entries.map(e => parentEntry(m, e)).join('') +
      '<p>생명 차감 ' + log.livesLost + '회 · 다시 채움 ' + log.recharges + '회</p>' +
      list('힌트', log.hints.map(h => time(h.at) + ' · ' + h.level + '단계 · 자료 ' + h.entryId + ' · ' + esc(h.text))) +
      list('능력 메모', log.memoLog.map(a => time(a.at) + ' · ' + D.abilities[a.ability].name + ' · ' + (a.marked ? '줄 긋기' : '풀기'))) + '</details>';
  }
  function parentReport(message = '') {
    const selected = parentView === 'first' ? state.first || run : run;
    const s = S.summary(selected), j = s.journalCounts, ratio = s.decisiveTeams;
    const metric = [['힌트 없이 완료한 미션 (1~5)', s.withoutHints + '/5'],['힌트 없는 전설의 동굴', s.legendCompleted ? '완료' : '진행 전 또는 진행 중'],
      ['첫 판단이 정확했고 완료한 미션', s.firstCorrectCompleted + '/6'], ['확정 뒤 한 번 더 원정 선택', s.extraAfterSolved + '회'],
      ['일지 심사 · 일찍 / 정확 / 늦음', j.early + ' / ' + j.correct + ' / ' + j.late],
      ['미션 4 · 결정적인 팀 / 보낸 팀', ratio.chosen + ' / ' + ratio.total],
      ['알 수 있는 제안 · 첫 도장 정답', s.firstStamps.yes.correct + '/' + s.firstStamps.yes.total],
      ['알 수 없는 제안 · 첫 도장 정답', s.firstStamps.no.correct + '/' + s.firstStamps.no.total],
      ['첫 예측 · 열림 / 안 열림', s.firstPrediction ? accuracy(s.firstPrediction.openCorrect) + ' / ' + accuracy(s.firstPrediction.closedCorrect) : '아직 예측하지 않음']];
    for (const m of D.missions.filter(m => m.kind === 'cave' || m.kind === 'case')) {
      metric.push(['미션 ' + m.id + ' · ' + m.name + ' 원정 횟수', (s.expeditionsByMission[m.id] ?? 0) + '회' + ([2,6].includes(m.id) ? ' (가장 잘 고르면 3회)' : '')]);
    }
    modal('5주차 보호자 기록', '<div class="parent-body">' + (message ? '<p role="status">' + esc(message) + '</p>' : '') +
      (storageOK ? '' : '<p class="notice">이 브라우저에 기록을 저장할 수 없어요. 창을 닫기 전에 JSON을 내려받아 주세요.</p>') +
      '<p>첫 번째·수정·전설의 동굴에서는 정답이 원정 결과가 나올 때 기록과 맞는 범위에서 정해져요. 운으로 빨리 끝나지 않게 하기 위해서예요.</p>' +
      '<div class="actions history">' + [['first','첫 플레이'],['latest','최근 플레이']].map(([id,label]) => act('history',label,'quiet',idAttr(id) + ' ' + press(parentView === id))).join('') + '</div>' +
      '<p>' + (parentView === 'first' ? '첫 플레이' : '최근 플레이') + ' · 시작 ' + time(selected.startedAt) +
      (state.first ? '' : ' · 처음 시작한 탐험을 보고 있어요.') + '</p>' +
      '<table class="metrics"><tbody>' + metric.map(([k,v]) => '<tr><th>' + k + '</th><td>' + v + '</td></tr>').join('') +
      '</tbody></table>' + selected.logs.map(parentLog).join('') + '<div class="actions">' + act('download','두 기록 내려받기 (JSON)','main') +
      act('delete','5주차 기록 지우기','quiet') + '</div></div>', true);
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(S.exportState(state), null, 2)], {type:'application/json'}));
    const a = document.createElement('a'); a.href = url;
    a.download = 'discovery-lab-week5-record-' + new Date().toISOString().slice(0,10) + '.json';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function stopAnimation() { clearTimeout(timer); animation = null; }
  function finishAnimation() {
    if (!animation) return;
    const event = animation.event;
    stopAnimation();
    function finish() {
      if (sync()) return;
      if (event && S.entry(run).expeditions.includes(event) && !event.decision) { event.shownAt = Date.now(); save(); }
      draw();
    }
    if (storageOK && navigator.locks) navigator.locks.request(S.KEY, finish);
    else finish();
  }
  function animate(event) {
    if (reduced() || fast) return;
    animation = {event};
    timer = setTimeout(finishAnimation, 650);
  }
  function restoreDialog() {
    const e = S.entry(run);
    if (e.guess) askAbility();
    else if (e.phase === 'prediction') askPrediction();
  }
  function sync() {
    if (!read()) return false;
    stopAnimation(); close(); draw(); restoreDialog(); return true;
  }
  function handle(button) {
    const action = button.dataset.act, id = button.dataset.id, e = S.entry(run);
    if (button.disabled) return;
    switch (action) {
      case 'close':
        if (e.guess) { e.guess = null; save(); }
        close(); return;
      case 'parent': parentView = 'latest'; parentGate(); return;
      case 'unlock':
        if ($('#answer').value.trim() === String(gateSum)) parentReport();
        else { $('#gate-note').textContent = '덧셈 답을 다시 확인해 주세요.'; $('#answer').select(); }
        return;
      case 'history': parentView = id; parentReport(); return;
      case 'download': download(); return;
      case 'back-parent': parentReport(); return;
      case 'delete':
        modal('5주차 기록을 지울까요?', '<p>이 기기의 5주차 첫 플레이와 최근 플레이 기록이 지워져요.</p><div class="actions">' +
          act('back-parent','취소','quiet') + act('confirm-delete','기록 지우기','main') + '</div>'); return;
      case 'confirm-delete': {
        stopAnimation(); let msg = '5주차 기록을 지웠어요.';
        try { localStorage.removeItem(S.KEY); stored = null; }
        catch { storageOK = false; msg = '이 창의 기록을 지웠어요. 브라우저에 저장된 기록은 확인할 수 없어요.'; }
        state = S.newState(); run = state.latest; parentView = 'latest'; draw(); parentReport(msg); return;
      }
      case 'replay':
        modal('처음부터 다시 할까요?', '<p>첫 플레이는 보호자 기록에 남아요. 새 탐험을 시작하면 최근 플레이가 바뀌어요.</p><div class="actions">' +
          act('close','취소','quiet') + act('confirm-replay','새 탐험 시작','main') + '</div>'); return;
      case 'confirm-replay':
        stopAnimation(); S.restart(state); run = state.latest; close(); save(); draw(true); return;
      case 'sound': run.sound = !run.sound; break;
      case 'monster': S.select(run, id); break;
      case 'memo': S.memo(run, id); break;
      case 'hint': S.hint(run); break;
      case 'depart': {
        const event = S.depart(run); if (event) { animate(event); sound('gate'); } break;
      }
      case 'skip': finishAnimation(); return;
      case 'again': S.another(run); break;
      case 'guess': {
        const guess = S.openGuess(run); save(); draw();
        if (guess) askAbility();
        else { sound('error'); if (e.guessOpenings.at(-1)?.quickRetry) $('.journal .table-wrap')?.classList.add('flash'); }
        return;
      }
      case 'ability': {
        const result = S.submit(run, id); close(); if (!result) return;
        sound(result.outcome === 'success' ? 'win' : 'error'); break;
      }
      case 'unknown': { const c = S.unknown(run); sound(c?.outcome === 'correct' ? 'pick' : 'error'); break; }
      case 'refill': S.refill(run); break;
      case 'stamp': {
        const answer = S.stamp(run, id); if (!answer) return;
        sound(answer.correct ? 'gate' : 'error');
        if (e.phase === 'prediction') { save(); draw(); askPrediction(); return; }
        if (e.phase === 'success') animate(null);
        break;
      }
      case 'show-prediction': askPrediction(); return;
      case 'predict': S.predict(run, button.dataset.branch, id); save(); askPrediction(button.dataset.branch, id); return;
      case 'check-prediction': {
        const result = S.checkPrediction(run); if (!result) return;
        if (!result.correct) { save(); askPrediction(); return; }
        close(); animate(null); sound('gate'); break;
      }
      case 'next': S.next(run); save(); draw(true); return;
      default: return;
    }
    if (['monster','memo','hint','sound','again','refill'].includes(action)) sound('pick');
    const hadFocus = button.matches(':focus-visible'); save(); draw();
    if (hadFocus && !dialog.open) stage.querySelector('[data-act="' + action + '"]' + (id ? '[data-id="' + id + '"]' : ''))?.focus({preventScroll:true});
  }
  function dispatch(button) {
    const work = () => { if (!sync() && button.isConnected) handle(button); };
    if (storageOK && navigator.locks) navigator.locks.request(S.KEY, work);
    else work();
  }
  document.addEventListener('click', e => {
    const button = e.target.closest('button[data-act]'); if (button && button.type !== 'submit') dispatch(button);
  });
  document.addEventListener('submit', e => { if (e.target.id === 'math') { e.preventDefault(); dispatch(e.target.querySelector('[data-act=unlock]')); } });
  dialog.addEventListener('cancel', e => { e.preventDefault(); dispatch(dialog.querySelector('[data-act=close]')); });
  window.addEventListener('storage', e => { if (e.key === S.KEY || e.key === null) sync(); });
  draw(); restoreDialog();
})();
