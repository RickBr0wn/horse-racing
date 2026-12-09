// Pure image-mask helpers for the art pipeline. A Mask is one byte per pixel:
// 1 = inside, 0 = outside. No image library here, so it's easy to test.

export type Mask = { width: number; height: number; data: Uint8Array }

export function maskFrom(width: number, height: number, test: (i: number) => boolean): Mask {
  const data = new Uint8Array(width * height)
  for (let i = 0; i < data.length; i++) data[i] = test(i) ? 1 : 0
  return { width, height, data }
}

// Square structuring element of the given radius. Two passes (rows, then
// columns) keep it fast on 1254px images.
function morph(m: Mask, radius: number, keep: (count: number, size: number) => boolean): Mask {
  const { width: w, height: h } = m
  const size = radius * 2 + 1
  const rows = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    let count = 0
    for (let x = -radius; x < w + radius; x++) {
      const add = x + radius
      if (add < w && m.data[y * w + add]) count++
      const drop = x - radius - 1
      if (drop >= 0 && drop < w && m.data[y * w + drop]) count--
      if (x >= 0 && x < w) rows[y * w + x] = keep(count, size) ? 1 : 0
    }
  }
  const out = new Uint8Array(w * h)
  for (let x = 0; x < w; x++) {
    let count = 0
    for (let y = -radius; y < h + radius; y++) {
      const add = y + radius
      if (add < h && rows[add * w + x]) count++
      const drop = y - radius - 1
      if (drop >= 0 && drop < h && rows[drop * w + x]) count--
      if (y >= 0 && y < h) out[y * w + x] = keep(count, size) ? 1 : 0
    }
  }
  return { width: w, height: h, data: out }
}

// Shrink: a pixel stays only if its whole neighbourhood is inside
export const erode = (m: Mask, r: number) => (r <= 0 ? m : morph(m, r, (c, s) => c === s))
// Grow: a pixel joins if anything in its neighbourhood is inside
export const dilate = (m: Mask, r: number) => (r <= 0 ? m : morph(m, r, (c) => c > 0))

// The biggest 4-connected blob. Everything else (specks) is dropped.
export function largestComponent(m: Mask): Mask {
  const { width: w, height: h, data } = m
  const label = new Int32Array(w * h)
  const stack: number[] = []
  let best = 0, bestSize = 0, next = 0
  for (let start = 0; start < data.length; start++) {
    if (!data[start] || label[start]) continue
    next++
    let size = 0
    label[start] = next
    stack.push(start)
    while (stack.length) {
      const i = stack.pop()!
      size++
      const x = i % w
      const neighbours = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]
      for (const n of neighbours) {
        if (n >= 0 && n < data.length && data[n] && !label[n]) {
          label[n] = next
          stack.push(n)
        }
      }
    }
    if (size > bestSize) { bestSize = size; best = next }
  }
  return maskFrom(w, h, (i) => best > 0 && label[i] === best)
}

// Fill holes: anything not reachable from the image edge through outside pixels.
// shouldFill decides per hole (given its pixel indexes); by default every hole fills.
export function fillHoles(m: Mask, shouldFill: (pixels: number[]) => boolean = () => true): Mask {
  const { width: w, height: h, data } = m
  const outside = new Uint8Array(w * h)
  const stack: number[] = []
  const seed = (i: number) => { if (!data[i] && !outside[i]) { outside[i] = 1; stack.push(i) } }
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1) }
  while (stack.length) {
    const i = stack.pop()!
    const x = i % w
    if (x > 0) seed(i - 1)
    if (x < w - 1) seed(i + 1)
    if (i >= w) seed(i - w)
    if (i < w * (h - 1)) seed(i + w)
  }
  const out = maskFrom(w, h, (i) => !outside[i])
  // Each hole is a 4-connected group of pixels that are neither inside nor outside
  const seen = new Uint8Array(w * h)
  for (let start = 0; start < data.length; start++) {
    if (data[start] || outside[start] || seen[start]) continue
    const hole: number[] = []
    seen[start] = 1
    stack.push(start)
    while (stack.length) {
      const i = stack.pop()!
      hole.push(i)
      const x = i % w
      for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < w * (h - 1) ? i + w : -1]) {
        if (n >= 0 && !data[n] && !outside[n] && !seen[n]) { seen[n] = 1; stack.push(n) }
      }
    }
    if (!shouldFill(hole)) for (const i of hole) out.data[i] = 0
  }
  return out
}

export const and = (a: Mask, b: Mask): Mask => maskFrom(a.width, a.height, (i) => !!(a.data[i] && b.data[i]))

export function boundingBox(m: Mask): { left: number; top: number; width: number; height: number } | null {
  let minX = m.width, minY = m.height, maxX = -1, maxY = -1
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (!m.data[y * m.width + x]) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  return maxX < 0 ? null : { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

// 0..255 alpha with a soft one-pixel edge: the share of the 3x3 neighbourhood inside
export function softAlpha(m: Mask): Uint8Array {
  const { width: w, height: h, data } = m
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) sum += data[yy * w + xx]
        }
      }
      out[y * w + x] = data[y * w + x] ? Math.round((255 * (sum + 3)) / 12) : Math.round((255 * sum) / 18)
    }
  }
  return out
}

// The sticker: everything solid enough, with specks removed and holes filled.
// Eroding first breaks thin bridges between specks and the border.
export function stickerMask(alpha: Uint8Array, width: number, height: number, opts = { threshold: 128, open: 3 }): Mask {
  const solid = maskFrom(width, height, (i) => alpha[i] >= opts.threshold)
  const core = largestComponent(erode(solid, opts.open))
  // Fill see-through patches inside the character (the art is only ~95% opaque),
  // and pinholes, but keep real gaps clear, like a pocket between leg and tail
  const translucent = (hole: number[]) =>
    hole.length <= 16 || hole.reduce((sum, i) => sum + alpha[i], 0) / hole.length >= 32
  return fillHoles(and(dilate(core, opts.open), solid), translucent)
}

// The flat cyan saddle cloth, from RGBA pixels. Cyan: blue and green high, red low.
export function isClothCyan(r: number, g: number, b: number) {
  return b >= 150 && g >= 120 && r <= 110 && b - r >= 90 && g - r >= 60 && Math.abs(g - b) <= 90
}

export function clothMask(rgba: Uint8Array, width: number, height: number, minShare = 0.005): Mask | null {
  const cyan = maskFrom(width, height, (i) => rgba[i * 4 + 3] > 200 && isClothCyan(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]))
  const cloth = fillHoles(largestComponent(erode(cyan, 1)))
  const grown = dilate(cloth, 2) // cover the anti-aliased seam into the outline
  const count = grown.data.reduce((a, b) => a + b, 0)
  return count >= width * height * minShare ? grown : null
}
