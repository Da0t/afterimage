import { reportFailure } from "@/server/integrations/monitoring";
import {
  isFailure,
  type FailureCode,
  type FailureReason,
} from "../../../../convex/lib/failures";

const LONGEST = 200;
/**
 * Automated browsers, such as the one that takes a picture of each new
 * deployment, often have no graphics. Their failures say nothing about visitors.
 */
const AUTOMATED = /HeadlessChrome|bot\b|crawler|spider|vercel|lighthouse/i;

/**
 * Takes reports from the browser, also from visitors who are not signed in,
 * because the room can fail for them too. reportFailure limits how many pass.
 */
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response(null, { status: 403 });
  if (!(Number(request.headers.get("content-length") ?? NaN) <= LONGEST))
    return new Response(null, { status: 413 });
  const report = await request.json().catch(() => null);
  if (!isFailure(report?.code, report?.reason))
    return new Response(null, { status: 400 });
  if (AUTOMATED.test(request.headers.get("user-agent") ?? ""))
    return new Response(null, { status: 204 });
  await reportFailure(
    report.code as FailureCode,
    report.reason as FailureReason,
  );
  return new Response(null, { status: 202 });
}
