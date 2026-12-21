// npm-check-updates config for `mise run update-deps-ui` (ADR 023).
// TypeScript 7 has no JS API; svelte-preprocess and svelte-check need it.
module.exports = {
  target: (name) => (name === 'typescript' ? 'minor' : 'latest'),
}
