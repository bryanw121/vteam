import { Animated, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text } from '../ui/Text'
import { UnreadPip } from '../ui/UnreadPip'
import { TourTarget } from '../tour/TourTarget'
import { CreateMenuList } from '../CreateMenuList'
import { shared, theme, TABS, TOUR_TARGETS } from '../../constants'
import type { DesktopCreateMenuProps, SidebarProps } from '../../types'
import { APP_NAME } from '../../constants/copy'

function SidebarToggleIcon() {
  return (
    <View style={shared.sidebarToggleIcon}>
      <View style={shared.sidebarToggleIconRail} />
      <View style={shared.navTabTarget} />
    </View>
  )
}

/** The desktop sidebar (#426): wordmark and collapse toggle, then TABS with the chat unread pip. */
export function Sidebar({ activeIndex, chatUnread, collapsed, onToggleCollapsed, onSelect }: SidebarProps) {
  return (
    <View style={[shared.sidebar, collapsed ? shared.sidebarCollapsed : shared.sidebarOpen]}>
      <View style={[shared.sidebarHead, collapsed ? shared.sidebarHeadCollapsed : shared.sidebarHeadOpen]}>
        {!collapsed && (
          <View style={shared.sidebarBrand}>
            <Text style={shared.sidebarWordmark}>{APP_NAME}</Text>
            <View style={shared.sidebarBeta}>
              <Text style={shared.sidebarBetaText}>BETA</Text>
            </View>
          </View>
        )}
        <TouchableOpacity onPress={onToggleCollapsed} style={shared.sidebarToggle} hitSlop={8}>
          <SidebarToggleIcon />
        </TouchableOpacity>
      </View>

      {TABS.map((tab, i) => {
        const active = activeIndex === i
        return (
          <TourTarget key={tab.key} id={TOUR_TARGETS.tab(tab.key)}>
            <TouchableOpacity
              onPress={() => onSelect(i)}
              style={[shared.sidebarItem, collapsed ? shared.sidebarItemCollapsed : shared.sidebarItemOpen, active && shared.sidebarItemActive]}
            >
              <View style={shared.navTabIcon}>
                <Ionicons name={tab.icon} size={20} color={active ? theme.colors.primaryText : theme.colors.subtext} />
                {tab.key === 'chat' && <UnreadPip count={chatUnread} size="sm" style={shared.navIconBadge} testID="chat-unread-badge" />}
              </View>
              {!collapsed && <Text style={[shared.sidebarLabel, active && shared.sidebarLabelActive]}>{tab.name}</Text>}
            </TouchableOpacity>
          </TourTarget>
        )
      })}
    </View>
  )
}

/** The desktop "+" on Events and its menu (#426; the phone bar has its own "+" on every tab). */
export function DesktopCreateMenu({ createMenu, showButton }: DesktopCreateMenuProps) {
  return (
    <>
      {createMenu.open && <Pressable style={StyleSheet.absoluteFill} onPress={createMenu.hide} />}
      {createMenu.open && (
        <Animated.View style={[shared.desktopCreateMenu, { opacity: createMenu.anim, transform: [{ translateY: createMenu.rise }] }]}>
          <CreateMenuList variant="panel" onSelect={createMenu.choose} />
        </Animated.View>
      )}
      {showButton && (
        <TourTarget id={TOUR_TARGETS.create} style={shared.desktopCreate}>
          <TouchableOpacity
            onPress={createMenu.toggle}
            accessibilityRole="button"
            accessibilityLabel={createMenu.open ? 'Close create menu' : 'Create'}
            accessibilityState={{ expanded: createMenu.open }}
            testID="create-menu-button"
            style={shared.desktopCreateButton}
          >
            <Animated.View style={{ transform: [{ rotate: createMenu.rotate }] }}>
              <Ionicons name="add" size={28} color={theme.colors.white} />
            </Animated.View>
          </TouchableOpacity>
        </TourTarget>
      )}
    </>
  )
}
