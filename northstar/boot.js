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
  const response = await fetch(new URL('./OpenCADStudio_bg.wasm.gz', import.meta.url))
  if (!response.ok) throw new Error('CAD engine HTTP ' + response.status)
  const size = Number(response.headers.get('content-length'))
  let stream = response.body
  // WebKit can terminate the page while a large network stream flows
  // through the progress transform, gzip decoder and WASM compiler.
  // Finish reading the compressed response first. Keep the decompressed
  // module streaming, without allocating a second full-size ArrayBuffer.
  const webkit = /AppleWebKit\//.test(navigator.userAgent) && !/(?:Chrome|Chromium|Edg)\//.test(navigator.userAgent)
  if (webkit) {
    progress.removeAttribute('value')
    stream = (await response.blob()).stream()
  } else if (size && !response.headers.has('content-encoding')) {
    let loaded = 0
    stream = stream.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        loaded += chunk.byteLength
        progress.value = 100 * loaded / size
        controller.enqueue(chunk)
      },
    }))
  }
  // The .gz is a packaged asset, independent of HTTP transfer compression.
  return new Response(stream.pipeThrough(new DecompressionStream('gzip')), {
    headers: { 'Content-Type': 'application/wasm' },
  })
}

try {
  const bindings = await import('./OpenCADStudio.js')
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
