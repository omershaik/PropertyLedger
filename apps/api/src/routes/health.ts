// Moved to ./v1/health.ts. Kept as a tombstone re-export to avoid silent
// import-resolution failures while in-flight code still references the old
// path. Safe to delete after Week 4.
export { healthRoutes } from "./v1/health.js";
