import { createManagedComposer, type ManagedComposerDependencies, type ManagedComposerMatch } from './managed-composer.js'
import type { ClientReact } from '../types.js'

/** The slice of the chain owner DSH hands to each `conversation.composer` selector. */
export interface ComposerOwner {
  sessionId?: unknown
  session?: unknown
  pendingInteraction?: unknown
}

/**
 * Pure routing decision for the `conversation.composer` chain slot. The first
 * entry whose selector returns non-null takes over the composer; `null` lets
 * the next entry try and, when every entry declines, DSH renders its own
 * composer. Native sessions never match, so they never reach plugin code.
 */
export function managedComposerSelector(owner: ComposerOwner, isManaged: (sessionId: string) => boolean): ManagedComposerMatch | null {
  const sessionId = owner?.sessionId
  if (typeof sessionId !== 'string' || sessionId === '') return null
  return isManaged(sessionId) ? { sessionId } : null
}

export interface ManagedComposerSlots {
  inject(name: string, factory: () => unknown): void
  register(options: Record<string, unknown>, component: unknown): unknown
}

export interface ManagedComposerOptions {
  /** Decides whether a DSH session id belongs to a session this plugin created. */
  isManaged(sessionId: string): boolean
  chinese?: boolean
  /**
   * Managed-agent calls backing the composer's send, stop and running state.
   * When omitted the composer stays the TASK-013 placeholder.
   */
  dependencies?: ManagedComposerDependencies
}

/**
 * The chain elects the lowest priority first. DSH's own composer takeovers use -10 (subagent
 * read-only), -1 (application approval), 0 (questions) and 1 (tool approval). This entry sits
 * after all of them, so a pending approval or question in a managed session keeps DSH's panel
 * and the plugin composer only appears when nothing else needs the composer.
 */
export const MANAGED_COMPOSER_PRIORITY = 10

/**
 * Register the plugin composer on DSH's `conversation.composer` chain. The
 * selector declines every session `isManaged` rejects, so native sessions keep
 * the DSH composer untouched. Returns the registration's disposer; after it
 * runs, the chain no longer lists this entry and managed sessions fall back to
 * the DSH composer as well.
 */
export function installManagedComposer(
  React: ClientReact,
  ctx: { slots: ManagedComposerSlots },
  options: ManagedComposerOptions,
): () => void {
  const ManagedComposer = createManagedComposer(React, options.chinese === true, options.dependencies)
  // `slots.inject` may run its factory synchronously or once the slot's scope
  // becomes ready, so the disposer must work in both orders.
  let disposed = false
  let unregister: (() => void) | undefined
  const register = (): unknown => {
    const dispose = ctx.slots.register({
      name: 'conversation.composer',
      priority: MANAGED_COMPOSER_PRIORITY,
      select: (owner: ComposerOwner): ManagedComposerMatch | null => managedComposerSelector(owner, options.isManaged),
    }, ManagedComposer) as (() => void) | undefined
    if (disposed) { dispose?.(); return () => {} }
    unregister = dispose
    return dispose
  }
  ctx.slots.inject('conversation.composer', register)
  return () => {
    disposed = true
    unregister?.()
    unregister = undefined
  }
}
