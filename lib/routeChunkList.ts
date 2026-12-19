/**
 * The screens lib/routePrefetch.web.ts fetches ahead on web. Its own lazy chunk, so the list of
 * chunk paths doesn't add to the first download (the startup budget counts it). Every route
 * under app/(app) is here or in NOT_PRELOADED in __tests__/routePrefetch.test.ts with a reason.
 */
export function loadRouteChunks(): Promise<unknown> {
  return Promise.allSettled([
    import('../app/(app)/event/[id]'),
    import('../app/(app)/club/[id]'),
    import('../app/(app)/club/create'),
    import('../app/(app)/profile/[id]'),
    import('../app/(app)/chat/[id]'),
    import('../app/(app)/search'),
    import('../app/(app)/place/[region]/[slug]'),
    import('../app/(app)/notifications'),
    import('../app/(app)/tournament/[id]'),
    import('../app/(app)/tournaments'),
    import('../app/(app)/leagues'),
    import('../app/(app)/find-a-team/[programId]'),
    import('../app/(app)/book'),
    import('../app/(app)/host'),
    import('../app/(app)/welcome'),
    import('../app/(app)/scores/[id]/index'),
    import('../app/(app)/(tabs)/profile/_layout'),
    import('../app/(app)/(tabs)/settings/_layout'),
    import('../app/(app)/(tabs)/settings/index'),
    import('../app/(app)/(tabs)/settings/account'),
    import('../app/(app)/(tabs)/settings/ad-free'),
    import('../app/(app)/(tabs)/settings/badges'),
    import('../app/(app)/(tabs)/settings/cheers'),
    import('../app/(app)/(tabs)/settings/delete-account'),
    import('../app/(app)/(tabs)/settings/display'),
    import('../app/(app)/(tabs)/settings/experimental'),
    import('../app/(app)/(tabs)/settings/feedback'),
    import('../app/(app)/(tabs)/settings/friends'),
    import('../app/(app)/(tabs)/settings/hidden'),
    import('../app/(app)/(tabs)/settings/history'),
    import('../app/(app)/(tabs)/settings/hosted'),
    import('../app/(app)/(tabs)/settings/notifications'),
    import('../app/(app)/(tabs)/settings/payments'),
    import('../app/(app)/(tabs)/settings/silenced'),
  ])
}
