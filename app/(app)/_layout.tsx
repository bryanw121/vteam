import { useEffect, useState } from 'react'
import { Animated, Image, Platform, Pressable, View, TouchableOpacity } from 'react-native'
import { Text } from '../../components/ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Stack, useRouter, usePathname } from 'expo-router'
import { shared, theme, BADGE_DEFINITIONS, BREAKPOINTS, TABS, tabIndexFromPath, SWIPE_NAVIGATION, HEADERLESS_STACK_ROUTES } from '../../constants'
import { CreateMenuList } from '../../components/CreateMenuList'
import { WebNavContext } from '../../contexts/webNav'
import { SentryErrorBoundary } from '../../components/SentryErrorBoundary'
import { ChatUnreadProvider, useChatUnread } from '../../hooks/useChatUnread'
import { useIsNarrowWeb } from '../../hooks/useIsNarrowWeb'
import { useCreateMenu } from '../../hooks/nav/useCreateMenu'
import { UnreadPip } from '../../components/ui/UnreadPip'
import { usePlayerSetupGate } from '../../hooks/usePlayerSetupGate'
import { routes, toRoute } from '../../utils/routes'
import { queryString } from '../../utils/urlState'
import { tabParams } from '../../utils/tabViews'
import { TourProvider } from '../../contexts/tour'
import { ToastHost } from '../../components/ToastHost'
import { toast } from '../../lib/toast'
import { takeUpdateNotice } from '../../lib/staleBuild'
import { UPDATE_COPY } from '../../constants/copy'
import { ServerStatusBar } from '../../components/ServerStatusBar'
import { TourTarget } from '../../components/tour/TourTarget'
import { TOUR_TARGETS } from '../../constants'

// Collect every badge image URL defined in code and prefetch them so the
// badges screen renders instantly without a network loading flash.
const BADGE_IMAGE_URLS: string[] = BADGE_DEFINITIONS.flatMap(def => [
  ...(def.imageUri ? [def.imageUri] : []),
  ...(def.tierImageUris ? Object.values(def.tierImageUris) : []),
])

function SidebarToggleIcon({ color }: { color: string }) {
  return (
    <View style={{
      width: 18, height: 14,
      borderWidth: 1.5, borderColor: color,
      borderRadius: 3,
      flexDirection: 'row',
      overflow: 'hidden',
    }}>
      <View style={{ width: 5, borderRightWidth: 1.5, borderRightColor: color }} />
      <View style={{ flex: 1 }} />
    </View>
  )
}


export default function AppLayout() {
  // The unread subscription lives in one provider so it runs exactly once across
  // the sidebar (web) and the mobile tab bar (both read it via useChatUnread).
  return (
    <ChatUnreadProvider>
      {/* Tours draw their overlay above the sidebar and every screen. */}
      <TourProvider>
        <AppLayoutInner />
        {/* lib/toast messages, above the sidebar and every screen (#228). */}
        <ToastHost />
        {/* "vteam isn't answering" while the server or the connection is down (#289). */}
        <ServerStatusBar />
      </TourProvider>
    </ChatUnreadProvider>
  )
}

