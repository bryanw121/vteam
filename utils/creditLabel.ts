// Its own module (#454): Settings → Payments and the event screen both use it, so Metro puts it
// in __common, which every first visit downloads; utils/payRefund stays in the event chunk.
export function creditLabel(n = 1): string {
  return n === 1 ? 'open play credit' : `${n} open play credits`
}
