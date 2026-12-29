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
    const piece = pieces.findLast(item => item.offset <= index)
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
      if (note.revision === map.revision) return note
      const match = note.unique && !note.visible && unique(note.quote)
      return match ? { ...note, current: { path, ...match } } : note
    },
  }
}
