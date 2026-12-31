const splash = document.getElementById('loading')
const progress = splash.querySelector('progress')

// Capture before the canvas handles Ctrl+S with the user's local default format.
if (document.documentElement.hasAttribute('data-drive')) {
  window.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 's') return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (!event.repeat) parent.postMessage({ source: 'northstar-cad', type: 'save', copy: event.shiftKey }, window.origin)
  }, true)
}

async function binary() {
  const response = await fetch(new URL('./OpenCADStudio-a9af672c9d4a75c2_bg.wasm', import.meta.url))
  if (!response.ok) throw new Error('CAD engine HTTP ' + response.status)
  const size = Number(response.headers.get('content-length'))
  if (!size || response.headers.has('content-encoding')) return response
  let loaded = 0
  const stream = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      loaded += chunk.byteLength
      progress.value = 100 * loaded / size
      controller.enqueue(chunk)
    },
  }))
  return new Response(stream, { headers: { 'Content-Type': 'application/wasm' } })
}

try {
  const bindings = await import('./OpenCADStudio-f4997ea81c0fd55d.js')
  const wasm = await bindings.default({ module_or_path: await binary() })
  window.wasmBindings = bindings
  dispatchEvent(new CustomEvent('TrunkApplicationStarted', { detail: { wasm } }))
  const observer = new MutationObserver(done)
  function done() {
    if (!document.querySelector('canvas')) return
    observer.disconnect()
    splash.remove()
  }
  observer.observe(document.body, { childList: true, subtree: true })
  done()
} catch (error) {
  console.error('CAD startup failed', error)
  progress.remove()
  splash.querySelector('span').textContent = document.documentElement.lang === 'vi'
    ? 'Không thể mở CAD. Kiểm tra WebGL và kết nối, sau đó tải lại trang.'
    : 'CAD could not start. Check WebGL and your connection, then reload.'
}
