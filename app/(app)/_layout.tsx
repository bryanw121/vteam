import { useEffect, useLayoutEffect, useRef } from 'react'
import { Image, Platform, StyleSheet, View } from 'react-native'
import { Stack, useRouter, usePathname, useSegments } from 'expo-router'
import { theme, BADGE_DEFINITIONS, BREAKPOINTS, DESKTOP, TABS, tabIndexFromPath, CHAT_TAB_INDEX, SWIPE_NAVIGATION, HEADERLESS_STACK_ROUTES } from '../../constants'
import { TopBar } from '../../components/nav/TopBar'
import { LeftRailSlot } from '../../components/nav/LeftRailSlot'
import { ChatInbox } from '../../components/chat/ChatInbox'
import { useChatInbox } from '../../hooks/chat/useChatInbox'
import { openChatId } from '../../utils/chatUtils'
import { WebNavContext } from '../../contexts/webNav'
import { SentryErrorBoundary } from '../../components/SentryErrorBoundary'
import { ChatUnreadProvider, useChatUnread } from '../../hooks/useChatUnread'
import { useIsNarrowWeb } from '../../hooks/useIsNarrowWeb'
import { useSession } from '../../contexts/session'
import { usePlayerSetupGate } from '../../hooks/usePlayerSetupGate'
import { routes, toRoute } from '../../utils/routes'
import { queryString } from '../../utils/urlState'
import { tabParams } from '../../utils/tabViews'
import { PushAskSheetSlot } from '../../components/PushAskSheetSlot'
import { AppBadgeSync } from '../../components/AppBadgeSync'
import { TourProvider } from '../../contexts/tour'
import { ToastHost } from '../../components/ToastHost'
import { toast } from '../../lib/toast'
import { setTabAddress } from '../../lib/tabAddress'
import { backGoesToParent } from '../../lib/backNav'
import { notePath } from '../../lib/openPage'
import { takeUpdateNotice } from '../../lib/staleBuild'
import { UPDATE_COPY } from '../../constants/copy'
import { ServerStatusBar } from '../../components/ServerStatusBar'
import { BetaSiteBadge } from '../../components/BetaSiteBadge'

// Collect every badge image URL defined in code and prefetch them so the
// badges screen renders instantly without a network loading flash.
const BADGE_IMAGE_URLS: string[] = BADGE_DEFINITIONS.flatMap(def => [
  ...(def.imageUri ? [def.imageUri] : []),
  ...(def.tierImageUris ? Object.values(def.tierImageUris) : []),
])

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
        {/* "Don't miss a game": asks for notifications the first time someone opens vteam with an account. */}
        <PushAskSheetSlot />
        {/* The app icon's number and the pushes left on the lock screen follow what is unread. */}
        <AppBadgeSync />
        {/* "vteam isn't answering" while the server or the connection is down (#289). */}
        <ServerStatusBar />
        {/* "Beta site · test data" on beta.vteamvolleyball.com only. */}
        <BetaSiteBadge />
      </TourProvider>
    </ChatUnreadProvider>
  )
}

/** Wide web: every chat, left of the open one. Its own component so other pages don't read chats for it. */
function ChatPane({ myId, openId }: { myId: string; openId: string | null }) {
  const inbox = useChatInbox({ myId, pane: true, openId })
  return <ChatInbox pane myId={myId} inbox={inbox} openId={openId} />
}

