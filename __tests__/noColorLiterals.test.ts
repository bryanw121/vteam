import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

/**
 * Colours come from theme tokens (#443): a hex or rgb()/rgba() literal in a screen or component
 * doesn't change with dark mode and isn't contrast-tested (the inbox's #FFD700 badge row was
 * 1.4:1 on white). Art colours that are the same in both themes live in constants/ (badges,
 * theme) with a name. The files below keep literals for a reason; the list only shrinks.
 */
const ALLOWED: Record<string, string> = {
  'components/GoogleLogo.tsx': "Google's own logo colours (brand rules)",
  'components/Toast.tsx': 'web boxShadow string (a shadow, the same in both themes)',
  'components/ServerStatusBar.tsx': 'web boxShadow string (a shadow, the same in both themes)',
  'components/splash/logo.ts': 'the logo tile, drawn before the theme loads',
  'components/splash/splashCss.ts': 'static CSS in the HTML, before any script runs',
  'components/splash/AppSplashContent.web.tsx': 'the logo mark in the static HTML',
}

const LITERAL = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|\brgba?\(/

const ROOT = join(__dirname, '..')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.tsx?$/.test(name) ? [relative(ROOT, path)] : []
  })
}

export function hasColorLiteral(src: string): boolean {
  // Issue numbers in comments (#136) look like colours: drop block comments first (newlines kept).
  const code = src.replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' '))
  return code.split('\n').some(line => {
    const t = line.trim()
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return false
    return LITERAL.test(line.replace(/(^|[^:'"`])\/\/.*$/, '$1'))
  })
}

const offenders = ['app', 'components'].flatMap(d => files(join(ROOT, d))).filter(f => hasColorLiteral(readFileSync(join(ROOT, f), 'utf8')))

describe('no colour literals in screens and components (#443)', () => {
  it('spots literals', () => {
    expect(hasColorLiteral("color: '#FFD700'")).toBe(true)
    expect(hasColorLiteral("backgroundColor: 'rgba(0,0,0,0.4)'")).toBe(true)
    expect(hasColorLiteral('color: theme.colors.white + "99"')).toBe(false)
    expect(hasColorLiteral('// was #FFD700')).toBe(false)
    expect(hasColorLiteral('{/* Share (#395) */}')).toBe(false)
    expect(hasColorLiteral("const x = 1 // #256")).toBe(false)
  })

  it('no new file uses one', () => {
    expect(offenders.filter(f => !(f in ALLOWED))).toEqual([])
  })

  it('the allowed list only shrinks', () => {
    expect(Object.keys(ALLOWED).filter(f => !offenders.includes(f))).toEqual([])
  })
})
