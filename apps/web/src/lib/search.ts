export const MIN_SEARCH_LENGTH = 2;

export function isSearchActive(value: string): boolean {
  return value.trim().length >= MIN_SEARCH_LENGTH;
}