function AppLayoutInner() {
  const router = useRouter()
  const pathname = usePathname()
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
  const isNarrowWeb = useIsNarrowWeb(BREAKPOINTS.sidebar)
  const { isGuest, userId } = useSession()
  // Double taps (lib/openPage): the page on show.
  useLayoutEffect(() => { notePath(pathname) }, [pathname])
  // A chat that was beside the list has no list under it once the window is a phone's: its Back opens the list.
  const wasNarrow = useRef(isNarrowWeb)
  useEffect(() => {
    if (Platform.OS === 'web' && isNarrowWeb && !wasNarrow.current && openChatId(pathname)) backGoesToParent()
    wasNarrow.current = isNarrowWeb
  }, [isNarrowWeb, pathname])
  // A guest on Chat or Profile sees only the sign-in card: no left rail beside it, so the
  // card sits in the middle of the window, not of what the rail leaves (v2, #470).
  const signInPage = isGuest && TABS.some(tab => tab.requiresAuth && tab.path === pathname)
  const showLeftRail = !useIsNarrowWeb(BREAKPOINTS.leftRail) && !signInPage

  const onTabs = (useSegments() as string[]).includes('(main)')
  function goToTab(index: number) {
    // Back to the tab with the filters it last had (utils/tabViews).
    const address = toRoute(TABS[index].path + queryString(tabParams(TABS[index].key)))
    // Between tabs only the address changes; from any other page the tab takes its place.
    if (onTabs) setTabAddress(router, address)
    else router.replace(address)
  }

  const sidebarActive = tabIndexFromPath(pathname)
  // Messenger's layout: on Chat the list takes the left rail's place, at every wide width. It lives
  // here, not in the screens, so it keeps its scroll while the chat in the middle changes.
  const chatListFor = sidebarActive === CHAT_TAB_INDEX ? userId : null

  const stack = (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.background },
        headerTintColor: theme.colors.primaryText,
        headerShadowVisible: false,
        gestureEnabled: SWIPE_NAVIGATION.back,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      {/* One copy of the tabs on phones, whatever is open over them (#737). */}
      <Stack.Screen name="(tabs)" dangerouslySingular={Platform.OS !== 'web'} options={{ headerShown: false, headerBackTitle: 'Back' }} />
      <Stack.Screen name="host" options={{ title: 'Host a game', headerBackTitle: 'Events', gestureEnabled: SWIPE_NAVIGATION.back, presentation: 'modal' }} />
      {HEADERLESS_STACK_ROUTES.map(name => (
        <Stack.Screen key={name} name={name} options={{ headerShown: false, gestureEnabled: SWIPE_NAVIGATION.back }} />
      ))}
    </Stack>
  )

  if (Platform.OS !== 'web') return <SentryErrorBoundary>{stack}</SentryErrorBoundary>

  // ── Web: one tree at every width (Dec 21 2026) ─────────────────────────────────────
  // The top bar, the rail and the chat list come and go around a Stack that never moves. Two
  // trees, one per side of 768, remounted every screen when a phone turned or a window narrowed:
  // half a form, a wizard's step and an open sheet were gone. On narrow web the frame's boxes are
  // `display: contents`, so the page lays out (and scrolls the document) as if they weren't there.
  // `scripts/shots/resize-flow.mjs` checks.
  const wide = !isNarrowWeb
  return (
    <WebNavContext.Provider value={{ activeTab: sidebarActive, goToTab }}>
      <SentryErrorBoundary>
        {/* Facebook-style frame (Dec 2 2026): top bar, then the left rail (wide enough) and the screen. */}
        <View style={wide ? frame.page : frame.none}>
          {wide && <TopBar activeIndex={sidebarActive} chatUnread={chatUnread} onSelect={goToTab} />}
          <View style={wide ? frame.row : frame.none}>
            {wide && (chatListFor
              ? <ChatPane myId={chatListFor} openId={openChatId(pathname)} />
              : showLeftRail && <LeftRailSlot />)}
            <View style={wide ? frame.content : frame.none}>
              {/* Every page but Events (which has its own column and rail) is centred and at most
                  DESKTOP.page wide, like Facebook's: nothing stretches across a big monitor. An open
                  chat fills the space beside its list, like Messenger. */}
              <View style={wide ? [frame.column, pathname !== routes.events() && { maxWidth: DESKTOP.page }, chatListFor && { maxWidth: '100%' as const }] : frame.none}>
                {stack}
              </View>
            </View>
          </View>
        </View>
      </SentryErrorBoundary>
    </WebNavContext.Provider>
  )
}

const frame = StyleSheet.create({
  /** Narrow web: the box is there (so nothing under it remounts) but has no part in the layout. */
  none: { display: 'contents' },
  page: { flex: 1, backgroundColor: theme.colors.background },
  row: { flex: 1, flexDirection: 'row', minHeight: 0 },
  content: { flex: 1, minWidth: 0, backgroundColor: theme.colors.background },
  column: { flex: 1, width: '100%', alignSelf: 'center' },
})
