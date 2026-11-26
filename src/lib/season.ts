// The season the home page dresses for. From 15 Oct to 17 Nov it is Halloween, and from 18 Nov to
// 30 Nov Thanksgiving (US Thanksgiving falls between the 22nd and the 28th). ?season=halloween or
// ?season=thanksgiving previews either one any day. The why scene and the tracker chat both ask here,
// so they always change together, and the why scene's own script keeps the same dates for Spline's
// preview, which has no page to ask.
export type Season = 'halloween' | 'thanksgiving';

const SEASONS: readonly Season[] = ['halloween', 'thanksgiving'];

export function currentSeason(): Season | null {
  const asked = new URLSearchParams(location.search).get('season');
  if (asked && (SEASONS as readonly string[]).includes(asked)) return asked as Season;
  const today = new Date();
  const month = today.getMonth();
  const day = today.getDate();
  if ((month === 9 && day >= 15) || (month === 10 && day <= 17)) return 'halloween';
  if (month === 10 && day >= 18) return 'thanksgiving';
  return null;
}
