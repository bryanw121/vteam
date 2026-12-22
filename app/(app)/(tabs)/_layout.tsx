import React, { useCallback, useRef, useState } from "react";
import { useFocusEffect, useIsFocused, Stack, usePathname, useRouter, useSegments } from "expo-router";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TabsProviders } from "../../../components/nav/TabsProviders";
import { useWebNav } from "../../../contexts/webNav";
import { theme, BREAKPOINTS, TABS, tabIndexFromPath, SWIPE_NAVIGATION } from "../../../constants";
import { webTabsScreen } from "../../../components/nav/WebTabsScreen";
import { TabBar } from "../../../components/nav/TabBar";
import { useChatUnread } from "../../../hooks/useChatUnread";
import { useDocScrollMode } from "../../../hooks/useDocScrollMode";
import { useIsNarrowWeb } from "../../../hooks/useIsNarrowWeb";
import { useHidingTabBar } from "../../../hooks/nav/useHidingTabBar";
import { useTabAddress } from "../../../hooks/nav/useTabAddress";
import { shouldRefreshEventsOnFocus } from "../../../utils/monthKeys";
import { tabPressResetsStack } from "../../../utils/navShell";
import { useTourShell } from "../../../contexts/tour";
import { openTab } from "../../../lib/openTab";
import { setTabAddress } from "../../../lib/tabAddress";

// The pager's shell (#426): tab state, the contexts tab screens read, and the stack. The bar
// itself is components/nav/TabBar; wide web draws the top bar in (app)/_layout instead.
const noopSetTabBarHidden = (_hidden: boolean) => {};

