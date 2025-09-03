#!/bin/bash
set -e

# Generate protobuf/Connect code
pnpm exec buf generate

# Install dependencies
pnpm install --recursive

# Ensure Playwright browsers are installed
pnpm exec playwright install

# Start Next.js (frontend + backend API)
pnpm dev
