import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // GitHub Pages 하위 경로(/matchum/)에서도 동작하도록 상대 경로로
  build: {
    outDir: 'dist',
    // 줄이지 않는다: CSS를 줄이면 변수 값의 글자(#FFFFFF가 #FFF로)가 바뀌어 getComputedStyle로 읽는 값이 달라지고,
    // 스크립트를 줄이면 함수 이름이 바뀐다. 화면과 동작을 원래 한 파일과 같게 둔다
    minify: false,
    cssMinify: false,
    modulePreload: { polyfill: false }, // 파일이 하나라 미리 불러오기 보조 코드가 필요 없다
  },
});
