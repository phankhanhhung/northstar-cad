// Source: northstar-components/packages/graphics-bar/file-bar.js.
// Distributed unchanged in the three standalone graphics adapters.
// The app owns the controls, their handlers and every persistence decision.
export function fileBar(header, { name, status, save, drafts, actions, locale, signal }) {
  const make = (tag, className) => {
    const el = document.createElement(tag)
    el.className = className
    if (tag === 'button') el.type = 'button'
    return el
  }
  const style = make('style', 'file-styles')
  style.textContent = css
  const row = make('div', 'file-row')
  const title = make('button', 'file-title')
  const detail = make('div', 'file-detail')
  detail.popover = 'auto'
  title.popoverTargetElement = detail
  const full = make('b', 'file-long')
  const info = make('div', 'file-info')
  detail.append(full, info)
  title.append(name)
  const menu = make('button', 'file-toggle')
  const commands = make('div', 'file-actions')
  commands.setAttribute('role', 'group')
  commands.append(...actions.filter(Boolean))
  menu.popoverTargetElement = commands
  status.classList.add('file-state')
  save.classList.add('file-save')
  row.append(title, status)
  if (drafts) {
    drafts.classList.add('file-drafts')
    row.append(drafts)
  }
  row.append(menu, commands, save)
  header.classList.add('ns-file')
  header.replaceChildren(style, row, detail)
  const language = value => {
    const vi = value?.startsWith('vi')
    header.lang = vi ? 'vi' : 'en'
    header.setAttribute('aria-label', vi ? 'Tài liệu' : 'Document')
    title.title = vi ? 'Tên tệp và trạng thái lưu' : 'File name and save status'
    title.setAttribute('aria-label', title.title)
    menu.textContent = vi ? 'Tệp' : 'File'
    commands.setAttribute('aria-label', vi ? 'Lệnh tệp' : 'File actions')
  }
  language(locale)
  function describe() {
    if (!detail.matches(':popover-open')) return
    full.textContent = name.textContent
    info.textContent = [...status.childNodes].map(n => n.textContent.trim()).filter(Boolean).join(' · ')
  }
  const changes = new MutationObserver(describe)
  changes.observe(name, { childList: true, subtree: true, characterData: true })
  changes.observe(status, { childList: true, subtree: true, characterData: true })
  function place(panel, anchor, right) {
    const r = anchor.getBoundingClientRect()
    const bottom = r.bottom + 4
    panel.style.top = bottom + 'px'
    panel.style.maxHeight = Math.max(0, window.innerHeight - bottom - 6) + 'px'
    const w = Math.min(right ? 248 : 376, header.clientWidth - 12, window.innerWidth - 12)
    panel.style.width = w + 'px'
    const bounds = header.getBoundingClientRect()
    panel.style.left = Math.max(6, Math.min(window.innerWidth - w - 6,
      right ? bounds.right - w - 6 : bounds.left + 6)) + 'px'
  }
  detail.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') {
      place(detail, title, false)
      full.textContent = name.textContent
      info.textContent = status.innerText
    }
  })
  commands.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') place(commands, menu, true)
  })
  // Save and export handlers can disable their own button synchronously.
  // Dismiss on the way in, before the busy state changes which buttons match.
  commands.addEventListener('click', event => {
    if (event.target.closest('button:enabled') && commands.matches(':popover-open')) commands.hidePopover()
  }, { capture: true })
  // Use the width actually available inside Home (rail, split view and docks).
  // Switch the same nodes between inline and popover so focus, access checks,
  // local drafts and in-flight actions never depend on a second set of buttons.
  function resize() {
    const compact = header.clientWidth < 1050
    if (compact !== commands.hasAttribute('popover')) {
      if (commands.matches(':popover-open')) commands.hidePopover()
      if (compact) commands.popover = 'auto'
      else {
        commands.removeAttribute('popover')
        commands.removeAttribute('style')
      }
    }
    menu.hidden = !compact
    if (detail.matches(':popover-open')) place(detail, title, false)
    if (commands.matches(':popover-open')) place(commands, menu, true)
  }
  // Switching to popover can change the height we just observed. Defer
  // those writes to the next frame, including resize bursts in WebKit.
  let frame = null
  const size = new ResizeObserver(() => {
    if (frame !== null) return
    frame = requestAnimationFrame(() => {
      frame = null
      resize()
    })
  })
  size.observe(header)
  resize()
  signal.addEventListener('abort', () => {
    size.disconnect()
    changes.disconnect()
    if (frame !== null) cancelAnimationFrame(frame)
  }, { once: true })
  return language
}

