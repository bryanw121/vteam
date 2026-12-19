import { theme } from './theme'
import type { IoniconName } from '../types'

/** Icon and colour of each tournament fact chip (#623), shared by the page and the create preview. */
export const TOURNAMENT_FACT_LOOK: Record<'champion' | 'teams' | 'price' | 'format' | 'level', { icon: IoniconName; color: string }> = {
  champion: { icon: 'trophy', color: theme.colors.warning },
  teams: { icon: 'people', color: theme.colors.success },
  price: { icon: 'cash', color: theme.colors.success },
  format: { icon: 'git-network', color: theme.colors.primaryText },
  level: { icon: 'pricetag', color: theme.colors.primaryText },
}
