import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const current = JSON.parse(read('package.json')).version
const next = process.argv[2]
if (process.argv.length !== 3 || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-xagent\.[1-9]\d*)?$/.test(next ?? '')) {
  throw new Error('Usage: node scripts/set-plugin-version.mjs <X.Y.Z or X.Y.Z-xagent.N>')
}
const edits = new Map()
for (const path of ['package.json', 'dsh-plugin.json', 'packages/plugin/package.json', 'packages/plugin/dsh-plugin.json']) {
  const source = read(path)
  const manifest = JSON.parse(source)
  if (manifest.version !== current) throw new Error('Version mismatch in ' + path)
  manifest.version = next
  edits.set(path, JSON.stringify(manifest, null, 2) + '\n')
}
const code = 'packages/plugin/src/version.ts'
const declaration = "export const PLUGIN_VERSION = '" + current + "'"
if (!read(code).includes(declaration)) throw new Error('Version mismatch in ' + code)
edits.set(code, read(code).replace(declaration, "export const PLUGIN_VERSION = '" + next + "'"))
for (const path of [
  'README.md', 'README.zh.md', 'README.ja.md', 'README.en.md', 'packages/plugin/README.md',
  ...['zh', 'ja', 'en'].map(language => 'packages/plugin/locale/README.' + language + '.md'),
]) {
  edits.set(path, read(path).replaceAll(current, next))
}
for (const [path, content] of edits) {
  if (read(path) !== content) writeFileSync(fileURLToPath(new URL(path, root)), content)
}
console.log('Prepared plugin version ' + next + '. Rebuild the tracked bundles before tagging.')
