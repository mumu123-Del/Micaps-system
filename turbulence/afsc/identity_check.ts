import { AFSCSolver } from "./afsc";
const s = new AFSCSolver({ N: 64, F0: 1, mu: 0.1, adaptive: false, A0: 1e-3, alpha: 2 });
s.run(400);
const a = s.diagnostics();
s.run(1);
const b = s.diagnostics();
const dEdt = (b.E - a.E) / (b.t - a.t);
const rhs = a.epsF - a.epsD;
console.log(JSON.stringify({ dEdt_numeric: dEdt, epsF_minus_epsD: rhs, relative_error: Math.abs(dEdt - rhs) / Math.abs(rhs) }));
