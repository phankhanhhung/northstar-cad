// The local Home and Drive bundles stay in the existing Drive checkout.
import { readFileSync, existsSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const drive = resolve(process.env.DRIVE_REPO ?? '../northstar-drive')
export const load = path => import(pathToFileURL(join(drive, path)).href)
const kit = process.env.TEST_SHELL ? resolve(process.env.TEST_SHELL) : join(drive, 'node_modules/@northstar/test-shell')
export const { USER, runWalk, serveShell } = await import(pathToFileURL(join(kit, 'src/index.mjs')).href)
export const { withDrive, answersOf } = await load('test/played.mjs')

export function home({ preview = false } = {}) {
  const apps = [preview ? resolve('dist-remote') : resolve('dist/version'), join(drive, 'dist/version')]
    .map((folder, i) => ({
      folder, manifest: JSON.parse(readFileSync(join(preview && !i ? '.' : folder, 'manifest.json'), 'utf8')),
    }))
  return {
    apps,
    components: {
      async get(key) {
        const root = join(drive, '.northstar/components')
        const file = resolve(root, key)
        if (!file.startsWith(root + sep) || !existsSync(file)) return null
        return readFileSync(file)
      },
    },
    session: session => withDrive({
      ...session, catalogue: session.catalogue.filter(row => apps.some(app => app.manifest.id === row.id)),
      files: session.files.filter(row => row.app === 'northstar.cad'),
    }, !preview),
    answers: { 'POST /api/x/org.people/1/get': () => ({ people: [USER] }) },
  }
}

if (process.argv.includes('--preview')) {
  const server = await serveShell({ ...home({ preview: true }), port: Number(process.env.CAD_PORT ?? 5188) })
  console.log('Drive + CAD (local test profile, browser storage): ' + server.origin + '/drive')
  process.once('SIGINT', () => server.close())
}
