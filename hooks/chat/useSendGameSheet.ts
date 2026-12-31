import { useEffect, useMemo, useState } from 'react'
import { searchMembers } from '../../lib/memberSearch'
import { useSession } from '../../contexts/session'
import { useConversations } from '../useConversations'
import { useSilencedUserIds } from '../useSilencedUsers'
import { useSendGame } from './useSendGame'
import { gameMessageText, searchFaces, sendFaces } from '../../utils/sendGame'
import type { MemberSearchResult, SendFace, SendGameSheetInput, SendGameSheetModel } from '../../types'

/**
 * The Send to sheet's people and sending (refactor 11/12 part 3i): the viewer's chats as faces
 * (read only while it is open), member search after two letters and a 250 ms pause, the picked
 * faces and the note, and Send, which closes the sheet when every chat got it. Each opening
 * starts fresh. Handed to `SendGameSheet` by its chunk entry, so the sheet only draws.
 */
export function useSendGameSheet({ visible, onDismiss, eventId, title, eventDate, link }: SendGameSheetInput): SendGameSheetModel {
  const { userId } = useSession()
  const { conversations, loading } = useConversations(visible)
  const { silencedUserIds } = useSilencedUserIds(visible)
  const { send, sending } = useSendGame()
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

  return { loading, faces, shown, query, setQuery, searching, picked, pickedKeys, toggle, note, setNote, sending, onSend }
}
