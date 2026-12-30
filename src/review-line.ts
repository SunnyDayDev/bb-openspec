import type { Annotation } from './annotation.ts'
import { messages } from './messages.ts'

const fields = messages().review.fields
const separator = ' · '

function quoted(text: string) {
  return JSON.stringify(text).replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029')
}

function location({ path, start, end }: Pick<Annotation, 'path' | 'start' | 'end'>) {
  return quoted(path) + ' ' + start.line + ':' + start.column + '–' + end.line + ':' + end.column
}

export function reviewLocation(note: Omit<Annotation, 'threadId' | 'environmentId'>) {
  const parts = [location(note)]
  if (note.outdated) parts.unshift(fields.outdated)
  if (note.movedTo) parts.push(fields.movedTo + ': ' + quoted(note.movedTo))
  if (note.current) parts.push(fields.current + ': ' + location(note.current))
  if (note.section !== null) parts.push(fields.section + ': ' + quoted(note.section))
  return parts.join(separator)
}

export function inline(note: Omit<Annotation, 'threadId' | 'environmentId'>) {
  const parts = [reviewLocation(note)]
  parts.push(fields.quote + ': ' + quoted(note.quote))
  if (note.comment !== undefined) parts.push(fields.comment + ': ' + quoted(note.comment))
  return ' ' + parts.join(separator)
}

export type Offsets = { start: number, end: number }

// Only consume tokens at the cursor. A label inside a quoted value is literal.
export function readLine(line: string, offsets: Offsets & { current?: Offsets }) {
  let index = 0
  function take(prefix: string) {
    if (!line.startsWith(prefix, index)) return false
    index += prefix.length
    return true
  }
  function token(pattern: RegExp) {
    pattern.lastIndex = index
    const match = pattern.exec(line)
    if (!match) throw Error()
    index = pattern.lastIndex
    return match
  }
  function value(): string {
    return JSON.parse(token(/"(?:[^"\\]|\\.)*"/y)[0])
  }
  function range(offsets: Offsets) {
    const path = value()
    const [, first, left, last, right] = token(/ (\d+):(\d+)–(\d+):(\d+)/y)
    return {
      path,
      start: { line: Number(first), column: Number(left), offset: offsets.start },
      end: { line: Number(last), column: Number(right), offset: offsets.end },
    }
  }

  try {
    if (!take(' ')) return
    const outdated = take(fields.outdated + separator)
    const original = range(offsets)
    const movedTo = outdated && take(separator + fields.movedTo + ': ') ? value() : undefined
    if (offsets.current && (outdated || !take(separator + fields.current + ': '))) return
    const current = offsets.current && range(offsets.current)
    const section = take(separator + fields.section + ': ') ? value() : undefined
    if (!take(separator + fields.quote + ': ')) return
    const quote = value()
    const comment = take(separator + fields.comment + ': ') ? value() : undefined
    if (index === line.length) return {
      ...original, section, quote, comment,
      ...outdated && { outdated: true as const }, ...movedTo && { movedTo }, ...current && { current },
    }
  } catch {
    return undefined
  }
}
