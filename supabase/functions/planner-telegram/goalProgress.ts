// Pure calculation helpers. No mutation of legacy goals or persisted data.
export type ProgressMetric =
  | { kind: 'check'; completed: boolean }
  | { kind: 'number'; start: number; target: number; value: number };
export type ActionMetric = ProgressMetric | { kind: 'habit' | 'regular' };
export type ProgressMode = 'kr' | 'weighted';

export function metricProgress(metric: ProgressMetric): number {
  if (metric.kind === 'check') return metric.completed ? 100 : 0;
  const { start, target, value } = metric;
  if (![start, target, value].every(Number.isFinite)) return 0;
  if (start === target) return value === target ? 100 : 0;
  return Math.max(0, Math.min(100, (value - start) / (target - start) * 100));
}
function mean(values: readonly number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}
export function calculateGoalProgress(
  results: readonly ProgressMetric[],
  actions: readonly ActionMetric[],
  mode: ProgressMode
) {
  const krValues = results.map(metricProgress);
  const apValues = actions.filter((a): a is ProgressMetric => a.kind === 'check' || a.kind === 'number').map(metricProgress);
  const kr = mean(krValues);
  const ap = mean(apValues);
  const allResultsComplete = krValues.length > 0 && krValues.every(v => v === 100);
  const overall = allResultsComplete ? 100 : mode === 'weighted' && apValues.length ? kr * .8 + ap * .2 : kr;
  return { kr, ap, overall, allResultsComplete, completedResults: krValues.filter(v => v === 100).length, totalResults: krValues.length, measurableActions: apValues.length };
}
export function displayProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value >= 100 ? 100 : Math.max(0, Math.min(99, Math.round(value)));
}
