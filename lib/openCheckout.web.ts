/**
 * Web: the product page opens in a new tab and vteam stays open in this one (#448). The screen
 * checks for the order when the player comes back to this tab.
 */
export async function openCheckout(url: string): Promise<void> {
  window.open(url, '_blank', 'noopener')
}
