import React from 'react'
import { BottomSheet } from '../ui'
import { PayToJoinPanel } from './PayToJoinPanel'
import { PAY_COPY } from '../../constants/payCopy'
import type { PayToJoinApi } from '../../types'

type Props = { pay: PayToJoinApi; isAttending: boolean }

/** Opens by itself right after joining a game paid on Squarespace (#448). */
export function PayToJoinSheet({ pay, isAttending }: Props) {
  const visible = pay.sheetOpen && !!pay.link && pay.state !== 'none'
  return (
    <BottomSheet visible={visible} onDismiss={pay.closeSheet} title={PAY_COPY.sheetTitle}>
      <PayToJoinPanel pay={pay} isAttending={isAttending} />
    </BottomSheet>
  )
}
