.PHONY: test test-go test-ui test-e2e cover frontend-deps

# Run every test layer.
test: test-go test-ui test-e2e

frontend-deps:
	cd frontend && npm ci

test-go:
	go test ./...

test-ui:
	cd frontend && npm run check && npm test

test-e2e:
	cd frontend && npm run test:e2e

# Go coverage to coverage.out, frontend to frontend/coverage/.
cover:
	go test -coverprofile=coverage.out ./...
	go tool cover -func=coverage.out
	cd frontend && npm run test:cover

# Reverse engineering; needs a local Rulka install. Output in re/.
RULKA_DIR ?= $(HOME)/Library/Containers/com.isaacmarovitz.Whisky/Bottles/3A0817B3-B52C-49B3-BEF2-659CBE97148A/drive_c/Rulka

.PHONY: re-code
re-code:
	scripts/re/decompile.sh "$(RULKA_DIR)"
	scripts/re/check-rea.sh "$(RULKA_DIR)"

.PHONY: re-assets re-layout re-appicon
re-assets:
	scripts/re/assets.sh "$(RULKA_DIR)"

# Rulka's app icon from Rulka.exe (read as data) to build/appicon.png.
re-appicon:
	re/.venv/bin/python -I scripts/re/appicon.py "$(RULKA_DIR)/Rulka.exe" build/appicon.png

re-layout:
	re/.venv/bin/python -I scripts/re/layout.py "$(RULKA_DIR)" re/layout/image-roulette.json \
		ImageRouletteModule ImageCell 'ContentElementView#1733' TextFileButton

.PHONY: re-strings
re-strings:
	python3 -I scripts/re/strings.py "$(RULKA_DIR)" re/layout/image-roulette.json frontend/src/i18n

# Reference captures (P1.5): test images into the bottle, then start Rulka.
.PHONY: re-capture
re-capture:
	re/.venv/bin/python -I scripts/re/ref-images.py "$(RULKA_DIR)/../ref-images"
	scripts/re/rulka-app.sh "$(RULKA_DIR)"
