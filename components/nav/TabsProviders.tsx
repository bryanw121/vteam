import { useMemo } from 'react'
import { TabsActiveContext, TabsContext, TabsShellContext } from '../../contexts/tabs'
import type { TabsProvidersProps } from '../../types'

/**
 * The three tab contexts from one value (#426). The shell value keeps its identity while only
 * the active tab changes, so feed screens on `TabsShellContext` don't re-render on a tab switch.
 */
export function TabsProviders({ value, children }: TabsProvidersProps) {
  const { goToTab, eventsRefreshTick, pagerBlocked, setTabBarHidden, tabBarHeight, docScrollActive, activeTabIndex } = value
  const shell = useMemo(
    () => ({ goToTab, eventsRefreshTick, pagerBlocked, setTabBarHidden, tabBarHeight, docScrollActive }),
    [goToTab, eventsRefreshTick, pagerBlocked, setTabBarHidden, tabBarHeight, docScrollActive],
  )
  const active = useMemo(() => ({ activeTabIndex }), [activeTabIndex])
  const all = useMemo(() => ({ ...shell, activeTabIndex }), [shell, activeTabIndex])
  return (
    <TabsShellContext.Provider value={shell}>
      <TabsActiveContext.Provider value={active}>
        <TabsContext.Provider value={all}>{children}</TabsContext.Provider>
      </TabsActiveContext.Provider>
    </TabsShellContext.Provider>
  )
}
