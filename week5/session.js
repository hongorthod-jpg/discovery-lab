const Week5Session = ((D, E, R) => {
  'use strict';
  const KEY = 'discoveryLab.week5.v1', LIVES = 3, now = Date.now;
  const mission = run => D.missions[run.logs.length - 1];
  const current = run => run.logs[run.logs.length - 1];
  const review = log => log.reviews[log.reviews.length - 1];
  const planFor = item => D.plans.find(p => p.id === item.id);
  const copy = value => JSON.parse(JSON.stringify(value));
  function newReview(id, at) {
    return { id, startedAt: at, stage: 'stamp', records: [], stamps: [], repairs: [], imagined: [], endedAt: null };
  }
  function newMission(m, run, at) {
    return { id: m.id, startedAt: at, endedAt: null, phase: m.id === 4 ? 'review' : 'plan',
      lives: LIVES, livesLost: 0, recharges: 0, plan: [], records: copy(m.initial), expeditions: [],
      submissions: [], guessOpenings: [], memo: [], memoLog: [], hints: [], reviews: m.id === 4 ? [newReview(run.order[0], at)] : [],
      guess: null, lastWrongAt: null, locked: false, extraAfterSolved: 0, resolvedDay: null, conclusionDay: null,
      found: null, noPassSuccess: false, sentWithAnswer: false, notice: '', highlight: -1 };
  }
  function newRun(previous, at = now()) {
    const doors = { ...D.answers };
    let order = D.plans.map(p => p.id);
    if (previous) {
      for (const m of D.missions.slice(0, 3)) doors[m.id] = R.pick(E.candidates(m, m.initial).filter(a => a !== previous.doors[m.id]));
      const stamps = Object.fromEntries(D.plans.map(p => [p.id, E.planIsSufficient(D.missions[3], [], p.monsters)]));
      order = R.pick(R.permutations(order).filter(ids => ids.every((id, i) => id !== previous.order[i]) &&
        ids.some((id, i) => stamps[id] !== stamps[previous.order[i]])));
    }
    const run = { version: 1, id: at, startedAt: at, endedAt: null, sound: previous?.sound ?? true, doors, order, logs: [] };
    run.logs.push(newMission(D.missions[0], run, at));
    return run;
  }
  function select(run, id) {
    const log = current(run), m = mission(run);
    if (log.phase !== 'plan' || !m.monsters.includes(id)) return;
    const index = log.plan.indexOf(id);
    if (index >= 0) log.plan.splice(index, 1);
    else if (!E.unvisited(m, log.records).includes(id)) { log.notice = '이미 다녀왔어요.'; return; }
    else if (log.plan.length === m.slots) { log.notice = '명령 칸이 찼어요. 칸을 누르면 뺄 수 있어요.'; return; }
    else log.plan.push(id);
    log.notice = '';
  }
  function observe(ids, answer, day) {
    return E.pattern(ids, answer).map((open, i) => ({ day, monster: ids[i], open }));
  }
  function depart(run, at = now()) {
    const log = current(run), m = mission(run);
    if (log.phase !== 'plan' || !log.plan.length || log.plan.length > m.slots) return;
    const ids = log.plan.slice(), day = log.expeditions.length + 1;
    const before = E.candidates(m, log.records);
    const decisiveByDesign = E.planIsSufficient(m, log.records, ids);
    const rows = observe(ids, run.doors[m.id], day);
    const noInformationMonsters = ids.filter(id => D.monsters[id].abilities.every(a => !before.includes(a)));
    log.records.push(...rows);
    const after = E.candidates(m, log.records);
    const event = { at, day, monsters: ids, full: ids.length === m.slots, rows, before: before.length, after: after.length,
      decisiveByDesign, resolvedByOutcome: before.length > 1 && after.length === 1, noInformationMonsters,
      shownAt: at, decision: null };
    log.expeditions.push(event);
    if (after.length === 1 && log.resolvedDay === null) log.resolvedDay = day;
    log.phase = 'decision'; log.plan = []; log.locked = false; log.guess = null; log.highlight = -1; log.notice = '';
    return event;
  }
  function decide(log, choice, at) {
    const last = log.expeditions.at(-1);
    if (log.phase === 'decision' && last && !last.decision) {
      last.decision = { choice, at, elapsedMs: Math.max(0, at - last.shownAt) };
    }
  }
  function another(run, at = now()) {
    const log = current(run), m = mission(run);
    if (log.phase !== 'decision' || !E.unvisited(m, log.records).length) return;
    decide(log, 'another', at);
    if (E.candidates(m, log.records).length === 1) log.extraAfterSolved++;
    log.phase = 'plan'; log.plan = []; log.notice = ''; log.highlight = -1;
  }
  function openGuess(run, at = now()) {
    const log = current(run);
    if (!['plan', 'decision'].includes(log.phase) || !log.lives || log.guess ||
        (log.locked && E.unvisited(mission(run), log.records).length)) return;
    decide(log, 'guess', at);
    log.guess = { openedAt: at, quickRetry: log.lastWrongAt !== null && at - log.lastWrongAt >= 0 && at - log.lastWrongAt <= 3000 };
    log.guessOpenings.push({ ...log.guess });
    return log.guess;
  }
  function submit(run, ability, at = now()) {
    const log = current(run), m = mission(run);
    if (!log.guess || !log.lives || !m.abilities.includes(ability)) return;
    const result = E.judge(m, log.records, ability);
    const event = { ...log.guess, at, day: log.expeditions.length, ability, ...result };
    log.submissions.push(event); log.guess = null; log.highlight = result.row;
    if (result.outcome === 'success') {
      log.phase = 'success'; log.endedAt = at; log.found = ability; log.conclusionDay = event.day;
      log.noPassSuccess = log.records.every(r => !r.open);
      log.sentWithAnswer = log.expeditions.some(e => e.rows.some(r => D.monsters[r.monster].abilities.includes(ability)));
      log.notice = '';
    } else {
      log.lives--; log.livesLost++; log.lastWrongAt = at;
      log.locked = result.outcome === 'insufficient' && E.unvisited(m, log.records).length > 0;
      if (result.outcome === 'insufficient') log.notice = '증거 부족. 기록에 맞는 능력이 아직 ' + result.count + '개예요.';
      else {
        const row = log.records[result.row], name = D.abilities[ability].name;
        log.notice = '기록과 안 맞아요. ' + D.monsters[row.monster].name + '의 기록을 봐요. ' +
          (row.open ? name + ' 능력이 없어도 문이 열렸어요.' : name + ' 능력이 있는데 문이 안 열렸어요.');
      }
    }
    return event;
  }
  function refill(run) {
    const log = current(run);
    if (!log.lives) { log.lives = LIVES; log.recharges++; }
  }
  function recordsFor(log) { return log.id === 4 ? review(log).records : log.records; }
  function memo(run, ability, at = now()) {
    const log = current(run), m = mission(run);
    if (log.endedAt || !m.abilities.includes(ability)) return;
    const crossed = !log.memo.includes(ability);
    log.memo = crossed ? [...log.memo, ability] : log.memo.filter(a => a !== ability);
    const possible = E.candidates(m, recordsFor(log));
    log.memoLog.push({ at, planId: log.id === 4 ? review(log).id : null, ability, crossed,
      agreesWithEvidence: crossed === !possible.includes(ability) });
  }
  function hint(run, at = now()) {
    const m = mission(run), log = current(run);
    if (log.endedAt) return;
    const level = Math.min(3, log.hints.length + 1), rows = recordsFor(log);
    const h = { at, level, row: -1, suggested: null, text: '', planId: m.id === 4 ? review(log).id : null };
    if (m.id === 4) h.text = ['문을 여는 능력이 헤엄이라고 상상해 봐요. 누구 앞에서 문이 열릴까요?',
      '능력을 골라 상상 원정을 해 봐요.', '두 능력이 똑같은 결과를 만들면, 어느 쪽인지 구별할 수 없어요.'][level - 1];
    else if (level === 1) {
      if (rows.length) {
        const open = rows.findIndex(r => r.open);
        h.row = open < 0 ? 0 : open;
        h.text = open < 0 ? '이 몬스터의 능력이 답일 수 있을까요?' : m.id === 1 ? '이 몬스터는 어떤 능력이 있나요?' : '이 몬스터의 두 능력 중 어느 쪽일까요?';
      } else h.text = m.id === 1 ? '두 마리만 보내도 세 능력을 다 알 수 있을까요?' : '능력이 두 개라면, 문이 열려도 어느 능력 덕분인지 알 수 있을까요?';
    } else if (level === 2) h.text = '같은 능력을 가진 다른 몬스터와 비교해 보면 어떨까요?';
    else {
      h.suggested = E.recommend(m, rows);
      h.text = h.suggested ? D.monsters[h.suggested].name + '의 원정은 어떨까요?' : '모두 다녀왔어요. 기록을 살펴봐요.';
    }
    log.hints.push(h); log.highlight = h.row; return h;
  }
  function imagine(run, ability, at = now()) {
    const m = mission(run), log = current(run);
    if (m.id !== 4 || !m.abilities.includes(ability) || log.hints.length < 2 || review(log).stage !== 'stamp') return;
    const item = review(log), event = { at, ability, pattern: E.pattern(planFor(item).monsters, ability) };
    item.imagined.push(event); return event;
  }
  function stamp(run, choice, at = now()) {
    const log = current(run), m = mission(run);
    if (m.id !== 4 || !log.lives || !['yes', 'no'].includes(choice)) return;
    const item = review(log), plan = planFor(item);
    if (item.stage !== 'stamp') return;
    const expected = E.planIsSufficient(m, m.initial, plan.monsters) ? 'yes' : 'no';
    const event = { at, choice, expected, correct: choice === expected, elapsedMs: Math.max(0, at - item.startedAt) };
    item.stamps.push(event);
    if (!event.correct) {
      log.lives--; log.livesLost++;
      log.notice = '다시 생각해 볼까? 문을 여는 능력이 하나씩이라고 상상해 봐요.';
    } else {
      item.records = observe(plan.monsters, D.demoAnswers[item.id], 1);
      item.stage = expected === 'yes' ? 'done' : 'repair';
      if (item.stage === 'done') item.endedAt = at;
      log.notice = '';
    }
    return event;
  }
  function repair(run, id, at = now()) {
    const log = current(run), m = mission(run);
    if (m.id !== 4) return;
    const item = review(log);
    if (item.stage !== 'repair' || !E.unvisited(m, item.records).includes(id)) return;
    const sufficient = E.planIsSufficient(m, item.records, [id]);
    const [row] = observe([id], D.demoAnswers[item.id], 2 + item.repairs.length);
    item.records.push(row);
    const after = E.candidates(m, item.records).length;
    const event = { at, monster: id, sufficient, open: row.open, after };
    item.repairs.push(event);
    if (after === 1) { item.stage = 'done'; item.endedAt = at; }
    return event;
  }
  function next(run, at = now()) {
    if (run.endedAt) return;
    const log = current(run);
    if (log.id < 4 && log.phase === 'success') run.logs.push(newMission(D.missions[log.id], run, at));
    if (log.id === 4 && review(log).stage === 'done') {
      if (log.reviews.length === D.plans.length) { log.endedAt = at; run.endedAt = at; }
      else { log.reviews.push(newReview(run.order[log.reviews.length], at)); log.memo = []; log.notice = ''; log.highlight = -1; }
    }
  }
  function summary(run) {
    const logs = run.logs, reviews = logs.find(l => l.id === 4)?.reviews || [];
    const firstStamps = { yes: { total: 0, correct: 0 }, no: { total: 0, correct: 0 } };
    for (const p of D.plans) firstStamps[E.planIsSufficient(D.missions[3], [], p.monsters) ? 'yes' : 'no'].total++;
    for (const item of reviews) { const s = item.stamps[0]; if (s?.correct) firstStamps[s.expected].correct++; }
    const firstRight = l => l.id === 4 ? l.reviews.every(r => r.stamps[0]?.correct) : l.submissions[0]?.outcome === 'success';
    return { completed: logs.filter(l => l.endedAt).length, withoutHints: logs.filter(l => l.endedAt && !l.hints.length).length,
      firstSubmissionSuccess: logs.filter(l => l.id < 4 && firstRight(l)).length,
      firstCorrectCompleted: logs.filter(l => l.endedAt && firstRight(l)).length,
      extraAfterSolved: logs.reduce((n, l) => n + l.extraAfterSolved, 0), noPassSuccess: logs.some(l => l.noPassSuccess), firstStamps };
  }
  function exportRun(run) {
    const missions = copy(run.logs);
    for (const log of missions) {
      log.days = log.expeditions.length;
      for (const item of log.reviews) {
        const plan = planFor(item);
        item.monsters = plan.monsters.slice();
        item.captain = D.authors[plan.author];
        item.firstStamp = item.stamps[0] || null;
        item.finalStamp = item.stamps.find(e => e.correct)?.choice || null;
        item.stampCount = item.stamps.length;
      }
    }
    return { week: 5, version: 1, exportedAt: now(), startedAt: run.startedAt, endedAt: run.endedAt,
      abilities: Object.fromEntries(Object.entries(D.abilities).map(([id,a]) => [id,a.name])),
      monsters: Object.fromEntries(Object.entries(D.monsters).map(([id,m]) => [id,m.name])),
      summary: summary(run), missions };
  }
  return { KEY, LIVES, mission, current, review, planFor, newRun, select, depart, another, openGuess, submit, refill, recordsFor,
    memo, hint, imagine, stamp, repair, next, summary, exportRun };
})(typeof module === 'undefined' ? Week5Data : require('./missions.js'),
   typeof module === 'undefined' ? Week5Engine : require('./engine.js'),
   typeof module === 'undefined' ? DiscoveryReplay : require('../replay.js'));
if (typeof module !== 'undefined') module.exports = Week5Session;
