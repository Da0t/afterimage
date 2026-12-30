export const connectionDefinitions = [
  {
    name: "Convex and WorkOS",
    purpose: "Private rooms, accounts and reactive notes",
    keys: ["NEXT_PUBLIC_CONVEX_URL", "WORKOS_CLIENT_ID", "WORKOS_API_KEY"],
    flag: "",
    stage:
      "Development backend configured; signed-in browser verification pending",
    signup: "https://dashboard.convex.dev/",
  },
  {
    name: "Mastra",
    purpose: "Capture preparation guidance",
    keys: [],
    flag: "",
    stage:
      "Wired to the capture review form. Runs locally; no model key needed",
    signup: "https://mastra.ai/docs",
  },
  {
    name: "Local COLMAP",
    purpose: "Photo matching and measured room points",
    keys: [],
    flag: "",
    stage:
      "Command-line tool and viewer import work; quality on a real room is unproven",
    signup: "https://colmap.github.io/",
  },
  {
    name: "AssemblyAI",
    purpose: "Transcription of approved voice recordings",
    keys: ["ASSEMBLYAI_API_KEY"],
    flag: "ASSEMBLYAI_FREE_ACCESS_CONFIRMED",
    stage: "Adapter only; recording UI and durable job wiring pending",
    signup: "https://www.assemblyai.com/dashboard/signup",
  },
  {
    name: "Supermemory",
    purpose: "Search approved memories",
    keys: ["SUPERMEMORY_API_KEY"],
    flag: "SUPERMEMORY_FREE_ACCESS_CONFIRMED",
    stage:
      "Opt-in UI, workspace search and durable index cleanup wired. Provider verification pending",
    signup: "https://console.supermemory.ai/",
  },
  {
    name: "Photon",
    purpose: "Paired family contributions through iMessage",
    keys: ["PHOTON_SIGNING_SECRET"],
    flag: "PHOTON_FREE_ACCESS_CONFIRMED",
    stage: "Verifier only; pairing, deduplication and review inbox pending",
    signup: "https://app.photon.codes/",
  },
  {
    name: "Sentry",
    purpose: "Sanitized failure reports without memory content",
    keys: ["SENTRY_DSN"],
    flag: "SENTRY_FREE_ACCESS_CONFIRMED",
    stage:
      "Wired to unexpected capture review failures; free project setup pending",
    signup: "https://sentry.io/signup/?plan=am3_f",
  },
  {
    name: "Composio",
    purpose: "Optional cloud photo connections",
    keys: ["COMPOSIO_API_KEY"],
    flag: "COMPOSIO_FREE_ACCESS_CONFIRMED",
    stage:
      "Read-only connection discovery wired; OAuth and media import pending",
    signup: "https://platform.composio.dev/",
  },
  {
    name: "Daytona",
    purpose: "Optional isolated preprocessing",
    keys: [],
    flag: "",
    stage: "Not active. Local processing avoids sandbox billing",
    signup: "https://www.daytona.io/pricing",
  },
  {
    name: "Hedra",
    purpose: "Optional animated photo derivatives",
    keys: [],
    flag: "",
    stage: "Not active. No verified free API allowance",
    signup: "https://www.hedra.com/",
  },
  {
    name: "Revyl and Entire",
    purpose: "Optional regression tooling and checkpoints",
    keys: [],
    flag: "",
    stage: "Not configured. No keys needed for local browser tests or Git",
    signup: "https://revyl.com/pricing/",
  },
];
