/* SVG 아이콘 문자열. 여러 곳에서 쓰는 같은 그림은 여기 한 벌만 둔다 */
const PLAY_ICON='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4v12l10-6z" fill="currentColor"/></svg>'; // 시뮬레이션 재생 단추(공식 시트의 다른 공식, 주요 공식, 타이머 연습)
/* 테마 단추: 지금 테마의 아이콘 */
const THEME_ICON={auto:'<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor"/></svg>',
  light:'<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.6" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4"/></g></svg>',
  dark:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 12.6A6.5 6.5 0 0 1 7.4 4.5a6.5 6.5 0 1 0 8.1 8.1z" fill="currentColor" transform="translate(.86 -.86)"/></svg>'};
/* 토스트 앞의 모드 아이콘 */
const TOAST_IC={eye:'<svg viewBox="0 0 20 20"><path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="10" cy="10" r="2.3" fill="currentColor"/></svg>',
  flag:'<svg viewBox="0 0 20 20"><path d="M5 17.5V3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M5 3.5h9.5l-2.2 3.2 2.2 3.3H5z" fill="currentColor"/></svg>',
  mic:'<svg viewBox="0 0 20 20"><rect x="7.2" y="2.5" width="5.6" height="9.5" rx="2.8" fill="currentColor"/><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'};

export { PLAY_ICON, THEME_ICON, TOAST_IC };
