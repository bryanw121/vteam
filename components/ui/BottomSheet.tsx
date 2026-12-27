import { useEffect, useRef } from 'react'
import { useKeepWhileClosing } from '../../hooks/useKeepWhileClosing'
import { useSheetShown } from '../../hooks/useSheetShown'
import { useBackCloses } from '../../hooks/nav/useBackCloses'
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native'
import { Text } from './Text'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { IconButton } from './IconButton'
import { SheetGrabber } from './SheetGrabber'
import { useSheetDrag } from '../../hooks/useSheetDrag'
import { useFieldInView, useKeyboardUp } from '../../hooks/useKeyboardSpace'
import { useIsNarrowWeb } from '../../hooks/useIsNarrowWeb'
import { TAP_MIN } from '../../utils/hitArea'
import { shared, theme } from '../../constants'
import type { BottomSheetProps } from '../../types'

/**
 * Slide-up sheet over a dimmed page (Dec 3 2026: on phones a white sheet on the pale page read as
 * part of it): tap the dimmed area above it (or hardware back) to dismiss,
 * or drag it down by its grab bar and title (`SheetGrabber` + `useSheetDrag`; Nov 30 2026 the bar
 * was drawn but dragging did nothing).
 * A tall one stops short of the top of the screen and its contents scroll under the title (Dec 21
 * 2026: a poll with five choices ran off the top of a phone, with nothing to scroll).
 * The scrim fades in while the sheet rises (`useSheetDrag`). Padding-bottom adds the
 * safe-area inset, and the sheet lifts above the keyboard on native.
 *
 * On wide web (the sidebar layout, `BREAKPOINTS.sidebar` and up) the same sheet is a centred
 * dialog instead: a dimmed backdrop, every corner rounded, a ✕ in the corner and its contents
 * scrolling inside it (Nov 2026: a sheet pinned to the bottom of a desktop window floated over
 * the feed with nothing behind it). Every sheet gets it; none has to opt in.
 *
 * `onClosed` fires once the sheet is gone: on iOS from the Modal's own onDismiss (after the
 * slide-out, so another Modal can be presented), elsewhere as soon as `visible` turns false.
 */
/** The dialog's width on wide web when a sheet doesn't set `maxWidth`. */
const DIALOG_MAX_WIDTH = 520

export function BottomSheet({ visible, onDismiss, title: liveTitle, children: liveChildren, onClosed, maxWidth, accessibilityLabel: liveLabel }: BottomSheetProps) {
  const insets = useSafeAreaInsets()
  // While it closes, the sheet keeps what it showed last (`keepWhileClosing`): screens clear the
  // thing a sheet shows in the same render that hides it (the session, the item to hide), and the
  // sheet used to shrink to an empty strip before sliding away, a flicker on every close (Dec 1 2026).
  const { children, title, accessibilityLabel } = useKeepWhileClosing(visible, { children: liveChildren, title: liveTitle, accessibilityLabel: liveLabel })
  const onClosedRef = useRef(onClosed)
  onClosedRef.current = onClosed
  const wasVisible = useRef(visible)
  useEffect(() => {
    if (Platform.OS !== 'ios' && wasVisible.current && !visible) onClosedRef.current?.()
    wasVisible.current = visible
  }, [visible])

  // iOS can refuse a sheet while another screen closes: it is asked again until it is up.
  const modal = useSheetShown(visible)
  const visibleRef = useRef(visible)
  visibleRef.current = visible

  useBackCloses(visible, onDismiss)
  const drag = useSheetDrag(onDismiss, visible)
  const { scrollProps } = useFieldInView()
  const keyboardUp = useKeyboardUp()
  const narrowWeb = useIsNarrowWeb()
  const dialog = Platform.OS === 'web' && !narrowWeb
  const label = title || accessibilityLabel || undefined

  if (dialog) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
        <View style={shared.sheetDialogRoot}>
          <Pressable
            style={shared.sheetDialogBackdrop}
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            tabIndex={-1}
            testID="bottom-sheet-backdrop"
          />
          <View
            style={[shared.sheetDialogCard, { maxWidth: maxWidth ?? DIALOG_MAX_WIDTH }]}
            testID="bottom-sheet"
            role={label ? 'dialog' : undefined}
            aria-label={label}
            aria-modal
          >
            {title ? (
              <View style={shared.sheetDialogHeader}>
                <Text style={[shared.sheetTitle, shared.sheetDialogTitle]} accessibilityRole="header">{title}</Text>
                <IconButton icon="close" label="Close" size={44} onPress={onDismiss} testID="bottom-sheet-close" />
              </View>
            ) : null}
            <ScrollView style={shared.sheetDialogBody} contentContainerStyle={[shared.sheetDialogContent, !title && shared.sheetDialogContentUntitled]} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
            {/* No title row: the ✕ sits in the corner over the content's own heading. */}
            {!title ? (
              <View style={shared.sheetDialogCloseCorner}>
                <IconButton icon="close" label="Close" size={44} onPress={onDismiss} testID="bottom-sheet-close" />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    )
  }

  return (
    <Modal
      visible={modal.visible}
      onShow={modal.onShow}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
      onDismiss={Platform.OS === 'ios' ? () => { if (!visibleRef.current) onClosedRef.current?.() } : undefined}
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={shared.sheetScrim}>
        <Pressable
          // No focus ring: the Modal focuses this area on open, and its outline framed the scrim.
          style={[shared.sheetScrimTap, { minHeight: Math.max(TAP_MIN, insets.top + theme.spacing.xl) }]}
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          // Esc / back already dismiss; keep keyboard Tab on the sheet's own controls.
          tabIndex={-1}
          testID="bottom-sheet-backdrop"
        />
        <Animated.View
          style={[shared.sheetCard, shared.sheetCardFits, maxWidth ? { width: '100%', maxWidth, alignSelf: 'center' } : null, drag.sheetStyle]}
          testID="bottom-sheet"
          role={title || accessibilityLabel ? 'dialog' : undefined}
          aria-label={title || accessibilityLabel || undefined}
        >
          <SheetGrabber {...drag.grabProps} style={shared.sheetGrabZoneLg}>
            {!!title && <Text style={shared.sheetTitle} accessibilityRole="header">{title}</Text>}
          </SheetGrabber>
          <ScrollView
            {...scrollProps}
            style={[shared.sheetBody, !!title && shared.sheetBodyTitled]}
            contentContainerStyle={[shared.sheetBodyContent, !!title && shared.sheetBodyContentTitled, { paddingBottom: (keyboardUp ? 0 : insets.bottom) + theme.spacing.lg }]}
            keyboardShouldPersistTaps="handled"
            alwaysBounceVertical={false}
            nestedScrollEnabled
            testID="bottom-sheet-body"
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
