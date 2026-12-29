import { act } from '@testing-library/react'
import { barOf, pressBar } from '../src/header'

/** What a mounted page put into Valley's header, and a press on one of its actions. */
export const action = (id: string, instanceId?: string) => barOf(instanceId).actions?.find(item => item.id === id)
export const actionIds = (instanceId?: string) => barOf(instanceId).actions?.map(item => item.id) ?? []
export const press = (id: string, instanceId?: string, anchor = { x: 0, y: 0 }) => act(async () => { await pressBar(instanceId, id, anchor) })
/** The icon as Valley gets it: `black` when it is drawn filled. */
export const fillOf = (id: string, instanceId?: string) => {
  const icon = action(id, instanceId)?.icon
  return decodeURIComponent(icon && 'src' in icon ? String(icon.src) : '').match(/<svg[^>]* fill="(\w+)"/)?.[1]
}
