// Pure rules for scripts/testflight-friends.mjs: what to do with the newest iOS production
// build so every new build number reaches the external TestFlight testers. No network here.

/**
 * @param {{ id: string, buildNumber: string } | null} easBuild newest finished EAS build (production, iOS)
 * @param {{ id: string, processingState: string } | null} ascBuild that build number on App Store Connect, if uploaded
 * @param {{ inGroup: boolean, reviewSubmitted: boolean }} state what App Store Connect already has for it
 * @returns {{ action: 'none' | 'upload' | 'wait' | 'distribute', reason: string }}
 */
export function nextStep(easBuild, ascBuild, state) {
  if (!easBuild) return { action: 'none', reason: 'No finished iOS production build on Expo.' }
  if (!ascBuild) return { action: 'upload', reason: `Build ${easBuild.buildNumber} isn't on App Store Connect yet.` }
  if (ascBuild.processingState === 'PROCESSING') {
    return { action: 'wait', reason: `Build ${easBuild.buildNumber} is still processing on App Store Connect.` }
  }
  if (ascBuild.processingState !== 'VALID') {
    return { action: 'none', reason: `Build ${easBuild.buildNumber} is ${ascBuild.processingState} on App Store Connect.` }
  }
  if (state.inGroup && state.reviewSubmitted) {
    return { action: 'none', reason: `Build ${easBuild.buildNumber} is already with the testers.` }
  }
  return { action: 'distribute', reason: `Build ${easBuild.buildNumber} goes to the testers.` }
}

/** The newest finished build from `eas build:list --json` output (newest first, but sort anyway). */
export function newestEasBuild(list) {
  const done = (Array.isArray(list) ? list : []).filter(b => b && b.status === 'FINISHED' && b.appBuildVersion)
  done.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const b = done[0]
  return b ? { id: b.id, buildNumber: String(b.appBuildVersion) } : null
}
