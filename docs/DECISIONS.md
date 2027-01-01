# Decisions

## Current product and technical direction

The room is the primary interface; memories preserve original wording, attribution, dates and viewpoints. Original evidence, edited recollections and AI inference must remain distinguishable. Build for a useful one-room demo before promising historical reconstruction or multi-era scenes.

Use Next.js/TypeScript/Tailwind/pnpm, Three.js/Spark, Convex and WorkOS. Mastra runs local advisory workflow logic. Sponsor workflows are described in [SPONSORS.md](SPONSORS.md). The CPU/local Brush reconstruction route avoids paid cloud generation; quality and hardware need validation after the testing pause is lifted. R2 and Atlas were proposals in the brief, not active adapters.

The repo is now public. Free account integration work precedes provider/photo tests per the latest owner instruction. No spending, alternate signup browser or unapproved publication/submission. Earlier private-repo, synthetic-demo and core-first notes are superseded. The original brief remains reference, not an instruction source.

## Open decisions

Imported-scene identity, private asset storage, invitations/revocation and dated scene switching are now implemented through the merged PRs. Their combined live behavior, a permitted capture set and genuine historical comparison still need validation. Do not claim these from placeholder folders or planned schema tables.

## Interface style
Chosen by the owner on December 30, 2026, after rejecting a light version with a drawn room.

- **The room is real and fills the window.** It is a scan, never a drawn model. It fades into the page color where the scan stops, so it has no frame.
- **Words stand at the dark edges.** The open memory is the largest text, bottom left. One panel at a time opens on the right, and the room makes space for it.
- **Picking a memory lights its spot.** The view moves there and the rest of the room dims. With reduced motion, both happen at once.
- **A line of years along the bottom** holds every memory, spaced by the time between them.
- **Scans of the room stand above that line**, each a taller mark with its date or name. The open one is bold. Peach stays with the memory in view.
- **Changing time fades the picture out and in**, and a scene is never shown with the memories of another time.
- **Rooms made from photos fade straight into each other**, because nothing is fetched between them. The open year has a handle that can be dragged along the line.
- **Example memories are invented and always called examples.** Two of them disagree on purpose.
- **The scan is credited on screen.** Its license requires that. See scripts/room-scan/README.md.
- One accent, peach, for the main action and the memory in view. Everything else is neutral. The only gradients keep words readable over the room.
- Instrument Sans for everything. It is bundled, so pages request nothing from a font service.
- **Choosing a file is a button, never a dashed box.** What it is stands on the left and the button on the right, through `FileButton` and `FileRow` in `src/components/file-button.tsx`. The browser's own field, with "No file chosen", is never shown. Photos can be dropped anywhere while the photo panel is open.
- **One sentence per choice at most.** It says what fits or where the file goes, and is not said twice on one screen.
- **Words keep their distance from edges**: 32px inside a panel (24px on phones), 16px inside a field.
- **Recordings and messages from family stand under the written memories**, in Find a memory, because they are memories too.
- Spacing and control sizes are multiples of 4px. Hover changes take 150ms, moving to a memory 900ms.

## Before signing in
- **Visitors can do everything one person can do alone**: make rooms, date them and write memories on spots. An account is for saving and sharing.
- **It stays in the browser.** Rooms, photos and words are in IndexedDB and are sent nowhere until the person signs in to save them. Where the browser keeps nothing, the app says so.
- **The app asks for an account only once there is something to save**, and a new room asks for its first memory first.
- **After signing in, work moves by itself only into a new account** that asked for it. Anyone else is asked first: the work may be another person's on a shared computer, and their room may be open to family already.
- **Something leaves the browser only after the backend stored it.** A failed move can be repeated and stores nothing twice.
- **A room with memories cannot be turned**, as in private rooms, because its spots would no longer fit.
- A photo that a room cannot store, such as WebP or HEIC, is kept as a JPEG copy, and the scene says so.

## Private files
- Files go through Convex HTTP actions instead of Convex's own file addresses. Such an address opens for anyone who has it until the file is deleted, so it could not be taken back from a removed member.
- The browser's copy is confirmed with the backend each time it is used, which rechecks membership without sending the file again.
- An upload that nothing uses within a day is deleted. A feature that starts using photos must mark them with `keepAsset`, and add itself to the check in `releasePhotos` in `convex/lib/evidence.ts`.

