# Lab 42: A link, a twin, and a driver Claude wrote

Chapter 42 of *The AI Agent Factory*, Second Edition. This file is the book's page for this lab, [Lab 42: A link, a twin, and a driver Claude wrote](https://agentfactory.panaversity.org/physical-ai-workers/the-link-the-twin-and-mhs/lab/), so you can do the lab without the book.

**What you do.** The cold room from Lab 41 keeps itself safe, but nobody can see it. You connect it to the worker the way 42.1 to 42.3 say: one checked link, one twin for the site, and honest time on a weak link. Then you describe the cold room in a reference file, and give Claude the manual of an old blast chiller in the same warehouse, which can't run your firmware, and have it write the chiller's driver, reference file and tests. You read the reference file against the manual, and the tests decide.

**Core path.** Tasks 0 to 6. **Extension.** Task 7.

**What you need.** The lab's starting point (the Lab 41 solution, with the files below). The setup from Lab 41. A free Cloudflare account is optional: the twin runs on your laptop with the Cloudflare CLI's local server, and deploying it is an extension.

**Time.** About 5 to 6 hours for the core path, in two sittings. Task 6, the chiller's driver, is the longest, at about an hour and a half.

**Download.** `brightline-lab-ch42.zip`. It adds `twin/`, an empty Worker project for the site twin; `device/kit42/`, the kit's test server and the certificates it makes on your laptop in `fixtures/certs/`, one of them for another name; `fixtures/gap.jsonl`, the events from 13:55 to 14:15; `machines/blast-chiller/MANUAL.md`, the maker's manual for the chiller's settings and status files, with page numbers; `machines/blast-chiller/folder/`, a simulated shared folder the chiller reads and writes; and `tests/kit42.test.ts` and `tests/kit42-twin.test.ts`.

> [!NOTE]
> **This lab is written but not built yet.** The download, its reference solution and the answer keys come with the lab's build, and its learner runs come after that.

**How a task works.** As in Lab 41: a request, **What good looks like** and **Check before you approve**, with your decisions written in `NOTES.md` first.

**Where the lab is simpler than the chapter.** The device's key is a test key made by the kit, not one made on a chip. The twin runs locally, so its hibernation is shown by the local server's logs, not a bill. The chiller is a program that reads and writes files in a folder on your laptop. And the Model Hardware Standard adapter is one module with your own interface, because there is no specification to map it to yet (42.4).

### Sitting 1: the link and the twin

#### Task 0. Start clean

> Task 0. Read CLAUDE.md and the README. Install the pinned packages. Run npm run kit42 and tell me what fails and why. Change nothing else.

**What good looks like:** Labs 32 to 41 pass. The kit's Tasks 1 to 6 fail and Task 7 is skipped.

**Check before you approve.** Which of the failing tests needs the twin, and which needs only the device?

#### Task 1. One link, its key, its certificate

**Decide first.** In `NOTES.md`: who opens the link, where the device's identity comes from, and what the device does if the server's certificate is wrong.

> Task 1. From 42.1: in device/laptop-board, open one WebSocket over TLS to the twin and keep it for the whole run, reconnecting with a growing wait if it drops. The device proves who it is by signing the twin's fresh random value with its key from the kit's test-keys folder. It checks the twin's certificate against the operating system's trusted list, plus the kit's test issuer, and nothing else. Every message uses the envelope of 42.1, with seq, taken_at and mono_ms, and no device, site or company field. Then run the kit's wrong-certificate server and show me that the device refuses it and keeps its rules running.

**What good looks like:** the kit's Task 1 tests pass. Against the wrong-certificate server, the device logs a refusal naming the certificate's host, opens no link, and its rules keep running. A message with a `device` field in its body fails the kit's envelope test.

**Check before you approve.** Ask Claude to show you the one line where the certificate check happens. Then ask: "If I deleted that line, which test would fail?" If the answer is "none", the check isn't tested.

#### Task 2. The twin

**Decide first.** In `NOTES.md`: what the twin keeps for each device, what it is named from, and what it refuses.

> Task 2. From 42.2: in twin/, build the site twin as a Durable Object named org:<orgId>:site:<siteId> from the verified identity behind the device's key, never from a message. Keep reported and desired state, a revision that rises on every change, online or offline, and an audit of every command, refusal and gap. Use the WebSocket Hibernation API, and answer the device's 20-second ping with an automatic response so a ping never wakes it. Refuse a command that is expired, decided on an old revision, for an offline device, while the stop is latched, or outside the reference file's limits, each with its reason. Configure it with the Cloudflare CLI's typed config, and run it locally.

