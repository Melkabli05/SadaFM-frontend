const FLAG_ICONS_LINK_SELECTOR = 'link[data-jtalk-flags="true"]';

export function ensureFlagIconsStylesheet(doc: Document | null | undefined): void {
  const head = doc?.head;
  if (!head || head.querySelector(FLAG_ICONS_LINK_SELECTOR)) return;

  const link = doc.createElement('link');
  link.setAttribute('rel', 'stylesheet');
  link.setAttribute('href', 'flag-icons.css');
  link.setAttribute('data-jtalk-flags', 'true');
  head.appendChild(link);
}
