-- Illustrative PostgreSQL schema. Review existing identifiers, migrations,
-- retention and authorization before use. Not executed or production-ready.
CREATE TABLE conversation (
 id uuid PRIMARY KEY,
 user_low uuid NOT NULL, user_high uuid NOT NULL,
 status text NOT NULL CHECK (status IN ('ACTIVE','PENDING','CLOSED','RESTRICTED')),
 next_sequence bigint NOT NULL DEFAULT 1 CHECK (next_sequence > 0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (user_low < user_high), UNIQUE(user_low,user_high)
);
CREATE TABLE conversation_member (
 conversation_id uuid REFERENCES conversation(id), user_id uuid NOT NULL,
 last_read_sequence bigint NOT NULL DEFAULT 0 CHECK(last_read_sequence >= 0),
 muted_until timestamptz, archived_at timestamptz,
 cleared_before_sequence bigint NOT NULL DEFAULT 0,
 PRIMARY KEY(conversation_id,user_id)
);
CREATE INDEX member_inbox_idx ON conversation_member(user_id,conversation_id);
CREATE TABLE message (
 id uuid PRIMARY KEY, conversation_id uuid NOT NULL REFERENCES conversation(id),
 sequence bigint NOT NULL CHECK(sequence > 0), sender_id uuid NOT NULL,
 client_message_id uuid NOT NULL, type text NOT NULL CHECK(type IN ('TEXT','GIF','ROOM_SHARE','ROOM_INVITATION','SYSTEM')),
 content jsonb, reply_to_message_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
 edited_at timestamptz, deleted_at timestamptz,
 UNIQUE(conversation_id,sequence), UNIQUE(sender_id,client_message_id), UNIQUE(conversation_id,id),
 FOREIGN KEY(conversation_id,sender_id) REFERENCES conversation_member(conversation_id,user_id),
 FOREIGN KEY(conversation_id,reply_to_message_id) REFERENCES message(conversation_id,id)
);
-- SYSTEM messages need a separate explicit sender policy if enabled.
CREATE TABLE message_reaction (
 message_id uuid REFERENCES message(id), user_id uuid NOT NULL, reaction text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(message_id,user_id)
);
CREATE TABLE message_visibility (
 message_id uuid REFERENCES message(id), user_id uuid NOT NULL, hidden_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(message_id,user_id)
);
CREATE TABLE message_request (
 conversation_id uuid PRIMARY KEY REFERENCES conversation(id), requester_id uuid NOT NULL, recipient_id uuid NOT NULL,
 status text NOT NULL CHECK(status IN ('PENDING','ACCEPTED','DECLINED','EXPIRED')),
 expires_at timestamptz NOT NULL, responded_at timestamptz,
 CHECK(requester_id <> recipient_id),
 FOREIGN KEY(conversation_id,requester_id) REFERENCES conversation_member(conversation_id,user_id),
 FOREIGN KEY(conversation_id,recipient_id) REFERENCES conversation_member(conversation_id,user_id)
);
CREATE TABLE outbox_event (
 id uuid PRIMARY KEY, event_type text NOT NULL, aggregate_id uuid NOT NULL,
 payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz
);
CREATE INDEX outbox_pending_idx ON outbox_event(created_at) WHERE published_at IS NULL;
-- Application transaction must enforce exact canonical membership, current
-- messaging policy and request limits; allocate sequence under row lock.
-- Reaction/visibility ownership checks, safe deletion, report retention,
-- outbox cleanup and user-service integration require existing policy review.
