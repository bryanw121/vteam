import { badgeLabel, nextTabBarHidden, tabBarAfterScroll, tabPressResetsStack, TAB_BAR_REVEAL_TOP } from '../utils/navShell'

describe('navShell (#426)', () => {
  it('labels unread counts', () => {
    expect(badgeLabel(0)).toBeNull()
    expect(badgeLabel(-1)).toBeNull()
    expect(badgeLabel(NaN)).toBeNull()
    expect(badgeLabel(1)).toBe('1')
    expect(badgeLabel(99)).toBe('99')
    expect(badgeLabel(100)).toBe('99+')
  })

  it('hides the tab bar scrolling down and shows it scrolling up or near the top', () => {
    expect(nextTabBarHidden(TAB_BAR_REVEAL_TOP, 0)).toBe(false)
    expect(nextTabBarHidden(30, 400)).toBe(false)
    expect(nextTabBarHidden(400, 300)).toBe(true)
    expect(nextTabBarHidden(300, 400)).toBe(false)
    expect(nextTabBarHidden(403, 400)).toBeNull()
    expect(nextTabBarHidden(397, 400)).toBeNull()
  })

  it('leaves a held bar alone whatever the page scrolls (#791)', () => {
    for (const [y, prev] of [[0, 0], [30, 400], [400, 300], [300, 400], [403, 400]]) {
      expect(tabBarAfterScroll(y, prev, true)).toBeNull()
      expect(tabBarAfterScroll(y, prev, false)).toBe(nextTabBarHidden(y, prev))
    }
  })

  it('resets the stack only from settings, another player and a conversation', () => {
    expect(tabPressResetsStack('/settings/account')).toBe(true)
    expect(tabPressResetsStack('/profile/abc')).toBe(true)
    expect(tabPressResetsStack('/chat/123')).toBe(true)
    expect(tabPressResetsStack('/chat')).toBe(true)
    expect(tabPressResetsStack('/profile')).toBe(false)
    expect(tabPressResetsStack('/')).toBe(false)
    expect(tabPressResetsStack('/clubs')).toBe(false)
    expect(tabPressResetsStack('/profile/abc/edit')).toBe(false)
  })
})
