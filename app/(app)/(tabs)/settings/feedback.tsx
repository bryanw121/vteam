import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Text, TextInput } from '../../../../components/ui/Text'
import { KeyboardSpace } from '../../../../components/ui/KeyboardSpace'
import { RefreshControl } from '../../../../components/RefreshControl'
import { insertFeedback } from '../../../../hooks/settings/api'
import { getSessionUser } from '../../../../lib/sessionUser'
import { emailFeedback } from '../../../../lib/feedback'
import { toast } from '../../../../lib/toast'
import { Button } from '../../../../components/Button'
import { Input } from '../../../../components/Input'
import { shared, theme } from '../../../../constants'
import { feedbackErrors } from '../../../../utils/feedbackForm'
import { CRASH_COPY, GENERIC_ERROR_MESSAGE } from '../../../../constants/copy'
import { takeCrashReport } from '../../../../lib/crashRecovery'
import { crashReportTime } from '../../../../utils/crashRecovery'
import type { FeedbackFieldErrors, FeedbackKind, FeedbackPriority } from '../../../../types'
import { useUrlParam } from '../../../../hooks/useUrlParam'
import { VIEW } from '../../../../utils/urlViews'
import { APP_NAME } from '../../../../constants/copy'

export default function FeedbackScreen() {
  // Feature / Bug is in the URL (`?type=bug`) so a "Report a problem" link opens it ready. What's typed never is.
  const [kind, setKind] = useUrlParam('type', VIEW.feedback.type)
  const [priority, setPriority] = useState<FeedbackPriority>('medium')
  const [platform, setPlatform] = useState<string | null>(null)
  const [deviceType, setDeviceType] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  // Shown under each field (#228: an alert here did nothing on the web, so Submit looked broken).
  const [errors, setErrors] = useState<FeedbackFieldErrors>({})
  const titleRef = useRef<TextInput>(null)
  const descriptionRef = useRef<TextInput>(null)

  // "Report the problem" on the error screen (#316): the crash's details, typed in for them.
  useEffect(() => {
    const crash = takeCrashReport()
    if (!crash) return
    setPlatform(crash.platform)
    setTitle(CRASH_COPY.reportTitle(crash.screen))
    setDescription(CRASH_COPY.reportDetails(crash.screen, crashReportTime(crash.at), crash.version))
  }, [])

  const handleScrollRefresh = useCallback(() => {
    setRefreshing(true)
    setTimeout(() => setRefreshing(false), 350)
  }, [])

  async function submit() {
    try {
      const found = feedbackErrors({ kind, title, description, platform })
      setErrors(found)
      if (found.platform || found.title || found.description) {
        if (!found.platform) (found.title ? titleRef : descriptionRef).current?.focus()
        return
      }

      setLoading(true)
      setFeedbackError(null)
      const user = await getSessionUser()
      if (!user) throw new Error('Not logged in')

      const bugMeta = kind === 'bug'
        ? [platform && `Platform: ${platform}`, deviceType.trim() && `Device: ${deviceType.trim()}`].filter(Boolean).join('\n')
        : ''
      const fullDescription = bugMeta
        ? `${bugMeta}\n\n${description.trim()}`
        : description.trim()

      const id = await insertFeedback({
        user_id: user.id,
        kind,
        priority,
        title: title.trim(),
        description: fullDescription,
      })
      // Saved: that's what the person sees as success. Emailing it to the team
      // happens server-side and never blocks or fails the form.
      emailFeedback(id)

      setKind('feature')
      setPriority('medium')
      setPlatform(null)
      setDeviceType('')
      setTitle('')
      setDescription('')
      toast.show({ title: `Thanks for making ${APP_NAME} better!`, message: 'Your feedback reached the team. We read every one.', variant: 'success' })
    } catch (e: any) {
      setFeedbackError(GENERIC_ERROR_MESSAGE)
    } finally {
      setLoading(false)
    }
  }

  return (
    <View style={shared.screen}>
      <KeyboardSpace>
        <ScrollView
          contentContainerStyle={shared.scrollContentSubpage}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleScrollRefresh} tintColor={theme.colors.primary} />
          }
        >
          <View style={shared.card}>
            <Text style={shared.label}>Type</Text>
            <ChoiceRow<FeedbackKind>
              value={kind}
              onChange={v => { setKind(v); setPlatform(null) }}
              options={[
                { value: 'feature', label: 'Feature' },
                { value: 'bug', label: 'Bug' },
              ]}
            />

            {kind === 'bug' && (
              <>
                <View style={shared.mt_md} />
                <Text style={shared.label}>Platform</Text>
                <ChoiceRow<string>
                  value={platform ?? ''}
                  onChange={v => { setPlatform(v); setErrors(e => ({ ...e, platform: undefined })) }}
                  options={[
                    { value: 'iOS', label: 'iOS' },
                    { value: 'Android', label: 'Android' },
                    { value: 'Mobile web', label: 'Mobile web' },
                    { value: 'Desktop web', label: 'Desktop web' },
                  ]}
                />
                {errors.platform ? <Text style={[shared.errorText, shared.mt_sm]} testID="feedback-platform-error">{errors.platform}</Text> : null}
                <View style={shared.mt_md} />
                <Input
                  label="Device (optional)"
                  value={deviceType}
                  onChangeText={setDeviceType}
                  placeholder="e.g. iPhone 15 Pro, Samsung Galaxy S23"
                />
              </>
            )}

            <View style={shared.mt_md} />

            <Text style={shared.label}>Priority</Text>
            <ChoiceRow<FeedbackPriority>
              value={priority}
              onChange={setPriority}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
              ]}
            />

            <View style={shared.mt_md} />

            <Input
              ref={titleRef}
              label="Title"
              value={title}
              onChangeText={v => { setTitle(v); setErrors(e => ({ ...e, title: undefined })) }}
              placeholder="Short summary"
              error={errors.title}
              testID="feedback-title"
            />

            <Input
              ref={descriptionRef}
              label="Description"
              value={description}
              onChangeText={v => { setDescription(v); setErrors(e => ({ ...e, description: undefined })) }}
              error={errors.description}
              testID="feedback-description"
              placeholder="What should happen? What happened? Steps to reproduce?"
              multiline
              numberOfLines={6}
            />

            <View style={shared.mt_md} />

            <Button label="Submit" onPress={submit} loading={loading} disabled={loading} needsConnection="label" testID="feedback-submit" />

            {feedbackError ? (
              <Text style={[shared.mt_sm, shared.errorText]}>{feedbackError}</Text>
            ) : null}

            <View style={shared.mt_sm} />
            <Text style={shared.caption}>
              Your submission is saved and emailed to the {APP_NAME} team.
            </Text>
          </View>
        </ScrollView>
      </KeyboardSpace>
    </View>
  )
}

function ChoiceRow<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(opt => {
        const active = opt.value === value
        return (
          <Button
            key={opt.value}
            label={opt.label}
            onPress={() => onChange(opt.value)}
            variant={active ? 'primary' : 'secondary'}
          />
        )
      })}
    </View>
  )
}
