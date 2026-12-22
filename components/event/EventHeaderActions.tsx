import React, { useEffect, useRef, useState } from 'react'
import { Platform, Pressable, Share, StyleSheet, TouchableOpacity, View } from 'react-native'
import { Text } from '../ui/Text'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { theme, TIGHT_TEXT_SCALE } from '../../constants'
import { routes } from '../../utils/routes'
import { CANCEL_GAME_COPY } from '../../constants/copy'
import { shareUrl } from '../../constants/share'
import { eventShareMessage } from '../../utils/eventShare'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { Button } from '../Button'
import { IconButton } from '../ui'
import { AnchorOptionsMenu } from '../AnchorOptionsMenu'
import { SendGameSheetSlot } from '../share/SendGameSheetSlot'
import { useSession } from '../../contexts/session'
import type { AnchorMenuOption, AnchorRect, GameRemoval, IoniconName } from '../../types'
import type { ViewInstance } from 'react-native'

type Props = {
  eventId: string
  title: string | undefined
  /** `events.event_date`, for the share text ("Sat, Oct 31, 4:00 PM"). */
  eventDate?: string
  /** Host or co-host: show Edit + the ⋯ overflow (Cancel or Delete). */
  canManage: boolean
  deleting: boolean
  onBack: () => void
  onEdit: () => void
  /** Cancel (others are on it), Delete (nobody is), or null: neither (`gameRemoval`). */
  removal: GameRemoval | null
  /** Opens the confirmation; never cancels or deletes directly. */
  onDelete: () => void
  /** Owner only: adds "Manage co-hosts" to the overflow. */
  onManageCohosts?: () => void
  /** Its host just published it (`?posted=1`): the page opens with the share sheet up. */
  posted?: boolean
  onPostedSeen?: () => void
  /** The tab on show: People (1) and Discussion (2) are shared with the link (`?tab=people`); the rest share the plain event link. */
  tab?: number
}

const IS_WEB = Platform.OS === 'web'

function ShareMenuItem({ icon, label, onPress, active }: { icon: IoniconName; label: string; onPress: () => void; active?: boolean }) {
  const [hovered, setHovered] = useState(false)
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[styles.shareMenuItem, hovered && { backgroundColor: theme.colors.background }]}
    >
      <Ionicons name={icon} size={16} color={active ? theme.colors.success : theme.colors.text} />
      <Text style={[styles.shareMenuText, active && { color: theme.colors.success }]}>{label}</Text>
    </Pressable>
  )
}

/**
 * Back + Share (+ Edit and a ⋯ overflow for hosts) for the event page. Every
 * control is a ≥44pt target: back and ⋯ are 44pt `IconButton`s; Share and Edit
 * are labelled `touch`-size `Button`s, so the two actions people reach for are
 * words, not glyphs. Cancel / Delete sits behind ⋯ (and still confirms), so it is no
 * longer a mis-tap away from Edit.
 *
 * Floats over the event cover on every platform. On web Share opens a dropdown
 * (copy link / Web Share); on native the OS share sheet. Signed-in players get `SendGameSheet`
 * instead: vteam people first, then the same outside options. Every surface shares the same https link.
 */
