import { Platform } from 'react-native'

/**
 * Whether the BETA tag beside the vteam name shows. Hidden on iPhone: App Review
 * guideline 2.2 rejects apps that present themselves as betas, demos or trials.
 * Android and the web keep it. Every BETA tag goes through this
 * (__tests__/betaTag.test.ts fails on one that doesn't).
 */
export const SHOW_BETA_TAG = Platform.OS !== 'ios'
