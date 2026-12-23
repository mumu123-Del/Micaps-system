/**
 * Reproducible experiment for the AFSC closure.
 *
 *   npx tsx turbulence/afsc/run_experiment.ts [N] [steps] [adaptive 0|1] [alpha] [mu] [kf]
 *
 * Writes CSV time series (stdout) and a final spectrum block (stderr-free, prefixed with #).
 */
import { AFSCSolver } from "./afsc";

const N = Number(process.argv[2] ?? 128);
const steps = Number(process.argv[3] ?? 3000);
const adaptive = (process.argv[4] ?? "1") === "1";
const alpha = Number(process.argv[5] ?? 2);
const mu = Number(process.argv[6] ?? 0.1);
const kf = Number(process.argv[7] ?? 4);

const s = new AFSCSolver({ N, adaptive, alpha, mu, kf, F0: 1, A0: 1e-3, seed: 20260 });
const every = Math.max(1, Math.floor(steps / 60));

console.log("t,step,E,Z,epsF,epsD,etaF,etaD,A,alpha,balance,zBalance,umax,slope_2kf_N6");
const kHi = Math.floor(N / 6);
for (let n = 0; n <= steps; n++) {
  if (n % every === 0 || n === steps) {
    const d = s.diagnostics();
    const slope = AFSCSolver.fitSlope(s.spectrum(), 2 * kf, kHi);
    console.log(
      [d.t, d.step, d.E, d.Z, d.epsF, d.epsD, d.etaF, d.etaD, d.A, d.alpha, d.balance, d.zBalance, d.umax, slope]
        .map((v) => (typeof v === "number" ? v.toPrecision(6) : v))
        .join(","),
    );
  }
  if (n < steps) s.step();
}

const sp = s.spectrum();
console.log("# final spectrum: k,E(k)");
sp.k.forEach((k, i) => console.log(`# ${k},${sp.E[i].toExponential(6)}`));
