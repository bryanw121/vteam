/**
 * The component lab (`/ui-lab`) exists only in the mocked export the browser checks run on
 * (EXPO_PUBLIC_SUPABASE_URL is the shots mock); every real build sends it to Events.
 */
export const UI_LAB_ENABLED = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').includes('shotsmock.supabase.co')
