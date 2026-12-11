import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

export interface QoderSelection { provider: 'qoder'; model: string; reasoningEffort?: string }
interface Model { id: string; name: string; reasoning?: { efforts: Array<{ id: string; name: string }>; defaultEffort?: string } }
export interface QoderCatalog { groups: Array<{ id: string; name: string; models: Model[] }>; variants: Map<string, string> }
const exec = promisify(execFile)

/** The catalog belongs to the running Host backend, like the Antigravity model directory. */
export function cachedQoderModels(load: () => Promise<QoderCatalog>): () => Promise<QoderCatalog> {
  let catalog: QoderCatalog | undefined
  let pending: Promise<QoderCatalog> | undefined
  return () => {
    if (catalog) return Promise.resolve(catalog)
    pending ??= load().then(value => { catalog = value; return value })
      .finally(() => { pending = undefined })
    return pending
  }
}

const EFFORTS = ['low', 'medium', 'high'] as const
const effortName = (effort: string) => effort[0]!.toUpperCase() + effort.slice(1)

function finalize(models: Map<string, Model>): QoderCatalog {
  const variants = new Map<string, string>()
  for (const model of models.values()) {
    // Qoder wire ids are the model codes themselves; effort is a separate --reasoning-effort flag.
    variants.set(`${model.id}/`, model.id)
    for (const effort of model.reasoning?.efforts ?? []) variants.set(`${model.id}/${effort.id}`, model.id)
  }
  return { groups: [{ id: 'qoder', name: 'Qoder', models: [...models.values()] }], variants }
}

function addModel(models: Map<string, Model>, id: string, name?: string, effort?: string): void {
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(id)) return
  const model = models.get(id) ?? { id, name: (name ?? id).trim() || id }
  if (name && name.trim()) model.name = name.trim()
  if (effort && (EFFORTS as readonly string[]).includes(effort)) {
    model.reasoning ??= { efforts: [] }
    if (!model.reasoning.efforts.some(item => item.id === effort)) model.reasoning.efforts.push({ id: effort, name: effortName(effort) })
  }
  models.set(id, model)
}

/** Fallback catalog so the picker is usable before `qodercli --list-models` succeeds (login required). */
export function defaultQoderCatalog(): QoderCatalog {
  const models = new Map<string, Model>()
  for (const [id, name] of [
    ['auto', 'Auto'], ['ultimate', 'Ultimate'], ['performance', 'Performance'],
    ['efficient', 'Efficient'], ['lite', 'Lite'], ['qmodel_38max', 'Qwen3.8-Max'], ['smodel', 'Sonus'],
  ] as const) addModel(models, id, name)
  return finalize(models)
}

/**
 * Parse `qodercli --list-models` output. The exact format is not yet confirmed against a
 * logged-in CLI, so accept JSON (array / {models} / {groups}), TSV (id\tname), and plain
 * "id  name" / bare-id lines. Anything unparseable falls back to the default catalog.
 */
export function parseQoderModels(output: string): QoderCatalog {
  const models = new Map<string, Model>()
  const text = output.trim()
  // 1) JSON shapes.
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as unknown
      const rows: unknown[] = Array.isArray(parsed) ? parsed
        : Array.isArray((parsed as { models?: unknown[] })?.models) ? (parsed as { models: unknown[] }).models
        : Array.isArray((parsed as { groups?: Array<{ models?: unknown[] }> })?.groups)
          ? (parsed as { groups: Array<{ models: unknown[] }> }).groups.flatMap(group => group.models ?? [])
          : []
      for (const row of rows) {
        if (typeof row === 'string') { addModel(models, row); continue }
        if (row && typeof row === 'object') {
          const record = row as Record<string, unknown>
          const id = typeof record.id === 'string' ? record.id : typeof record.model === 'string' ? record.model : typeof record.code === 'string' ? record.code : undefined
          if (!id) continue
          const name = typeof record.name === 'string' ? record.name : typeof record.displayName === 'string' ? record.displayName : undefined
          const effort = typeof record.reasoningEffort === 'string' ? record.reasoningEffort : typeof record.effort === 'string' ? record.effort : undefined
          addModel(models, id, name, effort)
        }
      }
    } catch { /* fall through to line parsing */ }
  }
  // 2) Line shapes: TSV "id\tname", "id  name", "id - name", or bare id.
  if (!models.size) {
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const tab = trimmed.match(/^([A-Za-z0-9_.:-]{1,128})\t(.{1,256})$/)
      if (tab) { addModel(models, tab[1]!, tab[2]); continue }
      const spaced = trimmed.match(/^([A-Za-z0-9_.:-]{1,128})(?:\s{2,}|\s+-\s+|\s*\|\s*)(.{1,256})$/)
      if (spaced) { addModel(models, spaced[1]!, spaced[2]); continue }
      const bare = trimmed.match(/^([A-Za-z0-9_.:-]{1,128})$/)
      if (bare) addModel(models, bare[1]!)
    }
  }
  if (!models.size) return defaultQoderCatalog()
  return finalize(models)
}

export async function readQoderModels(binary: string): Promise<QoderCatalog> {
  try {
    const result = await exec(binary, ['--list-models'], { timeout: 30_000, maxBuffer: 1024 * 1024, encoding: 'utf8' })
    return parseQoderModels(result.stdout)
  } catch {
    // Not logged in / CLI unavailable: keep the picker usable with the default catalog.
    return defaultQoderCatalog()
  }
}

export function qoderSelectionArgs(catalog: QoderCatalog, modelId: string, effort?: string): { selection: QoderSelection; args: string[] } {
  const model = catalog.groups[0]!.models.find(item => item.id === modelId)
  const chosenEffort = effort ?? model?.reasoning?.defaultEffort
  const wireId = catalog.variants.get(`${modelId}/${chosenEffort ?? ''}`) ?? modelId
  if (!model) throw new Error('The selected Qoder model is unavailable.')
  return { selection: { provider: 'qoder', model: modelId, ...(chosenEffort ? { reasoningEffort: chosenEffort } : {}) },
    args: ['-m', wireId, ...(chosenEffort ? ['--reasoning-effort', chosenEffort] : [])] }
}