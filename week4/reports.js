/* 공개 보고서와 추가 실험 장치의 실제 법칙. 판정 엔진에는 공개 보고서만 전달한다. */
const Week4Data = (() => {
  'use strict';

  const fields = {
    light: { name: '조명', values: ['빨강', '파랑'] },
    temp: { name: '온도', values: ['낮음', '높음'] },
    wind: { name: '바람', values: ['약함', '강함'] }
  };
  const parts = ['배터리', '모터', '센서', '제어 칩'];
  const waters = [50, 100, 150];
  const any = '상관없음';
  const researchers = { grubak: '그루박', octo: '옥토박사', leafy: '리피', kris: '크리스' };
  const subjects = { ore: '광석', robot: '로봇', plant: '식물' };

  function ore(light, temp, wind) {
    return wind === undefined ? { light, temp } : { light, temp, wind };
  }
  const row = (input, result) => ({ input, result });
  const blue = '이 광석은 파란빛을 받으면 빛납니다.';
  const reports = [
    {
      id: 1, kind: 'ore', author: 'grubak', fields: ['light', 'temp'],
      claim: '이 광석은 온도가 높을 때 빛납니다.', model: ore(any, '높음'),
      records: [row(ore('파랑', '높음'), true), row(ore('빨강', '높음'), true)]
    },
    {
      id: 2, kind: 'ore', author: 'octo', fields: ['light', 'temp'],
      claim: blue, model: ore('파랑', any),
      records: [row(ore('파랑', '높음'), true), row(ore('빨강', '낮음'), false)]
    },
    {
      id: 3, kind: 'ore', author: 'leafy', fields: ['light', 'temp'],
      claim: blue, model: ore('파랑', any),
      records: [row(ore('파랑', '높음'), true), row(ore('파랑', '낮음'), false)]
    },
    {
      id: 4, kind: 'robot', author: 'kris',
      claim: '모터가 고장 났습니다.', model: '모터',
      records: [row({ parts: ['배터리', '모터'] }, true)]
    },
    {
      id: 5, kind: 'plant', author: 'grubak',
      claim: '150mL를 주는 것이 가장 좋습니다.', model: 150,
      records: [row({ water: 50 }, 2), row({ water: 100 }, 6)]
    },
    {
      id: 6, kind: 'plant', author: 'leafy',
      claim: '50mL를 주는 것이 가장 좋습니다.', model: 50,
      records: [row({ water: 50 }, 7), row({ water: 100 }, 4), row({ water: 150 }, 2)]
    },
    {
      id: 7, kind: 'ore', author: 'kris', fields: ['light', 'temp', 'wind'],
      claim: '빨간빛을 받으면 빛납니다.', model: ore('빨강', any, any),
      records: [row(ore('빨강', '높음', '약함'), true), row(ore('파랑', '높음', '약함'), true)]
    },
    {
      id: 8, kind: 'ore', author: 'leafy', fields: ['light', 'temp', 'wind'],
      claim: '강한 바람이 불면 빛납니다.', model: ore(any, any, '강함'),
      voice: '내가 오래 연구했어! 확실해!',
      records: [row(ore('파랑', '높음', '강함'), true), row(ore('빨강', '높음', '강함'), true),
        row(ore('빨강', '낮음', '약함'), false)]
    },
    {
      id: 9, kind: 'robot', author: 'octo',
      claim: '잘 모르겠지만… 아마 제어 칩이 고장 난 것 같아.', model: '제어 칩',
      records: [row({ parts: ['배터리'] }, false), row({ parts: ['모터'] }, false), row({ parts: ['센서'] }, false)]
    }
  ];

  // 같은 장치에 같은 조건을 넣으면 언제나 같은 결과가 나온다.
  const worlds = {
    1: ore(any, '높음'), 2: ore(any, '높음'), 3: ore(any, '높음'), 4: '모터',
    5: { 50: 2, 100: 6, 150: 3 }, 6: { 50: 7, 100: 4, 150: 2 },
    7: ore(any, '높음', any), 8: ore(any, any, '강함'), 9: '제어 칩'
  };
  return { fields, parts, waters, any, researchers, subjects, reports, worlds };
})();
if (typeof module !== 'undefined') module.exports = Week4Data;
