import type { ComponentProps } from 'react'
import { lazyChunk, preloadWhenIdle } from '../LazyChunk'
import { ScreenState } from '../ui'
import type { EditProfileForm as Form } from './EditProfileForm'

/**
 * The profile editor in its own chunk on web, out of the first-load scripts every visit downloads
 * (first-visit budget): it only shows after Edit profile. Fetched when the browser is idle, so the
 * tap doesn't wait for it, and it is there if the signal goes (#556).
 */
const load = () => import('./EditProfileForm')
preloadWhenIdle(load)

export const EditProfileForm = lazyChunk<ComponentProps<typeof Form>>(() => load().then(m => ({ default: m.EditProfileForm })), <ScreenState loading />)
