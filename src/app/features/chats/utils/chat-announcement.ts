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
    deliveryText = 'Delivery not confirmed';
  } else if (delivery?.kind === 'VOICE') {
    deliveryText = 'Voice message sent';
  }
  return [deliveryText, incoming].filter(Boolean).join('. ');
}
