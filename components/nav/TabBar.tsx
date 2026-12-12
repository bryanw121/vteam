import React from 'react'
import { Animated, StyleSheet, TouchableOpacity, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { UnreadPip } from '../ui/UnreadPip'
import { TourTarget } from '../tour/TourTarget'
import { shared, theme, TABS, TIGHT_TEXT_SCALE, TOUR_TARGETS } from '../../constants'
import type { TabBarProps } from '../../types'

/**
 * The phone tab bar (#426): TABS (constants/navigation.ts) in pager order. Creating is on
 * the page it belongs to (Host on Events, v2 #470), so the bar is the four tabs only.
 * Native and narrow web; wide web has the top bar (components/nav/TopBar).
 */
/** Fade stops behind the pill: solid from the pill's lower half down, so no feed text shows under it
 *  (Dec 11 2026: the 8:30pm card read faintly under the bar). `__tests__/tabBarFade.test.ts`. */
export const TAB_BAR_FADE_STOPS = [0, 0.3, 0.55] as const

export function TabBar({ activeTabIndex, chatUnread, onTabPress, translateY, onLayout, bottomInset }: TabBarProps) {
  return (
    <>
      <Animated.View style={[shared.navBar, { transform: [{ translateY }] }]} onLayout={onLayout}>
        {/* Bottom padding counts in the bar's height (content clears it). No solid band:
            the feed fades out behind the pill instead of stopping in a hard line. */}
        <View style={[shared.navBarInner, { paddingBottom: Math.max(bottomInset, 10) + 10 }]}>
          <LinearGradient
            pointerEvents="none"
            colors={[theme.colors.background + '00', theme.colors.background + 'F2', theme.colors.background]}
            locations={TAB_BAR_FADE_STOPS}
            style={StyleSheet.absoluteFill}
          />
          <View style={shared.navPill}>
            {TABS.map(tab => {
              const active = activeTabIndex === tab.pageIndex
              return (
                <React.Fragment key={tab.key}>
                  <TourTarget id={TOUR_TARGETS.tab(tab.key)} style={shared.navTabTarget}>
                    <TouchableOpacity
                      onPress={() => onTabPress(tab.pageIndex)}
                      accessibilityRole="button"
                      accessibilityLabel={active ? `${tab.name}, current tab` : tab.name}
                      style={shared.navTab}
                      testID={`tab-${tab.key}`}
                    >
                      <View style={shared.navTabIcon}>
                        <Ionicons name={tab.icon} size={20} color={active ? theme.colors.primaryText : theme.colors.navInk} />
                        {tab.key === 'chat' && <UnreadPip count={chatUnread} size="sm" style={shared.navIconBadge} testID="chat-unread-badge" />}
                      </View>
                      <Text numberOfLines={1} maxFontSizeMultiplier={TIGHT_TEXT_SCALE} style={[shared.navTabLabel, active && shared.navTabLabelActive]}>
                        {tab.mobileLabel}
                      </Text>
                    </TouchableOpacity>
                  </TourTarget>
                </React.Fragment>
              )
            })}
          </View>
        </View>
      </Animated.View>
    </>
  )
}
