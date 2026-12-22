import React, { useEffect, useMemo, useState } from 'react'
import { Linking, Platform, Pressable, Share, StyleSheet, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, TextInput } from '../ui/Text'
import { BottomSheet } from '../ui/BottomSheet'
import { Spinner } from '../ui/Spinner'
import { Button } from '../Button'
import { ClubAvatarTile, InitialsTile } from '../club/ClubListParts'
import { theme } from '../../constants'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants/analytics'
import { searchMembers } from '../../lib/memberSearch'
import { useSession } from '../../contexts/session'
import { useConversations } from '../../hooks/useConversations'
import { useSilencedUserIds } from '../../hooks/useSilencedUsers'
import { useSendGame } from '../../hooks/chat/useSendGame'
import { useIsNarrowWeb } from '../../hooks/useIsNarrowWeb'
import { profileAvatarSmallUri } from '../../utils'
import { gameMessageText, searchFaces, sendFaces, sendLabel } from '../../utils/sendGame'
import { eventShareMessage } from '../../utils/eventShare'
import type { IoniconName, MemberSearchResult, SendFace } from '../../types'

type Props = {
  visible: boolean
  onDismiss: () => void
  eventId: string
  title: string | undefined
  eventDate: string | undefined
  /** The https link to the game (the tab the sharer is on, for People and Discussion). */
  link: string
  /** Its host just published it: the sheet's title says so. */
  posted?: boolean
}

const FACE = 60
const IS_WEB = Platform.OS === 'web'

/**
 * Share a game like a reel (Dec 8 2026, Bryan): vteam people first, as faces (recent chats and
 * club chats, search for anyone else), then one row to share outside vteam. Picking faces swaps
 * that row for a note and Send.
 */
export function SendGameSheet({ visible, onDismiss, eventId, title, eventDate, link, posted = false }: Props) {
  const { userId } = useSession()
  const { conversations, loading } = useConversations(visible)
  const { silencedUserIds } = useSilencedUserIds(visible)
  const { send, sending } = useSendGame()
  const narrowWeb = useIsNarrowWeb()
  const [query, setQuery] = useState('')
  const [people, setPeople] = useState<MemberSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [picked, setPicked] = useState<SendFace[]>([])
  const [note, setNote] = useState('')

  // A fresh sheet each time it opens.
  useEffect(() => {
    if (!visible) return
    setQuery(''); setPeople([]); setPicked([]); setNote('')
  }, [visible])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) { setPeople([]); setSearching(false); return }
    let cancelled = false
    setSearching(true)
    const t = setTimeout(() => {
      searchMembers(q, { limit: 8, exclude: [userId] })
        .then(rows => { if (!cancelled) setPeople(rows) })
        .catch(() => { if (!cancelled) setPeople([]) })
        .finally(() => { if (!cancelled) setSearching(false) })
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [query, userId])

  const faces = useMemo(() => sendFaces(conversations, silencedUserIds), [conversations, silencedUserIds])
  const shown = useMemo(
    () => searchFaces(query, faces, people, userId ?? '', silencedUserIds),
    [query, faces, people, userId, silencedUserIds],
  )
  const pickedKeys = useMemo(() => new Set(picked.map(f => f.key)), [picked])

  function toggle(face: SendFace) {
    setPicked(prev => (prev.some(f => f.key === face.key) ? prev.filter(f => f.key !== face.key) : [...prev, face]))
  }

  async function onSend() {
    const ok = await send({ eventId, text: gameMessageText(title, eventDate, link), note, to: picked })
    if (ok) onDismiss()
  }

  const outsideText = `${eventShareMessage(title, eventDate)}\n${link}`
  const [copied, setCopied] = useState(false)
  async function copyLink() {
    track(ANALYTICS_EVENTS.shareTapped, { surface: 'event', method: 'copy_link' })
    try {
      if (IS_WEB) await navigator.clipboard.writeText(link)
      else await Share.share({ message: outsideText })
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* the person closed the share sheet */ }
  }
  function openUrl(method: string, url: string) {
    track(ANALYTICS_EVENTS.shareTapped, { surface: 'event', method })
    void Linking.openURL(url)
  }
  async function more() {
    track(ANALYTICS_EVENTS.shareTapped, { surface: 'event', method: IS_WEB ? 'web_share' : 'share_sheet' })
    try {
      if (IS_WEB) await navigator.share({ title: title ?? 'Game', text: eventShareMessage(title, eventDate), url: link })
      else await Share.share(Platform.OS === 'ios' ? { message: eventShareMessage(title, eventDate), url: link } : { message: outsideText })
    } catch { /* closed */ }
  }

  // Messages and WhatsApp are phone apps; a computer gets Copy link and the browser's own share.
  const phone = !IS_WEB || narrowWeb
  const canMore = !IS_WEB || typeof navigator !== 'undefined' && !!navigator.share
  const body = encodeURIComponent(outsideText)

  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={posted ? "It's live. Send it out." : 'Send to'} maxWidth={560}>
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={theme.colors.subtext} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search people and clubs"
          placeholderTextColor={theme.colors.subtext}
          style={styles.searchInput}
          autoCorrect={false}
          autoCapitalize="none"
          accessibilityLabel="Search people and clubs"
          testID="send-game-search"
        />
        {searching ? <Spinner size="small" /> : null}
      </View>

      {loading && faces.length === 0 ? (
        <View style={styles.empty}><Spinner /></View>
      ) : shown.length === 0 ? (
        <Text style={styles.emptyText}>
          {query.trim().length >= 2 && !searching ? 'Nobody by that name.' : 'Search for someone to send it to.'}
        </Text>
      ) : (
        <View style={styles.grid} testID="send-game-faces">
          {shown.map(face => (
            <FaceButton key={face.key} face={face} picked={pickedKeys.has(face.key)} onPress={() => toggle(face)} />
          ))}
        </View>
      )}

      {picked.length > 0 ? (
        <View style={styles.sendBox}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Add a note"
            placeholderTextColor={theme.colors.subtext}
            style={styles.note}
            maxLength={500}
            accessibilityLabel="Add a note"
            testID="send-game-note"
          />
          <Button label={sendLabel(picked)} needsConnection="label" onPress={() => { void onSend() }} loading={sending} testID="send-game-send" />
        </View>
      ) : (
        <View style={styles.outside}>
          <View style={styles.rule} />
          <View style={styles.outsideRow} testID="send-game-outside">
            <OutsideButton icon={copied ? 'checkmark' : 'link-outline'} label={copied ? 'Copied' : 'Copy link'} onPress={() => { void copyLink() }} testID="send-game-copy" />
            {phone && (
              <OutsideButton icon="chatbubble-outline" label="Messages" tint={theme.colors.success} onPress={() => openUrl('sms', Platform.OS === 'ios' ? `sms:&body=${body}` : `sms:?body=${body}`)} />
            )}
            {phone && (
              <OutsideButton icon="logo-whatsapp" label="WhatsApp" tint={theme.colors.cool} onPress={() => openUrl('whatsapp', `https://wa.me/?text=${body}`)} />
            )}
            {canMore && <OutsideButton icon="ellipsis-horizontal" label="More" onPress={() => { void more() }} testID="send-game-more" />}
          </View>
        </View>
      )}
    </BottomSheet>
  )
}

