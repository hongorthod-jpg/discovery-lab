const Week5Data = (() => {
  'use strict';
  const abilities = {
    swim: { name: '헤엄', icon: '🌊' }, light: { name: '빛', icon: '💡' }, strong: { name: '힘', icon: '🪨' },
    fly: { name: '비행', icon: '🪽' }, fire: { name: '불', icon: '🔥' }
  };
  const monsters = {
    pond: { name: '퐁당', abilities: ['swim'] }, glint: { name: '반짝', abilities: ['light'] },
    pebble: { name: '단단', abilities: ['strong'] }, ember: { name: '불씨', abilities: ['fire'] },
    aqua: { name: '아쿠아곤', abilities: ['swim', 'strong'] }, wing: { name: '썬더윙', abilities: ['fly', 'light'] },
    magma: { name: '마그마록', abilities: ['fire', 'strong'] }, neon: { name: '네온프로그', abilities: ['swim', 'light'] },
    phoenix: { name: '피닉스', abilities: ['fire', 'fly'] }, crystal: { name: '크리스탈론', abilities: ['strong', 'light'] }
  };
  const crew = ['aqua', 'wing', 'magma', 'neon', 'phoenix', 'crystal'];
  const all = Object.keys(abilities);
  const authors = { grubak: '그루박', leafy: '리피', octo: '옥토박사', kris: '크리스' };
  function row(first, second, open, quote) {
    const record = { team: [first, second], open };
    if (quote) record.quote = quote;
    return record;
  }
  const missions = [
    { id: 1, kind: 'cave', name: '첫 번째 동굴', instruction: '동굴을 여는 능력을 알아내세요. 꼭 두 마리가 함께 가요.',
      monsters: ['pond', 'glint', 'pebble', 'ember'], abilities: ['swim', 'light', 'strong', 'fire'] },
    { id: 2, kind: 'cave', name: '수정 동굴', instruction: '두 마리를 골라 보내고, 팀들의 결과를 비교해 보세요.', monsters: crew, abilities: all },
    { id: 3, kind: 'journal', name: '원정 일지 심사', instruction: '대장의 일지를 읽고, 어느 순간에 답을 알 수 있는지 판단해요.', monsters: crew, abilities: all },
    { id: 4, kind: 'case', name: '마지막 두 가능성', instruction: '지난 원정 기록부터 살펴봐요. 어떤 팀을 보내면 두 가능성을 구별할까요?', monsters: crew, abilities: all },
    { id: 5, kind: 'review', name: '원정 검토관', instruction: '대장이 고른 팀이 열려도, 안 열려도 답을 알 수 있을까요?',
      monsters: crew, abilities: all, initial: [row('wing', 'neon', false)] },
    { id: 6, kind: 'cave', name: '전설의 동굴', instruction: '이번 동굴은 힌트 없이 도전해요.', monsters: crew, abilities: all }
  ];
  const journals = [
    { id: 1, author: 'leafy', records: [row('aqua', 'neon', false), row('wing', 'crystal', false)] },
    { id: 2, author: 'grubak', records: [row('neon', 'crystal', true, '헤엄 덕분이야!'), row('wing', 'phoenix', true)] },
    { id: 3, author: 'octo', records: [row('magma', 'phoenix', true), row('aqua', 'neon', false),
      row('neon', 'crystal', false, '세 번이나 했으니 확실해!'), row('aqua', 'wing', true)] },
    { id: 4, author: 'kris', records: [row('aqua', 'wing', false, '음… 이걸로 될까?')] }
  ];
  const cases = [
    { id: 1, initial: [row('aqua', 'crystal', false)] },
    { id: 2, initial: [row('neon', 'crystal', true), row('phoenix', 'magma', false)] }
  ];
  const proposals = [
    { id: 1, author: 'grubak', quote: '힘도 불도 다 확인하니까 완벽해!', team: ['magma', 'crystal'] },
    { id: 2, author: 'leafy', quote: '이 팀이면 확실히 알 수 있어!', team: ['aqua', 'neon'], prediction: true },
    { id: 3, author: 'kris', quote: '음… 이걸로 될까?', team: ['phoenix', 'wing'] },
    { id: 4, author: 'octo', quote: '이 팀이면 틀림없어!', team: ['aqua', 'magma'] }
  ];
  // 고정 장치로 관측을 만들 때만 읽는다. 나머지 세 동굴에는 사전에 정한 답이 없다.
  const settings = { caseAnswers: { 1: 'fly', 2: 'swim' }, demoAbility: 'strong' };
  return { abilities, monsters, authors, missions, journals, cases, proposals, settings };
})();
if (typeof module !== 'undefined') module.exports = Week5Data;
