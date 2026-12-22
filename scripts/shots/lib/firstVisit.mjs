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

/**
 * What `--update` writes. 2% headroom on the scripts' size, a quarter on the card times. A number is
 * written only when it is lower than the one there, unless `raise`. The card times share one
 * `calibrationMs` (the speed of the runner they were written on), so each is first brought to that speed.
 */
export function nextBudget(old, measured, raise = false) {
  const calibrationMs = old.calibrationMs && !raise ? old.calibrationMs : measured.calibrationMs
  const card = ms => Math.ceil((ms * 1.25 * Math.min(1, calibrationMs / measured.calibrationMs)) / 100) * 100
  const lower = (was, now) => (raise || was == null ? now : Math.min(was, now))
  return {
    scriptsKB: lower(old.scriptsKB, Math.ceil(measured.scriptsKB * 1.02)),
    cardMs: lower(old.cardMs, card(measured.cardMs)),
    realFeedCardMs: lower(old.realFeedCardMs, card(measured.realFeedCardMs)),
    calibrationMs,
  }
}
