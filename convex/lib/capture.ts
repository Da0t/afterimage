/**
 * What makes a set of photos hard to turn into a room. The rules look only at
 * measurements, so a set can be checked without sending a photo anywhere. The
 * workflow, the backend and the tests share them.
 */
export type PhotoFacts = {
  name: string;
  sha256: string;
  /** As people see it, after turning. Missing when the browser cannot read the photo. */
  width?: number;
  height?: number;
  /** Which way brightness changes across a 16 by 16 grid, in hex. Close views have close looks. */
  look?: string;
  /** Low means blurry, or little to see. Only comparable within one set. */
  sharpness?: number;
  /** The camera's own clock, such as 1998-07-04T16:30. */
  takenAt?: string;
};
export type Capture = {
  /** When the photos were taken, in the words of the person who chose them. */
  approximateDate: string;
  photos: PhotoFacts[];
};
export type Finding = {
  code:
    | "too-few"
    | "few"
    | "repeats"
    | "small"
    | "blurry"
    | "mixed-dates"
    | "other-year"
    | "undated"
    | "unread";
  text: string;
  /** The photos it is about. Empty when it is about the whole set. */
  photos: string[];
};

/** The first two match MIN_PHOTOS and MAX_PHOTOS in scripts/reconstruction/photos.py. */
export const FEWEST_PHOTOS = 8;
export const MOST_PHOTOS = 100;
const USUAL_PHOTOS = 20;
/** The smallest photos that have been made into a room with the script. */
const SMALL_SIDE = 640;
/** The same share of the middle value as BLUR_RATIO in scripts/reconstruction/report.py. */
const BLUR_RATIO = 0.25;
/**
 * Of 256. In a walk around the sample lounge, smaller or recompressed copies
 * differ by 17 at most and photos taken a few steps apart by 80 or more.
 */
const SAME_LOOK = 40;
/** Longer than any break while photographing one room on one day. */
const SAME_VISIT_MS = 12 * 60 * 60 * 1000;

