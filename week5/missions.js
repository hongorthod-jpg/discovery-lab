const Week5Data = (() => {
  'use strict';
  const abilities = {
    swim: { name: '헤엄', icon: '🌊' }, light: { name: '빛', icon: '💡' }, strong: { name: '힘', icon: '🪨' },
    fly: { name: '비행', icon: '🪽' }, fire: { name: '불', icon: '🔥' }
  };
  const monsters = {
    pond: { name: '퐁당', abilities: ['swim'] }, glint: { name: '반짝', abilities: ['light'] }, pebble: { name: '단단', abilities: ['strong'] },
    aqua: { name: '아쿠아곤', abilities: ['swim', 'strong'] }, wing: { name: '썬더윙', abilities: ['fly', 'light'] },
    magma: { name: '마그마록', abilities: ['fire', 'strong'] }, neon: { name: '네온프로그', abilities: ['swim', 'light'] },
    phoenix: { name: '피닉스', abilities: ['fire', 'fly'] }, crystal: { name: '크리스탈론', abilities: ['strong', 'light'] }
  };
  const all = Object.keys(abilities), crew = ['aqua', 'wing', 'magma', 'neon', 'phoenix', 'crystal'];
  const missions = [
    { id: 1, name: '첫 원정', instruction: '문을 여는 능력을 알아내세요. 하루에 두 마리까지 보낼 수 있어요.',
      monsters: ['pond', 'glint', 'pebble'], abilities: all.slice(0, 3), slots: 2, initial: [] },
    { id: 2, name: '수수께끼 문', instruction: '어떤 세 마리를 함께 보내면 문을 여는 능력을 알아낼 수 있을까요?',
      monsters: crew, abilities: all, slots: 3, initial: [] },
    { id: 3, name: '지난 원정 기록', instruction: '어제 피닉스가 다녀왔어요. 오늘은 두 마리까지!',
      monsters: crew, abilities: all, slots: 2, initial: [{ day: 0, monster: 'phoenix', open: false }] },
    { id: 4, name: '작전 검토관', instruction: '어떤 결과가 와도 답을 알 수 있는 계획인지 살펴보세요.',
      monsters: crew, abilities: all, slots: 0, initial: [] }
  ];
  const authors = { grubak: '그루박', leafy: '리피', octo: '옥토박사', kris: '크리스' };
  const plans = [
    { id: 'A', author: 'grubak', quote: '이 세 마리면 알 수 있어!', monsters: ['aqua', 'wing', 'neon'] },
    { id: 'B', author: 'leafy', quote: '헤엄, 빛, 힘을 골고루 보낼게요.', monsters: ['aqua', 'neon', 'crystal'] },
    { id: 'C', author: 'octo', quote: '이 계획이면 틀림없어!', monsters: ['aqua', 'wing', 'phoenix'] },
    { id: 'D', author: 'kris', quote: '음… 이 정도로 될까?', monsters: ['magma', 'wing', 'crystal'] },
    { id: 'E', author: 'leafy', quote: '네 마리나 보내니까 확실하겠지!', monsters: ['aqua', 'neon', 'phoenix', 'crystal'] }
  ];
  // 실제 문을 열어 원정 결과를 만들 때 사용하는 장치 설정.
  const answers = { 1: 'strong', 2: 'fire', 3: 'swim' };
  const demoAnswers = { A: 'strong', B: 'fly', C: 'strong', D: 'swim', E: 'fire' };
  return { abilities, monsters, missions, plans, authors, answers, demoAnswers };
})();
if (typeof module !== 'undefined') module.exports = Week5Data;
