import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect, Stack, usePathname, useRouter, useSegments } from "expo-router";
import { Animated, Platform, Pressable, StyleSheet, TouchableOpacity, View } from "react-native";
import { Text } from "../../../components/ui/Text";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Slot } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TabsActiveContext, TabsContext, TabsShellContext } from "../../../contexts/tabs";
import { useWebNav } from "../../../contexts/webNav";
import { shared, theme, BREAKPOINTS, TABS, TIGHT_TEXT_SCALE, tabIndexFromPath, SWIPE_NAVIGATION } from "../../../constants";
import { colorScheme } from "../../../constants/theme";
import { CreateMenuList } from "../../../components/CreateMenuList";
import { useChatUnread } from "../../../hooks/useChatUnread";
import { useDocScrollMode } from "../../../hooks/useDocScrollMode";
import { useIsNarrowWeb } from "../../../hooks/useIsNarrowWeb";
import { shouldRefreshEventsOnFocus } from "../../../utils/monthKeys";
import { toRoute } from "../../../utils/routes";
import { queryString } from "../../../utils/urlState";
import { tabParams } from "../../../utils/tabViews";
import { useCreateMenu } from "../../../hooks/nav/useCreateMenu";
import { UnreadPip } from "../../../components/ui/UnreadPip";
import { nextTabBarHidden, tabPressResetsStack } from "../../../utils/navShell";
import { useTourShell } from "../../../contexts/tour";
import { TourTarget } from "../../../components/tour/TourTarget";
import { noteScreen } from "../../../lib/analytics";
import { TOUR_TARGETS } from "../../../constants";

