export const fmt = (v: number, d = 3) => {
  const s = Math.abs(v) < 0.5 * 10 ** -d ? (0).toFixed(d) : Math.abs(v).toFixed(d);
  return (v < 0 && Number(s) !== 0 ? '−' : '') + s;
};

export function Sci({ v }: { v: number }) {
  if (!v) return <>0</>;
  const e = Math.floor(Math.log10(v));
  return (
    <>
      {(v / 10 ** e).toFixed(1)} × 10<sup>{e < 0 ? '−' : ''}{Math.abs(e)}</sup>
    </>
  );
}

/** 三位有效数字；过大时改用科学记数 */
export function Num({ v }: { v: number }) {
  const a = Math.abs(v);
  if (a < 1e-9) return <>0</>;
  const sign = v < 0 ? '−' : '';
  if (a >= 1e5) return <>{sign}<Sci v={a} /></>;
  return <>{sign}{a >= 100 ? Math.round(a).toString() : a.toPrecision(3)}</>;
}
