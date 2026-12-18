# Angular data-access conventions

Choose the primitive by how the data is used:

- **Initial, query-driven reads:** use `httpResource()` in the owning shared store. Guard `value()` with `hasValue()` or inspect `snapshot()`. Expose errors separately from the last successful value when retaining results. Clear retained private data when its account or query scope changes.
- **Existing Observable queries:** use `rxResource()` for read-only snapshot queries. Do not put an event stream behind its latest-value signal.
- **Writes, cursor appends, and dependent commands:** use explicit `HttpClient` calls and `async`/`await` (with `firstValueFrom` at the boundary) or direct subscription. Use `createMutationState()` when the UI needs pending keys, status or a display-safe error. Use `exhaust` for one operation at a time or `keyed-exhaust` for independently keyed operations. Provide an account/folder/thread cancellation scope; the helper never starts or retries work by itself. Normalize HTTP failures once in the core error interceptor, after authentication has had a chance to retry. Feature stores consume the typed error and own rollback and retry state. Private DM errors retain safe status/type information without exposing raw response details or headers. Signed media traffic deliberately bypasses app interceptors and uses local fallback copy. Do not use resources to trigger mutations, upload-plus-commit sequences, or accumulating next pages. Do not use `toPromise()`.
- **Realtime events:** process individual frames in the existing SSE, WebSocket, or LiveKit bridge. Keep reconnection, event ordering and leader election there. Signals represent the resulting state, not the queue of events.

Angular reference: [Reactive data fetching with httpResource](https://angular.dev/guide/http/http-resource).

### F-09 Chats

The existing `/chats` and `/chats/:conversationId` routes use the F-09 HTTP API
and the shared notification SSE stream. There is no legacy chat socket or
client fallback. Keep `NG_APP_MESSAGING_ENABLED=false` for builds pointed at a
legacy User Service. Inbox rows reuse their loaded summaries; an old or
direct-linked thread uses `GET /v1/dm/conversations/{id}`.

Deploy the matching User Service only after rehearsing the existing data
migration and verifying an authenticated web and mobile cutover. This client
change does not move, delete, or migrate stored conversations.
