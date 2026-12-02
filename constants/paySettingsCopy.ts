// Pay to join (#448): Settings → Payments' words, in their own file so they load with that screen.
export const PAY_SETTINGS_COPY = {
  intro: "Connect your Squarespace store and players who join your paid games pay there. They're in once their order comes through.",
  loadError: "Couldn't load your stores. Try again.",
  clubStore: 'Club store',
  connectTitle: 'Connect a Squarespace store',
  steps: [
    'In Squarespace, open Settings → Developer API keys.',
    'Generate a key with Orders and Products set to read.',
    'Paste it here.',
  ],
  keyPlaceholder: 'Paste the API key',
  keyTooShort: 'Paste the whole key from Squarespace.',
  removeTitle: (name: string) => `Remove ${name}?`,
  removeBody: 'Games paid there go back to free until you pick another way to pay.',
  unmatchedTitle: 'Payments nobody matched',
  unmatchedIntro: "These came in on your store, but the email isn't anyone's on vteam. Message them, then clear it.",
  noEmail: 'No email on the order',
} as const
