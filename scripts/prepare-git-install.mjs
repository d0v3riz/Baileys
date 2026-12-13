#!/usr/bin/env node
// npm installs a git dependency by packing the repository ROOT only. This repo is a pnpm
// workspace whose library lives in packages/baileys, so a bare
// `npm install github:d0v3riz/Baileys` would otherwise install the private monorepo root.
// Build the library here and point the root package's `main` at its output before npm packs it.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const agent = process.env.npm_config_user_agent ?? ''

// pnpm runs `prepare` for every project on install. Skip that pass: this script runs
// pnpm install below, so building from pnpm's own lifecycle would recurse.
if (agent.startsWith('pnpm/')) {
	console.log('[git-install] pnpm install, nothing to prepare.')
	process.exit(0)
}

const rootPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const libPkg = JSON.parse(readFileSync(join(root, 'packages/baileys/package.json'), 'utf8'))
if (rootPkg.version !== libPkg.version) {
	throw new Error(
		`root version ${rootPkg.version} does not match baileys version ${libPkg.version}; update package.json`
	)
}

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
const state = [
	git('rev-parse', 'HEAD'),
	git('status', '--porcelain', '--', 'packages/baileys', 'packages/core', 'packages/libsignal', 'packages/proto')
].join('\n')

const marker = join(root, '.git-install-prepared')
const built = join(root, 'packages/baileys/lib/index.js')
if (existsSync(built) && existsSync(marker) && readFileSync(marker, 'utf8') === state) {
	console.log('[git-install] library already built for this commit.')
	process.exit(0)
}

const run = (command, args) => {
	// npm runs lifecycle scripts with npm_config_* variables; strip them so pnpm does not
	// inherit npm's --force / --include settings.
	const env = { ...process.env, COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' }
	for (const key of Object.keys(env)) {
		if (key.startsWith('npm_config_')) delete env[key]
	}

	const result = spawnSync(command, args, {
		cwd: root,
		stdio: 'inherit',
		// corepack is corepack.cmd on Windows.
		shell: process.platform === 'win32',
		env
	})
	if (result.error) {
		throw new Error(`could not run ${command} (${result.error.code ?? result.error.message})`)
	}
	if (result.status !== 0) {
		process.exit(result.status ?? 1)
	}
}

// Native test dependencies (better-sqlite3, sharp) are not needed to compile the library
// and their postinstalls are the slowest part of a fresh install.
run('corepack', ['pnpm', 'install', '--frozen-lockfile', '--ignore-scripts'])
// pnpm 10 starts cmd.exe without /c for lifecycle scripts on this Windows setup; its
// shell emulator runs the same scripts correctly.
run('corepack', ['pnpm', '--config.shell-emulator=true', 'build'])
writeFileSync(marker, state)
console.log('[git-install] built packages/baileys for the root package.')
