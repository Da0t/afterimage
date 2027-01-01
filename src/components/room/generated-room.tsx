"use client";
import { useEffect, useRef } from "react";
import { generatedFiles } from "@/lib/local-build";
import { useRoomState } from "./room-context";

/** Opens the selected local build in the normal viewer, with the existing save tools. */
export default function GeneratedRoom() {
  const { openFiles, openPanel, setError } = useRoomState();
  const asked = useRef("");
  useEffect(() => {
    const url = new URL(location.href), id = url.searchParams.get("build");
    if (!id || !/^[0-9a-f-]{36}$/i.test(id) || asked.current === id) return;
    asked.current = id;
    let active = true;
    void generatedFiles(id).then(async (files) => {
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
