import React, { useState } from 'react'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Input } from '../Input'
import { Text } from '../ui/Text'
import { theme } from '../../constants'
import { PLUS_ONE_COPY } from '../../constants/payCopy'
import { PlayerPicker } from './PlayerPicker'
import type { PlayerPickerProps } from '../../types'

type Props = {
  visible: boolean
  adding: boolean
  /** Backdrop / hardware back: hide but keep the draft. */
  onDismiss: () => void
  /** Resolves true when the guest was saved (the draft is then cleared). */
  onSubmit: (firstName: string, lastName: string) => Promise<boolean>
  /** Bring a VTeam player instead (Dec 5 2026); null where they join themselves (a paid game). */
  onAddPlayer: ((playerId: string) => Promise<boolean>) | null
  /** Players already in the game (and the viewer). */
  inGame: string[]
  /** The player picker's state (`usePlayerPicker`), called only while the picker shows. */
  usePlayerPicker: PlayerPickerProps['usePlayerPicker']
}

/** "Add a +1": first + last name for a guest without an account. */
export function AddGuestDialog({ visible, adding, onDismiss, onSubmit, onAddPlayer, inGame, usePlayerPicker }: Props) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const clear = () => { setFirstName(''); setLastName('') }

  async function submit() {
    if (await onSubmit(firstName, lastName)) {
      clear()
      onDismiss()
    }
  }

  return (
    <ConfirmDialog
      visible={visible}
      title="Add a +1"
      confirmLabel="Add"
      loading={adding}
      confirmDisabled={!firstName.trim() || !lastName.trim()}
      onConfirm={() => { void submit() }}
      // The backdrop and back keep the draft (onDismiss); Cancel is the same here: a
      // half-typed name stays until it's saved or the event page closes.
      onCancel={onDismiss}
      testIDPrefix="add-guest-dialog"
    >
      {onAddPlayer ? (
        <>
          <PlayerPicker exclude={inGame} busy={adding} usePlayerPicker={usePlayerPicker} onPick={p => { void onAddPlayer(p.id).then(ok => { if (ok) onDismiss() }) }} />
          <Text style={{ fontSize: theme.font.size.sm, fontWeight: theme.font.weight.semibold, color: theme.colors.subtext, marginTop: theme.spacing.sm }}>{PLUS_ONE_COPY.notOnVteam}</Text>
        </>
      ) : (
        <Text style={{ fontSize: theme.font.size.smd, color: theme.colors.subtext }}>{PLUS_ONE_COPY.paidGame}</Text>
      )}
      <Input placeholder="First name" value={firstName} onChangeText={setFirstName} autoCapitalize="words" />
      <Input placeholder="Last name" value={lastName} onChangeText={setLastName} autoCapitalize="words" />
    </ConfirmDialog>
  )
}
