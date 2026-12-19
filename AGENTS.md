# Agent guide for dotfiles

## Scope and source ownership

This is a standalone chezmoi source repository for personal Linux user settings.
Read `README.md` before changing setup, tool management, or secret templates.
It may also be checked out as knowl's `dotfiles/` submodule. When nested, follow
applicable parent instructions too; do not require knowl to use this repository.

Check Git status before editing and preserve unrelated changes. Edit repository
sources, not generated home files. An independent `~/.local/share/chezmoi` clone
may exist: never assume this checkout and the default source are synchronized.
Do not reset, synchronize, commit, or push checkouts without authorization. If
publishing a submodule change is requested, push dotfiles first, then update
knowl's gitlink separately.

## Chezmoi conventions

- `dot_` represents a leading dot, `.tmpl` marks a template, and `executable_`
  produces an executable target. `private_` controls permissions, not encryption.
- Secret directories must render with mode 0700 and files with mode 0600.
- Keep repository-only documentation and tests in `.chezmoiignore`, including
  `AGENTS.md`; do not deploy agent instructions into the user's home.
- Prefer portable shell fragments and guarded optional commands. Keep
  machine-specific nonsecret overrides in unmanaged `~/.bashrc.local` and
  `~/.gitconfig.local`. Never put credentials in shell startup files.
- Keep chezmoi standalone. Install hooks bootstrap pinned standalone mise before
  installing its configured tools; neither hook should unlock the vault.
- Bootstrapping must use `--skip-secrets`: template evaluation occurs before
  install hooks can provide npm-installed Bitwarden CLI.

For an explicitly requested apply from this checkout, run from its root:

```sh
chezmoi --source "$PWD" diff --skip-secrets
chezmoi --source "$PWD" apply --skip-secrets
```

Apply mutates the real home and can download/install tools; it is not a routine
test. When used under knowl, `toolkits/env.sh` provides `setup`, `diff`, and
`apply [--secrets]` from the knowl root. Its optional `links` subcommand is
separate and privileged, not part of dotfiles apply. Do not start services or
run sudo as part of ordinary apply. Keep standalone chezmoi workflows supported;
do not add a dependency on knowl's script to this repository.
Do not add sudo/service restarts to mise postinstall hooks. On configured systemd/OpenRC
hosts, knowl's explicit `service-update` command handles validation/activation
after the upgrade has completed; ordinary install/apply stays portable.
Sing-box and VS Code are manual installations under `/opt/manual`, excluded
from mise config/locks. Sing-box config remains a chezmoi/Bitwarden template.
Its separate `service-setup` installs a fresh service without starting/enabling;
neither privileged command belongs in dotfiles apply or install hooks.

## Mise tools

`dot_config/mise/config.toml` and `mise.lock` manage Node and native tools.
Claude Code, Codex, and Bitwarden CLI are npm globals under `~/.local/share/npm`,
installed by Node's bundled npm. Keep `node.npm_shim = false`.
`dot_npmrc` supplies the prefix and allows only Claude's required install script.
Keep version selectors, lockfiles, resolver helpers, and version-sensitive templates aligned.
Review credential-handling Bitwarden CLI upgrades deliberately; retain its
explicit install-hook version pin rather than silently switching to `latest`.

Support Ubuntu, Gentoo, and Arch through upstream archives/official packages,
not apt-get, pacman, or emerge for managed tools. Document required host utilities
and runtime libraries. Do not claim unsupported architectures or musl support.
Do not upgrade installed tools, regenerate home lockfiles, or enable third-party
dependency lifecycle scripts merely to validate a documentation/source change.

## Credentials and proxy boundaries

- Store credential values in Bitwarden. Use native chezmoi `bitwarden` template
  calls and safe JSON/YAML escaping; do not introduce custom renderers or a
  credential-reference file without an explicit design request.
