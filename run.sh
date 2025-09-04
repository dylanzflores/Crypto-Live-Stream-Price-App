#!/bin/bash
set -e

rm -rf "src/gen"

# Install dependencies
pnpm install --recursive

# Add local bin to PATH
export PATH="./node_modules/.bin:$PATH"

# Generate protobuf + Connect client
buf generate

# Install Playwright browsers
pnpm exec playwright install

# Start dev server
pnpm dev
