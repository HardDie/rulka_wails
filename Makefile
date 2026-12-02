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
