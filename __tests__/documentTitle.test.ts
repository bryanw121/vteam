import { readFileSync } from 'fs'
import { join } from 'path'
import { APP_NAME } from '../constants'
import { HOME_SEO, pageTitle } from '../constants/seo'

/**
 * The web tab title. The exported HTML carries it from app/+html.tsx (Expo
 * Router's head manager only sets document.title once the scripts run, so a tab
 * read "Untitled" while loading and when the browser kept it without running it),
 * and the root layout sets the open page's (`pageTitle`) through expo-router/head after that.
 */
const layout = readFileSync(join(__dirname, '..', 'app', '_layout.tsx'), 'utf8')
const html = readFileSync(join(__dirname, '..', 'app', '+html.tsx'), 'utf8')

describe('document title', () => {
  it('is the app name', () => {
    expect(APP_NAME).toBe('VTeam')
  })

  it('keeps the title a place or shared link was served with, and names the public pages', () => {
    const served = { path: '/place/austin/crossover', title: 'Volleyball at The Crossover, Cedar Park' }
    expect(pageTitle('/place/austin/crossover/', served)).toBe(served.title)
    expect(pageTitle('/', served)).toBe(HOME_SEO.title)
    expect(pageTitle('/leagues', null)).toMatch(/^Volleyball leagues in Austin/)
    expect(pageTitle('/chat', { path: '/chat', title: HOME_SEO.title })).toBe(APP_NAME) // the shell's title is the home page's
  })

  it('is rendered by the root layout through expo-router/head', () => {
    expect(layout).toMatch(/import Head from 'expo-router\/head'/)
    expect(layout).toMatch(/<Head>\s*<title>\{pageTitle\(pathname, SERVED\)\}<\/title>\s*<\/Head>/)
  })

  it('is in the static HTML, before any script runs', () => {
    expect(html).toMatch(/<title>\{HOME_SEO\.title\}<\/title>/)
    expect(html.indexOf('<title>{HOME_SEO.title}</title>')).toBeLessThan(html.indexOf('{headNodes}'))
  })

  it('is outside the hydration gate, so the static export includes it', () => {
    const titleAt = layout.indexOf('<title>{pageTitle(')
    const gateAt = layout.search(/\{hydrated &&(?: fontsLoaded &&)? \(/)
    expect(titleAt).toBeGreaterThan(-1)
    expect(gateAt).toBeGreaterThan(titleAt)
  })
})
