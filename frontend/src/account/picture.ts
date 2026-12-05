// A picture for the account (UUI U2): the chosen image drawn into a square at most PICTURE_SIDE pixels across (cropped to its middle), as a
// WebP data URL (JPEG where WebP can't be made), small enough for the account file (the backend takes up to 400,000 characters).

export const PICTURE_SIDE = 256
const PICTURE_MAX = 400_000

// The square to cut from an image of width w and height h: its middle.
export function squareCrop(w: number, h: number): { sx: number; sy: number; side: number } {
  const side = Math.min(w, h)
  return { sx: Math.round((w - side) / 2), sy: Math.round((h - side) / 2), side }
}

export async function pictureFromFile(file: File): Promise<string> {
  if (!/^image\//.test(file.type)) throw new Error('Choose an image (PNG, JPEG or WebP).')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('That image could not be read.'))
      el.src = url
    })
    const { sx, sy, side } = squareCrop(img.naturalWidth, img.naturalHeight)
    const out = Math.min(PICTURE_SIDE, side)
    const canvas = document.createElement('canvas')
    canvas.width = out
    canvas.height = out
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('This window cannot draw the picture.')
    ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out)
    let data = canvas.toDataURL('image/webp', 0.86)
    if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', 0.86)
    if (data.length > PICTURE_MAX) data = canvas.toDataURL('image/jpeg', 0.6)
    if (data.length > PICTURE_MAX) throw new Error('That picture is too big, even made smaller.')
    return data
  } finally {
    URL.revokeObjectURL(url)
  }
}
