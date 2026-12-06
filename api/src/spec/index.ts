/** Every form Eleos can guide. The Medicare Savings Program form (1-MB) stays the default. */
import { formSpec as msp } from "./form-1mb.js";
import { medicaidSpec } from "./form-1a.js";
import type { FormSpec } from "./types.js";

export const SPECS: FormSpec[] = [msp, medicaidSpec];
export const DEFAULT_SPEC = msp;

/** Unknown or missing ids get the default form, so old clients keep working. */
export function getSpec(id: string | undefined | null): FormSpec {
  return SPECS.find((s) => s.id === id) ?? DEFAULT_SPEC;
}

export function isSpecId(id: unknown): boolean {
  return typeof id === "string" && SPECS.some((s) => s.id === id);
}