const css = `
header.ns-file{container:file / inline-size;display:block;flex:none;min-width:0;padding:0;border:0;border-bottom:1px solid #40434a;background:#202328;color:#f4f5fa;font:500 13px system-ui,sans-serif;color-scheme:dark}
.ns-file *{box-sizing:border-box}
.ns-file [hidden]{display:none!important}
.ns-file .file-row,.ns-file .file-actions:not([popover]){display:flex;align-items:center;gap:6px}
.ns-file .file-row{min-height:40px;padding:5px 10px}
.ns-file button,.ns-file select{display:flex;align-items:center;justify-content:center;flex:none;min-height:30px;font:inherit;line-height:1.35;background:#30343c;border:1px solid #454b56;color:inherit;border-radius:6px;padding:4px 9px;cursor:pointer;white-space:nowrap}
.ns-file button:enabled:hover,.ns-file select:enabled:hover{background:#414754}
.ns-file :is(button,select):focus-visible{outline:2px solid #abb8ff;outline-offset:1px}
.ns-file :disabled{opacity:.58;cursor:default}
.ns-file button.file-title{background:none;border-color:transparent;min-width:0;flex:0 1 auto;max-width:32%;gap:9px;padding-inline:6px}
.ns-file .file-title>*{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:inherit;font-weight:650;letter-spacing:0;color:inherit;margin:0}
.ns-file .file-title:after,.ns-file .file-toggle:after{content:'';width:6px;height:6px;flex:none;transform:translateY(-1px) rotate(45deg);border:solid currentColor;border-width:0 1.5px 1.5px 0;opacity:.8}
.ns-file .file-toggle{gap:8px}
.ns-file .file-state{min-width:0;flex:1 0 142px;margin:0 4px;padding:0;font-size:12px;line-height:1.4;color:#c0cada;overflow-wrap:anywhere}
.ns-file .file-state>span:not(:empty){display:block}
.ns-file :is([data-state=synced],[data-state=saved],[data-state=local],[data-state=here]){color:#98e0c2}
.ns-file :is([data-error],[data-state=edited],[data-state=dirty],[data-state=waiting],[data-state=pending],[data-state=stale],[data-state=conflict],[data-state=error],[data-state=refused],[data-png=error],[data-png=waiting]){color:#ffd399}
.ns-file .file-drafts{color:#ffda9d;max-width:145px;overflow:hidden;text-overflow:ellipsis}
.ns-file button.file-save{font-weight:650;color:#fff;background:#6056dc;border-color:#8178ed;padding-inline:15px}
.ns-file button.file-save:hover:enabled{background:#5046be}
.ns-file [popover]{position:fixed;inset:auto;margin:0;overflow:auto;border:1px solid #555d6b;border-radius:9px;padding:5px;background:#252932;color:#f4f5fa;font:inherit;box-shadow:0 6px 24px #070b184d}
.ns-file .file-detail{padding:14px;overflow-wrap:anywhere;white-space:pre-wrap;line-height:1.5}
.ns-file .file-info{margin-top:5px;color:#c5cfde}
.ns-file .file-actions[popover] button{width:100%;max-width:none;min-height:38px;justify-content:flex-start;border-color:transparent;background:transparent;padding-inline:12px}
.ns-file .file-actions[popover] button:enabled:hover{background:#414754}
@container file (max-width:1049px){
 .ns-file .file-actions:not([popover]){display:none}
 .ns-file .file-title{max-width:45%}
}
@container file (max-width:680px){
 .ns-file .file-row{padding:4px 6px;flex-wrap:wrap;gap:3px 5px}
 .ns-file button.file-title{flex:1 1 40px;max-width:none;justify-content:flex-start;padding-inline:2px}
 .ns-file button.file-save{padding-inline:10px}
 .ns-file .file-state{order:3;flex:1 0 100%;margin:0;padding-inline:3px;font-size:11.5px}
 .ns-file .file-drafts{max-width:118px;font-size:12px;padding-inline:5px}
}
@container file (max-width:440px){
 .ns-file button.file-title{flex-basis:calc(100% - 144px)}
 .ns-file .file-drafts{order:2;max-width:45%}
 .ns-file .file-row:has(.file-drafts:not([hidden])) .file-state{flex:1 1 45%}
}
`
