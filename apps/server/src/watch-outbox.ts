import { MAX_RELAY_FRAME_BYTES } from '@dsh-remote/protocol'

const MAX_PENDING = 64
const MAX_BATCH = 16
const MAX_PENDING_BYTES = 2 * MAX_RELAY_FRAME_BYTES

type Entry = { seq: number; frame: string; bytes: number }

/** One authenticated channel generation. Limits apply to raw UTF-8 frames,
 * before HTTP serialization. The channel owner handles expiry and revocation. */
export class WatchOutbox {
  private pending: Entry[] = []
  private bytes = 0
  private acknowledged = 0
  private offered = 0
  private next = 1
  private closed = false

  push(frame: string): void {
    if (this.closed) throw new Error('WATCH_CLOSED')
    const bytes = Buffer.byteLength(frame)
    if (bytes > MAX_RELAY_FRAME_BYTES || this.bytes + bytes > MAX_PENDING_BYTES || this.pending.length >= MAX_PENDING) {
      this.close()
      throw new Error('WATCH_QUEUE_LIMIT')
    }
    this.pending.push({ seq: this.next++, frame, bytes })
    this.bytes += bytes
  }

  /** Cumulative ACK: a lost HTTP response can be retried with the same cursor. */
  read(ack: number): { seq: number; frame: string }[] {
    if (this.closed) throw new Error('WATCH_CLOSED')
    if (!Number.isSafeInteger(ack) || ack < this.acknowledged || ack > this.offered) {
      throw new Error('WATCH_CURSOR_INVALID')
    }
    for (const entry of this.pending.splice(0, ack - this.acknowledged)) this.bytes -= entry.bytes
    this.acknowledged = ack
    const result: { seq: number; frame: string }[] = []
    let bytes = 0
    for (const entry of this.pending) {
      if (result.length >= MAX_BATCH || bytes + entry.bytes > MAX_RELAY_FRAME_BYTES) break
      bytes += entry.bytes
      result.push({ seq: entry.seq, frame: entry.frame })
      this.offered = entry.seq
    }
    return result
  }

  close(): void {
    this.closed = true
    this.pending.length = 0
    this.bytes = 0
  }
}
