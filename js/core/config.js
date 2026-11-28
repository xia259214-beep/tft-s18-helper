/* 云顶助手 · 站点配置（分享码优先取 nav.js 暴露的运行时值） */
export const SHARECODE =
  (typeof window !== 'undefined' && (window.TFT_DEFAULT_SHARECODE || window.TFT_SHARECODE)) ||
  'WMGGSW3OBW';

export const DDRAGON = 'https://ddragon.leagueoflegends.com/cdn/16.22.1/img/champion/';

export const APP = {
  name: '云顶助手',
  season: 'S18',
  seasonName: '自然之力',
  shareHost: 'https://tft-s18-helper.app.workbuddy.host'
};
