set shell := ["bash", "-euo", "pipefail", "-c"]
set positional-arguments := true

# These scripts import workspace libraries' TypeScript, which Node type-strips.
# package.json declares no module type, so Node warns once per run about
# reparsing them. Drop that one warning rather than silencing all of them.
node_typestrip := "node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON"

# Keep Nx's content-addressed cache across disposable git worktrees. Callers can
# override this when they need an isolated cache.
# llmlint: ignore[boundary_inputs_validated] just passes this path as one environment value to Nx; it is never interpolated into a shell command, and Nx owns directory-path validation.
export NX_CACHE_DIRECTORY := env_var_or_default("NX_CACHE_DIRECTORY", env_var_or_default("XDG_CACHE_HOME", env_var("HOME") + "/.cache") + "/nx/nick-derobertis-site")

# The push range the affected tier keys off, from the environment, defaulting to
# the last commit. The recipes that read it quote it into the shell and resolve
# it with `git rev-parse` before anything runs, so a value naming no commit is
# refused with the recipe's own message rather than handed to Nx.
base := env_var_or_default("NX_BASE", "HEAD~1")
head := env_var_or_default("NX_HEAD", "HEAD")

# package.json's `packageManager` names the one bun release this workspace
# installs with; a different bun can rewrite bun.lock, so bootstrap refuses it
# rather than installing through it.
# llmlint: ignore[changed_behavior_has_e2e] Bootstrap is developer and CI setup with no browser interface; it refuses a bun other than the pinned release with an actionable message before anything is installed.
bootstrap:
    want=$(node -p 'require("./package.json").packageManager'); [[ "$want" =~ ^bun@[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "bootstrap: package.json must declare an exact \"packageManager\": \"bun@x.y.z\"; restore it and rerun just bootstrap" >&2; exit 1; }; have="bun@$(bun --version 2>/dev/null || true)"; [[ "$have" = "$want" ]] || { echo "bootstrap: this workspace installs with $want but PATH provides ${have/#bun@/bun }; install $want (asdf install reads .tool-versions) and rerun just bootstrap" >&2; exit 1; }
    # llmlint: ignore[changed_behavior_has_e2e] Installing the locked dependencies is developer and CI setup with no browser interface; a failed install prints bun's log and stops bootstrap.
    log=$(mktemp); trap 'rm -f "$log"' EXIT; bun install --frozen-lockfile >"$log" 2>&1 || { cat "$log" >&2; echo "bootstrap: dependency install failed; check the lockfile and registry access, then rerun just bootstrap" >&2; exit 1; }
    scripts/ci/setup-ci-tools.sh || { echo "bootstrap: pinned CI tool installation failed; check the reported checksum or network error, then rerun just bootstrap" >&2; exit 1; }
    # llmlint: ignore[changed_behavior_has_e2e] Installing Chromium is developer and CI setup with no browser interface of its own; every Playwright journey fails loudly if the browser it provides is absent.
    log=$(mktemp); trap 'rm -f "$log"' EXIT; bun x playwright install chromium >"$log" 2>&1 || { cat "$log" >&2; echo "bootstrap: Chromium install failed; check Playwright system requirements, then rerun just bootstrap" >&2; exit 1; }
    # llmlint: ignore[changed_behavior_has_e2e] Bootstrap is a developer CLI with no browser interface; this path verifies the installer bytes and propagates download, integrity, and installation failures directly.
    if ! command -v screencomp >/dev/null; then installer=$(mktemp); log=$(mktemp); trap 'rm -f "$installer" "$log"' EXIT; curl -fsSL -o "$installer" https://raw.githubusercontent.com/nickderobertis/screencomp/2b801cc5d4f51d50264b7ff968b4b030ff054fdf/scripts/install.sh 2>"$log" || { cat "$log" >&2; echo "bootstrap: screencomp installer download failed; check network access and rerun just bootstrap" >&2; exit 1; }; actual=$(node -e 'const fs = require("node:fs"); const crypto = require("node:crypto"); process.stdout.write(crypto.createHash("sha256").update(fs.readFileSync(process.argv[1])).digest("hex"));' "$installer"); [[ "$actual" = dd4e02daf93c3f056b84b0555c03c60b8e8bfb29ecb462e7dfa4b84fd84202b4 ]] || { echo "bootstrap: screencomp installer checksum mismatch; verify GitHub repository access and rerun just bootstrap" >&2; exit 1; }; sh "$installer" --version v0.4.8 >"$log" 2>&1 || { cat "$log" >&2; echo "bootstrap: screencomp install failed; check network access and rerun just bootstrap" >&2; exit 1; }; fi

bootstrap-ci:
    # llmlint: ignore[changed_behavior_has_e2e] Installing the locked dependencies is CI setup with no browser interface; a failed install prints bun's log and stops the lint job.
    log=$(mktemp); trap 'rm -f "$log"' EXIT; bun install --frozen-lockfile >"$log" 2>&1 || { cat "$log" >&2; echo "bootstrap-ci: dependency install failed; check the lockfile and registry access, then rerun just bootstrap-ci" >&2; exit 1; }
    scripts/ci/setup-ci-tools.sh || { echo "bootstrap-ci: pinned CI tool installation failed; check the reported checksum or network error, then rerun just bootstrap-ci" >&2; exit 1; }

lint-workflows:
    scripts/ci/setup-ci-tools.sh --verify >/dev/null
    .tools/bin/actionlint .github/workflows/*.yml || { echo "lint-workflows: GitHub workflow validation failed; fix the actionlint findings above, then rerun just lint-workflows" >&2; exit 1; }
    .tools/bin/shellcheck scripts/ci/*.sh || { echo "lint-workflows: shell validation failed; fix the shellcheck findings above, then rerun just lint-workflows" >&2; exit 1; }
    # screencomp runs its injected capture callback with the container's /bin/sh,
    # and actionlint only shellchecks literal run: blocks, so check them as POSIX sh here.
    callbacks=$(mktemp -d); trap 'rm -rf "$callbacks"' EXIT; node scripts/visual/extract-injected-callbacks.mjs "$callbacks" >/dev/null && .tools/bin/shellcheck --shell=sh "$callbacks"/*.sh || { echo "lint-workflows: screencomp's injected capture callback is not valid POSIX sh; rewrite it without bash-only constructs, then rerun just lint-workflows" >&2; exit 1; }
    # Each verifier reports the contract it enforced, but a clean gate has to stay
    # quiet, so the three reports a reader needs are collected into this
    # recipe's single status line and the rest is dropped. Every verifier writes
    # its diagnostics to stderr, so nothing is hidden on failure. The
    # content-store report stays last: content-store-contract.spec.ts reads its
    # lane workdir up to the end of the line, so a report after it would join it.
    node scripts/visual/verify-visual-contract.mjs >/dev/null || { echo "lint-workflows: visual tool pins or capture contracts drifted; update visual-tools.json and every named consumer together" >&2; exit 1; }
    # llmlint: ignore[changed_behavior_has_e2e] This gate reads committed configuration and has no browser interface: it fails a push before any workflow runs, so a registry it rejects is one no artifact was built from and nothing it does reaches a visitor. federation-registry.spec.ts drives this exact command as a real subprocess over the committed tree and over one whose remote declaration has drifted.
    node scripts/workspace/generate-remote-registry.mjs --check >/dev/null || { echo "lint-workflows: libs/build-config/src/remotes.json disagrees with the remotes the project graph declares; rerun just generate-remote-registry and commit the result" >&2; exit 1; }
    node scripts/visual/verify-reference-migration.mjs >/dev/null || { echo "lint-workflows: PR #12 reference migration verification failed; repair the migration map or its owned baselines and retry" >&2; exit 1; }
    @# llmlint: ignore[changed_behavior_has_e2e] These gates read committed configuration and have no browser interface: they fail a push before any workflow runs, so nothing they reject can reach a visitor. runtime-pins.spec.ts and content-store-contract.spec.ts drive this exact command as a real subprocess over the committed tree and over copies with one pin or one restatement moved.
    @pins=$(node scripts/ci/verify-runtime-pins.mjs) || { echo "lint-workflows: workflow runtime pins drifted; align every workflow with package.json's packageManager and one Node version, then rerun just lint-workflows" >&2; exit 1; }; names=$({{node_typestrip}} scripts/publish/verify-content-store-contract.mjs) || { echo "lint-workflows: the content-store branch, checkout, or workdir names drifted; align every restatement with libs/publish-config/src/publish-fragment.ts, then rerun just lint-workflows" >&2; exit 1; }; images=$(node scripts/assets/optimize-images.mjs --check) || { echo "lint-workflows: committed image derivatives no longer match their images.json; run just optimize-images and commit the result, then rerun just lint-workflows" >&2; exit 1; }; echo "lint-workflows: $pins; $images; $names"

# `just check` is the AFFECTED tier: every target the push range
# NX_BASE..NX_HEAD (default HEAD~1..HEAD) can reach, which pull requests run
# against their merge base. `just check all` is the BROADER tier: one full
# sweep over every project, which CI runs on every push to `master` — the
# commit Pages deploys — so affected selection is never the only gate. The
# tier is a parameter of this one command rather than a second gate, so the
# two cannot drift, and just resolves it rather than a shell `if`: `just -n
# check all` prints the one command that will run, and a mistyped tier aborts
# instead of quietly buying the weaker one.
#
# `test` is not a dependency here: this recipe's own batch below runs the
# `test` target, and the `test` recipe's other half is an `e2e` batch, which
# is the composed host's suite a second time. What that dependency contributed
# beyond this recipe was exactly the duplicate the browser lanes exist to end.
#
# CI=1 is the supported warnings-as-errors contract for the Nx compiler,
# bundler, prerender, Playwright, and screenshot executors in this workspace.
#
# On the affected tier the browser and visual suites are one dispatch over the
# lanes `just gate-browser-lanes` selects, which is the affected selection
# unioned with the project that composes the served artifact. That union is
# what gates the composed artifact when the affected selection is empty, and
# it is also why the composed host's suite is dispatched exactly once: it used
# to run inside `nx affected -t e2e,screenshot` — which selects the shell
# for nearly any TypeScript change, because the shell owns the workspace's
# single `eslint .` run — and then again as an unconditional `nx run
# shell:e2e`, so the heaviest suite in the repository ran twice per commit.
# The full sweep's `--all` browser dispatch already includes `shell:e2e`, and
# `e2e` is uncached, so there too the composed host's suite runs once.
#
# The budgets run at the end of the body, at the same tier, so a registered
# budget over its threshold fails the gate. They are called from the body rather
# than as a dependency so the tier reaches them only once `check` has accepted
# it: a tier `check` refuses is reported as `check`'s, naming `just check`.
#
# The body below is `@`-prefixed, and its comments live here rather than in it,
# so a passing gate says one line: what it dispatched is fixed by this file, and
# what it found is what a reader is here for.
check tier="affected": lint-workflows
    @# llmlint: ignore[changed_behavior_has_e2e] This developer/CI command has no browser interface; it dispatches the real Playwright e2e and screenshot targets, whose user journeys and failure paths own browser coverage.
    @{{ if tier == "all" { "" } else if tier == "affected" { "base=" + quote(base) + "; head=" + quote(head) + '; git rev-parse --verify "$base^{commit}" >/dev/null && git rev-parse --verify "$head^{commit}" >/dev/null || { echo "check: NX_BASE and NX_HEAD must resolve to commits; set them to commits this clone has, or unset them to use the default HEAD~1..HEAD range, then rerun just check" >&2; exit 2; }; ' } else { error("check: unknown tier '" + tier + "'; use affected (the default) or all, then rerun just check") } }}log=$(mktemp); trap 'rm -f "$log"' EXIT; bun x biome check --error-on-warnings . >"$log" 2>&1 && CI=1 bun x nx {{ if tier == "all" { "run-many --all" } else { 'affected --base="$base" --head="$head"' } }} -t lint --parallel=3 --args="--error-on-warnings" >>"$log" 2>&1 && CI=1 bun x nx {{ if tier == "all" { "run-many --all" } else { 'affected --base="$base" --head="$head"' } }} -t typecheck,test,build,prerender --parallel=3 >>"$log" 2>&1 && {{ if tier == "all" { "CI=1 bun x nx run-many -t e2e,screenshot --all" } else { 'lanes=$(just gate-browser-lanes "$base" "$head" 2>>"$log") && CI=1 bun x nx run-many -t e2e,screenshot -p "$lanes"' } }} --parallel=3 >>"$log" 2>&1 || { cat "$log" >&2; echo "check: quality gate failed; fix warnings and errors above, then rerun just check{{ if tier == "all" { " all" } else { "" } }}" >&2; exit 1; }; just budgets {{ tier }}

# Canonical manual verification gate used by orchestration and contributors.
# llmlint: ignore[changed_behavior_has_e2e] This command-only alias has no browser interface and delegates unchanged to check, whose dispatched Playwright targets own real-browser coverage.
gate: check

# Print the browser and visual lanes `just check` dispatches for a push range:
# every affected project owning one of those suites, and the project that
# composes the served artifact, whose suite is gated on every push whether the
# affected selection reached it or not. `check` substitutes this recipe's output
# straight into its one `nx run-many`, so what this prints is what it runs. With
# no arguments it answers for the range `check` itself would use.
@gate-browser-lanes base="" head="":
    # llmlint: ignore[changed_behavior_has_e2e] This selection command has no browser interface; gate-browser-lanes.spec.ts drives this exact recipe as a real subprocess over a range reaching the composed host, one reaching only a remote, and one reaching nothing, and drives Nx's own task graph for the dispatch its output produces.
    base="${1:-${NX_BASE:-HEAD~1}}"; head="${2:-${NX_HEAD:-HEAD}}"; [[ "$base" != -* && "$head" != -* ]] && git rev-parse --verify "$base^{commit}" >/dev/null 2>&1 && git rev-parse --verify "$head^{commit}" >/dev/null 2>&1 || { echo "gate-browser-lanes: base and head must resolve to commits; pass the push range (for example just gate-browser-lanes HEAD~1 HEAD after fetching it), or pass no arguments to use the range just check would, then rerun just gate-browser-lanes <base> <head>" >&2; exit 2; }; err=$(mktemp); trap 'rm -f "$err"' EXIT; affected=$(bun x nx show projects --affected --base="$base" --head="$head" --json 2>"$err") || { cat "$err" >&2; echo "gate-browser-lanes: Nx could not resolve the affected projects between $base and $head; fix the error above, or fetch the missing commits, then rerun just gate-browser-lanes $base $head" >&2; exit 1; }; printf '%s' "$affected" | node scripts/workspace/gate-browser-lanes.mjs || { echo "gate-browser-lanes: the gate's browser lanes could not be derived from the affected selection; fix what the reason above names, then rerun just gate-browser-lanes $base $head" >&2; exit 1; }

test:
    base="${NX_BASE:-HEAD~1}"; head="${NX_HEAD:-HEAD}"; git rev-parse --verify "$base^{commit}" >/dev/null && git rev-parse --verify "$head^{commit}" >/dev/null || { echo "test: NX_BASE and NX_HEAD must resolve to commits; set each to a commit git rev-parse accepts, such as NX_BASE=origin/master, or unset both to test HEAD~1..HEAD, then rerun just test" >&2; exit 2; }; log=$(mktemp); trap 'rm -f "$log"' EXIT; CI=1 bun x nx affected -t test,e2e --base="$base" --head="$head" --parallel=3 >"$log" 2>&1 || { cat "$log" >&2; echo "test: browser or unit tests failed; fix the findings above and rerun just test" >&2; exit 1; }

lint:
    log=$(mktemp); trap 'rm -f "$log"' EXIT; bun x nx run-many -t lint --all --args="--error-on-warnings" >"$log" 2>&1 && bun x nx run-many -t typecheck --all >>"$log" 2>&1 || { cat "$log" >&2; echo "lint: lint or typecheck failed; fix the findings above and rerun just lint" >&2; exit 1; }

format:
    bun x biome check --write . || { echo "format: Biome could not format the workspace; fix its reported configuration or syntax error, then rerun just format" >&2; exit 1; }

# Rewrite the canonical remote registry from the remotes the project graph
# declares. Run this after adding, renaming, or retiring a remote; the same
# derivation is checked by just lint-workflows.
generate-remote-registry:
    @# llmlint: ignore[changed_behavior_has_e2e] This developer CLI has no browser interface: it writes a build input before anything is built, so a declaration it refuses is one no artifact can be built from and there is nothing for a visitor to observe. federation-registry.spec.ts drives this exact recipe as a real subprocess and holds the bytes it writes to the committed registry.
    @node scripts/workspace/generate-remote-registry.mjs || { echo "generate-remote-registry: the remote registry could not be derived from the project graph; fix what the reason above names, then rerun just generate-remote-registry" >&2; exit 1; }

# Encode every owner's declared originals into the derivatives and
# `OptimizedImage` modules committed under its `src/assets/optimized/`, or,
# with `--check`, fail naming each one that no longer matches its images.json.
# Encoding happens only here, ahead of time, so no build depends on it.
optimize-images *args:
    @# llmlint: ignore[changed_behavior_has_e2e] This developer CLI has no browser interface: it writes committed build inputs before anything is built. optimize-images.spec.ts drives this exact recipe as a real subprocess over fixture originals through writing, every --check refusal and the refused upscale, and the shell's image-provenance journey drives the derivatives it wrote in a real browser.
    @node scripts/assets/optimize-images.mjs "$@" || { echo "optimize-images: fix what the reason above names, then rerun just optimize-images $*" >&2; exit 1; }

# Rewrite the related-software slice the courses pane reads from the vendored
# CV domains, or with `--output <path>` write it there instead. After
# re-vendoring the CV data, `just generate-cv-slices` runs it with every other
# slice; the slice's spec fails until the committed file matches.
generate-related-software *args:
    @# llmlint: ignore[changed_behavior_has_e2e] This developer CLI has no browser interface: it writes a committed data slice before anything is built. scripts/workspace/related-software.spec.ts drives this recipe as a real subprocess over the vendored CV data, and the courses journeys render the slice it wrote in a real browser through both render paths.
    @node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON libs/data-access-courses/scripts/generate-related-software.ts "$@" || { echo "generate-related-software: the slice could not be derived from the vendored CV domains; fix what the reason above names, then rerun just generate-related-software" >&2; exit 1; }

# Rewrite the research slice the research page reads from the vendored CV
# domains — the research domain without each category's logo_svg_text, which the
# page draws from apps/research's own derivatives instead — or with
# `--output <path>` write it there instead. The slice's spec fails until the
# committed file matches.
generate-research-slice *args:
    @# llmlint: ignore[changed_behavior_has_e2e] This developer CLI has no browser interface: it writes a committed data slice before anything is built. scripts/workspace/research-slice.spec.ts drives this recipe as a real subprocess over the vendored CV data, and the research journeys render the slice it wrote in a real browser through both render paths.
    @node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON libs/data-access-research/scripts/generate-research-slice.ts "$@" || { echo "generate-research-slice: the slice could not be derived from the vendored CV domains; fix what the reason above names, then rerun just generate-research-slice" >&2; exit 1; }

# Rewrite every committed slice cut from the vendored CV data: the one step to
# run after re-vendoring it, so one refresh keeps every slice current.
generate-cv-slices:
    @# llmlint: ignore[changed_behavior_has_e2e] This developer CLI has no browser interface: it only runs the two slice recipes above, each of which its own spec drives as a real subprocess.
    @just generate-related-software
    @just generate-research-slice

upgrade:
    log=$(mktemp); trap 'rm -f "$log"' EXIT; bun update --latest --recursive >"$log" 2>&1 || { cat "$log" >&2; echo "upgrade: dependency update failed; resolve the reported registry or dependency conflict, then rerun just upgrade" >&2; exit 1; }
    just check

test-e2e:
    log=$(mktemp); trap 'rm -f "$log"' EXIT; CI=1 bun x nx run shell:e2e >"$log" 2>&1 || { cat "$log" >&2; echo "test-e2e: browser integration failed; fix the failing journey above and rerun just test-e2e" >&2; exit 1; }

prerender:
    log=$(mktemp); trap 'rm -f "$log"' EXIT; CI=1 bun x nx run shell:prerender >"$log" 2>&1 || { cat "$log" >&2; echo "prerender: static Pages artifact failed; fix the build or artifact validation above and rerun just prerender" >&2; exit 1; }

# Print the publish-lane matrix for a push range, or every lane when no range
# is given. The Pages workflow's affected job is the only caller.
@publish-lanes base="" head="":
    # llmlint: ignore[changed_behavior_has_e2e] This selection command has no browser interface; publish-lanes.spec.ts drives the real CLI it delegates to through affected selection, the seed-everything path, and invalid input.
    base="$1"; head="$2"; if [[ -z "$base" ]]; then {{node_typestrip}} scripts/publish/publishable-apps.mjs --all; else [[ "$base" != -* && "$head" != -* ]] && git rev-parse --verify "$base^{commit}" >/dev/null 2>&1 && git rev-parse --verify "$head^{commit}" >/dev/null 2>&1 || { echo "publish-lanes: base and head must resolve to commits; pass the push range (for example just publish-lanes HEAD~1 HEAD after fetching it), or pass no arguments to select every lane" >&2; exit 2; }; err=$(mktemp); trap 'rm -f "$err"' EXIT; affected=$(bun x nx show projects --affected --with-target build --base="$base" --head="$head" --json 2>"$err") || { cat "$err" >&2; echo "publish-lanes: Nx could not resolve the affected projects between $base and $head; fix the error above, or fetch the missing commits, then rerun just publish-lanes $base $head" >&2; exit 1; }; printf '%s' "$affected" | {{node_typestrip}} scripts/publish/publishable-apps.mjs; fi

# Build one app's own bundle, which is all a publish lane is allowed to publish.
# Nx adds the remote builds a host resolves its federated declarations from.
@build-app app:
    # llmlint: ignore[changed_behavior_has_e2e] This build command has no browser interface; it dispatches the real Nx build target whose published output every standalone and host-composed browser journey drives.
    status=0; lane=$({{node_typestrip}} scripts/publish/publishable-apps.mjs --lane "$1") || status=$?; if (( status != 0 )); then if (( status == 2 )); then echo "build-app: app must name a publish lane; the reason above lists every lane, so pass one from just publish-lanes and rerun just build-app <app>" >&2; else echo "build-app: the publish lanes could not be resolved; fix the error above and rerun just build-app <app>" >&2; fi; exit "$status"; fi; log=$(mktemp); trap 'rm -f "$log"' EXIT; CI=1 bun x nx run "$lane:build" >"$log" 2>&1 || { cat "$log" >&2; echo "build-app: building $lane failed; fix the errors above and rerun just build-app $lane" >&2; exit 1; }

# Write one app's already-built bytes to its own subtree of the content-store
# branch. Every input arrives as PUBLISH_* environment values, which
# scripts/publish/publish-fragment.mjs validates before it touches git.
@publish-fragment:
    # llmlint: ignore[changed_behavior_has_e2e] This publish CLI has no browser interface; publish-fragment.spec.ts drives it against a real local bare repository, and the bytes it stores reach the browser only once the compose lane assembles them.
    {{node_typestrip}} scripts/publish/publish-fragment.mjs

# Assemble and gate the Pages artifact from bytes that are already published.
# This builds nothing: it is the compose-and-deploy lane's whole workload, and
# it is idempotent full state, so a superseded run loses no publisher's bytes.
@compose store output:
    # llmlint: ignore[changed_behavior_has_e2e] This assembly CLI has no browser interface; compose.spec.ts drives it over a fixture content store, and site.spec.ts plus every feature journey drive the artifact it emits in a real browser.
    store="$1"; output="$2"; [[ "$store" != *..* && -d "$store" ]] || { echo "compose: store must be a readable content-store apps directory; check out the content-store branch and rerun just compose <store>/apps <output>" >&2; exit 2; }; [[ "$output" != *..* && "$output" == dist/?* ]] || { echo "compose: output must be a workspace-relative build directory beneath dist/, which is the only tree compose may write into; pass one such as dist/site and rerun just compose $store <output>" >&2; exit 2; }; log=$(mktemp); trap 'rm -f "$log"' EXIT; FRAGMENT_ROOT="$store" COMPOSE_OUTPUT="$output" {{node_typestrip}} scripts/compose/compose.mjs >"$log" 2>&1 && STATIC_ARTIFACT_ROOT="$output" {{node_typestrip}} scripts/artifact/check-static-artifact.mjs >>"$log" 2>&1 || { cat "$log" >&2; echo "compose: assembling the published fragments failed; publish the app named above, then rerun just compose $store $output" >&2; exit 1; }

# Network-dependent Lighthouse comparison; intentionally excluded from `check`.
perf url="" runs="":
    @log=$(mktemp); trap 'rm -f "$log"' EXIT; PERF_URL="$1" PERF_RUNS="$2" bun x nx run shell:perf --output-style=static >"$log" 2>&1 || { cat "$log" >&2; echo "perf: audit failed; correct the reported URL/browser issue and rerun just perf" >&2; exit 1; }; grep -m1 '^Performance comparison complete' "$log" || { cat "$log" >&2; echo "perf: the audit exited cleanly but printed no 'Performance comparison complete' summary, so its result is unknown; read the output above for where shell:perf stopped and rerun just perf" >&2; exit 1; }

perf-compare new_url="" original_url="" runs="":
    @log=$(mktemp); trap 'rm -f "$log"' EXIT; PERF_URL="$1" PERF_ORIGINAL_URL="$2" PERF_RUNS="$3" bun x nx run shell:perf --output-style=static >"$log" 2>&1 || { cat "$log" >&2; echo "perf-compare: audit failed; correct the reported URL/browser issue and rerun just perf-compare" >&2; exit 1; }; grep -m1 '^Performance comparison complete' "$log" || { cat "$log" >&2; echo "perf-compare: the audit exited cleanly but printed no 'Performance comparison complete' summary, so its result is unknown; read the output above for where shell:perf stopped and rerun just perf-compare" >&2; exit 1; }

perf-refresh-report:
    @log=$(mktemp); trap 'rm -f "$log"' EXIT; {{node_typestrip}} scripts/perf/performance-audit.mjs --refresh-report >"$log" 2>&1 || { cat "$log" >&2; echo "perf-refresh-report: rendering the readable report failed; correct the structured findings and rerun just perf-refresh-report" >&2; exit 1; }

perf-check-report:
    @log=$(mktemp); trap 'rm -f "$log"' EXIT; {{node_typestrip}} scripts/perf/performance-audit.mjs --check-report >"$log" 2>&1 || { cat "$log" >&2; echo "perf-check-report: readable report verification failed; rerun just perf-refresh-report and commit the refreshed report" >&2; exit 1; }

# Build the complete federated artifact before serving it at the Pages base path.
serve: prerender
    {{node_typestrip}} scripts/serve/serve-e2e.mjs

# Serve one named app from source with hot module replacement, against every
# other app's built output, at the same base path Pages publishes. The argument
# is validated before anything is built, so a name this workspace cannot serve
# costs a diagnostic rather than thirteen production builds.
#
# The compose below pins NODE_ENV, for the mirror of the reason
# scripts/serve/serve-dev.mjs pins it to `development` for the server itself:
# these two builds want opposite modes out of one command, and both read the
# ambient value. The artifact the siblings come from is the production one Pages
# publishes, whatever NODE_ENV the caller happened to carry — and a caller does
# carry one, because Vitest sets NODE_ENV=test for every spec, including the one
# that drives this recipe. Left ambient, that composed a development artifact
# into dist/apps/shell and into the Nx cache entry `shell:prerender` shares with
# every browser suite in the gate, which then hydrated the built site against
# development bundles and failed on mismatched render output.
@serve-dev app:
    # llmlint: ignore[changed_behavior_has_e2e, tool_output_is_signal] This developer command has no browser interface of its own, and it has no success to be quiet about either: the last thing it runs is a foreground development server whose stream — compilations, hot replacements, build and type errors — is the whole reason a developer starts it, so scripts/serve/serve-dev.mjs inherits that stream and this recipe passes it through. It validates a name, claims the artifact, and hands the serving to the real Nx dev-server target. serve-dev.spec.ts drives this exact recipe as a real subprocess and drives the page it serves — and the edit it hot-replaces into that page — through a real browser.
    status=0; app=$({{node_typestrip}} scripts/serve/serve-dev.mjs --app "$1") || status=$?; if (( status != 0 )); then if (( status == 2 )); then echo "serve-dev: app must name an app this workspace serves from source; the reason above lists every one, so pass one and rerun just serve-dev <app>" >&2; else echo "serve-dev: the servable apps could not be resolved; fix the error above and rerun just serve-dev <app>" >&2; fi; exit "$status"; fi; log=$(mktemp); trap 'rm -f "$log"' EXIT; NODE_ENV=production just prerender >"$log" 2>&1 || { cat "$log" >&2; echo "serve-dev: the built output the sibling apps are served from could not be composed; fix what the prerender failure above names, then rerun just serve-dev $app" >&2; exit 1; }; {{node_typestrip}} scripts/serve/serve-dev.mjs "$app" || { echo "serve-dev: the $app development server stopped; fix the error above and rerun just serve-dev $app" >&2; exit 1; }

e2e-affected-files file:
    # llmlint: ignore[tool_output_is_signal] This proof command intentionally preserves unedited Nx selection and execution output for docs/integration-proof.md.
    file="$1"; [[ "$file" != /* && "$file" != *..* && -f "$file" ]] || { echo "e2e-affected-files: file must be a tracked workspace-relative file" >&2; exit 2; }; bun x nx show projects --affected --files="$file" --with-target=e2e --json && bun x nx affected -t e2e --files="$file" --parallel=3

# Print the build projects selected by a prospective single-file edit.
# llmlint: ignore[changed_behavior_has_e2e] This developer CLI has no browser interface; affected-build-projects.spec.ts drives its real `just` subprocess through success and validation failures.
affected-build-projects file:
    file="$1"; [[ "$file" != /* && "$file" != *..* && -f "$file" ]] || { echo "affected-build-projects: file must be a workspace-relative file that exists, such as apps/awards/src/page.tsx; correct the path and rerun just affected-build-projects <file>" >&2; exit 2; }; bun x nx show projects --affected --files="$file" --with-target=build --json

# Print the projects whose prerender a prospective single-file edit selects,
# which is the other half of the composition economics the build selection
# above reports: whether the edit recomposes the served artifact at all.
# llmlint: ignore-block[changed_behavior_has_e2e] This developer CLI has no browser interface; whether an edit recomposes the artifact is a graph fact with nothing for a visitor to observe. affected-build-projects.spec.ts drives its real `just` subprocess through both selections it reports and its rejected-input path, and site.spec.ts drives the artifact the selection governs in a real browser.
affected-prerender-projects file:
    @file="$1"; [[ "$file" != /* && "$file" != *..* && -f "$file" ]] || { echo "affected-prerender-projects: file must be a workspace-relative file that exists, such as apps/awards/src/page.tsx; correct the path and rerun just affected-prerender-projects <file>" >&2; exit 2; }; bun x nx show projects --affected --files="$file" --with-target=prerender --json || { echo "affected-prerender-projects: Nx could not resolve the prerender selection; fix the project-graph error reported above and rerun just affected-prerender-projects <file>" >&2; exit 1; }
# llmlint: ignore-end[changed_behavior_has_e2e]

e2e-project project:
    project="$1"; [[ "$project" =~ ^[a-z][a-z0-9-]*$ ]] || { echo "e2e-project: project must be a valid Nx project name; list the ones with an e2e target with bun x nx show projects --with-target=e2e, then rerun just e2e-project <project>" >&2; exit 2; }; log=$(mktemp); trap 'rm -f "$log"' EXIT; CI=1 bun x nx run "$project:e2e" >"$log" 2>&1 || { cat "$log" >&2; echo "e2e-project: remote browser journey failed; fix the failure above and rerun just e2e-project $project" >&2; exit 1; }

setup-llmlint:
    # llmlint: ignore[changed_behavior_has_e2e] This developer-only installer has no browser interface; its success and failure output contracts are exercised through real subprocess tests in tooling-ci.
    log=$(mktemp); trap 'rm -f "$log"' EXIT; ./scripts/ci/setup-llmlint.sh >"$log" 2>&1 || { cat "$log" >&2; echo "setup-llmlint: setup failed; resolve the diagnostic above and rerun just setup-llmlint" >&2; exit 1; }; echo "setup-llmlint: llmlint is ready"

# llmlint: ignore[changed_behavior_has_e2e] This command-only recipe has no browser interface and delegates to the real registry/integrity installer.
setup-llm-harness:
    # llmlint: ignore[changed_behavior_has_e2e] This command-only delegation has no browser interface; the script exercises the real npm boundary.
    ./scripts/ci/setup-llm-harness.sh

lint-llm:
    llmlint

# Judge the branch diff as the cached Nx target `tooling-workspace:lint-llm-diff`.
# `scripts/workspace/AGENTS.md` owns what that cache key covers and how to force a fresh
# judgement; what this recipe decides is its arguments.
#
# The first argument is the diff base, not a file: llmlint's trailing FILES
# positional replaces the configured globs, and a path it cannot match is a
# silent exit 0, so a ref left there drops most rules and reports a pass over a
# fraction of the ruleset. Files, when you really want to narrow the run, come
# after the base. With no base at all, the lifecycle's own comparison identity
# names it. `--rejudge` anywhere forces one fresh judgement.
@lint-llm-diff *args:
    # llmlint: ignore[changed_behavior_has_e2e] This developer CLI has no browser interface; it judges the working tree and reports an exit status, so nothing it does is observable to a visitor. lint-llm-diff.spec.ts drives this exact recipe as a real subprocess through the default base, an explicit ref, a range, pass-through files, both rejected-input paths, and a reported-findings failure, and llmlint-cache.spec.ts drives it through real Nx for the verdicts it may and may not replay.
    node scripts/workspace/lint-llm-diff.mjs "$@"

lint-llm-validate *args:
    llmlint validate {{args}}

# The onebudgetspec budgets `check` runs at its tier: every budget domain's
# `budgets` and `budgets-host` targets (references/tools/onebudgetspec.md in the
# create-repo skill), then the root `budgets.yaml` when one exists — strictly,
# leaving out only the `release-tail` and `host-variable` labels this site
# registers no budget under. The affected tier refuses a range naming no commit
# itself, because it also runs on its own. It hands that range to
# `tooling-perf:lighthouse` as PERF_LIGHTHOUSE_BASE/HEAD, which measures only
# the routes Nx reports affected; the full sweep clears them to measure all.
budgets tier="affected":
    @# llmlint: ignore[changed_behavior_has_e2e] This gate command has no browser interface; budgets.spec.ts drives this exact recipe and `just check` as real subprocesses over workspaces whose budget passes and fails.
    @{{ if tier == "all" { "" } else if tier == "affected" { "base=" + quote(base) + "; head=" + quote(head) + '; git rev-parse --verify "$base^{commit}" >/dev/null 2>&1 && git rev-parse --verify "$head^{commit}" >/dev/null 2>&1 || { echo "budgets: NX_BASE and NX_HEAD must resolve to commits; set them to commits this clone has, or unset them to use the default HEAD~1..HEAD range, then rerun just budgets" >&2; exit 2; }; ' } else { error("budgets: unknown tier '" + tier + "'; use affected (the default) or all, then rerun just budgets") } }}log=$(mktemp); trap 'rm -f "$log"' EXIT; {{ if tier == "all" { "PERF_LIGHTHOUSE_BASE= PERF_LIGHTHOUSE_HEAD= " } else { 'PERF_LIGHTHOUSE_BASE="$base" PERF_LIGHTHOUSE_HEAD="$head" ' } }}CI=1 bun x nx {{ if tier == "all" { "run-many --all" } else { 'affected --base="$base" --head="$head"' } }} -t budgets budgets-host --parallel=3 --output-style=static >"$log" 2>&1 || { cat "$log" >&2; echo "budgets: a project budget is over its threshold or could not be measured; fix what the report above names, then rerun just budgets{{ if tier == "all" { " all" } else { "" } }}" >&2; exit 1; }; [ ! -f budgets.yaml ] || bun x onebudgetspec check budgets.yaml --exclude-label release-tail --exclude-label host-variable >"$log" 2>&1 || { cat "$log" >&2; echo "budgets: a budget in budgets.yaml is over its threshold or could not be measured; fix what the report above names, then rerun just budgets{{ if tier == "all" { " all" } else { "" } }}" >&2; exit 1; }
