# CommerceOps test menu — a thin, scriptable interface over the suites.
# Run from anywhere:  make -C e2e_test <target>   (or `cd e2e_test && make <target>`)
SHELL := /bin/bash
ROOT  := $(abspath $(dir $(lastword $(MAKEFILE_LIST)))..)
RUN   := bash e2e_test/run-all.sh

.PHONY: help api db visual web webhooks notify smoke all mobile clean

help:
	@echo "CommerceOps test targets:"
	@echo "  make api       REST/contract suite (Scope 2)        — fastest"
	@echo "  make db        direct PostgreSQL validation"
	@echo "  make visual    OpenCV canvas suite (Scope 4)"
	@echo "  make web       Playwright web UI suite"
	@echo "  make webhooks  webhook suite + sink (Scope 3)"
	@echo "  make notify    Slack/Telegram suite + mock-chat (Scope 5)"
	@echo "  make smoke     fast cross-surface sanity (api + web @smoke)"
	@echo "  make all       every host-runnable suite (orchestrates services)"
	@echo "  make mobile    Appium hybrid — needs emulator+Appium: make mobile RUN_APPIUM=1"
	@echo "  make clean     remove python caches & local test artifacts"

# Each target maps 1:1 to a run-all.sh phase (it starts/stops the services it needs).
api db visual web webhooks notify smoke all:
	@cd $(ROOT) && $(RUN) $@

mobile:
	@cd $(ROOT) && RUN_APPIUM=$${RUN_APPIUM:-0} ./.venv/bin/python -m pytest e2e_test/mobile

clean:
	@cd $(ROOT) && find e2e_test -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null; \
	  rm -rf e2e_test/.pytest_cache test-results; echo "cleaned."
