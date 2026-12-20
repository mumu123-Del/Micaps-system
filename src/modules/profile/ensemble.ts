import registry from './catalog/registry.json';

export const ensembleModels: Record<string, string> = registry.entries.find((e) => e.fields.models)!.fields
  .models!;
export const pressures = registry.entries.find((e) => e.fields.pressures)!.fields.pressures!;
export type Sample = { pressure: number; members: number[] };
export function score(members: number[], reference: number) {
  if (members.length < 2 || !members.every(Number.isFinite) || !Number.isFinite(reference))
    throw Error('有效成员不足');
  const average = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const mean = average(members);
  const spread = Math.sqrt(average(members.map((v) => (v - mean) ** 2)));
  const crps =
    average(members.map((x) => Math.abs(x - reference))) -
    average(members.map((x) => average(members.map((y) => Math.abs(x - y))))) / 2;
  return { mean, spread, bias: mean - reference, crps };
}
