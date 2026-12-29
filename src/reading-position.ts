import { useLayoutEffect, type RefObject } from 'react'

type Anchor = { label: string, offset: number }

const blocks = 'summary,p,pre,tr,li > span'

function nearby(article: HTMLElement) {
  const anchors: Anchor[] = []
  const top = article.getBoundingClientRect().top
  for (const block of Array.from(article.querySelectorAll(blocks))) {
    const rect = block.getBoundingClientRect()
    if (!rect.height || rect.bottom <= top) continue
    const label = block.textContent?.trim().slice(0, 100)
    if (label) anchors.push({ label, offset: rect.top - top })
    if (anchors.length === 3) break
  }
  return anchors
}

function recover(article: HTMLElement, anchors: Anchor[], fallback: number) {
  const top = article.getBoundingClientRect().top
  const candidates = Array.from(article.querySelectorAll(blocks))
  for (const anchor of anchors) {
    let best: number | undefined
    for (const block of candidates) {
      if (block.textContent?.trim().slice(0, 100) !== anchor.label) continue
      const rect = block.getBoundingClientRect()
      if (!rect.height) continue
      const position = article.scrollTop + rect.top - top - anchor.offset
      if (best === undefined || Math.abs(position - fallback) < Math.abs(best - fallback)) best = position
    }
    if (best !== undefined) return best
  }
  return fallback
}

export interface Bookmark {
  position?: {
    revision: string
    top: number
    folded: Set<number>
    anchors: Anchor[]
  }
}

export function useReadingPosition(ref: RefObject<HTMLElement | null>, revision: string, bookmark?: Bookmark) {
  useLayoutEffect(() => {
    if (!bookmark) return
    const article = ref.current!
    const sections = article.querySelectorAll('details')
    const saved = bookmark.position
    if (saved?.revision === revision) {
      sections.forEach((section, index) => { section.open = !saved.folded.has(index) })
    }
    if (saved) {
      const top = saved.revision === revision ? saved.top : recover(article, saved.anchors, saved.top)
      article.scrollTop = Math.max(0, Math.min(top, article.scrollHeight - article.clientHeight))
    }
    return () => {
      const folded = new Set<number>()
      sections.forEach((section, index) => {
        if (!section.open) folded.add(index)
      })
      bookmark.position = { revision, top: article.scrollTop, folded, anchors: nearby(article) }
    }
  }, [ref, revision, bookmark])
}
