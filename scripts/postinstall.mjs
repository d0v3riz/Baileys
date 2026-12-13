#!/usr/bin/env node
// In the repository this fetches the prebuilt baileys-core WASM artifacts before a build.
// An installed tarball has no packages/core; its runtime uses the published baileys-core
// dependency instead, so there is nothing to fetch.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const fetchScript = join(root, 'packages/core/scripts/fetch-prebuilt.mjs')

if (!existsSync(fetchScript)) {
	process.exit(0)
}

const result = spawnSync(process.execPath, [fetchScript], { stdio: 'inherit' })
process.exit(result.status ?? 1)
