// Panel pages and the navigation rule (ADR 017 §3).
// Text buttons in one row; only the open page is mounted.

export type PageId = 'home' | 'images' | 'settings' | 'obs'

export interface NavPage {
  id: PageId
  // i18n key of the button text (port.json).
  label: string
  // data-el of the nav button.
  el: string
}

export const PAGES: readonly NavPage[] = [
  {id: 'home', label: 'PORT_NAV_HOME', el: 'NavHome'},
  {id: 'images', label: 'PORT_NAV_IMAGES', el: 'NavImages'},
  {id: 'settings', label: 'PORT_NAV_SETTINGS', el: 'NavSettings'},
  {id: 'obs', label: 'PORT_NAV_OBS', el: 'NavObs'},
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
