# How Afterimage uses each partner

Updated 2027-01-02. Afterimage turns an old photo of a room into a place you can step back into, then lets a family leave memories, voices and messages on the exact spots where things happened. Each partner below does one part of that. For each one: what it does for the person using the app, how it is built, how it keeps to privacy and the free plan, and what has actually been checked.

Three words mean different things here. **Wired** means the code exists. **Configured** means the account and keys are in place. **Verified** means the real workflow ran and its result was checked. The live app is https://afterimage-memories.vercel.app, on Vercel with the Convex production deployment `graceful-leopard-581`.

| Partner | Its job in Afterimage | Live status |
| --- | --- | --- |
| [Convex](#convex) | Every room, memory, file, invitation and job, kept private per family | Verified on the live site |
| [WorkOS](#workos) | Sign-in, so a family's rooms belong to them | Verified on the live site |
| [Supermemory](#supermemory) | Ask a question, and the camera goes to the memory that answers it | Verified on the live site |
| [AssemblyAI](#assemblyai) | A voice memory left at a spot becomes text you can read and fix | Verified with a real recording (development); key answers on live |
| [Photon](#photon) | Relatives text a memory from their phone; it waits for review | Signed webhook verified on live; no real text yet |
| [Mastra](#mastra) | Checks a set of room photos and waits for the owner's decision | Tested; not yet run on the live site |
| [Composio](#composio) | Connects Google Drive, where family photos often live | Configured; Drive not linked yet |
| [Sentry](#sentry) | Tells us when a room fails to open, without any private content | Reports arriving from the live site |

All partners run on free accounts. Nothing here has a payment method, paid plan or credits. Each optional partner also has a `*_FREE_ACCESS_CONFIRMED` switch that stays off until someone has confirmed the free allowance; the switch is a manual gate, not a billing cap.

## Convex

**For the person:** everything a family puts into Afterimage lives in Convex and updates for everyone at once. When one person adds a memory, it appears on the right spot in the room for everyone else in that room, without reloading. Rooms are private to their members.

**How it is built:**

- **Data.** 21 tables in `convex/schema.ts` hold:
  - workspaces (a family's room) and members
  - invitations and read-only share links
  - dated versions of a room and the files behind them
  - memories with the camera view they were written from
  - photos behind a memory, suggested corrections and a record of changes
  - voice recordings and transcripts
  - contributions from Photon, and search jobs
- **Access.** Every read and write goes through shared checks in `convex/lib/access.ts`, with owner, editor and viewer roles.
  - Invitations are one-use links valid for seven days. The browser makes the token and sends Convex only its SHA-256 hash.
  - Read-only share links work the same way. Opening one returns the room and its memories, but no names, photos or members.
- **Files.** Scene files (up to 20 MB), source photos and voice recordings go into Convex file storage through authenticated HTTP actions in `convex/assets.ts`. Membership is checked on every request, and the app never hands out a lasting public link.
- **Background work.** Transcriptions, search indexing and room deletion run as scheduled functions, with retries and no double submissions (`voice.ts`, `searchQueue.ts`, `erase.ts`). Deleting a room erases everything in it in batches after the room closes.
- **HTTP endpoints.** `convex/http.ts` serves private files (`/assets`), read-only shared rooms (`POST /shared`) and the Photon webhook (`/photon`).
- **Size.** About 180 Convex functions in `convex/`, tested with convex-test in `tests/` (205 unit tests pass).

**Verified:** on 2027-01-01, two separate accounts on the live site did the following, as the production records showed:

- One made a room and added memories.
- It invited the other, who accepted as an editor.
- They added and deleted memories, and search indexed them in the background.

A kept one-photo room, its exact file coming back through a share link, and that link stopping once turned off are covered by backend tests that use the real scene file.

## WorkOS

**For the person:** signing in is optional. Anyone can try Afterimage signed out: make a room from a photo and write memories, all kept in the browser. **Sign in to save and share** moves all of it into a private room in one step.

**How it is built:**

- WorkOS AuthKit handles the sign-in page and session (`src/proxy.ts`, the auth callback route, `src/components/providers.tsx`).
- Convex trusts WorkOS tokens through `convex/auth.config.ts`, so every Convex function knows who is calling.
- **Delete my account**, in the People panel, says first what goes with it (`convex/account.ts` `contents`). Then `src/app/api/account/route.ts` removes the person's Google Drive link, deletes every room they own with everything in it and takes them out of other people's rooms (`account.forget`, ten rooms a call), and finally deletes their WorkOS user with `userManagement.deleteUser`. Every step can be repeated if a try stops halfway. Tested in `tests/account.test.ts`, `tests/account-route.test.ts` and `src/components/sharing/delete-account.test.tsx`; not yet run by a real account on the live site.
- After signing in, `src/components/visitor/save-after-sign-in.tsx` and `carry-over.ts` move what the visitor made in the browser into their new room. Each item is moved only once, even if the page reloads.

**Verified:** two new accounts signed up through WorkOS on the live site on 2027-01-01, with verified emails, and then used their rooms as described under Convex. They were test accounts and were deleted on request on 2027-01-02.

## Supermemory

**For the person:** in **Find a memory**, you can ask in your own words, like "where did grandma sit?". The camera then moves to the memory that answers it, in the year that memory belongs to. Exact words are found in every scene of the room. Supermemory adds search by meaning, so a question finds a memory that answers it without using the same words. When more than one memory could be meant, the app says so and lets you pick, rather than guessing.

**How it is built:**

- Search by meaning is off until the room's owner turns it on (`src/components/memories/search-settings.tsx`).
- When it is on, each memory is copied to Supermemory in its own per-room namespace, `afterimage_<roomId>`, through a queue of Convex jobs (`convex/searchQueue.ts`, `searchProvider.ts`). The jobs retry when the provider is busy.
- Editing a memory replaces its copy, and deleting it removes the copy. The app reads Supermemory's answer to confirm the removal happened, because the provider can refuse a delete while it is still reading the note.
- Answers are mapped back to memories the person is allowed to see before anything is shown (`convex/search.ts`). Limits in `convex/lib/question.ts` decide when an answer is clear enough to move the camera.

**Verified:**

- **Live site, 2027-01-01.** A signed-in question opened the right memory, and deleting that memory took it out of search.
- **Supermemory account, 2027-01-02.** It holds that room's namespace, with 0 documents left after the deletions. This is the cleanup working as designed.
- **Other checks.** Indexing, search, correction and removal also pass against the self-hosted Supermemory server (`tests/search.live.test.ts`). Production has no other room with search turned on, so the account is otherwise empty.

## AssemblyAI

**For the person:** in a kept room, a family member turns toward a spot, presses **Record a memory** beside **Add a memory** and talks, then presses it again to stop. The recording is kept at that spot, and the panel opens on it under **Recordings**, where an audio file can also be added. The recording is kept as it is. Only when they press **Send to AssemblyAI for text** is it transcribed. The text shows under the recording, and they can fix its wording. The original transcript is kept alongside the edit.

**How it is built:**

- The browser records with MediaRecorder, for up to 3 minutes and 4 MB (`src/components/recorder.tsx`, `src/components/memories/record-memory.tsx`). A real recording made by Chrome's recorder was checked byte for byte through the upload and playback functions.
- The audio goes into Convex storage. Playback uses a members-only route (`/api/recordings/[id]`).
- Transcription starts only after that explicit approval. A Convex action sends it to AssemblyAI (`convex/voiceProvider.ts`), and scheduled functions poll for the result (`convex/voice.ts`).
- The job's ID, attempts and state are saved. If a submission's outcome is unknown, the app does not submit it again automatically, so a recording is never sent twice without someone deciding to.

**Verified:**

- **Development deployment, 2027-01-02.** A real public-domain recording (Apollo 11, NASA) went through the app's own functions: stored, approved and sent to AssemblyAI. It came back as "That's one small step for man, one giant leap for mankind."
- **Live site.** The production key answers AssemblyAI. A recording made on the live site has not been transcribed yet.

## Photon

**For the person:** not everyone in a family will sign in to an app, but most can send a text.

1. The room's owner presses **Connect a phone** and gets a pairing code.
2. A relative texts `AFTERIMAGE <code>` to the room's Photon iMessage number. On Photon's free shared line, each sender's number is first added on Photon's iMessage page, which shows the number to text. From then on, their texts arrive in the room under **Messages from family**.
3. The owner reads each one, clicks the spot in the room where it happened and adds it as a memory. The message stays exactly as it was sent. The owner can also turn it down.

Nothing from a text goes into the room without that review.

**How it is built:**

- Pairing codes are single-use and valid for ten minutes (`convex/photon.ts`). A phone number is stored only as a hash.
- The webhook is checked with Standard Webhooks v2 signatures, event IDs, the API date and the project (`convex/lib/photonWebhook.ts`).
- Only direct text messages from people are accepted, and every event is stored once, even if Photon delivers it twice.
- A message can never choose which room it lands in: only an approved pairing decides that.
- Afterimage sends no messages.

**Verified:**

- **Webhook.** The live webhook destination `afterimage-live` points at the production backend. Its signed test ping was checked and accepted.
- **Texts.** A real text from a phone has not been received yet.

## Mastra

**For the person:** a room you can walk through needs many photos taken the right way. Under **Check your photos**, Mastra reviews a set of photos before anyone spends time building from them. It checks how many there are, repeats, size, blur and mixed dates, then says what is fine and what to retake. It then waits for the owner to decide whether to go ahead, and the decision holds even if the page closes.

**How it is built:**

- The browser measures the photos; the photos themselves are not uploaded.
- `src/mastra/workflows/capture-review.ts` is a Mastra workflow with two steps:
  1. A check step turns the measurements into findings.
  2. An approval step pauses the workflow with `suspend()` until the owner answers.
- `/api/capture-review` runs it and resumes it with the decision (`src/mastra/index.ts`). The paused state is saved in Convex (`convex/captureReviews.ts`), so the workflow can continue after a restart.
- It needs no hosted model.

**Verified:** the workflow, the pause and the resume after a restart pass against the simulated backend. It has not been run on the live site.

## Composio

**For the person:** family photos often live in Google Drive rather than on the computer in front of you. On **Connected services** (`/connections`), a signed-in person can press **Connect Google Drive** and link their own account. The link asks only for file details and the account email, not the photos themselves.

**How it is built:**

- Each person gets their own Composio connection, made through OAuth (`src/server/integrations/cloud-connections.ts`, `/api/cloud-connections`, `/connect`).
- Convex actions (`convex/cloud.ts`, `cloudProvider.ts`) talk to Composio with a key fixed to one organization and project, and a read-only Google Drive auth config.
- Only active connections count.

**Honest limit:** choosing a photo from Drive and bringing it into a room is not built yet. Today the link is made and read back, and nothing is imported.

**Verified:** configured on the live backend. No Google Drive account has been linked on the live site; the owner deferred Google consent.

## Sentry

**For the person:** nothing visible. When a room fails to load, or an upload, download, transcription or photo check fails, the team finds out.

**How it is built:**

- Reports go through `/api/monitoring` and `src/server/integrations/monitoring.ts` in Next.js, and `convex/lib/failures.ts` in Convex.
- Each report carries only a fixed failure name and reason, like `viewer.failed` and `scene-file`. There are no photos, transcripts, names, links, stack traces or breadcrumbs.
- Each kind of failure is sent at most once every ten minutes, to stay within the free plan.

**Verified:** reports from the live site arrive in Sentry: issues AFTERIMAGE-1 (`viewer.failed`, `built-in-room`) and AFTERIMAGE-2 (`viewer.failed`, `scene-file`). AFTERIMAGE-1's reports came from cloud servers rather than people's devices, so they may be automated visitors. That is still being looked into.

## Partners not used

- **Daytona:** not needed. Rooms from one photo are built in the browser.
- **Hedra:** no free API path was confirmed, so it stays off.
- **Not configured:** Revyl, Entire, Firecrawl, Treg, Instabox, Anchor Browser and Git Cafe are on the [organizer partner list](https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/SKILL.md), but are not set up here.
- **Not used for storage or reconstruction:** R2 and Atlas, though the original brief mentioned them. Files live in Convex storage, and the room builder for many photos (COLMAP and Brush) runs on a local computer without any paid cloud service.

## Safety and free-access gates

See [free account setup](FREE-ACCOUNT-SETUP.md) and [environment locations](ENVIRONMENT.md).

- Having a key does not mean usage is free. Confirm the plan, the allowance, and that no billing or automatic top-ups are set up before turning a partner on.
- Voice needs explicit approval before transcription, and keeps both the original and the edited transcript.
- Photon reads text only, needs an approved pairing, and never sends messages.
- Supermemory is opt-in and cleans up copies when memories change or are deleted.
- Composio imports nothing automatically.
- Sentry reports only fixed failure names.

The setup history that used to be kept here, covering Photon setup, Composio sign-in, merge checks and owner decisions, is in the [build log archive](BUILD-LOG-ARCHIVE.md).
