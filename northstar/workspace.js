import { Drawing, pathFor } from './drive.js'

const messages = {
  loading: ['Đang mở…', 'Opening…'],
  new: ['Bản vẽ mới', 'New drawing'],
  open: ['Mở từ Drive', 'Open from Drive'],
  import: ['Nhập tệp cũ', 'Import old file'],
  legacy: ['Sao chép DWG/DXF đã tải lên Drive trước khi cài CAD', 'Copy a DWG/DXF uploaded to Drive before CAD was installed'],
  save: ['Lưu', 'Save'],
  copy: ['Lưu bản sao', 'Save a copy'],
  copied: ['Bản sao', 'Copy'],
  unsaved: ['Chưa lưu', 'Unsaved'],
  edited: ['Có thay đổi chưa lưu', 'Unsaved changes'],
  newer: ['Drive đã nhận bản trước. Còn thay đổi mới cần lưu.', 'Previous version saved on Drive. Save the newer changes.'],
  saving: ['Đang lưu…', 'Saving…'],
  waiting: ['Đã lưu trên máy, chờ đồng bộ Drive', 'Saved locally, waiting for Drive'],
  here: ['Đã lưu trên máy', 'Saved on this device'],
  synced: ['Đã lưu trên Drive', 'Saved on Drive'],
  leave: ['Bỏ thay đổi chưa lưu để chuyển bản vẽ?', 'Discard unsaved changes and leave?'],
  stale: ['Tệp đã thay đổi ở nơi khác. Hãy lưu bản sao.', 'File changed elsewhere. Save a copy.'],
  invalid: ['Không đúng định dạng DWG/DXF.', 'Invalid DWG/DXF file.'],
  failed: ['Không thể mở bản vẽ. Kiểm tra tệp và thử lại.', 'Cannot open drawing. Check the file and retry.'],
  refused: ['Chưa lưu được. Hãy thử lại hoặc lưu bản sao.', 'Save failed. Retry or save a copy.'],
  cancelled: ['Đã hủy lưu', 'Save cancelled'],
  pending: ['Drive chưa nhận tệp. Bản trên máy vẫn còn.', 'Drive refused the file. The local copy remains.'],
  tab: ['Chỉ mở một bản vẽ từ Drive khi lưu. Kiểm tra các thẻ trong CAD.', 'Keep only the Drive drawing open to save. Check your CAD tabs.'],
  name: ['Tên tệp không hợp lệ.', 'Invalid file name.'],
  'no-room': ['Hết dung lượng lưu trữ.', 'Storage is full.'],
  'browser-full': ['Bộ nhớ trình duyệt đã đầy.', 'Browser storage is full.'],
  'read-only': ['Chỉ đọc', 'Read only'],
  'not-found': ['Không tìm thấy tệp trên Drive.', 'File not found on Drive.'],
  'too-large': ['Tệp vượt giới hạn dung lượng.', 'File exceeds the size limit.'],
  offline: ['Cần kết nối để tải tệp này từ Drive.', 'Connect to Drive to open this file.'],
}

const styles = [
  ':host{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;background:#191d23;color:#edf1f7;font:13px system-ui}',
  'iframe{display:block;flex:1;min-height:0;width:100%;border:0;background:#171e28}',
  'header{display:flex;align-items:center;flex-wrap:wrap;gap:6px;background:#202833;padding:7px 12px;border-bottom:1px solid #414751}',
  'strong{color:#56c8ff;font-size:16px;letter-spacing:.05em;margin-right:8px}',
  'span{flex:1;min-width:96px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin:0 6px}',
  'output{color:#b5c4d7;margin-right:6px;font-size:12px}output[data-error]{color:#ffbd8e}',
  'button{font:inherit;font-weight:500;background:#323e4d;color:inherit;padding:6px 10px;border:1px solid transparent;border-radius:5px;cursor:pointer}',
  'button[data-action=save]{background:#66cfff;color:#0a2235;font-weight:650}',
  'button:disabled{opacity:.48;cursor:default}button:enabled:hover{border-color:#8ac9fa}',
].join('\n')

