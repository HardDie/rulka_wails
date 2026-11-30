import type {Connect, Plugin} from 'vite'
import {IMAGE_PREFIX} from './src/lib/model'

// Answers image URLs with 404 in `wails dev`.
// Vite's SPA fallback would send index.html for them, because a webview's
// <img> request accepts */*. Wails serves a 404 from the dev server through
// the Go AssetServer Handler (internal/media), which has the image.
export const imageMiss: Connect.NextHandleFunction = (req, res, next) => {
  if (req.method === 'GET' && req.url?.startsWith(IMAGE_PREFIX)) {
    res.statusCode = 404
    res.end()
    return
  }
  next()
}

export function wailsImages(): Plugin {
  return {
    name: 'wails-images',
    configureServer(server) {
      server.middlewares.use(imageMiss)
    },
  }
}
