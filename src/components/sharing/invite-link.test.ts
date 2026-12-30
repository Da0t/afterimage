import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { hashToken, linkFor, makeToken } from "./invite-link";

it("makes tokens that are long, different and safe in an address", () => {
  const tokens = Array.from({ length: 200 }, makeToken);
  expect(new Set(tokens).size).toBe(200);
  for (const token of tokens) expect(token).toMatch(/^[\w-]{43}$/);
});

it("keeps the token out of the part of the link that servers see", () => {
  const link = new URL(linkFor("secret", "https://example.com"));
  expect(link.hash).toBe("#secret");
  expect(link.href.replace(link.hash, "")).toBe("https://example.com/join");
});

it("hashes the way the backend does", async () => {
  expect(await hashToken("secret")).toBe(
    createHash("sha256").update("secret").digest("hex"),
  );
});
