import {
  FILE_LIMITS,
  sha256,
  type StoredKind,
} from "../../../convex/lib/files";
import type { Id } from "../../../convex/_generated/dataModel";
import { reportFailure } from "@/lib/report-failure";

/**
 * Sending and fetching the private files of a room. Each request carries the
 * person's token and the backend checks their membership every time, also when
 * this browser still has a copy.
 */
export type GetToken = () => Promise<string | undefined>;
type StoredFile = {
  workspaceId: Id<"workspaces">;
  assetId: Id<"assets">;
  sha256: string;
};

const COPIES = "afterimage-files";
/** Never requested. The browser only wants copies to be named by an address. */
const copyName = (workspaceId: string, assetId = "") =>
  `/kept-files/${workspaceId}/${assetId}`;

/** A refusal whose words can be shown. */
export class FileProblem extends Error {}
const LOST = "The connection dropped. Try again.";

/** HTTP actions live beside the backend, on .site instead of .cloud. */
const filesUrl = () => {
  const site =
    process.env.NEXT_PUBLIC_CONVEX_SITE_URL ||
    process.env.NEXT_PUBLIC_CONVEX_URL!.replace(
      /\.convex\.cloud\/?$/,
      ".convex.site",
    );
  return `${site.replace(/\/$/, "")}/assets`;
};

/** Null where the browser keeps no copies, such as some private windows. */
async function openCopies() {
  try {
    return await caches.open(COPIES);
  } catch {
    return null;
  }
}

async function keepCopy(
  workspaceId: string,
  assetId: string,
  blob: Blob,
): Promise<void> {
  try {
    const copies = await openCopies();
    await copies?.put(copyName(workspaceId, assetId), new Response(blob));
  } catch {
    // A full disk only means the file is fetched again next time.
  }
}

/** Deletes every copy. Called when nobody is signed in. */
export async function forgetCopies() {
  try {
    await caches.delete(COPIES);
  } catch {
    // Nothing was kept.
  }
}

/** Deletes the copies of files that are no longer in the room. */
export async function dropOldCopies(workspaceId: string, assetIds: string[]) {
  const copies = await openCopies();
  const current = new Set(assetIds.map((id) => copyName(workspaceId, id)));
  for (const request of (await copies?.keys()) ?? []) {
    const name = new URL(request.url).pathname;
    if (name.startsWith(copyName(workspaceId)) && !current.has(name))
      await copies?.delete(request);
  }
}

async function problemIn(
  response: Response,
  code: "upload.failed" | "download.failed",
) {
  // Refusals are answers. Only the backend's own trouble is a failure.
  if (response.status >= 500) reportFailure(code, "server");
  const body = await response.json().catch(() => null);
  return new FileProblem(
    typeof body?.error === "string"
      ? body.error
      : "Something went wrong. Try again.",
  );
}

export async function fetchFile(
  file: StoredFile,
  getToken: GetToken,
  {
    signal,
    onProgress,
  }: { signal?: AbortSignal; onProgress?: (part: number) => void } = {},
): Promise<Blob> {
  const copies = await openCopies();
  const name = copyName(file.workspaceId, file.assetId);
  const copy = await copies?.match(name);
  const response = await fetch(`${filesUrl()}/${file.assetId}`, {
    signal,
    headers: {
      Authorization: `Bearer ${(await getToken()) ?? ""}`,
      ...(copy && { "If-None-Match": `"${file.sha256}"` }),
    },
  }).catch((error) => {
    if (!signal?.aborted) reportFailure("download.failed", "connection");
    throw error;
  });
  if (copy && response.status === 304) return await copy.blob();
  if (!response.ok) {
    if ([401, 403, 404].includes(response.status)) await copies?.delete(name);
    throw await problemIn(response, "download.failed");
  }
  const total = Number(response.headers.get("Content-Length"));
  const parts: BlobPart[] = [];
  let received = 0;
  for (const reader = response.body!.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.byteLength;
    if (total) onProgress?.(Math.min(1, received / total));
  }
  const blob = new Blob(parts, {
    type: response.headers.get("Content-Type") ?? "",
  });
  if ((await sha256(await blob.arrayBuffer())) !== file.sha256) {
    reportFailure("download.failed", "damaged");
    throw new FileProblem(LOST);
  }
  await keepCopy(file.workspaceId, file.assetId, blob);
  return blob;
}

/** Why a file cannot be kept, before any of it is sent. */
export function tooLarge(kind: StoredKind, file: File) {
  const { bytes, label } = FILE_LIMITS[kind];
  return file.size > bytes
    ? `${file.name} is ${sizeOf(file.size)}. A room takes ${kind}s up to ${label}.`
    : null;
}

export const sizeOf = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1).replace(/\.0$/, "")} MB`;

export async function sendFile(
  workspaceId: Id<"workspaces">,
  kind: StoredKind,
  file: File,
  getToken: GetToken,
  onProgress?: (part: number) => void,
): Promise<Id<"assets">> {
  const params = new URLSearchParams({
    workspaceId,
    kind,
    sizeBytes: String(file.size),
    sha256: await sha256(await file.arrayBuffer()),
    name: file.name,
  });
  const token = await getToken();
  // fetch cannot say how much was sent.
  const response = await new Promise<Response>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${filesUrl()}?${params}`);
    request.setRequestHeader("Authorization", `Bearer ${token ?? ""}`);
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    request.onload = () =>
      resolve(new Response(request.responseText, { status: request.status }));
    request.onerror = () => {
      reportFailure("upload.failed", "connection");
      reject(new FileProblem(LOST));
    };
    request.send(file);
  });
  if (!response.ok) throw await problemIn(response, "upload.failed");
  const { assetId } = (await response.json()) as { assetId: Id<"assets"> };
  // The sender opens it next, so it need not come back over the network.
  await keepCopy(workspaceId, assetId, file);
  return assetId;
}
