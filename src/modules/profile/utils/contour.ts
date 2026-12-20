export interface ContourPoint {
  x: number; // normalized [0, numCols - 1]
  y: number; // normalized [0, numRows - 1]
}

export interface ContourPolyline {
  value: number;
  points: ContourPoint[];
}

interface RawSegment {
  p1: ContourPoint;
  p2: ContourPoint;
}

function interp(v1: number, v2: number, target: number): number {
  const denom = v2 - v1;
  if (Math.abs(denom) < 1e-9) return 0.5;
  const t = (target - v1) / denom;
  return Math.max(0, Math.min(1, t));
}

/**
 * Extract stitched polylines for a given target isoline value from grid[col][row].
 * col: 0..numCols-1 (time index)
 * row: 0..numRows-1 (vertical level index)
 */
export function extractIsolines(
  grid: number[][],
  target: number
): ContourPolyline[] {
  const numCols = grid.length;
  if (numCols < 2) return [];
  const numRows = grid[0].length;
  if (numRows < 2) return [];

  const segments: RawSegment[] = [];

  for (let i = 0; i < numCols - 1; i++) {
    for (let j = 0; j < numRows - 1; j++) {
      // Cell corners:
      // bl (i, j), br (i+1, j), tr (i+1, j+1), tl (i, j+1)
      const bl = grid[i][j];
      const br = grid[i + 1][j];
      const tr = grid[i + 1][j + 1];
      const tl = grid[i][j + 1];

      if (
        !Number.isFinite(bl) ||
        !Number.isFinite(br) ||
        !Number.isFinite(tr) ||
        !Number.isFinite(tl)
      ) {
        continue;
      }

      // Bitmask: bit0=bl, bit1=br, bit2=tr, bit3=tl
      let code = 0;
      if (bl >= target) code |= 1;
      if (br >= target) code |= 2;
      if (tr >= target) code |= 4;
      if (tl >= target) code |= 8;

      if (code === 0 || code === 15) continue;

      // Edge midpoints:
      // 0: bottom (bl -> br)
      // 1: right  (br -> tr)
      // 2: top    (tl -> tr)
      // 3: left   (bl -> tl)
      const edgePt = (edge: number): ContourPoint => {
        switch (edge) {
          case 0:
            return { x: i + interp(bl, br, target), y: j };
          case 1:
            return { x: i + 1, y: j + interp(br, tr, target) };
          case 2:
            return { x: i + interp(tl, tr, target), y: j + 1 };
          case 3:
          default:
            return { x: i, y: j + interp(bl, tl, target) };
        }
      };

      const addSeg = (e1: number, e2: number) => {
        segments.push({ p1: edgePt(e1), p2: edgePt(e2) });
      };

      switch (code) {
        case 1:
        case 14:
          addSeg(3, 0);
          break;
        case 2:
        case 13:
          addSeg(0, 1);
          break;
        case 3:
        case 12:
          addSeg(3, 1);
          break;
        case 4:
        case 11:
          addSeg(1, 2);
          break;
        case 5: {
          const center = (bl + br + tr + tl) * 0.25;
          if (center >= target) {
            addSeg(3, 2);
            addSeg(0, 1);
          } else {
            addSeg(3, 0);
            addSeg(1, 2);
          }
          break;
        }
        case 6:
        case 9:
          addSeg(0, 2);
          break;
        case 7:
        case 8:
          addSeg(3, 2);
          break;
        case 10: {
          const center = (bl + br + tr + tl) * 0.25;
          if (center >= target) {
            addSeg(3, 0);
            addSeg(1, 2);
          } else {
            addSeg(3, 2);
            addSeg(0, 1);
          }
          break;
        }
      }
    }
  }

  return stitchSegments(segments, target);
}

function distSq(a: ContourPoint, b: ContourPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function stitchSegments(
  segments: RawSegment[],
  value: number
): ContourPolyline[] {
  const used = new Uint8Array(segments.length);
  const polylines: ContourPolyline[] = [];
  const EPS = 1e-5;

  for (let s = 0; s < segments.length; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const chain: ContourPoint[] = [segments[s].p1, segments[s].p2];

    let extended = true;
    while (extended) {
      extended = false;
      const head = chain[0];
      const tail = chain[chain.length - 1];

      for (let k = 0; k < segments.length; k++) {
        if (used[k]) continue;
        const seg = segments[k];
        if (distSq(tail, seg.p1) < EPS) {
          chain.push(seg.p2);
          used[k] = 1;
          extended = true;
          break;
        }
        if (distSq(tail, seg.p2) < EPS) {
          chain.push(seg.p1);
          used[k] = 1;
          extended = true;
          break;
        }
        if (distSq(head, seg.p2) < EPS) {
          chain.unshift(seg.p1);
          used[k] = 1;
          extended = true;
          break;
        }
        if (distSq(head, seg.p1) < EPS) {
          chain.unshift(seg.p2);
          used[k] = 1;
          extended = true;
          break;
        }
      }
    }

    if (chain.length >= 2) {
      polylines.push({ value, points: chain });
    }
  }

  return polylines;
}
