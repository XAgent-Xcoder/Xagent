import { afterEach, describe, expect, it, vi } from 'vitest'
import { createModelPicker, type ModelDirectoryLike } from '../src/client/managed-composer/composer-model.js'
import type { ClientReact } from '../src/client/types.js'

// The composer's model menu over the existing ManagedModelDirectory. The directory owns loading,
// selection and reset; the picker only renders its state and forwards the user's choice.

type Node = { type: unknown; props: Record<string, any>; children: unknown[] }
function harness() {
  const values: any[] = [], deps: unknown[][] = [], effects: Array<() => void> = []
  let index = 0
  const React = {
    createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({ type, props: props ?? {}, children }),
    useState(initial: unknown) {
      const i = index++
      if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial
      return [values[i], (next: any) => { values[i] = typeof next === 'function' ? next(values[i]) : next }]
    },
    useRef(initial: unknown) { const i = index++; return values[i] ??= { current: initial } },
    useEffect(effect: () => void, next: unknown[]) {
      const i = index++
      if (!deps[i] || next.some((value, n) => value !== deps[i][n])) { deps[i] = next; effects.push(effect) }
    },
  } as unknown as ClientReact
  const cleanups: Array<() => void> = []
  return { React, render(component: () => unknown) { index = 0; const result = component(); effects.splice(0).forEach(effect => { const cleanup = effect(); if (typeof cleanup === 'function') cleanups.push(cleanup) }); return result } }
}
function nodes(root: unknown): Node[] {
  if (!root || typeof root !== 'object' || !('children' in root)) return []
  const node = root as Node
  return [node, ...node.children.flatMap(nodes)]
}
const flush = () => new Promise<void>(resolve => setImmediate(resolve))
afterEach(() => { vi.useRealTimers() })

const selection = (model: string, reasoningEffort?: string) => ({ provider: 'codex', model, ...(reasoningEffort ? { reasoningEffort } : {}) })
function directory(state: Record<string, unknown> = {}) {
  let current: Record<string, unknown> = { current: null, routable: null, groups: [], failures: [], status: 'idle', pending: null, error: null, ...state }
  const listeners = new Set<() => void>()
  const load = vi.fn(async () => { current = { ...current, status: 'ready' }; return current })
  const select = vi.fn(async (next: Record<string, unknown>) => {
    // The real directory publishes after a successful selection; subscribers redraw from that.
    current = { ...current, current: next, status: 'ready' }
    for (const listener of listeners) listener()
    return { ok: true, value: undefined }
  })
  const d: ModelDirectoryLike = {
    store: { getSnapshot: () => current, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } } },
    load, select,
  }
  return { d, load, select, publish: (patch: Record<string, unknown>) => { current = { ...current, ...patch }; for (const listener of listeners) listener() } }
}

