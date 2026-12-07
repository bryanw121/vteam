import { useEffect, useState } from 'react'
import { lazyChunk, preloadWhenIdle } from '../LazyChunk'
import type { FeedHostRowProps, SavedFilterSheetProps, SavedFiltersRowProps } from '../../types'

/**
 * The saved-filter pieces (#557) in their own chunk on web, out of the first-load scripts every
 * visit downloads (first-visit budget): the Filter sheet's club or host row and the save sheet
 * only show after a tap, and the chips only once a filter is saved. The chunk is fetched when the
 * browser is idle, so opening the Filter sheet doesn't wait for it.
 */
const load = () => import('./SavedFilters')
preloadWhenIdle(load)

const LazyHostRow = lazyChunk<FeedHostRowProps>(() => load().then(m => ({ default: m.FeedHostRow })), null)
const LazyRow = lazyChunk<SavedFiltersRowProps>(() => load().then(m => ({ default: m.SavedFiltersRow })), null)
const LazySheet = lazyChunk<SavedFilterSheetProps>(() => load().then(m => ({ default: m.SavedFilterSheet })), null)

export function FeedHostRow(props: FeedHostRowProps) {
  return <LazyHostRow {...props} />
}

/** Nothing to download while there is no saved filter to show. */
export function SavedFiltersRow(props: SavedFiltersRowProps) {
  return props.list.length ? <LazyRow {...props} /> : null
}

/** Downloaded the first time it opens, then kept mounted so it can slide away. */
export function SavedFilterSheet(props: SavedFilterSheetProps) {
  const [opened, setOpened] = useState(props.visible)
  useEffect(() => { if (props.visible) setOpened(true) }, [props.visible])
  return opened ? <LazySheet {...props} /> : null
}
