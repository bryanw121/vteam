/**
 * Dec 4 2026: on the iPhone app "Events", "Filter" and week-strip dates were cut off ("Even…",
 * a clipped "10") while the web drew them whole. Guards the pattern, not the three labels:
 * every single-line Text on the phone apps shrinks to fit before it would truncate, and no
 * line box is shorter than the font it holds.
 */
import { fitInsteadOfTruncate, NATIVE_MIN_LINE_HEIGHT, withLineHeightFloor } from '../utils/textScale'
import { StyleSheet } from 'react-native'

describe('fitInsteadOfTruncate', () => {
  it('shrinks a single-line text to fit by default', () => {
    expect(fitInsteadOfTruncate(1, undefined, undefined)).toEqual({ adjustsFontSizeToFit: true, minimumFontScale: 0.8 })
  })
  it('keeps a caller who turns it off, and a caller’s own minimum', () => {
    expect(fitInsteadOfTruncate(1, false, undefined).adjustsFontSizeToFit).toBe(false)
    expect(fitInsteadOfTruncate(2, undefined, 0.6).minimumFontScale).toBe(0.6)
  })
  it('passes a caller’s choice through when the text is not cut', () => {
    expect(fitInsteadOfTruncate(undefined, true, 0.7)).toEqual({ adjustsFontSizeToFit: true, minimumFontScale: 0.7 })
  })
})

describe('withLineHeightFloor', () => {
  it('raises a line box shorter than the font', () => {
    expect(StyleSheet.flatten(withLineHeightFloor({ fontSize: 20, lineHeight: 20 }))?.lineHeight).toBe(20 * NATIVE_MIN_LINE_HEIGHT)
  })
  it('leaves a roomy one alone', () => {
    const s = { fontSize: 14, lineHeight: 20 }
    expect(withLineHeightFloor(s)).toBe(s)
  })
})

describe('no letter-spaced single-line labels in the tab bar', () => {
  it('the phone tab label has no letterSpacing (iOS measures it short and adds "…")', () => {
    const { shared } = require('../constants/styles')
    expect(shared.navTabLabel.letterSpacing ?? 0).toBe(0)
    expect(shared.navTabLabelActive.letterSpacing ?? 0).toBe(0)
  })
})
