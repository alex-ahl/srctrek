# @srctrek/cli

## What it is

The `trek` binary's entry point.

## What it does, and does not

Does: read `trek`'s arguments and start the landing page, or the change's screen when the arguments
name one, which works the change out through core; say what's wrong with arguments it can't read
and exit 1; upgrade `trek` and its VS Code extension to a release (`trek upgrade`).

Does not: hold trek logic or draw anything. Core resolves, front-ends draw.

## Where it fits

Depends on `@srctrek/core` and the front-ends' entry points. Entry point:
`packages/cli/src/main.ts`, compiled by `bun run build`.

## Why a package of its own

Front-ends never import each other; the one place that picks and starts a front-end sits
above them all.
