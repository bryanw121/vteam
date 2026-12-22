import { StyleSheet } from 'react-native'
import { shared, theme } from '../../constants'

/** The New game form's own controls (Dec 22 2026, mock A): soft pills and boxes on white cards, 44 pt or taller. */
export const hostStyles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.sm, flexShrink: 1 },
  /** A label with its control at the far end; the control drops under it when big text leaves no room. */
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  inlineLabel: { marginBottom: 0 },
  pill: {
    minHeight: 44, maxWidth: '100%', paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs, borderRadius: 22,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: theme.colors.background,
  },
  on: { backgroundColor: theme.colors.primary },
  pillText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text, flexShrink: 1 },
  pillAction: { color: theme.colors.primaryText },
  onText: { color: theme.colors.onPrimary },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  /** `flexBasis` grows with the text size (WhenSection), so big text wraps the row instead of squeezing the days. */
  day: { flexGrow: 1, flexBasis: 34, minHeight: 60, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: theme.colors.background },
  dayName: { fontFamily: theme.fonts.bodyMedium, fontSize: theme.font.size.sm, color: theme.colors.text },
  dayNumber: { fontFamily: theme.fonts.display, fontWeight: '700', fontSize: theme.font.size.lg, color: theme.colors.text },
  boxes: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  box: {
    flexGrow: 1, flexBasis: 130, minHeight: 48, paddingHorizontal: 14, borderRadius: 16, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, backgroundColor: theme.colors.background,
  },
  boxText: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.lgs, color: theme.colors.text, flexShrink: 1 },
  unset: { color: theme.colors.primaryText },
  surfaces: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  surface: { flexGrow: 1, minHeight: 48, paddingHorizontal: theme.spacing.sm, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm },
  surfaceOn: { backgroundColor: theme.colors.primarySoft },
  dot: { width: 12, height: 12, borderRadius: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primarySoft },
  count: { width: 56, minHeight: 44, textAlign: 'center', fontWeight: '700' },
  error: { ...shared.errorText, marginTop: theme.spacing.xs },
  footer: { backgroundColor: theme.colors.card, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingHorizontal: theme.spacing.lg, paddingTop: 12, alignItems: 'center' },
  footerInner: { width: '100%', maxWidth: 640 },
  /** Form and, on a wide window, what players see beside it. */
  page: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  pageWide: { maxWidth: 1000, flexDirection: 'row', alignItems: 'flex-start', gap: 60 },
  column: { width: '100%' },
  columnWide: { flex: 1, width: 'auto', minWidth: 0 },
})