export function workspace(host, shadow, initialPath, srcdoc) {
  const { disk, navigation, signal } = host
  const t = key => messages[key]?.[host.locale.startsWith('vi') ? 0 : 1] ?? ''
  const element = (tag, parent, label) => {
    const el = document.createElement(tag)
    if (label) el.textContent = label
    parent.append(el)
    return el
  }
  const life = new AbortController()
  const listen = (obj, name, fn) => obj.addEventListener(name, fn, { signal: life.signal })
  element('style', shadow, styles)
  const bar = element('header', shadow)
  element('strong', bar, 'CAD')
  const button = (action, label, fn) => {
    const b = element('button', bar, label)
    b.dataset.action = action
    b.type = 'button'
    listen(b, 'click', fn)
    return b
  }
  let current
  const go = path => {
    if (current.busy || (current.dirty && !window.confirm(t('leave')))) return
    current.dirty = false
    if (path === current.drawing?.path) start(path)
    else navigation.go(path)
  }
  button('drive', 'Drive', () => go('/drive'))
  const newDwg = button('dwg', '+ DWG', () => go('/cad/new-dwg'))
  const newDxf = button('dxf', '+ DXF', () => go('/cad/new-dxf'))
  const pick = button('open', t('open'), async () => {
    const session = current
    try {
      const file = await disk.pickFile()
      if (file && active(session)) go(pathFor(file.id))
    } catch (error) {
      problem(session, error, 'failed')
    }
  })
  // Before CAD was installed, uploads were plain files. Home can hand us
  // exactly one chosen attachment, never the right to overwrite the original.
  const legacy = disk.pickAttachment && disk.pickPlace && button('import', t('import'), async () => {
    const s = current
    s.busy = true
    show(s)
    let created
    try {
      const source = await disk.pickAttachment()
      if (!source || !active(s)) return
      const match = /^(.+)\.(dwg|dxf)$/i.exec(source.name)
      if (!match) return problem(s, null, 'invalid')
      const format = match[2].toLowerCase()
      const draft = new Drawing(host, '/cad/new-' + format)
      const place = await disk.pickPlace(match[1])
      if (place && active(s)) created = await draft.write(source.bytes, format, place)
    } catch (error) {
      problem(s, error, 'refused')
    } finally {
      finish(s)
    }
    if (created && active(s)) go(pathFor(created.id))
  })
  if (legacy) legacy.title = t('legacy')
  const name = element('span', bar)
  const status = element('output', bar)
  status.setAttribute('role', 'status')
  const save = button('save', t('save'), () => requestSave(current, false))
  const copy = button('copy', t('copy'), () => requestSave(current, true))
  const active = s => s === current && !life.signal.aborted
  const post = (s, type, fields, transfer = []) => {
    if (active(s)) s.frame?.contentWindow?.postMessage({ source: 'opencadstudio-host', type, ...fields }, location.origin, transfer)
  }
  const show = s => {
    if (!active(s)) return
    const d = s.drawing
    const file = d?.file
    const blocked = d?.blocked
    const title = file?.name || t('new')
    name.textContent = name.title = (s.dirty ? '• ' : '') + title + (d?.format ? '.' + d.format : '')
    const label = s.error || (s.busy ? 'saving' : !s.ready ? 'loading' : blocked ||
      (s.dirty ? 'edited' : !file ? 'unsaved' : file.notTaken ? 'pending' : file.waitingSince != null ? 'waiting' :
        file.store === 'company' ? 'synced' : 'here'))
    status.dataset.state = label
    const newer = label === 'edited' && s.savedWhileDirty && file?.store === 'company' &&
      !file.notTaken && file.waitingSince == null
    status.textContent = t(newer ? 'newer' : label)
    status.toggleAttribute('data-error', !!s.error || ['pending', 'stale', 'not-found'].includes(label))
    newDwg.disabled = newDxf.disabled = s.busy || host.entitlements.access() !== 'full'
    pick.disabled = s.busy || !disk.pickFile
    if (legacy) legacy.disabled = newDwg.disabled || s.dirty
    save.disabled = !s.ready || s.busy || !!blocked
    copy.disabled = !s.ready || s.busy || blocked === 'read-only' || !disk.pickPlace
    if (s.frame) s.frame.inert = !s.ready
  }

  function problem(s, error, fallback) {
    if (!active(s) || error?.code === 'closing') return
    s.error = Object.hasOwn(messages, error?.code) ? error.code : fallback
    show(s)
  }

  async function state(s) {
    const control = await s.frame.contentWindow.ocsControl.ready
    const snapshot = await control.request({ op: 'state' }, { timeoutMs: 5000 })
    if (!snapshot.ok) throw new Error('Cannot query CAD state')
    return snapshot
  }

  // Native Save messages have no tab id. Never overwrite a Drive drawing
  // if a second tab could have supplied these bytes instead.
  function singleDrawing(snapshot, expected) {
    const tabs = snapshot.documents.filter(tab => !tab.start)
    if (tabs.length !== 1 || tabs[0].id !== snapshot.document_id ||
        (expected != null && tabs[0].id !== expected)) throw Object.assign(new Error('tab'), { code: 'tab' })
    return tabs[0]
  }

  async function opened(s) {
    let snapshot = await state(s)
    const id = singleDrawing(snapshot).id
    // The first canvas layout initializes the camera. A snapshot taken before
    // that point can never pass the engine's camera check on acknowledgement.
    const deadline = performance.now() + 5000
    while (active(s) && performance.now() < deadline && snapshot.viewport_size?.some(size => size === 0)) {
      await new Promise(resolve => requestAnimationFrame(resolve))
      if (!active(s)) return
      snapshot = await state(s)
    }
    if (!active(s)) return
    const tab = singleDrawing(snapshot, id)
    s.tab = tab.id
    s.ready = true
    s.dirty = tab.dirty
    clearTimeout(s.timeout)
    show(s)
    s.frame.contentWindow.focus()
  }

  async function launch(s) {
    const d = s.drawing
    if (d.file) {
      const buffer = s.bytes.byteOffset === 0 && s.bytes.byteLength === s.bytes.buffer.byteLength
        ? s.bytes.buffer : s.bytes.slice().buffer
      s.bytes = null
      post(s, 'ocs:open', { name: d.file.name + '.' + d.format, readOnly: d.blocked === 'read-only', buffer }, [buffer])
    } else {
      const { document_id, revision } = await state(s)
      const reply = await s.frame.contentWindow.ocsControl.request({
        op: 'new', document_id, revision, request_id: 'drive-new',
      })
      if (!reply.ok) throw new Error('Cannot create a drawing')
      // A nameless Open CAD Studio drawing defaults to DWG for native QSAVE.
      // Give the DXF tab the engine's own empty DXF template before the first edit.
      // This never writes a file to the disk or marks user changes as saved.
      if (d.format === 'dxf') {
        const blank = await state(s)
        const name = t('new') + '.dxf'
        const saved = await s.frame.contentWindow.ocsControl.request({
          op: 'save', document_id: blank.document_id, revision: blank.revision, request_id: 'drive-template',
          name, target_format: 'dxf', target_version: 'AC1032',
        })
        if (!saved.ok || !saved.result.data_base64) throw new Error('Cannot initialize DXF')
        const buffer = Uint8Array.from(atob(saved.result.data_base64), c => c.charCodeAt(0)).buffer
        post(s, 'ocs:open', { name, readOnly: false, buffer }, [buffer])
      } else {
        await opened(s)
      }
    }
  }

  function finish(s) {
    clearTimeout(s.timeout)
    s.busy = false
    s.pending = null
    show(s)
  }

  async function choosePlace(suggested) {
    const place = await disk.pickPlace(suggested)
    if (!place) throw Object.assign(new Error('cancelled'), { code: 'cancelled' })
    return place
  }

  async function requestSave(s, asCopy) {
    if (!active(s) || !s.ready || s.busy || (asCopy ? copy : save).disabled) return
    s.error = ''
    s.busy = true
    show(s)
    try {
      const d = s.drawing
      let destination
      // Save the drawing and view at confirmation time. The native save
      // snapshot includes the camera and can become stale inside the picker.
      if (!d.file || asCopy) {
        singleDrawing(await state(s), s.tab)
        if (!active(s)) return
        destination = await choosePlace(d.file ? d.file.name + ' - ' + t('copied') : t('new'))
        if (!active(s)) return
      }
      const snapshot = await state(s)
      singleDrawing(snapshot, s.tab)
      if (!active(s)) return
      if (!destination && d.blocked) throw Object.assign(new Error(d.blocked), { code: d.blocked })
      s.pending = { destination }
      post(s, 'ocs:request-save', { format: d.format })
      s.timeout = setTimeout(() => {
        problem(s, null, 'refused')
        finish(s)
      }, 90000)
    } catch (error) {
      problem(s, error, 'refused')
      finish(s)
    }
  }

  async function persist(s, { buffer, format, saveId, name: proposed }) {
    const d = s.drawing
    clearTimeout(s.timeout)
    const requested = s.pending
    s.busy = true
    s.error = ''
    show(s)
    const oldPath = d.path
    try {
      singleDrawing(await state(s), s.tab)
      if (!active(s)) return
      if ((requested || !d.file) && format !== d.format) throw Object.assign(new Error('invalid'), { code: 'invalid' })
      let destination = requested?.destination
      // Native QSAVE / Save As already supplied bytes. Never redirect them
      // to a different drawing or overwrite the original on a format change.
      if (!requested && (!d.file || format !== d.format || proposed !== s.editorName)) {
        const suggested = d.file && proposed !== s.editorName ? proposed.replace(/\.(dwg|dxf)$/i, '') :
          (d.file ? d.file.name + ' - ' + t('copied') : t('new'))
        destination = await choosePlace(suggested)
        if (!active(s)) return
        singleDrawing(await state(s), s.tab)
        if (!active(s)) return
      }
      const file = await d.write(new Uint8Array(buffer), format, destination)
      if (!active(s)) return
      s.editorName = file.name + '.' + format
      // Only the engine can tell whether this saveId still matches the live
      // drawing. A Drive acknowledgement alone must never clear the leave guard.
      s.savedWhileDirty = s.dirty
      post(s, 'ocs:saved', { saveId, ok: true, name: s.editorName })
      if (oldPath !== d.path) navigation.go(d.path, { replace: true })
    } catch (error) {
      problem(s, error, 'refused')
      post(s, 'ocs:saved', { saveId, ok: false, error: t(s.error) })
    } finally {
      finish(s)
    }
  }

  async function receive(event) {
    const s = current
    if (event.origin !== location.origin || !s?.frame || event.source !== s.frame.contentWindow) return
    const message = event.data
    if (message?.source === 'northstar-cad' && message.type === 'save') return requestSave(s, message.copy)
    if (message?.source !== 'opencadstudio-embed') return
    try {
      switch (message.type) {
        case 'ocs:ready':
          if (!s.started) {
            s.started = true
            await launch(s)
          }
          break
        case 'ocs:loaded':
          if (!s.ready) {
            s.editorName = message.name
            await opened(s)
          }
          break
        case 'ocs:dirty':
          s.dirty = message.dirty
          if (!s.dirty) s.savedWhileDirty = false
          show(s)
          break
        case 'ocs:save':
          if (!s.ready || s.writing || (s.busy && !s.pending) || !(message.buffer instanceof ArrayBuffer)) {
            post(s, 'ocs:saved', { saveId: message.saveId, ok: false, error: t('refused') })
            return
          }
          s.writing = persist(s, message)
          await s.writing
          s.writing = null
          break
        case 'ocs:error':
          if (message.code !== 'host_save_failed') {
            problem(s, null, s.ready ? 'refused' : 'failed')
            if (!s.writing) finish(s)
          }
          break
      }
    } catch (error) {
      problem(s, error, s.ready ? 'refused' : 'failed')
    }
  }

  async function start(path) {
    clearTimeout(current?.timeout)
    current?.frame?.remove()
    const s = current = { ready: false, busy: false, dirty: false }
    try {
      const d = s.drawing = new Drawing(host, path)
      show(s)
      if (!d.route.id && d.blocked) return problem(s, { code: d.blocked })
      s.bytes = await d.open()
      if (!active(s)) return
      s.frame = document.createElement('iframe')
      s.frame.title = 'CAD'
      s.frame.inert = true
      s.frame.srcdoc = srcdoc
      s.timeout = setTimeout(() => problem(s, null, 'failed'), 90000)
      shadow.append(s.frame)
    } catch (error) {
      problem(s, error, 'failed')
    }
  }

  listen(window, 'message', receive)
  listen(window, 'beforeunload', e => {
    if (current.dirty || current.busy) {
      e.preventDefault()
      e.returnValue = true
    }
  })
  listen(window, 'keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 's') return
    event.preventDefault()
    if (!event.repeat) void requestSave(current, event.shiftKey)
  })
  const stop = disk.watch(change => {
    current?.drawing?.observe(change)
    if (current) show(current)
  })
  function close() {
    if (life.signal.aborted) return
    life.abort()
    stop()
    clearTimeout(current?.timeout)
    shadow.replaceChildren()
  }
  listen(signal, 'abort', close)
  void start(initialPath)
  return {
    navigate({ path }) {
      if (path === current.drawing?.path) return
      if (current.busy || (current.dirty && !window.confirm(t('leave')))) {
        navigation.go(current.drawing.path, { replace: true })
        return
      }
      void start(path)
    },
    async unmount() {
      await current?.writing
      close()
    },
  }
}
