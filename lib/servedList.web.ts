import { SERVED_LIST_ID } from '../constants/seo'

/** The page's list as it came in the HTML (`api/_lib/servedList.ts`): the app draws its own, so there is one. */
export function removeServedList(): void {
  if (typeof document !== 'undefined') document.getElementById(SERVED_LIST_ID)?.remove()
}
