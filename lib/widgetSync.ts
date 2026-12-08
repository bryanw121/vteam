import type { WidgetInput } from '../utils/widgetSnapshot'

/**
 * Hands the home and lock screen widget its timeline. The widget is iPhone only for now
 * (`widgetSync.ios.ts`); on web and Android this does nothing, so neither bundle carries it.
 */
export function syncWidget(_input: WidgetInput): void {}
