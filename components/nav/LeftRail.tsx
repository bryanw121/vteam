import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { usePathname, useRouter } from 'expo-router'
import type { ComponentProps } from 'react'
import { Text } from '../ui/Text'
import { clubInitials, nameColor } from '../../utils/nameTile'
import { theme } from '../../constants'
import { routes } from '../../utils/routes'
import { useSession } from '../../contexts/session'
import { useMyClubsBrief } from '../../hooks/useMyClubsBrief'
import type { Href } from 'expo-router'
import { PROFILE_MENU_SECTIONS } from '../../constants/profileMenu'
import type { SettingsSection } from '../../utils/routes'
import { openPage } from '../../lib/openPage'

type Shortcut = { label: string; icon: ComponentProps<typeof Ionicons>['name']; ink: string; fill: string; href: Href; account: boolean; section?: SettingsSection }

const SHORTCUTS: Shortcut[] = [
  { label: 'Games I played', icon: 'time-outline', ink: theme.colors.primaryText, fill: theme.colors.navPill, href: routes.settings('history'), account: true, section: 'history' },
  { label: 'Friends', icon: 'people-outline', ink: theme.colors.success, fill: theme.colors.toastSuccessBg, href: routes.settings('friends'), account: true, section: 'friends' },
  { label: 'Tournaments', icon: 'trophy-outline', ink: theme.colors.warning, fill: theme.colors.toastWarningBg, href: routes.tournaments(), account: false },
  { label: 'Leagues', icon: 'list-outline', ink: theme.colors.cool, fill: theme.colors.borderSoft, href: routes.leagues(), account: false },
  { label: 'Cheers', icon: 'star-outline', ink: theme.colors.hot, fill: theme.colors.toastErrorBg, href: routes.settings('cheers'), account: true, section: 'cheers' },
  { label: 'Book a court', icon: 'calendar-clear-outline', ink: theme.colors.subtextStrong, fill: theme.colors.borderSoft, href: routes.book(), account: false },
]

/**
 * The shortcuts to show: account ones only when signed in, and none that the page on screen
 * already links to (Profile's menu has Games I played, Friends and Cheers; Dec 5 2026, Bryan:
 * the rail and the menu listed them side by side).
 */
export function visibleShortcuts(pathname: string, isGuest: boolean): Shortcut[] {
  const onProfile = pathname === '/profile'
  return SHORTCUTS.filter(s => (!s.account || !isGuest) && !(onProfile && s.section && PROFILE_MENU_SECTIONS.includes(s.section)))
}

function RailRow({ label, onPress, testID, children }: { label: string; onPress: () => void; testID?: string; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      testID={testID}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.leftRailRow, hovered && styles.leftRailRowHover]}
    >
      {children}
      <Text style={styles.leftRailLabel}>{label}</Text>
    </Pressable>
  )
}

/**
 * The wide-web left rail (Dec 2 2026, after Facebook's): shortcuts to the places
 * people go besides the tabs, then their clubs. Only at BREAKPOINTS.leftRail and up.
 */
export function LeftRail() {
  const router = useRouter()
  const pathname = usePathname()
  const { userId, isGuest } = useSession()
  const clubs = useMyClubsBrief(userId, !isGuest)
  const shortcuts = visibleShortcuts(pathname, isGuest)
  return (
    <ScrollView style={styles.leftRail} showsVerticalScrollIndicator={false} accessibilityRole="navigation" aria-label="Shortcuts">
      {shortcuts.map(s => (
        <RailRow key={s.label} label={s.label} onPress={() => router.push(s.href)}>
          <View style={[styles.leftRailIcon, { backgroundColor: s.fill }]}>
            <Ionicons name={s.icon} size={20} color={s.ink} />
          </View>
        </RailRow>
      ))}
      {clubs.length > 0 && (
        <>
          <View style={styles.leftRailDivider} />
          <Text style={styles.leftRailHeading} accessibilityRole="header">Your clubs</Text>
          {clubs.map(c => (
            <RailRow key={c.id} label={c.name} onPress={() => openPage(router, routes.club(c.id))} testID="left-rail-club">
              {/* Initials only: the club picture code would add to every desktop page's first load. */}
              <View style={[styles.leftRailIcon, { backgroundColor: nameColor(c.name) }]}>
                <Text style={styles.leftRailInitials} maxFontSizeMultiplier={1}>{clubInitials(c.name)}</Text>
              </View>
            </RailRow>
          ))}
        </>
      )}
    </ScrollView>
  )
}

/** Local styles: this file is its own chunk on web (LeftRailSlot.web), so they stay out of the first load. */
const styles = StyleSheet.create({
  leftRail: { width: 300, flexGrow: 0, flexShrink: 0, paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.sm },
  leftRailRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.sm, borderRadius: theme.radius.sm },
  leftRailRowHover: { backgroundColor: theme.colors.borderSoft },
  leftRailIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  leftRailInitials: { fontFamily: theme.fonts.display, fontSize: theme.font.size.sm, color: theme.colors.white },
  leftRailLabel: { flex: 1, fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.md, color: theme.colors.text },
  leftRailDivider: { height: 1, backgroundColor: theme.colors.border, marginVertical: theme.spacing.sm, marginHorizontal: theme.spacing.sm },
  leftRailHeading: { fontFamily: theme.fonts.bodySemiBold, fontSize: theme.font.size.lg, color: theme.colors.subtextStrong, paddingHorizontal: theme.spacing.sm, paddingTop: theme.spacing.xs, paddingBottom: theme.spacing.xs },
})

export default LeftRail
