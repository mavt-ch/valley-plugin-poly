import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { createSkeletons } from '../skeleton'

export let React!: typeof import('react')
export let api!: ValleyPluginApi

let shapes: ReturnType<typeof createSkeletons> | null = null
/** The loading skeletons, for the TSX surfaces. */
export const skeletons = () => (shapes ??= createSkeletons(React))

export function initRuntime(value: ValleyPluginApi): void {
  api = value
  React = value.React
  shapes = null
}
