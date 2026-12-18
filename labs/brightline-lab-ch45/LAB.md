# Lab 45: A site of many devices behind a gateway

Chapter 45 of *The AI Agent Factory*, Second Edition. This file is the book's page for this lab, [Lab 45: A site of many devices behind a gateway](https://agentfactory.panaversity.org/physical-ai-workers/sites-gateways-and-production-firmware/lab/), so you can do the lab without the book.

**What you do.** Lahore Foods' whole warehouse joins: a second cold room, a dozen Bluetooth temperature tags in the dry store, the packing line and the mover, and the old blast chiller. You put them behind one gateway, enrol them, keep the site whole through a 40-minute outage, send a firmware update that must roll back on its own, and write a release a client can read. This is the last lab of Part V, and nothing in it removes a check.

**Core path.** Tasks 0 to 6. **Extension.** Task 7.

**What you need.** The lab's starting point (the Lab 44 solution). The setup from Lab 44. The gateway runs on your laptop as a TypeScript program and writes the Mosquitto broker's configuration; the kit starts a stand-in broker that enforces it. No Raspberry Pi and no Bluetooth radio: the tags are simulated.

**Time.** About 6 to 7 hours for the core path, in three sittings.

**Download.** `brightline-lab-ch45.zip`. It adds `gateway/` (an empty TypeScript project), `device/tag-sim/` (twelve simulated Bluetooth tags and one stranger), `fixtures/thursday.jsonl` (Thursday 10 June 2027, 06:00 to 18:30), `firmware/` (versions 1.3.1 and 1.3.2 of the cold-room board, and version 1.4.0 with a hidden bug, all unsigned), `scripts/sign.mjs` (which makes release keys only outside the lab folder), and `tests/kit45.test.ts`.

> [!NOTE]
> **This lab is written but not built yet.** The download, its reference solution and the answer keys come with the lab's build, and its learner runs come after that.

**How a task works.** As before: a request, **What good looks like** and **Check before you approve**, with your decisions in `NOTES.md` first.

**Where the lab is simpler than the chapter.** The boards' two firmware copies are two files, and the "bootloader" is a small program that picks one. Secure boot and flash encryption are described in the release checklist, not switched on, because they need a real chip and can't be undone on it (45.4). The fleet view is a page the gateway makes on your laptop. The broker is the kit's stand-in: it loads the three files your gateway writes for Mosquitto and enforces them as Mosquitto does, but opens no socket, so TLS is checked in the configuration, not on a connection. No release key is in the download: the kit makes a test key and a production key in a temporary folder outside the lab each time it runs, and Task 4 checks that a production board refuses what the test key signed.

### Sitting 1: the gateway

#### Task 0. Start clean

> Task 0. Read CLAUDE.md and the README. Install the pinned packages, and check that the kit's stand-in Mosquitto broker starts. Run npm run kit45 and tell me what fails and why. Change nothing else.

**What good looks like:** Labs 32 to 44 pass; the kit's Tasks 1 to 6 fail; Task 7 is skipped.

**Check before you approve.** Which tests need the gateway, and which only the firmware?

#### Task 1. The gateway and enrolment

**Decide first.** In `NOTES.md`, fill in 45.1's two columns for your gateway: what it does, and what it never does. Then: which devices go behind it, and which, if any, keep their own link to the twin, and why.

> Task 1. From 45.1: build the gateway in gateway/. It writes the Mosquitto broker's configuration, with TLS, a password per device and topic rules that let each device publish only on its own topics; listens to the simulated Bluetooth tags and checks each reading's code against the tag's key; runs the blast chiller's driver from Lab 42; and holds one link to the twin with its own key. Every device behind it stays a device to the twin, with its own identity and state. A device that isn't enrolled is never trusted or stored: the gateway asks Kamran to enrol it or ignore it. Run 06:00 to 06:10 from fixtures/thursday.jsonl.

**What good looks like:** 24 enrolled devices in the twin, each on its own. At 06:05 the 25th tag appears; nothing from it is stored, and one enrolment request goes to Kamran. A device that publishes on another device's topic is refused by the broker.

**Check before you approve.** Ask the twin for the dry store. Does it show twelve tags, or one average? It must be twelve.

#### Task 2. Store and forward

**Predict first.** At about 150 bytes a reading, one a minute, how much does the gateway store for 24 devices in a 40-minute outage?

