/** Hasil akhir foto profil: persegi, JPEG kecil (≈20-40 KB) agar ringan disimpan dan di-backup. */
export const PHOTO_SIZE = 256

/** Potong tengah menjadi persegi, perkecil, lalu ubah ke data URL JPEG. Hanya berjalan di browser. */
export async function fileToAvatarDataUrl(file: File, size = PHOTO_SIZE): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pilih berkas gambar.')
  if (file.size > 25 * 1024 * 1024) throw new Error('Foto terlalu besar (maks. 25 MB).')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('Foto tidak bisa dibuka. Coba foto lain (JPG atau PNG).')
  }
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Foto tidak bisa diproses di perangkat ini.')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size, size)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    bitmap.close()
  }
}
