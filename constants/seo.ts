/**
 * What Google shows for vteam's public pages: titles and descriptions. Free of React Native:
 * `app/+html.tsx`, the root layout and the functions in `api/` all read it.
 * Which pages Google may list is in vercel.json (`x-robots-tag`) and docs/agents/web-performance.md.
 */
import { APP_NAME } from './copy'
import { coveredCityNames } from './feedRegions'

/**
 * The address Google is told (canonicals, sitemap). With www: Vercel redirects vteamvolleyball.com
 * there, and a canonical that redirects is ignored. Shared links keep the short one (constants/share.ts).
 */
export const SEARCH_ORIGIN = 'https://www.vteamvolleyball.com'

/** The list some pages carry in their HTML until the app has drawn (`api/_lib/servedList.ts`). */
export const SERVED_LIST_ID = 'served-list'

type PageSeo = { title: string; description: string }

const cities = coveredCityNames()

export const HOME_SEO: PageSeo = {
  title: `${APP_NAME}: volleyball games in ${cities}`,
  description: `Find a volleyball game near you in ${cities}: open play, leagues and tournaments, indoor, sand and grass. See what's on today and join.`,
}

/** The two lists with an address of their own; `api/outside-page.ts` serves their tags. */
export const LIST_SEO: Record<'/tournaments' | '/leagues', PageSeo> = {
  '/tournaments': {
    title: `Volleyball tournaments in ${cities} | ${APP_NAME}`,
    description: `Volleyball tournaments coming up around ${cities}: dates, divisions, fees and where to sign up.`,
  },
  '/leagues': {
    title: `Volleyball leagues in ${cities} | ${APP_NAME}`,
    description: `Adult volleyball leagues around ${cities}: season dates, nights, fees and where to sign up.`,
  },
}

const TITLES: Record<string, string> = {
  '/': HOME_SEO.title,
  '/tournaments': LIST_SEO['/tournaments'].title,
  '/leagues': LIST_SEO['/leagues'].title,
  '/privacy': `Privacy Policy | ${APP_NAME}`,
  '/terms': `Terms and Conditions | ${APP_NAME}`,
  '/delete-account': `Delete your account | ${APP_NAME}`,
}

/** Pages with fixed addresses in the sitemap; places are added by `api/sitemap.ts`. */
export const SITEMAP_PATHS = ['/', '/tournaments', '/leagues', '/privacy', '/terms'] as const

/**
 * The tab title once the app runs. Google reads the page after the scripts, so this must not
 * replace the title a function served for a place or a shared link (`served`) with the app's name.
 */
export function pageTitle(path: string, served: { path: string; title: string } | null): string {
  const clean = (p: string) => p.replace(/\/+$/, '') || '/'
  if (served?.title && served.title !== HOME_SEO.title && clean(served.path) === clean(path)) return served.title
  return TITLES[clean(path)] ?? APP_NAME
}
