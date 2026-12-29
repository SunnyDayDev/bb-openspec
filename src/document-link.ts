import { classify } from './catalog.ts'

function slug(value: string) {
  return value.trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M}_\s-]/gu, '').replace(/\s+/g, '-')
}

export function headingIndex(outline: { label: string }[], fragment: string) {
  const wanted = slug(fragment)
  if (!wanted) return -1
  const used = new Map<string, number>()
  return outline.findIndex(({ label }) => {
    const base = slug(label)
    let name = base
    let suffix = used.get(base) ?? 0
    while (used.has(name)) name = base + '-' + ++suffix
    used.set(base, suffix)
    used.set(name, 0)
    return name === wanted
  })
}

export function destination(current: string | undefined, url: string) {
  const raw = url.startsWith('<') && url.endsWith('>') ? url.slice(1, -1) : url
  const hash = raw.indexOf('#')
  const relative = hash < 0 ? raw : raw.slice(0, hash)
  try {
    const fragment = hash < 0 ? '' : decodeURIComponent(raw.slice(hash + 1))
    if (!relative) return { path: current, fragment }
    if (!current || !classify(current)) return
    const parts = current.split('/').slice(0, -1)
    for (const rawPart of relative.split('/')) {
      if (rawPart === '.') continue
      if (rawPart === '..') {
        if (parts.length <= 1) return
        parts.pop()
        continue
      }
      const part = decodeURIComponent(rawPart)
      if (!part || part === '.' || part === '..' || /[\\/:?#\x00-\x1f\x7f]/.test(part)) return
      parts.push(part)
    }
    const path = parts.join('/')
    if (classify(path)) return { path, fragment }
  } catch {
    // Invalid percent encoding is not a relative path or heading.
  }
}
