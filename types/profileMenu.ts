import type { ComponentProps } from 'react'
import type Ionicons from '@expo/vector-icons/Ionicons'
import type { SettingsSection } from '../utils/routes'

export type IconName = ComponentProps<typeof Ionicons>['name']

/** Icon colour per row, so the groups read at a glance (hue tokens that hold up in dark). */
export type Tone = 'primary' | 'cool' | 'hot' | 'warning' | 'sub'

/** A row opens a settings screen (`section`) or runs one of the callbacks (`action`). */
export type MenuRow = { title: string; icon: IconName; tone: Tone } & (
  | { section: SettingsSection }
  | { action: 'tour' | 'terms' | 'privacy' }
)

export type MenuGroup = { title: string; rows: readonly MenuRow[] }
