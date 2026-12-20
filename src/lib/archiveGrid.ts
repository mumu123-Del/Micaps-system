export const fields = {
  msl: ['海平面气压', 'hPa', 960, 1040, 4],
  t2: ['2 m 气温', 'degC', -40, 40, 5],
  u: ['10 m U 风', 'm/s', -30, 30, 5],
  v: ['10 m V 风', 'm/s', -30, 30, 5],
  z500: ['500 hPa 位势高度', 'gpm', 4800, 6000, 60],
} as const;
export type Field = keyof typeof fields;
export type ArchiveGrid = {
  unit?: string;
  wrap?: boolean;
  field: string;
  valid: string;
  lat: number;
  lon: number;
  dy: number;
  dx: number;
  width: number;
  height: number;
  values: (number | null)[];
};
export function sample(g: ArchiveGrid, lat: number, lon: number) {
  const relative=lon-g.lon;
  const periodic=g.wrap!==false;
  const offset=periodic?((relative%360)+360)%360:relative-Math.round(relative/360)*360;
  const i=periodic?Math.round(offset/g.dx)%g.width:Math.round(offset/g.dx);
  const j=Math.round((lat-g.lat)/g.dy);
  if(i<0||i>=g.width||j<0||j>=g.height)return null;
  return g.values[j*g.width+i]??null;
}
