import { createElement as h, useState } from 'react'
import { messages } from './messages.ts'

const labels = messages().review
type Copy = (content: { text: string }) => Promise<boolean>

export function CopyQuote({ quote, copy }: { quote: string, copy: Copy }) {
  const [notice, setNotice] = useState('')
  async function write() {
    setNotice('')
    try {
      setNotice(await copy({ text: quote }) ? labels.copied : labels.copyFailed)
    } catch {
      setNotice(labels.copyFailed)
    }
  }
  return h('div', { className: 'flex items-center gap-1' },
    h('button', { type: 'button', onMouseDown: event => event.preventDefault(), onClick: write }, labels.copy),
    notice && h('span', { role: 'status' }, notice))
}
