import { useState } from 'react'
import { View } from 'react-native'
import { Button } from '../Button'
import { IconButton } from '../ui'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { FRIEND_COPY, theme } from '../../constants'
import type { FriendRowActionsProps } from '../../types'

/**
 * Settings → Friends' row controls (#792), on the same model as the profile's friend button
 * (`useFriendButton`, handed in by the screen and called once per row): each row waits on its own
 * request, Cancel asks first as it does on a profile, and Accept says who you're now friends with.
 */

/** Accept / Decline under a request. */
export function FriendRequestButtons({ userId, profile, onMessage, useFriendButton }: FriendRowActionsProps) {
  const model = useFriendButton(userId, profile, { from: 'friends', onMessage })
  if (!model) return null
  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
      <View style={{ flex: 1 }}>
        <Button label={FRIEND_COPY.accept} icon="checkmark" size="touch" loading={model.isPending} disabled={model.isPending}
          needsConnection="dim" onPress={model.accept} testID="friend-request-accept" />
      </View>
      <View style={{ flex: 1 }}>
        <Button label={FRIEND_COPY.decline} variant="secondary" size="touch" disabled={model.isPending}
          needsConnection="dim" onPress={model.decline} testID="friend-request-decline" />
      </View>
    </View>
  )
}

/** Cancel on a sent request: asks first, as Requested does on a profile. */
export function FriendSentCancel({ userId, profile, onMessage, useFriendButton }: FriendRowActionsProps) {
  const model = useFriendButton(userId, profile, { from: 'friends', onMessage })
  const [confirm, setConfirm] = useState(false)
  if (!model) return null
  return (
    <>
      <Button label="Cancel" variant="ghost" size="touch" fullWidth={false} disabled={model.isPending}
        needsConnection="dim" onPress={() => setConfirm(true)} testID="friend-request-cancel" />
      <ConfirmDialog
        visible={confirm}
        title={FRIEND_COPY.cancelTitle}
        body={FRIEND_COPY.cancelBody}
        confirmLabel={FRIEND_COPY.cancelConfirm}
        cancelLabel="Keep"
        destructive
        onCancel={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); model.cancel() }}
      />
    </>
  )
}

/** The best-friend star on a friend. */
export function FriendBestStar({ userId, profile, onMessage, useFriendButton, disabled }: FriendRowActionsProps & { disabled?: boolean }) {
  const model = useFriendButton(userId, profile, { from: 'friends', onMessage })
  if (!model) return null
  return (
    <IconButton
      icon={model.isBestFriend ? 'star' : 'star-outline'}
      size={44}
      active={model.isBestFriend}
      disabled={disabled}
      label={model.isBestFriend ? 'Remove from best friends' : 'Mark as best friend'}
      onPress={() => model.setBest(!model.isBestFriend)}
      testID="friend-best-star"
    />
  )
}
