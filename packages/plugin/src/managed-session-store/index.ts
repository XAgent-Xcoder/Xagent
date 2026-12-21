import { createHash, randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { z } from 'zod';

/** Scope MUST come from the authenticated host, never directly from an RPC body. */
export interface ManagedSessionScope { ownerId: string; hostId: string; workspaceId: string }
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export interface ManagedSession extends ManagedSessionScope {
  id: string; agentId: string; providerId: string; providerSessionId: string | null;
  workspacePath: string; title: string; createdAt: number; updatedAt: number;
  archived?: boolean;
}
export interface ManagedEvent { sequence: number; eventId: string; type: string; payload: JsonValue; createdAt: number }
export interface OperationReceipt {
  operationId: string; kind: string; fingerprint: string;
  status: 'pending' | 'unknown' | 'completed' | 'failed'; result?: JsonValue;
}
interface Row { session: ManagedSession; events: ManagedEvent[]; operations: OperationReceipt[]; createOperationId: string; createFingerprint: string }
interface State { version: 1; rows: Row[] }
const identifier = z.string().min(1).max(512);
const jsonValue: z.ZodType<JsonValue> = z.lazy(() => z.union([z.null(), z.boolean(), z.number().finite(), z.string(), z.array(jsonValue), z.record(z.string(), jsonValue)]));
const schema = z.object({ version: z.literal(1), rows: z.array(z.object({
  session: z.object({ id: identifier, ownerId: identifier, hostId: identifier, workspaceId: identifier,
    agentId: identifier, providerId: identifier, providerSessionId: identifier.nullable(), workspacePath: identifier,
    title: z.string().max(1024), createdAt: z.number().finite(), updatedAt: z.number().finite() }).strict(),
  events: z.array(z.object({ sequence: z.number().int().positive(), eventId: identifier, type: identifier, payload: jsonValue, createdAt: z.number().finite() }).strict()),
  operations: z.array(z.object({ operationId: identifier, kind: identifier, fingerprint: identifier,
    status: z.enum(['pending', 'unknown', 'completed', 'failed']), result: jsonValue.optional() }).strict()),
  createOperationId: identifier, createFingerprint: identifier,
}).strict()) }).strict();
const MAX_PAYLOAD = 1024 * 1024;
const MAX_STATE = 64 * 1024 * 1024;
function canonical(value: JsonValue): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k]!)}`).join(',')}}`;
  return JSON.stringify(value);
}
function fingerprint(value: unknown): string {
  const encoded = JSON.stringify(value);
  if (encoded === undefined || Buffer.byteLength(encoded) > MAX_PAYLOAD) throw new Error('MANAGED_PAYLOAD_TOO_LARGE');
  // Validate exact JSON rather than silently allowing undefined, Date, functions or non-finite numbers.
  const parsed = jsonValue.parse(value);
  return createHash('sha256').update(canonical(parsed)).digest('hex');
}
function scopeMatches(a: ManagedSessionScope, b: ManagedSessionScope): boolean {
  return a.ownerId === b.ownerId && a.hostId === b.hostId && a.workspaceId === b.workspaceId;
}
function validateScope(scope: ManagedSessionScope): void {
  identifier.parse(scope.ownerId); identifier.parse(scope.hostId); identifier.parse(scope.workspaceId);
}
function plainFile(path: string): void {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.nlink !== 1) throw new Error('MANAGED_UNSAFE_FILE');
}

/** Single-process writer, local filesystem only. Events are logically append-only.
 * Each mutation commits the entire bounded snapshot through fsync + atomic rename.
 * Failure poisons this instance: callers must reopen and reconcile, never repeat effects.
 * No credential/environment values belong in metadata or event payloads.
 */
export class ManagedSessionStore {
  private state: State = { version: 1, rows: [] };
  private readonly rowsById = new Map<string, Row>();
  private readonly rowRevisions = new Map<string, number>();
  private readonly rowJson = new WeakMap<Row, string>();
  private nextRevision = 1;
  private closed = false;
  private poisoned = false;
  private readonly listeners = new Set<(session: ManagedSession, event: ManagedEvent) => void>();
  private readonly file: string;
  private readonly lock: string;
  private readonly lockToken = randomUUID();

