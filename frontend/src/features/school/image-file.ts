// Reads an image the user picked into a data URL we can keep in the demo's
// saved state. Big photos are scaled down so they fit in browser storage.

const TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp']

export async function readImageFile(
  file: File,
  { maxMb, maxWidth }: { maxMb: number; maxWidth?: number },
): Promise<string> {
  if (!TYPES.includes(file.type)) throw new Error('Choose a PNG, JPG, WebP or SVG file.')
  if (file.size > maxMb * 1024 * 1024) throw new Error(`Keep the image under ${maxMb}MB.`)

  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('That file could not be read.'))
    reader.onerror = () => reject(new Error('That file could not be read. Try another image.'))
    reader.readAsDataURL(file)
  })
  if (!maxWidth || file.type === 'image/svg+xml') return url

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('That image could not be opened.'))
    el.src = url
  })
  if (img.naturalWidth <= maxWidth) return url
  const canvas = document.createElement('canvas')
  canvas.width = maxWidth
  canvas.height = Math.round((img.naturalHeight / img.naturalWidth) * maxWidth)
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.82)
}
