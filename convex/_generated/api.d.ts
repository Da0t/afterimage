/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as invitations from "../invitations.js";
import type * as lib_access from "../lib/access.js";
import type * as lib_people from "../lib/people.js";
import type * as lib_rooms from "../lib/rooms.js";
import type * as members from "../members.js";
import type * as memories from "../memories.js";
import type * as search from "../search.js";
import type * as searchProvider from "../searchProvider.js";
import type * as searchQueue from "../searchQueue.js";
import type * as workspaces from "../workspaces.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  invitations: typeof invitations;
  "lib/access": typeof lib_access;
  "lib/people": typeof lib_people;
  "lib/rooms": typeof lib_rooms;
  members: typeof members;
  memories: typeof memories;
  search: typeof search;
  searchProvider: typeof searchProvider;
  searchQueue: typeof searchQueue;
  workspaces: typeof workspaces;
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
