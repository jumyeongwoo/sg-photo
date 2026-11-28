// 도록 쪽 이미지 정보 (서버 전용: catalogue/page.tsx에서만 불러서 오픈식 이후에만 화면에 넘김)
// PDF를 받으면 쪽마다 001.jpg, 002.jpg … 로 변환해 public{dir}/ 에 넣고 아래 값을 채운다.
// dir 이름에 임의 문자열을 붙여, 오픈식 전에 주소를 짐작해 미리 보는 일을 막는다.
export const CATALOGUE_PAGES = {
  dir: '',
  count: 0,
  width: 0,
  height: 0,
};