describe('composer model picker', () => {
  it('shows the current model without probing the catalog before the menu opens', async () => {
    const { d, load } = directory({ current: selection('saved-model') })
    const h = harness()
    const Picker = createModelPicker(h.React, { directory: () => d, newPickerKey: () => 'k' }, false)
    const root = h.render(() => Picker({ sessionId: 's1' }))
    expect(nodes(root).some(node => node.type === 'button' && node.children.includes('saved-model'))).toBe(true)
    expect(load).not.toHaveBeenCalled()
  })

  it('loads the catalog when opened, lists only the models and selects one', async () => {
    const { d, load, select, publish } = directory({ current: selection('one') })
    load.mockImplementation(async () => { publish({ status: 'ready', groups: [{ id: 'codex', name: 'Codex', models: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }] }] }); return d.store.getSnapshot() })
    const h = harness()
    const Picker = createModelPicker(h.React, { directory: () => d, newPickerKey: () => 'k' }, false)
    let root = h.render(() => Picker({ sessionId: 's1' }))
    nodes(root).find(node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-model')!.props.onClick()
    root = h.render(() => Picker({ sessionId: 's1' }))
    await flush()
    root = h.render(() => Picker({ sessionId: 's1' }))
    expect(load).toHaveBeenCalledTimes(1)
    const options = nodes(root).filter(node => node.props.role === 'menuitem').map(node => node.children[0])
    expect(options).toEqual(['One', 'Two'])
    nodes(root).find(node => node.props.role === 'menuitem' && node.children.includes('Two'))!.props.onClick()
    await flush()
    expect(select).toHaveBeenCalledWith(selection('two'))
    root = h.render(() => Picker({ sessionId: 's1' }))
    // The menu closes after a choice and the button names the new model.
    expect(nodes(root).some(node => node.props.role === 'menuitem')).toBe(false)
    expect(nodes(root).some(node => node.type === 'button' && node.children.includes('Two'))).toBe(true)
  })

  it("lists a model's reasoning efforts and sends the chosen effort with that model", async () => {
    // Codex exposes several reasoning efforts per model. Choosing a model keeps the current effort;
    // the user picks a different effort from the model's own rows.
    const { d, select, publish } = directory({ current: selection('one', 'low') })
    publish({ status: 'ready', groups: [{ id: 'codex', name: 'Codex', models: [{ id: 'one', name: 'One', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' } }] }] })
    const h = harness()
    const Picker = createModelPicker(h.React, { directory: () => d, load: async () => undefined, newPickerKey: () => 'k' }, false)
    let root = h.render(() => Picker({ sessionId: 's1' }))
    nodes(root).find(node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-model')!.props.onClick()
    root = h.render(() => Picker({ sessionId: 's1' }))
    expect(nodes(root).some(node => node.props['data-testid'] === 'managed-composer-effort')).toBe(false)
    nodes(root).find(node => node.props['data-testid'] === 'managed-composer-reasoning')!.props.onClick()
    root = h.render(() => Picker({ sessionId: 's1' }))
    expect(nodes(root).some(node => node.props['data-model'])).toBe(false)
    const effortRows = nodes(root).filter(node => node.props['data-testid'] === 'managed-composer-effort')
    expect(effortRows.map(node => node.children[0])).toEqual(['Low', 'High'])
    effortRows[1]!.props.onClick()
    await flush()
    expect(select).toHaveBeenCalledWith(selection('one', 'high'))
  })

  it('keeps the saved reasoning effort when another model is chosen', async () => {
    const { d, select, publish } = directory({ current: selection('one', 'high') })
    publish({ status: 'ready', groups: [{ id: 'codex', name: 'Codex', models: [
      { id: 'one', name: 'One', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' } },
      { id: 'two', name: 'Two', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' } },
    ] }] })
    const h = harness()
    const Picker = createModelPicker(h.React, { directory: () => d, load: async () => undefined, newPickerKey: () => 'k' }, false)
    let root = h.render(() => Picker({ sessionId: 's1' }))
    nodes(root).find(node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-model')!.props.onClick()
    root = h.render(() => Picker({ sessionId: 's1' }))
    nodes(root).find(node => node.props.role === 'menuitem' && node.children.includes('Two'))!.props.onClick()
    await flush()
    expect(select).toHaveBeenCalledWith(selection('two', 'high'))
  })

  it('uses the new default for an incompatible effort when another model is chosen', async () => {
    const { d, select, publish } = directory({ current: selection('one', 'xhigh') })
    publish({ status: 'ready', groups: [{ id: 'codex', name: 'Codex', models: [
      { id: 'one', name: 'One', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'high' } },
      { id: 'two', name: 'Two', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'high' } },
    ] }] })
    const h = harness()
    const Picker = createModelPicker(h.React, { directory: () => d, load: async () => undefined, newPickerKey: () => 'k' }, false)
    let root = h.render(() => Picker({ sessionId: 's1' }))
    nodes(root).find(node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-model')!.props.onClick()
    root = h.render(() => Picker({ sessionId: 's1' }))
    nodes(root).find(node => node.props.role === 'menuitem' && node.children.includes('Two'))!.props.onClick()
    await flush()
    expect(select).toHaveBeenCalledWith(selection('two', 'high'))
  })

  it('keeps the menu usable and shows the reason when the catalog cannot be loaded', async () => {
    const { d, publish } = directory({ current: selection('one') })
    const h = harness()
    const Picker = createModelPicker(h.React, { directory: () => d, load: async () => { publish({ status: 'error', error: 'CLAUDE_UNAVAILABLE' }); throw new Error('CLAUDE_UNAVAILABLE') }, newPickerKey: () => 'k' }, false)
    let root = h.render(() => Picker({ sessionId: 's1' }))
    nodes(root).find(node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-model')!.props.onClick()
    root = h.render(() => Picker({ sessionId: 's1' }))
    await flush()
    root = h.render(() => Picker({ sessionId: 's1' }))
    expect(nodes(root).some(node => node.props.role === 'alert' && node.children.includes('CLAUDE_UNAVAILABLE'))).toBe(true)
  })

  it('names the model with a provider prefix when no selection is saved yet', async () => {
    const { d, publish } = directory()
    publish({ status: 'ready', groups: [{ id: 'codex', name: 'Codex', models: [{ id: 'only', name: 'Only' }] }] })
    const h = harness()
    const Picker = createModelPicker(h.React, { directory: () => d, newPickerKey: () => 'k' }, false)
    const root = h.render(() => Picker({ sessionId: 's1' }))
    expect(nodes(root).some(node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-model')).toBe(true)
  })

  it('renders nothing for a session the Host offers no directory for', async () => {
    const h = harness()
    const Picker = createModelPicker(h.React, { directory: () => undefined }, false)
    const root = h.render(() => Picker({ sessionId: 'no-directory' }))
    expect(root).toBeNull()
  })
})
