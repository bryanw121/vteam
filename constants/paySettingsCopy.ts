// Pay to join (#448): Settings → Payments' words, in their own file so they load with that screen.
/** Where Squarespace keeps API keys (developers.squarespace.com, Dec 2026). Every mention uses this. */
import { APP_NAME } from './copy'

export const SQS_KEY_MENU = 'Settings → Advanced → Developer API Keys'

export const PAY_SETTINGS_COPY = {
  intro: "Connect your Squarespace store and players who join your paid games pay there. They're in once their order comes through.",
  loadError: "Couldn't load your stores. Try again.",
  clubStore: 'Club store',
  /** Whose games a store takes payments for (Dec 3 2026: a host with two stores couldn't tell). */
  storeForClub: (club: string) => `For ${club}`,
  storeForYou: 'For your own games',
  connectTitle: 'Connect a Squarespace store',
  steps: [
    `In Squarespace, open ${SQS_KEY_MENU}.`,
    'Tap Generate key, then set Orders and Products to Read only.',
    'Copy the key (Squarespace shows it once) and paste it here.',
  ],
  plan: 'Needs the Squarespace Commerce Advanced plan.',
  // Optional: asked for, never required (#454).
  refundsStep: 'Optional: also set Transactions to Read only. Then refunds you make in Squarespace show up here on their own, and requests close by themselves.',
  seesRefunds: 'Sees refunds',
  noRefunds: 'Add Transactions (Read only) to the key to see refunds',
  keyPlaceholder: 'Paste the API key',
  keyTooShort: 'Paste the whole key from Squarespace.',
  removeTitle: (name: string) => `Remove ${name}?`,
  removeBody: 'Games paid there go back to free until you pick another way to pay.',
  // Dec 8 2026: a payment never seats anyone who didn't join in the app, even with a vteam email.
  unmatchedTitle: `Paid on your store, not joined in ${APP_NAME}`,
  unmatchedIntro: `These people bought on your store without joining the game in ${APP_NAME}, so they don't have a spot. Add them to the game or message them, then clear it.`,
  noEmail: 'No email on the order',
  creditTitle: 'Your credit',
  creditAt: (store: string) => `${store}. Join any of their open play games with it, whatever the price.`,
  expireOn: (credits: number, date: string) => `${credits} ${credits === 1 ? 'expires' : 'expire'} ${date}`,
  openCreditsTitle: 'Open credits',
  openCreditsIntro: 'Credits players have at your store. Each is one open play spot, whatever the game costs then.',
  openCredits: 'Open credits',
  players: (n: number) => `${n} ${n === 1 ? 'player' : 'players'}`,
  worthToday: "Worth at today's price",
  worthNote: (credits: number, price: string) => `${credits} × ${price} drop-in`,
  paidWith: (amount: string) => `Paid ${amount} when given`,
  expiringSoon: (n: number) => `${n} expire in the next 30 days`,
  holder: (credits: number, date: string) => `${credits} · next expires ${date}`,
  tournament: 'tournament',
  refundsTitle: 'Refund requests',
  refundsIntro: 'Refund it in Squarespace (Orders, open the order, Refund), then tap Refunded. For open play you can give a credit instead.',
  refundsIntroAuto: 'Refund it in Squarespace (Orders, open the order, Refund) and it closes here on its own. For open play you can give a credit instead.',
  aPlayer: 'A player',
  late: 'left within 24 hours',
  refunded: 'Refunded',
  giveCredit: 'Give a credit',
  decline: 'Decline',
} as const
