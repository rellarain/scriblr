// Words in a piece of draft text: what is between spaces and has a letter or a digit in it, so a scene break (***), the mark of a heading and a dash on its own are
// none. The server counts the same way (storage/word_count.py).
export const countWords = (text: string): number => text.match(/\S*[\p{L}\p{N}]\S*/gu)?.length ?? 0

export function formatWords(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'word' : 'words'}`
}
