// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import DeleteAccount, { accountLostInWords } from "./delete-account";

const contents = { owned: 2, sharedWith: 1, joined: 1 };
vi.mock("convex/react", () => ({
  useQuery: (_: unknown, args: unknown) => (args === "skip" ? undefined : contents),
}));
Element.prototype.scrollIntoView = () => {};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("says what goes, in words", () => {
  expect(accountLostInWords(contents)).toBe(
    "Your 2 rooms and everything in them will be deleted, also for the people you shared one with. " +
      "You will leave 1 room someone shared with you. What you wrote there stays. " +
      "Your Google Drive link and your sign-in go too.",
  );
  expect(accountLostInWords({ owned: 1, sharedWith: 0, joined: 0 })).toBe(
    "Your 1 room and everything in it will be deleted. Your Google Drive link and your sign-in go too.",
  );
});

test("asks first, then deletes and signs out", async () => {
  const fetch = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  const onDeleted = vi.fn();
  render(<DeleteAccount onDeleted={onDeleted} />);
  fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
  expect(screen.getByRole("status").textContent).toContain("This cannot be undone.");
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
  await vi.waitFor(() => expect(onDeleted).toHaveBeenCalled());
  expect(fetch).toHaveBeenCalledWith("/api/account", { method: "DELETE" });
});

test("keeps the account and says why when the server refuses", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ error: "Sign in first." }, { status: 401 }));
  const onDeleted = vi.fn();
  render(<DeleteAccount onDeleted={onDeleted} />);
  fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Sign in first.");
  expect(onDeleted).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
  expect(screen.getByRole("button", { name: "Delete my account" })).toBeTruthy();
});
