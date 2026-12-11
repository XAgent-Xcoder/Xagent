import type { SafeLogger } from '../../logging.js'
import { QoderAcpClient } from './qoder-process.js'
import { adaptCursorProcess, type AcpBackendAdapter } from '../adapter.js'
import type { CursorAcpLike } from './cursor-process.js'

/** Qoder ACP backend: Qoder CLI `qodercli -p --input-format stream-json --output-format stream-json` over Host stdio. */
export function createQoderAcpAdapter(
  binary: string = 'qodercli',
  logger?: SafeLogger,
  createProcess: (binary: string, logger?: SafeLogger) => CursorAcpLike = (path, targetLogger) => (
    new QoderAcpClient(path, targetLogger)
  ),
): AcpBackendAdapter {
  return adaptCursorProcess(createProcess(binary, logger), 'qoder')
}

export { QoderAcpClient, QoderAcpError } from './qoder-process.js'
export * from './qoder/index.js'