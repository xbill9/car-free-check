# Car-Free Check: Next.js trip checker for Mercer County, NJ, on AWS Amplify + Amazon Location.

PY := scripts docs/article/make_cover.py .claude/skills
LIVE := https://preview-dcan--car-free-check.amplify.app

.PHONY: all help install data dev build lint check smoke live deploy clean

all: help

help:
	@echo "make install   npm ci (also copies the MapLibre worker into public/)"
	@echo "make data      fetch NJ TRANSIT GTFS and rebuild src/data/transit.json"
	@echo "make dev       Next.js dev server on localhost:3000"
	@echo "make build     production build"
	@echo "make lint      tsc, ESLint and ruff"
	@echo "make check     lint + build"
	@echo "make smoke     search and one trip check against localhost:3000 (dev server running)"
	@echo "make live      the same against the live preview site (paid Amazon Location calls)"
	@echo "make deploy    check, then aws amplifygen3 deploy to preview, then make live"
	@echo "make clean     build output and caches"

install:
	npm ci

# Needs pyshp, shapely and numpy in the system python3. Changes what the live app shows: commit the JSON on purpose.
data:
	scripts/fetch_data.sh
	python3 scripts/build_transit.py

dev:
	npm run dev

build:
	npm run build

# PageProps/LayoutProps are generated into .next/types; typegen makes lint work after make clean.
lint:
	npx next typegen
	npx tsc --noEmit
	npm run lint
	ruff check $(PY)
	@echo "lint OK"

check: lint build

smoke:
	python3 .claude/skills/verify/smoke.py http://localhost:3000

live:
	python3 .claude/skills/verify/smoke.py $(LIVE)

# preview is the live hackathon entry; never deploy past a failing check.
deploy: check
	aws amplifygen3 deploy
	$(MAKE) live

clean:
	rm -rf .next tsconfig.tsbuildinfo .ruff_cache
	find . -name __pycache__ -type d -prune -not -path './node_modules/*' -exec rm -rf {} +
