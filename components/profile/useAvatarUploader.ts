import { useCallback, useEffect, useState } from 'react'
import { phoneSettingsAction } from '../../lib/phoneSettings'
import type * as ImagePicker from 'expo-image-picker'
import { replaceStoredFile, removeStoredFile } from '../../lib/storedFile'
import { Sentry } from '../../lib/sentry'
import { AVATARS_BUCKET, AVATAR_MAX_FILE_BYTES } from '../../constants'
import { useSession } from '../../contexts/session'
import { resolveProfileAvatarUriWithError } from '../../utils'
import type { AvatarUploader, Profile, ProfilePatch } from '../../types'
import { toast } from '../../lib/toast'
import { loadImagePicker } from '../../lib/imagePicker'

const TOO_BIG = 'Photo must be smaller than 3 MB. Please try again.'

type Options = {
  profile: Profile
  updateProfile: (patch: ProfilePatch) => Promise<boolean>
  /** Called with the profile as saved after a new photo lands (badge checks hang off this). */
  onSaved: (updated: Profile) => void
  onToast: (message: string) => void
}

/** Pick → preview → upload → save for the signed-in user's profile picture. */
export function useAvatarUploader({ profile, updateProfile, onSaved, onToast }: Options): AvatarUploader {
  const { userId } = useSession()
  const [uploading, setUploading] = useState(false)
  const [pending, setPending] = useState<ImagePicker.ImagePickerAsset | null>(null)
  const [uri, setUri] = useState<string | null>(null)
  const [resolving, setResolving] = useState(false)
  const [uriError, setUriError] = useState<string | null>(null)

  const avatarRef = profile.avatar_url
  useEffect(() => {
    if (!avatarRef) {
      setUri(null)
      setUriError(null)
      return
    }
    let cancelled = false
    setResolving(true)
    void resolveProfileAvatarUriWithError(avatarRef).then(res => {
      if (cancelled) return
      setUri(res.uri)
      setUriError(res.error)
      setResolving(false)
    })
    return () => { cancelled = true }
  }, [avatarRef])

  const pick = useCallback(async () => {
    try {
      const Picker = await loadImagePicker()
      const perm = await Picker.requestMediaLibraryPermissionsAsync()
      if (!perm.granted) {
        toast.show({ title: 'Photo access needed', message: 'Allow photo library access to upload a profile picture.', variant: 'warning', action: phoneSettingsAction() })
        return
      }
      const result = await Picker.launchImageLibraryAsync({
        mediaTypes: Picker.MediaTypeOptions.Images,
        allowsEditing: true, aspect: [1, 1], quality: 0.6,
      })
      if (result.canceled) return
      const asset = result.assets[0]
      if (asset.fileSize != null && asset.fileSize > AVATAR_MAX_FILE_BYTES) {
        onToast(TOO_BIG)
        return
      }
      setPending(asset)
    } catch (e) {
      Sentry.captureException(e)
      toast.error("Couldn't select the photo", e)
    }
  }, [onToast])

  const confirm = useCallback(async () => {
    if (!pending || !userId) return
    const asset = pending
    setPending(null)
    try {
      setUploading(true)
      const ext = asset.mimeType?.includes('png') ? 'png' : 'jpg'
      const path = `${userId}/avatar_${Date.now()}.${ext}`
      const contentType = asset.mimeType ?? (ext === 'png' ? 'image/png' : 'image/jpeg')
      const response = await fetch(asset.uri)
      const arrayBuffer = await response.arrayBuffer()
      if (arrayBuffer.byteLength > AVATAR_MAX_FILE_BYTES) {
        onToast(TOO_BIG)
        return
      }
      await replaceStoredFile({
        bucket: AVATARS_BUCKET, path, body: arrayBuffer, contentType, oldPath: profile.avatar_url,
        save: newPath => updateProfile({ avatar_url: newPath }),
      })
      onSaved({ ...profile, avatar_url: path })
    } catch (e) {
      Sentry.captureException(e)
      toast.error("Couldn't upload the photo", e)
    } finally {
      setUploading(false)
    }
  }, [pending, userId, profile, updateProfile, onSaved, onToast])

  const remove = useCallback(async () => {
    if (!profile.avatar_url) return
    try {
      setUploading(true)
      await removeStoredFile(AVATARS_BUCKET, profile.avatar_url, () => updateProfile({ avatar_url: null }))
    } catch (e) {
      Sentry.captureException(e)
      toast.error("Couldn't remove the photo", e)
    } finally {
      setUploading(false)
    }
  }, [profile.avatar_url, updateProfile])

  const busy = uploading || resolving
  return {
    uri: busy ? null : uri,
    busy,
    uriError,
    pending,
    pick,
    confirm,
    cancel: () => setPending(null),
    remove,
  }
}
