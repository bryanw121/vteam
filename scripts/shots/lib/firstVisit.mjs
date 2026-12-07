/**
 * The first-visit card budget on this runner (first-visit-flow.mjs): the written budget, scaled up
 * when the runner's calibration (a fixed piece of work at the same CPU throttle) is slower than
 * the one the budget was written on. Never below the written budget, so a fast runner can't hide
 * a slower app. Dec 7 2026: the same app drew its first card in 2.4 s on one runner and 3.3 s on
 * another, and three PRs with no app change failed.
 */
export function cardBudgetFor(budget, calibrationMs) {
  if (!budget.cardMs) return null
  if (!budget.calibrationMs || !calibrationMs) return budget.cardMs
  return Math.round(budget.cardMs * Math.max(1, calibrationMs / budget.calibrationMs))
}
