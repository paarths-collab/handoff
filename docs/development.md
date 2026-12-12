# Developer guide

For the maintainer. Handoff does not accept outside code contributions; see [CONTRIBUTING.md](../CONTRIBUTING.md).

### What's in this repository

```mermaid
flowchart TB
    core["packages/core<br/>parse · plan · export · limits"]
    ui["packages/ui<br/>shared React workspace"]
    desktop["apps/desktop<br/>Tauri 2 app (Rust + React)"]
    ext["apps/extension<br/>WXT extension: Chrome · Firefox"]
    film["apps/film<br/>Remotion product film"]
    core --> ui
    ui --> desktop
    ui --> ext
    core --> desktop
    core --> ext
```

| Path | What it is |
|---|---|
| `packages/core` | Reads Arc sidebars and Handoff packs, plans moves, exports bookmarks/archive/CSV/pack, enforces import limits |
| `packages/ui` | The shared preview workspace used by the app and the extension |
| `apps/desktop` | The native app (Tauri 2). Rust side: file discovery and grants, profile listing and launching, saving exports |
| `apps/extension` | The browser extension that creates tabs, tab groups and bookmarks, with Undo |
| `apps/film` | The product film, written in [Remotion](https://www.remotion.dev); see [its README](../apps/film/README.md) |
| `scripts/` | Packaging, the Mac installer and repository checks |

The website, web converter and browser guides live in the separate [handoff-website](https://github.com/paarths-collab/handoff-website) repository.

### Run it from source

You need the Node version in `.nvmrc`, the pnpm version in `package.json` and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform.

```sh
git clone https://github.com/paarths-collab/handoff.git
cd handoff
pnpm install --frozen-lockfile
pnpm --filter @handoff/desktop exec tauri dev
```

Choose [`fixtures/tiny.json`](../fixtures/tiny.json), a synthetic sidebar with one Space and three tabs. Synthetic `.test` links do not resolve on the internet.

For the extension, run `pnpm --filter @handoff/extension build` and load `apps/extension/.output/chrome-mv3` unpacked in a disposable Chromium profile.

Prefer a coding agent? Open the folder in Claude Code, Codex or Cursor and paste the [setup prompt](setup-prompt.txt) ([guide](agent-setup.md)). It installs dependencies and launches the app; it never commits, publishes or changes your browsers on its own.

### Checks

| Command | What it runs |
|---|---|
| `pnpm check` | TypeScript, lint, formatting, unit and property tests, builds, manifest and fixture-privacy checks, the pinned-Actions check and the production dependency audit |
| `pnpm e2e` | Playwright: the desktop UI with a mocked native bridge and the real Chromium extension (run `pnpm build` and `pnpm exec playwright install chromium` first) |
| `pnpm mutation` | Mutation tests for the core engine |
| `cargo test --locked` · `cargo clippy --locked --all-targets -- -D warnings` | Native tests and lints, in `apps/desktop/src-tauri` |

### CI and releases

```mermaid
flowchart LR
    P["push / pull request"] --> CI["App and extension CI<br/>Linux checks + macOS and Windows native tests"]
    M["manual run<br/>build-downloads"] --> DL["Mac DMG + Windows ZIP<br/>as artifacts"]
    T["version tag v1.2.3"] --> R["Draft desktop release<br/>CI → builds → SHA256SUMS → draft"]
    R --> H["Maintainer reviews and publishes"]
```

- Every third-party GitHub Action is pinned to a commit SHA, and Rust to a fixed version. The only job that can write to the repository runs no third-party Actions.
- **To release:** on an up-to-date `main` with no uncommitted changes, run `pnpm release patch` (or `minor`, `major`, or an exact version like `1.2.3`). It updates the version in all 9 places, commits, tags `vX.Y.Z`, pushes and starts **Draft desktop release**. When the draft is ready, add notes and publish it. Use `pnpm release patch --dry-run` to see the changes first (`git checkout .` undoes them).
- To build a Windows download yourself on Windows x64 (Rust MSVC, Visual Studio C++ Build Tools): `pnpm install --frozen-lockfile` then `pnpm package:windows`.
- Builds use ad hoc macOS signing; Apple notarization and Windows code signing are not configured yet.
- **Download counts:** **Record downloads** runs daily and saves each release's GitHub download count to the [`download-stats`](https://github.com/paarths-collab/handoff/tree/download-stats) branch, with a summary table and daily history. Run it by hand from the Actions tab to update now. It reads only GitHub's public release counters; the app and extension still make no network requests.

### More

[Changelog](../CHANGELOG.md) · [Contributing](../CONTRIBUTING.md) · [Security policy](../SECURITY.md) · [Threat model](security/threat-model.md) · [Arc file format](arc-format.md) · [Build decisions](decisions.md) · [Third-party notices](../THIRD_PARTY_NOTICES.md)
