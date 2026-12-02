import { Animated, Pressable, StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { Text } from '../ui/Text'
import { UnreadPip } from '../ui/UnreadPip'
import { TourTarget } from '../tour/TourTarget'
import { CreateMenuList } from '../CreateMenuList'
import { shared, theme, TABS, TOUR_TARGETS } from '../../constants'
import { routes } from '../../utils/routes'
import type { DesktopCreateMenuProps, TopBarProps } from '../../types'
import { APP_NAME } from '../../constants/copy'

/**
 * The wide-web top bar (Dec 2 2026, after Facebook's desktop layout; replaced the side menu):
 * the wordmark and search on the left, TABS as icons in the middle, Create on the right.
 */
export function TopBar({ activeIndex, chatUnread, onSelect, createMenu }: TopBarProps) {
  const router = useRouter()
  return (
    <View style={shared.topBar} accessibilityRole="banner">
      <View style={shared.topBarSide}>
        <View style={shared.topBarBrand}>
          <Text style={shared.topBarWordmark}>{APP_NAME}</Text>
          <View style={shared.topBarBeta}>
            <Text style={shared.topBarBetaText}>BETA</Text>
          </View>
        </View>
        <Pressable
          onPress={() => router.push(routes.search())}
          accessibilityRole="button"
          accessibilityLabel="Search games, clubs and players"
          testID="top-bar-search"
          style={shared.topBarSearch}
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
                  <Ionicons name={tab.icon} size={26} color={active ? theme.colors.primaryText : theme.colors.subtext} />
                  {tab.key === 'chat' && <UnreadPip count={chatUnread} size="sm" style={shared.navIconBadge} testID="chat-unread-badge" />}
                </View>
              </Pressable>
            </TourTarget>
          )
        })}
      </View>

      <View style={[shared.topBarSide, { justifyContent: 'flex-end' }]}>
        <TourTarget id={TOUR_TARGETS.create}>
          <Pressable
            onPress={createMenu.toggle}
            accessibilityRole="button"
            accessibilityLabel={createMenu.open ? 'Close create menu' : 'Create'}
            accessibilityState={{ expanded: createMenu.open }}
            testID="create-menu-button"
            style={shared.topBarCreate}
          >
            <Animated.View style={{ transform: [{ rotate: createMenu.rotate }] }}>
              <Ionicons name="add" size={20} color={theme.colors.white} />
            </Animated.View>
            <Text style={shared.topBarCreateText}>Create</Text>
          </Pressable>
        </TourTarget>
      </View>
    </View>
  )
}

/** The create menu under the top bar's Create (#426; the phone bar has its own "+"). */
export function DesktopCreateMenu({ createMenu }: DesktopCreateMenuProps) {
  return (
    <>
      {createMenu.open && <Pressable style={StyleSheet.absoluteFill} onPress={createMenu.hide} accessibilityLabel="Close create menu" />}
      {createMenu.open && (
        <Animated.View style={[shared.desktopCreateMenu, { opacity: createMenu.anim, transform: [{ translateY: createMenu.rise }] }]}>
          <CreateMenuList variant="panel" onSelect={createMenu.choose} />
        </Animated.View>
      )}
    </>
  )
}
