import { StyleSheet } from 'react-native'
import { theme } from '../../constants'

/**
 * Settings → Notifications (Layout A) only: kept out of constants/styles.ts, which every screen
 * loads, so the page's styles don't count against the first-load budget (first-visit-budget.json).
 */
export const notificationStyles = StyleSheet.create({
  // The line under a group ("Reminders … · Change"), its link, and the section caption.
  settingSubLine: { flexDirection: 'row', alignItems: 'center', columnGap: theme.spacing.sm, paddingLeft: 40 + theme.spacing.md, minHeight: 44 },
  settingLink: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.primaryText },
  /** A text link's touchable: at least 44 × 44 (the tap rule), the words centred in it. */
  settingLinkTap: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.xs },
  settingCaption: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.sm, color: theme.colors.subtextStrong, marginTop: theme.spacing.md, marginBottom: theme.spacing.xs, paddingHorizontal: theme.spacing.xs },
  settingDivider: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.borderSoft },
})
