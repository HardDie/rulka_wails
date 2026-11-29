// Control panel tabs (Layout-Spec "Tabs").
import iconImageRoulette from '../assets/icons/iconImageRoulette.png'
import iconImageViewer from '../assets/icons/iconImageViewer.png'
import iconCustomization from '../assets/icons/iconCustomization.png'

export interface Tab {
  // GameObject name in Rulka.
  name: string
  // Icon url; none for the empty bookmarks.
  icon?: string
  // i18n key of the tooltip.
  tooltip?: string
  // Window it opens; none for the empty bookmarks.
  window?: 'main' | 'content' | 'customization'
}

export const TABS: Tab[] = [
  {name: 'MainTab', icon: iconImageRoulette, tooltip: 'TOOLTIP_MODULE_IMAGES', window: 'main'},
  {name: 'Tab1', icon: iconImageViewer, tooltip: 'TOOLTIP_CONTENT_VIEWER', window: 'content'},
  {name: 'Tab2'},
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
