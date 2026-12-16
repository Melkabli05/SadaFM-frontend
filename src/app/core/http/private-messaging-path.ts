export const PRIVATE_MESSAGING_API =
  /\/(?:api\/)?v1\/(?:conversations|message-requests)(?:\/|\?|$)/;

export function isPrivateMessagingPath(url: string): boolean {
  try {
    const { pathname } = new URL(url, 'https://sadafm.com');
    return /^\/chats(?:\/|$)/.test(pathname) ||
      /^\/(?:api\/)?ws\/chat\/?$/.test(pathname) ||
      PRIVATE_MESSAGING_API.test(pathname);
  } catch {
    return false;
  }
}
