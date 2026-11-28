import { useCallback, useState } from 'react'
import { ConfirmDialog } from './ConfirmDialog'
import type { ConfirmRequest } from '../../types'

/**
 * Ask a yes/no with the app's own `ConfirmDialog` (#425): `confirm.ask({ title, body, confirmLabel, onConfirm })`,
 * and render `{confirm.dialog}` once in the screen. Every "are you sure?" looks the same on native and web
 * (the browser's `window.confirm` box and the native system alert are gone).
 */
export function useConfirmDialog(testIDPrefix?: string) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null)
  const ask = useCallback((next: ConfirmRequest) => setRequest(next), [])
  const close = useCallback(() => setRequest(null), [])
  const confirm = useCallback(() => {
    const current = request
    setRequest(null)
    current?.onConfirm()
  }, [request])

  const dialog = (
    <ConfirmDialog
      visible={!!request}
      title={request?.title ?? ''}
      body={request?.body}
      confirmLabel={request?.confirmLabel ?? ''}
      destructive={request?.destructive ?? true}
      onConfirm={confirm}
      onCancel={close}
      testIDPrefix={testIDPrefix}
    />
  )
  return { ask, close, dialog, open: !!request }
}
