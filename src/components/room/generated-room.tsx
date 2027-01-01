"use client";
import { useEffect, useRef } from "react";
import { generatedFiles } from "@/lib/local-build";
import { useRoomState } from "./room-context";

/** The credited example room built by the app, served with the site. */
export const EXAMPLE = "living-room";
async function exampleFiles() {
  const files: File[] = [];
  for (const [path, name] of [["/rooms/living-room.spz", "room.spz"], ["/rooms/living-room.view.json", "view.json"]]) {
    const response = await fetch(path);
    if (!response.ok) throw new Error("The example room could not be loaded.");
    files.push(new File([await response.blob()], name));
  }
  return files;
}

/** Opens the selected local build in the normal viewer, with the existing save tools. */
export default function GeneratedRoom() {
  const { openFiles, openPanel, setError } = useRoomState();
  const asked = useRef("");
  useEffect(() => {
    const url = new URL(location.href), id = url.searchParams.get("build");
    // A link such as /?add=photo opens the photo picker.
    if (url.searchParams.get("add") === "photo") {
      openPanel("scenes");
      url.searchParams.delete("add");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    const example = url.searchParams.get("example") === EXAMPLE ? EXAMPLE : "";
    const key = example || id;
    if (!key || (!example && !/^[0-9a-f-]{36}$/i.test(key)) || asked.current === key) return;
    asked.current = key;
    let active = true;
    if (example) {
      void exampleFiles().then((files) => { if (active) openFiles(files); })
        .catch((error) => { if (active) setError(error.message); });
      return () => { active = false; asked.current = ""; };
    }
    void generatedFiles(id!).then(async (files) => {
      if (!active) return;
      await openFiles(files);
      openPanel("scenes");
      url.searchParams.delete("build");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
    }).catch((error) => { if (active) { setError(error.message); openPanel("scenes"); } });
    return () => { active = false; asked.current = ""; };
  }, [openFiles, openPanel, setError]);
  return null;
}
