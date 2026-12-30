import type { TaskCounts } from './task-progress.ts'

type Point = { line: number, column: number }

function english(number: Intl.NumberFormat, plural: Intl.PluralRules) {
  const counts = ({ done, total }: TaskCounts) => `${number.format(done)}/${number.format(total)}`
  const percent = ({ done, total }: TaskCounts) => `${number.format(Math.round(done * 100 / total))}%`
  return {
    refresh: 'Refresh',
    progress: {
      overall: 'Overall task progress',
      group: 'Group task progress',
      counts, percent,
      summary: (value: TaskCounts) => `${counts(value)} done · ${percent(value)}`,
    },
    activation: {
      title: 'OpenSpec',
      loading: 'Checking for OpenSpec…',
      unavailable: 'OpenSpec is unavailable.',
      absent: 'No OpenSpec workspace detected.',
    },
    catalog: {
      includeChange: (name: string) => `Include change ${name} in current session`,
      includeSpec: (name: string) => `Include specification ${name} in current session`,
      attach: 'Attach to current session',
      detach: 'Attached · Detach from current session',
      touched: 'Touched',
      clearSession: 'Clear session',
      emptySession: 'No specs in this session yet.',
      browse: 'Browse All specs',
      settingsUnavailable: 'OpenSpec settings unavailable. Refresh to try again.',
      trackingDisabled: 'Agent edits are not added automatically. Add specs manually in All specs.',
      trackingPartial: 'Some agent edits may be missed. Add specs manually in All specs.',
      historyUnavailable: 'Edit history unavailable. Add specs manually in All specs.',
      sessionUnavailable: 'Current session is unavailable.',
      retrySession: 'Retry session',
      updateFailed: 'Could not update the current session. Try again.',
      partial: 'Some entries could not be checked. The list may be incomplete.',
      storageError: 'Navigation may not be remembered.',
      search: 'Search specs',
      noMatches: 'No matching specs.',
      sort: 'Sort by',
      collapse: 'Collapse all',
      changes: 'Changes',
      specifications: 'Specifications',
      specs: 'Specs',
      proposal: 'Proposal',
      design: 'Design',
      tasks: 'Tasks',
      loading: 'Loading specs…',
      empty: 'No supported documents. Add an active change or a specification under the openspec directory.',
    },
    review: {
      provider: 'OpenSpec review',
      attachFailed: 'Added to chat. Could not update the current session.',
      retry: 'Retry attachment',
      label: (preview: string) => 'OpenSpec · ' + preview,
      fields: {
        section: 'Section', quote: 'Quote', comment: 'Comment',
        current: 'Current', movedTo: 'Moved to', outdated: 'Outdated',
      },
      inline: 'Copying this pill shares the full quote, comment and source location.',
      invalidMarker: 'Invalid OpenSpec review marker.',
      leftover: 'The review body remains as plain text and will be sent with this message.',
      markerContext: 'OpenSpec marker. Review content is visible in the message.',
      add: 'Add to chat',
      insert: 'Add',
      insertOutdated: 'Add outdated quote to Chat',
      failed: 'Could not add to chat. Try again.',
      shortcut: 'Prepare a quote or comment (Alt+Enter)',
      comment: 'Comment (optional)',
      keep: 'Keep locally',
      choose: 'Choose review',
      previous: 'Previous annotation',
      next: 'Next annotation',
      edit: 'Edit',
      submitting: 'Submitting…',
      unconfirmed: 'Submission unconfirmed. Check chat before restoring.',
      restore: 'Restore to draft…',
      update: 'Save',
      conflict: 'Could not change this review. Check the current draft.',
      cancel: 'Cancel',
      outdated: (count: number) => number.format(count) + ' outdated',
      earlier: 'Outdated · Original quote and location.',
      remove: 'Delete',
      local: 'Chat unavailable. Notes stay here until you close this tab or reload BB.',
      unsent: (count: number) => 'Unsent · ' + number.format(count),
      copy: 'Copy',
      copied: 'Copied.',
      copyFailed: 'Could not copy. Try again.',
    },
    viewer: {
      unsupportedLink: 'This link is not a supported OpenSpec destination.',
      missingLocation: 'The requested lines are unavailable.',
      missingHeading: 'Heading not found.',
      closeFind: 'Close find',
      noMatches: 'No matches.',
      find: 'Find in document',
      previous: 'Previous match',
      next: 'Next match',
      matches: (current: number, total: number) => number.format(current) + ' of ' + number.format(total),
      tools: 'Document tools',
      outline: 'Document outline',
      collapse: 'Collapse all',
      expand: 'Expand all',
      section: (index: number, title: string) => number.format(index) + '. ' + title,
      location: (start: Point, end: Point) =>
        `Line ${number.format(start.line)}, column ${number.format(start.column)} – ` +
        `line ${number.format(end.line)}, column ${number.format(end.column)}`,
      loading: 'Loading document…',
      unavailable: 'Document unavailable.',
      missing: 'Document no longer exists.',
      stale: 'Refresh failed. Showing the last verified version.',
      launcher: 'Open OpenSpec document',
      declined: 'Could not open this document.',
      title: (title: string, context: string, group?: string) =>
        group ? `${title} · ${context} / ${group}` : `${title} · ${context}`,
    },
    settings: {
      defaultView: 'Default view',
      views: { current: 'Current session', all: 'All specs' },
      defaultSort: 'Default sort order',
      sorts: { newest: 'Newest first', oldest: 'Oldest first', name: 'Name A–Z', reverseName: 'Name Z–A' },
      attachOnAgentEdit: 'Add specs to the current session on agent edits',
      attachOnReview: 'Add specs to the current session on review',
    },
    reviewDocument: (name: string) => `Review ${name}`,
    specCount: (count: number) =>
      `${number.format(count)} ${plural.select(count) === 'one' ? 'spec' : 'specs'}`,
  }
}

const resources = new Map<string, typeof english>([['en', english]])

type PartialText<T> = { [K in keyof T]?: T[K] extends Record<string, unknown> ? PartialText<T[K]> : T[K] }
type Translation = (...args: Parameters<typeof english>) => PartialText<ReturnType<typeof english>>

// Overlay only known keys on a fresh English tree, including nested groups like review.fields.
function translateGroup(base: Record<string, unknown>, translated: Record<string, unknown>) {
  for (const [key, original] of Object.entries(base)) {
    const value = translated[key]
    if (typeof value === 'object' && value && typeof original === 'object' && original) {
      translateGroup(original as Record<string, unknown>, value as Record<string, unknown>)
    } else if (typeof original === typeof value && (typeof value === 'function' || typeof value === 'string' && value.trim())) {
      base[key] = value
    }
  }
}

export function messages(locale = 'en', languages: ReadonlyMap<string, Translation> = resources) {
  let language: string
  try {
    language = new Intl.Locale(locale).language
  } catch {
    language = 'en'
    locale = 'en'
  }
  const translate = languages.get(language)
  const tag = translate ? locale : 'en'
  const number = new Intl.NumberFormat(tag)
  const text = english(number, new Intl.PluralRules('en'))
  if (translate && translate !== english) translateGroup(text, translate(number, new Intl.PluralRules(tag)))
  return {
    ...text,
    number: number.format,
    date: new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }).format,
  }
}
