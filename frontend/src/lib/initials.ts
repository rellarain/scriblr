// A person's initials, for a picture square without a picture: the first letters of the first and last words (one for a single word), upper
// case; letters of any script count, and anything before a word's first letter (quotes, dots) is skipped.
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).map(w => w.match(/\p{L}|\p{N}/u)?.[0] ?? '').filter(Boolean)
  if (words.length === 0) return '?'
  const picked = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]]
  return picked.join('').toLocaleUpperCase()
}
