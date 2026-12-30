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
