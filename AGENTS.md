# Developing a SiYuan plugin

## Identify the task before editing

Check the repository, remotes, branch, working tree and the user's goal. A fork or a copy can still be used to contribute to the sample. The name `plugin-sample` alone does not identify a new project.

* **Maintaining the official sample** — Keep the demonstrations, tests and both build targets. Change only the requested example or tooling. Skip the initialization steps below.
* **Starting a new plugin from the template** — Confirm that the user wants to turn this copy into their own plugin. Follow the initialization steps once, in their copy only.
* **Changing an existing plugin** — Follow its current structure and scripts. Preserve its identity, settings, stored data and unrelated features. Skip initialization even if some sample files remain.

If the intent is unclear, ask before removing anything. For plugin work, establish the target SiYuan version, supported frontends, user entry point, expected behavior and any data the plugin will read or change. Ask only for missing decisions that affect the implementation. Propose a small first version and a way to test it.

## Initialize a new plugin once

1. Record the starting Git revision and inspect uncommitted changes. Agree on what to keep and remove before trimming. Work in a repository outside all SiYuan workspaces.
2. Read `src/index.ts`, `src/kernel.ts`, `plugin.json` and the build scripts. Keep the smallest example that demonstrates the requested behavior. Remove unused commands, UI, event handlers, styles and translations together. Replace sample-specific tests with coverage for the retained behavior.
3. For a frontend-only plugin, remove kernel RPC bindings, calls and state listeners from the frontend. Omit `kernels` in `plugin.json`, remove `src/kernel.ts` and `webpack.kernel.config.js`, and drop the `dist/kernel.js` copy rule in `webpack.config.js`. In `package.json`, point `dev` and `build` at `pnpm run dev:app` and `pnpm run build:app` respectively and remove the two kernel scripts. Calling public HTTP APIs does not require a kernel plugin.
4. Match the plugin name to the user's repository. Update `package.json`, `plugin.json`, README files, images and language files together. Remove sample funding links, publish data and settings declarations that no longer apply. Use real author and repository details. Declare only supported platforms and a verified minimum app version.
5. Build from a clean output directory. Check for stale generated files from earlier builds, especially `kernel.js` at the root or in `dist/`. Never delete unrecognized files. Update these instructions to reflect the resulting project and remove this one-time checklist.

## Implement and review

* Check the installed `siyuan` declarations, [Petal](https://github.com/siyuan-note/petal), the [kernel API reference](https://github.com/siyuan-note/siyuan/blob/master/docs/API.md) and the [target SiYuan release](https://github.com/siyuan-note/siyuan/releases) before relying on an API. Verify availability on the target frontend. Do not invent methods or infer runtime support from types alone.
* Use public plugin APIs for UI and kernel APIs for note and workspace data. Never edit workspace files with Node.js or Electron. Check response codes, handle missing targets and prevent duplicate writes. If a write times out, check its result before retrying.
* Keep UI strings in `src/i18n/` and use `this.i18n`. Keep language keys and placeholders aligned. Scope styles to the plugin and use theme variables.
* Register layout-dependent UI in `onLayoutReady`. In `onunload`, release the plugin's listeners, timers, observers and other resources even after partial initialization. Ignore late responses after unload. Preserve user data across disable and re-enable.

## Build, test and recover

* Check `package.json` for the Node.js and pnpm versions. Install with `pnpm install --frozen-lockfile`. Use the project's current scripts. In the sample, `pnpm run dev` watches and writes to the repository root. Stop it before packaging. `pnpm run lint` applies fixes, so review the diff and isolate it if there are unrelated edits.
* Run `pnpm test` and `pnpm run build`. Inspect the new `package.zip` for root-level `plugin.json`, `index.js` and all referenced resources. Verify that a frontend-only archive has no `kernel.js`. Exclude Git metadata, credentials, dependencies and test data.
* Deliver the ZIP for manual installation by default. Do not discover or modify the user's daily workspace, request its API token, or link the repository into it. Installation and activation can run code and need explicit user authorization. Use a separate, unsynced test workspace with disposable notes. See the [README](README.md) for the local installation steps.
* Test the requested action, error handling, repeated use, disable and re-enable on the claimed frontends. Check light and dark themes for UI changes. Report checks actually run, untested cases and the artifact path. A successful build cannot verify a running plugin.
* Review `git diff` and `git status`. Save small, working commits when authorized. Keep unrelated changes out and ask before publishing. To undo a committed change, identify it with `git log --oneline`, review it with `git show`, then use `git revert` with user approval. Rebuild and reinstall the restored version in the test workspace. Git cannot undo changes to notes or plugin data.
