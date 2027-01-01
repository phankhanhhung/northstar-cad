import { workspace } from './workspace.js'

const engine = new URL('./engine/', import.meta.url).href

// Keep the editor's canvas, keyboard shortcuts and global WASM state in its own window.
function editor(vi, drive = false) {
  const base = engine.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
  return `<!doctype html>
<html lang="${vi ? 'vi' : 'en'}"${drive ? ' data-drive' : ''}>
<head>
  <meta charset="utf-8">
  <base href="${base}">
  <title>CAD</title>
  <style>
    html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#171e28;color:#edf4ff;font:14px system-ui}
    canvas{display:block;touch-action:none}
    #loading,#ifc-placement:not(:empty){position:fixed;inset:0;z-index:10;display:grid;place-content:center;justify-items:center;gap:14px;background:#171e28}
    #ifc-placement:not(:empty){cursor:progress;background:#101927aa}
    #loading strong{font-size:28px;letter-spacing:1px}
    #loading small{color:#b8c8da}
    #loading progress{width:240px;accent-color:#42bbff}
  </style>
</head>
<body>
  <div id="ifc-placement" role="status"></div>
  <div id="loading" role="status">
    <img src="${base}logo.svg" width="68" height="68" alt="">
    <strong>CAD</strong>
    <small>Open CAD Studio · v2026.53</small>
    <progress max="100" aria-label="${vi ? 'Đang tải' : 'Loading'}"></progress>
    <span>${drive ? (vi ? 'Đang mở bản vẽ…' : 'Opening drawing…') :
    (vi ? 'Bản vẽ được lưu trên máy của bạn.' : 'Drawings are saved on your device.')}</span>
  </div>
  <script defer src="${base}ocs-control.js"></script>
  <script type="module" src="${base}boot.js"></script>
</body>
</html>`
}

export default {
  mount(host, target, route) {
    const shadow = target.attachShadow({ mode: 'open' })
    const vi = host.locale?.startsWith('vi')
    if (host.disk && !host.signal.aborted) return workspace(host, shadow, route.path, editor(vi, true))
    const style = document.createElement('style')
    style.textContent = ':host{display:flex;flex:1;min-width:0;min-height:0}iframe{display:block;flex:1;min-width:0;width:100%;border:0}'
    shadow.append(style)
    if (host.entitlements.access() === 'full' && !host.signal.aborted) {
      const frame = document.createElement('iframe')
      frame.title = 'CAD'
      frame.srcdoc = editor(vi)
      shadow.append(frame)
    } else {
      const notice = document.createElement('p')
      notice.textContent = vi ? 'Cần quyền chỉnh sửa để mở CAD.' : 'CAD requires edit access.'
      shadow.append(notice)
    }
    const unmount = () => shadow.replaceChildren()
    host.signal.addEventListener('abort', unmount, { once: true })
    return { unmount }
  },
}
