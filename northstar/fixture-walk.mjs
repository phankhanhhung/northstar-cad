// These drawings were created outside Open CAD Studio. See tests/fixtures/plot/README.md.
import { resolve } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { checkDxfBlocks, checkOriginal, checkRoundTrip } from './fixture-checks.mjs'
import { editor, chooseName } from '../walk.mjs'
import { home, load, runWalk } from './test-home.mjs'

const { chromium } = await load('node_modules/@northstar/tools/src/browser.mjs')
const { apps, components, session, answers } = home({ preview: true })
// Check that the test source still has the two unreferenced pictures.
function verifyFixtureReferences() {
  const text = readFileSync('tests/fixtures/plot/page-setups-metric.dxf', 'utf8')
  const lines = text.trim().split(/\r?\n/).map(s => s.trim())
  const references = []
  let entity
  for (let i = 0; i < lines.length; i += 2) {
    const [code, value] = [lines[i], lines[i + 1]]
    if (code === '0') entity = value
    if (/^\*D[123]$/.test(value) && !['BLOCK', 'BLOCK_RECORD'].includes(entity)) {
      references.push([entity, code, value])
    }
    if (['1ED', '207'].includes(value) && !['5', '330'].includes(code)) throw new Error('Unexpected block link')
  }
  if (!isDeepStrictEqual(references, [['DIMENSION', '2', '*D3']])) throw new Error('Fixture links changed')
}
verifyFixtureReferences()
const layouts = cad => cad.inside.evaluate(async () => {
  const reply = await window.ocsControl.request({ op: 'layouts' })
  if (!reply.ok) throw new Error(reply.error)
  return reply.layouts.map(layout => layout.name).sort()
})
const walk = {
  longest: 240000,
  session, answers,
  async walk({ page, shell }) {
    page.setDefaultTimeout(25000)
    const checkSavedDxf = async () => {
      const id = new URL(page.url()).pathname.split('/cad/file-')[1]
      const text = await shell.disk(async (disk, id) => new TextDecoder().decode((await disk.open(id)).bytes), id)
      checkDxfBlocks(text)
    }
    const drive = page.locator('.app-root[data-app="northstar.drive"]')
    await page.goto(shell.origin + '/drive')
    for (const format of ['dwg', 'dxf']) {
      const name = 'Mặt bằng 2016 ' + format.toUpperCase()
      const fixture = readFileSync('tests/fixtures/plot/page-setups-metric.' + format)
      if (format === 'dxf') checkDxfBlocks(fixture.toString('utf8'))
      await drive.locator('input[type=file]').setInputFiles({
        name: name + '.' + format, mimeType: 'application/octet-stream', buffer: fixture,
      })
      const row = drive.locator('.drive-name').getByText(name, { exact: true })
      await row.click()
      const cad = await editor(page)
      const before = await cad.query()
      checkOriginal(before)
      shell.check(format + ' starts with 10 entities in each of *D1, *D2 and *D3', before.length === 38)
      const initial = await layouts(cad)
      shell.check(format + ' opens the external drawing and all 3 paper layouts',
        initial.includes('A4 1-100') && initial.includes('A3 - plotter') && initial.includes('ARCH D - PLOTTER'), initial)
      await cad.run('LINE 21,22 29,30')
      await cad.status('edited').waitFor()
      await cad.run('QSAVE')
      await cad.status('here').waitFor()
      if (format === 'dxf') await checkSavedDxf()
      await cad.button('drive').click()
      await row.click()
      let fresh = await editor(page)
      const final = await layouts(fresh)
      const after = await fresh.query()
      shell.check(format + ' preserves layout names', isDeepStrictEqual(initial, final), final)
      checkRoundTrip(before, before, after, 1)
      shell.check(format + ' retains all 38 entities and adds just the line after QSAVE', after.length === 39)
      await fresh.run('CIRCLE 41,42 3')
      await fresh.status('edited').waitFor()
      await fresh.shortcut()
      await fresh.status('here').waitFor()
      if (format === 'dxf') await checkSavedDxf()
      await fresh.button('drive').click()
      await row.click()
      fresh = await editor(page)
      const second = await fresh.query()
      writeFileSync(resolve('dist', 'roundtrip-' + format + '.json'), JSON.stringify({ before, after, second }, null, 2))
      checkRoundTrip(before, after, second, 2)
      shell.check(format + ' keeps all 39 earlier entities and adds only the circle on Ctrl+S', second.length === 40)
      shell.check(format + ' keeps the original layouts through both saves', isDeepStrictEqual(initial, await layouts(fresh)))
      if (format === 'dwg') {
        const other = await shell.another()
        await other.goto(page.url())
        const parallel = await editor(other)
        await parallel.run('LINE 39,40 41,42')
        await parallel.status('edited').waitFor()
        await fresh.run('LINE 43,44 45,46')
        await fresh.status('edited').waitFor()
        await fresh.button('save').click()
        await fresh.status('here').waitFor()
        await parallel.status('stale').waitFor()
        shell.check('stale tab cannot overwrite but can save a separate copy',
          await parallel.button('save').isDisabled() && await parallel.button('copy').isEnabled())
        await other.close()
      }
      if (await fresh.button('import').count()) {
        const oldName = 'Tệp thường ' + format + '.' + format
        const id = await shell.disk(async (disk, { name, data }) => {
          const file = await disk.create(name, 'file', Uint8Array.from(atob(data), c => c.charCodeAt(0)))
          return file.id
        }, { name: oldName, data: fixture.toString('base64') })
        const previousPath = new URL(page.url()).pathname
        await fresh.button('import').click()
        await page.locator('.disk-row-name').filter({ hasText: oldName }).first().dblclick()
        await Promise.all([
          page.waitForEvent('framedetached', frame => frame === fresh.inside),
          chooseName(page, 'Nhập bản vẽ ' + format),
        ])
        await page.waitForURL(url => url.pathname !== previousPath)
        const legacy = await editor(page)
        const untouched = await shell.disk(async (disk, id) => {
          const { bytes } = await disk.open(id)
          return Array.from(bytes)
        }, id)
        shell.check(format + ' legacy import leaves original bytes intact and opens a new CAD file',
          Buffer.from(untouched).equals(fixture) && (await legacy.query()).length === before.length)
        await legacy.button('drive').click()
      } else {
        await fresh.button('drive').click()
      }
    }
  },
}
const result = await runWalk({ chromium, app: apps[0], apps, components, walk, shots: resolve('dist/qa-fixtures'), say: console.log })
if (result.failed.length) process.exitCode = 1
