// Assertions for the matched AutoCAD 2016 drawings in tests/fixtures/plot.
// The two unreferenced pictures and the active picture must keep their own
// names, owners and children. Never normalize *D3 to *D1 when comparing.
import assert from 'node:assert/strict'

// The query API exposes children but not the BLOCK/ENDBLK pair. Check the
// actual ASCII DXF records too, independently of the editor's import code.
export function checkDxfBlocks(text) {
  const lines = text.trim().split(/\r?\n/).map(s => s.trim())
  assert.equal(lines.length % 2, 0)
  const records = []
  for (let i = 0; i < lines.length; i += 2) {
    const code = lines[i]
    if (code === '0') records.push({})
    if (records.length) records.at(-1)[code] ??= lines[i + 1]
  }
  for (const [name, id, begin, end] of [
    ['*D1', '1ED', '1EE', '1EF'], ['*D2', '207', '208', '209'], ['*D3', '22C', '22D', '22E'],
  ]) {
    const where = records.findIndex(r => r[0] === 'BLOCK' && r[2] === name)
    assert(where >= 0, 'missing ' + name)
    assert.deepEqual(records.filter(r => r[0] === 'BLOCK_RECORD' && r[2] === name).map(r => r[5]), [id])
    const block = records[where]
    assert.equal(block[5], begin)
    assert.equal(block[330], id)
    assert.equal(Number(block[70]) & 1, 1)
    const stop = records.findIndex((r, i) => i > where && r[0] === 'ENDBLK')
    assert.equal(stop - where, 11, name + ' has 10 children')
    assert.equal(records[stop][5], end)
    assert.equal(records[stop][330], id)
  }
  assert.deepEqual(records.filter(r => r[0] === 'DIMENSION').map(r => r[2]), ['*D3'])
}

export function checkOriginal(entities) {
  assert.equal(entities.length, 38)
  assert.equal(new Set(entities.map(e => e.handle)).size, 38)
  for (const [owner, name] of [['1ED', '*D1'], ['207', '*D2'], ['22C', '*D3']]) {
    const children = entities.filter(e => e.owner === owner)
    assert.equal(children.length, 10, name + ' entity count')
    assert(children.every(e => e.space === name), name + ' owner mismatch')
  }
  assert(entities.some(e => e.type === 'Dimension' && Math.abs(e.measurement - 10) < 1e-12))
  assert.equal(entities.filter(e => e.type === 'Viewport').length, 6)
}

export function checkRoundTrip(original, previous, reopened, pass) {
  checkOriginal(original)
  const byHandle = new Map(reopened.map(e => [e.handle, e]))
  assert.equal(byHandle.size, reopened.length, 'duplicate entity handles')
  for (const expected of previous) {
    assert.deepEqual(byHandle.get(expected.handle), expected, 'changed or missing ' + expected.handle + ' in ' + expected.space)
  }
  assert.equal(reopened.length, 38 + pass)
  const handles = new Set(previous.map(e => e.handle))
  const added = reopened.filter(e => !handles.has(e.handle))
  assert.equal(added.length, 1)
  if (pass === 1) {
    assert.equal(added[0].type, 'Line')
    assert.deepEqual(added[0].start, [21, 22, 0])
    assert.deepEqual(added[0].end, [29, 30, 0])
  } else {
    assert.equal(pass, 2)
    assert.equal(added[0].type, 'Circle')
    assert.deepEqual(added[0].center, [41, 42, 0])
    assert.equal(added[0].radius, 3)
  }
}
