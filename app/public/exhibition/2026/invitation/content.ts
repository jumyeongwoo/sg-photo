// 초대장에 들어가는 내용. 문구나 일정이 바뀌면 이 파일만 고치면 된다.
export const EXHIBITION = {
  siteUrl: 'https://www.sg-photo.site',
  path: '/public/exhibition/2026/invitation',
  poster: '/exhibition/2026/poster.jpg',
  ogImage: '/exhibition/2026/og.jpg',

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

  venueName: '갤러리 은',
  venueNameEn: 'Gallery Eun',
  venueAddress: '서울 종로구 인사동길 45-1',
  mapQuery: '갤러리은 서울 종로구 인사동길 45-1',

  // 관람 시간·오프닝 등은 확정되면 채우면 화면에 나타남 (비워두면 숨김)
  hours: '' as string,
  opening: '' as string,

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
    sign: '신구대학교 사진영상콘텐츠과 졸업생 일동',
  },
} as const;
