// Escape every character that has a meaning in a regular expression, so user input matches literally.
export function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
