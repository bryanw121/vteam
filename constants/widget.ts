import type { NextGameWidgetProps } from '../types/widget'
import { APP_NAME } from './copy'

/** The widget's name, as registered with `createWidget` and listed in app.json's expo-widgets entry. */
export const NEXT_GAME_WIDGET = 'NextGame'

/** What the widget shows before the app has filled it (fresh install, signed out). */
export const WIDGET_EMPTY_PROPS: NextGameWidgetProps = {
  v: 1,
  app: APP_NAME,
  game: null,
  nearby: { url: 'vteam://', headline: 'Find a game', detail: `Open ${APP_NAME} to see games near you` },
  label: APP_NAME,
}
