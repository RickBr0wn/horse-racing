import { describe, expect, it } from "vitest"
import { paradePosition } from "./ParadeRing"

describe("paradePosition", () => {
  it("spaces the Field evenly round the oval", () => {
    const n = 8
    const angles = Array.from({ length: n }, (_, i) => {
      const p = paradePosition(i, n, 0)
      return Math.atan2((p.y - 0.5) / 0.3, (p.x - 0.5) / 0.38)
    })
    for (let i = 0; i < n; i++) {
      const gap = (angles[(i + 1) % n] - angles[i] + Math.PI * 4) % (Math.PI * 2)
      expect(gap).toBeCloseTo((Math.PI * 2) / n, 5)
    }
  })

  it("keeps every horse inside the ring", () => {
    for (let t = 0; t < 40; t += 0.7) {
      for (let i = 0; i < 8; i++) {
        const p = paradePosition(i, 8, t)
        expect(p.x).toBeGreaterThan(0.1)
        expect(p.x).toBeLessThan(0.9)
        expect(p.y).toBeGreaterThan(0.15)
        expect(p.y).toBeLessThan(0.85)
        expect(p.depth).toBeGreaterThanOrEqual(0)
        expect(p.depth).toBeLessThanOrEqual(1)
      }
    }
  })

  it("walks: positions change over time and come back after a lap", () => {
    const a = paradePosition(0, 8, 0)
    const b = paradePosition(0, 8, 5)
    const lap = paradePosition(0, 8, 40)
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.05)
    expect(lap.x).toBeCloseTo(a.x, 6)
    expect(lap.y).toBeCloseTo(a.y, 6)
  })

  it("faces the direction of travel", () => {
    // Moving with decreasing angle: on the near side (sin > 0) x increases
    const p0 = paradePosition(2, 8, 0)
    const p1 = paradePosition(2, 8, 0.1)
    if (p0.facingRight) expect(p1.x).toBeGreaterThan(p0.x)
    else expect(p1.x).toBeLessThan(p0.x)
  })
})
