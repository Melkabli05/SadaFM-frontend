const BRAND = '#0756d8';
const ALARM = '#e11d48';

export function takeover(preserveBootLogs: boolean): void {
  if (!preserveBootLogs) console.clear();

  console.log(
    `%c
 ███████╗ █████╗ ██████╗  █████╗ ███████╗███╗   ███╗
 ██╔════╝██╔══██╗██╔══██╗██╔══██╗██╔════╝████╗ ████║
 ███████╗███████║██║  ██║███████║█████╗  ██╔████╔██║
 ╚════██║██╔══██║██║  ██║██╔══██║██╔══╝  ██║╚██╔╝██║
 ███████║██║  ██║██████╔╝██║  ██║██║     ██║ ╚═╝ ██║
 ╚══════╝╚═╝  ╚═╝╚═════╝ ╚═╝  ╚═╝╚═╝     ╚═╝     ╚═╝`,
    `color:${BRAND}; font-family:monospace; font-size:10px; line-height:1.1;`,
  );

  console.log('%cSTOP', `font-size:64px; font-weight:900; color:${ALARM}; line-height:1;`);
  console.log('%cYou were not supposed to get here.', 'font-size:15px; font-weight:700; color:#111;');
  console.log(
    'Inspect is blocked on SadaFM — the shortcuts, the right click, all of it. You bypassed it anyway.',
  );
  console.log(
    'So now you are looking at the client. Everything in front of you was already sent to your browser; nothing here is a secret, it is just usually out of sight.',
  );
  console.log(
    '%cClose the panel and the door shuts again. You will have to earn your way back in.',
    'color:#777; font-style:italic;',
  );
}
