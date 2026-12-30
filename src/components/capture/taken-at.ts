const EXIF_POINTER = 0x8769,
  TAKEN = 0x9003,
  DIGITIZED = 0x9004,
  TEXT = 2;

/**
 * When the camera says a photo was taken, such as 1998-07-04T16:30. It reads
 * this one field and nothing else, so a recorded place is never looked at.
 *
 * JPEG and HEIC files put "Exif" and two zeros before the data, PNG files
 * "eXIf". Looking for those is enough, without a parser for each format.
 */
export function takenAt(bytes: Uint8Array) {
  for (let i = 0; i + 14 < bytes.length; i++) {
    if (bytes[i] !== 0x45 && bytes[i] !== 0x65) continue;
    const mark = String.fromCharCode(...bytes.subarray(i, i + 6));
    const start = mark === "Exif\0\0" ? 6 : mark.startsWith("eXIf") ? 4 : 0;
    if (!start) continue;
    const found = readDate(bytes.subarray(i + start));
    if (found) return found;
  }
  return undefined;
}

function readDate(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    const order = view.getUint16(0);
    if (order !== 0x4949 && order !== 0x4d4d) return;
    const little = order === 0x4949;
    if (view.getUint16(2, little) !== 42) return;
    /** Where the value of a field is, or its own four bytes when they hold it. */
    const field = (table: number, wanted: number) => {
      const count = view.getUint16(table, little);
      for (let i = 0; i < count; i++) {
        const entry = table + 2 + i * 12;
        if (view.getUint16(entry, little) === wanted)
          return {
            type: view.getUint16(entry + 2, little),
            value: view.getUint32(entry + 8, little),
          };
      }
    };
    const details = field(view.getUint32(4, little), EXIF_POINTER);
    if (!details) return;
    for (const wanted of [TAKEN, DIGITIZED]) {
      const date = field(details.value, wanted);
      if (date?.type !== TEXT) continue;
      const text = String.fromCharCode(
        ...bytes.subarray(date.value, date.value + 19),
      );
      const parts = text.match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/);
      if (!parts || Number(parts[1]) < 1826) continue;
      const [, year, month, day, hour, minute] = parts;
      const taken = `${year}-${month}-${day}T${hour}:${minute}`;
      if (!Number.isNaN(Date.parse(`${taken}Z`))) return taken;
    }
  } catch {
    // The file ends in the middle of its own details.
  }
}
