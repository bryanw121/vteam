import { theme } from './theme'
import type { Tone } from '../types/profileMenu'

/** The hue for an icon tile (Profile menu rows, inbox rows): the tile is this at 12%, the icon solid. */
export const TONE_COLOR: Record<Tone, string> = {
  primary: theme.colors.primaryText,
  cool: theme.colors.cool,
  hot: theme.colors.hot,
  warning: theme.colors.warning,
  sub: theme.colors.subtext,
}
