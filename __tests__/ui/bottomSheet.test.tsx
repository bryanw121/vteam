/**
 * BottomSheet and ConfirmDialog as components: what every sheet in the app gets, tested once
 * here (and in the browser on the component lab, app/ui-lab.tsx) instead of through each screen.
 */
import React from 'react'
import { Modal, Platform, Text } from 'react-native'
import { fireEvent, render, renderHook, screen } from '@testing-library/react-native'
import { BottomSheet, ConfirmDialog } from '../../components/ui'
import { useKeepWhileClosing } from '../../hooks/useKeepWhileClosing'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 34, left: 0, right: 0 }),
}))

/** Every string in a React element tree (what a closing Modal still holds). */
function texts(node: unknown): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]
  if (Array.isArray(node)) return node.flatMap(texts)
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props: Record<string, unknown> }).props
    return [...texts(props.children), ...(typeof props.title === 'string' ? [props.title] : [])]
  }
  return []
}

describe('useKeepWhileClosing', () => {
  it('passes the live value while open and the last open one while closing', () => {
    const { result, rerender } = renderHook(({ visible, value }) => useKeepWhileClosing(visible, value), {
      initialProps: { visible: true, value: 'session A' as string | null },
    })
    expect(result.current).toBe('session A')
    rerender({ visible: false, value: null })
    expect(result.current).toBe('session A')
    rerender({ visible: true, value: 'session B' })
    expect(result.current).toBe('session B')
  })
})

describe('BottomSheet', () => {
  /** A screen that clears the sheet's content in the same render that hides it. */
  function Screen({ item }: { item: string | null }) {
    return (
      <BottomSheet visible={!!item} onDismiss={() => {}} title={item ?? undefined}>
        {item ? <Text>{`${item} details`}</Text> : null}
      </BottomSheet>
    )
  }

  it('hands the Modal what it showed last while closing (Dec 1 2026 flicker)', () => {
    const { rerender, UNSAFE_getByType } = render(<Screen item="Open Gym" />)
    expect(screen.getByText('Open Gym details')).toBeTruthy()
    rerender(<Screen item={null} />)
    const modal = UNSAFE_getByType(Modal)
    expect(modal.props.visible).toBe(false)
    // The closing Modal still holds the title and the content, not an empty sheet.
    const held = texts(modal.props.children)
    expect(held).toContain('Open Gym details')
    expect(held).toContain('Open Gym')
  })

  it('fires onClosed once it is gone (not iOS: when visible turns false)', () => {
    const onClosed = jest.fn()
    const { rerender } = render(<BottomSheet visible onDismiss={() => {}} onClosed={onClosed}><Text>x</Text></BottomSheet>)
    expect(onClosed).not.toHaveBeenCalled()
    rerender(<BottomSheet visible={false} onDismiss={() => {}} onClosed={onClosed}><Text>x</Text></BottomSheet>)
    if (Platform.OS !== 'ios') expect(onClosed).toHaveBeenCalledTimes(1)
  })

  it('dismisses from the backdrop and hardware back, and draws a grab bar', () => {
    const onDismiss = jest.fn()
    const { UNSAFE_getByType } = render(<BottomSheet visible title="Hide" onDismiss={onDismiss}><Text>x</Text></BottomSheet>)
    fireEvent.press(screen.getByTestId('bottom-sheet-backdrop'))
    UNSAFE_getByType(Modal).props.onRequestClose()
    expect(onDismiss).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('bottom-sheet-grabber')).toBeTruthy()
  })
})

describe('ConfirmDialog', () => {
  it('keeps its question while it fades out', () => {
    const base = { onConfirm: () => {}, onCancel: () => {}, confirmLabel: 'Leave' }
    const { rerender, UNSAFE_getByType } = render(<ConfirmDialog {...base} visible title="Leave the game?" body="Your spot goes." />)
    rerender(<ConfirmDialog {...base} visible={false} title="" body="" />)
    const modal = UNSAFE_getByType(Modal)
    expect(modal.props.visible).toBe(false)
    expect(texts(modal.props.children)).toContain('Leave the game?')
  })
})
