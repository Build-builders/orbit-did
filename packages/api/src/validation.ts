import { DidErrorCode, DidStellarError } from "@acta-team/orbit-did";

export function requireString(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== "string" || value.length === 0) {
    throw new DidStellarError(DidErrorCode.INVALID_DID, `Missing or invalid required field "${field}"`);
  }
  return value;
}

export function optionalString(body: Record<string, unknown>, field: string): string | undefined {
  const value = body[field];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.length === 0) {
    throw new DidStellarError(DidErrorCode.INVALID_DID, `Invalid optional field "${field}"`);
  }
  return value;
}

export function requireObject(body: Record<string, unknown>, field: string): Record<string, unknown> {
  const value = body[field];
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new DidStellarError(DidErrorCode.INVALID_DID, `Missing or invalid required field "${field}"`);
  }
  return value as Record<string, unknown>;
}

export function requireBoolean(body: Record<string, unknown>, field: string): boolean {
  const value = body[field];
  if (typeof value !== "boolean") {
    throw new DidStellarError(DidErrorCode.INVALID_DID, `Missing or invalid required field "${field}"`);
  }
  return value;
}

export function requireNumber(body: Record<string, unknown>, field: string): number {
  const value = body[field];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new DidStellarError(DidErrorCode.INVALID_DID, `Missing or invalid required field "${field}"`);
  }
  return value;
}

export function optionalNumber(body: Record<string, unknown>, field: string): number | undefined {
  const value = body[field];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new DidStellarError(DidErrorCode.INVALID_DID, `Invalid optional field "${field}"`);
  }
  return value;
}
