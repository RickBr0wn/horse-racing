import { describe, expect, it } from "vitest"
import { boundingBox, clothMask, dilate, erode, fillHoles, largestComponent, maskFrom, softAlpha, stickerMask } from "./mask.mts"

// Draw a mask from rows of "#" (inside) and "." (outside)
const draw = (...rows: string[]) => maskFrom(rows[0].length, rows.length, (i) => rows[Math.floor(i / rows[0].length)][i % rows[0].length] === "#")
const show = (m: { width: number; data: Uint8Array }) =>
  Array.from({ length: m.data.length / m.width }, (_, y) => Array.from(m.data.slice(y * m.width, (y + 1) * m.width), (v) => (v ? "#" : ".")).join(""))

describe("mask helpers", () => {
  it("keeps only the biggest blob", () => {
    expect(show(largestComponent(draw("##...", "##..#", ".....", "#....")))).toEqual(["##...", "##...", ".....", "....."])
  })

  it("erode then dilate removes a single-pixel speck but keeps a block", () => {
    const m = draw(".......", ".###...", ".###.#.", ".###...", ".......")
    expect(show(dilate(erode(m, 1), 1))).toEqual([".......", ".###...", ".###...", ".###...", "......."])
  })

  it("fills only the holes it's told to", () => {
    const m = draw("#######", "#..#..#", "#..#..#", "#######")
    // keep the left hole clear, fill the right one
    expect(show(fillHoles(m, (hole) => hole.every((i) => i % 7 > 3)))).toEqual(["#######", "#..####", "#..####", "#######"])
  })

  it("fills holes but not gaps open to the edge", () => {
    expect(show(fillHoles(draw("#####", "#...#", "#####", "#...#", "#.###")))).toEqual(["#####", "#####", "#####", "#...#", "#.###"])
  })

  it("finds the bounding box, or null for an empty mask", () => {
    expect(boundingBox(draw(".....", "..##.", "..#..", "....."))).toEqual({ left: 2, top: 1, width: 2, height: 2 })
    expect(boundingBox(draw("...", "..."))).toBeNull()
  })

  it("soft alpha is solid inside, soft at the edge, clear far outside", () => {
    const a = softAlpha(draw(".......", ".......", "..###..", "..###..", "..###..", ".......", "......."))
    expect(a[3 * 7 + 3]).toBe(255)
    expect(a[2 * 7 + 2]).toBeGreaterThan(127)
    expect(a[2 * 7 + 2]).toBeLessThan(255)
    expect(a[1 * 7 + 1]).toBeGreaterThan(0)
    expect(a[0]).toBe(0)
  })
})

describe("stickerMask", () => {
  it("drops the haze of specks, even one touching the border, and fills translucent holes", () => {
    const w = 40, h = 40
    const alpha = new Uint8Array(w * h)
    for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) alpha[y * w + x] = 242 // 95% opaque sticker
    alpha[20 * w + 20] = 0 // a see-through pixel inside
    for (const [x, y] of [[3, 3], [35, 5], [5, 36]]) alpha[y * w + x] = 255 // loose specks
    alpha[20 * w + 30] = 255; alpha[20 * w + 31] = 255 // a speck joined to the border by a thin bridge
    const m = stickerMask(alpha, w, h)
    expect(m.data[20 * w + 20]).toBe(1)
    expect(m.data[3 * w + 3]).toBe(0)
    expect(m.data[20 * w + 31]).toBe(0)
    expect(boundingBox(m)).toEqual({ left: 10, top: 10, width: 20, height: 20 })
  })

  it("keeps a real see-through gap clear, like a pocket between leg and tail", () => {
    const w = 60, h = 60
    const alpha = new Uint8Array(w * h)
    for (let y = 5; y < 55; y++) for (let x = 5; x < 55; x++) alpha[y * w + x] = 242
    for (let y = 30; y < 40; y++) for (let x = 30; x < 40; x++) alpha[y * w + x] = 0 // 100px clear pocket
    for (let y = 14; y < 18; y++) for (let x = 14; x < 18; x++) alpha[y * w + x] = 100 // translucent patch
    const m = stickerMask(alpha, w, h)
    expect(m.data[35 * w + 35]).toBe(0)
    expect(m.data[15 * w + 15]).toBe(1)
  })
})

describe("clothMask", () => {
  const image = (w: number, h: number, paint: (x: number, y: number) => [number, number, number]) => {
    const rgba = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba.set([...paint(x, y), 255], (y * w + x) * 4)
    return rgba
  }

  it("finds the flat cyan cloth and ignores a smaller cyan accessory", () => {
    const rgba = image(60, 60, (x, y) =>
      x >= 10 && x < 30 && y >= 10 && y < 30 ? [20, 190, 210] // saddle cloth
        : x >= 45 && x < 50 && y >= 45 && y < 50 ? [30, 180, 220] // small ice-blue earmuff
          : [160, 80, 40]) // chestnut coat
    const m = clothMask(rgba, 60, 60)!
    expect(m.data[20 * 60 + 20]).toBe(1)
    expect(m.data[47 * 60 + 47]).toBe(0)
  })

  it("returns null when there's no cloth to recolour", () => {
    expect(clothMask(image(30, 30, () => [160, 80, 40]), 30, 30)).toBeNull()
  })
})
