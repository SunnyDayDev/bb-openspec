import { useLayoutEffect, type RefObject } from 'react'

export interface Bookmark {
  position?: {
    revision: string
    top: number
    folded: Set<number>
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
      article.scrollTop = saved.top
    }
    return () => {
      const folded = new Set<number>()
      sections.forEach((section, index) => {
        if (!section.open) folded.add(index)
      })
      bookmark.position = { revision, top: article.scrollTop, folded }
    }
  }, [ref, revision, bookmark])
}
