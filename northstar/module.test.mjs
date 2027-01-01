import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import cad from './app.js'
import { cadWireBufferUsage } from './wire-buffer.js'
import { Drawing, kinds, pathFor, routeFor } from './drive.js'

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))

test('only marked retained wire allocations receive the WebGL2 copy hint', () => {
  const gl = { ARRAY_BUFFER: 34962, DYNAMIC_DRAW: 35048, STATIC_COPY: 35046 }
  const bytes = 88818048
  const engine = { northstar_wire_buffer_bytes: () => bytes }
  const hint = (size, target = gl.ARRAY_BUFFER, usage = gl.DYNAMIC_DRAW, source = engine) =>
    cadWireBufferUsage(gl, target, size, usage, source)
  assert.equal(hint(bytes), gl.STATIC_COPY)
  assert.equal(hint(bytes + 4), gl.STATIC_COPY)
  assert.equal(hint(bytes + 8), gl.DYNAMIC_DRAW)
  assert.equal(hint(bytes, 34963), gl.DYNAMIC_DRAW)
  assert.equal(hint(bytes, gl.ARRAY_BUFFER, 35044), 35044)
  assert.equal(hint(bytes, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW, {}), gl.DYNAMIC_DRAW)
  engine.northstar_wire_buffer_bytes = () => 0
  assert.equal(hint(bytes), gl.DYNAMIC_DRAW)
  engine.northstar_wire_buffer_bytes = () => { throw Error('unnecessary WASM call') }
  assert.equal(hint(4096), gl.DYNAMIC_DRAW)
  assert.equal(hint(new Uint8Array(16)), gl.DYNAMIC_DRAW)
  assert.equal(cadWireBufferUsage({ ...gl, STATIC_COPY: undefined }, gl.ARRAY_BUFFER,
    bytes, gl.DYNAMIC_DRAW, engine), gl.DYNAMIC_DRAW)
})

test('Drive registers separate native file kinds and routes with no manager access', () => {
  const manifest = read('../manifest.json')
  const pkg = read('../package.json')
  assert.equal(manifest.id, pkg.northstar.app)
  assert.equal(manifest.version, pkg.version)
  assert.equal(manifest.entry.module, [manifest.id, manifest.version, pkg.northstar.built].join('/'))
  assert.deepEqual(manifest.contributes.routes, ['/cad', '/cad/:item'])
  assert.deepEqual(manifest.requires.features, ['drive.files'])
  assert.deepEqual(manifest.capabilities, ['resource.read', 'resource.write'])
  assert.deepEqual(manifest.contributes.files.map(file => file.kind), Object.values(kinds))
  for (const file of manifest.contributes.files) {
    assert.equal(routeFor(file.new).format, file.extension.slice(1))
    assert.equal(file.open.replace(':id', 'doc123'), pathFor('doc123'))
    assert.deepEqual(routeFor(pathFor('doc123')), { id: 'doc123' })
  }
  assert.throws(() => routeFor('/cad/new-pdf'), { code: 'not-found' })
})

function mount(t, access) {
  const controller = new AbortController()
  const children = []
  const target = {
    attachShadow: () => ({
      append: child => children.push(child),
      replaceChildren: () => { children.length = 0 },
    }),
  }
  const original = globalThis.document
  t.after(() => {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  })
  globalThis.document = { createElement: tag => ({ tag }) }
  const module = cad.mount({
    signal: controller.signal, entitlements: { access: () => access }, locale: 'vi',
  }, target)
  return { controller, children, module }
}

test('full access starts a local editor and releasing the host removes it', t => {
  const { controller, children, module } = mount(t, 'full')
  const editor = children.find(child => child.tag === 'iframe')
  assert.equal(editor.title, 'CAD')
  assert.match(editor.srcdoc, /<html lang="vi">/)
  assert.ok(editor.srcdoc.includes(new URL('./engine/', import.meta.url).href))
  for (const asset of ['boot.js', 'ocs-control.js', 'logo.svg']) {
    const source = new URL('./engine/' + asset, import.meta.url).href
    assert.ok(editor.srcdoc.includes('src="' + source + '"'), 'absolute editor resource ' + asset)
  }
  controller.abort()
  assert.equal(children.length, 0)
  module.unmount()
  assert.equal(children.length, 0)
})

test('read-only access never starts the editable engine', t => {
  const { children, module } = mount(t, 'read')
  assert.equal(children.some(child => child.tag === 'iframe'), false)
  assert.match(children.at(-1).textContent, /quyền chỉnh sửa/)
  module.unmount()
  assert.equal(children.length, 0)
})

const enc = value => new TextEncoder().encode(value)
const dwg = enc('AC1032\0drawing')
const dxf = enc('  0\r\nSECTION\r\n  2\r\nHEADER\r\n')

function fixture() {
  const controller = new AbortController()
  const base = { id: 'draw1', revision: 4, kind: kinds.dwg, name: 'Mặt cắt', store: 'company' }
  const writes = []
  const disk = {
    async open() { return { file: { ...base }, bytes: dwg } },
    async create(name, kind, bytes, options) {
      writes.push({ name, kind, bytes, options })
      return { id: 'draw2', revision: 1, kind, name, store: options.place.store }
    },
    async save(id, bytes, revision) {
      writes.push({ id, bytes, revision })
      return { ...base, revision: revision + 1, waitingSince: 1000 }
    },
  }
  const host = { signal: controller.signal, disk, entitlements: { access: () => 'full' } }
  return { base, controller, host, writes, drawing: new Drawing(host, '/cad/file-draw1') }
}

