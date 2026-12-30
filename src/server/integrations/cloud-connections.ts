import "server-only";
import { Composio } from "@composio/core";
import { freeAccess } from "./free-access";
/** Read-only discovery. No automatic imports or credential values are returned to the browser. */
export async function listUserCloudConnections(verifiedSubject: string) {
  const api = new Composio({
    apiKey: freeAccess("COMPOSIO", "COMPOSIO_API_KEY"),
  });
  return await api.connectedAccounts.list({ userIds: [verifiedSubject] });
}

export async function createCloudConnection(
  verifiedSubject: string,
  callbackUrl: string,
) {
  const api = new Composio({
    apiKey: freeAccess("COMPOSIO", "COMPOSIO_API_KEY"),
  });
  const config = process.env.COMPOSIO_AUTH_CONFIG_ID;
  if (!config) throw new Error("Read-only photo auth configuration required");
  const request = await api.connectedAccounts.link(verifiedSubject, config, {
    callbackUrl,
  });
  if (
    !request.redirectUrl ||
    new URL(request.redirectUrl).protocol !== "https:"
  )
    throw new Error("Provider connection link unavailable");
  return request.redirectUrl;
}
