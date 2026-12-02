import { Pressable, ScrollView, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import type { ComponentProps } from 'react'
import { Text } from '../ui/Text'
import { ClubAvatarTile } from '../club/ClubListParts'
import { shared, theme } from '../../constants'
import { routes } from '../../utils/routes'
import { useSession } from '../../contexts/session'
import { useMyClubsBrief } from '../../hooks/useMyClubsBrief'
import type { Href } from 'expo-router'

type Shortcut = { label: string; icon: ComponentProps<typeof Ionicons>['name']; ink: string; fill: string; href: Href; account: boolean }

const SHORTCUTS: Shortcut[] = [
  { label: 'Games I played', icon: 'time-outline', ink: theme.colors.primaryText, fill: theme.colors.navPill, href: routes.settings('history'), account: true },
  { label: 'Friends', icon: 'people-outline', ink: theme.colors.success, fill: theme.colors.toastSuccessBg, href: routes.settings('friends'), account: true },
  { label: 'Tournaments', icon: 'trophy-outline', ink: theme.colors.warning, fill: theme.colors.toastWarningBg, href: routes.tournaments(), account: false },
  { label: 'Leagues', icon: 'list-outline', ink: theme.colors.cool, fill: theme.colors.borderSoft, href: routes.leagues(), account: false },
  { label: 'Cheers', icon: 'star-outline', ink: theme.colors.hot, fill: theme.colors.toastErrorBg, href: routes.settings('cheers'), account: true },
  { label: 'Book a court', icon: 'calendar-clear-outline', ink: theme.colors.subtextStrong, fill: theme.colors.borderSoft, href: routes.book(), account: false },
]

function RailRow({ label, onPress, testID, children }: { label: string; onPress: () => void; testID?: string; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      testID={testID}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [shared.leftRailRow, hovered && shared.leftRailRowHover]}
    >
      {children}
      <Text style={shared.leftRailLabel} numberOfLines={1}>{label}</Text>
    </Pressable>
  )
}

/**
 * The wide-web left rail (Dec 2 2026, after Facebook's): shortcuts to the places
 * people go besides the tabs, then their clubs. Only at BREAKPOINTS.leftRail and up.
 */
export function LeftRail() {
  const router = useRouter()
  const { userId, isGuest } = useSession()
  const clubs = useMyClubsBrief(userId, !isGuest)
  const shortcuts = SHORTCUTS.filter(s => !s.account || !isGuest)
  return (
    <ScrollView style={shared.leftRail} showsVerticalScrollIndicator={false} accessibilityRole="navigation" aria-label="Shortcuts">
      {shortcuts.map(s => (
        <RailRow key={s.label} label={s.label} onPress={() => router.push(s.href)}>
          <View style={[shared.leftRailIcon, { backgroundColor: s.fill }]}>
            <Ionicons name={s.icon} size={20} color={s.ink} />
          </View>
        </RailRow>
      ))}
      {clubs.length > 0 && (
        <>
          <View style={shared.leftRailDivider} />
          <Text style={shared.leftRailHeading} accessibilityRole="header">Your clubs</Text>
          {clubs.map(c => (
            <RailRow key={c.id} label={c.name} onPress={() => router.push(routes.club(c.id))} testID="left-rail-club">
              <ClubAvatarTile club={c} size={36} radius={10} />
            </RailRow>
          ))}
        </>
      )}
    </ScrollView>
  )
}
