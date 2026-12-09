// Turns the approved ChatGPT art into game-ready images. Run with `pnpm art`.
//
// For every <slug>-run.png and <slug>-portrait.png pair in docs/art/approved/:
//   - make the character fully opaque and drop the speck haze around the sticker
//   - crop to the character and fit it into a fixed canvas, so every horse is
//     the same size
//   - export compressed WebP to public/art/stable/
//   - for the run pose, export <slug>-cloth.webp: the flat cyan saddle cloth,
//     white where the cloth is, so code can recolour it to the lane colour
//   - write src/lib/race/art-manifest.json listing which horses have art
//   - write docs/art/preview.png: every horse on the game's dark green, cloth in
//     a lane colour, for checking by eye
//
// Idempotent: same input, same output. Rerun whenever a horse is added.
import { readdirSync, mkdirSync, rmSync, renameSync, writeFileSync, existsSync } from "node:fs"
import path from "node:path"
import sharp from "sharp"
import { boundingBox, clothMask, softAlpha, stickerMask } from "./art/mask.mts"

const ROOT = path.resolve(import.meta.dirname, "..")
const SOURCE = path.join(ROOT, "docs/art/approved")
const OUT = path.join(ROOT, "public/art/stable")
// Built here first and swapped in only when every horse succeeds, so a bad
// image never leaves the committed art half-deleted
const STAGING = path.join(ROOT, "public/art/.stable-staging")
const MANIFEST = path.join(ROOT, "src/lib/race/art-manifest.json")
const PREVIEW = path.join(ROOT, "docs/art/preview.png")

// Fixed canvases. The run canvas is landscape for the side-on gallop.
const CANVAS = {
  run: { width: 640, height: 512 },
  portrait: { width: 384, height: 384 },
} as const
type Kind = keyof typeof CANVAS
const WEBP = { quality: 82, alphaQuality: 90, effort: 6 }

type Raw = { data: Uint8Array; width: number; height: number }

async function readRaw(file: string): Promise<Raw> {
  // Force 8-bit sRGB with alpha, so a greyscale PNG still gives 4 bytes per pixel
  const { data, info } = await sharp(file).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  if (info.channels !== 4) throw new Error(`${path.basename(file)}: expected 4 channels, got ${info.channels}`)
  return { data: new Uint8Array(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height }
}

// Opaque character on a transparent background, cropped to the character
function cleanSticker(img: Raw): Raw {
  const { width, height, data } = img
  const alpha = new Uint8Array(width * height)
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]
  const mask = stickerMask(alpha, width, height)
  const soft = softAlpha(mask)
  const box = boundingBox(mask)
  if (!box) throw new Error("no character found")
  const out = new Uint8Array(box.width * box.height * 4)
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const src = ((y + box.top) * width + x + box.left) * 4
      const dst = (y * box.width + x) * 4
      out[dst] = data[src]
      out[dst + 1] = data[src + 1]
      out[dst + 2] = data[src + 2]
      out[dst + 3] = soft[(y + box.top) * width + x + box.left]
    }
  }
  return { data: out, width: box.width, height: box.height }
}