function AppLayoutInner() {
  const router = useRouter()
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const chatUnread = useChatUnread()
  usePlayerSetupGate(pathname)

  // After the tab reloaded into a newer build (#359), say why, once.
  useEffect(() => {
    // After the first paint, so ToastHost (a sibling, subscribed in its own effect) is listening.
    const t = setTimeout(() => {
      const how = takeUpdateNotice()
      if (how) toast.show({ message: how === 'chunk' ? UPDATE_COPY.toastChunk : UPDATE_COPY.toastResume, variant: 'info', duration: 8000 })
    }, 500)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (Platform.OS === 'web') return
    BADGE_IMAGE_URLS.forEach(url => { void Image.prefetch(url) })
  }, [])
  const createMenu = useCreateMenu()
  const isNarrowWeb = useIsNarrowWeb(BREAKPOINTS.sidebar)

  function goToTab(index: number) {
    // Back to the tab with the filters it last had (utils/tabViews).
    router.replace(toRoute(TABS[index].path + queryString(tabParams(TABS[index].key))))
  }

  const sidebarActive = tabIndexFromPath(pathname)

  // ── Web (wide): sidebar always visible ───────────────────────────────────
  if (Platform.OS === 'web' && !isNarrowWeb) {
    return (
      <WebNavContext.Provider value={{ activeTab: sidebarActive, goToTab }}>
        <SentryErrorBoundary>
        <View style={{ flex: 1, flexDirection: 'row', backgroundColor: theme.colors.background }}>

          {/* Sidebar */}
          <View style={{
            width: collapsed ? 60 : 224,
            backgroundColor: theme.colors.card,
            borderRightWidth: 1,
            borderRightColor: theme.colors.border,
            paddingTop: 36,
            paddingHorizontal: collapsed ? 0 : theme.spacing.md,
            alignItems: collapsed ? 'center' : undefined,
          }}>
            {/* Logo + collapse toggle */}
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'space-between',
              paddingLeft: collapsed ? 0 : theme.spacing.sm,
              marginBottom: theme.spacing.xl,
              paddingHorizontal: collapsed ? 0 : undefined,
            }}>
              {!collapsed && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{
                    fontFamily: theme.fonts.display,
                    fontSize: theme.font.size.xl,
                    color: theme.colors.primaryText,
                  }}>
                    vteam
                  </Text>
                  <View style={{ backgroundColor: theme.colors.primary + '22', borderWidth: 1, borderColor: theme.colors.primary + '66', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                    <Text style={{ fontFamily: theme.fonts.bodyBold, fontSize: theme.font.size.xs, color: theme.colors.primaryText, letterSpacing: 1 }}>BETA</Text>
                  </View>
                </View>
              )}
              <TouchableOpacity
                onPress={() => setCollapsed(c => !c)}
                style={{ padding: 4 }}
                hitSlop={8}
              >
                <SidebarToggleIcon color={theme.colors.subtext} />
              </TouchableOpacity>
            </View>

            {TABS.map((tab, i) => {
              const active = sidebarActive === i
              return (
                <TourTarget key={tab.key} id={TOUR_TARGETS.tab(tab.key)}>
                <TouchableOpacity
                  onPress={() => goToTab(i)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: collapsed ? 'center' : undefined,
                    gap: collapsed ? 0 : theme.spacing.sm,
                    paddingVertical: 10,
                    paddingHorizontal: collapsed ? 0 : theme.spacing.sm,
                    width: collapsed ? 40 : undefined,
                    height: collapsed ? 40 : undefined,
                    borderRadius: theme.radius.md,
                    marginBottom: theme.spacing.xs,
                    backgroundColor: active ? theme.colors.primary + '18' : 'transparent',
                  }}
                >
                  <View style={{ position: 'relative' }}>
                    <Ionicons
                      name={tab.icon}
                      size={20}
                      color={active ? theme.colors.primaryText : theme.colors.subtext}
                    />
                    {tab.key === 'chat' && <UnreadPip count={chatUnread} size="sm" style={shared.navIconBadge} testID="chat-unread-badge" />}
                  </View>
                  {!collapsed && (
                    <Text style={{
                      fontFamily: active ? theme.fonts.bodySemiBold : theme.fonts.body,
                      fontSize: theme.font.size.md,
                      color: active ? theme.colors.primaryText : theme.colors.subtext,
                    }}>
                      {tab.name}
                    </Text>
                  )}
                </TouchableOpacity>
                </TourTarget>
              )
            })}
          </View>

          {/* Content */}
          <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: theme.colors.background },
                headerTintColor: theme.colors.primaryText,
                headerShadowVisible: false,
                gestureEnabled: SWIPE_NAVIGATION.back,
                contentStyle: { backgroundColor: theme.colors.background },
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false, headerBackTitle: 'Back' }} />
              <Stack.Screen name="host" options={{ title: 'Host Event', headerBackTitle: 'Events', gestureEnabled: SWIPE_NAVIGATION.back, presentation: 'modal', ...(Platform.OS === 'web' ? { animationEnabled: false } : {}) }} />
              {HEADERLESS_STACK_ROUTES.map(name => (
                <Stack.Screen key={name} name={name} options={{ headerShown: false, gestureEnabled: SWIPE_NAVIGATION.back }} />
              ))}
            </Stack>

            {/* FAB backdrop */}
            {createMenu.open && (
              <Pressable
                style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                onPress={createMenu.hide}
              />
            )}

            {/* FAB popup options */}
            {createMenu.open && (
              <Animated.View
                style={{
                  position: 'absolute',
                  bottom: 32 + 52 + theme.spacing.sm,
                  right: 32,
                  alignItems: 'flex-end',
                  opacity: createMenu.anim,
                  transform: [{ translateY: createMenu.rise }],
                }}
              >
                <CreateMenuList variant="panel" onSelect={createMenu.choose} />
              </Animated.View>
            )}

            {/* FAB button. Wide web shows it on Events only; the mobile tab bar shows its
                create button on every tab. Long-standing difference, kept as is. */}
            {pathname === routes.events() && (
              <TourTarget id={TOUR_TARGETS.create} style={{ position: 'absolute', bottom: 32, right: 32 }}>
              <TouchableOpacity
                onPress={createMenu.toggle}
                accessibilityRole="button"
                accessibilityLabel={createMenu.open ? 'Close create menu' : 'Create'}
                accessibilityState={{ expanded: createMenu.open }}
                testID="create-menu-button"
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 26,
                  backgroundColor: theme.colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  shadowColor: theme.colors.black,
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.2,
                  shadowRadius: 6,
                }}
              >
                <Animated.View style={{ transform: [{ rotate: createMenu.rotate }] }}>
                  <Ionicons name="add" size={28} color={theme.colors.white} />
                </Animated.View>
              </TouchableOpacity>
              </TourTarget>
            )}
          </View>

        </View>
        </SentryErrorBoundary>
      </WebNavContext.Provider>
    )
  }

  // ── Mobile: plain Stack — WebNavContext not needed on mobile ─────────────
  return (
    <SentryErrorBoundary>
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.background },
        headerTintColor: theme.colors.primaryText,
        headerShadowVisible: false,
        gestureEnabled: SWIPE_NAVIGATION.back,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, headerBackTitle: 'Back' }} />
      <Stack.Screen name="host" options={{ title: 'Host Event', headerBackTitle: 'Events', gestureEnabled: SWIPE_NAVIGATION.back, presentation: 'modal' }} />
      {HEADERLESS_STACK_ROUTES.map(name => (
        <Stack.Screen key={name} name={name} options={{ headerShown: false, gestureEnabled: SWIPE_NAVIGATION.back }} />
      ))}
    </Stack>
    </SentryErrorBoundary>
  )
}
