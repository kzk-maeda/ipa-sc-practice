#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p dist/on-demand
node_modules/.bin/esbuild infra/aws/on-demand/controller.mjs --bundle --platform=node --target=node22 --format=esm '--external:@aws-sdk/*' --outfile=dist/on-demand/index.mjs
# The Node.js Lambda runtime includes the AWS SDK v3 clients.
export TZ=UTC
touch -t 202501010000 dist/on-demand/index.mjs
(cd dist/on-demand && zip -Xq - index.mjs > controller.zip.tmp && mv controller.zip.tmp controller.zip)
