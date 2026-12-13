import { fireEvent, render } from '@testing-library/react-native'

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }))
jest.mock('../contexts/session', () => ({ useSession: () => ({ isGuest: false }) }))
jest.mock('../hooks/useRequireSignIn', () => ({ useGoToSignIn: () => jest.fn() }))
jest.mock('../components/tour/TourTarget', () => ({ TourTarget: ({ children }: { children: React.ReactNode }) => children }))

import { TopBar } from '../components/nav/TopBar'
import { TABS } from '../constants'

// Dec 13 2026: the desktop wordmark did nothing. Like any site's logo it now goes home (Events),
// from every tab.
describe('Top bar wordmark', () => {
  const events = TABS.findIndex(tab => tab.key === 'events')

  it.each(TABS.map((tab, i) => [tab.key, i]))('goes to Events from %s', (_key, index) => {
    const onSelect = jest.fn()
    const { getByTestId } = render(<TopBar activeIndex={index as number} chatUnread={0} onSelect={onSelect} />)
    fireEvent.press(getByTestId('top-bar-home'))
    expect(onSelect).toHaveBeenCalledWith(events)
  })

  it('is announced as a link home', () => {
    const { getByTestId } = render(<TopBar activeIndex={0} chatUnread={0} onSelect={jest.fn()} />)
    expect(getByTestId('top-bar-home').props.accessibilityLabel).toMatch(/home$/)
  })
})
