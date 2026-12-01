import * as Clipboard from 'expo-clipboard'

/** Copies text; false if the platform refused (an old browser, no permission). */
export async function copyText(text: string): Promise<boolean> {
  try {
    return await Clipboard.setStringAsync(text)
  } catch {
    return false
  }
}
