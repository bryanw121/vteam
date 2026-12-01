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
} as const
