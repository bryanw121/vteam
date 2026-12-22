import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Text } from './Text'
import { shared, theme } from '../../constants'
import { Button } from '../Button'
import { useKeepWhileClosing } from '../../hooks/useKeepWhileClosing'
import { useBackCloses } from '../../hooks/nav/useBackCloses'
import type { ConfirmDialogProps } from '../../types'

/**
 * Centered confirm/cancel dialog. Backdrop and card are siblings (not nested touchables)
 * so Cancel cannot bubble to the backdrop and double-close. While `loading`, the backdrop,
 * hardware back and Cancel are inert so a pending request cannot be abandoned half-way.
 * Centred in what the keyboard leaves (Dec 21 2026: "Add a +1" hid its Add button behind the iPhone's).
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  // The fade-out keeps what the dialog said (useKeepWhileClosing): `useConfirmDialog` clears its
  // question in the same render that hides it.
  const { visible } = props
  const {
    title, body, confirmLabel, cancelLabel = 'Cancel',
    destructive, onConfirm, onCancel, loading, confirmDisabled, children, width, testIDPrefix = 'confirm-dialog',
  } = useKeepWhileClosing(props.visible, props)
  const dismiss = () => { if (!loading) onCancel() }
  useBackCloses(visible, dismiss)
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
      <KeyboardAvoidingView behavior="padding" style={shared.modalOverlayPlain} testID={testIDPrefix}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlayLight }]}
          onPress={dismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          // Esc / back already dismiss; keep keyboard Tab on the sheet's own controls.
          tabIndex={-1}
          testID={`${testIDPrefix}-backdrop`}
        />
        <View style={[shared.dialogCard, width ? { width } : null]} accessibilityViewIsModal role="dialog" aria-label={title} testID={`${testIDPrefix}-panel`}>
          {/* `-panel`, not `-card`: the layout check treats `*-card` as a card and the backdrop beside it as an overlay. */}
          <Text style={shared.dialogTitle} accessibilityRole="header">{title}</Text>
          {body || children ? (
            <ScrollView style={shared.dialogBodyScroll} contentContainerStyle={shared.dialogBodyContent} keyboardShouldPersistTaps="handled" alwaysBounceVertical={false}>
              {!!body && <Text style={shared.dialogBody}>{body}</Text>}
              {children}
            </ScrollView>
          ) : null}
          <View style={shared.dialogActions}>
            <View style={shared.dialogAction}>
              <Button label={cancelLabel} variant="secondary" onPress={onCancel} disabled={loading} testID={`${testIDPrefix}-cancel`} />
            </View>
            <View style={shared.dialogAction}>
              <Button
                label={confirmLabel}
                variant={destructive ? 'danger' : 'primary'}
                onPress={onConfirm}
                loading={loading}
                disabled={confirmDisabled}
                testID={`${testIDPrefix}-confirm`}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
