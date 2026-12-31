// Local integration only. Use the installed Drive test kit and its built module without changing either.
import { resolve } from 'node:path'
import { home, load, USER, runWalk, answersOf } from './test-home.mjs'
import { chooseName, editor, hasLine } from '../walk.mjs'

const { chromium } = await load('node_modules/@northstar/tools/src/browser.mjs')
const { Server } = await load('test/world/server.ts')
const server = new Server([USER.id], () => Date.now())
const { apps, components, session, answers } = home()
const walk = {
  longest: 480000,
  session,
  answers,
  async walk({ page, shell }) {
    const { check, until } = shell
    const diagnostics = p => {
      p.on('pageerror', err => console.log(err.message.slice(0, 180)))
      const seen = new Set()
      p.on('response', res => {
        const path = new URL(res.url()).pathname
        if (res.status() >= 400 && !seen.has(path)) {
          seen.add(path)
          console.log(res.status(), path)
        }
      })
      p.setDefaultTimeout(20000)
    }
    diagnostics(page)
    const net = await answersOf(server, USER.id, page.context())
    const drivePage = p => p.locator('.app-root[data-app="northstar.drive"]')
    const row = (p, name) => drivePage(p).locator('.drive-name').getByText(name, { exact: true })
    const openDrive = async p => {
      await p.goto(shell.origin + '/drive')
      await drivePage(p).locator('.drive-new').waitFor()
    }
    const find = name => [...server.rows.values()].find(file => !file.binned && file.name === name)
    const bytes = (file, rev) => server.bytes.get(file.revisions.get(rev).hash)
    const saved = async (cad, name, revision) => {
      await cad.status('synced').waitFor({ timeout: 30000 })
      const file = find(name)
      check(name + ' reached Drive at revision ' + revision, file?.head === revision, file?.head)
      return file
    }
    for (const format of ['dwg', 'dxf']) {
      const ext = format.toUpperCase()
      const name = 'Bản vẽ thử ' + ext
      await openDrive(page)
      await drivePage(page).locator('.drive-new').click()
      await drivePage(page).locator('.menu .item').filter({ hasText: 'Bản vẽ ' + ext + ' mới' }).click()
      let cad = await editor(page)
      check(ext + ' created from the Drive menu', (await cad.query()).length === 0)
      await cad.run('LINE 1,2 13,17')
      await cad.status('edited').waitFor()
      await cad.run('QSAVE')
      await page.locator('.disk-name input').waitFor()
      await page.locator('.disk-foot button[type="button"]').click()
      await cad.status('cancelled').waitFor()
      const dirty = await cad.inside.evaluate(async () => {
        const state = await window.ocsControl.request({ op: 'state' })
        return state.documents.find(tab => tab.id === state.document_id)?.dirty
      })
      check(ext + ' cancelling does not create a file or mark the drawing clean', dirty && !find(name))
      await cad.shortcut()
      await chooseName(page, name + '.' + format)
      const file = await saved(cad, name, 1)
      await page.waitForURL('**/cad/file-' + file.id)
      const first = bytes(file, 1)
      const head = new TextDecoder().decode(first.subarray(0, 128))
      check(ext + ' is a native drawing in the company store', file.kind === 'northstar.cad.' + format &&
        (format === 'dwg' ? /^AC\d{4}/ : /SECTION/).test(head), [file.kind, head.slice(0, 8)])
      await cad.button('drive').click()
      await row(page, name).click()
      cad = await editor(page)
      const one = await cad.query()
      check(ext + ' opens in CAD from the Drive list', one.length === 1 && hasLine(one))
      await cad.run('CIRCLE 4,5 2')
      await cad.inside.evaluate(async () => {
        const control = window.ocsControl
        const { document_id, revision } = await control.request({ op: 'state' })
        await control.request({ op: 'action', name: 'zoom_extents', document_id, revision, request_id: 'zoom' })
      })
      await cad.status('edited').waitFor()
      await cad.button('save').click()
      const changed = await saved(cad, name, 2)
      check(ext + ' keeps the original revision and file ID', changed.id === file.id &&
        changed.revisions.get(2).base === 1 && !changed.revisions.get(2).beside &&
        Buffer.from(first).equals(Buffer.from(bytes(changed, 1))) &&
        !Buffer.from(first).equals(Buffer.from(bytes(changed, 2))))
      await shell.shot(format + '-saved')
      const second = (await shell.elsewhere()).page
      diagnostics(second)
      await answersOf(server, USER.id, second.context())
      await openDrive(second)
      await row(second, name).click()
      const fresh = await editor(second)
      const two = await fresh.query()
      check(ext + ' reopens in a browser with no local copy', two.length === 2 && hasLine(two) &&
        two.some(e => e.type === 'Circle' && e.radius === 2 && JSON.stringify(e.center) === '[4,5,0]'), two)
      await second.context().close()
      await cad.button('drive').click()
      await row(page, name).waitFor()
      const uploaded = 'Tải lên ' + ext
      await drivePage(page).locator('input[type=file]').setInputFiles({
        name: uploaded + '.' + ext, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes(changed, 2)),
      })
      await row(page, uploaded).click()
      const imported = await editor(page)
      check(ext + ' upload is recognized, including uppercase suffix', (await imported.query()).length === 2)
      await imported.run('LINE 21,22 29,30')
      await imported.status('edited').waitFor()
      net.on = false
      await imported.shortcut()
      await imported.status('waiting').waitFor()
      check(ext + ' offline change is pending, not acknowledged by server', find(uploaded).head === 1)
      net.on = true
      await page.evaluate(() => window.dispatchEvent(new Event('online')))
      await saved(imported, uploaded, 2)
      await imported.button('drive').click()
      await row(page, uploaded).click()
      const edited = await (await editor(page)).query()
      check(ext + ' upload retains edits after reopening', edited.length === 3 && hasLine(edited) &&
        edited.some(e => JSON.stringify(e.end) === '[29,30,0]'))
      check(ext + ' did not create a duplicate while saving', await until(() =>
        [...server.rows.values()].filter(row => row.kind === file.kind).length === 2))
      const reopened = await editor(page)
      await reopened.button('open').click()
      await Promise.all([
        page.waitForEvent('framedetached', frame => frame === reopened.inside),
        page.locator('.disk-row-name').filter({ hasText: name }).first().dblclick(),
      ])
      await page.waitForURL('**/cad/file-' + file.id)
      const picked = await editor(page)
      check(ext + ' file picker loads the selected file', (await picked.query()).length === 2)
      await picked.run('LINE 31,33 37,38')
      await picked.status('edited').waitFor()
      await picked.button('copy').click()
      const copyName = 'Bản sao riêng ' + ext
      await chooseName(page, copyName)
      const copy = await saved(picked, copyName, 1)
      check(ext + ' Save a copy leaves the source unchanged', copy.id !== file.id && find(name).head === 2)
      await picked.button('drive').click()
      await row(page, copyName).click()
      check(ext + ' copy has its own edits', (await (await editor(page)).query()).length === 3)
    }
  },
}
const result = await runWalk({ chromium, app: apps[0], apps, components, walk, shots: resolve('dist/qa-drive'), say: console.log })
console.log(result.passed.length + ' passed, ' + result.failed.length + ' failed')
if (result.failed.length) process.exitCode = 1
