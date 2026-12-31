export const kinds = { dwg: 'northstar.cad.dwg', dxf: 'northstar.cad.dxf' }
export const pathFor = id => '/cad/file-' + encodeURIComponent(id)
const fail = code => { throw Object.assign(new Error(code), { code }) }

export function routeFor(path) {
  if (path === '/cad' || path === '/cad/new-dwg') return { format: 'dwg' }
  if (path === '/cad/new-dxf') return { format: 'dxf' }
  const file = /^\/cad\/file-([^/?#]+)$/.exec(path)
  if (!file) fail('not-found')
  return { id: decodeURIComponent(file[1]) }
}

export function checkBytes(format, bytes) {
  if (!bytes?.byteLength || bytes.byteLength > 256 * 1024 * 1024) fail(bytes?.byteLength ? 'too-large' : 'invalid')
  const header = new TextDecoder().decode(bytes.subarray(0, 128))
  const matches = format === 'dwg'
    ? /^AC\d{4}/.test(header)
    : format === 'dxf' && (/^AutoCAD Binary DXF/.test(header) || /^\s*(?:0\s+SECTION\b|999\s)/i.test(header))
  if (!matches) fail('invalid')
}

// Only a successful open/save changes our base. Watch notifications update metadata,
// never the revision that the editor actually read.
export class Drawing {
  constructor(host, path) {
    this.host = host
    this.path = path
    this.route = routeFor(path)
    this.format = this.route.format
  }

  async open() {
    if (!this.route.id) return
    const { file, bytes } = await this.host.disk.open(this.route.id)
    this.format = Object.keys(kinds).find(format => kinds[format] === file.kind)
    if (file.id !== this.route.id || !this.format) fail('invalid')
    checkBytes(this.format, bytes)
    this.bind(file)
    return bytes
  }

  bind(file) {
    this.file = file
    this.base = file.revision
    this.path = pathFor(file.id)
    this.removed = false
  }

  observe(change) {
    // During create we don't know the new id yet. Keep the last notification
    // per file only until the local write returns its id and base revision.
    this.duringWrite?.set(change.id, change)
    if (!this.file || change.id !== this.file.id) return
    this.removed = change.type === 'removed'
    if (change.file && change.file.revision >= this.file.revision) this.file = change.file
  }

  get blocked() {
    if (this.host.entitlements.access() !== 'full' || this.file?.readOnly) return 'read-only'
    if (this.removed) return 'not-found'
    if (this.file && (this.file.twoVersions || this.file.revision !== this.base)) return 'stale'
    return null
  }

  async write(bytes, format, destination) {
    if (this.host.signal.aborted) fail('closing')
    checkBytes(format, bytes)
    if (this.host.entitlements.access() !== 'full' || this.file?.readOnly) fail('read-only')
    if (this.duringWrite) fail('refused')
    const changes = this.duringWrite = new Map()
    let file
    try {
      if (destination) {
        const name = destination.name.trim().replace(/\.(dwg|dxf)$/i, '').trim()
        if (!name) fail('name')
        file = await this.host.disk.create(name, kinds[format], bytes, { place: destination.place })
      } else {
        if (this.blocked) fail(this.blocked)
        if (!this.file || this.format !== format) fail('invalid')
        file = await this.host.disk.save(this.file.id, bytes, this.base)
      }
    } finally {
      this.duringWrite = null
    }
    this.format = format
    const latest = this.file
    this.bind(file)
    if (latest?.id === file.id && latest.revision > file.revision) this.file = latest
    // A sync acknowledgement clears waitingSince without changing revision.
    // It updates metadata only, never the base used for the next write.
    const change = changes.get(file.id)
    if (change) this.observe(change)
    return file
  }
}
