/**
 * New poll (refactor 11/12 part 3b, characterization): what Post poll sends, what a refused post
 * says, and what the button says while posting. The actions come from the club's poll actions.
 */
import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { __resetServerHealth } from '../lib/serverHealth'

const mockCreate = jest.fn(async (_: unknown): Promise<string | undefined> => 'poll1')
let mockCreating = false
jest.mock('../hooks/useClubPollActions', () => ({ useClubPollActions: () => ({ createPoll: mockCreate, creating: mockCreating }) }))
import { PollComposerSheet } from '../components/club/PollComposerSheet'

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
beforeEach(() => { __resetServerHealth(); mockCreate.mockClear(); mockCreating = false })

function draw(onClose = jest.fn(), onCreated = jest.fn()) {
  render(<SafeAreaProvider initialMetrics={metrics}><PollComposerSheet visible clubId="c1" onClose={onClose} onCreated={onCreated} /></SafeAreaProvider>)
  return { onClose, onCreated }
}

async function fillText() {
  fireEvent.press(screen.getByTestId('poll-kind-text'))
  fireEvent.changeText(screen.getByTestId('poll-question'), 'Which night?')
  fireEvent.changeText(screen.getByTestId('poll-draft-option-0'), 'Tuesday')
  fireEvent.changeText(screen.getByTestId('poll-draft-option-1'), 'Thursday')
  await act(async () => { fireEvent.press(screen.getByTestId('poll-submit')) })
}

it('Post poll sends the question, options and settings, then closes', async () => {
  const { onClose, onCreated } = draw()
  await fillText()
  expect(mockCreate).toHaveBeenCalledTimes(1)
  const input = mockCreate.mock.calls[0][0] as Record<string, unknown>
  expect(input).toMatchObject({ clubId: 'c1', question: 'Which night?', kind: 'text', multi: true, notify: true })
  expect(input.options).toEqual([{ label: 'Tuesday' }, { label: 'Thursday' }])
  expect(input.closesAt).toBeInstanceOf(Date)
  expect(onCreated).toHaveBeenCalledTimes(1)
  expect(onClose).toHaveBeenCalledTimes(1)
})

it('a refused post stays open and says to try again', async () => {
  mockCreate.mockResolvedValueOnce(undefined)
  const { onClose, onCreated } = draw()
  await fillText()
  expect(screen.getByText("Couldn't post the poll. Check your connection and try again.")).toBeTruthy()
  expect(onCreated).not.toHaveBeenCalled()
  expect(onClose).not.toHaveBeenCalled()
})

it('an empty question is caught before anything is sent', async () => {
  draw()
  await act(async () => { fireEvent.press(screen.getByTestId('poll-submit')) })
  expect(mockCreate).not.toHaveBeenCalled()
  expect(screen.getByText('Ask a question.')).toBeTruthy()
})

it('while posting, the button says Posting…', () => {
  mockCreating = true
  draw()
  expect(screen.getByText('Posting…')).toBeTruthy()
})
