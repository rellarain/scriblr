"""How many words a piece of draft text has: what is between spaces and has a letter or a digit in it, so a scene break (***), the mark of a heading and a
dash on its own are none. The frontend counts the same way (writer/wordCount.ts)."""


def count_words(text: str) -> int:
    return sum(1 for word in text.split() if any(c.isalnum() for c in word))
