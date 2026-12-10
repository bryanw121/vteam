import { indexOfSize, keyStop, sizeAt, stopAt } from '../utils/textSizeSlider'
import { TEXT_SIZE_OPTIONS } from '../constants/textSize'
import { textSizeCaption } from '../components/settings/TextSizeSlider'

describe('text size slider (#605)', () => {
  it('goes up to 200%, in order', () => {
    expect(TEXT_SIZE_OPTIONS.map(o => o.id)).toEqual(['small', 'default', 'large', 'xlarge', 'huge', 'largest'])
    expect(TEXT_SIZE_OPTIONS[TEXT_SIZE_OPTIONS.length - 1].scale).toBe(2)
    expect(textSizeCaption('huge')).toBe('Huge · 160%')
  })
  it('snaps a finger to the nearest stop and stays on the track', () => {
    expect(stopAt(0, 250)).toBe(0)
    expect(stopAt(49, 250)).toBe(1)
    expect(stopAt(250, 250)).toBe(5)
    expect(stopAt(-40, 250)).toBe(0)
    expect(stopAt(900, 250)).toBe(5)
    expect(stopAt(10, 0)).toBe(0)
  })
  it('steps with keys and maps stops to sizes', () => {
    expect(keyStop('ArrowRight', 1)).toBe(2)
    expect(keyStop('ArrowLeft', 0)).toBe(0)
    expect(keyStop('End', 1)).toBe(5)
    expect(keyStop('a', 1)).toBeNull()
    expect(sizeAt(indexOfSize('largest'))).toBe('largest')
    expect(sizeAt(99)).toBe('largest')
  })
})
