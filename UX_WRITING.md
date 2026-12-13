# SadaFM Web UX writing

This document sets the content standard for application-generated text in the Angular web app. Read it with [`DESIGN.md`](DESIGN.md) before changing labels, guidance, status messages or accessibility text.

## Voice

Write like a considerate person helping someone use a voice-first language exchange app. Be human, direct, concise, friendly, confident, inclusive and trustworthy. Keep room controls unobtrusive, settings precise, errors calm and activities playful only where the activity itself calls for it. Avoid marketing language, forced enthusiasm, slang and complicated idioms.

## Writing rules

- Put the useful information first. Use familiar words and short sentences.
- Remove copy that repeats a heading, control or nearby instruction.
- Use sentence case and natural contractions. Prefer British English in authored interface copy: **practise** is a verb; **practice** is a noun.
- Use a descriptive verb for an action: “Join”, “Try again”, “Follow”, “Leave room”. Avoid vague “OK”, “Proceed” and “Click here”.
- State only information supported by the current UI or backend. Never invent presence, compatibility, activity results, privacy promises or success.
- Do not show raw exceptions, protocol names or backend diagnostics. Keep diagnostic detail in logs.
- Preserve room titles, profiles, comments, chat messages and all other user-generated text as entered.
- Keep useful accessible names and instructions even when they are visually hidden. Icon-only controls need a name that says what they do or what state they represent.

## Product terms

| Use                                   | Meaning / guidance                                                                                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Room                                  | A live voice conversation. Use “Start a room”, “Join room”, “Leave room” and “End room” for distinct actions.                       |
| Host / Moderator / Speaker / Listener | Use the person's current room role. Say “Listeners” in the interface; `audience` may remain an internal API or code term.           |
| Stage                                 | The place for people who can speak. Use “Move off stage” and “Invite to speak”; do not confuse either action with leaving the room. |
| People / partner                      | “People” is the discovery area. Use “partner” when describing a language match.                                                     |
| Follow / Following / Follow back      | Use for the relationship state.                                                                                                     |
| Live alerts                           | Use for notifications about followed hosts going live or inviting someone.                                                          |
| Activities / Comments / Chat          | Use these terms for the corresponding features.                                                                                     |
| Room notes                            | User-facing name for a saved recap of a room. Internal session/recap model names may remain unchanged.                              |
| Language exchange                     | Use for reciprocal language learning. Say “Speaks English” and “Learning Arabic” on another person's profile.                       |

Keep technical words such as REST, SSE, WebRTC, LiveKit, Redis, DTO, token and event revision out of ordinary interface text.

## Common patterns

### Actions

Use a short verb that describes the result: “Join”, “Start a room”, “Follow”, “Save”, “Edit profile”, “Raise hand”, “Unmute”, “Try again”, “Cancel”, “Block”, “Leave room” and “End room”. Use “Try again” for retry actions. Keep labels short, but retain context when the action could have different consequences.

### Errors and pending states

Say what failed and, when useful, the next safe step. Do not guess at the cause.

- “Couldn't load rooms. Try again.”
- “Couldn't join the room. Try again.”
- “Couldn't save the username. Try again.”
- “Joining…” / “Saving…” / “Reconnecting…”
- “Allow microphone access to speak.”

Use a generic recovery message when the cause is unknown. Do not tell someone to check their connection unless the app has confirmed they are offline. Show a success state only after the operation succeeds.

### Empty states

Name the missing content and offer a relevant next action when one exists:

- “No live rooms.” — “Start a room” or “Browse all rooms”.
- “No partners found.” — “Explore people” or “Change filters”.
- “No comments yet.”
- “You're all caught up.”

Keep loading, no results, offline and failed requests visually and verbally distinct. Avoid long motivational paragraphs.

### Confirmations and notifications

Name the action and explain a meaningful consequence: “End this room?” followed by the verified effect, with “Cancel” and “End room” actions. Do not add a confirmation for routine reversible actions. Notifications should describe an event that actually happened, such as “Nora followed you” or “Chadia is live.” Do not add urgency or guilt.

### Match and profile text

Explain what people can do together, not what a score says about a person. Keep a backend-provided percentage secondary and do not calculate one in the UI. Examples: “You can help each other practise”, “Speaks a language you're learning” and “Similar learning levels”. Do not imply reciprocity when only one direction is supported.

## Localization and current coverage

The Angular shell currently has an English document language and no application-wide UI localization framework or translation resources. Some activity packs are localized separately; that does not translate page labels, dialogs or errors. Do not add a translation framework as part of a copy-only change or claim that the web interface supports French or Arabic. When web localization is introduced, translate the meaning in context, use proper pluralization and localized parameters, avoid concatenated sentence fragments, and verify Arabic RTL, mixed-direction user content, long text and large text.

## Content acceptance check

- Is every sentence needed to understand or complete the task?
- Does the label name the action and its consequence clearly?
- Is the wording short, familiar, inclusive and consistent with the terms above?
- Does an error avoid blaming the user or guessing at its cause?
- Are loading, empty, offline and failed states distinct and accurate?
- Are privacy, permission, safety and accessibility details still present where needed?
- Is user-generated content unchanged?
- Does the copy avoid promising unsupported behavior or untranslated locales?

## References

- [Google Material communication guidelines](https://codelabs.developers.google.com/codelabs/material-communication-guidance)
- [Apple Human Interface Guidelines: Writing](https://developer.apple.com/design/human-interface-guidelines/writing)
- [Apple Human Interface Guidelines: Inclusion](https://developer.apple.com/design/human-interface-guidelines/inclusion)
- [W3C WAI: Clear content](https://www.w3.org/WAI/WCAG2/supplemental/objectives/o3-clear-content/)
