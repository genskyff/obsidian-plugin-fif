/** Escapes `text` so that it matches literally inside a regular expression with the `u` flag */
export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
