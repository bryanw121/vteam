import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { invalidate } from '../../lib/query'
import { toast } from '../../lib/toast'
import { track } from '../../lib/analytics'
import { ANALYTICS_EVENTS } from '../../constants'
import { CLUB_STYLE_COPY } from '../../constants/clubStyleCopy'
import type { ClubLayout } from '../../utils/clubStyle'

/**
 * Save a club's colors and layout (Dec 5 2026). The database refuses a color white text won't read
 * on (`club_colors_valid`), so a refusal here is a bug in the editor, not the owner's doing.
 * The feed's months are refetched so the club's games show the new look.
 */
export function useClubStyle(clubId: string | null, onSaved: () => void) {
  const [saving, setSaving] = useState(false)
  async function save(colors: string[] | null, layout: ClubLayout) {
    if (!clubId) return
    setSaving(true)
    const { error } = await supabase.from('clubs').update({ colors, color_layout: layout }).eq('id', clubId)
    setSaving(false)
    if (error) { toast.error(CLUB_STYLE_COPY.saveFailed, error); return }
    track(ANALYTICS_EVENTS.clubColorsSaved, { colors: colors?.length ?? 0, layout })
    toast.show({ variant: 'success', message: CLUB_STYLE_COPY.saved })
    invalidate('feed')
    onSaved()
  }
  return { save, saving }
}
