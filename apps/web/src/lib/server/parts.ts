/**
 * Converts a part number into a canonical alphanumeric uppercase token
 * so formatting differences (spaces, hyphens, slashes, dots) match reliably.
 */
export function normalizePartNumber(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}
