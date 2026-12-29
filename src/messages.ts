function english(number: Intl.NumberFormat, plural: Intl.PluralRules) {
  return {
    reviewDocument: (name: string) => `Review ${name}`,
    specCount: (count: number) =>
      `${number.format(count)} ${plural.select(count) === 'one' ? 'spec' : 'specs'}`,
  }
}

const resources = new Map<string, typeof english>([['en', english]])

export function messages(locale = 'en') {
  let language: string
  try {
    language = new Intl.Locale(locale).language
  } catch {
    language = 'en'
    locale = 'en'
  }
  const translate = resources.get(language)
  const tag = translate ? locale : 'en'
  const number = new Intl.NumberFormat(tag)
  return {
    ...(translate ?? english)(number, new Intl.PluralRules(tag)),
    number: number.format,
    date: new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }).format,
  }
}