export function EventHeaderActions({ eventId, tab = 0, title, eventDate, canManage, removal, deleting, onBack, onEdit, onDelete, onManageCohosts, posted = false, onPostedSeen }: Props) {
  const insets = useSafeAreaInsets()
  const { userId } = useSession()
  const [sendOpen, setSendOpen] = useState(posted && !!userId)
  // Mounted from the first Share on, so the page reads no chats until someone shares.
  const [sendUsed, setSendUsed] = useState(posted && !!userId)
  const [menuOpen, setMenuOpen] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [overflowAnchor, setOverflowAnchor] = useState<AnchorRect | null>(null)
  const overflowRef = useRef<ViewInstance>(null)
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (copiedTimer.current) clearTimeout(copiedTimer.current) }, [])
  /** Always an https link to the web app (#130), never `vteam://` or the current URL's `?from=`. */
  const link = shareUrl(routes.event(eventId, tab === 1 || tab === 2 ? { tab } : {}))

  async function handleShare() {
    // Signed in: vteam people first, like sending a reel, then the outside row (Dec 8 2026).
    if (userId) {
      track(ANALYTICS_EVENTS.shareTapped, { surface: 'event', method: 'send_sheet' })
      setSendUsed(true)
      setSendOpen(true)
      return
    }
    if (IS_WEB) {
      setMenuOpen(v => !v)
      return
    }
    // iOS sends `url` as its own item (Messages turns it into the preview card)
    // beside `message`, so the link isn't repeated in the text. Android only
    // sends `message`, so there the link goes on its own line.
    const message = eventShareMessage(title, eventDate)
    track(ANALYTICS_EVENTS.shareTapped, { surface: 'event', method: 'share_sheet' })
    await Share.share(Platform.OS === 'ios' ? { message, url: link } : { message: `${message}\n${link}` })
  }

  async function handleCopyLink() {
    track(ANALYTICS_EVENTS.shareTapped, { surface: 'event', method: 'copy_link' })
    await navigator.clipboard.writeText(link)
    setLinkCopied(true)
    if (copiedTimer.current) clearTimeout(copiedTimer.current)
    copiedTimer.current = setTimeout(() => setLinkCopied(false), 2000)
  }

  async function handleWebShare() {
    track(ANALYTICS_EVENTS.shareTapped, { surface: 'event', method: 'web_share' })
    await navigator.share({ title: title ?? 'Game', text: eventShareMessage(title, eventDate), url: link })
    setMenuOpen(false)
  }

  /** Measure ⋯ so the menu anchors under it, then open. */
  function openOverflow() {
    overflowRef.current?.measureInWindow((x, y, width, height) => setOverflowAnchor({ x, y, width, height }))
  }

  const overflowOptions: AnchorMenuOption[] = [
    ...(onManageCohosts ? [{ key: 'cohosts', label: 'Manage co-hosts', onPress: onManageCohosts }] : []),
    ...(removal ? [{ key: 'delete', label: CANCEL_GAME_COPY.menu[removal], destructive: true, onPress: onDelete }] : []),
  ]

  // Over the coloured cover a transparent outline pill would be unreadable.
  const secondaryStyle = styles.floatSurface

  return (
    <View
      pointerEvents="box-none"
      style={[styles.floatBar, { top: IS_WEB ? theme.spacing.md : insets.top + 8 }]}
    >
      <IconButton icon="chevron-back" label="Go back" size={44} onPress={onBack} testID="event-back-button" />
      <View style={styles.actions}>
        <View>
          <Button
            label="Share"
            icon="share-outline"
            variant="secondary"
            size="touch"
            maxTextScale={TIGHT_TEXT_SCALE}
            fullWidth={false}
            style={secondaryStyle}
            accessibilityLabel="Share this game"
            testID="event-share-button"
            onPress={() => { void handleShare() }}
          />
          {IS_WEB && menuOpen && (
            <>
              <TouchableOpacity style={styles.menuBackdrop} onPress={() => setMenuOpen(false)} />
              <View style={styles.shareMenu}>
                {!!navigator.share && (
                  <ShareMenuItem icon="share-social-outline" label="Share…" onPress={() => { void handleWebShare() }} />
                )}
                <ShareMenuItem
                  icon={linkCopied ? 'checkmark' : 'link-outline'}
                  label={linkCopied ? 'Copied!' : 'Copy link'}
                  onPress={() => { void handleCopyLink() }}
                  active={linkCopied}
                />
              </View>
            </>
          )}
        </View>
        {canManage && (
          <>
            <Button
              label="Edit"
              icon="create-outline"
              variant="secondary"
              size="touch"
            maxTextScale={TIGHT_TEXT_SCALE}
              fullWidth={false}
              style={secondaryStyle}
              accessibilityLabel="Edit this game"
              testID="event-edit-button"
              onPress={onEdit}
            />
            {overflowOptions.length > 0 && <View ref={overflowRef} collapsable={false}>
              <IconButton
                icon="ellipsis-horizontal"
                label="More game actions"
                size={44}
                busy={deleting}
                onPress={openOverflow}
                testID="event-more-button"
              />
            </View>}
          </>
        )}
      </View>
      {sendUsed && <SendGameSheetSlot
        visible={sendOpen}
        onDismiss={() => { setSendOpen(false); if (posted) onPostedSeen?.() }}
        posted={posted}
        eventId={eventId}
        title={title}
        eventDate={eventDate}
        link={link}
      />}
      <AnchorOptionsMenu
        visible={overflowAnchor !== null}
        anchor={overflowAnchor}
        options={overflowOptions}
        onDismiss={() => setOverflowAnchor(null)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  floatBar: {
    position: 'absolute',
    left: theme.spacing.md,
    right: theme.spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 50,
  },
  floatSurface: { backgroundColor: theme.colors.card, borderRadius: theme.radius.full },
  // Web only: `fixed` covers the viewport so any outside click closes the menu.
  menuBackdrop: { position: 'fixed' as 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  shareMenu: {
    position: 'absolute',
    top: 48,
    right: 0,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    shadowColor: theme.colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 8,
    zIndex: 100,
    minWidth: 148,
    overflow: 'hidden',
  },
  shareMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  shareMenuText: {
    fontSize: theme.font.size.md,
    color: theme.colors.text,
  },
})
