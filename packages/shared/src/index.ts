// Browser-safe barrel: only types, interfaces, and pure functions live here
// (no Node built-ins). Server-only implementations that shell out to the
// filesystem or wrap Node-only SDKs (the concrete AI provider registry,
// the S3 storage client) are intentionally NOT re-exported from this file -
// api/worker import them directly via subpath, e.g.:
//   import { createAIProviderRegistry } from "@clipforge/shared/ai/registry";
//   import { createStorageProviderFromEnv } from "@clipforge/shared/storage/s3Storage";
// This keeps apps/web's bundle free of node:fs/node:child_process code that
// would otherwise be dragged in transitively and break the browser build.
export * from "./types/domain.js";
export * from "./ai/types.js";
export * from "./scoring/scoringEngine.js";
export * from "./storage/types.js";
export * from "./validation/schemas.js";
export * from "./queue/types.js";
