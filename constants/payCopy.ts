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

