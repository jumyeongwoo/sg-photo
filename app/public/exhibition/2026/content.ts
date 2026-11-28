// 졸업전시 초대장·도록 페이지에 들어가는 내용. 문구나 일정이 바뀌면 이 파일만 고치면 된다.
export const EXHIBITION = {
  siteUrl: 'https://www.sg-photo.site',
  path: '/public/exhibition/2026/invitation',
  poster: '/exhibition/2026/poster.jpg',
  // 첫 화면 배경 (글자 없는 포스터 그래픽, 가운데 로고 포함)
  heroImage: '/exhibition/2026/hero.jpg',
  ogImage: '/exhibition/2026/og.jpg',
  // 포스터 로고에서 한 줄만 잘라 낸 Constellation 글자 (투명 PNG)
  wordmark: '/exhibition/2026/constellation-wordmark.png',

  year: 2026,
  title: 'Constellation',
  hostKo: '신구대학교 사진영상콘텐츠과',
  hostEn: 'Shingu College Photography & Visual Contents',

  // 날짜는 한국 시간 기준
  startDate: '2026-12-16',
  endDate: '2026-12-21',
  startLabel: { date: '2026. 12. 16', day: 'WED' },
  endLabel: { date: '12. 21', day: 'MON' },
  periodText: '2026. 12. 16 (수) — 12. 21 (월)',
  // 오픈식 시각: 카운트다운 기준이며, 이 시각이 지나면 도록이 공개된다
  openingAt: '2026-12-16T17:30:00+09:00',
  openingText: '12월 16일 (수) 오후 5시 30분',
  // 전시가 끝나는 시각 (마지막 날 다음 날 0시)
  closingAt: '2026-12-22T00:00:00+09:00',

  venueName: '갤러리 은',
  venueNameEn: 'Gallery Eun',
  venueAddress: '서울 종로구 인사동길 45-1',
  mapQuery: '갤러리은 서울 종로구 인사동길 45-1',
  // 지도 기본 좌표 (카카오맵이 주소로 다시 찾아 정확히 맞춤)
  venueLatLng: { lat: 37.57415, lng: 126.98505 },
  // 오시는 길 (갤러리 은 홈페이지 안내 기준)
  directions: [
    { kind: 'subway', label: '지하철', text: '3호선 안국역 6번 출구에서 도보 5분' },
    { kind: 'bus', label: '버스', text: '109 · 151 · 162 · 171 · 172 · 272 · 710 안국역 하차, 도보 5분' },
    { kind: 'parking', label: '주차', text: '전용 주차장이 없어 대중교통을 권합니다 (인근 안녕인사동·서인사마당 공영주차장)' },
  ],

  // 관람 시간·오프닝 등은 확정되면 채우면 화면에 나타남 (비워두면 숨김)
  hours: '' as string,
  opening: '오픈식 12. 16 (수) 오후 5:30' as string,

  // 도록 페이지 (쪽 이미지 정보는 catalogue/pages.ts)
  catalogue: {
    path: '/public/exhibition/2026/catalogue',
  },

  // 카카오톡 공유 메시지
  // 카카오 피드 메시지는 [이미지] → [제목 영역] → [일시·오픈식·장소] → [본문 2+2줄] → [버튼] 순서로 고정
  share: {
    title: '신구대학교 사진영상콘텐츠과',
    subtitle: '2026 졸업전시회 「Constellation」',
    // 본문: 카카오가 제목 2줄 + 설명 2줄까지만 보여줘서 두 문장을 나눠 담음
    // 카톡 말풍선은 한 줄에 17자 안팎, 굵은 줄·설명 각각 2줄까지만 보여서 초대의 글을 짧게 줄여 담음
    bodyTitle: '서로 다른 빛이 한 장면으로',
    bodyText: '사진과 영상으로 그린 별들의 성좌에\n여러분을 초대합니다.',
    items: [
      { label: '일시', value: '12.16(수) – 12.21(월)' },
      { label: '오픈식', value: '12.16(수) 오후 5:30' },
      { label: '장소', value: '인사동 갤러리 은' },
    ],
  },

  greeting: {
    eyebrow: 'Invitation',
    heading: ['저마다의 빛이 모여', '하나의 별자리가 됩니다'],
    body: [
      '서로 다른 자리에서 각자의 빛을 키워 온 우리가',
      '한 장면 안에서 처음으로 이어집니다.',
      '',
      '사진과 영상으로 그려 낸 작은 별들이',
      '하나의 성좌를 이루는 순간에 여러분을 초대합니다.',
    ],
    sign: '신구대학교 사진영상콘텐츠과 졸업예정자 일동',
  },
} as const;
