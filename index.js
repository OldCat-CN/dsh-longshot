/**
 * Host half of dsh-longshot: persist one generated PNG into the working
 * directory of the session that produced it.
 *
 * The Client half owns rendering; this side owns the filesystem contract:
 * where the file may go, how large it may be, and atomic publication.
 */
import { randomUUID } from 'node:crypto'
import { constants as fsConstants } from 'node:fs'
import { access, mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'

export const name = 'dsh-longshot'
export const inject = ['webServer', 'sessions', 'workingDirectory']
const SAVE_PATH = '/api/dsh-longshot/save'
const OUTPUT_DIRECTORY = '.dsh-screenshots'
const MAX_BODY_BYTES = 48 * 1024 * 1024
const MAX_PNG_BYTES = 25 * 1024 * 1024
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

class SaveError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(Buffer.byteLength(body)),
    'cache-control': 'no-store',
  })
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new SaveError(413, 'body-too-large', 'request body exceeds the limit'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('error', (error) => reject(error))
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new SaveError(400, 'invalid-json', 'request body is not valid JSON'))
      }
    })
  })
}

/**
 * Accept only a plain PNG file name; reject traversal, separators, reserved
 * device names, and control characters instead of silently renaming them.
 * @param {unknown} input request field
 * @returns {string | null} the safe name, or null when the input is not one
 */
function safeFilename(input) {
  if (typeof input !== 'string') return null
  const candidate = input.trim()
  if (candidate === '' || candidate.length > 120) return null
  if (!/^[\w.\- ]+\.png$/u.test(candidate)) return null
  if (candidate.startsWith('.')) return null
  if (WINDOWS_RESERVED.test(candidate)) return null
  if (basename(candidate) !== candidate) return null
  return candidate
}

function decodePng(payload) {
  const data = typeof payload === 'string' ? payload : ''
  if (data === '') throw new SaveError(400, 'empty-data', 'image data is empty')
  const encoded = data.startsWith('data:') ? data.slice(data.indexOf(',') + 1) : data
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(encoded)) throw new SaveError(400, 'invalid-encoding', 'image data is not valid base64')
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.length === 0) throw new SaveError(400, 'empty-data', 'image data is empty')
  if (bytes.length > MAX_PNG_BYTES) throw new SaveError(413, 'too-large', 'image exceeds the size limit')
  if (!bytes.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)) throw new SaveError(400, 'not-png', 'image data is not a PNG')
  return bytes
}

function existingTarget(path) {
  return access(path, fsConstants.F_OK).then(() => true, () => false)
}

async function uniqueTarget(directory, filename) {
  const dot = filename.lastIndexOf('.')
  const stem = dot > 0 ? filename.slice(0, dot) : filename
  const extension = dot > 0 ? filename.slice(dot) : ''
  let candidate = join(directory, filename)
  for (let index = 2; index < 1000; index++) {
    if (!(await existingTarget(candidate))) return candidate
    candidate = join(directory, `${stem}-${String(index)}${extension}`)
  }
  return join(directory, `${stem}-${randomUUID().slice(0, 8)}${extension}`)
}

async function publish(directory, filename, bytes) {
  await mkdir(directory, { recursive: true })
  const target = await uniqueTarget(directory, filename)
  const staging = join(directory, `.${basename(target)}.${randomUUID()}.tmp`)
  try {
    await writeFile(staging, bytes, { flag: 'wx' })
    await rename(staging, target)
  } catch (error) {
    await unlink(staging).catch(() => {})
    throw error
  }
  return target
}

function failMessage(error) {
  if (error instanceof SaveError) return error.message
  return error instanceof Error ? error.message : String(error)
}

function statusOf(error) {
  return error instanceof SaveError ? error.status : 500
}

/** Read one session's `cwd` from its stored header when it is not live. */
async function persistedCwd(ctx, sessionId) {
  const persistence = ctx.get('sessionPersistence')
  if (persistence === undefined || typeof persistence.stat !== 'function') return undefined
  try {
    const snapshot = await persistence.stat(sessionId)
    const cwd = snapshot?.header?.cwd
    return typeof cwd === 'string' && cwd !== '' ? cwd : undefined
  } catch {
    return undefined
  }
}

export function apply(ctx) {
  const pending = new Map()

  /**
   * Serialize one session's writes so two clicks cannot race for one filename.
   * @param {string} key session identity
   * @param {() => Promise<string>} operation the write to settle
   * @returns {Promise<string>} the published path
   */
  const queue = (key, operation) => {
    const previous = pending.get(key) ?? Promise.resolve()
    const next = previous.then(operation, operation)
    pending.set(key, next.then(() => {}, () => {}))
    return next
  }

  const workingDirectoryOf = async (sessionId) => {
    if (typeof sessionId === 'string' && sessionId !== '') {
      const live = ctx.sessions.get(sessionId)
        ?? ctx.sessions.list().find((candidate) => candidate.id === sessionId)
      if (live !== undefined) {
        const directory = ctx.workingDirectory.get(live)
        if (typeof directory === 'string' && directory !== '') return { directory, session: true }
        const cwd = live.header?.cwd
        if (typeof cwd === 'string' && cwd !== '') return { directory: cwd, session: true }
      }
      const stored = await persistedCwd(ctx, sessionId)
      if (stored !== undefined) return { directory: stored, session: true }
    }
    const fallback = ctx.workingDirectory.defaultDirectory
    return { directory: fallback, session: false }
  }

  const handleSave = async (req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405, { allow: 'POST' })
      res.end()
      return
    }
    try {
      const body = await readJsonBody(req)
      if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        throw new SaveError(400, 'bad-request', 'request body has an unexpected shape')
      }
      if (body.mediaType !== undefined && body.mediaType !== 'image/png') {
        throw new SaveError(415, 'unsupported-media', 'only PNG screenshots can be saved')
      }
      const bytes = decodePng(body.data)
      const filename = safeFilename(body.filename)
      if (filename === null) throw new SaveError(400, 'bad-filename', 'filename must be a bare PNG file name')
      const { directory, session } = await workingDirectoryOf(body.sessionId)
      if (typeof directory !== 'string' || directory === '') throw new SaveError(500, 'no-directory', 'could not resolve the session working directory')
      const target = await queue(String(body.sessionId ?? ''), () =>
        publish(join(directory, OUTPUT_DIRECTORY), filename, bytes))
      sendJson(res, 200, {
        ok: true,
        path: target,
        name: basename(target),
        directory: join(directory, OUTPUT_DIRECTORY),
        session,
        bytes: bytes.length,
      })
    } catch (error) {
      sendJson(res, statusOf(error), { ok: false, code: error instanceof SaveError ? error.code : 'internal', message: failMessage(error) })
    }
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: SAVE_PATH,
    handler: handleSave,
  }), 'dsh-longshot: save route')
}
