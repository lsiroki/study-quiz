import { DRIVE_BASE, FOLDER_MIME, type DriveFile } from './DriveApi'

/**
 * A simulated Drive API v3 behind a `fetch` function, for tests and the simulated Google of
 * development (`?google=fake`). It holds one account's Drive and answers only what `DriveApi`
 * asks; like `drive.file`, it shows the app only the files the app created. Setting `offline`
 * makes every request fail as a missing network does.
 */
interface StoredFile {
  id: string
  name: string
  mimeType: string
  parents: string[]
  createdTime: string
  modifiedTime: string
  trashed: boolean
  /** Base64, so the whole Drive can be saved as JSON. */
  content: string
}

export interface FakeDriveOptions {
  email?: string
  name?: string
  now?: () => Date
  /** Tokens Drive accepts; any non-empty one when left out. */
  isValidToken?: (token: string) => boolean
  /** The longest page a listing returns (Drive's own limit is 1000). */
  pageSize?: number
  /** Called after every change, e.g. to save the Drive. */
  onChange?: () => void
}

export class FakeDrive {
  offline = false
  /** Every request, as `METHOD /path`, for tests to count. */
  readonly requests: string[] = []
  private files = new Map<string, StoredFile>()
  private seq = 0
  private failures: number[] = []
  private readonly now: () => Date

  constructor(private readonly options: FakeDriveOptions = {}) {
    this.now = options.now ?? (() => new Date())
  }

  /** The next requests answer with these HTTP statuses, one each. */
  failNext(...statuses: number[]) {
    this.failures.push(...statuses)
  }

  /** Every file not in the bin, as a path from My Drive (`Study Quiz/app.json`), sorted. */
  paths(): string[] {
    return [...this.files.values()]
      .filter((f) => !this.isTrashed(f))
      .map((f) => this.pathOf(f) + (f.mimeType === FOLDER_MIME ? '/' : ''))
      .sort()
  }

  /** A file's content as text, by its path from My Drive. */
  text(path: string): string | undefined {
    const file = [...this.files.values()].find((f) => !this.isTrashed(f) && this.pathOf(f) === path)
    return file ? decode(file.content) : undefined
  }

  /** Changes a file as another device would (the app's index does not know). */
  setText(path: string, text: string) {
    const file = [...this.files.values()].find((f) => !this.isTrashed(f) && this.pathOf(f) === path)
    if (!file) throw new Error(`No file ${path}`)
    file.content = encode(new TextEncoder().encode(text))
    file.modifiedTime = this.stamp()
  }

  save(): string {
    return JSON.stringify({ seq: this.seq, files: [...this.files.values()] })
  }

  load(saved: string) {
    const data = JSON.parse(saved) as { seq: number; files: StoredFile[] }
    this.seq = data.seq
    this.files = new Map(data.files.map((f) => [f.id, f]))
  }

