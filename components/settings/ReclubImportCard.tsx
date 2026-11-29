import React, { useMemo, useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { Text } from '../ui/Text'
import { BottomSheet } from '../ui'
import { Button } from '../Button'
import { shared, theme } from '../../constants'
import { APP_NAME } from '../../constants/copy'
import { supabase } from '../../lib/supabase'
import { invalidate, queryKey } from '../../lib/query'
import { toast } from '../../lib/toast'
import {
  generateReclubClaimCode,
  mapReclubToProfile,
  normalizeReclubHandle,
  verifyClaimCodeInBio,
} from '../../utils/reclubImport'
import type { MappedReclubProfile } from '../../types/reclub'

type Props = {
  userId: string | null | undefined
  onImported?: () => void
}

/**
 * Account Settings card + BottomSheet for importing a Reclub profile (#16).
 * Uses a one-time claim code in the Reclub bio to prove ownership and copies
 * only name, photo, bio, and club list (never points or kudos).
 */
export function ReclubImportCard({ userId, onImported }: Props) {
  const [open, setOpen] = useState(false)
  const [handleInput, setHandleInput] = useState('')
  const [nameInput, setNameInput] = useState('')
  const [bioInput, setBioInput] = useState('')
  const [avatarInput, setAvatarInput] = useState('')
  const [clubsInput, setClubsInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const claimCode = useMemo(() => (userId ? generateReclubClaimCode(userId) : ''), [userId])
  const handle = normalizeReclubHandle(handleInput)

  const preview: MappedReclubProfile | null = useMemo(() => {
    if (!handle) return null
    return mapReclubToProfile(
      {
        handle,
        displayName: nameInput,
        bio: bioInput,
        avatarUrl: avatarInput,
        clubs: clubsInput.split(',').map(s => s.trim()).filter(Boolean),
      },
      claimCode,
    )
  }, [handle, nameInput, bioInput, avatarInput, clubsInput, claimCode])

  const reset = () => {
    setError(null)
    setOpen(false)
  }

  async function handleApply() {
    if (!userId || !handle || !preview) {
      setError('Enter a valid Reclub handle (e.g. @yourname or reclub.co/@yourname).')
      return
    }
    if (!verifyClaimCodeInBio(bioInput, claimCode)) {
      setError(`Include your claim code (${claimCode}) in the Reclub bio field to verify ownership.`)
      return
    }
    setError(null)
    setSaving(true)
    try {
      const updates: Record<string, string> = {}
      if (preview.first_name) updates.first_name = preview.first_name
      if (preview.last_name) updates.last_name = preview.last_name
      if (preview.bio) updates.bio = preview.bio
      if (preview.avatar_url) updates.avatar_url = preview.avatar_url

      if (Object.keys(updates).length > 0) {
        const { error: dbErr } = await supabase.from('profiles').update(updates).eq('id', userId)
        if (dbErr) throw dbErr
        invalidate(queryKey('myProfile', userId))
        onImported?.()
      }
      toast.show({
        title: 'Reclub profile imported',
        message: `Imported profile details from @${preview.handle}.`,
        variant: 'success',
      })
      reset()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not apply imported profile.')
    } finally {
      setSaving(false)
    }
  }

  if (!userId) return null

  return (
    <>
      <View style={[shared.card, { marginTop: theme.spacing.md, gap: theme.spacing.sm }]} testID="reclub-import-card">
        <Text style={shared.subheading}>Import from Reclub</Text>
        <Text style={shared.caption}>
          Bring over your name, photo, bio and club list from Reclub. {APP_NAME} points and cheers are always earned in-app.
        </Text>
        <Button
          label="Import Reclub profile…"
          variant="secondary"
          onPress={() => setOpen(true)}
          testID="open-reclub-import"
        />
      </View>

      <BottomSheet visible={open} onDismiss={reset} title="Import from Reclub">
        <View style={styles.body}>
          <Text style={shared.caption}>
            1. Add <Text style={styles.code}>{claimCode}</Text> to your Reclub bio to prove ownership.
          </Text>
          <Text style={shared.caption}>
            2. Enter your Reclub details below. Only name, photo, and bio are copied; stats and kudos stay native to {APP_NAME}.
          </Text>

          <TextInput
            value={handleInput}
            onChangeText={setHandleInput}
            placeholder="Reclub handle or profile URL (e.g. @alex)"
            placeholderTextColor={theme.colors.subtext}
            autoCapitalize="none"
            style={styles.input}
            testID="reclub-handle-input"
          />
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            placeholder="Display name"
            placeholderTextColor={theme.colors.subtext}
            style={styles.input}
            testID="reclub-name-input"
          />
          <TextInput
            value={bioInput}
            onChangeText={setBioInput}
            placeholder={`Reclub bio (must include ${claimCode})`}
            placeholderTextColor={theme.colors.subtext}
            multiline
            style={[styles.input, styles.multiline]}
            testID="reclub-bio-input"
          />
          <TextInput
            value={avatarInput}
            onChangeText={setAvatarInput}
            placeholder="Photo URL (https://… optional)"
            placeholderTextColor={theme.colors.subtext}
            autoCapitalize="none"
            style={styles.input}
            testID="reclub-avatar-input"
          />
          <TextInput
            value={clubsInput}
            onChangeText={setClubsInput}
            placeholder="Clubs (comma-separated, optional)"
            placeholderTextColor={theme.colors.subtext}
            style={styles.input}
            testID="reclub-clubs-input"
          />

          {preview && (
            <View style={styles.preview} testID="reclub-import-preview">
              <Text style={styles.previewBadge}>Imported from Reclub · @{preview.handle}</Text>
              <Text style={shared.caption}>
                Name: {[preview.first_name, preview.last_name].filter(Boolean).join(' ') || '—'}
              </Text>
              {preview.clubs.length > 0 && (
                <Text style={shared.caption}>Clubs: {preview.clubs.join(', ')}</Text>
              )}
            </View>
          )}

          {error && <Text style={shared.errorText}>{error}</Text>}

          <Button
            label={saving ? 'Importing…' : 'Apply to my profile'}
            variant="primary"
            disabled={saving}
            onPress={() => void handleApply()}
            testID="reclub-import-submit"
          />
        </View>
      </BottomSheet>
    </>
  )
}

const styles = StyleSheet.create({
  body: { gap: theme.spacing.sm },
  code: {
    fontFamily: theme.fonts.bodyBold,
    color: theme.colors.primaryText,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
    color: theme.colors.text,
    fontFamily: theme.fonts.body,
    fontSize: 16,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  preview: {
    padding: theme.spacing.sm,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primarySoft,
    gap: 2,
  },
  previewBadge: {
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: theme.font.size.xs,
    color: theme.colors.primaryText,
  },
})
