/* 실험 기록으로만 보고서를 심사한다. 이 모듈은 실제 법칙 표를 읽지 않는다. */
'use strict';
const Week4Engine = (({ fields, parts, waters, any }) => {

  const stamps = { trust: '믿을 수 있다', open: '아직 알 수 없다', refute: '틀렸다' };

  function combinations(keys, includeAny) {
    let combinations = [{}];
    for (const key of keys) {
      const values = includeAny ? [...fields[key].values, any] : fields[key].values;
      combinations = combinations.flatMap(prefix => values.map(value => ({ ...prefix, [key]: value })));
    }
    return combinations;
  }

  function allLaws(keys) {
    return combinations(keys, true).filter(law => keys.some(key => law[key] !== any));
  }

  function allInputs(report) {
    if (report.kind === 'ore') return combinations(report.fields, false);
    if (report.kind === 'plant') return waters.map(water => ({ water }));
    let sets = [[]];
    for (const part of parts) sets = [...sets, ...sets.map(set => [...set, part])];
    return sets.slice(1).map(parts => ({ parts }));
  }

  // 부품을 누른 순서는 증거가 아니다. 입력을 저장할 때 한 순서로 정리한다.
  function normalize(report, input) {
    if (!input) return null;
    if (report.kind === 'plant') return waters.includes(input.water) ? { water: input.water } : null;
    if (report.kind === 'robot') {
      if (!Array.isArray(input.parts) || !input.parts.length) return null;
      const chosen = parts.filter(part => input.parts.includes(part));
      return chosen.length === input.parts.length ? { parts: chosen } : null;
    }
    if (!report.fields.every(key => fields[key].values.includes(input[key]))) return null;
    return Object.fromEntries(report.fields.map(key => [key, input[key]]));
  }

  function sameInput(report, a, b) {
    if (report.kind === 'plant') return a.water === b.water;
    if (report.kind === 'robot') return a.parts.length === b.parts.length && a.parts.every(p => b.parts.includes(p));
    return report.fields.every(key => a[key] === b[key]);
  }

  function predict(report, model, input) {
    if (report.kind === 'plant') return model[input.water];
    if (report.kind === 'robot') return input.parts.includes(model);
    return report.fields.every(key => model[key] === any || model[key] === input[key]);
  }

  function dataError(report, reason) {
    throw new Error(`보고서 ${report.id} 데이터 오류 — ${reason}`);
  }

  function candidates(report, records) {
    const models = report.kind === 'ore' ? allLaws(report.fields) : parts;
    const consistent = models.filter(model => records.every(row => predict(report, model, row.input) === row.result));
    if (!consistent.length) dataError(report, '모든 기록에 맞는 후보가 없습니다.');
    return consistent;
  }

  function harvests(report, records) {
    const seen = new Map();
    for (const { input, result } of records) {
      if (!waters.includes(input.water) || !Number.isInteger(result) || result < 0) dataError(report, '잘못된 재배 기록');
      if (seen.has(input.water) && seen.get(input.water) !== result) dataError(report, '같은 조건에서 다른 수확량');
      seen.set(input.water, result);
    }
    if (seen.size === waters.length) {
      const values = [...seen.values()];
      if (values.filter(v => v === Math.max(...values)).length !== 1) dataError(report, '최고 수확량이 동률입니다.');
    }
    return seen;
  }

  function assess(report, records) {
    if (report.kind === 'plant') {
      const seen = harvests(report, records);
      const claimed = seen.get(report.model);
      let verdict = 'open';
      if (seen.has(report.model) && [...seen.values()].some(yieldCount => yieldCount > claimed)) verdict = 'refute';
      else if (seen.size === waters.length) verdict = 'trust';
      return { verdict, candidateCount: null };
    }
    const remaining = candidates(report, records);
    const fits = report.kind === 'robot' ? remaining.includes(report.model)
      : remaining.some(law => report.fields.every(key => law[key] === report.model[key]));
    const verdict = !fits ? 'refute' : remaining.length === 1 ? 'trust' : 'open';
    return { verdict, candidateCount: remaining.length };
  }

  function isCounterexample(report, records, index) {
    const row = records[index];
    if (!row) return false;
    if (report.kind === 'plant') {
      const baseline = records.find(r => r.input.water === report.model);
      return Boolean(baseline && row.result > baseline.result);
    }
    return predict(report, report.model, row.input) !== row.result;
  }

  function decisiveDesign(report, records, input) {
    if (records.some(row => sameInput(report, row.input, input))) return false;
    if (report.kind === 'plant') {
      // 마지막 물의 양까지 재면 어느 쪽이 더 많이 열리든 비교가 끝난다 (최고 동률 없음).
      return new Set([...records.map(row => row.input.water), input.water]).size === waters.length;
    }
    const possible = new Set(candidates(report, records).map(model => predict(report, model, input)));
    return [...possible].every(result => assess(report, [...records, { input, result }]).verdict !== 'open');
  }

  return { stamps, allLaws, allInputs, normalize, sameInput, predict, candidates, assess, isCounterexample, decisiveDesign };
})(typeof module === 'undefined' ? Week4Data : require('./reports.js'));
if (typeof module !== 'undefined') module.exports = Week4Engine;
