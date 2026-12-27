import { NotFoundError, OfflineError } from '../Store'

/** The Drive API v3 over `fetch`, with only what `DriveStore` needs. */
export const FOLDER_MIME = 'application/vnd.google-apps.folder'
export const DRIVE_BASE = 'https://www.googleapis.com'

const FILE_FIELDS = 'id,name,mimeType,parents,size,createdTime,modifiedTime'

export interface DriveFile {
  id: string
  name: string
  mimeType: string
  parents?: string[]
  /** Bytes, as a string (Drive's way); missing on folders. */
  size?: string
  createdTime?: string
  modifiedTime?: string
}

/** Drive answered with an error that is not "not found". */
export class DriveError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(`Drive ${status}: ${message}`)
    this.name = 'DriveError'
  }
}

export interface DriveApiOptions {
  /** An access token; `refresh` asks for a new one after Drive refused the old one. */
  getToken: (options?: { refresh?: boolean }) => Promise<string>
  fetch?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  base?: string
  /** How often a rate-limited or failed request is tried again. */
  retries?: number
}

type Body = string | Blob

/** Quotes a value for a Drive query. */
export const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

export class DriveApi {
  private readonly fetch: typeof fetch
  private readonly sleep: (ms: number) => Promise<void>
  private readonly base: string
  private readonly retries: number

  constructor(private readonly options: DriveApiOptions) {
    this.fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init))
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
    this.base = options.base ?? DRIVE_BASE
    this.retries = options.retries ?? 3
  }

  /** Every file matching the query (all pages). */
  async list(q: string): Promise<DriveFile[]> {
    const files: DriveFile[] = []
    let pageToken: string | undefined
    do {
      const query: Record<string, string> = {
        q,
        fields: `nextPageToken,files(${FILE_FIELDS})`,
        pageSize: '1000',
        spaces: 'drive',
        ...(pageToken ? { pageToken } : {}),
      }
      const page = (await (await this.request('GET', '/drive/v3/files', { query })).json()) as {
        files?: DriveFile[]
        nextPageToken?: string
      }
      files.push(...(page.files ?? []))
      pageToken = page.nextPageToken
    } while (pageToken)
    return files
  }

  /** The signed-in user (`about`). */
  async about(): Promise<{ email: string; name?: string }> {
    const res = await this.request('GET', '/drive/v3/about', { query: { fields: 'user(emailAddress,displayName)' } })
    const data = (await res.json()) as { user?: { emailAddress?: string; displayName?: string } }
    if (!data.user?.emailAddress) throw new DriveError(res.status, 'no user in about')
    return { email: data.user.emailAddress, ...(data.user.displayName ? { name: data.user.displayName } : {}) }
  }

  async createFolder(name: string, parentId?: string): Promise<DriveFile> {
    const meta = { name, mimeType: FOLDER_MIME, ...(parentId ? { parents: [parentId] } : {}) }
    const res = await this.request('POST', '/drive/v3/files', {
      query: { fields: FILE_FIELDS },
      body: JSON.stringify(meta),
      contentType: 'application/json',
    })
    return (await res.json()) as DriveFile
  }

  /** Creates a file with its content in one request (multipart upload). */
  async createFile(meta: { name: string; parentId: string; mimeType: string }, content: Body): Promise<DriveFile> {
    const boundary = `study-quiz-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
    const head =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify({ name: meta.name, parents: [meta.parentId], mimeType: meta.mimeType })}\r\n` +
      `--${boundary}\r\nContent-Type: ${meta.mimeType}\r\n\r\n`
    const body = new Blob([head, content, `\r\n--${boundary}--`])
    const res = await this.request('POST', '/upload/drive/v3/files', {
      query: { uploadType: 'multipart', fields: FILE_FIELDS },
      body,
      contentType: `multipart/related; boundary=${boundary}`,
    })
    return (await res.json()) as DriveFile
  }

  /** Replaces a file's content. */
  async updateContent(id: string, content: Body, mimeType: string): Promise<DriveFile> {
    const res = await this.request('PATCH', `/upload/drive/v3/files/${encodeURIComponent(id)}`, {
      query: { uploadType: 'media', fields: FILE_FIELDS },
      body: content,
      contentType: mimeType,
    })
    return (await res.json()) as DriveFile
  }

  /** A file's content. */
  download(id: string): Promise<Response> {
    return this.request('GET', `/drive/v3/files/${encodeURIComponent(id)}`, { query: { alt: 'media' } })
  }

  /** Moves a file or folder (with everything in it) to the bin, where it stays for 30 days. */
  async trash(id: string): Promise<void> {
    await this.request('PATCH', `/drive/v3/files/${encodeURIComponent(id)}`, {
      query: { fields: 'id' },
      body: JSON.stringify({ trashed: true }),
      contentType: 'application/json',
    })
  }

  /**
   * One request: a refused token is renewed once; rate limits and server errors are tried again
   * with a growing pause. Throws `OfflineError` without a network, `NotFoundError` on 404.
   */
  private async request(
    method: string,
    path: string,
    { query = {}, body, contentType }: { query?: Record<string, string>; body?: Body; contentType?: string },
  ): Promise<Response> {
    const url = new URL(`${this.base}${path}`)
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
    let refreshed = false
    for (let attempt = 0; ; attempt++) {
      const token = await this.options.getToken(refreshed ? { refresh: true } : undefined)
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
      if (contentType) headers['Content-Type'] = contentType
      let res: Response
      try {
        res = await this.fetch(url.toString(), { method, headers, ...(body !== undefined ? { body } : {}) })
      } catch (error) {
        throw new OfflineError(String(error))
      }
      if (res.ok) return res
      if (res.status === 401 && !refreshed) {
        refreshed = true
        continue
      }
      if (res.status === 404) throw new NotFoundError(path)
      const message = await errorMessage(res)
      const retryable =
        res.status === 429 || res.status >= 500 || (res.status === 403 && /rate ?limit/i.test(message))
      if (retryable && attempt < this.retries) {
        await this.sleep(500 * 2 ** attempt)
        continue
      }
      throw new DriveError(res.status, message)
    }
  }
}

async function errorMessage(res: Response): Promise<string> {
  const text = await res.text().catch(() => '')
  try {
    const data = JSON.parse(text) as { error?: { message?: string; errors?: { reason?: string }[] } }
    const reason = data.error?.errors?.[0]?.reason
    return [data.error?.message, reason].filter(Boolean).join(' ') || text
  } catch {
    return text.slice(0, 200)
  }
}
