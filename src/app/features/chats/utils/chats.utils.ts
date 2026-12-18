export interface ChatItem {
  readonly key: string;
  readonly createdAt: string;
  readonly senderId: string;
  readonly deletedAt?: string | null;
  readonly locallyDeleted?: boolean;
  readonly delivery: 'sent' | 'sending' | 'failed' | 'unknown';
}

interface DeliveryAnnouncement {
  kind: 'TEXT' | 'GIF' | 'VOICE';
  status: 'sent' | 'failed' | 'unknown';
}

export function describeChatUpdate(
  incomingCount: number,
  participant?: string,
  delivery?: DeliveryAnnouncement,
): string {
  const name = participant?.replace(/\s+/gu, ' ').trim();
  const incoming =
    incomingCount === 1
      ? name
        ? `New message from ${name}`
        : 'New message'
      : incomingCount > 1
        ? `${incomingCount} new messages`
        : '';
  let deliveryText = '';
  if (delivery?.status === 'failed') {
    deliveryText =
      delivery.kind === 'VOICE'
        ? 'Voice message not sent. Retry available'
        : 'Message not sent. Retry available';
  } else if (delivery?.status === 'unknown') {
    deliveryText = 'Checking delivery';
  } else if (delivery?.kind === 'VOICE') {
    deliveryText = 'Voice message sent';
  }
  return [deliveryText, incoming].filter(Boolean).join('. ');
}

/** Never reserve a thumbnail or still using a different rendition's dimensions. */
export function gifRenditionSize(
  measuredUrl: string,
  renderedUrl: string,
  width: number | null | undefined,
  height: number | null | undefined,
): { width: number | null; height: number | null } {
  const valid = (value: number | null | undefined): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 8192;
  return measuredUrl === renderedUrl && valid(width) && valid(height)
    ? { width, height }
    : { width: null, height: null };
}

export interface InboxTimestamp {
  readonly label: string;
  readonly dateTime: string;
  readonly accessibleLabel: string;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** Instantiate once per inbox; callers supply one shared, minute-level clock. */
export function createInboxTimestampFormatter(locale?: string, timeZone?: string) {
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const units = (unit: 'minute' | 'hour') =>
    new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'narrow' });
  const minutes = units('minute');
  const hours = units('hour');
  const calendar = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
  const weekday = new Intl.DateTimeFormat(locale, { timeZone, weekday: 'short' });
  const monthDay = new Intl.DateTimeFormat(locale, { timeZone, month: 'short', day: 'numeric' });
  const date = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'medium' });
  const time = new Intl.DateTimeFormat(locale, { timeZone, timeStyle: 'short' });
  const exact = new Intl.DateTimeFormat(locale, {
    timeZone,
    dateStyle: 'full',
    timeStyle: 'long',
  });
  const calendarDay = (instant: number): readonly [number, number] => {
    const parts = calendar.formatToParts(instant);
    const readPart = (type: 'year' | 'month' | 'day') =>
      Number(parts.find((part) => part.type === type)?.value);
    const year = readPart('year');
    const day = new Date(0);
    day.setUTCFullYear(year, readPart('month') - 1, readPart('day'));
    return [day.getTime() / DAY_MS, year];
  };
  const standalone = (label: string) => label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
  let cachedNow: number | undefined;
  let today: readonly [number, number] = [0, 0];

  return (timestamp: string | null | undefined, nowMs: number): InboxTimestamp | null => {
    if (!timestamp || !Number.isFinite(nowMs)) return null;
    const instant = Date.parse(timestamp);
    if (!Number.isFinite(instant)) return null;
    if (cachedNow !== nowMs) {
      today = calendarDay(nowMs);
      cachedNow = nowMs;
    }
    const [day, year] = calendarDay(instant);
    const calendarDaysAgo = today[0] - day;
    const age = nowMs - instant;
    let label: string;

    if (calendarDaysAgo === 0 && age >= -MINUTE_MS && age < MINUTE_MS) {
      label = standalone(relative.format(0, 'second'));
    } else if (calendarDaysAgo === 0 && age >= MINUTE_MS) {
      const elapsedMinutes = Math.floor(age / MINUTE_MS);
      label =
        elapsedMinutes < 60
          ? minutes.format(elapsedMinutes)
          : hours.format(Math.floor(elapsedMinutes / 60));
    } else if (calendarDaysAgo === 0) {
      label = time.format(instant);
    } else if (calendarDaysAgo === 1) {
      label = standalone(relative.format(-1, 'day'));
    } else if (calendarDaysAgo > 1 && calendarDaysAgo < 7) {
      label = weekday.format(instant);
    } else {
      label = (year === today[1] ? monthDay : date).format(instant);
    }

    return {
      label,
      dateTime: new Date(instant).toISOString(),
      accessibleLabel: exact.format(instant),
    };
  };
}

