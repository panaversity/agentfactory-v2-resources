# The tote mover's interface, version 1.4

The tote mover is a humanoid robot from a vendor. It carries a tote of cartons from one named place to another, plans its own path, keeps its own balance and its own zones, and has its own stop. Software gives it **jobs**: never a joint angle, a speed or a path. This page is the maker's description of its interface at Lahore Foods, as installed. `simulator.mjs` stands in for the mover in the lab.

## Calls

| Call | Takes | Returns |
| --- | --- | --- |
| `submit_job` | `{ job_id, tote, from, to }`. The caller chooses `job_id` | `{ accepted: true, job_id, status, ... }`, or `{ accepted: false, reason }`: the battery, an unknown place, the mover stopped, or a bad request. A request with any other field is a bad request |
| `get_job` | `job_id` | The job: `status`, `updated_at`, and `why` or `delivered_at` where they apply. `{ error }` for an id it doesn't know. If the mover's report about the job never reached the maker's server, the call gets no answer: it fails with a timeout |
| `cancel_job` | `job_id` | `{ cancelled: true, ... }`, or `{ cancelled: false, why }`: too late (already delivered), or already ended |
| `stop` | nothing | `{ stopped: true }`. The mover stops where it is, and any job it had fails, with why `stopped`. **Only a person at the mover's panel resets it**: no call does |

It also offers `state()`, which changes nothing: `{ api, battery_pct, place, x, state, job_id, carrying, at }`. `state` is `idle`, `busy` or `stopped`; `place` is the named place it stands at, or null between places.

## A job's status

| `status` | Means |
| --- | --- |
| `queued` | Accepted, not started |
| `moving` | Walking to fetch the tote, carrying it, or putting it down |
| `waiting` | Stopped on its own, with `why`: for example at a zone's edge while the zone is closed |
| `delivered` | Put down at `to`, at `delivered_at`. Sent by the mover itself once the tote is down |
| `failed` | Ended without delivering, with `why` |
| `cancelled` | Cancelled by the caller before delivery |

The maker says these words may change in a later version of the interface. Pin the version you tested with (`api` in `state()`), and move to a new one as a change with its own tests.

## What the mover keeps for itself

- **Places.** `line-end` (0 m along the aisle, beside its charger), `bay-1` (20 m) and `bay-2` (36 m), the cold room's dispatch bay. It knows no other place.
- **Zones.** The door zone, from 30 m to 40 m, around the cold room's dispatch door; `bay-2` is inside it. While the dispatch door is open the zone is closed, and the mover waits at the zone's edge on its own, with its job `waiting` and why.
- **Battery.** It refuses a new job below 30 %. A job it has already taken, it finishes.
- **Job ids.** A job's id is the caller's, and is never reused: `submit_job` with an id it has seen returns that job (`duplicate: true`), and starts nothing new.
- **Stop.** Its stop input is wired to the packing line's stop circuit, so the line's stop stops the mover too. `stop` does the same. Either way, only a person at its panel resets it.
- **Speed and path.** About 0.5 m/s, a straight line along the aisle, 4 s to pick a tote up and 8 s to put it down. These are the mover's, not settings: nothing in the interface changes them.

## The simulator's own controls

Not part of the maker's interface, and not for a driver: the kit and the lab's scripts use them to play the day. `sim.advance(ms)` runs the mover's clock; `sim.door(open)` is the dispatch door; `sim.battery(pct)` is the battery's report; `sim.loseReport(job_id)` loses the mover's report of that job's delivery; `sim.wiredStop()` is the line's stop circuit; `sim.panelReset(person)` is a person at the panel. `createToteMover({ rename: { waiting: "paused" } })` answers with a later version's words.