const LOOK_LENGTH = 64;
const BITS = Array.from({ length: 16 }, (_, n) =>
  [8, 4, 2, 1].reduce((sum, bit) => sum + (n & bit ? 1 : 0), 0),
);
function difference(a: string, b: string) {
  let bits = 0;
  for (let i = 0; i < LOOK_LENGTH; i++)
    bits += BITS[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  return bits;
}

const isCount = (n: number | undefined) =>
  n === undefined || (Number.isFinite(n) && n >= 0 && n <= 1e9);

/** Why a set cannot be checked at all. Null when it can. */
export function captureProblem({ approximateDate, photos }: Capture) {
  if (!approximateDate.trim() || approximateDate.length > 100)
    return "Say when the photos were taken. A guess is fine.";
  if (!photos.length || photos.length > MOST_PHOTOS)
    return `Choose 1 to ${MOST_PHOTOS} photos.`;
  const readable = photos.every(
    ({ name, sha256, width, height, look, sharpness, takenAt }) =>
      name.length > 0 &&
      name.length <= 200 &&
      /^[0-9a-f]{64}$/.test(sha256) &&
      [width, height, sharpness].every(isCount) &&
      (look === undefined || /^[0-9a-f]{64}$/.test(look)) &&
      (takenAt === undefined ||
        (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(takenAt) &&
          !Number.isNaN(timeOf(takenAt)))),
  );
  return readable ? null : "These photos could not be checked. Try again.";
}

const timeOf = (takenAt: string) => Date.parse(`${takenAt}Z`);
const dayOf = (time: number) =>
  new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(
    time,
  );
const count = (n: number) => (n === 1 ? "1 photo" : `${n} photos`);
const names = (photos: PhotoFacts[]) => photos.map(({ name }) => name);

/** Photos that show nothing a larger or earlier photo does not already show. */
function repeatsIn(photos: PhotoFacts[]) {
  const kept: PhotoFacts[] = [];
  const area = ({ width = 0, height = 0 }: PhotoFacts) => width * height;
  const largestFirst = [...photos].sort((a, b) => area(b) - area(a));
  const repeats = largestFirst.filter((photo) => {
    const known = kept.some(
      (other) =>
        other.sha256 === photo.sha256 ||
        (other.look &&
          photo.look &&
          difference(other.look, photo.look) <= SAME_LOOK),
    );
    if (!known) kept.push(photo);
    return known;
  });
  return photos.filter((photo) => repeats.includes(photo));
}

/** Photos grouped by visit: a long gap between two photos starts a new one. */
function visitsIn(photos: PhotoFacts[]) {
  const dated = photos
    .flatMap((photo) =>
      photo.takenAt ? [{ photo, time: timeOf(photo.takenAt) }] : [],
    )
    .sort((a, b) => a.time - b.time);
  const visits: { from: number; to: number; photos: PhotoFacts[] }[] = [];
  for (const { photo, time } of dated) {
    const last = visits.at(-1);
    if (last && time - last.to <= SAME_VISIT_MS) {
      last.to = time;
      last.photos.push(photo);
    } else visits.push({ from: time, to: time, photos: [photo] });
  }
  return visits;
}

/**
 * Says what is weak about a set. A set is usable when the reconstruction script
 * would accept it, whatever else was found. People decide about the rest.
 */
export function checkCapture({ approximateDate, photos }: Capture): {
  usable: boolean;
  findings: Finding[];
} {
  const findings: Finding[] = [];
  const add = (code: Finding["code"], text: string, about: PhotoFacts[] = []) =>
    findings.push({ code, text, photos: names(about) });

  const repeats = repeatsIn(photos);
  const different = photos.length - repeats.length;
  const usable = different >= FEWEST_PHOTOS;
  if (different < USUAL_PHOTOS)
    add(
      usable ? "few" : "too-few",
      `${different === 1 ? "1 different view" : `${different} different views`}. ${
        usable
          ? "This may work, but a room usually needs 20 to 40."
          : `A room needs at least ${FEWEST_PHOTOS}, and usually 20 to 40.`
      }`,
    );
  if (repeats.length)
    add(
      "repeats",
      `${count(repeats.length)} nearly the same as another. Repeats add nothing to the room.`,
      repeats,
    );

  const visits = visitsIn(photos);
  if (visits.length > 1) {
    const listed = visits
      .slice(0, 4)
      .map((visit) => `${dayOf(visit.from)} (${visit.photos.length})`)
      .join(", ");
    const more = visits.length - 4;
    const largest = visits.reduce((a, b) =>
      b.photos.length > a.photos.length ? b : a,
    );
    add(
      "mixed-dates",
      `Taken at ${visits.length} different times: ${listed}${more > 0 ? ` and ${more} more` : ""}. Furniture that moved in between will blur the room. Use one time for each room.`,
      visits.flatMap((visit) => (visit === largest ? [] : visit.photos)),
    );
  }
  const years = [
    ...new Set(visits.map(({ from }) => new Date(from).getUTCFullYear())),
  ];
  const said = (approximateDate.match(/\b(1[89]|20)\d\d\b/g) ?? []).map(Number);
  const [first, last] = [Math.min(...said), Math.max(...said)];
  if (
    said.length &&
    years.length &&
    !years.some((year) => first <= year && year <= last)
  )
    add(
      "other-year",
      `You said ${approximateDate.trim()}, but the camera recorded ${years.join(" and ")}. That is normal for scanned prints. Otherwise, check the date.`,
    );
  const undated = photos.filter(({ takenAt }) => !takenAt);
  if (undated.length)
    add(
      "undated",
      undated.length === photos.length
        ? "None of the photos say when they were taken, so check yourself that they show one time."
        : `${count(undated.length)} without a recorded date. Check that they show the same time.`,
      undated.length === photos.length ? [] : undated,
    );

  const small = photos.filter(
    ({ width, height }) =>
      width !== undefined &&
      height !== undefined &&
      Math.max(width, height) < SMALL_SIDE,
  );
  if (small.length)
    add(
      "small",
      `${count(small.length)} smaller than ${SMALL_SIDE} pixels. Use the originals, not copies from a chat or a website.`,
      small,
    );
  const measured = photos
    .flatMap(({ sharpness }) => (sharpness === undefined ? [] : [sharpness]))
    .sort((a, b) => a - b);
  const middle = measured[Math.floor(measured.length / 2)] ?? 0;
  const blurry = photos.filter(
    ({ sharpness }) =>
      sharpness !== undefined && sharpness < BLUR_RATIO * middle,
  );
  if (blurry.length)
    add(
      "blurry",
      `${count(blurry.length)} much less sharp than the rest. Each is blurry, or shows little detail, such as a bare wall.`,
      blurry,
    );
  const unread = photos.filter(({ look }) => !look);
  if (unread.length)
    add(
      "unread",
      `This browser cannot open ${count(unread.length)}, so size, sharpness and repeats were not checked there. Safari opens HEIC photos.`,
      unread,
    );
  return { usable, findings };
}
