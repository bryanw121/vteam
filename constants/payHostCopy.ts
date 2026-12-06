// Pay to join (#448): the host form's words, in their own file so they load with the form.
export const PAY_FORM_COPY = {
  priceHeading: 'Price',
  modes: { free: 'Free', squarespace: 'Squarespace', venmo: 'Venmo' },
  connectFirst: 'Connect your Squarespace store to take payments.',
  connect: 'Connect a store',
  pickProduct: 'Pick the product players buy',
  change: 'Change',
  pickerTitle: 'What do players buy?',
  pasteLink: 'Or paste the product link',
  pasteNoMatch: "That link isn't a product in this store.",
  noProducts: 'No products in this store yet. Add one in Squarespace.',
  productsError: "Couldn't load the products. Try again.",
  linkFailed: "The game saved, but linking the Squarespace product didn't. Open it and pick the product again.",
  /** Team pass (Dec 5 2026): an optional second product that covers several spots. */
  teamHeading: 'Team pass (optional)',
  teamNote: 'A second product that pays for a whole team, like a Team Day Pass.',
  addTeam: 'Add a team pass',
  teamPickerTitle: 'What does a team buy?',
  teamSpots: 'Spots it covers',
  remove: 'Remove',
  teamSameProduct: 'Pick a different product from the individual one.',
  teamFailed: "The game saved, but the team pass didn't. Open it and add the team pass again.",
} as const
