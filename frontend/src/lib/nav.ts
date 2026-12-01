// Panel pages and the navigation rule (ADR 017 §3).
// Icon buttons in one row (P7.4); only the open page is mounted.
import iconImageRoulette from '../assets/icons/iconImageRoulette.png'
import iconImageViewer from '../assets/icons/iconImageViewer.png'
import iconSettings from '../assets/icons/iconSettings.png'
import obsLogo from '../assets/icons/obs-logo.svg'

export type PageId = 'home' | 'images' | 'settings' | 'obs'

export interface NavPage {
  id: PageId
  // i18n key of the accessible name and hover title (port.json).
  label: string
  // data-el of the nav button.
  el: string
  // Icon url.
  icon: string
  // Pixel art: drawn at 64 x 64 with sharp pixels (Rulka's sprites).
  // Else a vector logo, drawn at OBS_SIZE.
  pixel: boolean
}

// Rulka's icon sprites are 64 x 64, margin included (wiki Assets).
export const ICON_SIZE = 64
// The OBS logo matches the drawn part of Rulka's icons (about 40 px).
export const OBS_SIZE = 40

export const PAGES: readonly NavPage[] = [
  {id: 'home', label: 'PORT_NAV_HOME', el: 'NavHome', icon: iconImageRoulette, pixel: true},
  {id: 'images', label: 'PORT_NAV_IMAGES', el: 'NavImages', icon: iconImageViewer, pixel: true},
  {id: 'settings', label: 'PORT_NAV_SETTINGS', el: 'NavSettings', icon: iconSettings, pixel: true},
  {id: 'obs', label: 'PORT_NAV_OBS', el: 'NavObs', icon: obsLogo, pixel: false},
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

// Drawn size of a nav icon, in reference px.
export function iconSize(p: NavPage): number {
  return p.pixel ? ICON_SIZE : OBS_SIZE
}
