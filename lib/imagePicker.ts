// expo-image-picker loads when someone picks a photo, not with the app (Dec 9 2026). Imported at
// the top of the profile, club and chat hooks, it sat in the web's first-load scripts, which had
// no room left (__tests__/firstLoadLazy.test.ts keeps it out).
export const loadImagePicker = () => import('expo-image-picker')
