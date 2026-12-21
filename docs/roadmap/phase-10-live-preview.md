# P10. Live settings preview

Goal: a settings edit shows at once; only Save keeps it.

Owner decisions (2026-12-21):

1. Edits show live in the work window and on the OBS page (ADR 024).
2. Leaving Settings or OBS without Save drops the edits.
   1. No dialog asks.
   2. Settings to OBS and back drops them too.
3. The windows return to the saved values.

| ID | Sub-step | Status |
|----|----------|--------|
| P10.1 | Live preview, reset on leave | Done |

## P10.1. Live preview, reset on leave

1. Goal: edits preview at once; a page switch without Save resets them.
2. Inputs: ADR 017, 022, `bindings/settings.go`, `App.svelte`.
3. Outputs:
   1. `Settings.Preview` and `Settings.Discard`; `Get` gives the saved form.
   2. `lib/live.ts`: ordered calls, coalesced previews.
   3. `resetsOnLeave` replaces `asksOnLeave`.
   4. `LeaveDialog` and the `Screen` `dialog` snippet removed.
   5. ADR 024; UC-01, 09, 10, 11, 15, 20, 24, 25, 27; wiki.
4. Tests:
   1. Go: Preview without files, Discard, Get copy.
   2. Vitest: `live`, `resetsOnLeave`, App preview and reset.
   3. Playwright: live values, reset on leave, Save keeps them.
5. Done when: an unsaved edit shows, and leaving brings back the saved form.
