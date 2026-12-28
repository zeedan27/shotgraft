# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers preparing a repository README or a release. They open the Studio now and then, want a good image within a minute, and return to their editor. They already have raw screenshots or terminal output.

Secondary: developers opening a `.shotspec.json` that the CLI or an AI agent produced, to adjust it by eye.

## Product Purpose

shotgraft turns raw screenshots and terminal text into framed mockups for READMEs and launch posts. The Studio is its visual editor: a local page started with `shotgraft studio`. It succeeds when a developer drops in a screenshot, sees a finished mockup at once, changes a few things, and downloads a PNG they are happy to commit.

## Positioning

The Studio's PNG has the same pixels as the CLI's for the same images and spec, because both use one local engine. The result can be saved as a spec file and reproduced later by the CLI, a CI job, or an agent.

## Operating Context

- Runs on `127.0.0.1` beside a terminal, an editor, and a GitHub README preview, usually on a desktop or laptop.
- Leaves the Studio as a PNG, a dark and light PNG pair, a `.shotspec.json`, a `shotgraft render` command, or GitHub `<picture>` Markdown.
- The scope and limits are in `findings.md` §7; the HTTP contract is in `architecture/schemas.md` §6.

## Capabilities and Constraints

- Edits 1–4 images or terminal text blocks, 5 layouts, 13 frames, 7 backgrounds, grain, 4 shadows, 4 perspective presets, 6 canvas presets, and headline text.
- A useful default comes first. Common choices stay visible; fine controls sit one level deeper.
- No accounts, telemetry, outbound network requests, saved projects, or direct writes into the repository.
- Usable from 1024 px wide. Mobile editing is out of scope.

## Brand Commitments

- The name is `shotgraft`, always lowercase.
- The wordmark with its orange cursor block stays. Nothing else in the README banner is binding.

## Evidence on Hand

- `docs/assets/hero-banner.png` and `docs/assets/architecture.png`.
- Real renders can be produced from the engine at any time.
- There are no testimonials, customers, or usage numbers. Do not invent any.

## Product Principles

1. Show a finished result before asking for a decision.
2. The user's image is the subject; the interface never competes with it.
3. The preview is the real output, never an approximation.
4. Everything made here can be reproduced outside the Studio.
5. A failure keeps the last good result and says how to recover.

## Accessibility & Inclusion

WCAG 2.1 AA and full keyboard operation.
