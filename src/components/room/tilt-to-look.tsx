"use client";
import { useEffect, useState } from "react";

type Asking = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

/** Degrees of tilt that reach the room's turning limit. */
const FULL_TILT = 25;

/**
 * On a phone, tilting it looks around a room from one photo, as if looking
 * through a window. iPhones ask first, so it starts from a tap.
 */
export default function TiltToLook({
  lean,
  reset,
}: {
  lean: (sideways: number, upwards: number) => boolean;
  reset: () => void;
}) {
  const [on, setOn] = useState(false);
  const [problem, setProblem] = useState("");
  const [phone] = useState(
    () =>
      typeof window !== "undefined" &&
      "DeviceOrientationEvent" in window &&
      matchMedia("(pointer: coarse)").matches,
  );
  useEffect(() => {
    if (!on) return;
    let first: { beta: number; gamma: number } | null = null;
    const move = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return;
      first ??= { beta, gamma };
      lean((gamma - first.gamma) / FULL_TILT, (first.beta - beta) / FULL_TILT);
    };
    addEventListener("deviceorientation", move);
    return () => removeEventListener("deviceorientation", move);
  }, [on, lean]);
  if (!phone) return null;
  return (
    <>
      <button
        aria-pressed={on}
        onClick={async () => {
          if (on) {
            setOn(false);
            reset();
            return;
          }
          const ask = (DeviceOrientationEvent as Asking).requestPermission;
          if (ask && (await ask().catch(() => "denied")) !== "granted") {
            setProblem("Allow motion access to look around by tilting.");
            return;
          }
          setProblem("");
          setOn(true);
        }}
      >
        {on ? "Stop tilting" : "Tilt to look around"}
      </button>
      {problem && <p role="alert">{problem}</p>}
    </>
  );
}
