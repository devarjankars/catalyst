export function isEmailLinkUrl(value: string): boolean {
  if (!/^(?:https?:\/\/|mailto:|tel:)/i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname || url.pathname);
  } catch {
    return false;
  }
}
