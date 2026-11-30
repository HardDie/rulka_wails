import {isWhite, tinted} from './tint'

// The baked tint URL of `src`, kept up to date for a component.
// `url` is null while baking, for white, or where baking fails; the
// component then draws the plain sprite with the SVG filter fallback.
export function useTinted(input: () => {src: string; tint: string}) {
  let url = $state<string | null>(null)
  $effect(() => {
    const {src, tint} = input()
    url = null
    if (isWhite(tint)) return
    let live = true
    tinted(src, tint).then(
      (u) => live && (url = u),
      () => {},
    )
    return () => {
      live = false
    }
  })
  return {
    get url() {
      return url
    },
  }
}
