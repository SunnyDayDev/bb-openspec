# bb-openspec

A planned BB plugin for reading and reviewing OpenSpec documents. It should activate only in projects using OpenSpec, help reviewers annotate specs and pass along comments.

- **Current session** will automatically show specs touched during the session.
- **All specs** will list project specs by name or by modification date, newest first.

The repository root is an installable BB plugin package. The server and app load without registering any review UI, commands or settings. They do not read or edit workspace files.

## Quick start

Use Git, Node.js 24 and npm. Run these commands from the repository root.

```sh
export OPENSPEC_TELEMETRY=0
npm ci --ignore-scripts
npm run spec:check
npm run ci:check
```

OpenSpec 2.4.2 validates spec and change structure. An empty index has nothing to validate. The full check runs TypeScript, BB packaging checks, SDK and unit tests, CI selection tests and a build of both plugin bundles. The first build downloads the BB toolchain. No running BB instance is required.

Tasks live in local Beads. Use `bd where` to verify the database and `bd ready --json` to find work. For a fresh clone, follow [local setup](docs/development.md#local-beads).

## Read next

- [Documentation](docs/README.md) and [architecture](docs/architecture.md)
- [Development and CI](docs/development.md)
- [Agent workflow](AGENTS.md) and [capability index](openspec/README.md)
