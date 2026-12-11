import { execFile } from 'node:child_process'
import { basename, dirname, join } from 'node:path'
import { promisify } from 'node:util'
import type { WorktreeRef } from './types.js'

const execFileAsync = promisify(execFile)

/** Injectable git boundary so the manager is testable without a real repo. */
export type GitExecutor = (args: string[], cwd?: string) => Promise<string>

export const defaultGitExecutor: GitExecutor = async (args, cwd) => {
  const { stdout } = await execFileAsync('git', args, { cwd, maxBuffer: 16 * 1024 * 1024 })
  return stdout
}

/** Run/task ids become branch names and path segments; reject anything that
 *  could traverse paths or inject git/shell syntax. First char must be alnum. */
const SLUG = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/
function assertSlug(value: string, label: string): void {
  if (!SLUG.test(value)) throw new Error(`Invalid ${label}: ${JSON.stringify(value)}`)
}

export interface WorktreeListEntry {
  path: string
  branch?: string
  head?: string
}

/**
 * Parallel git worktrees, one per task, on branches `xagent/<runId>/<taskId>`.
 * Worktrees live in a sibling `.xagent-worktrees/<repo>` root so the main working
 * tree stays clean. Removal is explicit; a failed remove never silently leaks.
 */
export class WorktreeManager {
  constructor(private readonly git: GitExecutor = defaultGitExecutor) {}

  root(repoPath: string): string {
    return join(dirname(repoPath), '.xagent-worktrees', basename(repoPath))
  }

  branchFor(runId: string, taskId: string): string {
    assertSlug(runId, 'runId')
    assertSlug(taskId, 'taskId')
    return `xagent/${runId}/${taskId}`
  }

  pathFor(repoPath: string, runId: string, taskId: string): string {
    assertSlug(runId, 'runId')
    assertSlug(taskId, 'taskId')
    return join(this.root(repoPath), runId, taskId)
  }

  async create(runId: string, taskId: string, repoPath: string, baseRef = 'HEAD'): Promise<WorktreeRef> {
    const branch = this.branchFor(runId, taskId)
    const path = this.pathFor(repoPath, runId, taskId)
    await this.git(['worktree', 'add', '-b', branch, path, baseRef], repoPath)
    return { path, branch }
  }

  async list(repoPath: string): Promise<WorktreeListEntry[]> {
    const stdout = await this.git(['worktree', 'list', '--porcelain'], repoPath)
    const entries: WorktreeListEntry[] = []
    let current: WorktreeListEntry | undefined
    for (const line of stdout.split('\n')) {
      if (line.startsWith('worktree ')) {
        current = { path: line.slice('worktree '.length) }
        entries.push(current)
      } else if (current && line.startsWith('HEAD ')) {
        current.head = line.slice('HEAD '.length)
      } else if (current && line.startsWith('branch ')) {
        current.branch = line.slice('branch '.length).replace(/^refs\/heads\//, '')
      }
    }
    return entries
  }

  async remove(repoPath: string, ref: WorktreeRef, options: { force?: boolean } = {}): Promise<void> {
    const args = ['worktree', 'remove']
    if (options.force) args.push('--force')
    args.push(ref.path)
    await this.git(args, repoPath)
    // Delete the task branch only after the worktree is gone.
    await this.git(['branch', '-D', ref.branch], repoPath)
  }

  /** Remove every worktree belonging to a run (matched by branch prefix). */
  async cleanupRun(runId: string, repoPath: string, options: { force?: boolean } = {}): Promise<number> {
    assertSlug(runId, 'runId')
    const prefix = `xagent/${runId}/`
    const entries = await this.list(repoPath)
    let removed = 0
    for (const entry of entries) {
      if (entry.branch?.startsWith(prefix)) {
        await this.remove(repoPath, { path: entry.path, branch: entry.branch }, options)
        removed++
      }
    }
    await this.git(['worktree', 'prune'], repoPath)
    return removed
  }
}
