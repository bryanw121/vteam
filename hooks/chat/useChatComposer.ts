import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { TextInputInstance } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { chatDraft, keepChatDraft } from '../../utils/chatDrafts'
import { chatAlert } from '../../utils/chatUtils'
import { applyMention, canSend as canSendNow, detectMention, mentionIdsIn, mentionSuggestions } from '../../utils/chatComposer'
import type { ActiveMention, MentionUser, MessageWithDetails } from '../../types'
import { loadImagePicker } from '../../lib/imagePicker'

type Deps = {
  inputRef: RefObject<TextInputInstance | null>
  mentionableUsers: MentionUser[]
  sendMessage: (content: string | null, imageUrl: string | null, replyTo: MessageWithDetails | null, mentions: string[]) => Promise<boolean>
  editMessage: (messageId: string, content: string) => Promise<boolean>
  uploadImage: (uri: string) => Promise<string | null>
}

/**
 * The chat room's composer (#318): the draft, a picked picture, the message being
 * replied to or edited, @mentions, and Send. The rules for a failed send:
 * - a failed send leaves the composer empty: the bubble's "Not sent · Tap to retry"
 *   is the one way to retry (restoring the draft too invited a second copy);
 * - a picture that didn't upload sends nothing and puts text, picture and reply back;
 * - what isn't sent stays with its chat (utils/chatDrafts): leave the chat and come back, or save
 *   or cancel an edit, and it is there again;
 * - a failed edit rolls the bubble back and puts the edit back in the composer.
 */
export function useChatComposer({ inputRef, mentionableUsers, sendMessage, editMessage, uploadImage }: Deps) {
  const { id: conversationId } = useLocalSearchParams<{ id: string }>()
  const [kept] = useState(() => chatDraft(conversationId))
  const [text, setText] = useState(kept.text)
  const [imageUri, setImageUri] = useState<string | null>(kept.imageUri)
  const [sending, setSending] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [replyTo, setReplyTo] = useState<MessageWithDetails | null>(kept.replyTo)
  const [editingMessage, setEditingMessage] = useState<MessageWithDetails | null>(null)
  const [activeMention, setActiveMention] = useState<ActiveMention | null>(null)
  const cursorRef = useRef(0)
  // The words of an edit belong to that message, so they never replace the draft.
  const editing = !!editingMessage
  useEffect(() => {
    if (!editing) keepChatDraft(conversationId, { text, imageUri, replyTo })
  }, [conversationId, editing, text, imageUri, replyTo])

  const hasUsers = mentionableUsers.length > 0
  const onChangeText = useCallback((t: string) => {
    setText(t)
    setActiveMention(detectMention(t, cursorRef.current, hasUsers))
  }, [hasUsers])

  const onSelectionChange = useCallback((cursor: number) => {
    cursorRef.current = cursor
    setActiveMention(detectMention(text, cursor, hasUsers))
  }, [text, hasUsers])

  const selectMention = useCallback((user: MentionUser) => {
    if (!activeMention) return
    const next = applyMention(text, activeMention, cursorRef.current, user.username)
    setText(next.text)
    cursorRef.current = next.cursor
    setActiveMention(null)
  }, [activeMention, text])

  const suggestions = useMemo(() => mentionSuggestions(mentionableUsers, activeMention), [mentionableUsers, activeMention])

  const clearInput = useCallback(() => {
    setText('')
    inputRef.current?.clear()
  }, [inputRef])

  /** The edit is done or dropped: the draft it covered comes back. */
  const endEdit = useCallback(() => {
    const { text: draft } = chatDraft(conversationId)
    setEditingMessage(null)
    if (draft) setText(draft)
    else clearInput()
  }, [conversationId, clearInput])

  const startEdit = useCallback((message: MessageWithDetails) => {
    setEditingMessage(message)
    setText(message.content ?? '')
    setTimeout(() => inputRef.current?.focus(), 50)
  }, [inputRef])

  const cancelEdit = useCallback(() => {
    endEdit()
  }, [endEdit])

  const send = useCallback(async () => {
    const trimmed = text.trim()
    if (editingMessage) {
      if (!trimmed) return
      const editing = editingMessage
      endEdit()
      const ok = await editMessage(editing.id, trimmed)
      if (!ok) {
        // The bubble was rolled back; put the edit back in the composer.
        setEditingMessage(editing)
        setText(trimmed)
      }
      return
    }
    if (!trimmed && !imageUri) return
    const mentionIds = mentionIdsIn(trimmed, mentionableUsers)
    const pickedImage = imageUri
    const replyingTo = replyTo
    clearInput()
    setImageUri(null)
    setReplyTo(null)
    setActiveMention(null)
    setSending(true)
    try {
      let uploadedUrl: string | null = null
      if (pickedImage) {
        setUploadingImage(true)
        uploadedUrl = await uploadImage(pickedImage)
        setUploadingImage(false)
        if (!uploadedUrl) {
          // Never send the text alone when the picture didn't make it: restore the draft.
          setText(cur => cur || trimmed)
          setImageUri(cur => cur ?? pickedImage)
          setReplyTo(cur => cur ?? replyingTo)
          // The player may have opened another chat meanwhile: the draft waits in this one.
          const now = chatDraft(conversationId)
          keepChatDraft(conversationId, { text: now.text || trimmed, imageUri: now.imageUri ?? pickedImage, replyTo: now.replyTo ?? replyingTo })
          chatAlert("Couldn't upload image", 'Your message was not sent. Check your connection and try again.')
          return
        }
      }
      // A failed send stays in the list as "Not sent · Tap to retry"; the draft is not restored.
      await sendMessage(trimmed || null, uploadedUrl, replyingTo, mentionIds)
    } finally {
      setUploadingImage(false)
      setSending(false)
    }
  }, [text, editingMessage, imageUri, replyTo, mentionableUsers, clearInput, endEdit, conversationId, editMessage, uploadImage, sendMessage])

  const pickImage = useCallback(async () => {
    const Picker = await loadImagePicker()
    const result = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false })
    if (!result.canceled && result.assets[0]) setImageUri(result.assets[0].uri)
  }, [])

  return {
    text, imageUri, sending, uploadingImage, replyTo, editingMessage, suggestions,
    canSend: canSendNow({ text, imageUri, editing: !!editingMessage, sending }),
    onChangeText, onSelectionChange, selectMention, send, pickImage,
    setReplyTo, setImageUri, startEdit, cancelEdit,
  }
}
