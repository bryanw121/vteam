import { useEffect } from 'react'
import { Platform } from 'react-native'
import { useRouter } from 'expo-router'
import { TABS } from '../../constants'
import { noteScreen } from '../../lib/analytics'
import { toRoute } from '../../utils/routes'
import { queryString } from '../../utils/urlState'
import { tabParams } from '../../utils/tabViews'
import { setTabAddress } from '../../lib/tabAddress'

type Options = {
  pathname: string
  /** The tab layout's route segments include "(main)": the pager is on screen. */
  onPager: boolean
  /** This copy of the tabs is the one on show (a tab opened from another page can leave one under it). */
  focused: boolean
  isNarrowWeb: boolean
  activeTabIndex: number
  setActiveTabIndex: (index: number) => void
  /** The tab on show (wide web: the one the address names; elsewhere the pager's). */
  shownTab: number
}

/**
 * The pager's tabs and the address (#426):
 * - usage metrics: the pager's tabs share one route, so the screen type is the tab on show
 *   (the root layout records every other route by its pattern);
 * - narrow web keeps the address on the tab that's showing, with that tab's filters, so a copied
 *   link opens the same tab, and back/forward or a link to another tab's path moves the pager.
 *   Replaced, not pushed: switching tabs isn't a step for Back (the wide-web sidebar does the same).
 *   Written with setTabAddress, so the tab screens stay mounted (lib/tabAddress);
 * - phones follow the address the same way (#737): a link, a push or a button to a tab's path moves
 *   the pager. A tab press writes it in the tabs layout (goToTab).
 */
export function useTabAddress({ pathname, onPager, focused, isNarrowWeb, activeTabIndex, setActiveTabIndex, shownTab }: Options) {
  const router = useRouter()

  useEffect(() => {
    if (onPager) noteScreen(TABS[shownTab].path)
  }, [onPager, shownTab])

  const native = Platform.OS !== 'web'
  useEffect(() => {
    if (!native || !onPager) return
    const fromPath = TABS.findIndex(t => t.path === pathname)
    if (fromPath >= 0) setActiveTabIndex(fromPath)
  }, [native, onPager, pathname, setActiveTabIndex])

  const narrowWebPager = Platform.OS === 'web' && isNarrowWeb && onPager && focused
  useEffect(() => {
    if (!narrowWebPager) return
    const tab = TABS[activeTabIndex]
    if (pathname !== tab.path) setTabAddress(router, toRoute(tab.path + queryString(tabParams(tab.key))))
  }, [narrowWebPager, activeTabIndex]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!narrowWebPager) return
    const fromPath = TABS.findIndex(t => t.path === pathname)
    if (fromPath >= 0) setActiveTabIndex(fromPath)
  }, [narrowWebPager, pathname, setActiveTabIndex])
}
