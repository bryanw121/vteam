import { StyleSheet } from 'react-native'
import { theme } from '../../constants'

/** A place's page (#724). Apart from constants/styles.ts, which every first visit downloads. */
export const placeStyles = StyleSheet.create({
  placeBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm },
  placeScroll: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.xxl },
  placeColumns: { flexDirection: 'row', gap: theme.spacing.xl, alignItems: 'flex-start' },
  placeAside: { width: 320 },
  placeHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  placeName: { fontFamily: theme.fonts.display, fontSize: theme.font.heading.md, color: theme.colors.text },
  placeWeek: { backgroundColor: theme.colors.card, borderRadius: theme.radius.lg, padding: theme.spacing.md, marginTop: theme.spacing.md, ...theme.shadow.card },
  placeWeekRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm, paddingTop: theme.spacing.sm, marginTop: theme.spacing.sm, borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
  placeWeekDay: { width: 44, lineHeight: theme.font.lineHeight.normal },
})
