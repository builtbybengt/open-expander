/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as apiKeys from "../apiKeys.js";
import type * as backups from "../backups.js";
import type * as crons from "../crons.js";
import type * as files from "../files.js";
import type * as lib_apiKey from "../lib/apiKey.js";
import type * as lib_auth from "../lib/auth.js";
import type * as mcp from "../mcp.js";
import type * as shares from "../shares.js";
import type * as tags from "../tags.js";
import type * as templates from "../templates.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  apiKeys: typeof apiKeys;
  backups: typeof backups;
  crons: typeof crons;
  files: typeof files;
  "lib/apiKey": typeof lib_apiKey;
  "lib/auth": typeof lib_auth;
  mcp: typeof mcp;
  shares: typeof shares;
  tags: typeof tags;
  templates: typeof templates;
  users: typeof users;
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
