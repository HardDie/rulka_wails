// Entry of the OBS page (overlay.html, ADR 015 §13).
// It must not import backend.ts or the Wails runtime: overlay.test.ts checks.
import {mount} from 'svelte'
import './styles/tokens.css'
import './style.css'
import Overlay from './Overlay.svelte'

const overlay = mount(Overlay, {
  target: document.getElementById('overlay')!,
  props: {search: location.search},
})

export default overlay
