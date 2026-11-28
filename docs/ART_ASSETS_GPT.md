# Discovery Lab v0.1 — GPT 이미지 에셋 연동 안내

상태: 이미지 14종을 별도 ZIP으로 제작 완료했으나 현재 이 커밋에는 이미지 바이너리가 포함되어 있지 않습니다. 사용자가 전달하는 `discovery_lab_assets_v0.1.zip`을 사용하세요.

## 파일 구조

- assets/backgrounds/bg_crash.webp, bg_lab.webp, bg_launch.webp — 1280×720
- assets/characters/pico_normal.png, pico_happy.png, pico_thinking.png, pico_confused.png, pico_surprised.png — 512×512 투명 PNG
- assets/crystals/crystal_a_off.png, crystal_a_on.png, crystal_b_off.png, crystal_b_on.png — 512×512 투명 PNG
- assets/equipment/reactor.png — 768×768 투명 PNG
- assets/ui/logo.png — 1024×430 투명 PNG

## 적용

ZIP의 assets/ 폴더를 저장소 루트에 복사하세요. 기존 코드는 보존하고 상대경로로 연동하세요. 이미지 로딩 실패 시 기존 CSS/SVG 대체 표시를 유지하세요. 빈 실험 장치 위에 광석을 별도 레이어로 합성하세요. 각 광석의 on/off는 동일한 형상이며 밝기만 달라집니다. CSS drop-shadow로 발광 차이를 강화할 수 있습니다. 조명색과 광석의 발광 판정을 혼동하지 마세요. 실험 규칙, 평가 및 게임 로직을 이미지 적용 때문에 변경하지 마세요. 버튼, 선택지, 말풍선은 HTML/CSS로 유지하세요.

## 품질 및 한계

콘셉트 시트에서 분리하고 배경을 제거한 프로토타입입니다. 출력 규격은 리샘플링한 해상도이며 일부 가장자리와 PICO 포즈 정렬은 실제 화면에서 확인해야 합니다. ZIP에 포함된 README_ASSETS.md와 ASSET_MANIFEST.json을 참고하세요. 기존 파일을 무단 덮어쓰지 말고, 이미지 적용 전후 테스트 후 커밋하세요.
