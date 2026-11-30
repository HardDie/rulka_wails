// Control panel tabs (Layout-Spec "Tabs").
import iconImageRoulette from '../assets/icons/iconImageRoulette.png'
import iconImageViewer from '../assets/icons/iconImageViewer.png'
import iconCustomization from '../assets/icons/iconCustomization.png'
import iconViewersCount from '../assets/icons/iconViewersCount.png'

export interface Tab {
  // GameObject name in Rulka.
  name: string
  // Icon url; none for the empty bookmarks.
  icon?: string
  // i18n key of the tooltip.
  tooltip?: string
  // Window it opens; none for the empty bookmarks.
  window?: 'main' | 'content' | 'obs' | 'customization'
}

export const TABS: Tab[] = [
  {name: 'MainTab', icon: iconImageRoulette, tooltip: 'TOOLTIP_MODULE_IMAGES', window: 'main'},
  {name: 'Tab1', icon: iconImageViewer, tooltip: 'TOOLTIP_CONTENT_VIEWER', window: 'content'},
  // Empty in Rulka; the port's OBS overlay window (ADR 016).
  {name: 'Tab2', icon: iconViewersCount, tooltip: 'PORT_TOOLTIP_OBS_TAB', window: 'obs'},
  {name: 'Tab3'},
  {name: 'Tab4'},
  {name: 'CustomizationTab', icon: iconCustomization, tooltip: 'TOOLTIP_CUSTOMISATION', window: 'customization'},
]

// Tab open on start (TabController.Link).
export const START_TAB = 0

// Index of the tab open after a click on tab `i`.
// Empty bookmarks keep the current tab (Rulka hits a null window there).
export function clickTab(current: number, i: number): number {
  return TABS[i]?.window ? i : current
}