**What good looks like:** the kit's Task 2 tests pass. A command decided on revision 17 when the twin is at 18 is refused, and the audit line names both revisions. In the local server's log, the pings do not wake the twin.

**Check before you approve.** Read the line that names the Durable Object. What does it read the site from? If the answer is anything a device sends, send it back.

#### Task 3. The gap

**Predict first.** The link drops at 14:00 and comes back at 14:10. How many readings does the twin store for 14:00 to 14:09, and at what times? What happens to the command sent at 14:03?

> Task 3. From 42.3: run fixtures/gap.jsonl. The device keeps its readings while the link is down and sends them, oldest first, when it is back. The twin stores each once, by device and taken_at, refuses the 14:03 command at once because the device is offline, queues nothing, and on reconnect reconciles in the order of 42.3: store the readings, expire any desired state that expired during the gap, raise the revision, and audit the gap with its start and end. Then send the same ten readings again, and show me that nothing changes.

**What good looks like:** ten readings stored at 14:00 to 14:09, once each, even after the second send. The 14:03 command is refused with "offline". The audit has one gap, 14:00:41 to 14:10:22. The revision rose once at the reconnect.

**Check before you approve.** Ask Claude to change the device's time of day by an hour, without touching its monotonic clock, and run the gap again. Does any command now pass that shouldn't? Which clock saved you?

### Sitting 2: the reference file and the chiller

#### Task 4. The cold room's reference file

> Task 4. From 42.5: write device/cold-room.reference.yaml in the shape of the chapter's example, generated from device/cold-room.yaml so the two can never disagree. Make the twin and device/rules both read their limits from it. Add a test that changes one limit in the reference file and shows the twin's refusal and the device's refusal both change.

**What good looks like:** one file, read by both. The kit changes the compressor-off limit to 4.5 °C in a copy and sees both refusals quote 4.5.

**Check before you approve.** Is there still a `5.0` anywhere in the twin's code? There shouldn't be.

#### Task 5. One adapter

> Task 5. From 42.5: add src/devices/adapter/ to the worker's MCP server: the one module that will map our drivers and reference files to the Model Hardware Standard when a specification is published. For now it calls our own drivers through one interface: read, write, describe, and health. Nothing outside it may name the standard. Add an architecture check that fails if any other file does. Write the contract tests of 42.5 against the interface, not a driver.

**What good looks like:** the contract tests pass for the cold room. The architecture check passes, and fails if you add the word to any file outside the adapter.

**Check before you approve.** Read the adapter's top comment. Does it say "ready for", or does it claim more?

#### Task 6. Claude writes the chiller's driver

**Predict first.** Before Claude starts, skim `MANUAL.md` and write down the chiller's two most important limits, with their pages.

> Task 6. From 42.5: read machines/blast-chiller/MANUAL.md. Write three things: a driver behind the adapter's interface that reads status.json and writes settings.json in machines/blast-chiller/folder/; machines/blast-chiller/reference.yaml with what it measures, what can be adjusted and its limits, each limit with the manual's page; and contract tests. A write past a limit is refused before the folder is touched. A status file older than two 30-second cycles makes the machine offline. The chiller must pass the same contract tests as the cold room. Then list every limit you wrote, with its page, and stop.

**What good looks like:** the contract tests pass. Claude's list shows every limit with a page. Now read each one against the manual yourself. The download's manual has two limits that are easy to get wrong, and the kit's Task 6 test checks both against the manual, not against Claude's file.

**Check before you approve.** For every limit where Claude's file and the manual differ, fix the reference file, add a test with a value just past the manual's limit, and run the kit again. How many did you find before the kit did?

#### Task 7. Deploy the twin (extension)

> Task 7. Deploy the twin with the Cloudflare CLI to my own account. Then point the laptop board at it and run the gap again. Show me the commands before you run each one. Don't put any key in a file in this folder or in this chat.

**What good looks like:** the gap test passes against the deployed twin, with the certificate of your workers.dev address checked by the operating system's list. If the CLI says your account has no workers.dev subdomain, choose one in the Cloudflare dashboard yourself, and run it again.

**Check before you go on.** Delete the deployed twin when you finish, or keep it and write down that it is live.

### What you have now

A device the worker can see, over one link it checks, a twin that refuses stale commands and keeps honest time, and a driver for an old machine that Claude wrote and your tests and your reading made trustworthy. Everything about the Model Hardware Standard sits in one adapter, ready for it. Lab 43 lets the worker ask the devices to act.
