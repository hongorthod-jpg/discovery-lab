const Week5Session = ((D, E, R) => {
  'use strict';
  const KEY = 'discoveryLab.week5.v2', LIVES = 3;
  const copy = value => JSON.parse(JSON.stringify(value));
  const current = run => run.logs.at(-1);
  const mission = run => D.missions[current(run).id - 1];
  const entry = run => current(run).entries.at(-1);
  const journal = id => D.journals.find(book => book.id === id);
  const proposal = id => D.proposals.find(plan => plan.id === id);
  const sessionOrder = (m, run) => ({journal: run.order.journals, case: run.order.cases, review: run.order.proposals})[m.kind] || [m.id];
  const elapsed = (at, start) => Math.max(0, at - start);
  function newEntry(m, id, at) {
    let initial = [], phase = 'team';
    if (m.kind === 'journal') { initial = [journal(id).records[0]]; phase = 'journal'; }
    if (m.kind === 'review') { initial = m.initial; phase = 'stamp'; }
    if (m.kind === 'case') initial = D.cases.find(c => c.id === id).initial;
    const records = copy(initial).map((r, i) => ({...r, source: m.kind === 'journal' ? 'journal' : 'prior', round: i + 1}));
    return {id, startedAt: at, endedAt: null, phase, records, shownAt: at, selected: [], memo: [], notice: '', highlight: -1,
      expeditions: [], submissions: [], guessOpenings: [], guess: null, locked: false, lastWrongAt: null,
      resolvedAtTrip: null, conclusionAt: null, conclusionTrip: null, found: null, extraAfterSolved: 0,
      noPassSuccess: false, sentWithAnswer: false, choices: [], stamps: [], prediction: {open: null, closed: null}, predictions: []};
  }
  function beginMission(run, m, at) {
    run.logs.push({id: m.id, startedAt: at, endedAt: null, lives: LIVES, livesLost: 0, recharges: 0, lifeEvents: [],
      hints: [], memoLog: [], entries: [newEntry(m, sessionOrder(m, run)[0], at)]});
  }
  function nextOrder(ids, previous) {
    return previous ? R.pick(R.permutations(ids).filter(order => order.every((id, i) => id !== previous[i]))) : ids;
  }
  function newRun(previous, at = Date.now()) {
    const order = {journals: nextOrder(D.journals.map(b => b.id), previous?.order.journals),
      cases: previous ? previous.order.cases.slice().reverse() : D.cases.map(c => c.id),
      proposals: nextOrder(D.proposals.map(p => p.id), previous?.order.proposals)};
    const run = {version: 2, id: at, startedAt: at, endedAt: null, sound: previous?.sound ?? true, logs: [], order};
    beginMission(run, D.missions[0], at);
    return run;
  }
  function newState(at = Date.now()) { return {version: 2, first: null, latest: newRun(null, at)}; }
  function restart(state, at = Date.now()) {
    if (!state.first) state.first = copy(state.latest);
    state.latest = newRun(state.latest, at);
    return state;
  }
  function clearNotice(e) { e.notice = ''; e.highlight = -1; }
  function loseLife(run, reason, at) {
    const log = current(run), e = entry(run);
    log.lives--; log.livesLost++;
    e.lastWrongAt = at;
    log.lifeEvents.push({at, entryId: e.id, reason, lives: log.lives});
  }
  function refill(run, at = Date.now()) {
    const log = current(run);
    if (log.lives || entry(run).phase === 'success') return;
    log.lives = LIVES; log.recharges++;
    log.lifeEvents.push({at, entryId: entry(run).id, reason: 'refill', lives: LIVES});
  }
  function select(run, id) {
    const m = mission(run), e = entry(run);
    if (e.phase !== 'team' || !m.monsters.includes(id)) return;
    const index = e.selected.indexOf(id);
    if (index >= 0) e.selected.splice(index, 1);
    else { if (e.selected.length === 2) e.selected.shift(); e.selected.push(id); }
    clearNotice(e);
    if (e.selected.length === 2 && E.visited(e.records, e.selected)) e.notice = '이미 다녀온 팀이에요.';
  }
  function depart(run, at = Date.now()) {
    const m = mission(run), e = entry(run), team = e.selected.slice();
    if (e.phase !== 'team' || !E.validTeam(m.monsters, team)) return;
    if (E.visited(e.records, team)) { e.notice = '이미 다녀온 팀이에요.'; return; }
    const before = E.candidates(m, e.records), abilities = E.teamAbilities(team), split = E.split(m, e.records, team);
    const open = m.kind === 'case' ? abilities.includes(D.settings.caseAnswers[e.id]) : E.adaptiveResult(m, e.records, team);
    const round = e.expeditions.length + 1, row = {team, open, round, source: 'expedition'};
    const after = E.candidates(m, [...e.records, row]);
    const event = {at, shownAt: at, round, team, abilities, open, before, after, beforeCount: before.length, afterCount: after.length,
      split, isInformative: E.isInformative(m, e.records, team), isDecisive: E.isDecisive(m, e.records, team),
      sameAbilitiesAsEarlier: e.records.some(r => E.sameTeam(E.teamAbilities(r.team), abilities)), decision: null};
    e.records.push(row); e.expeditions.push(event);
    if (after.length === 1 && e.resolvedAtTrip === null) e.resolvedAtTrip = round;
    e.selected = []; e.locked = false; e.guess = null; e.phase = 'decision'; e.shownAt = at; clearNotice(e);
    return event;
  }
  function decide(e, choice, at) {
    const last = e.expeditions.at(-1);
    if (e.phase === 'decision' && last && !last.decision) last.decision = {choice, at, elapsedMs: elapsed(at, last.shownAt)};
  }
  function another(run, at = Date.now()) {
    const e = entry(run), m = mission(run);
    if (e.phase !== 'decision' || !E.unvisited(m, e.records).length) return;
    decide(e, 'another', at);
    if (E.candidates(m, e.records).length === 1) e.extraAfterSolved++;
    e.phase = 'team'; clearNotice(e);
  }
  function memo(run, ability, at = Date.now()) {
    const e = entry(run), m = mission(run);
    if (e.phase === 'success' || !m.abilities.includes(ability)) return;
    const marked = !e.memo.includes(ability);
    if (marked) e.memo.push(ability); else e.memo.splice(e.memo.indexOf(ability), 1);
    current(run).memoLog.push({at, entryId: e.id, ability, marked});
  }
  function finish(run, at) {
    const e = entry(run), log = current(run);
    e.phase = 'success'; e.endedAt = at; e.guess = null; clearNotice(e);
    if (log.entries.length === sessionOrder(mission(run), run).length) log.endedAt = at;
  }
  function journalChoice(e, choice, outcome, count, at, ability) {
    const event = {choice, outcome, candidateCount: count, round: e.records.length, at, elapsedMs: elapsed(at, e.shownAt)};
    if (ability) { event.ability = ability; event.correct = outcome === 'correct'; }
    e.choices.push(event);
    return event;
  }
  function unknown(run, at = Date.now()) {
    const e = entry(run), m = mission(run);
    if (e.phase !== 'journal' || !current(run).lives || e.guess) return;
    const count = E.candidates(m, e.records).length;
    const event = journalChoice(e, 'unknown', count === 1 ? 'late' : 'correct', count, at);
    if (count === 1) {
      loseLife(run, 'late', at); e.notice = '지금 기록만으로도 알 수 있어요.';
    } else {
      const nextRow = journal(e.id).records[e.records.length];
      if (!nextRow) throw new Error('일지가 끝나도 답이 정해지지 않았습니다.');
      e.records.push({...copy(nextRow), source: 'journal', round: e.records.length + 1});
      e.shownAt = at; clearNotice(e);
    }
    return event;
  }
  function openGuess(run, at = Date.now()) {
    const e = entry(run), m = mission(run);
    if (!['team','decision','journal'].includes(e.phase) || !current(run).lives || e.guess || e.locked) return;
    decide(e, 'guess', at);
    const quickRetry = e.lastWrongAt !== null && at >= e.lastWrongAt && at - e.lastWrongAt <= 3000;
    const attempt = {openedAt: at, quickRetry};
    e.guessOpenings.push({...attempt});
    if (e.phase === 'journal') {
      const count = E.candidates(m, e.records).length;
      if (count > 1) {
        journalChoice(e, 'guess', 'early', count, at); loseLife(run, 'early', at);
        e.notice = '기록에 맞는 능력이 아직 ' + count + '개예요.'; return;
      }
    }
    e.guess = attempt;
    return attempt;
  }
  function conflictMessage(row, ability) {
    const name = row.team.map(id => D.monsters[id].name).join('+');
    return name + ' 팀에는 ' + D.abilities[ability].name + (row.open ? ' 능력이 없는데 열렸어요.' : ' 능력이 있는데 안 열렸어요.');
  }
  function submit(run, ability, at = Date.now()) {
    const e = entry(run), m = mission(run);
    if (!e.guess || !current(run).lives || !m.abilities.includes(ability)) return;
    const result = E.judge(m, e.records, ability);
    const event = {...e.guess, at, ability, round: e.expeditions.length, candidateCount: result.count, ...result};
    e.submissions.push(event); e.guess = null;
    if (m.kind === 'journal') journalChoice(e, 'guess', result.outcome === 'success' ? 'correct' : 'conflict', result.count, at, ability);
    if (result.outcome === 'success') {
      e.conclusionAt = at; e.conclusionTrip = e.expeditions.length; e.found = ability;
      e.noPassSuccess = e.records.every(r => !r.open);
      e.sentWithAnswer = e.expeditions.some(r => r.abilities.includes(ability));
      finish(run, at);
    } else {
      loseLife(run, result.outcome, at); e.highlight = result.row;
      if (result.outcome === 'insufficient') {
        e.locked = true; e.notice = '기록에 맞는 능력이 아직 ' + result.count + '개예요. 새 원정을 보내 봐요.';
      } else e.notice = '기록과 안 맞아요. ' + conflictMessage(e.records[result.row], ability);
    }
    return event;
  }
  function hint(run, at = Date.now()) {
    const m = mission(run), e = entry(run), log = current(run);
    const max = m.id === 6 ? 0 : ['journal','review'].includes(m.kind) ? 2 : 3;
    if (e.phase === 'success' || log.hints.length >= max) return;
    const level = log.hints.length + 1, h = {at, level, entryId: e.id, round: e.records.length, row: -1};
    if (m.kind === 'journal') h.text = ['이번 기록으로 지울 수 있는 능력이 있나요?', '남은 능력이 하나뿐이면, 직접 보지 않았어도 알 수 있어요.'][level - 1];
    else if (m.kind === 'review') h.text = ['남은 두 능력 힘과 불이 이 팀에 각각 있나요?', '두 능력을 다 가진 팀은 언제나 열려요.'][level - 1];
    else if (level === 1) {
      const last = e.records.at(-1); h.row = e.records.length - 1;
      h.text = last ? (last.open ? '이 팀의 능력 중 어느 것일 수 있을까요?' : '이 팀이 못 열었으면 지울 수 있는 능력은?') : '팀이 열려도, 두 마리 중 누구 덕분인지는 몰라요.';
    } else if (level === 2) h.text = '능력이 많은 팀은 거의 늘 열려요. 남은 능력 중 일부만 가진 팀을 찾아봐요.';
    else {
      h.suggested = E.recommend(m, e.records);
      h.text = h.suggested ? h.suggested.map(id => D.monsters[id].name).join(' + ') + ' 팀은 어떨까요?' : '모든 팀이 다녀왔어요. 기록을 살펴봐요.';
    }
    log.hints.push(h); e.highlight = h.row;
    return h;
  }
  function demonstrate(run, at) {
    const e = entry(run), team = proposal(e.id).team.slice();
    const open = E.teamAbilities(team).includes(D.settings.demoAbility);
    e.records.push({team, open, source: 'demo', round: 1});
    finish(run, at);
  }
  function stamp(run, choice, at = Date.now()) {
    const e = entry(run), m = mission(run);
    if (e.phase !== 'stamp' || !current(run).lives || !['yes','no'].includes(choice)) return;
    const plan = proposal(e.id), expected = E.isDecisive(m, e.records, plan.team) ? 'yes' : 'no';
    const event = {at, choice, expected, correct: choice === expected, elapsedMs: elapsed(at, e.startedAt)};
    e.stamps.push(event);
    if (!event.correct) {
      loseLife(run, 'stamp', at); e.notice = '남은 능력 두 개가 이 팀에 각각 있는지 살펴봐요.';
    } else if (plan.prediction) { e.phase = 'prediction'; clearNotice(e); }
    else demonstrate(run, at);
    return event;
  }
  function predict(run, branch, ability) {
    const e = entry(run);
    if (e.phase !== 'prediction' || !['open','closed'].includes(branch) || !mission(run).abilities.includes(ability)) return;
    e.prediction[branch] = ability; clearNotice(e);
  }
  function checkPrediction(run, at = Date.now()) {
    const e = entry(run), m = mission(run);
    if (e.phase !== 'prediction' || !e.prediction.open || !e.prediction.closed) return;
    const team = proposal(e.id).team;
    const matches = (ability, open) => E.candidates(m, [...e.records, {team, open}]).includes(ability);
    const openCorrect = matches(e.prediction.open, true), closedCorrect = matches(e.prediction.closed, false);
    const event = {...e.prediction, at, openCorrect, closedCorrect, correct: openCorrect && closedCorrect};
    e.predictions.push(event);
    if (event.correct) demonstrate(run, at); else e.notice = '다시 생각해 볼까요?';
    return event;
  }
  function next(run, at = Date.now()) {
    if (run.endedAt !== null || entry(run).phase !== 'success') return;
    const m = mission(run), log = current(run), order = sessionOrder(m, run);
    if (log.entries.length < order.length) log.entries.push(newEntry(m, order[log.entries.length], at));
    else if (m.id < D.missions.length) beginMission(run, D.missions[m.id], at);
    else run.endedAt = at;
  }
  function countChoices(e) {
    const counts = {early: 0, correct: 0, late: 0, conflict: 0};
    for (const choice of e.choices) counts[choice.outcome]++;
    return counts;
  }
  function summary(run) {
    const logs = run.logs, journalCounts = {early: 0, correct: 0, late: 0, conflict: 0};
    const firstStamps = {yes: {correct: 0, total: 0}, no: {correct: 0, total: 0}};
    const review = D.missions.find(m => m.kind === 'review');
    for (const p of D.proposals) firstStamps[E.isDecisive(review, review.initial, p.team) ? 'yes' : 'no'].total++;
    const expeditionsByMission = {}, decisiveTeams = {chosen: 0, total: 0};
    let extraAfterSolved = 0, firstPrediction = null;
    for (const log of logs) {
      const trips = log.entries.flatMap(e => e.expeditions);
      expeditionsByMission[log.id] = trips.length;
      if (log.id === 4) { decisiveTeams.chosen = trips.filter(t => t.isDecisive).length; decisiveTeams.total = trips.length; }
      for (const e of log.entries) {
        extraAfterSolved += e.extraAfterSolved;
        for (const choice of e.choices) journalCounts[choice.outcome]++;
        if (e.stamps[0]?.correct) firstStamps[e.stamps[0].expected].correct++;
        if (e.predictions.length) firstPrediction = {...e.predictions[0]};
      }
    }
    function firstRight(log) {
      return log.entries.every(e => {
        if (log.id === 3) return e.records.every((_, i) => e.choices.find(c => c.round === i + 1)?.outcome === 'correct');
        if (log.id === 5) return e.stamps[0]?.correct;
        return e.submissions[0]?.outcome === 'success';
      });
    }
    const complete = logs.filter(l => l.endedAt !== null);
    return {completed: complete.length, expeditionsByMission, extraAfterSolved, journalCounts, decisiveTeams, firstStamps, firstPrediction,
      withoutHints: complete.filter(l => l.id !== 6 && !l.hints.length).length,
      legendCompleted: complete.some(l => l.id === 6), firstCorrectCompleted: complete.filter(firstRight).length};
  }
  function exportRun(run) {
    const missions = copy(run.logs);
    for (const log of missions) {
      for (const e of log.entries) {
        if (log.id === 3) e.choiceCounts = countChoices(e);
        else if (log.id === 5) {
          const p = proposal(e.id);
          e.captain = D.authors[p.author]; e.proposedTeam = p.team.slice(); e.stampCount = e.stamps.length;
          e.firstStamp = e.stamps[0] || null; e.firstPrediction = e.predictions[0] || null;
        } else e.expeditionCount = e.expeditions.length;
      }
    }
    return {startedAt: run.startedAt, endedAt: run.endedAt, order: copy(run.order), missions, summary: summary(run)};
  }
  function exportState(state) {
    return {week: 5, version: 2, exportedAt: Date.now(), first: exportRun(state.first || state.latest), latest: exportRun(state.latest),
      abilities: Object.fromEntries(Object.entries(D.abilities).map(([id, a]) => [id, a.name])),
      monsters: Object.fromEntries(Object.entries(D.monsters).map(([id, m]) => [id, m.name]))};
  }
  return {KEY, LIVES, current, mission, entry, journal, proposal, sessionOrder, newRun, newState, restart, select, depart,
    another, openGuess, submit, unknown, stamp, predict, checkPrediction, memo, hint, refill, next, countChoices, summary, exportState};
})(typeof module === 'undefined' ? Week5Data : require('./missions.js'),
   typeof module === 'undefined' ? Week5Engine : require('./engine.js'),
   typeof module === 'undefined' ? DiscoveryReplay : require('../replay.js'));
if (typeof module !== 'undefined') module.exports = Week5Session;
