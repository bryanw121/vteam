import { APP_NAME } from './copy'

/** The first-open notifications sheet (PushAskSheet, Dec 6 2026). Kept out of copy.ts so it loads with the sheet's own web chunk. */
export const PUSH_ASK_COPY = {
  title: "Don't miss a game",
  reasons: ['A reminder before your games', 'When a waitlist spot opens', 'New messages and games nearby'],
  turnOn: 'Turn on notifications',
  notNow: 'Not now',
  on: 'Notifications are on. Change them any time in Settings.',
  blocked: 'Notifications are off. You can turn them on in Settings.',
  appTitle: 'Get game alerts in the app',
  appBody: `iPhone sends alerts from the ${APP_NAME} app, not from Safari. Sign in there with this account.`,
  getApp: `Get the ${APP_NAME} app`,
} as const
