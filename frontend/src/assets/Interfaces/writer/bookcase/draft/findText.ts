// Find in the Draft's page: plain words, in every text of it.
export interface Match { start: number; end: number }
// A curly quote and a straight one are the same to find.
const flat = (text: string) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
export function matchesIn(body: string, query: string, exact: boolean): Match[] {
  const what = flat(exact ? query : query.toLocaleLowerCase()), where = flat(exact ? body : body.toLocaleLowerCase())
  // (A letter that grows when it is made small would shift what follows: then it is looked for as it is typed.)
  if (!what.trim() || where.length !== body.length) return what.trim() && !exact ? matchesIn(body, query, true) : []
  const out: Match[] = []
  for (let at = where.indexOf(what); at >= 0; at = where.indexOf(what, at + what.length)) out.push({ start: at, end: at + what.length })
  return out
}
export function replaceAll(body: string, matches: Match[], by: string): string {
  let out = '', from = 0
  for (const m of matches) { out += body.slice(from, m.start) + by; from = m.end }
  return out + body.slice(from)
}
