import type { ClientReact } from '../types.js'

/** The subset of `ManagedModelDirectory` the picker reads and calls. `client/managed-model-directory.ts`
 *  already loads the catalog, filters it to the session's provider, selects and resets on reconnect. */
export interface ModelDirectoryLike {
  store: { getSnapshot(): Record<string, unknown>; subscribe(listener: () => void): () => void }
  load(): Promise<unknown>
  select(selection: { provider: string; model: string; reasoningEffort?: string }): Promise<unknown>
}

export interface ModelPickerOptions {
  /** The directory for one session, created and owned by the caller. Undefined when the session has none;
   *  the picker then renders nothing. */
  directory(sessionId: string): ModelDirectoryLike | undefined
  /** Loads the catalog when the menu first opens; defaults to `directory.load`. */
  load?(sessionId: string): Promise<unknown>
  /** Changes with each session so the picker starts closed and unloaded for a new one. */
  newPickerKey?(): string
}

type Model = { id: string; name: string; reasoning?: { efforts: Array<{ id: string; name: string }>; defaultEffort?: string } }
type Group = { id: string; name: string; models: Model[] }
type Selection = { provider: string; model: string; reasoningEffort?: string }

const record = (value: unknown): Record<string, unknown> => typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}

function groupsOf(state: Record<string, unknown>): Group[] {
  return Array.isArray(state.groups) ? state.groups as Group[] : []
}

function modelNamed(state: Record<string, unknown>, id: string): Model | undefined {
  for (const group of groupsOf(state)) for (const model of group.models) if (model.id === id) return model
  return undefined
}

/** The label on the closed button: the saved model, or the session's first offered model before a choice. */
function currentLabel(state: Record<string, unknown>, chinese: boolean): string {
  const current = state.current as Selection | null | undefined
  if (current && typeof current.model === 'string') return current.model
  const first = groupsOf(state)[0]?.models[0]
  return first?.name ?? (chinese ? '选择模型' : 'Choose model')
}

/**
 * The composer's model menu. It only renders the directory's state: the directory owns loading,
 * filtering to this session's provider, selection and reset, so this never caches or re-fetches.
 */
export function createModelPicker(React: ClientReact, options: ModelPickerOptions, chinese: boolean) {
  return function ModelPicker({ sessionId }: { sessionId: string }): unknown {
    const directory = options.directory(sessionId)
    const [state, setState] = React.useState<Record<string, unknown>>(() => directory?.store.getSnapshot() ?? {})
    const picker = React.useRef<HTMLDivElement | null>(null)
    const [open, setOpen] = React.useState(false)
    React.useEffect(() => {
      setOpen(false)
      if (directory === undefined) return
      setState(directory.store.getSnapshot())
      return directory.store.subscribe(() => setState(directory.store.getSnapshot()))
    }, [sessionId, directory])
    React.useEffect(() => {
      if (!open || typeof document === 'undefined') return
      const outside = (event: Event) => { if (!picker.current?.contains(event.target as Node)) setOpen(false) }
      const escape = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return
        setOpen(false)
        picker.current?.querySelector('button')?.focus()
      }
      document.addEventListener('pointerdown', outside)
      document.addEventListener('focusin', outside)
      document.addEventListener('keydown', escape)
      return () => {
        document.removeEventListener('pointerdown', outside)
        document.removeEventListener('focusin', outside)
        document.removeEventListener('keydown', escape)
      }
    }, [open])
    // No directory for this session: the Host offers no model choice here, so no menu is drawn.
    if (directory === undefined) return null
    const loading = state.status === 'loading' || state.status === 'selecting'
    const error = typeof state.error === 'string' ? state.error : ''
    const current = state.current as Selection | null | undefined

    const openMenu = () => {
      const next = !open
      setOpen(next)
      // The catalog is read only when the user asks for it; a closed picker costs no request.
      if (next && groupsOf(state).length === 0) void (options.load?.(sessionId) ?? directory.load()).catch(() => undefined)
    }
    const choose = (model: Model) => {
      // A model with reasoning efforts needs an effort; use the saved one or the default.
      const effort = model.reasoning === undefined ? undefined
        : model.reasoning.efforts.some(effort => effort.id === current?.reasoningEffort) ? current!.reasoningEffort
        : model.reasoning.defaultEffort ?? model.reasoning.efforts[0]?.id
      const group = groupsOf(state).find(candidate => candidate.models.includes(model))
      setOpen(false)
      void directory.select({ provider: group?.id ?? current?.provider ?? '', model: model.id, ...(effort ? { reasoningEffort: effort } : {}) }).catch(() => undefined)
    }

    const rows: unknown[] = []
    for (const group of groupsOf(state)) {
      for (const model of group.models) {
        const selected = current?.model === model.id
        rows.push(React.createElement('button', {
          key: `${group.id}:${model.id}`,
          type: 'button',
          role: 'menuitem',
          className: 'xcodexManagedComposerModelOption',
          'data-model': model.id,
          'aria-pressed': selected,
          onClick: () => choose(model),
        }, model.name))
        // Only the model in use lists its efforts; an effort belongs to a model, not to the session.
        if (selected && model.reasoning && model.reasoning.efforts.length > 0) {
          for (const effort of model.reasoning.efforts) {
            rows.push(React.createElement('button', {
              key: `${group.id}:${model.id}:${effort.id}`,
              type: 'button',
              role: 'menuitem',
              className: 'xcodexManagedComposerEffortOption',
              'data-testid': 'managed-composer-effort',
              'aria-pressed': current.reasoningEffort === effort.id,
              onClick: () => {
                setOpen(false)
                void directory.select({ provider: group.id, model: model.id, reasoningEffort: effort.id }).catch(() => undefined)
              },
            }, effort.name))
          }
        }
      }
    }

    return React.createElement('div', { className: 'xcodexManagedComposerModel', ref: picker },
      React.createElement('button', {
        type: 'button',
        className: 'xcodexManagedComposerModelButton',
        'data-testid': 'managed-composer-model',
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        disabled: loading,
        title: chinese ? '切换模型' : 'Change model',
        onClick: openMenu,
      }, currentLabel(state, chinese)),
      open ? React.createElement('div', { role: 'menu', className: 'xcodexManagedComposerModelMenu' },
        loading ? React.createElement('div', { role: 'status' }, chinese ? '正在加载模型…' : 'Loading models…') : null,
        ...rows) : null,
      error ? React.createElement('p', { className: 'xaError', role: 'alert' }, error) : null)
  }
}