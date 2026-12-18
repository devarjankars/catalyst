// An empty prefix is intentional. Older sections without one use "Option".
export function variableOptionLabel(prefix: string | null | undefined, index: number) {
  const text = (prefix ?? 'Option').trim();
  return text ? `${text} ${index + 1}` : String(index + 1);
}
