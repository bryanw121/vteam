import * as WebBrowser from 'expo-web-browser'

/**
 * Opens a store's product page over the app (#448): SFSafariViewController as a sheet on iPhone,
 * a Chrome Custom Tab on Android. Resolves when the player closes it on iOS (on Android, about
 * when it opens), so the caller checks for the order right after.
 */
export async function openCheckout(url: string): Promise<void> {
  await WebBrowser.openBrowserAsync(url, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    dismissButtonStyle: 'done',
    showTitle: true,
    enableBarCollapsing: true,
  })
}
