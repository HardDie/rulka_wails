import { mount } from 'svelte'
import './styles/tokens.css'
import './style.css'
import './styles/look.css'
import {installLook} from './lib/look'
import App from './App.svelte'

// Rulka's frames for the panel (ADR 020); the app renders meanwhile.
void installLook(document.documentElement)

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
