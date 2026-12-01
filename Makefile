.PHONY: verify demo install browsers lint typecheck build test guardrails e2e e2e-gallery e2e-nuxt e2e-site evals evals-test evals-check

# The targets run in the order they are listed, also under `make -j`.
.NOTPARALLEL:

# The browsers to install, flags for the install, the engines the gallery checks run in, and flags
# for the Playwright runs. `make verify` uses them as they stand. CI shares the work between jobs
# by giving one browser and one engine on the command line, as in `make e2e-gallery ENGINES=firefox`.
BROWSERS = chromium firefox webkit
BROWSER_INSTALL_FLAGS =
ENGINES = chromium firefox webkit
PLAYWRIGHT_FLAGS =

# Everything CI runs, with the same targets CI runs, from a fresh clone with Node 22 and pnpm.
# The quick checks come first. CI shares the targets between jobs that run side by side:
# `.github/workflows/ci.yml`.
verify: install browsers lint typecheck build test guardrails e2e evals

# The site with the eval results, on this machine: everything is installed and built, the screen
# of every run of every stored round that is not superseded is built from its stored files, the
# site is generated with them, and it is served. The address is printed when it is. Nothing here
# starts an agent or calls an API.
demo: install build
	pnpm --filter @varde/evals run evals render --all
	pnpm --filter @varde/site run generate
	pnpm --filter @varde/site run serve

install:
	pnpm install --frozen-lockfile

# The browsers the tests run in: Chromium for the component tests and the Nuxt fixture, and
# Chromium, Firefox and WebKit for the gallery checks. Does nothing when they are already installed.
browsers:
	pnpm playwright:install $(BROWSER_INSTALL_FLAGS) $(BROWSERS)

lint:
	pnpm lint

# `pnpm typecheck` builds every package first, in dependency order, and the test targets build
# before they test, so each of the targets below can be run alone. A package's own scripts build
# nothing but that package.

typecheck:
	pnpm typecheck

build:
	pnpm build

# The tests of every package but the eval harness. Its tests install and build applications, and
# have a target of their own, `evals-test`, and a job of their own in CI. `pnpm test` runs them all.
test: build
	pnpm --recursive --filter '!@varde/evals' --filter '!varde-design-system' run test

# The guardrails an application is checked with, over what the repository itself shows an
# application how to write: the examples of every component, the gallery, and the documentation
# site, which is an application built with Varde. The components themselves are not checked: they
# are where the raw elements and the internal classes belong.
guardrails: build
	node packages/agent/dist/cli.js check packages/vue/src/components/*/examples packages/vue/gallery apps/site

# The whole-system checks. The commands themselves are scripts of the package, in
# `packages/vue/package.json`, and what is given here is added to them.
e2e: e2e-gallery e2e-nuxt e2e-site

# Every component example, shown alone by the gallery, in each of the engines.
e2e-gallery: build
	pnpm --filter @varde/vue run test:e2e:gallery $(ENGINES:%=--project=%) $(PLAYWRIGHT_FLAGS)

# The built package inside a Nuxt application.
e2e-nuxt: build
	pnpm --filter @varde/vue run test:e2e:nuxt $(PLAYWRIGHT_FLAGS)

# The documentation site, generated to static files and served as a static host serves it. The
# screens of the stored eval runs are rendered first, by the web server of the tests: each run is
# built in a workspace made from the snapshot of its round, and one that was rendered before is
# left as it is.
e2e-site: build
	pnpm --filter @varde/site run test:e2e $(PLAYWRIGHT_FLAGS)

# The eval harness, without a key: nothing here starts an agent or calls an API.
evals: evals-test evals-check

# The tests of the harness. They pack the packages, so the packages are built first.
evals-test: build
	pnpm --filter @varde/evals run test

# Every round stored under `evals/runs`, scored again from its stored files and held against the
# scores committed with it. With no round stored there is nothing to score, and it says so. A run
# is scored in a workspace made from the snapshot of its round, so nothing has to be built first.
# `SHARD=<i>/<n>` scores part <i> of <n> of every round. CI runs this target in a job of its own.
SHARD =

evals-check:
	@set -e; found=0; \
	for dir in evals/runs/*/; do \
		[ -d "$$dir" ] || continue; \
		found=1; \
		pnpm --filter @varde/evals run evals score --round "$$(basename "$$dir")" --check $(if $(SHARD),--shard $(SHARD)); \
	done; \
	[ "$$found" -eq 1 ] || echo "No round is stored under evals/runs, so there is nothing to score again."
