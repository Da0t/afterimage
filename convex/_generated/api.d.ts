/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as activity from "../activity.js";
import type * as assets from "../assets.js";
import type * as captureReviews from "../captureReviews.js";
import type * as cloud from "../cloud.js";
import type * as cloudProvider from "../cloudProvider.js";
import type * as corrections from "../corrections.js";
import type * as erase from "../erase.js";
import type * as evidence from "../evidence.js";
import type * as http from "../http.js";
import type * as invitations from "../invitations.js";
import type * as lib_access from "../lib/access.js";
import type * as lib_activity from "../lib/activity.js";
import type * as lib_capture from "../lib/capture.js";
import type * as lib_captureFields from "../lib/captureFields.js";
import type * as lib_evidence from "../lib/evidence.js";
import type * as lib_failures from "../lib/failures.js";
import type * as lib_files from "../lib/files.js";
import type * as lib_people from "../lib/people.js";
import type * as lib_photonWebhook from "../lib/photonWebhook.js";
import type * as lib_question from "../lib/question.js";
import type * as lib_rooms from "../lib/rooms.js";
import type * as members from "../members.js";
import type * as memories from "../memories.js";
import type * as photon from "../photon.js";
import type * as search from "../search.js";
import type * as searchProvider from "../searchProvider.js";
import type * as searchQueue from "../searchQueue.js";
import type * as shares from "../shares.js";
import type * as voice from "../voice.js";
import type * as voiceProvider from "../voiceProvider.js";
import type * as workspaces from "../workspaces.js";
import type * as worlds from "../worlds.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  activity: typeof activity;
  assets: typeof assets;
  captureReviews: typeof captureReviews;
  cloud: typeof cloud;
  cloudProvider: typeof cloudProvider;
  corrections: typeof corrections;
  erase: typeof erase;
  evidence: typeof evidence;
  http: typeof http;
  invitations: typeof invitations;
  "lib/access": typeof lib_access;
  "lib/activity": typeof lib_activity;
  "lib/capture": typeof lib_capture;
  "lib/captureFields": typeof lib_captureFields;
  "lib/evidence": typeof lib_evidence;
  "lib/failures": typeof lib_failures;
  "lib/files": typeof lib_files;
  "lib/people": typeof lib_people;
  "lib/photonWebhook": typeof lib_photonWebhook;
  "lib/question": typeof lib_question;
  "lib/rooms": typeof lib_rooms;
  members: typeof members;
  memories: typeof memories;
  photon: typeof photon;
  search: typeof search;
  searchProvider: typeof searchProvider;
  searchQueue: typeof searchQueue;
  shares: typeof shares;
  voice: typeof voice;
  voiceProvider: typeof voiceProvider;
  workspaces: typeof workspaces;
  worlds: typeof worlds;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
