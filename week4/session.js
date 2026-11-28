/* 버튼으로 가능한 행동과 그때 보였던 증거를 한 번에 기록한다. */
const Week4Session = ((D, E, Variants) => {
  'use strict';
  const KEY = 'discoveryLab.week4.v1';
  const LIVES = 3;
  const now = () => new Date().toISOString();
  const copy = value => JSON.parse(JSON.stringify(value));
  const feedback = {
    trust: '이 기록은 연구원의 주장을 믿기에 충분한 근거가 되지 않아요.',
    open: '지금 기록만으로도 판정할 수 있어요. 다시 살펴봐요.',
    refute: '기록에는 주장과 어긋나는 결과가 없어요. 아직 틀렸다고 말할 증거가 없어요.',
    counter: '이 기록은 연구원의 주장과 어긋나지 않아요.',
    again: '맞아요! 아직은 결론을 내릴 수 없어요.',
    repeat: '이미 확인한 조건이에요.'
  };

  function newLog(report, at = now()) {
    return {
      id: report.id, subject: D.subjects[report.kind], claim: report.claim, claimModel: copy(report.model),
      initialRecords: copy(report.records), records: copy(report.records),
      startedAt: at, endedAt: null, completed: false, finalStamp: null, phase: 'stamp',
      attempts: [], counterexamples: [], experiments: [], hints: [], livesLost: 0, recharges: 0,
      lives: LIVES, selection: {}, notice: ''
    };
  }

  function reportsFor(run) { return run?.deck?.reports || D.reports; }
  function newRun(previous) {
    const at = now();
    const deck = Variants.generate(previous && reportsFor(previous));
    return { version: 1, startedAt: at, sound: true, view: 'review', deck, logs: [newLog(deck.reports[0], at)] };
  }

  function current(run) { return run.logs[run.logs.length - 1]; }
  function definition(log, run) { return reportsFor(run)[log.id - 1]; }

  function finish(log, verdict, at) {
    log.phase = 'complete';
    log.completed = true;
    log.endedAt = at;
    log.finalStamp = verdict;
    log.notice = '';
  }

  function loseLife(log, notice) {
    log.lives--;
    log.livesLost++;
    log.notice = notice;
  }

  function stamp(log, choice, run) {
    if (log.phase !== 'stamp' || !log.lives || !Object.hasOwn(E.stamps, choice)) return;
    const correctVerdict = E.assess(definition(log, run), log.records).verdict;
    const event = {
      at: now(), records: copy(log.records), choice, correctVerdict, correct: choice === correctVerdict,
      usedHint: log.hints.length > 0
    };
    log.attempts.push(event);
    if (!event.correct) loseLife(log, feedback[choice]);
    else if (choice === 'trust') finish(log, choice, event.at);
    else if (choice === 'refute') {
      log.phase = 'counter';
      log.notice = '';
    } else {
      log.phase = 'experiment';
      log.notice = feedback.again;
    }
    return event;
  }

  function counter(log, index, run) {
    if (log.phase !== 'counter' || !log.lives || !log.records[index]) return;
    const event = {
      at: now(), rowNumber: index + 1, row: copy(log.records[index]),
      correct: E.isCounterexample(definition(log, run), log.records, index)
    };
    log.counterexamples.push(event);
    if (event.correct) finish(log, 'refute', event.at);
    else loseLife(log, feedback.counter);
    return event;
  }

  function experiment(log, selection, run) {
    if (log.phase !== 'experiment') return;
    const report = definition(log, run), input = E.normalize(report, selection);
    if (!input) return;
    const before = E.assess(report, log.records);
    const decisiveByDesign = E.decisiveDesign(report, log.records, input);
    const previous = log.records.find(row => E.sameInput(report, row.input, input));
    // 실제 장치에 접근하는 지점은 이곳뿐이다. 관측을 얻은 뒤 전체 기록을 다시 판정한다.
    const result = E.predict(report, (run?.deck?.worlds || D.worlds)[report.id], input);
    const records = previous ? log.records : [...log.records, { input, result }];
    const after = E.assess(report, records);
    const event = {
      at: now(), input, result, repeated: Boolean(previous), before, after, decisiveByDesign,
      resolvedByOutcome: before.verdict === 'open' && after.verdict !== 'open'
    };
    log.experiments.push(event);
    log.records = records;
    log.selection = copy(input);
    log.phase = 'stamp';
    log.notice = previous ? feedback.repeat : '';
    return event;
  }

  function hint(log) {
    if (log.completed) return;
    const event = { at: now(), level: Math.min(3, log.hints.length + 1), phase: log.phase };
    log.hints.push(event);
    return event;
  }

  function refill(log) {
    if (log.lives || log.completed) return;
    log.lives = LIVES;
    log.recharges++;
    log.notice = '';
  }

  function next(run) {
    if (!current(run).completed || run.view === 'archive') return;
    const reports = reportsFor(run);
    if (run.logs.length === reports.length) run.view = 'archive';
    else run.logs.push(newLog(reports[run.logs.length]));
  }

  function summarize(run) {
    const firstByVerdict = Object.fromEntries(Object.keys(E.stamps).map(key => [key, { correct: 0, total: 0 }]));
    for (const r of reportsFor(run)) firstByVerdict[E.assess(r, r.records).verdict].total++;
    const summary = {
      firstByVerdict, completed: 0, experiments: 0, decisiveDesigns: 0, resolvedExperiments: 0,
      repeats: 0, correctCounters: 0, withoutHints: 0, firstCorrectCompleted: 0
    };
    for (const log of run.logs) {
      const first = log.attempts[0];
      if (first && first.correct) firstByVerdict[first.correctVerdict].correct++;
      if (log.completed) {
        summary.completed++;
        if (!log.hints.length) summary.withoutHints++;
        if (first.correct) summary.firstCorrectCompleted++;
      }
      summary.experiments += log.experiments.length;
      summary.decisiveDesigns += log.experiments.filter(event => event.decisiveByDesign).length;
      summary.resolvedExperiments += log.experiments.filter(event => event.resolvedByOutcome).length;
      summary.repeats += log.experiments.filter(event => event.repeated).length;
      summary.correctCounters += log.counterexamples.filter(event => event.correct).length;
    }
    return summary;
  }

  function exportRun(run) {
    const logs = run.logs.map(log => {
      const { selection, notice, ...facts } = log;
      const r = definition(log, run);
      return { ...facts, researcher: D.researchers[r.author], voice: r.voice || null, firstJudgment: log.attempts[0] || null,
        judgmentCount: log.attempts.length, experimentCount: log.experiments.length };
    });
    return { week: 4, version: 1, exportedAt: now(), startedAt: run.startedAt,
      endedAt: logs.length === D.reports.length ? current(run).endedAt : null,
      verdictLabels: E.stamps, summary: summarize(run), reports: logs };
  }

  return { KEY, LIVES, feedback, newLog, newRun, current, reportsFor, definition, stamp, counter, experiment, hint, refill, next, summarize, exportRun };
})(typeof module === 'undefined' ? Week4Data : require('./reports.js'),
   typeof module === 'undefined' ? Week4Engine : require('./engine.js'),
   typeof module === 'undefined' ? Week4Variants : require('./variants.js'));
if (typeof module !== 'undefined') module.exports = Week4Session;
