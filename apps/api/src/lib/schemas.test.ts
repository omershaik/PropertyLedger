import { describe, expect, it } from "vitest";
import { z } from "zod";
import * as schemas from "./schemas.js";

/**
 * Naming-discipline tests.
 *
 * The contract: every field in every Zod object schema we expose is
 * camelCase. If anyone (human or AI) accidentally adds a snake_case field,
 * this test fails the build.
 *
 * It works by walking every exported `ZodObject` and asserting each shape
 * key matches the camelCase pattern.
 */

const CAMEL_CASE_KEY = /^[a-z][a-zA-Z0-9]*$/;

interface KeyWalk {
  schemaName: string;
  path: string;
  key: string;
}

function* walkObjectSchemas(name: string, schema: z.ZodTypeAny, path = ""): Generator<KeyWalk> {
  if (schema instanceof z.ZodObject) {
    const shape = schema.shape as Record<string, z.ZodTypeAny>;
    for (const [key, value] of Object.entries(shape)) {
      yield { schemaName: name, path: `${path}.${key}`, key };
      yield* walkObjectSchemas(name, value, `${path}.${key}`);
    }
    return;
  }
  if (schema instanceof z.ZodArray) {
    yield* walkObjectSchemas(name, schema.element as z.ZodTypeAny, `${path}[]`);
    return;
  }
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault) {
    yield* walkObjectSchemas(name, schema._def.innerType as z.ZodTypeAny, path);
    return;
  }
  if (schema instanceof z.ZodUnion) {
    for (const opt of schema.options as z.ZodTypeAny[]) {
      yield* walkObjectSchemas(name, opt, path);
    }
    return;
  }
}

describe("schemas — naming discipline", () => {
  it("every exported object schema uses only camelCase field names", () => {
    const offenders: KeyWalk[] = [];

    for (const [exportName, exported] of Object.entries(schemas)) {
      if (
        exported instanceof z.ZodObject ||
        exported instanceof z.ZodArray ||
        exported instanceof z.ZodOptional ||
        exported instanceof z.ZodDefault ||
        exported instanceof z.ZodUnion
      ) {
        for (const walk of walkObjectSchemas(exportName, exported as z.ZodTypeAny)) {
          if (!CAMEL_CASE_KEY.test(walk.key)) {
            offenders.push(walk);
          }
        }
      }
    }

    if (offenders.length > 0) {
      const lines = offenders
        .map((o) => `  ${o.schemaName}${o.path}  →  "${o.key}" is not camelCase`)
        .join("\n");
      throw new Error(`schemas contain non-camelCase field names:\n${lines}`);
    }
    expect(offenders).toHaveLength(0);
  });
});

describe("schemas — strict-mode discipline", () => {
  /**
   * Every object schema (including nested) must reject unknown fields.
   * This stops typos and version-skew bugs from silently producing wrong
   * shapes on the wire.
   */
  it("every object schema (including nested) rejects unknown fields", () => {
    const violators: string[] = [];
    for (const [exportName, exported] of Object.entries(schemas)) {
      if (
        exported instanceof z.ZodObject ||
        exported instanceof z.ZodArray ||
        exported instanceof z.ZodOptional ||
        exported instanceof z.ZodDefault ||
        exported instanceof z.ZodUnion
      ) {
        for (const v of findNonStrictObjects(exportName, exported as z.ZodTypeAny)) {
          violators.push(v);
        }
      }
    }
    if (violators.length > 0) {
      throw new Error(`object schemas missing .strict():\n  ${violators.join("\n  ")}`);
    }
    expect(violators).toHaveLength(0);
  });
});

function* findNonStrictObjects(name: string, schema: z.ZodTypeAny, path = ""): Generator<string> {
  if (schema instanceof z.ZodObject) {
    const def = (schema._def as unknown as { unknownKeys?: string }).unknownKeys;
    if (def !== "strict") {
      yield `${name}${path} has unknownKeys="${String(def ?? "strip")}", expected "strict"`;
    }
    const shape = schema.shape as Record<string, z.ZodTypeAny>;
    for (const [key, value] of Object.entries(shape)) {
      yield* findNonStrictObjects(name, value, `${path}.${key}`);
    }
    return;
  }
  if (schema instanceof z.ZodArray) {
    yield* findNonStrictObjects(name, schema.element as z.ZodTypeAny, `${path}[]`);
    return;
  }
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault) {
    yield* findNonStrictObjects(name, schema._def.innerType as z.ZodTypeAny, path);
    return;
  }
  if (schema instanceof z.ZodUnion) {
    for (const opt of schema.options as z.ZodTypeAny[]) {
      yield* findNonStrictObjects(name, opt, path);
    }
    return;
  }
}