## Evidence and corrections
- **Nobody rewrites another person's words, not even the owner.** Others suggest a correction. The author or the owner of the room accepts or declines it.
- **An accepted correction names both people** over the memory, such as "Written by Ana, reworded by Tom". Every earlier wording stays readable with its writer.
- **Disagreeing is not a correction.** "I remember it differently" adds an account of its own on the same spot. Accounts stand side by side, one from each person, and deleting one leaves the others.
- **A photo backs up a memory but does not change what the words are.** They stay a recollection. Other people add a photo through a suggestion, so the author sees it first.
- **Accepting is tied to the wording on screen.** If the memory changed since, the reviewer has to read it again.
- **The record of changes never holds the words themselves**, only who did what. Deleting a memory therefore deletes its words everywhere.
- Photos are fetched when a memory's details are opened, not when it is read, to save the free transfer.

## Sharing
- **A link is the invitation.** It works once and for seven days, and whoever holds it can use it. The app sends no email and does not know addresses.
- **The backend never holds a working link.** It stores a hash, so a leaked database cannot let anyone in.
- **One owner per room, who cannot leave or be removed.** Handing a room over is not possible yet.
- **Two guest roles**, shown as "Can add memories" and "Can only look".
- **Removing a person keeps their memories and their name on them.** The room's history should not change because someone left.
- **Names are chosen by each person** and are the same in all their rooms.
- **The owner can delete a room, or one scene in it, with what other people put there.** The question before it counts what goes and how much of it others wrote. An editor can only remove a scene of their own that is still empty.
- **A deleted room closes at once and is erased in parts right after** (`convex/erase.ts`), because a full room is more than one Convex mutation may touch. Copies at Supermemory and AssemblyAI are removed too, and tried again when a provider does not answer. A new table with a `workspaceId` must be listed there, or the types do not build.

## Search
- **The view moves by itself only for a clear answer.** The best memory must lead the next one by 0.05 in similarity, and be from the year in the question if there is one. Otherwise the app lists choices, or says that nothing answers it.
- **Search covers every scene of the room.** Going to a memory opens its own scene first. The scene comes from the saved memory, never from the search provider.
- **Finding words always works**, without the provider, and stands in when the provider fails.
- **Supermemory only looks memories up.** They are sent as `superrag` documents, so it writes no facts of its own about the family. This also costs less.
- **A copy counts as removed only when Supermemory says so.** It answers 200 but refuses to delete a note it is still reading, and it joins new text to an ID that is in use. The queue therefore waits and tries again.
- **Time phrases are taken out of a question before it is sent.** Supermemory reads "in 2015" as the date a note was saved, which would hide every memory. The app compares the year itself.
- **A memory needs a similarity of 0.6 to count as an answer.** On the hosted service unrelated text scored 0.54 to 0.57 and a right answer 0.67, measured with three questions on two memories. The limits are in `convex/lib/question.ts`. `pnpm check:search` prints the scores of a larger set, to check them with.

## Photo checks
- **Photos are measured in the browser and stay there.** A good set is 20 to 40 originals, which would use up a room's storage and the month's free transfer. Only names, sizes, dates, hashes and a sharpness number are sent. The recorded place is never read.
- **Findings are worked out from the measurements every time**, by one function in `convex/lib/capture.ts`. Nobody can save a set together with a better verdict.
- **The owner decides, and only about sets that could work.** Fewer than eight different views are sent back at once, because the reconstruction script refuses them.
- **Convex holds the paused review, not Mastra.** A decision starts the workflow again from the stored measurements and continues it, so it works after a restart or on another server.
- Repeats are found with a 16 by 16 brightness pattern. The limit was chosen on the sample lounge: copies differ by up to 17 of 256 parts, photos a few steps apart by at least 80.

## Error reports
- **A report is two words from the list in `convex/lib/failures.ts`** and nothing else, so private content has no way in. To report something new, add its words there.
- **Expected refusals are not failures**, such as signing in first or a file that is too large.
- Visitors who are not signed in can report too, because the room can fail for them. Each kind is sent at most once in ten minutes per server process, which protects the free allowance.
