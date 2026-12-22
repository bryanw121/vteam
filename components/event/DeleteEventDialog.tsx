import React from 'react'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { CANCEL_GAME_COPY } from '../../constants/copy'
import type { GameRemoval } from '../../types'

type Props = {
  visible: boolean
  /** Someone else is on the game: it's cancelled. Nobody is: it's deleted. */
  removal: GameRemoval | null
  /** Paid on the linked Squarespace store: the line says what happens to the money. */
  paidOnline: boolean
  tournament: boolean
  onCancel: () => void
  onConfirm: () => void
}

/** "Cancel this game?" / "Delete this game?" (#389: the shared dialog, like every other confirm). */
export function DeleteEventDialog({ visible, removal, paidOnline, tournament, onCancel, onConfirm }: Props) {
  const deleting = removal === 'delete'
  const told = !paidOnline ? CANCEL_GAME_COPY.told : tournament ? CANCEL_GAME_COPY.toldTournament : CANCEL_GAME_COPY.toldPaid
  return (
    <ConfirmDialog
      visible={visible}
      title={deleting ? CANCEL_GAME_COPY.deleteTitle : CANCEL_GAME_COPY.cancelTitle}
      body={deleting ? CANCEL_GAME_COPY.deleteBody : told}
      confirmLabel={CANCEL_GAME_COPY.confirm[deleting ? 'delete' : 'cancel']}
      cancelLabel={CANCEL_GAME_COPY.keep}
      destructive
      onConfirm={onConfirm}
      onCancel={onCancel}
      testIDPrefix="delete-event-dialog"
    />
  )
}
