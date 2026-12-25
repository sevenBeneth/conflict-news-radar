// 固定观察区（南、北、西、东）。仅表示地理范围，不推断目标与冲突有关。
const areas = [
  [40, 50, 27, 41], // 黑海及周边
  [29, 37, 30, 38], // 东地中海
  [11, 29, 32, 46], // 红海及亚丁湾西部
  [23, 31, 48, 59], // 波斯湾及霍尔木兹海峡
] as const;
export const flightLimit = 80;
export const vesselLimit = 40;
export const areaSql = '(' + areas.map(([s,n,w,e]) =>
  `(latitude BETWEEN ${s} AND ${n} AND longitude BETWEEN ${w} AND ${e})`).join(' OR ') + ')';

// 按观察区轮流选取，避免单个机场占满名额。
export function regionalSample<T extends {latitude: number | null; longitude: number | null}>(rows: T[], limit: number) {
  const groups = areas.map(() => [] as T[]);
  for (const row of rows) {
    const {latitude: lat, longitude: lon} = row;
    if (lat == null || lon == null) continue;
    const i = areas.findIndex(([s,n,w,e]) => lat >= s && lat <= n && lon >= w && lon <= e);
    if (i >= 0 && groups[i].length < limit) groups[i].push(row);
  }
  const result: T[] = [];
  for (let i=0; i<limit; i++) {
    for (const group of groups) {
      if (group[i]) result.push(group[i]);
      if (result.length === limit) return result;
    }
  }
  return result;
}
