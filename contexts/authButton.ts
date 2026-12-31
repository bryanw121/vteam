import { createContext } from 'react'
import type { RefObject } from 'react'
import type { ViewInstance } from 'react-native'

/** AuthScreen hands this to its form's button (AuthCta), so the keyboard can scroll the form until the button shows. */
export const AuthButtonRef = createContext<RefObject<ViewInstance | null> | null>(null)
