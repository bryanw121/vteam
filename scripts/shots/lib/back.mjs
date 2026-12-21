// What scripts/shots/back-flow.mjs checks: open a screen, a child, then the app's own Back.

/** Profile's menu rows: every one that opens a page is a case of its own (read from the screen). */
export const PROFILE_MENU = '[data-testid^="profile-menu-"]'

/**
 * The other trips. `from`: where the trip starts (and where Back must land); `child`: what to tap
 * there; `mark`: something only `from` shows, so landing on the right address with the wrong
 * screen fails too.
 */
export const BACK_CASES = IDS => [
  { name: 'events → event', from: '/', child: '[data-testid="event-card"]', mark: '[data-testid="event-card"]' },
  { name: 'clubs → club', from: '/clubs', child: '[data-testid^="club-tile-"]', mark: '[data-testid^="club-tile-"]' },
  // Phones only: on desktop the list is beside the chat, with no Back (chat-panes-flow.mjs).
  { name: 'chat → conversation', from: '/chat', child: '[data-testid="conversation-row"]', mark: '[data-testid="conversation-row"]', viewports: ['phone'] },
  { name: 'tournaments → tournament', from: '/tournaments', child: '[data-testid^="tournament-row-"]', mark: '[data-testid^="tournament-row-"]' },
  { name: 'club → event', from: `/club/${IDS.club.eastside}`, child: '[data-testid="event-card"]', mark: '[data-testid="club-leave"], [data-testid="club-join"], [data-testid="club-new-post"]' },
  // #575: the chat header's name opens the other player; Back returns to the chat.
  { name: 'chat → player profile', from: `/chat/${IDS.conversation.jordan}`, child: '[data-testid="dm-header-profile"]', mark: '[data-testid="dm-header-profile"]' },
  { name: 'event → player profile', from: `/event/${IDS.event.fridayNight}?tab=people`, child: '[data-testid^="roster-player-"]', mark: '[data-testid="event-hero-title"]' },
]

/** One line when Back went somewhere other than where the trip started; null when it didn't. */
export function backFinding({ name, viewport, from, opened, after, markShown }) {
  if (after !== from) return `${name} (${viewport}): Back from ${opened} went to ${after || '(nowhere)'}, not ${from}`
  if (!markShown) return `${name} (${viewport}): Back from ${opened} reached ${from} but the screen didn't show`
  return null
}