// Fit inside the canvas, centred, with transparent padding
async function toCanvas(img: Raw, kind: Kind): Promise<Raw> {
  const { width, height } = CANVAS[kind]
  const { data, info } = await sharp(Buffer.from(img.data), { raw: { width: img.width, height: img.height, channels: 4 } })
    .resize(width, height, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data: new Uint8Array(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height }
}

async function writeWebp(img: Raw, file: string) {
  await sharp(Buffer.from(img.data), { raw: { width: img.width, height: img.height, channels: 4 } })
    .webp(WEBP)
    .toFile(file)
}

// White cloth, transparent elsewhere, with the cloth's own shading kept in the
// alpha-weighted brightness so a recolour keeps the hard shadow tone
function clothImage(img: Raw): { image: Raw; centre: { x: number; y: number } } | null {
  const mask = clothMask(img.data, img.width, img.height)
  if (!mask) return null
  // Centre of the cloth, as a share of the canvas, for placing the lane number
  let sx = 0, sy = 0, n = 0
  for (let i = 0; i < mask.data.length; i++) {
    if (!mask.data[i]) continue
    sx += i % img.width
    sy += Math.floor(i / img.width)
    n++
  }
  const centre = { x: Math.round((sx / n / img.width) * 1000) / 1000, y: Math.round((sy / n / img.height) * 1000) / 1000 }
  const soft = softAlpha(mask)
  const out = new Uint8Array(img.width * img.height * 4)
  // Brightness of the cloth relative to its brightest flat tone
  let peak = 0
  for (let i = 0; i < mask.data.length; i++) if (mask.data[i]) peak = Math.max(peak, img.data[i * 4 + 2])
  for (let i = 0; i < mask.data.length; i++) {
    const shade = peak > 0 ? Math.min(255, Math.round((img.data[i * 4 + 2] / peak) * 255)) : 255
    out[i * 4] = shade
    out[i * 4 + 1] = shade
    out[i * 4 + 2] = shade
    out[i * 4 + 3] = Math.min(soft[i], img.data[i * 4 + 3])
  }
  return { image: { data: out, width: img.width, height: img.height }, centre }
}

// Every horse on the UI's dark green, run pose with its cloth recoloured, then portrait
async function writePreview(horses: ArtEntry[]) {
  const LANES = [[239, 68, 68], [59, 130, 246], [34, 197, 94], [234, 179, 8], [168, 85, 247], [249, 115, 22], [236, 72, 153], [20, 184, 166]]
  const W = 320, H = 256, P = 192, COLS = 4
  const tiles: sharp.OverlayOptions[] = []
  for (const [i, h] of horses.entries()) {
    const left = (i % COLS) * (W + P), top = Math.floor(i / COLS) * H
    tiles.push({ input: await sharp(path.join(ROOT, "public", h.run)).resize(W, H).png().toBuffer(), left, top })
    if (h.cloth) {
      const { data, info } = await sharp(path.join(ROOT, "public", h.cloth)).resize(W, H).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      const [r, g, b] = LANES[i % LANES.length]
      for (let p = 0; p < data.length; p += 4) {
        const shade = data[p] / 255
        data[p] = r * shade; data[p + 1] = g * shade; data[p + 2] = b * shade
      }
      tiles.push({ input: await sharp(data, { raw: info }).png().toBuffer(), left, top })
    }
    tiles.push({ input: await sharp(path.join(ROOT, "public", h.portrait)).resize(P, P).png().toBuffer(), left: left + W, top: top + 32 })
  }
  const rows = Math.max(1, Math.ceil(horses.length / COLS))
  await sharp({ create: { width: COLS * (W + P), height: rows * H, channels: 4, background: "#022c22" } })
    .composite(tiles)
    .png({ compressionLevel: 9 })
    .toFile(PREVIEW)
}

export type ArtEntry = { slug: string; run: string; portrait: string; cloth: string | null; clothCentre: { x: number; y: number } | null }

async function main() {
  const files = readdirSync(SOURCE)
  const slugs = [...new Set(files.filter((f) => /-(run|portrait)\.png$/.test(f)).map((f) => f.replace(/-(run|portrait)\.png$/, "")))].sort()

  rmSync(STAGING, { recursive: true, force: true })
  mkdirSync(STAGING, { recursive: true })

  const manifest: ArtEntry[] = []
  for (const slug of slugs) {
    const run = path.join(SOURCE, `${slug}-run.png`)
    const portrait = path.join(SOURCE, `${slug}-portrait.png`)
    if (!existsSync(run) || !existsSync(portrait)) {
      console.warn(`skip ${slug}: needs both ${slug}-run.png and ${slug}-portrait.png`)
      continue
    }
    try {
      const runImg = await toCanvas(cleanSticker(await readRaw(run)), "run")
      await writeWebp(runImg, path.join(STAGING, `${slug}-run.webp`))
      const portraitImg = await toCanvas(cleanSticker(await readRaw(portrait)), "portrait")
      await writeWebp(portraitImg, path.join(STAGING, `${slug}-portrait.webp`))
      const cloth = clothImage(runImg)
      if (cloth) await writeWebp(cloth.image, path.join(STAGING, `${slug}-cloth.webp`))
      else console.warn(`${slug}: no saddle cloth found, lane colour won't show`)

      manifest.push({
        slug,
        run: `/art/stable/${slug}-run.webp`,
        portrait: `/art/stable/${slug}-portrait.webp`,
        cloth: cloth ? `/art/stable/${slug}-cloth.webp` : null,
        clothCentre: cloth?.centre ?? null,
      })
      console.log(`✓ ${slug}${cloth ? "" : " (no cloth)"}`)
    } catch (err) {
      rmSync(STAGING, { recursive: true, force: true })
      throw new Error(`${slug}: ${err instanceof Error ? err.message : err}. Nothing was changed.`)
    }
  }

  rmSync(OUT, { recursive: true, force: true })
  renameSync(STAGING, OUT)

  writeFileSync(MANIFEST, JSON.stringify({ canvas: CANVAS, horses: manifest }, null, 2) + "\n")
  await writePreview(manifest)
  console.log(`${manifest.length} horses → public/art/stable/, manifest at src/lib/race/art-manifest.json, preview at docs/art/preview.png`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
