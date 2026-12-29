// Package update replaces the running app with a newer GitHub release
// (P8.4, ADR 021).
//
// The steps are pure Go and take their inputs as values, so tests run
// every OS layout on any OS:
//
//  1. Check: the latest release of the repo, compared with this version.
//     The API is asked first, then the site if the API fails.
//  2. Download: the package of PackageFor(goos, goarch), checked
//     against SHA256SUMS, extracted into a stage folder next to the app.
//  3. Apply: Replace swaps the staged app in.
//
// Starting the new process lives in internal/platform.
package update
