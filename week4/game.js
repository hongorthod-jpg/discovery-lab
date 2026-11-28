(() => {
  'use strict';
  const D = Week4Data, E = Week4Engine, S = Week4Session;
  const $ = selector => document.querySelector(selector);
  const stage = $('#stage'), dialog = $('#dialog');
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const number = n => String(n).padStart(2, '0');
  const total = D.reports.length;

  let run, stored = null, storageOK = true, hintText = '', gateAnswer;
  function pull() {
    if (!storageOK) return false;
    try {
      const raw = localStorage.getItem(S.KEY);
      if (stored === raw) return false;
      const saved = raw && JSON.parse(raw);
      if (saved && saved.version === 1 && Array.isArray(saved.logs) && saved.logs.length &&
          saved.logs.length <= total && saved.logs.every((l, i) => l && l.id === i + 1 && l.selection &&
            ['records', 'initialRecords', 'attempts', 'counterexamples', 'experiments', 'hints'].every(k => Array.isArray(l[k])))) {
        run = saved;
      } else run = S.newRun();
      stored = raw;
      hintText = '';
      return true;
    } catch { storageOK = false; return false; }
  }
  function save(state = run) {
    try {
      const raw = JSON.stringify(state);
      localStorage.setItem(S.KEY, raw);
      stored = raw;
      storageOK = true;
      return true;
    } catch { storageOK = false; return false; }
  }
  pull();
  if (!run) run = S.newRun();
  if (stored === null && storageOK) save();

  // 1주차의 버튼·힌트·충전 소리와 성공 화음.
  let audioContext;
  function play(notes, wave, volume) {
    if (!run.sound) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      audioContext = audioContext || new Audio();
      if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
      for (const [freq, offset, length] of notes) {
        const o = audioContext.createOscillator(), g = audioContext.createGain();
        const start = audioContext.currentTime + 0.01 + offset, end = start + length;
        o.type = wave;
        o.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(volume, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, end);
        o.connect(g); g.connect(audioContext.destination);
        o.start(start); o.stop(end + 0.03);
      }
    } catch { /* 소리를 지원하지 않는 기기도 심사를 계속한다. */ }
  }
  const sounds = {
    pick() { play([[520, 0, .06], [780, .05, .08]], 'triangle', .16); },
    hint() { play([[988, 0, .1], [1319, .09, .25]], 'sine', .18); },
    refill() { play([[262, 0, .08], [330, .07, .08], [392, .14, .08], [523, .21, .08], [659, .28, .18]], 'square', .08); },
    lose() { play([[392, 0, .16], [330, .16, .16], [262, .32, .35]], 'triangle', .2); },
    win() {
      play([[523, 0, .12], [659, .12, .12], [784, .24, .12], [1047, .36, .2], [784, .56, .1], [1047, .66, .5]], 'triangle', .22);
      play([[262, 0, .36], [392, .36, .3], [523, .66, .5]], 'sine', .14);
    }
  };

  function inputText(r, input) {
    if (r.kind === 'plant') return input.water + 'mL';
    if (r.kind === 'robot') return input.parts.join(' + ');
    return r.fields.map(k => D.fields[k].name + ' ' + input[k]).join(' · ');
  }
  function resultText(kind, result) {
    if (kind === 'plant') return '열매 ' + result + '개';
    if (kind === 'robot') return result ? '정상 작동' : '작동 안 함';
    return result ? '빛남' : '안 빛남';
  }
  const premises = {
    ore: ['필요한 조건은 하나일 수도, 여러 개일 수도 있습니다. 필요한 조건이 모두 맞으면 빛납니다.', '하나라도 맞지 않으면 빛나지 않아요.'],
    robot: ['고장 난 부품은 딱 하나!', '정상 부품으로 시험 교체해요. 검사가 끝나면 원래 상태로 돌아와요.',
      '고장 난 부품을 바꿨을 때만 작동해요.', '가능한 부품은 배터리, 모터, 센서, 제어 칩이에요.'],
    plant: ['실험마다 새 씨앗으로 시작해요. 물 말고는 모두 똑같아요.', '50mL, 100mL, 150mL 중에서 판단해요.',
      '같은 양이면 열매 수도 같아요. 가장 많이 열리는 양은 하나예요.']
  };

  function portrait(r) {
    return `<figure class="portrait">
      <div class="scene"><img class="scientist" src="assets/${r.author}.svg" alt="${D.researchers[r.author]} 연구원">
        <img class="specimen" src="assets/${r.kind}.svg" alt="연구 대상 ${D.subjects[r.kind]}"></div>
      <figcaption><span>담당 연구원 <b>${D.researchers[r.author]}</b></span><span class="subject">${D.subjects[r.kind]} 연구</span></figcaption>
    </figure>`;
  }
  function claim(r) {
    const terms = r.kind === 'ore' ? `<p class="terms"><b>주장 속 조건</b> ${r.fields.map(k =>
      `<span>${D.fields[k].name} ${r.model[k]}${r.model[k] === D.any ? '' : ' 꼭 필요'}</span>`).join(' · ')}</p>` : '';
    return `<section class="claim"><h2>${icon('paper')}연구원의 주장</h2>
      <blockquote>“${esc(r.claim)}”</blockquote>${r.voice ? `<p class="voice">“${esc(r.voice)}”</p>` : ''}${terms}</section>`;
  }
  function cells(r, row) {
    if (r.kind === 'ore') return r.fields.map(k => {
      const v = row.input[k], index = D.fields[k].values.indexOf(v);
      return `<td><span class="token ${k}-${index}">${esc(v)}</span></td>`;
    }).join('');
    return `<td class="input-cell">${esc(inputText(r, row.input))}</td>`;
  }
  function recordsTable(r, log, interactive) {
    const columns = r.kind === 'ore' ? r.fields.map(k => D.fields[k].name) : [r.kind === 'robot' ? '시험 교체한 부품' : '물 공급량'];
    const rows = log.records.map((row, i) => {
      const extra = i >= log.initialRecords.length, action = `data-act="counter" data-index="${i}"`;
      const label = `${i + 1}번째 기록, ${inputText(r, row.input)}, ${resultText(r.kind, row.result)}`;
      return `<tr ${interactive ? action : ''} class="${extra ? 'extra' : ''}">
        <th scope="row">${interactive ? `<button class="row-pick" ${action} aria-label="${esc(label)}">${i + 1}</button>` : i + 1}</th>
        ${cells(r, row)}<td><span class="result ${r.kind !== 'plant' && row.result ? 'lit' : ''}">${esc(resultText(r.kind, row.result))}</span>${extra ? '<small class="added">추가</small>' : ''}</td></tr>`;
    }).join('');
    return `<table class="records${interactive ? ' selectable' : ''}" aria-label="실험 기록">
      <thead><tr><th scope="col">순서</th>${columns.map(c => `<th scope="col">${c}</th>`).join('')}<th scope="col">결과</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function counterPrompt(r, log) {
    if (log.phase !== 'counter' || !log.lives) return '';
    let comparison = '';
    if (r.kind === 'plant') {
      const base = log.records.find(row => row.input.water === r.model);
      comparison = `<p>${r.model}mL에서는 열매가 ${base.result}개였어요. 이보다 많이 열린 줄을 눌러 보세요.</p>`;
    }
    const retry = log.notice ? `<p role="status">${esc(log.notice)}</p>` : '';
    return `<div class="counter-prompt" id="counter-prompt" tabindex="-1"><strong>어느 기록이 연구원의 주장과 어긋날까?</strong>${comparison}${retry}</div>`;
  }
  function seal(key) {
    return `<span class="seal ${key}">${icon(key)}${E.stamps[key]}</span>`;
  }
  function progress(log) {
    return `<div class="folder-top"><div class="folder-tab" tabindex="-1">${icon('paper')} 보고서 <b>${number(log.id)}</b><span> / ${number(total)}</span></div>
      <div class="progress" aria-hidden="true">${S.reportsFor(run).map((r, i) => `<i class="${run.logs[i]?.completed ? 'done' : r.id === log.id ? 'here' : ''}"></i>`).join('')}</div>
      <div class="lives" role="img" aria-label="남은 생명 ${log.lives}개"><span>남은 생명</span>${Array.from({ length: S.LIVES }, (_, i) =>
        `<i class="${i < log.lives ? 'full' : ''}">${icon('heart')}</i>`).join('')}</div>
      <button class="replay" data-act="replay">${icon('replay')}다시 하기</button></div>`;
  }

  function sheet(r, log) {
    const domain = r.kind === 'ore' ? `<p class="domains"><b>실험 조건</b> ${r.fields.map(k =>
      `<span>${D.fields[k].name} ${D.fields[k].values.join('/')}</span>`).join(' · ')}</p>` : '';
    return `<article class="dossier${log.completed ? ' completed' : ''}" aria-label="보고서 ${r.id}">
      <div class="author-column">${portrait(r)}<section class="premise"><h2>${icon('book')}실험 규칙</h2>
        ${premises[r.kind].map(t => `<p>${t}</p>`).join('')}</section></div>
      <div class="evidence">${claim(r)}<section class="ledger"><div class="ledger-heading"><h2>${icon('rows')}실험 기록</h2><span>${log.records.length}건</span></div>
        ${counterPrompt(r, log)}${recordsTable(r, log, log.phase === 'counter' && log.lives > 0)}${domain}</section>
        ${log.completed ? `<div class="stamp-print">${seal(log.finalStamp)}</div>` : ''}</div></article>`;
  }

  const experimentLabels = { ore: '실험', robot: '검사하기', plant: '재배 실험' };
  const partIcons = { '배터리': 'battery', '모터': 'motor', '센서': 'sensor', '제어 칩': 'chip' };
  function equipment(r, log) {
    const groups = r.kind === 'ore' ? r.fields.map(k => [k, D.fields[k].name, D.fields[k].values])
      : r.kind === 'robot' ? [['parts', '시험 교체할 부품', D.parts]] : [['water', '물 공급량', D.waters]];
    const controls = groups.map(([key, label, values]) => {
      const choices = values.map(v => {
        const pressed = key === 'parts' ? (log.selection.parts || []).includes(v) : log.selection[key] === v;
        const symbol = key === 'water' ? `<i aria-hidden="true">${'💧'.repeat(v / 50)}</i>` : key === 'parts' ? icon(partIcons[v]) : '';
        return `<button class="option ${key}" data-act="pick" data-key="${key}" data-value="${v}" aria-pressed="${pressed}">${symbol}${v}${key === 'water' ? 'mL' : ''}</button>`;
      }).join('');
      return `<fieldset><legend>${label}</legend><div class="options">${choices}</div></fieldset>`;
    }).join('');
    return `<div class="equipment" data-kind="${r.kind}">${controls}<button class="primary run" data-act="experiment" ${E.normalize(r, log.selection) ? '' : 'disabled'}>${icon('flask')}${experimentLabels[r.kind]}</button></div>`;
  }

  function tray(r, log) {
    const hintButton = `<button class="hint" data-act="hint">${icon('bulb')}힌트</button>`;
    const note = log.notice ? `<p class="notice" role="status">${esc(log.notice)}</p>` : '';
    const hint = hintText ? `<p class="hint-note" role="status">${icon('bulb')}${esc(hintText)}</p>` : '';
    let title, content;
    if (log.completed) {
      const reaction = log.finalStamp === 'refute' ? '앗, 내가 기록을 잘못 해석했네. 보고서를 고칠게. 고마워!'
        : log.experiments.length ? '새로운 실험 덕분에 더 확실해졌어!' : '내 연구를 확인해 줘서 고마워!';
      return `<section class="success"><div><h2 id="action-heading" tabindex="-1">심사 완료!</h2>
        <p><b>${D.researchers[r.author]}</b>　“${reaction}”</p></div><button class="primary" data-act="next">${r.id === total ? '완료 문서함 보기' : '다음 보고서'}${icon('arrow')}</button></section>`;
    }
    if (!log.lives) {
      title = '생명을 다시 채울까요?';
      content = `<p>지금까지의 기록은 그대로예요.</p><button class="primary" data-act="refill">${icon('heart')}무료로 다시 채우기</button>`;
    } else if (log.phase === 'experiment') {
      title = { ore: '광석 실험 장치', robot: '로봇 검사 장치', plant: '식물 재배 장치' }[r.kind];
      content = `<p class="instruction">${r.kind === 'robot' ? '부품을 하나 또는 여러 개 골라 검사해 보세요.' : '확인하고 싶은 조건을 골라 실험해 보세요.'}</p>${equipment(r, log)}`;
    } else if (log.phase === 'counter') {
      return `<div class="counter-tools">${hint}${hintButton}</div>`;
    } else {
      title = '어떤 도장을 찍을까요?';
      const last = log.experiments[log.experiments.length - 1];
      const result = last ? `<p class="observed">최근 실험　${esc(inputText(r, last.input))} → <b>${esc(resultText(r.kind, last.result))}</b></p>` : '';
      content = result + `<div class="stamp-options">${Object.entries(E.stamps).map(([k, text]) =>
        `<button class="stamp ${k}" data-act="stamp" data-choice="${k}">${icon(k)}<span>${text}</span></button>`).join('')}</div>`;
    }
    return `<section class="tray"><div class="tray-heading"><h2 id="action-heading" tabindex="-1">${icon(log.phase === 'experiment' ? 'flask' : 'stamp')}${title}</h2>${hintButton}</div>
      ${note}${hint}${content}</section>`;
  }

  function archiveGrid() {
    return `<ul class="archive-grid">${S.reportsFor(run).map((r, i) => {
      const log = run.logs[i];
      if (!log?.completed) return `<li class="file waiting">${icon('paper')}<span>보고서 ${number(r.id)}</span><small>심사 전</small></li>`;
      return `<li><button class="file filed" data-act="file" data-id="${r.id}">
        <span class="file-name">${icon('paper')}보고서 ${number(r.id)}</span><b>${D.subjects[r.kind]} · ${D.researchers[r.author]}</b>${seal(log.finalStamp)}</button></li>`;
    }).join('')}</ul>`;
  }
  function render(focus) {
    const log = S.current(run), r = S.definition(log, run);
    $('#file-count').textContent = run.logs.filter(x => x.completed).length + '/' + total;
    $('#sound').innerHTML = icon(run.sound ? 'sound' : 'mute');
    $('#sound').setAttribute('aria-label', run.sound ? '효과음 끄기' : '효과음 켜기');
    $('#sound').title = $('#sound').getAttribute('aria-label');
    stage.innerHTML = run.view === 'archive' ? `<section class="finale"><div class="finale-heading">
      <h2 tabindex="-1" id="action-heading">${icon('archive')}연구 보고서 심사 완료!</h2>
      <button class="primary" data-act="replay">${icon('replay')}다시 하기</button></div>${archiveGrid()}</section>`
      : progress(log) + sheet(r, log) + tray(r, log);
    if (focus) stage.querySelector(focus)?.focus({ preventScroll: false });
  }

  function modal(title, contents, wide = false) {
    dialog.className = wide ? 'wide' : '';
    dialog.innerHTML = `<header class="modal-head"><h2 id="dialog-title" tabindex="-1">${title}</h2>
      <button class="icon-button" data-act="close" aria-label="닫기">${icon('close')}</button></header><div class="modal-body">${contents}</div>`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    const target = dialog.querySelector('input') || $('#dialog-title');
    target.focus();
  }
  function archive() { modal('심사 완료 문서함', archiveGrid(), true); }
  function openFile(id) {
    const log = run.logs.find(l => l.id === id && l.completed);
    if (!log) return;
    const r = S.definition(log, run);
    const back = run.view === 'archive' ? 'close' : 'archive';
    modal(`보고서 ${number(r.id)} · ${D.subjects[r.kind]}`,
      `<div class="file-review">${claim(r)}${recordsTable(r, log, false)}${seal(log.finalStamp)}</div>
       <button class="plain-button" data-act="${back}">문서함으로</button>`, true);
  }

  const when = at => at ? new Date(at).toLocaleString('ko-KR') : '—';
  const asText = (r, row) => esc(inputText(r, row.input)) + ' → ' + esc(resultText(r.kind, row.result));
  function parentDetail(log) {
    const r = S.definition(log, run), first = log.attempts[0];
    const rows = log.initialRecords.map(row => asText(r, row)).join('<br>');
    const detail = log.attempts.map((e, i) => `<li><b>${i + 1}차 · ${E.stamps[e.choice]}</b> · ${e.correct ? '정답' : '오답'}<br>
      당시 판정은 ‘${E.stamps[e.correctVerdict]}’ · ${e.usedHint ? '힌트 사용 후' : '힌트 없이'} · ${when(e.at)}
      <details><summary>당시 기록 ${e.records.length}건</summary>${e.records.map(row => asText(r, row)).join('<br>')}</details></li>`).join('');
    const experiments = log.experiments.map(e => `<li>${asText(r, e)} · ${e.repeated ? '반복 실험' : '새 조건'}<br>
      ${E.stamps[e.before.verdict]} → ${E.stamps[e.after.verdict]}${e.before.candidateCount === null ? '' : ` (후보 ${e.before.candidateCount}개 → ${e.after.candidateCount}개)`}<br>
      설계상 결정적 ${e.decisiveByDesign ? '예' : '아니요'} · 실제 결과로 판정 확정 ${e.resolvedByOutcome ? '예' : '아니요'} · ${when(e.at)}</li>`).join('');
    const counters = log.counterexamples.map(e => `<li>${e.rowNumber}번째 줄 · ${asText(r, e.row)} · ${e.correct ? '반례 맞음' : '다시 선택'} · ${when(e.at)}</li>`).join('');
    const phases = { stamp: '도장', experiment: '추가 실험', counter: '반례 선택' };
    const hints = log.hints.map(e => `<li>${e.level}단계 · ${phases[e.phase]} · ${when(e.at)}</li>`).join('');
    return `<details class="log"><summary>보고서 ${number(r.id)} · ${D.subjects[r.kind]} · ${log.completed ? '완료' : '진행 중'}</summary>
      <p>${esc(log.claim)}</p><p><b>최초 실험 기록</b><br>${rows}</p>
      <p>시작 ${when(log.startedAt)} · 종료 ${when(log.endedAt)}<br>최초 판정 전 힌트 ${first ? (first.usedHint ? '사용' : '미사용') : '판정 전'}<br>
      생명 차감 ${log.livesLost}회 · 충전 ${log.recharges}회</p>
      <h4>판정 ${log.attempts.length}회</h4><ol>${detail}</ol><h4>추가 실험 ${log.experiments.length}회</h4><ol>${experiments}</ol>
      <h4>반례 선택 ${log.counterexamples.length}회</h4><ol>${counters}</ol><h4>힌트 ${log.hints.length}회</h4><ol>${hints}</ol></details>`;
  }
  function parentReport(message = '') {
    const s = S.summarize(run);
    const metrics = [
      ...Object.entries({ trust: '믿을 수 있는 보고서', open: '증거 부족 보고서', refute: '틀린 보고서' }).map(([k, label]) =>
        [label + '의 최초 판정 정답 수', s.firstByVerdict[k].correct + '/' + s.firstByVerdict[k].total]),
      ['추가 실험 횟수', s.experiments + '회'], ['설계상 결정적인 실험 선택 횟수', s.decisiveDesigns + '회'],
      ['실제 결과로 판정이 정해진 실험', s.resolvedExperiments + '회'], ['반복 실험', s.repeats + '회'],
      ['반례 선택 성공 횟수', s.correctCounters + '회'], ['힌트 없이 완료한 보고서', s.withoutHints + '/' + total],
      ['최초 판정이 정확했고 최종 완료한 보고서', s.firstCorrectCompleted + '/' + total]
    ];
    const voices = [8, 9].map(id => {
      const event = run.logs.find(log => log.id === id)?.attempts[0];
      return `<p><b>보고서 ${id}</b> · ${id === 8 ? '자신 있게 말한 연구원' : '조심스럽게 말한 연구원'}<br>
        ${event ? `최초 도장 ‘${E.stamps[event.choice]}’ · 당시 판정 ‘${E.stamps[event.correctVerdict]}’ · ${event.usedHint ? '힌트 사용 후' : '힌트 없이'}` : '아직 판정하지 않음'}</p>`;
    }).join('');
    modal('4주차 보호자 기록', `<div class="parent">
      ${message ? `<p role="status">${esc(message)}</p>` : ''}
      ${storageOK ? '' : '<p class="warning" role="status">이 브라우저에 진행 상황을 저장할 수 없어요. 창을 닫기 전에 기록을 내려받을 수 있어요.</p>'}
      <div class="parent-actions"><button class="primary" data-act="download">기록 내려받기 (JSON)</button><button class="plain-button" data-act="delete">4주차 기록 지우기</button></div>
      <h3>심사 관찰 기록</h3><table class="metrics"><tbody>${metrics.map(([label, value]) => `<tr><th scope="row">${label}</th><td>${value}</td></tr>`).join('')}</tbody></table>
      <h3>말투가 달랐던 두 보고서</h3>${voices}<h3>보고서별 기록</h3>${run.logs.map(parentDetail).join('')}</div>`, true);
  }
  function parentGate() {
    const a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8);
    gateAnswer = a + b;
    modal('보호자 확인', `<form id="gate"><label for="answer">${a} + ${b} = ?</label>
      <input type="text" id="answer" inputmode="numeric" autocomplete="off" required aria-label="덧셈 답">
      <button class="primary" type="submit">확인</button><p id="gate-note" role="status"></p></form>`);
  }
  dialog.addEventListener('submit', event => {
    event.preventDefault();
    if (event.target.id !== 'gate') return;
    if ($('#answer').value.trim() === String(gateAnswer)) parentReport();
    else { $('#gate-note').textContent = '덧셈 답을 다시 확인해 주세요.'; $('#answer').select(); }
  });
  function download() {
    const payload = S.exportRun(run);
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'discovery-lab-week4-record-' + payload.exportedAt.slice(0, 10).replace(/-/g, '') + '.json';
    document.body.append(link);
    link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function useHint(log, r) {
    const event = S.hint(log);
    if (!event) return;
    const index = log.records.length - 1;
    const hints = ['연구원의 말대로라면 각 실험은 어떻게 됐어야 할까?', '이 기록과 맞는 다른 설명도 있을까?',
      `${index + 1}번째 줄은 이미 확인한 조건이에요. ${inputText(r, log.records[index].input)}`];
    hintText = hints[event.level - 1];
    sounds.hint();
  }
  function handle(button) {
    const act = button.dataset.act;
    const log = S.current(run), r = S.definition(log, run);
    let focus = '#action-heading';
    switch (act) {
      case 'close': dialog.close(); return;
      case 'archive': archive(); return;
      case 'file': openFile(Number(button.dataset.id)); return;
      case 'parent': parentGate(); return;
      case 'download': download(); return;
      case 'replay':
        modal('보고서 1부터 다시 할까요?', '<p>새 보고서 9개를 받아요. 지금까지 찍은 도장과 이전 플레이 기록은 지워져요.</p><div class="parent-actions"><button class="plain-button" data-act="close">취소</button><button class="primary" data-act="confirm-replay">다시 시작</button></div>');
        return;
      case 'confirm-replay': {
        const fresh = { ...S.newRun(run), sound: run.sound };
        if (!save(fresh)) {
          // 쓰기 용량이 부족해도 다음에 이전 플레이가 복원되지 않게 한다.
          try { localStorage.removeItem(S.KEY); stored = null; }
          catch {
            if (stored !== null) {
              modal('이전 기록을 지울 수 없어요', '<p>브라우저에서 저장을 허용한 뒤 다시 시작해 주세요.</p>');
              return;
            }
          }
        }
        run = fresh;
        hintText = '';
        dialog.close();
        render('.folder-tab');
        return;
      }
      case 'delete':
        modal('4주차 기록을 지울까요?', '<p>이 기기의 4주차 보고서와 실험 기록이 모두 지워져요.</p><div class="parent-actions"><button class="plain-button" data-act="cancel-delete">취소</button><button class="danger" data-act="confirm-delete">기록 지우기</button></div>');
        return;
      case 'cancel-delete': parentReport(); return;
      case 'confirm-delete': {
        let message = '';
        try { localStorage.removeItem(S.KEY); stored = null; storageOK = true; }
        catch { storageOK = false; message = '이 창의 기록을 지웠어요. 브라우저 저장소에 남은 기록은 확인할 수 없어요.'; }
        run = S.newRun(); hintText = ''; render(); parentReport(message);
        return;
      }
      case 'sound':
        run.sound = !run.sound; sounds.pick(); focus = ''; break;
      case 'hint':
        useHint(log, r); focus = '[data-act="hint"]'; break;
      case 'pick': {
        if (log.phase !== 'experiment') return;
        const { key, value } = button.dataset;
        if (key === 'parts') {
          const set = new Set(log.selection.parts || []);
          if (set.has(value)) set.delete(value); else set.add(value);
          log.selection.parts = D.parts.filter(p => set.has(p));
        } else log.selection[key] = key === 'water' ? Number(value) : value;
        sounds.pick();
        focus = `[data-key="${key}"][data-value="${value}"]`;
        break;
      }
      case 'stamp': {
        const event = S.stamp(log, button.dataset.choice, run);
        if (!event) return;
        hintText = '';
        if (!event.correct) sounds.lose(); else if (log.completed) sounds.win(); else sounds.pick();
        if (log.phase === 'counter') focus = '#counter-prompt';
        break;
      }
      case 'counter': {
        const event = S.counter(log, Number(button.dataset.index), run);
        if (!event) return;
        hintText = '';
        if (event.correct) sounds.win(); else sounds.lose();
        if (!event.correct && log.lives) focus = '#counter-prompt';
        break;
      }
      case 'experiment':
        if (!S.experiment(log, log.selection, run)) return;
        hintText = ''; sounds.pick(); break;
      case 'refill':
        S.refill(log); sounds.refill();
        if (log.phase === 'counter') focus = '#counter-prompt';
        break;
      case 'next':
        S.next(run); hintText = '';
        focus = run.view === 'archive' ? '#action-heading' : '.folder-tab';
        break;
      default: return;
    }
    save();
    render(focus);
  }

  function refreshFromStorage() {
    if (!pull()) return false;
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
    render();
    return true;
  }
  window.addEventListener('storage', event => {
    if (event.key === S.KEY || event.key === null) refreshFromStorage();
  });
  let locks;
  try { locks = navigator.locks; } catch { /* 저장소가 제한된 브라우저 */ }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-act]');
    if (!button || button.disabled) return;
    const action = () => {
      if (refreshFromStorage() || !button.isConnected || (dialog.contains(button) && !dialog.open)) return;
      handle(button);
    };
    // 두 탭이 같은 기록에 동시에 도장을 찍더라도 이전 화면의 클릭을 재적용하지 않는다.
    if (storageOK && locks) {
      locks.request(S.KEY, action).catch(error => {
        if (error.name !== 'SecurityError' && error.name !== 'NotAllowedError') throw error;
        locks = null;
        action();
      });
    } else action();
  });
  render();
})();
