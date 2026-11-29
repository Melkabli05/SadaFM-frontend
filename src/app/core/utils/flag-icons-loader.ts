const FLAG_ICONS_LINK_SELECTOR = 'link[data-SadaFM-flags="true"]';

export function ensureFlagIconsStylesheet(doc: Document | null | undefined): void {
  const head = doc?.head;
  if (!head || head.querySelector(FLAG_ICONS_LINK_SELECTOR)) return;

  const link = doc.createElement('link');
  link.setAttribute('rel', 'stylesheet');
  link.setAttribute('href', 'flag-icons.css');
  link.setAttribute('data-SadaFM-flags', 'true');
  head.appendChild(link);
}
