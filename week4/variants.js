/* 원본 보고서의 비교 관계를 유지하며 조건, 주장, 공개 기록을 함께 바꾼다. */
const Week4Variants = ((D, E, R) => {
  'use strict';

  function relabel(values) {
    const labels = R.shuffled(values);
    return Object.fromEntries(values.map((value, i) => [value, labels[i]]));
  }
  function transform(base) {
    let model, world, records;
    if (base.kind === 'ore') {
      const axes = relabel(base.fields);
      const labels = {};
      for (const k of base.fields) {
        const values = R.shuffled(D.fields[axes[k]].values);
        labels[k] = Object.fromEntries(D.fields[k].values.map((value, i) => [value, values[i]]));
      }
      const change = input => Object.fromEntries(base.fields.map(k =>
        [axes[k], input[k] === D.any ? D.any : labels[k][input[k]]]));
      model = change(base.model);
      world = change(D.worlds[base.id]);
      records = base.records.map(row => ({ input: change(row.input), result: row.result }));
    } else if (base.kind === 'robot') {
      const parts = relabel(D.parts);
      model = parts[base.model];
      world = parts[D.worlds[base.id]];
      records = base.records.map(row => ({
        input: E.normalize(base, { parts: row.input.parts.map(p => parts[p]) }), result: row.result
      }));
    } else {
      const waters = relabel(D.waters), offset = R.pick([0, 1, 2]);
      model = waters[base.model];
      world = Object.fromEntries(D.waters.map(w => [waters[w], D.worlds[base.id][w] + offset]));
      records = base.records.map(row => ({ input: { water: waters[row.input.water] }, result: row.result + offset }));
    }
    const report = { kind: base.kind, model, records: R.shuffled(records) };
    if (base.fields) report.fields = base.fields.slice();
    report.claim = claimText(report);
    return { report, world };
  }

  function claimText(report) {
    const model = report.model;
    if (report.kind === 'plant') return model + 'mL를 주는 것이 가장 좋습니다.';
    if (report.kind === 'robot') return model + (model === '제어 칩' ? '이' : '가') + ' 고장 났습니다.';
    const clauses = { 빨강: '빨간빛을 받을 때', 파랑: '파란빛을 받을 때', 낮음: '온도가 낮을 때',
      높음: '온도가 높을 때', 약함: '약한 바람이 불 때', 강함: '강한 바람이 불 때' };
    const terms = report.fields.map(k => model[k]).filter(value => value !== D.any);
    return '이 광석은 ' + terms.map(value => clauses[value]).join(', ') + ' 빛납니다.';
  }

  // 보류 보고서의 실제 장치는 공개 기록과 양립하는 것 중에서만 고른다.
  function openWorld(report, supports) {
    if (report.kind === 'plant') {
      const seen = Object.fromEntries(report.records.map(row => [row.input.water, row.result]));
      const yields = Object.values(seen), highest = Math.max(...yields);
      const lower = Array.from({ length: highest }, (_, i) => i).filter(n => !yields.includes(n));
      return { ...seen, [report.model]: supports ? highest + R.pick([1, 2]) : R.pick(lower) };
    }
    if (supports) return report.model;
    return R.pick(E.candidates(report, report.records).filter(candidate => report.kind === 'robot'
      ? candidate !== report.model : report.fields.some(k => candidate[k] !== report.model[k])));
  }

  function orderCases(groups, previous) {
    // 남은 개수가 가장 많은 도장도 배치할 수 있도록, 막히면 한 칸만 되돌아간다.
    function arrange(slot) {
      if (slot === D.reports.length) return [];
      for (const verdict of R.shuffled(Object.keys(groups))) {
        if (!groups[verdict].length || previous?.[slot] === verdict) continue;
        const item = groups[verdict].pop();
        const tail = arrange(slot + 1);
        if (tail) return [item, ...tail];
        groups[verdict].push(item);
      }
      return null;
    }
    const ordered = arrange(0);
    if (!ordered) throw new Error('이전 도장과 다른 보고서 묶음을 만들 수 없습니다.');
    return ordered;
  }

  function generate(previousReports) {
    const groups = { trust: [], open: [], refute: [] };
    for (const base of R.shuffled(D.reports)) {
      const item = transform(base);
      groups[E.assess(item.report, item.report.records).verdict].push(item);
    }
    groups.open.forEach((item, i) => { item.world = openWorld(item.report, i < 2); });
    // 각 연구원에게 맞는 주장과 틀린 주장, 서로 다른 최초 도장을 하나씩 배정한다.
    const authors = R.shuffled(Object.keys(D.researchers));
    groups.open.forEach((item, i) => {
      item.report.author = authors[i];
      const partner = i < 2 ? groups.refute[i] : groups.trust[i - 2];
      partner.report.author = authors[i];
    });
    groups.trust[2].report.author = R.pick(authors);
    groups.open = R.shuffled(groups.open);
    const previous = previousReports?.map(r => E.assess(r, r.records).verdict);
    const ordered = orderCases(groups, previous);
    const reports = [], worlds = {};
    ordered.forEach(({ report, world }, i) => {
      report.id = i + 1;
      if (report.id === 8) report.voice = '내가 오래 연구했어! 확실해!';
      if (report.id === 9) report.voice = '잘 모르겠지만… 내 생각에는 그런 것 같아.';
      reports.push(report);
      worlds[report.id] = world;
    });
    return { reports, worlds };
  }
  return { generate };
})(typeof module === 'undefined' ? Week4Data : require('./reports.js'),
   typeof module === 'undefined' ? Week4Engine : require('./engine.js'),
   typeof module === 'undefined' ? DiscoveryReplay : require('../replay.js'));
if (typeof module !== 'undefined') module.exports = Week4Variants;
