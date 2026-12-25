import type { VercelRequest, VercelResponse } from '@vercel/node'
import { LIST_SEO } from '../constants/seo'
import { DEFAULT_WEB_ORIGIN } from '../constants/share'
import { GENERIC_PREVIEW } from '../utils/eventShare'
import { programPath, programPreviewMeta, sessionPreviewMeta, shareToday } from '../utils/outsideShare'
import { isFeedRegion } from '../utils/feedRegion'
import { cleanPlaceSlug, placePreviewMeta } from '../utils/place'
import { routes } from '../utils/routes'
import type { EventPreviewMeta } from '../types'
import { PREVIEW_CACHE_CONTROL, PREVIEW_ERROR_CACHE_CONTROL, requestOrigin, supabaseRestConfig } from './_lib/eventPreview'
import { fetchOutsideProgram, fetchOutsideSession, fetchPlaceSessions, fetchPrograms, outsideId } from './_lib/outsidePreview'
import { injectServedList, servedPlace, servedPrograms } from './_lib/servedList'
import { injectHeadTags, loadIndexHtml, previewHeadTags } from './event-page'

/**
 * Links to games run outside vteam (#395): `/?session=<id>` and `/tournaments` or `/leagues`
 * (or `/`) with `?program=<id>`; vercel.json routes them here when the query has the id.
 * A place's page (#724), `/place/<region>/<slug>`, comes here too, and so do `/tournaments` and
 * `/leagues` themselves, for their own title and description in Google (`LIST_SEO`).
 * Serves the web app's `index.html` with preview tags for that session or program in the
 * <head>, like `api/event-page.ts` (whose helpers it uses). A place, `/tournaments` and `/leagues`
 * also carry their list as text for Google (`_lib/servedList.ts`); otherwise the <body> is untouched. The
 * app opens the game's sheet from the address as usual. A row that is gone gets the generic card.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('allow', 'GET, HEAD')
    res.status(405).end()
    return
  }

  let shell: string
  try {
    shell = await loadIndexHtml()
  } catch (err) {
    console.error('outside-page: index.html missing from the function bundle', err)
    res.status(500).end()
    return
  }

  const sessionId = outsideId(req.query.session)
  const programId = sessionId ? null : outsideId(req.query.program)
  const region = !sessionId && !programId && isFeedRegion(req.query.region) ? req.query.region : null
  const place = region ? cleanPlaceSlug(req.query.place) : ''
  const origin = requestOrigin(n => {
    const v = req.headers[n]
    return Array.isArray(v) ? v[0] : v
  }, DEFAULT_WEB_ORIGIN)

  let meta: EventPreviewMeta = GENERIC_PREVIEW
  let path = '/'
  let cacheControl = PREVIEW_CACHE_CONTROL
  let served = ''
  let read = false // a failed read must not tell Google the page is gone
  const cfg = supabaseRestConfig(process.env)
  if ((sessionId || programId || place) && cfg) {
    try {
      const now = new Date()
      if (sessionId) {
        meta = sessionPreviewMeta(await fetchOutsideSession(sessionId, cfg), now)
        path = routes.events({ session: sessionId })
      } else if (region && place) {
        const games = await fetchPlaceSessions(region, place, now, cfg)
        meta = placePreviewMeta(games)
        served = servedPlace(games, region)
        path = routes.place(region, place)
      } else if (programId) {
        const program = await fetchOutsideProgram(programId, cfg)
        meta = programPreviewMeta(program, shareToday(now))
        if (program) path = programPath(program)
      }
      read = true
    } catch (err) {
      console.error('outside-page: could not read the row', err)
      cacheControl = PREVIEW_ERROR_CACHE_CONTROL
    }
  } else if (sessionId || programId || place) {
    console.error('outside-page: SUPABASE_URL / SUPABASE_ANON_KEY not set')
    cacheControl = PREVIEW_ERROR_CACHE_CONTROL
  } else {
    const list = req.query.list === 'tournaments' ? '/tournaments' : req.query.list === 'leagues' ? '/leagues' : null
    if (list) {
      meta = { ...GENERIC_PREVIEW, state: 'upcoming', ...LIST_SEO[list] }
      path = list
      try {
        const now = new Date()
        if (cfg) served = servedPrograms(await fetchPrograms(now, cfg), list, shareToday(now))
      } catch (err) {
        console.error('outside-page: could not read the programs', err)
        cacheControl = PREVIEW_ERROR_CACHE_CONTROL
      }
    }
  }

  const seo = { canonicalPath: meta.state === 'missing' ? undefined : path, noindex: read && meta.state !== 'upcoming' }
  // The generic vteam card picture: outside games have no picture of their own yet.
  const html = injectServedList(injectHeadTags(shell, previewHeadTags(meta, `${origin}${path}`, `${origin}/api/og/event`, seo)), served)
  res.setHeader('content-type', 'text/html; charset=utf-8')
  res.setHeader('cache-control', cacheControl)
  res.status(200).send(req.method === 'HEAD' ? '' : html)
}
