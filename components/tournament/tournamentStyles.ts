import { StyleSheet } from 'react-native'
import { theme } from '../../constants'

/** Styles shared by the tournament tab components (kept local to the feature). */
export const ts = StyleSheet.create({
  // The shared 24 pt gutter (#626: tournament tabs sat 8 pt left of every other page).
  scrollContent: { padding: theme.spacing.lg, paddingBottom: 40 },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: 20,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    ...theme.shadow.card,
  },
  sectionTitle: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    color: theme.colors.subtext,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  muted13: { fontSize: theme.font.size.smd, color: theme.colors.subtext },
  centeredEmpty: { alignItems: 'center', paddingVertical: 60 },
  emptyCaption: { fontSize: theme.font.size.md, color: theme.colors.subtext, marginTop: 12, textAlign: 'center' },
  miniButton: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  miniButtonLabel: { fontSize: theme.font.size.sm },
})
