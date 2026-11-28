/* 새 게임을 고를 때만 난수를 사용한다. 실험과 판정은 저장된 문제로 계산한다. */
const DiscoveryReplay = (() => {
  'use strict';
  function pick(options) {
    if (!options.length) throw new Error('선택할 문제가 없습니다.');
    return options[Math.floor(Math.random() * options.length)];
  }
  function shuffled(values) {
    const list = values.slice();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  function permutations(values) {
    if (!values.length) return [[]];
    return values.flatMap((value, i) => permutations(values.filter((_, j) => i !== j))
      .map(rest => [value, ...rest]));
  }

  // 1~3주차의 단일 저장 칸. 다른 탭에서 새로 시작한 뒤 예전 탭이 이전 기록을 되살리지 않게 한다.
  function latestSlot(key) {
    let lastRead = null;
    function runId(raw) {
      try { return JSON.parse(raw)?.run?.id; } catch { return undefined; }
    }
    function superseded(raw) { return raw !== lastRead && runId(raw) !== runId(lastRead); }
    window.addEventListener('storage', event => {
      if ((event.key === key || event.key === null) && superseded(event.newValue)) location.reload();
    });
    function clear() {
      localStorage.removeItem(key);
      lastRead = null;
    }
    return {
      read() { lastRead = localStorage.getItem(key); return JSON.parse(lastRead); },
      write(state, replacing) {
        try {
          if (superseded(localStorage.getItem(key))) { location.reload(); return; }
          const raw = JSON.stringify(state);
          localStorage.setItem(key, raw);
          lastRead = raw;
        } catch {
          if (replacing) { try { clear(); } catch {} }
        }
      },
      clear
    };
  }
  return { pick, shuffled, permutations, latestSlot };
})();
if (typeof module !== 'undefined') module.exports = DiscoveryReplay;
