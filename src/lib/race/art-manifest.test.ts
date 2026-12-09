// Catches art dropped into docs/art/approved/ without running `pnpm art`
import { existsSync, readdirSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"
import manifest from "./art-manifest.json"

const root = path.resolve(__dirname, "../../..")
const approved = readdirSync(path.join(root, "docs/art/approved"))
const pairs = [...new Set(approved.map((f) => f.replace(/-(run|portrait)\.png$/, "")))]
  .filter((slug) => approved.includes(`${slug}-run.png`) && approved.includes(`${slug}-portrait.png`))
  .sort()

it("every approved horse has been processed (run `pnpm art` if this fails)", () => {
  expect(manifest.horses.map((h) => h.slug)).toEqual(pairs)
})

it("every file in the manifest exists", () => {
  for (const h of manifest.horses) {
    for (const file of [h.run, h.portrait, h.cloth]) {
      if (file) expect(existsSync(path.join(root, "public", file)), file).toBe(true)
    }
  }
})
