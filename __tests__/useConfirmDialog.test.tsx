import React from 'react'
import { Pressable } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { Text } from '../components/ui/Text'
import { useConfirmDialog } from '../components/ui/useConfirmDialog'

function Harness({ onConfirm }: { onConfirm: () => void }) {
  const confirm = useConfirmDialog('leave-dialog')
  return (
    <>
      <Pressable testID="leave" onPress={() => confirm.ask({ title: 'Leave club?', body: 'You can join again any time.', confirmLabel: 'Leave', onConfirm })}>
        <Text>Leave club</Text>
      </Pressable>
      {confirm.dialog}
    </>
  )
}

describe('useConfirmDialog (#425)', () => {
  it('asks with the app dialog and runs the action only on confirm', () => {
    const onConfirm = jest.fn()
    render(<Harness onConfirm={onConfirm} />)
    expect(screen.queryByText('Leave club?')).toBeNull()

    fireEvent.press(screen.getByTestId('leave'))
    expect(screen.getByText('Leave club?')).toBeTruthy()
    expect(screen.getByText('You can join again any time.')).toBeTruthy()

    fireEvent.press(screen.getByTestId('leave-dialog-confirm'))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Leave club?')).toBeNull()
  })

  it('cancel closes without running it', () => {
    const onConfirm = jest.fn()
    render(<Harness onConfirm={onConfirm} />)
    fireEvent.press(screen.getByTestId('leave'))
    fireEvent.press(screen.getByTestId('leave-dialog-cancel'))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.queryByText('Leave club?')).toBeNull()
  })
})