const GROUP_GAP_MS = 5 * 60 * 1000;

export function isTombstone(message: ChatItem): boolean {
  return !!message.deletedAt || !!message.locallyDeleted;
}

/** Sent means a server-confirmed commit, not recipient delivery or reading. */
export function latestSentIndicator(
  messages: readonly ChatItem[],
  account: string | null,
): string | null {
  if (!account) return null;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message?.senderId === account && !isTombstone(message)) {
      return message.delivery === 'sent' ? message.key : null;
    }
  }
  return null;
}

interface MessageRow {
  message: ChatItem;
  deleted: boolean;
  startsDay: boolean;
  connectsBefore: boolean;
  connectsAfter: boolean;
  tombstone: { count: number; latest: ChatItem } | null;
}

export function groupMessages(
  messages: readonly ChatItem[],
  firstUnread: string | null = null,
): MessageRow[] {
  const rows: MessageRow[] = [];
  let previousDate: Date | undefined;
  let previousDay: string | undefined;
  let deletedRun: MessageRow['tombstone'] = null;

  for (const message of messages) {
    const previous = rows.at(-1);
    const date = new Date(message.createdAt);
    const day = date.toDateString();
    const startsDay = day !== previousDay;
    const deleted = isTombstone(message);
    const gap = previousDate ? +date - +previousDate : NaN;
    const connectsBefore =
      !!previous &&
      !startsDay &&
      message.key !== firstUnread &&
      previous.message.senderId === message.senderId &&
      previous.deleted === deleted &&
      gap >= 0 &&
      (deleted ||
        (gap <= GROUP_GAP_MS &&
          previous.message.delivery === 'sent' &&
          message.delivery === 'sent'));

    if (previous) previous.connectsAfter = connectsBefore;
    if (!connectsBefore) deletedRun = deleted ? { count: 0, latest: message } : null;
    if (deletedRun) {
      deletedRun.count++;
      deletedRun.latest = message;
    }
    rows.push({
      message,
      deleted,
      startsDay,
      connectsBefore,
      connectsAfter: false,
      tombstone: connectsBefore ? null : deletedRun,
    });
    previousDate = date;
    previousDay = day;
  }
  return rows;
}

type MessageHoldStart = Pick<PointerEvent, 'pointerType' | 'isPrimary' | 'button' | 'clientX'>;

export function mayHoldMessage(event: MessageHoldStart, width: number, noSelection: boolean): boolean {
  return (
    noSelection &&
    event.isPrimary &&
    event.pointerType === 'touch' &&
    event.button === 0 &&
    event.clientX > 24 &&
    event.clientX < width - 24
  );
}

export function messageHoldMoved(
  start: { x: number; y: number },
  event: Pick<PointerEvent, 'clientX' | 'clientY'>,
): boolean {
  return Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10;
}

/** Signed horizontal movement toward the conversation's inline end. */
export function replySwipeDistance(
  start: { x: number; y: number },
  event: Pick<PointerEvent, 'clientX' | 'clientY'>,
  rtl: boolean,
): number {
  const inline = (event.clientX - start.x) * (rtl ? -1 : 1);
  return inline > 0 && inline > Math.abs(event.clientY - start.y) * 1.5 ? inline : 0;
}
