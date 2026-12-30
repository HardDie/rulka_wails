// Panel pages and the navigation rule (ADR 017 §3).
// Icon buttons in one row (P7.4); only the open page is mounted.
import iconImageViewer from '../assets/icons/iconImageViewer.png'
import iconRandomizer from '../assets/icons/iconRandomizer.png'
import iconSettings from '../assets/icons/iconSettings.png'
import iconStyle from '../assets/icons/iconStyle.png'
import iconYoutubeSettings from '../assets/icons/iconYoutubeSettings.png'

export type PageId = 'home' | 'images' | 'settings' | 'style' | 'obs'

export interface NavPage {
  id: PageId
  // i18n key of the accessible name and hover title (port.json).
  label: string
  // data-el of the nav button.
  el: string
  // Icon url: a Rulka sprite (Style: our own, same look), drawn at ICON_SIZE with sharp pixels.
  icon: string
}

// Rulka's icon sprites are 64 x 64, margin included (wiki Assets).
export const ICON_SIZE = 64

export const PAGES: readonly NavPage[] = [
  {id: 'home', label: 'PORT_NAV_HOME', el: 'NavHome', icon: iconRandomizer},
  {id: 'images', label: 'PORT_NAV_IMAGES', el: 'NavImages', icon: iconImageViewer},
  {id: 'settings', label: 'PORT_NAV_SETTINGS', el: 'NavSettings', icon: iconSettings},
  {id: 'style', label: 'PORT_NAV_STYLE', el: 'NavStyle', icon: iconStyle},
  {id: 'obs', label: 'PORT_NAV_OBS', el: 'NavObs', icon: iconYoutubeSettings},
]

// Page open on start.
export const START_PAGE: PageId = 'home'

export function isPage(x: unknown): x is PageId {
  return PAGES.some((p) => p.id === x)
}

// The page open after a click on `next`; an unknown page keeps `current`.
export function go(current: PageId, next: unknown): PageId {
  return isPage(next) ? next : current
}

// `aria-current` of the nav button for `id`.
export function ariaCurrent(open: PageId, id: PageId): 'page' | undefined {
  return open === id ? 'page' : undefined
}
