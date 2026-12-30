import {
  experimental_promptMentionClipboardAttributes as attributes,
  experimental_readPromptMentionClipboard as read,
} from '@get-bb/plugin-sdk/app'
import { portableMarker } from './draft-review.ts'
import { decodeSnapshot } from './snapshot.ts'

export function importPills(html: string) {
  if (!html.includes('data-prompt-mention')) return
  const template = document.createElement('template')
  template.innerHTML = html
  let changed = false
  for (const element of Array.from(template.content.querySelectorAll('[data-prompt-mention]'))) {
    const pill = read(element)
    const m = pill?.mention
    if (m?.kind !== 'plugin' || m.pluginId !== 'openspec' || m.provider !== 'review') continue
    const note = decodeSnapshot(m.id)
    if (!note && /^v[123]\./.test(m.id)) continue
    if (!note || portableMarker(note).label !== m.label || pill?.text !== '@' + m.label) throw Error()
    const marker = portableMarker({ ...note, id: crypto.randomUUID() })
    for (const [name, value] of Object.entries(attributes(marker, '@' + marker.label))) {
      element.setAttribute(name, value)
    }
    changed = true
  }
  if (changed) return template.innerHTML
}

// Let BB handle selection replacement, rich text and undo in one native edit.
export function listenForPaste(root: HTMLElement, failed: () => void) {
  function paste(event: ClipboardEvent) {
    const data = event.clipboardData
    if (!data || event.defaultPrevented || (event.target as HTMLElement).closest('[contenteditable=true]')?.closest('[data-app-composer]') !== root) return
    const html = data.getData('text/html')
    if (!html.includes('data-prompt-mention')) return
    try {
      const updated = importPills(html)
      if (!updated) return
      const transfer = new DataTransfer()
      for (const type of data.types) {
        if (type !== 'Files') transfer.setData(type, type === 'text/html' ? updated : data.getData(type))
      }
      for (const file of Array.from(data.files)) transfer.items.add(file)
      event.preventDefault()
      event.stopImmediatePropagation()
      window.removeEventListener('paste', paste, true)
      try {
        event.target!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }))
      } finally {
        window.addEventListener('paste', paste, true)
      }
    } catch {
      event.preventDefault()
      event.stopImmediatePropagation()
      failed()
    }
  }
  window.addEventListener('paste', paste, true)
  return () => window.removeEventListener('paste', paste, true)
}
