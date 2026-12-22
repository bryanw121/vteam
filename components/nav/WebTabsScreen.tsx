import type { ReactElement } from 'react'
import { useNavigationState } from 'expo-router/react-navigation'
import { useIsNarrowWeb } from '../../hooks/useIsNarrowWeb'

/**
 * Web: a page of the tabs' stack (the tabs, settings). Wide web mounts only the page on show: a
 * settings page closes the tab under it, and a tab opened from settings starts fresh. The page on
 * show is the same element at any width, so crossing the breakpoint keeps it.
 */
function WebTabsScreen({ routeKey, children }: { routeKey: string; children: ReactElement }) {
  const narrow = useIsNarrowWeb()
  const onTop = useNavigationState(state => state.routes[state.index]?.key === routeKey)
  return narrow || onTop ? children : null
}

/** For the stack's `screenLayout`, which calls it as a function: the hooks need the component. */
export const webTabsScreen = ({ children, route }: { children: ReactElement; route: { key: string } }) => <WebTabsScreen routeKey={route.key}>{children}</WebTabsScreen>