  static open(directory: string): ManagedSessionStore { return new ManagedSessionStore(directory); }
  private constructor(private readonly directory: string) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (!lstatSync(directory).isDirectory() || lstatSync(directory).isSymbolicLink()) throw new Error('MANAGED_UNSAFE_DIRECTORY');
    this.file = join(directory, 'sessions.json'); this.lock = join(directory, `writer-${process.pid}-${this.lockToken}.lock`);
    // Publish an immutable unique holder before scanning. An overlapping opener
    // either sees us or was already published and will be seen by us. Dead holders
    // can be removed safely because their names are never reused (no unlink race).
    const fd = openSync(this.lock, 'wx', 0o600);
    try { writeFileSync(fd, JSON.stringify({ pid: process.pid, token: this.lockToken })); fsyncSync(fd); }
    finally { closeSync(fd); }
    try {
      for (const name of readdirSync(directory)) {
        if (!name.startsWith('writer-') || !name.endsWith('.lock') || join(directory, name) === this.lock) continue;
        const match = /^writer-(\d+)-[0-9a-f-]{36}\.lock$/.exec(name);
        if (!match) throw new Error('MANAGED_WRITER_LOCK_INVALID');
        const pid = Number(match[1]);
        let exited = false;
        try { process.kill(pid, 0); }
        catch (error) { if ((error as NodeJS.ErrnoException).code === 'ESRCH') exited = true; }
        if (!exited) throw new Error('MANAGED_WRITER_BUSY');
        try { unlinkSync(join(directory, name)); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      }
      if (existsSync(this.file)) {
        plainFile(this.file);
        if (lstatSync(this.file).size > MAX_STATE) throw new Error('MANAGED_STORE_TOO_LARGE');
        this.state = schema.parse(JSON.parse(readFileSync(this.file, 'utf8')));
        const ids = new Set<string>();
        const createIds = new Set<string>();
        for (const row of this.state.rows) {
          const createId = JSON.stringify([row.session.ownerId, row.session.hostId, row.session.workspaceId, row.createOperationId]);
          if (createIds.has(createId) || ids.has(row.session.id) || row.events.some((event, i) => event.sequence !== i + 1) ||
            new Set(row.events.map(e => e.eventId)).size !== row.events.length ||
            new Set(row.operations.map(o => o.operationId)).size !== row.operations.length) throw new Error('MANAGED_STORE_CORRUPT');
          ids.add(row.session.id); createIds.add(createId);
          for (const operation of row.operations) if (operation.status === 'pending') operation.status = 'unknown';
        }
        this.persist(this.state);
      }
    } catch (error) { this.releaseLock(); throw error; }
  }
  close(): void { if (!this.closed) { this.closed = true; this.listeners.clear(); this.releaseLock(); } }
  private releaseLock(): void {
    if (existsSync(this.lock) && JSON.parse(readFileSync(this.lock, 'utf8')).token === this.lockToken) unlinkSync(this.lock);
  }
  private assertOpen(): void { if (this.closed || this.poisoned) throw new Error('MANAGED_STORE_UNAVAILABLE'); }
  private serialize(next: State): string {
    const parts = next.rows.map(row => {
      let cached = this.rowJson.get(row);
      if (cached === undefined) {
        cached = JSON.stringify(row);
        this.rowJson.set(row, cached);
      }
      return cached;
    });
    return `{"version":1,"rows":[${parts.join(',')}]}`;
  }
  private indexState(next: State, touchedIds?: readonly string[]): void {
    this.rowsById.clear();
    for (const row of next.rows) this.rowsById.set(row.session.id, row);
    if (touchedIds) {
      for (const id of touchedIds) this.rowRevisions.set(id, this.nextRevision++);
    } else {
      this.rowRevisions.clear();
      for (const row of next.rows) this.rowRevisions.set(row.session.id, this.nextRevision++);
    }
  }
  private replaceRow(target: Row, replacement: Row): State {
    return { version: 1, rows: this.state.rows.map(row => row === target ? replacement : row) };
  }
  private persist(next: State, touchedIds?: readonly string[]): void {
    const bytes = this.serialize(next);
    if (Buffer.byteLength(bytes) > MAX_STATE) throw new Error('MANAGED_STORE_FULL');
    const temporary = join(this.directory, `sessions.${randomUUID()}.tmp`);
    try {
      const fd = openSync(temporary, 'wx', 0o600);
      try { writeFileSync(fd, bytes); fsyncSync(fd); } finally { closeSync(fd); }
      renameSync(temporary, this.file);
      const dir = openSync(this.directory, 'r');
      try { fsyncSync(dir); } finally { closeSync(dir); }
      this.state = next;
      this.indexState(next, touchedIds);
    } catch (error) { this.poisoned = true; throw error; }
    finally { if (existsSync(temporary)) unlinkSync(temporary); }
  }
  private row(scope: ManagedSessionScope, id: string, state = this.state): Row {
    this.assertOpen(); validateScope(scope);
    const row = state === this.state
      ? this.rowsById.get(id)
      : state.rows.find(r => r.session.id === id);
    if (!row || !scopeMatches(row.session, scope)) throw new Error('MANAGED_SESSION_NOT_FOUND');
    return row;
  }
  hasSessionId(id: string): boolean {
    this.assertOpen();
    return this.rowsById.has(id);
  }
  eventCount(scope: ManagedSessionScope, id: string): number {
    return this.row(scope, id).events.length;
  }
  rowRevision(scope: ManagedSessionScope, id: string): number {
    this.row(scope, id);
    return this.rowRevisions.get(id) ?? 0;
  }
  /** Trusted Host-only read-only scan over committed events without deep cloning. */
  forEachEvent(scope: ManagedSessionScope, id: string, visitor: (event: Readonly<ManagedEvent>) => void): void {
    const row = this.row(scope, id);
    for (const event of row.events) visitor(event);
  }
  createSession(scope: ManagedSessionScope, input: { operationId: string; agentId: string; providerId: string; workspacePath: string; title?: string }): ManagedSession {
    this.assertOpen(); validateScope(scope); identifier.parse(input.operationId); identifier.parse(input.agentId); identifier.parse(input.providerId);
    identifier.parse(input.workspacePath);
    if (!isAbsolute(input.workspacePath)) throw new Error('MANAGED_WORKSPACE_PATH_INVALID');
    const title = z.string().max(1024).parse(input.title ?? 'New conversation');
    const hash = fingerprint({ agentId: input.agentId, providerId: input.providerId, workspacePath: input.workspacePath, title });
    const old = this.state.rows.find(r => scopeMatches(r.session, scope) && r.createOperationId === input.operationId);
    if (old) { if (old.createFingerprint !== hash) throw new Error('MANAGED_OPERATION_CONFLICT'); return structuredClone(old.session); }
    const now = Date.now();
    const session: ManagedSession = { ownerId: scope.ownerId, hostId: scope.hostId, workspaceId: scope.workspaceId, id: randomUUID(), agentId: input.agentId, providerId: input.providerId,
      providerSessionId: null, workspacePath: input.workspacePath, title, createdAt: now, updatedAt: now };
    const nextRow: Row = { session, events: [], operations: [], createOperationId: input.operationId, createFingerprint: hash };
    const next: State = { version: 1, rows: [...this.state.rows, nextRow] };
    this.persist(next, [session.id]); return structuredClone(session);
  }
  listSessions(scope: ManagedSessionScope): ManagedSession[] {
    this.assertOpen(); validateScope(scope);
    return this.state.rows.filter(r => scopeMatches(r.session, scope)).map(r => this.sessionView(r));
  }
  /** Rebind every row created under `fromHostId` to `hostId`. A device identity is a
   *  UUIDv7 generated once by this machine, so `fromHostId` can belong to no other host:
   *  migrating it is exact and needs no account scope. Fired when this machine rotates
   *  its own identity, so other hosts' rows (and other machines' views) are untouched.
   *  No-op when nothing is bound to `fromHostId`.
   *  When `ownerId` is given, only that owner's rows are rebound; otherwise (undefined)
   *  every owner's rows under `fromHostId` are rebound — the original, wider behavior. */
  rehost(fromHostId: string, hostId: string, ownerId?: string): boolean {
    this.assertOpen(); identifier.parse(fromHostId); identifier.parse(hostId);
    if (ownerId !== undefined) identifier.parse(ownerId);
    const changed = this.state.rows.some(r => r.session.hostId === fromHostId && r.session.hostId !== hostId
      && (ownerId === undefined || r.session.ownerId === ownerId));
    if (!changed) return false;
    const next = structuredClone(this.state);
    for (const row of next.rows) {
      if (row.session.hostId === fromHostId && (ownerId === undefined || row.session.ownerId === ownerId)) {
        row.session.hostId = hostId;
      }
    }
    this.persist(next);
    return true;
  }
  /** Rebind every row created under any `fromHostId` to `hostId` in a single commit, so a whole
   *  rotation chain (A→B→C) is applied atomically and idempotently. Owner is limited when
   *  given; otherwise every owner's rows under those hosts are rebound. No-op (no persist) when
   *  nothing is bound to any `fromHostId`, which is what makes repeat recovery a no-change. */
  rehostMany(fromHostIds: readonly string[], hostId: string, ownerId?: string): boolean {
    this.assertOpen(); fromHostIds.forEach(id => identifier.parse(id)); identifier.parse(hostId);
    if (ownerId !== undefined) identifier.parse(ownerId);
    const from = new Set(fromHostIds.filter(id => id !== hostId));
    if (from.size === 0) return false;
    const changed = this.state.rows.some(r => from.has(r.session.hostId)
      && (ownerId === undefined || r.session.ownerId === ownerId));
    if (!changed) return false;
    const next = structuredClone(this.state);
    for (const row of next.rows) {
      if (from.has(row.session.hostId) && (ownerId === undefined || row.session.ownerId === ownerId)) {
        row.session.hostId = hostId;
      }
    }
    this.persist(next);
    return true;
  }
  private sessionView(row: Row): ManagedSession {
    const archive = row.operations.filter(operation => operation.kind === 'archive-state' && operation.status === 'completed').at(-1);
    return { ...structuredClone(row.session), archived: (archive?.result as { archived?: boolean } | undefined)?.archived === true };
  }
  getSession(scope: ManagedSessionScope, id: string): ManagedSession { return this.sessionView(this.row(scope, id)); }
  setArchived(scope: ManagedSessionScope, id: string, archived: boolean): void {
    const row = this.row(scope, id);
    if (this.sessionView(row).archived === archived) return;
    // Reuse the v1 operation envelope: older plugin versions can still read the
    // snapshot, and archive state never appears as a chat message.
    const nextRow: Row = {
      ...row,
      operations: [...row.operations, { operationId: randomUUID(), kind: 'archive-state', fingerprint: fingerprint({ archived }), status: 'completed', result: { archived } }],
    };
    this.persist(this.replaceRow(row, nextRow), [id]);
  }
  renameSession(scope: ManagedSessionScope, id: string, title: string): void {
    z.string().max(1024).parse(title);
    const row = this.row(scope, id);
    const nextRow: Row = { ...row, session: { ...row.session, title, updatedAt: Date.now() } };
    this.persist(this.replaceRow(row, nextRow), [id]);
  }
  bindProviderSession(scope: ManagedSessionScope, id: string, providerSessionId: string): void {
    identifier.parse(providerSessionId);
    const row = this.row(scope, id);
    if (row.session.providerSessionId === providerSessionId) return;
    if (row.session.providerSessionId && row.session.providerSessionId !== providerSessionId) throw new Error('MANAGED_PROVIDER_SESSION_CONFLICT');
    const nextRow: Row = { ...row, session: { ...row.session, providerSessionId, updatedAt: Date.now() } };
    this.persist(this.replaceRow(row, nextRow), [id]);
  }
  beginOperation(scope: ManagedSessionScope, id: string, input: { operationId: string; kind: string; input: JsonValue }): { execute: boolean; receipt: OperationReceipt } {
    identifier.parse(input.operationId); identifier.parse(input.kind);
    const hash = fingerprint({ kind: input.kind, input: input.input });
    const row = this.row(scope, id);
    const previous = row.operations.find(o => o.operationId === input.operationId);
    if (previous) {
      if (previous.fingerprint !== hash) throw new Error('MANAGED_OPERATION_CONFLICT');
      return { execute: false, receipt: structuredClone(previous) };
    }
    const receipt: OperationReceipt = { operationId: input.operationId, kind: input.kind, fingerprint: hash, status: 'pending' };
    const nextRow: Row = { ...row, operations: [...row.operations, receipt] };
    this.persist(this.replaceRow(row, nextRow), [id]);
    return { execute: true, receipt: structuredClone(receipt) };
  }
  completeOperation(scope: ManagedSessionScope, id: string, operationId: string, status: 'completed' | 'failed', result: JsonValue): OperationReceipt {
    fingerprint(result);
    const row = this.row(scope, id);
    const index = row.operations.findIndex(o => o.operationId === operationId);
    if (index === -1) throw new Error('MANAGED_OPERATION_NOT_FOUND');
    const existing = row.operations[index]!;
    if (existing.status === 'completed' || existing.status === 'failed') {
      if (existing.status !== status || fingerprint(existing.result!) !== fingerprint(result)) throw new Error('MANAGED_OPERATION_CONFLICT');
      return structuredClone(existing);
    }
    const updated: OperationReceipt = { ...existing, status, result: structuredClone(result) };
    const operations = row.operations.slice();
    operations[index] = updated;
    this.persist(this.replaceRow(row, { ...row, operations }), [id]);
    return structuredClone(updated);
  }
  listOperations(scope: ManagedSessionScope, id: string): OperationReceipt[] {
    return structuredClone(this.row(scope, id).operations);
  }
  getOperation(scope: ManagedSessionScope, id: string, operationId: string): OperationReceipt | null {
    return structuredClone(this.row(scope, id).operations.find(o => o.operationId === operationId) ?? null);
  }
  appendEvent(scope: ManagedSessionScope, id: string, input: { eventId: string; type: string; payload: JsonValue }): ManagedEvent {
    return this.appendEvents(scope, id, [input])[0]!;
  }
  appendEvents(
    scope: ManagedSessionScope,
    id: string,
    inputs: readonly { eventId: string; type: string; payload: JsonValue }[],
    options?: { title?: string },
  ): ManagedEvent[] {
    if (options?.title !== undefined) z.string().max(1024).parse(options.title);
    for (const input of inputs) {
      identifier.parse(input.eventId);
      identifier.parse(input.type);
      fingerprint(input.payload);
    }
    const row = this.row(scope, id);
    const events = row.events.slice();
    const byId = new Map(events.map(event => [event.eventId, event]));
    const resolved: ManagedEvent[] = [];
    const added: ManagedEvent[] = [];
    const now = Date.now();
    for (const input of inputs) {
      const previous = byId.get(input.eventId);
      if (previous) {
        if (previous.type !== input.type || fingerprint(previous.payload) !== fingerprint(input.payload)) throw new Error('MANAGED_EVENT_CONFLICT');
        resolved.push(previous);
        continue;
      }
      const event: ManagedEvent = { eventId: input.eventId, type: input.type, payload: structuredClone(input.payload), sequence: events.length + 1, createdAt: now };
      events.push(event);
      byId.set(event.eventId, event);
      resolved.push(event);
      added.push(event);
    }
    const titleChanged = options?.title !== undefined && options.title !== row.session.title;
    if (added.length === 0 && !titleChanged) return structuredClone(resolved);
    const nextRow: Row = {
      ...row,
      session: {
        ...row.session,
        ...(options?.title !== undefined ? { title: options.title } : {}),
        updatedAt: added.at(-1)?.createdAt ?? now,
      },
      events,
    };
    this.persist(this.replaceRow(row, nextRow), [id]);
    for (const event of added) {
      for (const listener of this.listeners) {
        try { listener(structuredClone(nextRow.session), structuredClone(event)); } catch { /* durable event remains available through cursor replay */ }
      }
    }
    return structuredClone(resolved);
  }
  readEvents(scope: ManagedSessionScope, id: string, afterSequence = 0, limit = 100): { events: ManagedEvent[]; nextSequence: number; hasMore: boolean } {
    const row = this.row(scope, id);
    if (!Number.isSafeInteger(afterSequence) || afterSequence < 0 || afterSequence > row.events.length || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw new Error('MANAGED_CURSOR_INVALID');
    const events = structuredClone(row.events.slice(afterSequence, afterSequence + limit));
    const nextSequence = events.at(-1)?.sequence ?? afterSequence;
    return { events, nextSequence, hasMore: nextSequence < row.events.length };
  }
  /** Host-only observer. Filter authenticated scope before forwarding to a peer. */
  subscribe(listener: (session: ManagedSession, event: ManagedEvent) => void): () => void {
    this.assertOpen(); this.listeners.add(listener); return () => { this.listeners.delete(listener); };
  }
}