// The bottom bar renders TABS (constants/navigation.ts) in pager order, with the
// create button inserted before the Chat tab.
/** How far above the pill the feed fades out (part of tabBarHeight, so content still clears the bar). */
const NAV_FADE = 20;
/** The pill's own height on web (68 + its 1 px outline top and bottom); with the fade and bottom padding it gives the first-paint estimate of the bar. */
const NAV_PILL_HEIGHT = 70;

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

  const createMenu = useCreateMenu();
  const { hide: closeCreateMenu, openRef: createMenuOpenRef } = createMenu;
  const insets = useSafeAreaInsets();

  // In a mobile browser the home indicator area is already covered by the browser
  // chrome, so applying the full safe-area-inset-bottom creates a visible gap
  // between the tab bar and the URL bar. Zero it out unless in standalone mode.
  const isWebBrowser = Platform.OS === 'web' && typeof window !== 'undefined' &&
    !(window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true)
  const topInset = isWebBrowser ? 0 : insets.top
  const bottomInset = isWebBrowser ? 0 : (insets.bottom || theme.spacing.md)

  const tabBarTranslateY = useRef(new Animated.Value(0)).current;
  // Start from the bar's real size, not a guess: content padded by a wrong first height moves once the bar is measured.
  const tabBarEstimate = NAV_FADE + NAV_PILL_HEIGHT + Math.max(bottomInset, 10) + 10;
  const tabBarNaturalHeight = useRef(tabBarEstimate);
  const [tabBarHeight, setTabBarHeight] = useState(tabBarEstimate);
  const tabBarHiddenRef = useRef(false);
  const setTabBarHidden = useCallback((hidden: boolean) => {
    if (tabBarHiddenRef.current === hidden) return;
    tabBarHiddenRef.current = hidden;
    Animated.timing(tabBarTranslateY, {
      toValue: hidden ? tabBarNaturalHeight.current : 0,
      duration: 220,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [tabBarTranslateY]);
  const webNav = useWebNav();
  const router = useRouter();
  const isNarrowWeb = useIsNarrowWeb(BREAKPOINTS.sidebar);
  const chatUnread = useChatUnread();

  // Document-scroll mode: narrow web on Events/Clubs/Profile tabs (or an event
  // page). Toggles body.doc-scroll so the page itself scrolls (browser bars collapse).
  const docScrollActive = useDocScrollMode(isNarrowWeb, activeTabIndex, pathname);

  // In doc-scroll mode the tab bar hide/show is driven by window scroll here
  // (one listener for all tabs) instead of per-screen ScrollView onScroll.
  const lastWindowScrollY = useRef(0);
  useEffect(() => {
    if (!docScrollActive || typeof window === 'undefined') return;
    const onScroll = () => {
      const y = window.scrollY;
      const hidden = nextTabBarHidden(y, lastWindowScrollY.current);
      lastWindowScrollY.current = y;
      if (hidden !== null) setTabBarHidden(hidden);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [docScrollActive, setTabBarHidden]);

  // Stable callback so the TabsContext value (memoized below) doesn't change
  // identity on every render — keeps tab screens from re-rendering on a create-menu toggle.
  const goToTab = useCallback((index: number) => {
    setActiveTabIndex(index);
    if (createMenuOpenRef.current) closeCreateMenu();
    setTabBarHidden(false);
  }, [closeCreateMenu, createMenuOpenRef, setTabBarHidden]);

  /** When a stack screen (settings or another user's profile) is open, switch tabs by resetting the stack to the right home route. */
  function handleTabPress(tabIndex: number) {
    if (tabPressResetsStack(pathname)) {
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

  const tabsShellValue = useMemo(() => ({
    goToTab,
    eventsRefreshTick,
    pagerBlocked,
    setTabBarHidden,
    tabBarHeight,
    docScrollActive,
  }), [goToTab, eventsRefreshTick, pagerBlocked, setTabBarHidden, tabBarHeight, docScrollActive]);

  const tabsActiveValue = useMemo(() => ({ activeTabIndex }), [activeTabIndex]);

  const tabsContextValue = useMemo(() => ({
    ...tabsShellValue,
    activeTabIndex,
  }), [tabsShellValue, activeTabIndex]);

  const wideWebShellValue = useMemo(() => ({
    goToTab: webNav.goToTab,
    eventsRefreshTick,
    pagerBlocked,
    setTabBarHidden: noopSetTabBarHidden,
    tabBarHeight: 0,
    docScrollActive: false,
  }), [webNav.goToTab, eventsRefreshTick, pagerBlocked]);

  // Wide web routes each tab as its own page, so the "active" tab is whichever the
  // URL names. Clubs and Chat only fetch while active — a hardcoded 0 here meant
  // they never fetched on desktop and spun forever.
  const wideWebTabIndex = tabIndexFromPath(pathname);
  const wideWebActiveValue = useMemo(() => ({ activeTabIndex: wideWebTabIndex }), [wideWebTabIndex]);

  const wideWebTabsValue = useMemo(() => ({
    ...wideWebShellValue,
    activeTabIndex: wideWebTabIndex,
  }), [wideWebShellValue, wideWebTabIndex]);

  // Usage metrics: the pager's tabs share one route, so the screen type there is the tab on
  // show (the root layout records every other route by its pattern).
  const segments = useSegments() as string[];
  const onPager = segments.includes("(main)");
  const shownTab = Platform.OS === "web" && !isNarrowWeb ? wideWebTabIndex : activeTabIndex;
  useEffect(() => {
    if (onPager) noteScreen(TABS[shownTab].path);
  }, [onPager, shownTab]);

  // Narrow web keeps the address on the tab that's showing (with that tab's
  // filters), so a copied link opens the same tab; and back/forward or a link to
  // another tab's path moves the pager there. Replace, not push: switching tabs
  // isn't a step for Back (the wide-web sidebar does the same).
  const narrowWebPager = Platform.OS === "web" && isNarrowWeb && onPager;
  useEffect(() => {
    if (!narrowWebPager) return;
    const tab = TABS[activeTabIndex];
    if (pathname !== tab.path) router.replace(toRoute(tab.path + queryString(tabParams(tab.key))));
  }, [narrowWebPager, activeTabIndex]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!narrowWebPager) return;
    const fromPath = TABS.findIndex(t => t.path === pathname);
    if (fromPath >= 0) setActiveTabIndex(fromPath);
  }, [narrowWebPager, pathname]);

  // ── Web (wide): sidebar in (app)/_layout — let Expo Router render the route ─
  // Placed after all hooks so hook order is stable across the breakpoint.
  if (Platform.OS === "web" && !isNarrowWeb) {
    return (
      <TabsShellContext.Provider value={wideWebShellValue}>
        <TabsActiveContext.Provider value={wideWebActiveValue}>
          <TabsContext.Provider value={wideWebTabsValue}>
            <View style={{ flex: 1 }}>
              <Slot />
            </View>
          </TabsContext.Provider>
        </TabsActiveContext.Provider>
      </TabsShellContext.Provider>
    );
  }

  return (
    <TabsShellContext.Provider value={tabsShellValue}>
    <TabsActiveContext.Provider value={tabsActiveValue}>
    <TabsContext.Provider value={tabsContextValue}>
      <View style={[
        { backgroundColor: theme.colors.background, paddingTop: topInset },
        // Doc-scroll mode: auto height so content extends the document (body scrolls)
        docScrollActive ? ({ minHeight: '100dvh' } as any) : { flex: 1 },
      ]}>
        <Stack
          screenOptions={({ route }) => {
            const isMain = route.name === "(main)";
            return {
              // Settings draw their own ScreenHeader (settings/_layout, #377).
              headerShown: !isMain && route.name !== "settings",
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
                ...(isMain ? {} : { paddingBottom: tabBarHeight }),
              },
            };
          }}
        />

        {createMenu.open && (
          <Pressable
            style={Platform.OS === 'web'
              ? ({ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 } as any)
              : StyleSheet.absoluteFill}
            onPress={createMenu.hide}
          >
            <BlurView
              pointerEvents="none"
              intensity={36}
              tint={colorScheme}
              style={StyleSheet.absoluteFill}
            />
            <View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.fabMenuBackdropDim }]}
            />
          </Pressable>
        )}

        {createMenu.open && (
          <Animated.View
            style={{
              position: (Platform.OS === 'web' ? 'fixed' : 'absolute') as any,
              bottom: tabBarHeight + theme.spacing.sm,
              right: theme.spacing.lg,
              alignItems: "flex-end",
              opacity: createMenu.anim,
              transform: [{ translateY: createMenu.rise }],
            }}
          >
            <CreateMenuList variant="overlay" onSelect={createMenu.choose} />
          </Animated.View>
        )}

        {/* FAB button is now embedded in the nav bar — no separate FAB */}

        <Animated.View
          style={{
            // 'fixed' on web: stays pinned to the viewport while the document scrolls
            position: (Platform.OS === 'web' ? 'fixed' : 'absolute') as any,
            bottom: 0, left: 0, right: 0,
            transform: [{ translateY: tabBarTranslateY }],
          }}
          onLayout={e => {
            const h = e.nativeEvent.layout.height;
            tabBarNaturalHeight.current = h;
            setTabBarHeight(h);
          }}
        >
          {/* Bottom padding spacer — counted in tabBarHeight for content offset.
              No solid band: the feed fades out behind the pill instead of stopping in a hard line. */}
          <View style={{ paddingTop: NAV_FADE, paddingBottom: Math.max(bottomInset, 10) + 10 }}>
            <LinearGradient
              pointerEvents="none"
              colors={[theme.colors.background + '00', theme.colors.background + 'E6', theme.colors.background]}
              locations={[0, 0.5, 1]}
              style={StyleSheet.absoluteFill}
            />
            <View style={{
              flexDirection: "row",
              marginHorizontal: 14,
              // Party invite: a lavender pill that floats above the feed (outline + lift so cards don't blend into it)
              backgroundColor: theme.colors.navPill,
              borderRadius: theme.radius.full,
              borderWidth: 1,
              borderColor: theme.colors.primary + '33',
              paddingVertical: 8,
              paddingHorizontal: 10,
              alignItems: 'center',
              shadowColor: theme.colors.text,
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: 0.16,
              shadowRadius: 18,
              elevation: 8,
            }}>
              {TABS.map(tab => {
                const active = activeTabIndex === tab.pageIndex;

                // Insert Create button between Clubs and Chat
                const createBtn = tab.key === 'chat' ? (
                  <TourTarget key="create" id={TOUR_TARGETS.create}>
                  <TouchableOpacity
                    onPress={createMenu.toggle}
                    accessibilityRole="button"
                    accessibilityLabel={createMenu.open ? 'Close create menu' : 'Create'}
                    accessibilityState={{ expanded: createMenu.open }}
                    testID="create-menu-button"
                    style={{
                      width: 48, height: 48, borderRadius: 24,
                      backgroundColor: createMenu.open ? theme.colors.primaryDark : theme.colors.primary,
                      alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    <Animated.View style={{ transform: [{ rotate: createMenu.rotate }] }}>
                      <Ionicons name="add" size={26} color={theme.colors.onPrimary} />
                    </Animated.View>
                  </TouchableOpacity>
                  </TourTarget>
                ) : null;

                return (
                  <React.Fragment key={tab.key}>
                    {createBtn}
                    <TourTarget id={TOUR_TARGETS.tab(tab.key)} style={{ flex: 1 }}>
                    <TouchableOpacity
                      onPress={() => handleTabPress(tab.pageIndex)}
                      accessibilityRole="button"
                      accessibilityLabel={active ? `${tab.name}, current tab` : tab.name}
                      style={{
                        alignItems: "center", gap: 3,
                        paddingVertical: 6, borderRadius: 14,
                        backgroundColor: 'transparent',
                      }}
                    >
                      <View style={{ position: "relative" }}>
                        <Ionicons
                          name={tab.icon}
                          size={20}
                          color={active ? theme.colors.primaryText : theme.colors.navInk}
                        />
                        {tab.key === 'chat' && <UnreadPip count={chatUnread} size="sm" style={shared.navIconBadge} testID="chat-unread-badge" />}
                      </View>
                      <Text numberOfLines={1} maxFontSizeMultiplier={TIGHT_TEXT_SCALE} style={{
                        fontSize: theme.font.size.xs,
                        fontFamily: active ? theme.fonts.bodySemiBold : theme.fonts.body,
                        color: active ? theme.colors.primaryText : theme.colors.navInk,
                        letterSpacing: 0.3,
                      }}>
                        {tab.mobileLabel}
                      </Text>
                    </TouchableOpacity>
                    </TourTarget>
                  </React.Fragment>
                );
              })}
            </View>
          </View>
        </Animated.View>
      </View>
    </TabsContext.Provider>
    </TabsActiveContext.Provider>
    </TabsShellContext.Provider>
  );
}