- Sing-box sources: `dot_config/private_sing-box/private_config.json.tmpl`
  (desktop) and `private_config.ios.json.tmpl` (iOS).
  Item `proxy:sing-box` supplies fields `UUID-8001`, `UUID-8003`, `UUID-8004`,
  `UUID-8005`, `SERVER_DMIT` (`vps-dmit`, default), `SERVER_NXL` (`vps-nxl`), and
  `PUBLIC_KEY` (VLESS-REALITY on port `39528`; Hysteria2 reuses the four UUID
  fields as passwords on port `59528` with `server_name: "www.bing.com"` and
  `insecure: true`). Clients switch via nested `vps-dmit`, `vps-nxl`, and
  `vps-auto` (`urltest` across all eight `8005` paths) under `res-select`,
  with `<dmit|nxl>-<vless|hy2>-<direct|relay>-*` tags and `relay-select` as the
  detour target for `*-relay-*`. Validate schema
  compatibility whenever the manual executable version or template changes.
  Preserve the reference profile's JSONC comments and formatting during
  migration; replace credential literals only. Test both parsed settings and
  complete mock-rendered text against the sanitized JSONC fixture.
  Server sources live in `dot_config/private_sing-box/private_server/` and render
  under `~/.config/sing-box/server` (shared across both `vps-dmit` and `vps-nxl`,
  ready to copy directly to each VPS):
  `config.json`, `conf/VLESS-REALITY-x9528.json` (port `39528`, also requires
  existing `PRIVATE_KEY`), and `conf/Hysteria2-x9528.json` (port `59528`, reuses
  `UUID-8001`..`UUID-8005` and keeps `/etc/sing-box/bin/tls.{cer,key}`).
  Do not invent additional vault fields beyond `SERVER_NXL`.
  The base server template reads custom field `SERVER` and the shared
  `login.username`/`login.password` from `oxylabs:residential-ip` for all four
  SOCKS outbounds. Keep ports unchanged and JSON-escape all three values.
  Preserve server files' formatting and routing;
  check `config.json` with `conf/*.json` together (stubbing VPS TLS paths only
  in an isolated scratch copy for local checks). No service/deployment action.
- Glab source: `dot_config/private_glab-cli/private_config.yml.tmpl`.
  Items `token:gitlab-pat` and `token:gitblue-pat` supply `login.password` for
  `gitlab.transwarp.io` and `gitblue.transwarp.io`. Keep per-host tokens separate;
  do not export a global GitLab token or confuse API auth with SSH Git auth.
- Never print, log, paste, or commit credentials, `BW_SESSION`, vault exports,
  or rendered secret files. Never reuse chat-pasted sessions or enable shell
  tracing for credential operations. Obtain vault access interactively only
  when requested; locking it can invalidate sessions in other shells.
- Use `--skip-secrets` for routine diff. Secret rendering, dry runs, template
  execution, and validation diagnostics can expose values. Prefer mock data;
  keep any live validation log private and local, not in agent tool output.
- Never `chezmoi add` rendered sing-box/glab files back into source. Apply their
  directories rather than individual files when parent directories are missing.
  Rendered plaintext remains usable after the vault is locked.
- Sing-box reads the generated JSON directly. Do not add a custom launcher,
  start proxies, change routing/TUN/services, or alter server deployment as an
  incidental client-config change. Validation does not prove remote connectivity.
- Clash/mihomo migration was reverted; this repository does not manage them.
  Age is not actively managed. Preserve external rollback backups/identities;
  do not delete them or rewrite credential-bearing history without authorization.

## Validation and handoff

Read the relevant tests first. From this repository's root:

```sh
sh -n run_onchange_before_10-install-mise.sh
mise exec -- node tests/sing-box-template.test.cjs
mise exec -- node tests/sing-box-server-template.test.cjs
mise exec -- node tests/glab-config.test.cjs
mise exec -- node tests/mise-install-hook.test.cjs
git diff --check
```

The template tests render/apply into temporary directories with mock vault data;
sing-box tests also call the installed engine. They require Node, standalone
chezmoi, and (for native validation) `/opt/manual/sing-box/sing-box`. If tools are missing, report
the limitation instead of installing dependencies or unlocking the live vault.
Ensure Node is on PATH: mock Bitwarden fixtures use an env-based Node shebang.
The install-hook test renders with nonsecret inputs and fake mise/tokens; verify
that inherited GitLab tokens are absent only in the public installer subprocess,
parent-shell state stays intact, and installer failures propagate.
Do not pass unrendered `.tmpl` hook files to shell syntax checks; render with
nonsecret/mock inputs first if testing the templated hook.

Report changed files, performed checks, and limitations. Distinguish mock tests
from live apply and connectivity checks. Never silently deploy edits to home or
copy them to another source clone. For requested cleanup, check references and
prefer recoverable moves for material data; retain unrelated user state.
