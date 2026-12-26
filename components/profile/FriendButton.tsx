import { useState } from 'react'
import { View } from 'react-native'
import { Button } from '../Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { FriendManageSheet } from './FriendManageSheet'
import { FRIEND_COPY } from '../../constants'
import type { FriendButtonProps } from '../../types'

/**
 * Add friend / Requested / Accept + Decline / Friends, for another player's
 * profile (#15). Guests see "Add friend", which asks them to sign in.
 * Display only: the state and the actions come from `useFriendButton`, which the
 * screen hands in and the button calls once (so each row keeps its own pending request).
 */
export function FriendButton({ userId, profile, onMessage, compact = false, from = 'profile', useFriendButton }: FriendButtonProps) {
  const model = useFriendButton(userId, profile, { from, onMessage })
  const [confirm, setConfirm] = useState<'cancel' | 'remove' | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [removeAfterSheet, setRemoveAfterSheet] = useState(false)

  if (!model) return null
  const { isGuest, hasData, status, hasIncoming, isBestFriend, bestFriendCount, name, isPending } = model

  if (isGuest) {
    return (
      <Button label={FRIEND_COPY.add} icon="person-add-outline" size="touch" onPress={model.signIn} testID="friend-button-add" />
    )
  }
  if (!hasData) {
    return <Button label={FRIEND_COPY.add} icon="person-add-outline" size="touch" onPress={() => {}} loading disabled testID="friend-button-loading" />
  }

  if (compact) {
    // A row's pill (Played with, #442): Add friend, Requested (tap to cancel), or Accept.
    if (status === 'friends') return null
    return (
      <>
        {status === 'none' && (
          <Button label={FRIEND_COPY.add} icon="person-add-outline" size="sm" fullWidth={false} loading={isPending}
            onPress={model.send} needsConnection="dim" testID="friend-button-add" />
        )}
        {status === 'requested' && (
          <Button label={FRIEND_COPY.requested} icon="time-outline" variant="secondary" size="sm" fullWidth={false}
            onPress={() => setConfirm('cancel')} accessibilityLabel="Friend request sent. Tap to cancel it." needsConnection="dim" testID="friend-button-requested" />
        )}
        {status === 'incoming' && hasIncoming && (
          <Button label={FRIEND_COPY.accept} icon="checkmark" size="sm" fullWidth={false} loading={isPending}
            onPress={model.accept} needsConnection="dim" testID="friend-button-accept" />
        )}
        <ConfirmDialog
          visible={confirm === 'cancel'}
          title={FRIEND_COPY.cancelTitle}
          body={FRIEND_COPY.cancelBody}
          confirmLabel={FRIEND_COPY.cancelConfirm}
          cancelLabel="Keep"
          destructive
          onCancel={() => setConfirm(null)}
          onConfirm={() => { setConfirm(null); model.cancel() }}
        />
      </>
    )
  }

  return (
    <>
      {status === 'none' && (
        <Button
          label={FRIEND_COPY.add}
          icon="person-add-outline"
          size="touch"
          loading={isPending}
          onPress={model.send}
          needsConnection="label"
          testID="friend-button-add"
        />
      )}
      {status === 'requested' && (
        <Button
          label={FRIEND_COPY.requested}
          icon="time-outline"
          variant="secondary"
          size="touch"
          onPress={() => setConfirm('cancel')}
          accessibilityLabel="Friend request sent. Tap to cancel it."
          needsConnection="dim"
          testID="friend-button-requested"
        />
      )}
      {status === 'incoming' && hasIncoming && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              label={FRIEND_COPY.accept}
              icon="checkmark"
              size="touch"
              loading={isPending}
              onPress={model.accept}
              needsConnection="dim"
              testID="friend-button-accept"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={FRIEND_COPY.decline}
              variant="secondary"
              size="touch"
              disabled={isPending}
              onPress={model.decline}
              needsConnection="dim"
              testID="friend-button-decline"
            />
          </View>
        </View>
      )}
      {status === 'friends' && (
        <Button
          label={isBestFriend ? FRIEND_COPY.bestFriend : FRIEND_COPY.friends}
          icon={isBestFriend ? 'star' : 'people'}
          variant="secondary"
          size="touch"
          onPress={() => setSheetOpen(true)}
          accessibilityLabel={`${isBestFriend ? FRIEND_COPY.bestFriend : FRIEND_COPY.friends}. Tap for options.`}
          testID="friend-button-friends"
        />
      )}

      <FriendManageSheet
        visible={sheetOpen}
        name={name}
        isBestFriend={isBestFriend}
        bestFriendCount={bestFriendCount}
        onToggleBest={model.setBest}
        onRemove={() => { setRemoveAfterSheet(true); setSheetOpen(false) }}
        onDismiss={() => setSheetOpen(false)}
        onClosed={() => {
          // iOS can't present the confirm until the sheet's Modal has gone.
          if (removeAfterSheet) { setRemoveAfterSheet(false); setConfirm('remove') }
        }}
      />
      <ConfirmDialog
        visible={confirm !== null}
        title={confirm === 'remove' ? FRIEND_COPY.removeTitle : FRIEND_COPY.cancelTitle}
        body={confirm === 'remove' ? FRIEND_COPY.removeBody : FRIEND_COPY.cancelBody}
        confirmLabel={confirm === 'remove' ? FRIEND_COPY.removeConfirm : FRIEND_COPY.cancelConfirm}
        cancelLabel="Keep"
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const kind = confirm
          setConfirm(null)
          if (kind === 'remove') model.remove()
          else if (kind === 'cancel') model.cancel()
        }}
      />
    </>
  )
}
