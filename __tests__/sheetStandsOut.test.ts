import { readFileSync } from 'fs'
import { join } from 'path'
import { shared } from '../constants/styles'
import { theme } from '../constants/theme'

// Dec 3 2026: on phones a white sheet over the pale page read as part of it (the outside session
// sheet over the Events feed). Every phone sheet dims the page behind it and casts a shadow up.
describe('phone sheets stand apart from the page', () => {
  it('BottomSheet draws its phone sheet over the scrim', () => {
    const src = readFileSync(join(__dirname, '../components/ui/BottomSheet.tsx'), 'utf8')
    expect(src).toMatch(/style=\{shared\.sheetScrim\}/)
    expect(shared.sheetScrim.backgroundColor).toBe(theme.colors.overlay)
  })

  it('the sheet casts a shadow upward', () => {
    expect(shared.sheetCard.shadowOffset?.height).toBeLessThan(0)
    expect(shared.sheetCard.shadowOpacity).toBeGreaterThan(0.1)
  })
})
