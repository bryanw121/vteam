import { Children, createContext, forwardRef, isValidElement, useContext } from 'react'
import { Platform, Text as RNText, TextInput as RNTextInput } from 'react-native'
import type { TextInputProps, TextProps } from 'react-native'
import { useTextScale } from '../../contexts/textScale'
import { MAX_TEXT_SCALE } from '../../constants/textSize'
import { fitInsteadOfTruncate, resolvedFamily, scaleTextStyle, textScaleFor, withDefaultFamily, withLineHeightFloor, wrappingRow } from '../../utils/textScale'
import type { TextInstance, TextInputInstance } from 'react-native'
import type { WrappingRow } from '../../types'

const PLATFORM = Platform.OS === 'web' ? 'web' : 'native'
/**
 * Inside another app `Text`: the enclosing Text's Outfit file (null outside any Text). Nested
 * text inherits it, so only the outermost Text gets the default family (#385) and a word in a
 * display title stays display; a nested weight heavier than that file gets the heavier file
 * (iOS would draw the lighter one, Dec 4 2026).
 */
const InsideText = createContext<string | null>(null)
/** Web inputs below 16px make iOS Safari zoom the page on focus. */
const WEB_INPUT_MIN_FONT = 16

/**
 * The app's `Text` (#43). Use it instead of React Native's: it applies the text
 * size setting and the OS / browser text size to the style's own `fontSize` and
 * `lineHeight`.
 *
 * `maxFontSizeMultiplier` caps the *combined* scale (in-app × OS), not only the
 * OS part as in React Native. Default `MAX_TEXT_SCALE` (2×); pass
 * `TIGHT_TEXT_SCALE` for fixed-size UI (tab bar labels, pips).
 *
 * A style without a `fontFamily` is drawn in Outfit, at the file for its weight (#385).
 */
export const Text = forwardRef<TextInstance, TextProps>(function Text({ style, maxFontSizeMultiplier, children, adjustsFontSizeToFit, minimumFontScale, ...rest }, ref) {
  const { appScale, osScale } = useTextScale()
  const parentFamily = useContext(InsideText)
  const { factor, maxFontSizeMultiplier: osCap } = textScaleFor(PLATFORM, appScale, osScale, maxFontSizeMultiplier ?? MAX_TEXT_SCALE)
  const scaled = scaleTextStyle(withDefaultFamily(style, parentFamily), factor)
  const fit = PLATFORM === 'native' ? fitInsteadOfTruncate(rest.numberOfLines, adjustsFontSizeToFit, minimumFontScale) : { adjustsFontSizeToFit, minimumFontScale }
  return (
    <RNText
      ref={ref}
      {...rest}
      {...fit}
      style={PLATFORM === 'native' ? withLineHeightFloor(scaled) : scaled}
      maxFontSizeMultiplier={PLATFORM === 'native' ? osCap : undefined}
    >
      {!Children.toArray(children).some(isValidElement) ? children : <InsideText.Provider value={resolvedFamily(style, parentFamily)}>{children}</InsideText.Provider>}
    </RNText>
  )
})

/** The app's `TextInput`: scales like `Text`; web inputs never drop below 16px. */
export const TextInput = forwardRef<TextInputInstance, TextInputProps>(function TextInput({ style, maxFontSizeMultiplier, ...rest }, ref) {
  const { appScale, osScale } = useTextScale()
  const { factor, maxFontSizeMultiplier: osCap } = textScaleFor(PLATFORM, appScale, osScale, maxFontSizeMultiplier ?? MAX_TEXT_SCALE)
  return (
    <RNTextInput
      ref={ref}
      {...rest}
      style={scaleTextStyle(withDefaultFamily(style), factor, PLATFORM === 'web' ? WEB_INPUT_MIN_FONT : 0)}
      maxFontSizeMultiplier={PLATFORM === 'native' ? osCap : undefined}
    />
  )
})

/** A font size token scaled like `Text` would scale it, for non-`Text` consumers (SVG labels). */
export function useScaledFontSize(size: number, cap: number = MAX_TEXT_SCALE): number {
  const { appScale, osScale } = useTextScale()
  // SVG text ignores the OS font scale on native, so both parts go into the size.
  return Math.round(size * Math.min(appScale * osScale, cap) * 10) / 10
}

/**
 * Styles for a row of words and a button (#605): with text bigger than Default, the button drops
 * under the words once they'd get less than `words` px (at Default) beside it. `fixed` is what
 * else sits in the words' box and doesn't grow, like an avatar.
 */
export function useWrappingRow(words: number, fixed = 0): WrappingRow {
  const { appScale, osScale } = useTextScale()
  return wrappingRow(Math.min(appScale * osScale, MAX_TEXT_SCALE), words, fixed)
}

/** Instance types, so `useRef<TextInput>(null)` keeps working with these imports. */
export type Text = TextInstance
export type TextInput = TextInputInstance
