import { Pressable, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { Text } from '../ui/Text'
import { UnreadPip } from '../ui/UnreadPip'
import { TourTarget } from '../tour/TourTarget'
import { SignInButton } from '../SignInButton'
import { shared, theme, TABS, TOUR_TARGETS } from '../../constants'
import { routes } from '../../utils/routes'
import { SHOW_BETA_TAG } from '../../utils/betaTag'
import { useSession } from '../../contexts/session'
import { useGoToSignIn } from '../../hooks/useRequireSignIn'
import type { TopBarProps } from '../../types'
import { APP_NAME } from '../../constants/copy'

/** Events is home: where the wordmark takes you. */
const HOME_TAB = Math.max(0, TABS.findIndex(tab => tab.key === 'events'))

/**
 * The wide-web top bar (v2, Dec 3 2026): the wordmark, search in the middle, TABS as icons,
 * and Sign up / Sign in for guests on every tab. Creating lives on the page it belongs to
 * (Host on Events, New club on Clubs, New on Chat), never in the bar (#470).
 */
export function TopBar({ activeIndex, chatUnread, onSelect }: TopBarProps) {
  const router = useRouter()
  const { isGuest } = useSession()
  const goToSignIn = useGoToSignIn()
  return (
    <View style={shared.topBar} accessibilityRole="banner">
      {/* The wordmark goes home (Events), like every site's logo (Dec 13 2026). */}
      <Pressable
        onPress={() => onSelect(HOME_TAB)}
        accessibilityRole="link"
        accessibilityLabel={`${APP_NAME} home`}
        testID="top-bar-home"
        style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [shared.topBarBrand, hovered && shared.topBarBrandHover]}
      >
        <Text style={shared.topBarWordmark}>{APP_NAME}</Text>
        {SHOW_BETA_TAG && (
          <View style={shared.topBarBeta}>
            <Text style={shared.topBarBetaText}>BETA</Text>
          </View>
        )}
      </Pressable>

      <View style={shared.topBarMiddle}>
        <Pressable
          onPress={() => router.push(routes.search())}
          accessibilityRole="button"
          accessibilityLabel="Search games, clubs and players"
          testID="top-bar-search"
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [shared.topBarSearch, hovered && shared.topBarSearchHover]}
        >
          <Ionicons name="search-outline" size={18} color={theme.colors.subtext} />
          <Text style={shared.topBarSearchText} numberOfLines={1}>Search games, clubs, players</Text>
        </Pressable>
      </View>

      <View style={shared.topBarTabs} accessibilityRole="tablist">
        {TABS.map((tab, i) => {
          const active = activeIndex === i
          return (
            <TourTarget key={tab.key} id={TOUR_TARGETS.tab(tab.key)} style={{ alignSelf: 'stretch' }}>
              <Pressable
                onPress={() => onSelect(i)}
                accessibilityRole="tab"
                accessibilityLabel={tab.key === 'chat' && chatUnread > 0 ? `${tab.name}, ${chatUnread} unread` : tab.name}
                aria-selected={active}
                testID={`top-bar-tab-${tab.key}`}
                style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                  shared.topBarTab, { flex: 1 }, active && shared.topBarTabActive, !active && hovered && shared.topBarTabHover,
                ]}
              >
                <View style={shared.navTabIcon}>
                  <Ionicons name={tab.icon} size={24} color={active ? theme.colors.primaryText : theme.colors.subtext} />
                  {tab.key === 'chat' && <UnreadPip count={chatUnread} size="sm" style={shared.navIconBadge} testID="chat-unread-badge" />}
                </View>
              </Pressable>
            </TourTarget>
          )
        })}
      </View>

      {isGuest && (
        <View style={shared.topBarAccount}>
          <Pressable
            onPress={() => goToSignIn('register')}
            accessibilityRole="button"
            testID="top-bar-sign-up"
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [shared.topBarSignUp, hovered && shared.topBarSearchHover]}
          >
            <Text style={shared.topBarSignUpText}>Sign up</Text>
          </Pressable>
          <SignInButton />
        </View>
      )}
    </View>
  )
}
