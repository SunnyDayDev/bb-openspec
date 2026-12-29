import type { Annotation } from './annotation.ts'
import type { sourceMap } from './selection.ts'

type Source = ReturnType<typeof sourceMap>
type Run = { from: number, value: string, block: number }

// Search rendered content, including folded blocks. Never search link destinations or markup.
export function passages(map: Source, runs: Run[]) {
  let text = ''
  const pieces: { offset: number, run: Run }[] = []
  let previous: Run | undefined
  for (const run of runs) {
    if (previous) {
      const gap = map.text.slice(previous.from + previous.value.length, run.from)
      if (gap.includes('\n')) text += '\n'
      else if (previous.block !== run.block) text += '\t'
    }
    pieces.push({ offset: text.length, run })
    text += run.value
    previous = run
  }

  function point(index: number) {
    let low = 0
    let high = pieces.length
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (pieces[mid].offset <= index) low = mid + 1
      else high = mid
    }
    const piece = pieces[low - 1]
    if (!piece || index >= piece.offset + piece.run.value.length) return
    return piece.run.from + index - piece.offset
  }

  function unique(quote: string) {
    const index = text.indexOf(quote)
    if (index < 0 || text.indexOf(quote, index + 1) >= 0) return
    const first = point(index)
    const last = point(index + quote.length - 1)
    if (first === undefined || last === undefined || first > last) return
    return { start: map.point(first), end: map.point(last + 1) }
  }

  return {
    identify(note: Annotation): Annotation {
      const match = !note.visible && unique(note.quote)
      return match && match.start.offset === note.start.offset && match.end.offset === note.end.offset
        ? { ...note, unique: true } : note
    },
    project(note: Annotation, path: string): Annotation {
      const { current, outdated, movedTo, ...original } = note
      if (note.revision === map.revision) {
        if (note.path === path) return current || outdated || movedTo ? original : note
        return { ...original, current: { path, start: note.start, end: note.end } }
      }
      const match = note.unique && !note.visible && unique(note.quote)
      return match ? { ...original, current: { path, ...match } } : {
        ...original, outdated: true, movedTo: note.path === path ? undefined : path,
      }
    },
  }
}
