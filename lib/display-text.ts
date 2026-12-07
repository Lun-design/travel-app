/** Decode Unicode escapes that were saved literally by older imports/editors. */
export function decodeDisplayText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\\u([\da-fA-F]{4})/g, (_match, code: string) =>
    String.fromCharCode(Number.parseInt(code, 16)),
  );
}
