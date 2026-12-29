# Local performance and resource checks

## Reproduce the sample

After [local setup](development.md#local-setup), run the [measurement](../test/local-budgets.ts) once from the repository root with other tests stopped. Use GNU `gtimeout` if applicable.

```sh
ulimit -c 0
export OPENSPEC_TELEMETRY=0 GOMAXPROCS=2 NODE_OPTIONS=--max-old-space-size=768
timeout -k 3 35 node --max-old-space-size=768 --test --test-concurrency=1 --test-timeout=20000 --test-name-pattern='local budgets' test/local-budgets.ts
```

This opt-in test reports elapsed wall time with `performance.now()` and fails on incorrect results. Budget overruns print `over`. Timings vary with machine load and stay outside CI. The resource regressions below run in `npm test`. Use a separate shell or restore the typecheck memory allowance before running full CI.

The sample used Node 26.15.1 on macOS 27.3 arm64 with SDK 0.6.343, React 19.3.1 and jsdom 31.3.0. CI uses Node 24. A single worker created one temporary tree sequentially and removed it after the run. The 500 files included 400 canonical specs and 25 changes with a proposal, design, two-item checklist and delta each. The largest spec contained 200,000 ASCII bytes, 20 requirement headings and 200 repeated prose paragraphs with strong text and normative keywords. The small review file contained nine ASCII bytes. Fixture creation, module loading and teardown are outside the timed operations.

## One local observation per operation

These values measure parts of the interaction through the in-process SDK. The filesystem was warm from setup. There was no live BB process in the measurement path.

| Operation | Target (ms) | Sample (ms) | Timed boundary |
| --- | ---: | ---: | --- |
| Project detection | 200 | 1.89 | Activation RPC through verified host probe and initial session tracking |
| Catalog, 500 files | 1,000 | 69.41 | Catalog RPC through metadata, task counts, validation, grouping and sorting |
| Search, 500 files | 100 | 0.19 | Case-insensitive name filter over the grouped catalog, one matching spec |
| First open, 200 KB | 500 | 60.51 | SDK slot mount through verified document RPC, Markdown and article in jsdom |
| Cached open proxy | 100 | 36.67 | Remount the same document after unmount, warm process and filesystem, second verified read |
| Thread event to membership | 2,000 | 1.62 | Inject one completed edit through SDK history, verify session invalidation and read membership |
| Add mention | 300 | 4.44 | Confirm a prepared selection through revalidation, fake composer insertion and successful session update |
| File signal to refresh | 1,000 | 5.19 | Inject a host signal after changing the small fixture, forward the server invalidation and observe new text in jsdom |

The worker reported peak RSS of 230,992 KiB through the last sample, including Node, SDK, fixture and jsdom. The 768 MiB setting limits V8 old space only. One sample gives no latency distribution or heap growth trend.

## Resource evidence

- **Lazy reads.** The measurement counts zero document RPCs through search and one per open. The [host](../src/host.ts) separately reads discovered active Tasks for progress. [Tab tests](../test/tab.test.ts) exercise hidden tabs and late results. [Host tests](../test/host.test.ts) check filtering of unrelated hints and targeted subtree reads.
- **Cache and bursts.** Each watched catalog holds at most one complete metadata baseline. Its size scales with document count. [Cache tests](../test/catalog.test.ts) verify duplicate merging, a 1,024-path batch, a full scan on overflow and a full scan on scope change. [Server tests](../test/activation.test.ts) cover one patch per burst, lost updates and cancellation on matching signals and unwatch.
- **Lifecycle.** In 32 cycles across four thread IDs the fake server paired all 96 watch IDs with releases. It made no extra host calls over 15 simulated idle seconds per cycle or after disposal. The single history subscription returned to zero on unload. The host harness separately checks native disposal, including late startup. Tab tests check unsupported project idleness and match 16 installed selection listeners to their removals across switches and unmount.
- **Retention risks.** [Tracking](../src/session-tracking.ts) can retain a cursor per active thread. [Replay pages](../src/session-store.ts) grow with edit history. Bookmarks and review text depend on BB delivering the tab close hook or app reload. The SDK owns its query cache. The checks establish specific lifetimes and bounds only. Large files, structurally dense Markdown, many open tabs and long histories can still increase memory or latency. Fixture sizes impose no plugin limits.

## BB Web observations

A separate run at `7d07f40` used BB 0.52.1 in Linux arm64 Docker (1.5 CPUs, 2 GiB) and Chromium 141 (1 CPU, 1 GiB). These are isolated samples, including visible UI work. They cannot establish latency distributions.

| Operation | Target (ms) | Observed (ms) |
| --- | ---: | ---: |
| Warm All specs render, 500 documents | 1,000 | 116 |
| Fill the search field and filter | 100 | 85 |
| Open 200 KB through the visible last paragraph | 500 | 205 |
| Cached open via native tab reuse, 200 KB | 100 | **123** |
| Native review insertion through viewer confirmation | 300 | 58–67 |
| File write through visible outdated warning, excluding Docker CLI startup | 1,000 | 326 |

**Cached open exceeded the target by 23 ms.** The in-process remount above omits native tab reuse. The write measurement includes watcher delay and does not isolate it (100 ms debounce and 500 ms maximum wait requested). Project detection and provider event latency have SDK measurements only.

Across 12 tab cycles, aggregate inotify entries in the BB container went from 1 to 514 during switching and back to 1 after browser exit. Summed process RSS, including shared pages, was 2,058 MiB before and 1,800 MiB after settling. Container stats showed 1.126 GiB settled. There was no out-of-memory event. These aggregate samples do not isolate plugin memory, idle filesystem activity, cleanup on individual closes or plugin unload, or long-term leaks.

The same BB Web check used a synthetic project and linked worktree, clean and modified documents, catalog search, task progress, keyboard navigation, folding, themes and the book icon. It exercised draft insertion, change attachment, stale quote recovery, deletion, session clearing and a settings toggle via the BB CLI. No message was sent. Provider edits and submission failures were simulated in the SDK.
