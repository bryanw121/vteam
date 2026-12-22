import type { VercelRequest, VercelResponse } from '@vercel/node'
import { SITEMAP_PATHS } from '../constants/seo'
import { DEFAULT_WEB_ORIGIN } from '../constants/share'
import { routes } from '../utils/routes'
import { supabaseRestConfig } from './_lib/eventPreview'
import { fetchPlaces } from './_lib/outsidePreview'
import { escapeHtml } from './event-page'

/** Places change with the schedules, a few a week: one read a day is enough. */
const CACHE = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=86400'
const ERROR_CACHE = 'public, max-age=0, s-maxage=300'

/**
 * `/sitemap.xml` (vercel.json): the pages Google may list. The fixed ones and every place with
 * something on (#724). Never a game, player, club or chat: those pages show people's names.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('allow', 'GET, HEAD')
    res.status(405).end()
    return
  }
  const paths: string[] = [...SITEMAP_PATHS]
  let cache = ERROR_CACHE
  const cfg = supabaseRestConfig(process.env)
  if (cfg) {
    try {
      for (const p of await fetchPlaces(new Date(), cfg)) paths.push(routes.place(p.region, p.slug))
      cache = CACHE
    } catch (err) {
      console.error('sitemap: could not read the places', err)
    }
  }
  const urls = paths.map(p => `<url><loc>${escapeHtml(DEFAULT_WEB_ORIGIN + p)}</loc></url>`).join('\n')
  res.setHeader('content-type', 'application/xml; charset=utf-8')
  res.setHeader('cache-control', cache)
  res.status(200).send(req.method === 'HEAD' ? '' : `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`)
}