export default function TabsLayout() {
  const pathname = usePathname();
  // Start on the tab the URL names, so a direct link to /clubs or /profile on
  // narrow web (where the pager, not the router, picks the visible tab) opens it.
  const [activeTabIndex, setActiveTabIndex] = useState(() => tabIndexFromPath(pathname));
  const [eventsRefreshTick, setEventsRefreshTick] = useState(0);
  const pagerBlocked = useRef(false);

  const blurredAtMs = useRef<number | null>(null);
  useFocusEffect(useCallback(() => {
    if (shouldRefreshEventsOnFocus(blurredAtMs.current, Date.now())) {
      setEventsRefreshTick(t => t + 1);
    }
    return () => { blurredAtMs.current = Date.now(); };
  }, []));

  const insets = useSafeAreaInsets();

  // In a mobile browser the home indicator area is already covered by the browser
  // chrome, so applying the full safe-area-inset-bottom creates a visible gap
  // between the tab bar and the URL bar. Zero it out unless in standalone mode.
  const isWebBrowser = Platform.OS === 'web' && typeof window !== 'undefined' &&
    !(window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true)
  const topInset = isWebBrowser ? 0 : insets.top
  const bottomInset = isWebBrowser ? 0 : (insets.bottom || theme.spacing.md)

  const webNav = useWebNav();
  const router = useRouter();
  const isNarrowWeb = useIsNarrowWeb(BREAKPOINTS.sidebar);
  const chatUnread = useChatUnread();

  // Document-scroll mode: narrow web on Events/Clubs/Profile tabs (or an event
  // page). Toggles body.doc-scroll so the page itself scrolls (browser bars collapse).
  const docScrollActive = useDocScrollMode(isNarrowWeb, activeTabIndex, pathname);

  // The bar slides away scrolling down and back scrolling up (in doc-scroll mode, one
  // window listener for every tab instead of per-screen ScrollView onScroll).
  const tabBar = useHidingTabBar(bottomInset, docScrollActive);
  const setTabBarHidden = tabBar.setHidden;
  const tabBarHeight = tabBar.height;

  // Stable callback so the TabsContext value (memoized below) doesn't change
  // identity on every render.
  const segments = useSegments() as string[];
  const onPager = segments.includes("(main)");
  // On phones a switch also moves the address, so the same link works again later (#737).
  // (The web's address follows in useTabAddress.)
  const shown = useRef({ onPager, pathname });
  shown.current = { onPager, pathname };
  const goToTab = useCallback((index: number) => {
    setActiveTabIndex(index);
    setTabBarHidden(false);
    const tab = TABS[index];
    if (Platform.OS !== "web" && shown.current.onPager && tab && shown.current.pathname !== tab.path) setTabAddress(router, tab.path);
  }, [router, setTabBarHidden]);

  /** When a stack screen (settings or another user's profile) is open, switch tabs by resetting the stack to the right home route. */
  function handleTabPress(tabIndex: number) {
    if (Platform.OS !== "web") {
      if (!onPager) openTab(router, TABS[tabIndex].path, "replace");
    } else if (tabPressResetsStack(pathname)) {
      router.replace(TABS[tabIndex].path);
    }
    goToTab(tabIndex);
  }

  // Let a guided tour move between tabs. Wide web routes each tab as a page;
  // mobile / narrow web switches the pager (leaving a stack screen first).
  const wideWeb = Platform.OS === "web" && !isNarrowWeb;
  useTourShell({
    showTab: index => {
      if (wideWeb) {
        if (pathname !== TABS[index].path) webNav.goToTab(index);
      } else if (index !== activeTabIndex || pathname !== TABS[index].path) {
        handleTabPress(index);
      }
    },
    revealChrome: () => setTabBarHidden(false),
  });

  // Wide web: the tab is the one the address names. Followed while rendering, not in an effect, so
  // the page never draws the old tab first, and kept while a page is open over the tabs (Back
  // returns to the same tab; crossing the breakpoint keeps it). Only the copy on show follows.
  const focused = useIsFocused();
  const addressTab = TABS.findIndex(tab => tab.path === pathname);
  if (wideWeb && focused && addressTab >= 0 && addressTab !== activeTabIndex) setActiveTabIndex(addressTab);

  useTabAddress({ pathname, onPager, focused, isNarrowWeb, activeTabIndex, setActiveTabIndex, shownTab: activeTabIndex });

  // Wide web has the top bar ((app)/_layout) instead of the bar, and no document scroll. The tree
  // is the same at every width, so nothing remounts when a window or a phone crosses 768 px.
  const shell = wideWeb
    ? { goToTab: webNav.goToTab, eventsRefreshTick, pagerBlocked, setTabBarHidden: noopSetTabBarHidden, tabBarHeight: 0, docScrollActive: false, activeTabIndex }
    : { goToTab, eventsRefreshTick, pagerBlocked, setTabBarHidden, tabBarHeight, docScrollActive, activeTabIndex };

  return (
    <TabsProviders value={shell}>
      <View style={[
        { backgroundColor: theme.colors.background, paddingTop: topInset },
        wideWeb && { paddingTop: 0 },
        // Doc-scroll mode: auto height so content extends the document (body scrolls)
        docScrollActive ? ({ minHeight: '100dvh' } as any) : { flex: 1 },
      ]}>
        <Stack
          screenLayout={Platform.OS === "web" ? webTabsScreen : undefined}
          screenOptions={({ route }) => {
            const isMain = route.name === "(main)";
            return {
              // Settings draw their own ScreenHeader (settings/_layout, #377).
              headerShown: !wideWeb && !isMain && route.name !== "settings",
              headerShadowVisible: false,
              headerTintColor: theme.colors.primaryText,
              headerStyle: { backgroundColor: theme.colors.background },
              gestureEnabled: SWIPE_NAVIGATION.back,
              animation: "slide_from_right",
              ...(SWIPE_NAVIGATION.back && Platform.OS === "ios" && !isMain
                ? { fullScreenGestureEnabled: true }
                : {}),
              contentStyle: {
                backgroundColor: theme.colors.background,
                ...(isMain ? {} : { paddingBottom: shell.tabBarHeight }),
              },
            };
          }}
        >
          {/* One copy of the four tabs on phones (#737): a link or a push to a tab comes back to it instead of stacking another. */}
          <Stack.Screen name="(main)" dangerouslySingular={Platform.OS !== "web"} />
        </Stack>

        {!wideWeb && (
          <TabBar
            activeTabIndex={activeTabIndex}
            chatUnread={chatUnread}
            onTabPress={handleTabPress}
            translateY={tabBar.translateY}
            onLayout={tabBar.onLayout}
            bottomInset={bottomInset}
          />
        )}
      </View>
    </TabsProviders>
  );
}