  readonly fetch: typeof fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    const method = (init.method ?? 'GET').toUpperCase()
    this.requests.push(`${method} ${url.pathname}`)
    if (this.offline) throw new TypeError('Failed to fetch')
    if (!url.href.startsWith(DRIVE_BASE)) return json(404, { error: { message: 'unknown host' } })
    const token = new Headers(init.headers).get('Authorization')?.replace(/^Bearer /, '') ?? ''
    const valid = this.options.isValidToken ?? ((t: string) => t !== '')
    if (!valid(token)) return json(401, { error: { code: 401, message: 'Invalid Credentials' } })
    const failure = this.failures.shift()
    if (failure) return json(failure, { error: { code: failure, message: 'Simulated failure' } })
    const result = await this.handle(method, url, init)
    if (method !== 'GET') this.options.onChange?.()
    return result
  }

  private async handle(method: string, url: URL, init: RequestInit): Promise<Response> {
    const path = url.pathname
    if (path === '/drive/v3/about') {
      return json(200, { user: { emailAddress: this.options.email ?? 'kind@example.com', displayName: this.options.name ?? 'Kind' } })
    }
    if (path === '/drive/v3/files' && method === 'GET') {
      const q = url.searchParams.get('q') ?? ''
      const all = [...this.files.values()].filter((f) => this.matches(f, q))
      const size = Math.min(Number(url.searchParams.get('pageSize') ?? 100), this.options.pageSize ?? 1000)
      const start = Number(url.searchParams.get('pageToken') ?? 0)
      const page = all.slice(start, start + size)
      return json(200, {
        files: page.map((f) => this.meta(f)),
        ...(start + size < all.length ? { nextPageToken: String(start + size) } : {}),
      })
    }
    if (path === '/drive/v3/files' && method === 'POST') {
      const meta = JSON.parse(await bodyText(init.body)) as { name: string; mimeType?: string; parents?: string[] }
      return this.create(meta, new Uint8Array())
    }
    if (path === '/upload/drive/v3/files' && method === 'POST') {
      const type = new Headers(init.headers).get('Content-Type') ?? ''
      const boundary = /boundary=(.+)$/.exec(type)?.[1]
      if (!boundary) return json(400, { error: { message: 'no boundary' } })
      const { meta, content } = parseMultipart(await bodyBytes(init.body), boundary)
      return this.create(meta, content)
    }
    const id = decodeURIComponent(path.split('/').at(-1) ?? '')
    const file = this.files.get(id)
    if (!file || this.isTrashed(file)) return json(404, { error: { code: 404, message: `File not found: ${id}.` } })
    if (path.startsWith('/upload/drive/v3/files/') && method === 'PATCH') {
      file.content = encode(await bodyBytes(init.body))
      file.modifiedTime = this.stamp()
      return json(200, this.meta(file))
    }
    if (method === 'PATCH') {
      const change = JSON.parse(await bodyText(init.body)) as { trashed?: boolean }
      if (change.trashed) file.trashed = true
      file.modifiedTime = this.stamp()
      return json(200, this.meta(file))
    }
    if (url.searchParams.get('alt') === 'media') {
      return new Response(decodeBytes(file.content), { status: 200, headers: { 'Content-Type': file.mimeType } })
    }
    return json(200, this.meta(file))
  }

  private create(meta: { name: string; mimeType?: string; parents?: string[] }, content: Uint8Array): Response {
    const parent = meta.parents?.[0] ?? 'root'
    if (parent !== 'root' && !this.files.has(parent)) return json(404, { error: { message: `File not found: ${parent}.` } })
    const time = this.stamp()
    const file: StoredFile = {
      id: `f${++this.seq}`,
      name: meta.name,
      mimeType: meta.mimeType ?? 'application/octet-stream',
      parents: [parent],
      createdTime: time,
      modifiedTime: time,
      trashed: false,
      content: encode(content),
    }
    this.files.set(file.id, file)
    return json(200, this.meta(file))
  }

  /** Increasing timestamps, so "created first" is well defined even within a millisecond. */
  private stamp(): string {
    const time = new Date(this.now().getTime() + this.seq)
    this.seq++
    return time.toISOString()
  }

  private meta(f: StoredFile): DriveFile {
    const size = f.mimeType === FOLDER_MIME ? {} : { size: String(decodeBytes(f.content).length) }
    return { id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents, createdTime: f.createdTime, modifiedTime: f.modifiedTime, ...size }
  }

  private isTrashed(f: StoredFile): boolean {
    for (let file: StoredFile | undefined = f; file; file = this.files.get(file.parents[0] ?? '')) {
      if (file.trashed) return true
    }
    return false
  }

  private pathOf(f: StoredFile): string {
    const names: string[] = []
    for (let file: StoredFile | undefined = f; file; file = this.files.get(file.parents[0] ?? '')) names.unshift(file.name)
    return names.join('/')
  }

  /** The query terms `DriveApi` uses, joined by `and`. */
  private matches(f: StoredFile, q: string): boolean {
    const unquote = (s: string) => s.slice(1, -1).replace(/\\(.)/g, '$1')
    for (const term of q.split(/\s+and\s+/).filter(Boolean)) {
      let m: RegExpExecArray | null
      if ((m = /^trashed = (true|false)$/.exec(term))) {
        if (this.isTrashed(f) !== (m[1] === 'true')) return false
      } else if ((m = /^('(?:[^'\\]|\\.)*') in parents$/.exec(term))) {
        if (!f.parents.includes(unquote(m[1]!))) return false
      } else if ((m = /^(name|mimeType) = ('(?:[^'\\]|\\.)*')$/.exec(term))) {
        if (f[m[1] as 'name' | 'mimeType'] !== unquote(m[2]!)) return false
      } else {
        throw new Error(`FakeDrive does not understand: ${term}`)
      }
    }
    return true
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

async function bodyBytes(body: RequestInit['body']): Promise<Uint8Array> {
  if (body === undefined || body === null) return new Uint8Array()
  if (typeof body === 'string') return new TextEncoder().encode(body)
  if (body instanceof Blob) return new Uint8Array(await body.arrayBuffer())
  if (body instanceof Uint8Array) return body
  if (body instanceof ArrayBuffer) return new Uint8Array(body)
  throw new Error('FakeDrive: unsupported body')
}

const bodyText = async (body: RequestInit['body']) => new TextDecoder().decode(await bodyBytes(body))

function parseMultipart(bytes: Uint8Array, boundary: string) {
  const find = (needle: Uint8Array, from: number) => {
    outer: for (let i = from; i <= bytes.length - needle.length; i++) {
      for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer
      return i
    }
    return -1
  }
  const enc = new TextEncoder()
  const blank = enc.encode('\r\n\r\n')
  const metaStart = find(blank, 0) + 4
  const metaEnd = find(enc.encode(`\r\n--${boundary}`), metaStart)
  const meta = JSON.parse(new TextDecoder().decode(bytes.slice(metaStart, metaEnd))) as { name: string; mimeType?: string; parents?: string[] }
  const contentStart = find(blank, metaEnd) + 4
  const contentEnd = find(enc.encode(`\r\n--${boundary}--`), contentStart)
  return { meta, content: bytes.slice(contentStart, contentEnd) }
}

function encode(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function decodeBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const decode = (base64: string) => new TextDecoder().decode(decodeBytes(base64))
