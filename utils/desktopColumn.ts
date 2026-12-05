import { DESKTOP } from '../constants/layout'

/**
 * A centred page column on wide web that is centred on the window, not on the space beside the
 * left rail (Dec 5 2026, Bryan: Profile sat ~150 px right of centre). With the rail on screen the
 * column takes the rail's width as extra padding on its right, so its content's middle lands on
 * the window's middle. `gutter` is the content's own side padding (`shared.scrollContent`).
 */
export function windowCentredColumn(column: number, railShown: boolean, gutter: number) {
  const offset = railShown ? DESKTOP.leftRail : 0
  return {
    width: '100%' as const,
    maxWidth: column + offset,
    alignSelf: 'center' as const,
    paddingLeft: gutter,
    paddingRight: gutter + offset,
  }
}

/** Where the content's middle lands, in window pixels (for tests and checks). */
export function columnContentCentre(windowWidth: number, column: number, railShown: boolean, gutter: number): number {
  const style = windowCentredColumn(column, railShown, gutter)
  const areaLeft = railShown ? DESKTOP.leftRail : 0
  const areaWidth = windowWidth - areaLeft
  const width = Math.min(areaWidth, style.maxWidth)
  const left = areaLeft + (areaWidth - width) / 2
  return left + style.paddingLeft + (width - style.paddingLeft - style.paddingRight) / 2
}
