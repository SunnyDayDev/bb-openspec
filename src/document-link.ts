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
