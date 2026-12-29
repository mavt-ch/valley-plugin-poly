import { MENU_INSTANCE } from './model'

/**
 * A tab without an instance shows any Poly page: Valley opens a saved bookmark in such a tab and hands it the page in the
 * bookmark's state. Until then it is the menu plan.
 */
export type PageProps = { instanceId?: string; page: string }
let root: string = MENU_INSTANCE
const listeners = new Set<() => void>()

/** The page a tab shows. */
export const pageOf = (instanceId: string | undefined): string => instanceId ?? root
export function showRoot(page: string): void {
  if (page === root) return
  root = page
  for (const listener of [...listeners]) listener()
}
export function subscribeRoot(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
