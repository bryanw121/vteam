/**
 * Pure diff between two `public.schema_fingerprint()` maps (`{ [key]: md5 }`),
 * shared by `scripts/schema-drift.mjs` and `scripts/migration-roundtrip.mjs` (#150).
 */
export function diffFingerprints(
  left,
  right,
  { allowed = {}, leftLabel = 'live', rightLabel = 'beta' } = {},
) {
  const out = []
  for (const k of [...new Set([...Object.keys(left), ...Object.keys(right)])].sort()) {
    const inLeft = k in left
    const inRight = k in right
    if (inLeft && inRight && left[k] === right[k]) continue
    const only = inLeft && !inRight ? leftLabel : !inLeft && inRight ? rightLabel : null
    if (only && allowed[k] === only) continue
    out.push({ key: k, kind: only ? `only on ${only}` : 'defined differently' })
  }
  return out
}

/** Human-readable summary of fingerprint differences. */
export function formatFingerprintDiff(diffs) {
  return diffs.map(d => `  - ${d.key} (${d.kind})`).join('\n')
}