for (const [format, bytes] of [['dwg', dwg], ['dxf', dxf]]) {
  test(format + ' keeps native bytes, chosen folder and base for the next save', async () => {
    const { host, writes } = fixture()
    const d = new Drawing(host, '/cad/new-' + format)
    const place = { store: 'company', folder: 'Nhà máy', at: 'folder1' }
    await d.write(bytes, format, { name: 'Tầng 1.' + format.toUpperCase(), place })
    assert.deepEqual(writes[0], { name: 'Tầng 1', kind: kinds[format], bytes, options: { place } })
    assert.equal(d.path, '/cad/file-draw2')
    await d.write(bytes, format)
    assert.deepEqual(writes[1], { id: 'draw2', bytes, revision: 1 })
  })
}

test('renames and a sync acknowledgement do not change the base for editing', async () => {
  const { drawing, base, writes } = fixture()
  assert.deepEqual(await drawing.open(), dwg)
  drawing.observe({ id: base.id, file: { ...base, name: 'Bản mới' } })
  assert.equal(drawing.file.name, 'Bản mới')
  const saved = await drawing.write(dwg, 'dwg')
  assert.equal(drawing.file.waitingSince, 1000)
  drawing.observe({ id: base.id, file: { ...saved, waitingSince: undefined } })
  await drawing.write(dwg, 'dwg')
  assert.deepEqual(writes.map(x => x.revision), [4, 5])
})

test('early Drive confirmation survives the create and save results at the same revision', async () => {
  const { host, writes } = fixture()
  const d = new Drawing(host, '/cad/new-dxf')
  for (const method of ['create', 'save']) {
    const write = host.disk[method]
    host.disk[method] = async (...args) => {
      const result = await write(...args)
      const file = { ...result, kind: kinds.dxf, id: 'draw2', waitingSince: 10 }
      d.observe({ type: 'created', id: file.id, file })
      d.observe({ type: 'changed', id: file.id, file: { ...file, waitingSince: undefined } })
      d.observe({ type: 'removed', id: 'unrelated' })
      return file
    }
  }
  await d.write(dxf, 'dxf', { name: 'Test', place: { store: 'company' } })
  assert.equal(d.file.waitingSince, undefined)
  await d.write(dxf, 'dxf')
  assert.equal(writes[1].revision, 1)
  assert.equal(d.file.waitingSince, undefined)
  assert.equal(d.blocked, null)
})

test('notifications during a save cannot hide a refusal, deletion or conflict', async () => {
  for (const [change, blocked] of [
    [{ notTaken: 'no-room' }, null], [{ twoVersions: true }, 'stale'],
    [{ revision: 6 }, 'stale'], [null, 'not-found'],
  ]) {
    const { host, drawing } = fixture()
    await drawing.open()
    const save = host.disk.save
    host.disk.save = async (...args) => {
      const file = await save(...args)
      drawing.observe(change ? { type: 'changed', id: file.id, file: { ...file, ...change } }
        : { type: 'removed', id: file.id })
      return file
    }
    await drawing.write(dwg, 'dwg')
    assert.equal(drawing.base, 5)
    assert.equal(drawing.blocked, blocked)
    assert.equal(drawing.file.notTaken, change?.notTaken)
    if (blocked) await assert.rejects(drawing.write(dwg, 'dwg'), { code: blocked })
  }
})

test('stale or conflicted content can only be kept separately', async () => {
  for (const change of [{ revision: 6 }, { twoVersions: true }]) {
    const { drawing, base, writes } = fixture()
    await drawing.open()
    drawing.observe({ id: base.id, file: { ...base, ...change } })
    await assert.rejects(drawing.write(dwg, 'dwg'), { code: 'stale' })
    assert.equal(drawing.base, 4)
    assert.equal(writes.length, 0)
    await drawing.write(dwg, 'dwg', { name: 'Copy', place: { store: 'private', folder: '' } })
    assert.equal(drawing.file.id, 'draw2')
    assert.equal(drawing.blocked, null)
  }
})

test('data from a different format, bad headers and empty buffers never replace a drawing', async () => {
  const { drawing, writes } = fixture()
  await drawing.open()
  for (const [bytes, format] of [[dxf, 'dwg'], [dxf, 'dxf'], [dwg, 'dxf'], [enc(''), 'dwg'], [enc('bad'), 'dxf']]) {
    await assert.rejects(drawing.write(bytes, format), { code: 'invalid' })
  }
  assert.equal(writes.length, 0)
})

test('read only, removed and signed out sessions do not overwrite the file', async () => {
  const { drawing, base, controller, writes } = fixture()
  await drawing.open()
  drawing.observe({ id: base.id, file: { ...base, readOnly: true } })
  await assert.rejects(drawing.write(dwg, 'dwg'), { code: 'read-only' })
  drawing.observe({ id: base.id, file: base })
  drawing.observe({ type: 'removed', id: base.id })
  await assert.rejects(drawing.write(dwg, 'dwg'), { code: 'not-found' })
  controller.abort()
  await assert.rejects(drawing.write(dwg, 'dwg'), { code: 'closing' })
  assert.equal(writes.length, 0)
})

test('a rejected save is retryable from the version that was opened', async () => {
  const { host, drawing, writes } = fixture()
  await drawing.open()
  const save = host.disk.save
  host.disk.save = async () => { throw Object.assign(new Error(), { code: 'no-room' }) }
  await assert.rejects(drawing.write(dwg, 'dwg'), { code: 'no-room' })
  host.disk.save = save
  await drawing.write(dwg, 'dwg')
  assert.equal(writes[0].revision, 4)
})
