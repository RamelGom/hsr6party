# 아집의 기묘한 여정 (붕괴: 스타레일 비공식 팬사이트)

- `index.html` 편성 사이트
- `admin-luciell.html` 관리자 설정 (주소: /admin-luciell) (GitHub 토큰으로 `stages.json` 저장)
- `stages.json` 스테이지·특별 캐릭터·밴 설정
- `functions/api/build.js` 아이디 저장 API (Cloudflare Pages Functions + D1)
- `img/` 캐릭터 아이콘 (HoYoverse 붕괴: 스타레일 게임 에셋, 비상업 팬 사이트용)

## Cloudflare 설정
1. Workers & Pages > D1 에서 데이터베이스 생성 (이름 예: hsr6party)
2. Pages 프로젝트 > 설정 > 바인딩 > D1 데이터베이스 추가, 변수 이름 `DB`
3. 다시 배포하면 아이디 저장이 켜져요 (표는 처음 저장할 때 자동으로 만들어져요)
