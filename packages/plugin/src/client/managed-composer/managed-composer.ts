import type { ClientReact } from '../types.js'
import { createComposerBody, type ManagedComposerDependencies, type ManagedComposerMatch } from './composer-body.js'

export type { ManagedComposerMatch, ManagedComposerDependencies } from './composer-body.js'

/**
 * Plugin-owned composer for managed sessions. The text body (draft, send,
 * stop, queue notice, failure copy) lives in `composer-body.ts`; images, model
 * selection and the approval/question entries arrive in TASK-015/016.
 *
 * Without `dependencies` it degrades to the TASK-013 placeholder so existing
 * slot wiring stays verifiable before the Host calls are wired in.
 */
export function createManagedComposer(
  React: ClientReact,
  chinese: boolean,
  dependencies?: ManagedComposerDependencies,
) {
  if (dependencies) return createComposerBody(React, chinese, dependencies)
  return function ManagedComposer(props: { matched?: ManagedComposerMatch } & { sessionId?: string }): unknown {
    const sessionId = props.sessionId ?? props.matched?.sessionId ?? ''
    return React.createElement('div', {
      className: 'xcodexManagedComposer',
      'data-testid': 'managed-composer',
      'data-session-id': sessionId,
    }, chinese ? '托管会话输入框' : 'Managed session composer')
  }
}
