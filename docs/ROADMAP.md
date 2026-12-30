# Build roadmap

## Product decision
The user has no room photographs yet. Keep the current room explicitly synthetic. Prioritize spatial memories in one place before more integrations. No paid generation, credit purchases, billing setup or private media uploads are authorized.

## Implemented
- Next.js, strict TypeScript, Tailwind, pnpm and Convex cloud development.
- WorkOS development sign-in wiring; hosted login page verified.
- Synthetic room and local SPZ loader, navigation, focus, reset and fallback messages.
- Member-protected notes and viewpoints, correction history, deletion, text/date filtering, spatial markers and list alternative.
- Shared rooms open for invited members. There is no invitation flow yet.
- Unit and simulated-backend tests, signed-out browser tests and a production build, all run on GitHub for each pull request.
- Local CPU photo reconstruction into sparse points, tried on two public photo sets.

## Next acceptance checks
1. Complete a test in the owner's actual signed-in browser: create a note, reload, select it and confirm the restored view. Automated tests use isolated identities; they are not proof of this browser session.
2. Confirm a second authorized session receives updates without refresh. Add an explicit invitation/revocation flow before calling this a family workspace.
3. Capture one permitted real room. Follow the in-app capture guide. Keep capture dates and eras separate.
4. Validate a real authorized SPZ on target devices. Record asset size, device, load time and usability. A synthetic room is not evidence of reconstruction feasibility.
5. Establish scene identity and private media storage within confirmed free allowances before attaching notes to imported scenes.
6. Add a second genuine dated scene with saved equivalent viewpoints. Do not fake historical geometry or imply note edits change it.

## Conditional scope
Paid reconstruction is ruled out by the zero-spending constraint, and Atlas calls are not authorized. Local reconstruction works at no cost but still needs photos of a permitted room. Voice, semantic retrieval and Photon are deferred until the core flow is reliable and a useful, no-cost integration path is confirmed. Mastra currently runs a local advisory workflow, not image analysis.

## Demo readiness
One real place, attributed memories with evidence, visible markers, reliable reload, two-session collaboration and two eras are the intended core story. If real captures or a second era are unavailable, disclose that limitation and demonstrate the working prototype honestly. A private repo and local frontend are not submission-ready; public release and deployment need owner approval. Recheck the official deadline before submission.
