"use client"

import { useEffect } from "react"

// Starts downloading images now so they're in the browser cache when needed.
// Keeps references until unmount so the browser doesn't drop them early.
export function usePreloadImages(urls: string[]) {
  const key = urls.join("|")
  useEffect(() => {
    if (!key) return
    const images = key.split("|").map((url) => {
      const img = new Image()
      img.decoding = "async"
      img.src = url
      return img
    })
    return () => { images.length = 0 }
  }, [key])
}