function FaceButton({ face, picked, onPress }: { face: SendFace; picked: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      role="checkbox"
      aria-checked={picked}
      accessibilityLabel={face.club ? `${face.name}, club chat` : face.name}
      testID={`send-game-face-${face.key}`}
      style={({ pressed }) => [styles.face, pressed && { opacity: 0.85 }]}
    >
      <View style={[styles.faceRing, picked && styles.faceRingOn, { borderRadius: face.club ? 20 : FACE }]}>
        {face.club
          ? <ClubAvatarTile club={{ name: face.name, avatar_url: face.avatar }} size={FACE} radius={16} initialsSize={theme.font.heading.lg} />
          : <InitialsTile name={face.name} uri={profileAvatarSmallUri(face.avatar)} size={FACE} radius={FACE / 2} initialsSize={theme.font.heading.lg} />}
        {picked && (
          <View style={styles.check} aria-hidden>
            <Ionicons name="checkmark" size={14} color={theme.colors.white} />
          </View>
        )}
      </View>
      <Text style={[styles.faceName, picked && styles.faceNameOn]}>{face.name}</Text>
      {face.club ? <Text style={styles.faceSub}>Club chat</Text> : face.handle ? <Text style={styles.faceSub}>{face.handle}</Text> : null}
    </Pressable>
  )
}

function OutsideButton({ icon, label, onPress, tint, testID }: { icon: IoniconName; label: string; onPress: () => void; tint?: string; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={styles.outsideButton}>
      <View style={[styles.outsideIcon, tint ? { backgroundColor: tint } : null]}>
        <Ionicons name={icon} size={22} color={tint ? theme.colors.white : theme.colors.text} />
      </View>
      <Text style={styles.outsideLabel}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm,
    minHeight: 44, borderRadius: theme.radius.full, backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.md,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: theme.font.size.base, color: theme.colors.text, paddingVertical: 10 },
  empty: { paddingVertical: theme.spacing.xl, alignItems: 'center' },
  emptyText: { fontSize: theme.font.size.md, color: theme.colors.subtext, textAlign: 'center', paddingVertical: theme.spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.spacing.sm },
  face: { width: '25%', alignItems: 'center', gap: 4, paddingHorizontal: 2, minHeight: 96 },
  faceRing: { padding: 3, borderWidth: 2, borderColor: 'transparent' },
  faceRingOn: { borderColor: theme.colors.primary },
  check: {
    position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12,
    backgroundColor: theme.colors.primary, borderWidth: 2, borderColor: theme.colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
  faceName: { fontSize: theme.font.size.smd, color: theme.colors.text, textAlign: 'center', fontFamily: theme.fonts.bodyMedium },
  faceNameOn: { fontFamily: theme.fonts.bodySemiBold },
  faceSub: { fontSize: theme.font.size.xs, color: theme.colors.subtext },
  sendBox: { gap: theme.spacing.sm, marginTop: theme.spacing.md },
  note: {
    minHeight: 48, borderRadius: theme.radius.full, borderWidth: 1, borderColor: theme.colors.border,
    backgroundColor: theme.colors.background, paddingHorizontal: theme.spacing.md,
    fontSize: theme.font.size.base, color: theme.colors.text,
  },
  outside: { marginTop: theme.spacing.md, gap: theme.spacing.md },
  rule: { height: 1, backgroundColor: theme.colors.borderSoft },
  outsideRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md },
  outsideButton: { width: 68, alignItems: 'center', gap: 6 },
  outsideIcon: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: theme.colors.borderSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  outsideLabel: { fontSize: theme.font.size.sm, color: theme.colors.text, textAlign: 'center' },
})

export default SendGameSheet
