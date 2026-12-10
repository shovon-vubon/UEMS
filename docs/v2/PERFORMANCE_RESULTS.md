# Performance results

## Authenticated calendar reads

The local PostgreSQL fixture adds 3,000 fictional events in a rolled-back transaction. An authenticated principal reads the same 30-day range and receives 740 rows in each comparison. The measured execution times come from individual plans. [Benchmark SQL](architecture/calendar_benchmark.sql)

| Database state | Execution time |
|---|---:|
| V1.1 | 264.423 ms |
| Initial V2 policy | 301.536 ms |
| Revised V2 policy | 9.316 ms |
| Restored V2 database | 12.004 ms |

The range index remained in use. Evaluating the session principal once per statement eliminated repeated authorization work during the scan. Tenant size, cache state and concurrent writes can affect this result. Production latency percentiles and throughput still need measurement.

## Calendar interaction

One local Chromium agenda run measured 395 ms from submitting a series to seeing its first appointment. It observed one series-create RPC, four profile requests and two requests each for organizations, branches, memberships, events, tasks, unread count and effective permissions. The sample includes browser rendering and refresh. It measures one interaction and establishes a reproducible place to investigate repeated reads. [Browser scenario](../../tests/e2e/v2-calendar.spec.ts)

## Production bundle sizes

| Vite chunk | Raw kB | Gzip kB |
|---|---:|---:|
| V1.1 entry | 349.53 | 113.63 |
| V2 entry | 351.03 | 114.17 |
| Calendar | 277.65 | 81.45 |
| Administration layout | 0.93 | 0.45 |
| Roles | 3.70 | 1.50 |
| Records | 4.59 | 1.82 |

The V2 entry grew by 0.54 kB gzip. Administration screens load on demand. These figures represent build output, and browser cache behavior determines transferred bytes.
