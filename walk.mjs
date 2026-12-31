/** The published walk runs with Home's private disk. The Drive walk also checks server revisions. */
export const longest = 180000

export async function editor(page) {
  const root = page.locator('.app-root[data-app="northstar.cad"]')
  const frame = root.locator('iframe[title="CAD"]:not([inert])')
  await frame.waitFor({ timeout: 30000 })
  const inside = await (await frame.elementHandle()).contentFrame()
  const request = payload => inside.evaluate(async payload => {
    const control = await window.ocsControl.ready
    const state = await control.request({ op: 'state' })
    const result = await control.request({
      ...payload, document_id: state.document_id, revision: state.revision,
      request_id: crypto.randomUUID(),
    })
    if (!result.ok) throw new Error(result.error)
    return result
  }, payload)
  return {
    inside,
    button: action => root.locator('[data-action="' + action + '"]'),
    status: label => root.locator('output[data-state="' + label + '"]'),
    run: cmd => request({ op: 'run', cmd }),
    query: async () => (await request({ op: 'query' })).entities,
    shortcut: async () => {
      await inside.evaluate(() => window.focus())
      await page.keyboard.press('Control+s')
    },
  }
}

export async function chooseName(page, name) {
  const input = page.locator('.disk-name input')
  await input.fill(name)
  await page.locator('.disk-foot button[type="submit"]').click()
  await input.waitFor({ state: 'detached' })
}

export function hasLine(entities) {
  return entities.some(e => e.type === 'Line' &&
    JSON.stringify(e.start) === '[1,2,0]' && JSON.stringify(e.end) === '[13,17,0]')
}

export async function walk({ page, shell }) {
  for (const format of ['dwg', 'dxf']) {
    await shell.open('/cad/new-' + format)
    let cad = await editor(page)
    await cad.run('LINE 1,2 13,17')
    await cad.status('edited').waitFor()
    await cad.shortcut()
    await chooseName(page, 'Mặt bằng ' + format)
    await cad.status('here').waitFor()
    await page.waitForURL(/\/cad\/file-/)
    await page.reload()
    cad = await editor(page)
    const entities = await cad.query()
    shell.check(format + ' reopens with the original endpoints', entities.length === 1 && hasLine(entities))
    await cad.run('CIRCLE 4,5 2')
    await cad.status('edited').waitFor()
    await cad.button('save').click()
    await cad.status('here').waitFor()
    await page.reload()
    const edited = await (await editor(page)).query()
    shell.check(format + ' keeps the edit in the same file', edited.length === 2 && hasLine(edited) &&
      edited.some(e => e.type === 'Circle' && e.radius === 2 && JSON.stringify(e.center) === '[4,5,0]'))
  }
}