> Task 2. From 45.2: while the link to the twin is down, the gateway keeps every reading from every enrolled device, in order, with the device's own time, in a store on disk that survives a gateway restart. It writes in batches. On reconnect it sends oldest first, in batches, and deletes a batch only when the twin confirms it. It never stores a command. Run 14:00 to 14:40, restart the gateway at 14:20, and then send the last batch twice.

**What good looks like:** 960 readings stored at the twin (24 devices × 40 minutes), once each, in their own minutes, after a gateway restart in the middle and a batch sent twice. A command sent from the cloud at 14:15 is refused as offline and never reaches a device.

**Check before you approve.** Where on disk is the store, and what happens to it if the laptop's power is cut mid-write? Ask Claude, and check the answer against the test.

#### Task 3. A store that fills up

**Decide first.** In `NOTES.md`: when the store is full, what is kept, what is dropped, and how the drop is recorded.

> Task 3. From 45.2: give the store a size limit, set small for this test. When it is full, keep the newest readings and every fault and alarm, drop routine readings oldest first, and record exactly which device and minutes were dropped. Run a two-hour outage against the small store, and show me the record of what was dropped and what the twin shows for that time.

**What good looks like:** no alarm lost, the newest readings kept, and the twin's history shows the dropped minutes as "not kept by the gateway", never as missing without a reason.

**Check before you approve.** Could Sana Iqbal tell, from the twin alone, that the dry store stayed below 25 °C through the outage? Write in `NOTES.md` what she could and couldn't say.

### Sitting 2: updates

#### Task 4. Signed and newer

> Task 4. From 45.3: give the simulated cold-room board two firmware slots and a small bootloader. It installs an update only if it is signed with the release key it trusts and newer than the version it runs. Show me it refuses: an unsigned image, an image signed with a key it doesn't trust, and version 1.3.1. Production boards trust the production key only; the kit makes one with the test key refused.

**What good looks like:** all three refused, each with its reason, and a production board refuses an image signed with the test key.

**Check before you approve.** Where is the production key? It should not be anywhere in this folder or this chat. The kit makes one in a temporary place outside the repository for its test.

#### Task 5. The update that fails

**Predict first.** Version 1.4.0 has a bug. Before you read its code, what should the health check test so that any bug that changes a reading is caught?

> Task 5. From 45.3: add a health check that runs after every update before the new version marks itself good: every sensor reads something possible and close to the last reading before the update, the link opens, device/rules passes its self-test, and the stop latch reads. If any fails, or the board restarts first, the bootloader starts the old version. Then stage version 1.4.0 at 18:00 to one cold-room board as the canary, with the plan of 45.3, and run to 18:30.

**What good looks like:** at 18:02 the canary's health check fails on a temperature of about 38, rolls back to 1.3.2, and reports why. The staged update stops, and no other board starts it. The fleet view shows the rollback.

**Check before you approve.** Read 1.4.0's change. Was the health check you predicted enough to catch it?

### Sitting 3: the release

#### Task 6. The release checklist

> Task 6. From 45.4 and 45.5: add the fleet view, with every board's version, free memory, restarts, last reading, link and faults. Then measure the cold-room board's budgets on the simulated board over the reference day with all six faults: lowest free memory, firmware size against its slot, slowest rule, and messages a day. Make CI fail a change that breaks one. Write RELEASE-1.3.2.md with 45.5's checklist and release notes, including what was never tested.

**What good looks like:** a fleet view that shows dry-tag-11 gone quiet without anyone asking, budgets with how each was measured, CI that fails when the kit adds a change that slows the slowest rule past its limit, and release notes in 45.5's shape, ending with a "not tested" line.

**Check before you approve.** Read the release notes as Lahore Foods' engineer would. Is there one claim in them without evidence beside it? Is "production-ready, not certified" in them?

#### Task 7. A replaced board (extension)

> Task 7. From 45.4: cold-room-2's board fails. Enrol a new board in its place with a new key, revoke the old board's key at the twin, and give the new board cold-room-2's name and history only after Kamran confirms it. Then bring the old board back online and show me that nothing it sends is trusted.

**What good looks like:** the new board has its own key, the old key is refused, and the twin's history shows the change and who confirmed it.

**Check before you go on.** Did the new board ever hold the old board's key? It must not.

### What you have now

A whole site behind a gateway that passes messages and never decides, a store that keeps the record through an outage and says what it dropped, updates that roll back on their own, and a release with measured budgets and an honest "not tested" line. That is the end of Part V. The worker has a body, and the last word is still the device's.
