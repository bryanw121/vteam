import React from 'react'
import { Animated, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native'
import { BlurView } from 'expo-blur'
import { LinearGradient } from 'expo-linear-gradient'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { UnreadPip } from '../ui/UnreadPip'
import { TourTarget } from '../tour/TourTarget'
import { CreateMenuList } from '../CreateMenuList'
import { shared, theme, TABS, TIGHT_TEXT_SCALE, TOUR_TARGETS } from '../../constants'
import { colorScheme } from '../../constants/theme'
import type { TabBarProps } from '../../types'

/**
 * The phone tab bar (#426): TABS (constants/navigation.ts) in pager order, with the "+"
 * create button before Chat, and the create menu over a blurred page when it's open.
 * Native and narrow web; wide web has the sidebar (components/nav/Sidebar).
 */
export function TabBar({ activeTabIndex, chatUnread, createMenu, onTabPress, translateY, onLayout, bottomInset, height }: TabBarProps) {
  return (
    <>
      {createMenu.open && (
        <Pressable style={shared.navMenuBackdrop} onPress={createMenu.hide}>
          <BlurView pointerEvents="none" intensity={36} tint={colorScheme} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={shared.navMenuDim} />
        </Pressable>
      )}

      {createMenu.open && (
        <Animated.View style={[shared.navMenu, { bottom: height + theme.spacing.sm, opacity: createMenu.anim, transform: [{ translateY: createMenu.rise }] }]}>
          <CreateMenuList variant="overlay" onSelect={createMenu.choose} />
        </Animated.View>
      )}

      <Animated.View style={[shared.navBar, { transform: [{ translateY }] }]} onLayout={onLayout}>
        {/* Bottom padding counts in the bar's height (content clears it). No solid band:
            the feed fades out behind the pill instead of stopping in a hard line. */}
        <View style={[shared.navBarInner, { paddingBottom: Math.max(bottomInset, 10) + 10 }]}>
          <LinearGradient
            pointerEvents="none"
            colors={[theme.colors.background + '00', theme.colors.background + 'E6', theme.colors.background]}
            locations={[0, 0.5, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={shared.navPill}>
            {TABS.map(tab => {
              const active = activeTabIndex === tab.pageIndex
              return (
                <React.Fragment key={tab.key}>
                  {tab.key === 'chat' && (
                    <TourTarget id={TOUR_TARGETS.create}>
                      <TouchableOpacity
                        onPress={createMenu.toggle}
                        accessibilityRole="button"
                        accessibilityLabel={createMenu.open ? 'Close create menu' : 'Create'}
                        accessibilityState={{ expanded: createMenu.open }}
                        testID="create-menu-button"
                        style={[shared.navCreateButton, createMenu.open && shared.navCreateButtonOpen]}
                      >
                        <Animated.View style={{ transform: [{ rotate: createMenu.rotate }] }}>
                          <Ionicons name="add" size={26} color={theme.colors.onPrimary} />
                        </Animated.View>
                      </TouchableOpacity>
                    </TourTarget>
                  )}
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
