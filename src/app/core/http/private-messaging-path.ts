export const PRIVATE_MESSAGING_API =
  /\/(?:api\/)?v1\/(?:conversations|message-requests|dm)(?:\/|\?|$)/;

export function isPrivateMessagingPath(url: string): boolean {
  try {
    const { pathname } = new URL(url, 'https://sadafm.com');
    return (
      /^\/chats(?:\/|$)/.test(pathname) ||
      /^\/(?:api\/)?ws\/chat\/?$/.test(pathname) ||
      PRIVATE_MESSAGING_API.test(pathname)
    );
  } catch {
    return false;
  }
}

export function isDmApiPath(url: string): boolean {
  try {
    return /^\/(?:api\/)?v1\/dm(?:\/|$)/.test(new URL(url, 'https://sadafm.com').pathname);
  } catch {
    return false;
  }
}
