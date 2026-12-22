/**
 * Every price an organizer types is saved as typed (Dec 21 2026: the tournament fee turned each
 * keystroke into a number, so 5.50 was published as $550; the game form had fixed the same bug).
 */
import React, { useState } from 'react'
import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'

jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }))
jest.mock('../hooks/paymentStoreList', () => ({ useStoreList: () => ({ data: [], isLoading: false }) }))

import { RegistrationStep } from '../components/tournament/create/RegistrationStep'
import { PreviewStep } from '../components/tournament/create/PreviewStep'
import { PriceSection } from '../components/host/DetailsSection'
import { emptyForm, eventColumns } from '../utils/hostForm'
import { newTournamentDraft, saveTournamentArgs } from '../utils/tournamentDraft'
import type { CreateEventForm, HostPayApi, TournamentDraft } from '../types'

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
const typeKeys = (testID: string, keys: string) => {
  for (const k of keys) fireEvent.changeText(screen.getByTestId(testID), screen.getByTestId(testID).props.value + k)
  fireEvent(screen.getByTestId(testID), 'blur')
}

let draft: TournamentDraft
function Fee() {
  const [d, set] = useState(newTournamentDraft)
  draft = d
  return <SafeAreaProvider initialMetrics={metrics}><RegistrationStep draft={d} update={p => set(x => ({ ...x, ...p }))} /></SafeAreaProvider>
}
let form: CreateEventForm
function Price() {
  const [f, set] = useState(emptyForm)
  form = f
  return <SafeAreaProvider initialMetrics={metrics}><PriceSection form={f} setField={(k, v) => set(x => ({ ...x, [k]: v }))} pay={{ mode: 'venmo', setMode: () => {}, link: null, team: null } as unknown as HostPayApi} /></SafeAreaProvider>
}

const fields = {
  'the tournament entry fee': { el: <Fee />, id: 'tournament-price-input', price: () => saveTournamentArgs(draft, 'published').p_tournament.price },
  'a game’s price': { el: <Price />, id: 'event-price-input', price: () => eventColumns(form, null).price },
}

describe.each(Object.entries(fields))('%s', (_, field) => {
  it.each([['5.50', 5.5], ['0.50', 0.5], ['12', 12], ['5,50', 5.5]])('typed %s saves %s', (keys, price) => {
    render(field.el)
    typeKeys(field.id, keys)
    expect(field.price()).toBe(price)
  })
})

it('the preview shows the fee that will be saved', () => {
  render(<SafeAreaProvider initialMetrics={metrics}><PreviewStep draft={{ ...newTournamentDraft(), priceText: '5.5' }} clubs={[]} onSaveDraft={() => {}} onPublish={() => {}} saving={false} /></SafeAreaProvider>)
  expect(screen.getByText('$5.50 entry')).toBeTruthy()
})

describe('guard: money goes through utils/price', () => {
  const root = resolve(__dirname, '..')
  const files = (dir: string): string[] => readdirSync(join(root, dir)).flatMap(n => {
    const p = join(root, dir, n)
    return statSync(p).isDirectory() ? files(relative(root, p)) : /\.tsx$/.test(n) ? [relative(root, p)] : []
  })
  const src = ['app', 'components'].flatMap(files).map(f => ({ f, s: readFileSync(join(root, f), 'utf8').replace(/\/\/.*$/gm, '') }))

  it('no screen parses a decimal itself', () => {
    expect(src.filter(x => /parseFloat\(/.test(x.s)).map(x => x.f)).toEqual([])
  })

  it('every decimal field cleans its text with sanitizePriceInput, and is one of the fields above', () => {
    const money = src.filter(x => /keyboardType="decimal-pad"/.test(x.s))
    expect(money.filter(x => !/onChangeText=\{v => [^\n]*sanitizePriceInput\(v\)/.test(x.s)).map(x => x.f)).toEqual([])
    expect(money.map(x => x.f).sort()).toEqual(['components/host/DetailsSection.tsx', 'components/tournament/create/RegistrationStep.tsx'])
  })
})
