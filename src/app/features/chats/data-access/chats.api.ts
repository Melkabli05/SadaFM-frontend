import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { API_BASE_URL } from '../../../core/http/api-base-url.token';

export const MESSAGE_MAX_LENGTH = 4000;
export type ConversationStatus = 'ACTIVE' | 'PENDING' | 'CLOSED' | 'RESTRICTED';
export type ContactPolicy = 'OFF' | 'MUTUALS' | 'ALLOW_REQUESTS';
export type ReportReason = 'SPAM' | 'HARASSMENT' | 'UNSAFE_CONTENT' | 'OTHER';

export interface Participant {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  countryCode: string | null;
  nativeLanguage: string | null;
}

export interface InboxItem {
  conversationId: string;
  status: ConversationStatus;
  participant: Participant;
  lastMessagePreview: string | null;
  lastActivityAt: string;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  sequence: number;
  senderId: string;
  clientMessageId: string;
  text: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
}

export interface MessageResult {
  conversationId: string;
  status: ConversationStatus;
  message: ChatMessage;
}

export interface PendingRequest {
  conversationId: string;
  requesterId: string;
  expiresAt: string;
  initialMessage: ChatMessage;
}

export interface MessagingPrivacy {
  eligible: boolean;
  contactPolicy: ContactPolicy;
}

export interface InboxPage {
  items: InboxItem[];
  nextBeforeActivityAt: string | null;
  nextBeforeConversationId: string | null;
}

export interface RequestPage {
  items: PendingRequest[];
  nextExpiresAt: string | null;
  nextConversationId: string | null;
}

export interface HistoryPage {
  messages: ChatMessage[];
  nextBeforeSequence: number | null;
}

export interface DraftPayload {
  readonly clientMessageId: string;
  readonly text: string;
}

@Service()
export class ChatsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(API_BASE_URL)}/v1`;
  private readonly conversations = `${this.base}/conversations`;
  private readonly requests = `${this.base}/message-requests`;

  private conversation(id: string) {
    return `${this.conversations}/${encodeURIComponent(id)}`;
  }

  inbox(beforeActivityAt?: string, beforeConversationId?: string) {
    return this.http.get<InboxPage>(this.conversations, {
      transferCache: false,
      params:
        beforeActivityAt && beforeConversationId ? { beforeActivityAt, beforeConversationId } : {},
    });
  }

  pending(afterExpiresAt?: string, afterConversationId?: string) {
    return this.http.get<RequestPage>(`${this.requests}/page`, {
      transferCache: false,
      params: afterExpiresAt && afterConversationId ? { afterExpiresAt, afterConversationId } : {},
    });
  }

  privacy() {
    return this.http.get<MessagingPrivacy>(`${this.conversations}/privacy`, {
      transferCache: false,
    });
  }

  updatePrivacy(contactPolicy: ContactPolicy) {
    return this.http.put<void>(
      `${this.conversations}/privacy`,
      { contactPolicy },
      { transferCache: false },
    );
  }

  history(id: string, beforeSequence?: number) {
    return this.http.get<HistoryPage>(`${this.conversation(id)}/messages`, {
      transferCache: false,
      params: beforeSequence === undefined ? {} : { beforeSequence },
    });
  }

  send(id: string, payload: DraftPayload) {
    return this.http.post<MessageResult>(`${this.conversation(id)}/messages`, payload, {
      transferCache: false,
    });
  }

  start(recipientId: string, payload: DraftPayload) {
    return this.http.post<MessageResult>(
      this.conversations,
      { recipientId, ...payload },
      { transferCache: false },
    );
  }

  advanceRead(id: string, throughSequence: number) {
    return this.http.put<{ lastReadSequence: number }>(
      `${this.conversation(id)}/read`,
      { throughSequence },
      { transferCache: false },
    );
  }

  decide(id: string, action: 'accept' | 'decline') {
    return this.http.post<void>(
      `${this.requests}/${encodeURIComponent(id)}/${action}`,
      {},
      { transferCache: false },
    );
  }

  report(conversationId: string, messageId: string, reason: ReportReason) {
    return this.http.post<void>(
      `${this.conversation(conversationId)}/messages/${encodeURIComponent(messageId)}/report`,
      { reason },
      { transferCache: false },
    );
  }
}
