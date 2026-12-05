import { APP_NAME } from './copy'

// Its own file so the words load with the event screen, not in every visitor's first download.
/** Pay to join with Squarespace (#448). Short on purpose: players read this while paying. */
export const PAY_COPY = {
  before: (price: string) => `${price}, paid on Squarespace. You're in once you pay.`,
  held: 'Pay to get in',
  pill: 'Pay to get in',
  checking: 'Confirming your payment…',
  pending: 'Payment pending',
  pendingNote: "We're checking with Squarespace. You're in as soon as your order shows up.",
  payAgain: (price: string) => `Didn't finish paying? Pay ${price}`,
  paid: (price: string) => `Paid ${price}. You're in.`,
  released: 'Time ran out. Join again to pay and play.',
  emailLabel: 'You are paying with this email',
  emailMustMatch: 'This email must match the one on Squarespace.',
  copyLabel: 'Copy your email',
  copied: 'Email copied',
  copyFailed: "Couldn't copy. Press and hold the email instead.",
  payButton: (price: string) => `Pay ${price} on Squarespace`,
  altOpen: 'Used a different email on Squarespace?',
  altLabel: 'The email you used on Squarespace',
  altSave: 'Use this email',
  altSaved: 'Got it.',
  altInvalid: 'Enter the full email, like name@example.com.',
  sheetTitle: "You're in once you pay",
  /** Footer while the spot is held and not paid (Dec 3 2026): what's left to do, never "Leave event". */
  footerPay: (price: string, left: string) => `Pay ${price} · ${left}`,
  giveUp: 'Give up spot',
  giveUpTeam: 'Give up spots',
} as const

/** Team passes (Dec 5 2026): pick a pass, hold the team's spots, name teammates any time before the start. */
export const TEAM_COPY = {
  pickTitle: 'Pick a pass',
  individual: 'Individual',
  individualNote: '1 spot: just you',
  team: 'Team pass',
  teamNote: (spots: number) => `${spots} spots: you + ${spots - 1}`,
  savesSingles: (amount: string, spots: number) => `${amount} less than ${spots} singles`,
  needs: (spots: number, left: number) => `Needs ${spots} spots · ${left} left`,
  namesLabel: 'Teammates (optional)',
  namesNote: 'Add names now or later. Every spot is held for your team either way.',
  teammate: (n: number) => `Teammate ${n}`,
  joinIndividual: (price: string) => `Join · ${price}`,
  holdTeam: (spots: number, price: string) => `Hold ${spots} spots · ${price}`,
  joinFrom: (price: string) => `Join · from ${price}`,
  held: (spots: number) => `${spots} spots held`,
  paid: (price: string) => `Paid ${price}. Your team is in.`,
  yourTeam: 'Your team',
  teamSize: (spots: number) => `Team pass · ${spots} spots`,
  you: 'You',
  open: 'Open spot',
  tapToName: `Tap a spot to add a player on ${APP_NAME} or just a name. You can change them until the game starts.`,
  locked: 'The game has started, so the team is set.',
  renameTitle: 'Teammate',
  renameLabel: 'Name',
  renamePlaceholder: 'First name, or leave blank',
  save: 'Save',
  clear: 'Clear name',
  saveFailed: "Couldn't save that name",
  joinFailed: "Couldn't hold the spots",
  leaveNote: (host: string) => `${host} refunds a team pass on Squarespace. Leaving gives up every spot.`,
} as const

/** Leaving a game paid on Squarespace, and credit (#454). */
export const REFUND_COPY = {
  refundedBadge: 'Refunded',
  credit: 'Get an open play credit back',
  creditNote: (host: string) => `Use it on any open play game with ${host}, whatever it costs then. It doesn't expire.`,
  askMoney: 'Ask for my money back',
  askMoneyNote: (host: string) => `${host} refunds it on Squarespace.`,
  lateNote: "It starts within 24 hours, so this spot isn't refunded.",
  tournamentNote: (host: string) => `Tournament refunds are up to ${host}, the organizer.`,
  justLeave: 'Just leave',
  askLate: (host: string) => `Ask ${host} for a refund`,
  leftCredit: 'Left. You have an open play credit for your next game.',
  leftAsked: (host: string) => `Left. ${host} will see your refund request.`,
  leaveFailed: "Couldn't leave",
  joinWithCredit: 'Join · use open play credit',
  useCredit: 'Use open play credit',
  joinedWithCredit: "You're in. Used an open play credit.",
  creditHere: (credits: string) => `You have ${credits} here. Join uses one, nothing to pay.`,
  joinFailed: "Couldn't join",
} as const


/** Plus ones who are on VTeam (Dec 5 2026): a +1 or a team spot filled by a real player. */
export const PLUS_ONE_COPY = {
  onVteam: `On ${APP_NAME}`,
  onVteamNote: 'They get the game, reminders and points.',
  search: 'Search players',
  friends: 'Friends',
  notOnVteam: `Not on ${APP_NAME}?`,
  justName: 'Just a name',
  added: "Added. They're in and we told them.",
  addedWaitlist: "Added. The game is full, so they're on the waitlist.",
  addFailed: "Couldn't add them",
  addPlayer: 'Add',
  remove: 'Take off the team',
  removeFailed: "Couldn't take them off",
  noResults: 'No players found.',
  paidGame: 'On a paid game, friends join and pay themselves.',
} as const
