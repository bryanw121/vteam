/**
 * On web, push is web push. These names live here, not in pushNotifications.web.ts, so they
 * load with the sheet's own chunk instead of in the first-load scripts (startup budget).
 */
export { enableWebPush as enablePush, getWebPushState as getPushState } from './pushNotifications.web'
