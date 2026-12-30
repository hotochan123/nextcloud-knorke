<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
# Knorke – Workshop-Board for Nextcloud

<!-- factory:ai-banner -->
> **Vibe-coded:** Knorke is written by AI coding agents (Anthropic's Claude Code),
> not by hand. The maintainer sets the goals, makes the product decisions and tries
> the app out in the browser; there has been no independent human code review and
> no security audit. Details: [How this app is built](#how-this-app-is-built-ai-disclosure).
<!-- /factory:ai-banner -->

Knorke is a collaborative whiteboard for workshops as a native Nextcloud app: an
infinite canvas with sticky notes and frames, live cursors of everybody on the
board, and one edit link per board through which guests join with just a name.
It runs inside your own Nextcloud, without an extra server process.

![A board with frames and sticky notes](docs/screenshots/board.png)

**Status:** version 0.5.0 is in the Nextcloud App Store. What changed in each
version is in the [changelog](CHANGELOG.md).

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Known limits](#known-limits)
- [Development](#development)
- [How this app is built (AI disclosure)](#how-this-app-is-built-ai-disclosure)
- [Licence](#licence)

Every feature in detail: [`docs/FEATURES.md`](docs/FEATURES.md). Settings,
`occ` commands and all known limits for administrators:
[`docs/ADMIN.md`](docs/ADMIN.md).

## Features

- **Canvas:** sticky notes, frames (also frames in frames), shapes, text,
  tables, note pads, pen and highlighter, and connectors on an infinite board;
  Markdown in texts; zoom from 5 to 1000 %, smooth on boards with thousands of
  notes; search on the board and the board as an outline.
- **Diagrams:** mind maps, org charts and trees; swimlanes; flowchart, BPMN 2.0
  and symbol libraries, plus your own shapes from SVG and draw.io. "Check
  diagram" finds errors in a BPMN diagram or flowchart, and "Process text"
  writes it as numbered steps and turns such a text back into a diagram.
- **Timelines:** project plans with dated bars, milestones and rows, and
  chronologies with events and periods on a dated or logarithmic line.
- **Live together:** everyone's cursors, selections and drags in real time, a
  laser pointer, comment threads with @mentions, emoji reactions and tags on
  notes.
- **Guests with just a name:** an edit link and a voting link per board, each
  with an optional password and expiry date, a QR code and a full-screen view
  for the projector.
- **Sharing** with people, groups and teams, with the roles "Can facilitate",
  "Can edit", "Can vote" and "Can view".
- **Facilitation:** dot voting (anonymous, optionally with a time limit and
  live counts for facilitators), a timer everyone sees, private writing with a
  reveal, frames as slides, "Bring everyone here" and following a
  participant's view.
- **Board history:** a saved state about every hour while the board changes,
  and named states; open one read-only to copy items back, or restore it as a
  new board.
- **Tidy boards quickly:** snapping with guides, align, distribute and tidy up,
  sort notes by colour, grouping, locking, and a "+" handle that adds the next
  note of a row with one click.
- **AI (optional):** through the AI provider set up in Nextcloud, switchable
  for the instance and per board: summaries and clustering of notes, and mind
  maps, org charts, trees, flowcharts and BPMN processes from a prompt.
- **Templates:** retrospective, SWOT analysis, Kanban and brainstorming built
  in; boards your team suggests become templates once an administrator
  adopts them.
- **Export and import:** a board or a selection as PNG, SVG, PDF, CSV or BPMN,
  the whole board as a file; CSV and BPMN files come in as items.
- **Part of Nextcloud:** boards in Nextcloud's search, link previews, the
  Smart Picker in Talk, Text, Mail and Deck and a team's resources, and
  notifications for shares, mentions and replies.
- **Touch and pen:** tablets with a pen edit like a computer, a finger pans,
  zooms and selects; phones and tablets without a pen view and vote.
- **Keyboard:** shortcuts for every tool, an overview with "?", Tab through the
  items, undo and redo of up to 50 steps.
- **Languages:** English and German.

## Requirements

Nextcloud 34 or 35, PHP 8.2–8.5, and PostgreSQL, MySQL/MariaDB or SQLite (not
Oracle). Redis as Nextcloud's distributed cache is strongly recommended:
without it Knorke works through the database alone, but without live cursors
and the list of people on the board, and without write budget or daily quotas.

## Installation

An administrator installs Knorke from the Nextcloud App Store: on the Apps
page of Nextcloud, search for "Knorke". Two settings are worth a look right
away:

- **Link address for guests.** Links and QR codes use the address the board
  was opened with. If guests reach your Nextcloud under another address, set
  it once: `occ config:app:set knorke public_url --value=https://cloud.example.org`.
- **Privacy notice for guests.** Guests see it when they join; administrators
  edit it under "Administration settings", section "Knorke".

Installing from the repository, updates, every setting and the `occ` commands
are described in [`docs/ADMIN.md`](docs/ADMIN.md).

## Known limits

The most important ones; the full list is in
[`docs/ADMIN.md`](docs/ADMIN.md#known-limits).

- **Guest votes are not one per person.** A guest who clears the browser votes
  again with a new identity. Where this matters, start the vote with "Accounts
  only".
- **Votes from two tabs.** One person voting in two tabs or on two devices can
  lose a vote when more than one vote per item is allowed (with one vote per
  item, the default, it does not happen).
- **Guests behind one network address share their limits.** Knorke counts wrong
  link passwords and new guests per IP address, so all guests on one venue
  Wi-Fi share them.
- **Do not revoke, renew or protect a link during a session with many guests on
  one network.** Proxies with brute-force rules (for example CrowdSec) may then
  ban the whole network of the room for hours.
- **iPad and Safari have not been measured on real hardware.** Large boards may
  draw more slowly there.
- **Up to 5000 items per board**, connectors included.
- **Not yet:** a minimap, pictures as items of their own (only as own
  shapes), an activity log and undo across reloads.

## Development

```
npm ci && npm run build     # the bundle in js/ and css/ (Node.js 22.18, npm 10.9)
npm test                    # JavaScript unit tests
npm run l10n:check          # translations complete
tests/php/run.sh unit       # PHPUnit in a throwaway container
```

The development stack, the HTTP contract suite, the convergence run, the
browser scenarios, the scene lab and the release steps are described in German
in [`docs/ENTWICKLUNG.md`](docs/ENTWICKLUNG.md), the architecture in
[`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md) and the sync protocol in
[`docs/PROTOKOLL.md`](docs/PROTOKOLL.md). [`docs/SPEC-M1.md`](docs/SPEC-M1.md)
is the specification of version 0.3.0.

## How this app is built (AI disclosure)
<!-- factory:ai-about -->
Knorke is vibe-coded. The maintainer ([hotochan123](https://github.com/hotochan123))
does not write the code by hand. They set the goals, make the product decisions
and try the app out in the browser. Everything else is written by AI coding
agents:

- all code – PHP, JavaScript/Vue, CSS and the database migrations;
- the tests and the development tools;
- the documentation, including this README, and the translations.

**Tool and models.** The agents run in Anthropic's Claude Code. The private
development history up to this release has 1,469 commits (merges not
counted), from 12 October 2026 to 30 December 2026. Each commit written by an agent carries a
`Co-Authored-By` trailer naming the model: Claude Opus 5.5 (1,292 commits), Claude Opus 5.6 (145 commits), Claude Fable 5.2 (23 commits), Claude Opus 4.6 (3 commits) and Claude Sonnet 5.5 (1 commit). 5 commits without such a trailer came from people by hand (contributions through the public repository).

**How a change is made.** The maintainer decides what goes in, in question
rounds with an agent. Each change then runs as one job of an automated
pipeline: an agent writes a short specification with acceptance criteria,
builds the change with tests, runs the checks and reviews its own change; a
second agent that has not seen the work reviews it again for correctness,
security and usability, and only then is it merged. The maintainer tries the
result in the browser before a release.
<!-- /factory:ai-about -->

**Verification.** Knorke is checked by PHP unit and integration tests,
JavaScript unit tests, an HTTP contract suite and a convergence run with fault
injection against a running Nextcloud, browser scenarios with Playwright (also
at phone and tablet sizes) and a scene lab with deterministic rendering gates.
CI (`.github/workflows/ci.yml`) builds the bundle, checks the translations, the
runtime dependencies (`npm audit`) and `info.xml` against the App Store schema,
and runs the JavaScript unit tests, the self-tests of the test harness, a
syntax check of every script and PHPUnit on Nextcloud 34 and 35. The contract
suite, the convergence run, the browser scenarios and the scene lab need a
running Nextcloud and are run by hand. Before releases, AI agents of the same
kind reviewed the changes for security and correctness; the fixes are listed in
the [changelog](CHANGELOG.md). In December 2026 an AI agent audited the whole
app for security; the fixes are in the changelog of 0.5.0.

<!-- factory:ai-outro -->
**History.** This public repository gets one commit per release, exported from
the private development repository; the development history, with the job
files of the pipeline, stays private. The code is the same.

**What this means for you.** All tests and reviews above were written or done
by AI agents of the same kind, so they check the code against the agents' own
reading of the requirements. There has been **no independent human code review
and no security audit.** Evaluate Knorke yourself before you rely on it,
especially for anything sensitive or open to the internet. Issues and reviews
are welcome ([issue tracker](https://github.com/hotochan123/nextcloud-knorke/issues)); how to report a
security problem: [`SECURITY.md`](SECURITY.md).
<!-- /factory:ai-outro -->

## Licence

AGPL-3.0-or-later, see [`LICENSE`](LICENSE). Knorke comes without any warranty.
The licences of the bundled JavaScript libraries and icons are listed in
[`THIRD-PARTY.md`](THIRD-PARTY.md).

Knorke is an independent project and is not affiliated with any other product
or company of a similar name.
