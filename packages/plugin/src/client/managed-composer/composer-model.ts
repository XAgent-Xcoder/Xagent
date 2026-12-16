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

function groupsOf(state: Record<string, unknown>): Group[] {
  return Array.isArray(state.groups) ? state.groups as Group[] : []
}

type Menu = 'model' | 'effort'
const effortNames: Record<string, string> = { none: '关闭', minimal: '最低', low: '低', medium: '中', high: '高', xhigh: '超高', max: '最高' }

export function createModelPicker(React: ClientReact, options: ModelPickerOptions, chinese: boolean) {
  return function ModelPicker({ sessionId, agentId }: { sessionId: string; agentId?: string }): unknown {
    const directory = options.directory(sessionId)
    const [state, setState] = React.useState<Record<string, unknown>>(() => directory?.store.getSnapshot() ?? {})
    const picker = React.useRef<HTMLDivElement | null>(null)
    const [open, setOpen] = React.useState<Menu | null>(null)
    React.useEffect(() => {
      setOpen(null)
      if (directory === undefined) return
      setState(directory.store.getSnapshot())
      return directory.store.subscribe(() => setState(directory.store.getSnapshot()))
    }, [sessionId, directory])
    React.useEffect(() => {
      if (!open || typeof document === 'undefined') return
      const outside = (event: Event) => { if (!picker.current?.contains(event.target as Node)) setOpen(null) }
      const escape = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return
        setOpen(null)
        picker.current?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')?.focus()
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

    const groups = groupsOf(state)
    const group = groups.find(item => item.id === current?.provider) ?? groups[0]
    const active = group?.models.find(item => item.id === current?.model)
    const efforts = active?.reasoning?.efforts ?? []
    const effortName = (item: { id: string; name: string }) => chinese ? effortNames[item.id] ?? item.name : item.name
    const effort = efforts.find(item => item.id === (current?.reasoningEffort ?? active?.reasoning?.defaultEffort))
    const effortTitle = chinese ? '思考强度' : 'Reasoning effort'
    const modelTitle = chinese ? '选择模型' : 'Choose model'
    const showEffort = efforts.length > 0 || (agentId ?? current?.provider ?? group?.id) === 'codex'
    const trigger = (kind: Menu, title: string, label: string) => React.createElement('button', {
      type: 'button', className: 'xcodexManagedComposerModelButton', 'data-kind': kind,
      'data-testid': kind === 'model' ? 'managed-composer-model' : 'managed-composer-reasoning',
      'aria-haspopup': 'menu', 'aria-expanded': open === kind, title,
      disabled: state.status === 'selecting',
      onClick: () => {
        setOpen(open === kind ? null : kind)
        if (open !== kind && !loading && !groups.length) void (options.load?.(sessionId) ?? directory.load()).catch(() => undefined)
      },
    }, label)
    const choose = (provider: string, model: Model, preferred?: string) => {
      const reasoning = model.reasoning
      const value = reasoning?.efforts.find(item => item.id === preferred)
        ?? reasoning?.efforts.find(item => item.id === reasoning.defaultEffort)
        ?? reasoning?.efforts[0]
      setOpen(null)
      void directory.select({ provider, model: model.id, ...(value ? { reasoningEffort: value.id } : {}) }).catch(() => undefined)
    }
    const rows = open === 'effort' && active && group ? efforts.map(item =>
      React.createElement('button', {
        key: item.id, type: 'button', role: 'menuitem', 'data-testid': 'managed-composer-effort',
        'aria-pressed': effort?.id === item.id, onClick: () => choose(group.id, active, item.id),
      }, effortName(item)))
      : open === 'model' ? groups.flatMap(provider => provider.models.map(model =>
        React.createElement('button', {
          key: provider.id + ':' + model.id, type: 'button', role: 'menuitem', 'data-model': model.id,
          'aria-pressed': current?.provider === provider.id && current.model === model.id,
          onClick: () => choose(provider.id, model, current?.reasoningEffort),
        }, model.name))) : []
    const empty = open === 'model' ? (chinese ? '暂无可用模型' : 'No available models')
      : !active ? (chinese ? '请先选择模型' : 'Choose a model first')
      : (chinese ? '当前模型不支持调整思考强度' : 'This model has no adjustable effort')
    return React.createElement('div', { className: 'xcodexManagedComposerModel', ref: picker },
      showEffort ? trigger('effort', effortTitle, effort ? effortTitle + ' · ' + effortName(effort) : effortTitle) : null,
      trigger('model', modelTitle, active?.name ?? current?.model ?? modelTitle),
      open ? React.createElement('div', { className: 'xcodexManagedComposerModelMenu', role: 'menu', 'data-kind': open },
        React.createElement('strong', null, open === 'model' ? modelTitle : effortTitle),
        error ? React.createElement('p', { className: 'xaError', role: 'alert' }, error) : null,
        !error && !rows.length ? React.createElement('div', { role: 'status' },
          loading ? (chinese ? '正在加载…' : 'Loading…') : empty) : null,
        ...rows) : null,
      !open && error ? React.createElement('span', { className: 'xaError', role: 'alert' }, error) : null)
  }
}
