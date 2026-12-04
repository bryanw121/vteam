import { productChoices, productFromLink, productPath, activeStoreId } from '../utils/payProducts'
import type { StoreProduct } from '../types'

const products: StoreProduct[] = [
  { id: 'p1', name: 'Thursday drop-in', url: 'https://www.austinsandclub.com/shop/thursday', priceCents: 1200, variants: [] },
  { id: 'p2', name: 'Winter league', url: 'https://www.austinsandclub.com/shop/league', priceCents: 8000, variants: [
    { id: 'v1', label: 'Dec 8', priceCents: 1500 }, { id: 'v2', label: 'Dec 15', priceCents: null },
  ] },
]

describe('host product picker (#448)', () => {
  it('lists a product once, or once per date option', () => {
    expect(productChoices(products).map(c => [c.title, c.variantId, c.priceCents])).toEqual([
      ['Thursday drop-in', null, 1200], ['Winter league · Dec 8', 'v1', 1500], ['Winter league · Dec 15', 'v2', 8000],
    ])
  })

  it('finds a pasted link by its path, whatever the host or query', () => {
    expect(productPath('https://x.com/shop/thursday/?ref=ig')).toBe('/shop/thursday')
    expect(productFromLink(productChoices(products), 'austinsandclub.com/shop/thursday')).toBeNull()
    expect(productFromLink(productChoices(products), 'https://austinsandclub.com/shop/Thursday?x=1')?.productId).toBe('p1')
    expect(productFromLink(productChoices(products), 'https://austinsandclub.com/shop/hats')).toBeNull()
  })
})

describe('activeStoreId (Dec 3 2026: the picker kept asking for a removed store)', () => {
  const stores = [{ id: 'club' }, { id: 'mine' }]
  it('uses the store the host tapped, then the linked one, then the first', () => {
    expect(activeStoreId('mine', 'club', stores)).toBe('mine')
    expect(activeStoreId(null, 'mine', stores)).toBe('mine')
    expect(activeStoreId(null, null, stores)).toBe('club')
  })
  it('never a store that is no longer in the list', () => {
    expect(activeStoreId('removed', 'removed', stores)).toBe('club')
    expect(activeStoreId('removed', null, [])).toBeNull()
  })
})
