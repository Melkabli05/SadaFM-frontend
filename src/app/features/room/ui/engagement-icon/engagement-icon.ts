import { Component, computed, input } from '@angular/core';
import type { EngagementMode } from '../../../../shared/models/voice-room.model';
import type { EngagementCategoryId } from '../../utils/engagement-categories';

export type EngagementIconKind =
  | EngagementMode
  | EngagementCategoryId
  | 'POLL'
  | 'MIC'
  | 'SPARK'
  | 'GAMES'
  | 'SHUFFLE'
  | 'STORY'
  | 'INVITE'
  | 'TROPHY'
  | 'PACK_CAPITALS'
  | 'PACK_FLAGS'
  | 'PACK_LANDMARKS'
  | 'PACK_ENGLISH'
  | 'PACK_FOOD'
  | 'PACK_SCIENCE';

export type EngagementIconSize = 'xs' | 'sm' | 'md' | 'lg';

@Component({
  selector: 'app-engagement-icon',
  standalone: true,
  template: `
    <span
      class="engage-svg-badge"
      [attr.data-kind]="kind()"
      [attr.data-size]="size()"
      [class.is-bare]="bare()"
      aria-hidden="true"
    >
      @switch (resolvedKind()) {
        @case ('HOT_SEAT') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M12.7 2.5c.4 2.7-1.2 4.3-2.5 5.8-1.3 1.5-2.2 2.9-2.2 5a4.5 4.5 0 0 0 9 0c0-3.2-1.8-5.7-4.3-10.8Z"
            />
            <path
              class="icon-stroke"
              d="M12.7 2.5c.4 2.7-1.2 4.3-2.5 5.8-1.3 1.5-2.2 2.9-2.2 5a4.5 4.5 0 0 0 9 0c0-3.2-1.8-5.7-4.3-10.8Z"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M12 19.8a2.7 2.7 0 0 1-2.7-2.7c0-1.4 1-2.5 2.4-3.7 1.3 1.2 2.5 2.2 2.5 3.7A2.7 2.7 0 0 1 12 19.8Z"
            />
          </svg>
        }
        @case ('PACK_CAPITALS') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M5 19.5h14v-3l-2-1.2V11a5 5 0 0 0-10 0v4.3l-2 1.2v3Z"
            />
            <path
              class="icon-stroke"
              d="M4 19.5h16M6.5 19.5V15m11 4.5V15M7 11a5 5 0 0 1 10 0v4H7v-4Z"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M12 3.2v2.4m-2.5 5.4h5M12 11v4"
              stroke-width="1.75"
              stroke-linecap="round"
            />
            <circle class="icon-accent-dot" cx="18.2" cy="5.5" r="1.65" />
          </svg>
        }
        @case ('PACK_FLAGS') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M6.5 4.8c2.4-1.2 4.4.8 6.8 0 1.6-.5 3.1-.3 4.4.5v8.2c-1.3-.8-2.8-1-4.4-.5-2.4.8-4.4-1.2-6.8 0V4.8Z"
            />
            <path
              class="icon-stroke"
              d="M6.5 20V4.8m0 0c2.4-1.2 4.4.8 6.8 0 1.6-.5 3.1-.3 4.4.5v8.2c-1.3-.8-2.8-1-4.4-.5-2.4.8-4.4-1.2-6.8 0"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M11 7.6v3.6m-1.8-1.8h3.6"
              stroke-width="1.7"
              stroke-linecap="round"
            />
            <circle class="icon-accent-dot" cx="17.8" cy="17.2" r="1.6" />
          </svg>
        }
        @case ('PACK_LANDMARKS') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M4.5 19.5V11a7.5 7.5 0 0 1 15 0v8.5h-4.2V13a3.3 3.3 0 0 0-6.6 0v6.5H4.5Z"
            />
            <path
              class="icon-stroke"
              d="M3.5 19.5h17M5 19.5V11a7 7 0 0 1 14 0v8.5M9.2 19.5V13a2.8 2.8 0 0 1 5.6 0v6.5"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <circle class="icon-accent-dot" cx="12" cy="7.2" r="1.4" />
          </svg>
        }
        @case ('PACK_ENGLISH') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M4.2 6.8A2.8 2.8 0 0 1 7 4h9a2.8 2.8 0 0 1 2.8 2.8v5.8A2.8 2.8 0 0 1 16 15.4H9.4l-3.4 2.6c-.55.42-1.35.03-1.35-.66V15.3A2.8 2.8 0 0 1 4.2 12.6V6.8Z"
            />
            <path
              class="icon-stroke"
              d="M4.2 6.8A2.8 2.8 0 0 1 7 4h9a2.8 2.8 0 0 1 2.8 2.8v5.8A2.8 2.8 0 0 1 16 15.4H9.4l-3.4 2.6c-.55.42-1.35.03-1.35-.66V15.3A2.8 2.8 0 0 1 4.2 12.6V6.8Z"
              stroke-width="1.8"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M8.5 8.6h6m-6 3h3.8"
              stroke-width="1.75"
              stroke-linecap="round"
            />
            <circle class="icon-accent-dot" cx="19.2" cy="18" r="1.7" />
          </svg>
        }
        @case ('PACK_FOOD') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M4 11.5h16v1.8a6.8 6.8 0 0 1-6.8 6.7h-2.4A6.8 6.8 0 0 1 4 13.3v-1.8Z"
            />
            <path
              class="icon-stroke"
              d="M4 11.5h16v1.8a6.8 6.8 0 0 1-6.8 6.7h-2.4A6.8 6.8 0 0 1 4 13.3v-1.8ZM8.2 20h7.6"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M8.4 8.2c0-1.2.9-1.8.9-3M12 8.2c0-1.2.9-1.8.9-3M15.6 8.2c0-1.2.9-1.8.9-3"
              stroke-width="1.7"
              stroke-linecap="round"
            />
          </svg>
        }
        @case ('PACK_SCIENCE') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M9.5 4h5v5.2l4.7 7.6A2.2 2.2 0 0 1 17.3 20H6.7a2.2 2.2 0 0 1-1.9-3.2l4.7-7.6V4Z"
            />
            <path
              class="icon-stroke"
              d="M8.5 4h7M10 4v5.2L5.3 16.8A2.2 2.2 0 0 0 7.2 20h9.6a2.2 2.2 0 0 0 1.9-3.2L14 9.2V4"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M7.6 15.2h8.8"
              stroke-width="1.6"
              stroke-linecap="round"
            />
            <circle class="icon-accent-dot" cx="10.5" cy="17.2" r="1.15" />
            <circle class="icon-accent-dot" cx="14.2" cy="16.8" r="1" />
            <circle class="icon-accent-dot" cx="18.2" cy="6.2" r="1.5" />
          </svg>
        }
        @case ('TWO_TRUTHS') {
          <svg viewBox="0 0 24 24" fill="none">
            <rect
              class="icon-fill-soft"
              x="3.5"
              y="5.5"
              width="12"
              height="14.5"
              rx="3"
              transform="rotate(-7 3.5 5.5)"
            />
            <rect
              class="icon-stroke"
              x="3.5"
              y="5.5"
              width="12"
              height="14.5"
              rx="3"
              transform="rotate(-7 3.5 5.5)"
              stroke-width="1.75"
            />
            <rect class="icon-surface" x="9.5" y="4.5" width="11.5" height="14.5" rx="3" />
            <rect
              class="icon-accent-stroke"
              x="9.5"
              y="4.5"
              width="11.5"
              height="14.5"
              rx="3"
              stroke-width="1.8"
            />
            <path
              class="icon-accent"
              d="M15.25 8.5a1.55 1.55 0 0 1 1.55 1.55c0 .7-.45 1.15-1 1.5-.35.22-.55.45-.55.9v.3"
              stroke-width="1.8"
              stroke-linecap="round"
            />
            <circle class="icon-accent-dot" cx="15.25" cy="15.4" r="1.05" />
          </svg>
        }
        @case ('QUIZ_ROUND') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M13.5 2.5 5.5 13h6l-1 8.5 8-10.5h-6l1-8.5Z"
            />
            <path
              class="icon-stroke"
              d="M13.5 2.5 5.5 13h6l-1 8.5 8-10.5h-6l1-8.5Z"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <circle class="icon-accent-dot" cx="18.5" cy="5.5" r="2" />
          </svg>
        }
        @case ('WORD_CHALLENGE') {
          <svg viewBox="0 0 24 24" fill="none">
            <rect class="icon-fill-soft" x="3.5" y="4.5" width="17" height="15" rx="3.5" />
            <rect class="icon-stroke" x="3.5" y="4.5" width="17" height="15" rx="3.5" stroke-width="1.8" />
            <path
              class="icon-accent"
              d="M8 15.5 10.6 8.5h1.2l2.6 7m-5.2-2.1h4"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M16.5 9.5v4m-2-2h4"
              stroke-width="1.8"
              stroke-linecap="round"
            />
          </svg>
        }
        @case ('FINISH_SENTENCE') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M4 17.5V20h2.5L17.9 8.6l-2.5-2.5L4 17.5Z"
            />
            <path
              class="icon-stroke"
              d="M4 17.5V20h2.5L18.4 8.1a1.77 1.77 0 0 0 0-2.5l-.5-.5a1.77 1.77 0 0 0-2.5 0L4 17.5Z"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M14 6.5 17.5 10M11.5 20h8.5"
              stroke-width="1.8"
              stroke-linecap="round"
            />
          </svg>
        }
        @case ('POLL') {
          <svg viewBox="0 0 24 24" fill="none">
            <rect class="icon-fill-soft" x="4" y="10" width="4.5" height="9.5" rx="1.5" />
            <rect class="icon-accent" x="9.75" y="4.5" width="4.5" height="15" rx="1.5" />
            <rect class="icon-fill-soft" x="15.5" y="13" width="4.5" height="6.5" rx="1.5" />
            <rect class="icon-stroke" x="4" y="10" width="4.5" height="9.5" rx="1.5" stroke-width="1.7" />
            <rect class="icon-accent-stroke" x="9.75" y="4.5" width="4.5" height="15" rx="1.7" stroke-width="1.7" />
            <rect class="icon-stroke" x="15.5" y="13" width="4.5" height="6.5" rx="1.7" stroke-width="1.7" />
          </svg>
        }
        @case ('MIC') {
          <svg viewBox="0 0 24 24" fill="none">
            <rect class="icon-fill-soft" x="8.75" y="3.5" width="6.5" height="10.5" rx="3.25" />
            <rect class="icon-stroke" x="8.75" y="3.5" width="6.5" height="10.5" rx="3.25" stroke-width="1.8" />
            <path
              class="icon-accent"
              d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-3 0h6"
              stroke-width="1.8"
              stroke-linecap="round"
            />
            <circle class="icon-accent-dot" cx="19" cy="5.5" r="2" />
          </svg>
        }
        @case ('SPARK') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M12 2.5 14.3 9.2 21 11.5 14.3 13.8 12 20.5 9.7 13.8 3 11.5 9.7 9.2 12 2.5Z"
            />
            <path
              class="icon-stroke"
              d="M12 2.5 14.3 9.2 21 11.5 14.3 13.8 12 20.5 9.7 13.8 3 11.5 9.7 9.2 12 2.5Z"
              stroke-width="1.75"
              stroke-linejoin="round"
            />
            <circle class="icon-accent-dot" cx="19" cy="5" r="1.6" />
          </svg>
        }
        @case ('GAMES') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M6.2 7.5h11.6a3.5 3.5 0 0 1 3.4 4.3l-.9 3.8a2.8 2.8 0 0 1-4.8 1.2l-1.4-1.5h-4.2l-1.4 1.5a2.8 2.8 0 0 1-4.8-1.2l-.9-3.8A3.5 3.5 0 0 1 6.2 7.5Z"
            />
            <path
              class="icon-stroke"
              d="M6.2 7.5h11.6a3.5 3.5 0 0 1 3.4 4.3l-.9 3.8a2.8 2.8 0 0 1-4.8 1.2l-1.4-1.5h-4.2l-1.4 1.5a2.8 2.8 0 0 1-4.8-1.2l-.9-3.8A3.5 3.5 0 0 1 6.2 7.5Z"
              stroke-width="1.75"
              stroke-linejoin="round"
            />
            <path class="icon-accent" d="M8.5 10.2v3m-1.5-1.5h3" stroke-width="1.8" stroke-linecap="round" />
            <circle class="icon-accent-dot" cx="15.4" cy="10.7" r="1.05" />
            <circle class="icon-accent-dot" cx="17.2" cy="12.7" r="1.05" />
          </svg>
        }
        @case ('SHUFFLE') {
          <svg viewBox="0 0 24 24" fill="none">
            <rect class="icon-fill-soft" x="4" y="4" width="16" height="16" rx="4" />
            <rect class="icon-stroke" x="4" y="4" width="16" height="16" rx="4" stroke-width="1.8" />
            <circle class="icon-accent-dot" cx="8.5" cy="8.5" r="1.35" />
            <circle class="icon-accent-dot" cx="15.5" cy="8.5" r="1.35" />
            <circle class="icon-accent-dot" cx="12" cy="12" r="1.35" />
            <circle class="icon-accent-dot" cx="8.5" cy="15.5" r="1.35" />
            <circle class="icon-accent-dot" cx="15.5" cy="15.5" r="1.35" />
          </svg>
        }
        @case ('TROPHY') {
          <svg viewBox="0 0 24 24" fill="none">
            <path class="icon-fill-soft" d="M7.5 4h9v5.2a4.5 4.5 0 0 1-9 0V4Z" />
            <path
              class="icon-stroke"
              d="M7.5 4h9v5.2a4.5 4.5 0 0 1-9 0V4ZM7.5 5.6H4.8a1.5 1.5 0 0 0-1.5 1.5v1a3 3 0 0 0 3 3h1.4M16.5 5.6h2.7a1.5 1.5 0 0 1 1.5 1.5v1a3 3 0 0 1-3 3h-1.4M12 13.7v4.8M8.5 19.8h7"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="m12 6.3.58 1.24 1.37.18-1 .95.25 1.36-1.2-.66-1.2.66.25-1.36-1-.95 1.37-.18L12 6.3Z"
              stroke-width="1.35"
              stroke-linejoin="round"
            />
          </svg>
        }
        @case ('science') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M9.5 4h5v5.2l4.7 7.6A2.2 2.2 0 0 1 17.3 20H6.7a2.2 2.2 0 0 1-1.9-3.2l4.7-7.6V4Z"
            />
            <path
              class="icon-stroke"
              d="M8.5 4h7M10 4v5.2L5.3 16.8A2.2 2.2 0 0 0 7.2 20h9.6a2.2 2.2 0 0 0 1.9-3.2L14 9.2V4"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <circle class="icon-accent-dot" cx="10.5" cy="15.5" r="1.2" />
            <circle class="icon-accent-dot" cx="14" cy="16.5" r="1" />
          </svg>
        }
        @case ('geography') {
          <svg viewBox="0 0 24 24" fill="none">
            <circle class="icon-fill-soft" cx="12" cy="12" r="8.5" />
            <circle class="icon-stroke" cx="12" cy="12" r="8.5" stroke-width="1.8" />
            <path
              class="icon-accent"
              d="M3.8 12h16.4M12 3.5c2.5 2.4 3.5 5.4 3.5 8.5s-1 6.1-3.5 8.5c-2.5-2.4-3.5-5.4-3.5-8.5S9.5 5.9 12 3.5Z"
              stroke-width="1.65"
            />
          </svg>
        }
        @case ('history') {
          <svg viewBox="0 0 24 24" fill="none">
            <path class="icon-fill-soft" d="M4 9.5 12 4l8 5.5H4Z" />
            <path
              class="icon-stroke"
              d="M4 9.5 12 4l8 5.5H4ZM5.5 19.5h13M7 9.5v10M10.3 9.5v10M13.7 9.5v10M17 9.5v10"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        }
        @case ('tech') {
          <svg viewBox="0 0 24 24" fill="none">
            <rect class="icon-fill-soft" x="6.5" y="6.5" width="11" height="11" rx="2.5" />
            <rect class="icon-stroke" x="6.5" y="6.5" width="11" height="11" rx="2.5" stroke-width="1.8" />
            <path
              class="icon-accent"
              d="M9.5 3.5v3m5-3v3m-5 11v3m5-3v3M3.5 9.5h3m-3 5h3m11-5h3m-3 5h3"
              stroke-width="1.75"
              stroke-linecap="round"
            />
          </svg>
        }
        @case ('film_tv') {
          <svg viewBox="0 0 24 24" fill="none">
            <rect class="icon-fill-soft" x="3.5" y="5.5" width="17" height="13" rx="3" />
            <rect class="icon-stroke" x="3.5" y="5.5" width="17" height="13" rx="3" stroke-width="1.8" />
            <path class="icon-accent" d="m10 9.5 5.5 2.5-5.5 2.5v-5Z" />
          </svg>
        }
        @case ('music') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M9.5 16.5V6.2l9-1.7v10.3"
            />
            <path
              class="icon-stroke"
              d="M9.5 16.5V6.2l9-1.7v10.3"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <circle class="icon-accent-dot" cx="7.2" cy="17.2" r="2.5" />
            <circle class="icon-accent-dot" cx="16.2" cy="15.5" r="2.5" />
          </svg>
        }
        @case ('books_language') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v16H7a2.5 2.5 0 0 0-2.5 2.5V5.5Z"
            />
            <path
              class="icon-stroke"
              d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v15.5H7A2.5 2.5 0 0 0 4.5 21V5.5ZM7 18.5h12.5"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path class="icon-accent" d="M9 7.5h6.5M9 11h4.5" stroke-width="1.75" stroke-linecap="round" />
          </svg>
        }
        @case ('sports') {
          <svg viewBox="0 0 24 24" fill="none">
            <path class="icon-fill-soft" d="M7.5 4.5h9v5.2a4.5 4.5 0 0 1-9 0V4.5Z" />
            <path
              class="icon-stroke"
              d="M7.5 4.5h9v5.2a4.5 4.5 0 0 1-9 0V4.5ZM7.5 6H4.8a1.5 1.5 0 0 0-1.5 1.5v1A3 3 0 0 0 6.3 11.5h1.4M16.5 6h2.7a1.5 1.5 0 0 1 1.5 1.5v1a3 3 0 0 1-3 3h-1.4M12 14.2v4.3M8.5 19.5h7"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        }
        @case ('animals') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M12 12.2c-2.6 0-4.8 2.2-4.8 4.4 0 1.4 1.1 2.4 2.5 2.4.8 0 1.5-.3 2.3-.3s1.5.3 2.3.3c1.4 0 2.5-1 2.5-2.4 0-2.2-2.2-4.4-4.8-4.4Z"
            />
            <circle class="icon-accent-dot" cx="6.2" cy="10" r="1.7" />
            <circle class="icon-accent-dot" cx="9.6" cy="6.8" r="1.7" />
            <circle class="icon-accent-dot" cx="14.4" cy="6.8" r="1.7" />
            <circle class="icon-accent-dot" cx="17.8" cy="10" r="1.7" />
            <path
              class="icon-stroke"
              d="M12 12.2c-2.6 0-4.8 2.2-4.8 4.4 0 1.4 1.1 2.4 2.5 2.4.8 0 1.5-.3 2.3-.3s1.5.3 2.3.3c1.4 0 2.5-1 2.5-2.4 0-2.2-2.2-4.4-4.8-4.4Z"
              stroke-width="1.75"
            />
          </svg>
        }
        @case ('food') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M5 10.5h11v4.2a5.5 5.5 0 0 1-11 0v-4.2Z"
            />
            <path
              class="icon-stroke"
              d="M5 10.5h11v4.2a5.5 5.5 0 0 1-11 0v-4.2ZM16 11.5h1.8a2.2 2.2 0 0 1 0 4.4H15.8M4 20h13"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M8.2 7.5c0-1 .8-1.5.8-2.5M12 7.5c0-1 .8-1.5.8-2.5"
              stroke-width="1.7"
              stroke-linecap="round"
            />
          </svg>
        }
        @case ('daily_life') {
          <svg viewBox="0 0 24 24" fill="none">
            <circle class="icon-fill-soft" cx="12" cy="12" r="8.5" />
            <circle class="icon-stroke" cx="12" cy="12" r="8.5" stroke-width="1.8" />
            <path
              class="icon-accent"
              d="M12 7.5v4.8l3.2 2"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        }
        @case ('work_study') {
          <svg viewBox="0 0 24 24" fill="none">
            <rect class="icon-fill-soft" x="3.5" y="7.5" width="17" height="12" rx="3" />
            <rect class="icon-stroke" x="3.5" y="7.5" width="17" height="12" rx="3" stroke-width="1.8" />
            <path
              class="icon-stroke"
              d="M9 7.5V5.8A1.8 1.8 0 0 1 10.8 4h2.4A1.8 1.8 0 0 1 15 5.8v1.7"
              stroke-width="1.75"
              stroke-linecap="round"
            />
            <path class="icon-accent" d="M3.8 12.2h16.4" stroke-width="1.65" />
            <circle class="icon-accent-dot" cx="12" cy="12.2" r="1.3" />
          </svg>
        }
        @case ('relationships') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M4.5 6.5A2.5 2.5 0 0 1 7 4h7.5a2.5 2.5 0 0 1 2.5 2.5v5A2.5 2.5 0 0 1 14.5 14H9l-3.2 2.4c-.5.38-1.3.02-1.3-.62V6.5Z"
            />
            <path
              class="icon-stroke"
              d="M4.5 6.5A2.5 2.5 0 0 1 7 4h7.5a2.5 2.5 0 0 1 2.5 2.5v5A2.5 2.5 0 0 1 14.5 14H9l-3.2 2.4c-.5.38-1.3.02-1.3-.62V6.5Z"
              stroke-width="1.75"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M17 9h.8A2.2 2.2 0 0 1 20 11.2v6.6c0 .58-.68.9-1.15.55L16 16.2h-4.2"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        }
        @case ('hobbies') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 2.2-.85 2.2-1.95 0-.55-.2-1-.5-1.38-.3-.37-.48-.78-.48-1.22 0-1 .8-1.75 1.9-1.75h2.1A3.3 3.3 0 0 0 20.5 11C20.5 6.8 16.7 3.5 12 3.5Z"
            />
            <path
              class="icon-stroke"
              d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 2.2-.85 2.2-1.95 0-.55-.2-1-.5-1.38-.3-.37-.48-.78-.48-1.22 0-1 .8-1.75 1.9-1.75h2.1A3.3 3.3 0 0 0 20.5 11C20.5 6.8 16.7 3.5 12 3.5Z"
              stroke-width="1.75"
              stroke-linejoin="round"
            />
            <circle class="icon-accent-dot" cx="8.2" cy="10.2" r="1.2" />
            <circle class="icon-accent-dot" cx="11.5" cy="7.6" r="1.2" />
            <circle class="icon-accent-dot" cx="15.3" cy="8.7" r="1.2" />
            <circle class="icon-accent-dot" cx="7.9" cy="14" r="1.2" />
          </svg>
        }
        @case ('wellness') {
          <svg viewBox="0 0 24 24" fill="none">
            <path
              class="icon-fill-soft"
              d="M19 5c-6.5 0-11.5 3.6-12.6 9.8-.3 1.7.6 3.5 2.2 4.1 5.6 2 10.4-2.5 10.4-13.9Z"
            />
            <path
              class="icon-stroke"
              d="M19 5c-6.5 0-11.5 3.6-12.6 9.8-.3 1.7.6 3.5 2.2 4.1 5.6 2 10.4-2.5 10.4-13.9Z"
              stroke-width="1.8"
              stroke-linejoin="round"
            />
            <path
              class="icon-accent"
              d="M5 19.5c2.2-3.4 5.5-6.2 9.5-8.5"
              stroke-width="1.75"
              stroke-linecap="round"
            />
          </svg>
        }
        @default {
          <svg viewBox="0 0 24 24" fill="none">
            <circle class="icon-fill-soft" cx="12" cy="12" r="8.5" />
            <circle class="icon-stroke" cx="12" cy="12" r="8.5" stroke-width="1.8" />
            <path
              class="icon-accent"
              d="m14.8 9.2-1.8 4.6-4.6 1.8 1.8-4.6 4.6-1.8Z"
              stroke-width="1.65"
              stroke-linejoin="round"
            />
          </svg>
        }
      }
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: 0 0 auto;
    }

    .engage-svg-badge {
      --badge-accent: light-dark(#2563eb, #60a5fa);
      --badge-secondary: light-dark(#06b6d4, #67e8f9);
      --badge-bg: light-dark(color-mix(in srgb, var(--badge-accent) 13%, #ffffff), color-mix(in srgb, var(--badge-accent) 22%, #18191c));
      --badge-ring: color-mix(in srgb, var(--badge-accent) 28%, transparent);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 10px;
      background: var(--badge-bg);
      border: 1px solid var(--badge-ring);
      flex: 0 0 auto;
      transition: transform 0.16s ease, background-color 0.16s ease;
    }

    .engage-svg-badge.is-bare {
      background: transparent;
      border-color: transparent;
      border-radius: 0;
    }

    .engage-svg-badge[data-size='xs'] {
      width: 24px;
      height: 24px;
      border-radius: 7px;
    }
    .engage-svg-badge[data-size='xs'] svg {
      width: 15px;
      height: 15px;
    }

    .engage-svg-badge[data-size='sm'] {
      width: 28px;
      height: 28px;
      border-radius: 8px;
    }
    .engage-svg-badge[data-size='sm'] svg {
      width: 17px;
      height: 17px;
    }

    .engage-svg-badge[data-size='md'] {
      width: 34px;
      height: 34px;
      border-radius: 10px;
    }
    .engage-svg-badge[data-size='md'] svg {
      width: 20px;
      height: 20px;
    }

    .engage-svg-badge[data-size='lg'] {
      width: 40px;
      height: 40px;
      border-radius: 12px;
    }
    .engage-svg-badge[data-size='lg'] svg {
      width: 22px;
      height: 22px;
    }

    .engage-svg-badge.is-bare[data-size='xs'] {
      width: 16px;
      height: 16px;
    }
    .engage-svg-badge.is-bare[data-size='xs'] svg {
      width: 16px;
      height: 16px;
    }
    .engage-svg-badge.is-bare[data-size='sm'] {
      width: 18px;
      height: 18px;
    }
    .engage-svg-badge.is-bare[data-size='sm'] svg {
      width: 18px;
      height: 18px;
    }
    .engage-svg-badge.is-bare[data-size='md'] {
      width: 22px;
      height: 22px;
    }
    .engage-svg-badge.is-bare[data-size='md'] svg {
      width: 22px;
      height: 22px;
    }

    /* Mode & tool vibrant duotone color identities */
    .engage-svg-badge[data-kind='HOT_SEAT'] {
      --badge-accent: light-dark(#ea580c, #fb923c);
      --badge-secondary: light-dark(#f59e0b, #fcd34d);
    }
    .engage-svg-badge[data-kind='TWO_TRUTHS'] {
      --badge-accent: light-dark(#7c3aed, #a78bfa);
      --badge-secondary: light-dark(#ec4899, #f472b6);
    }
    .engage-svg-badge[data-kind='QUIZ_ROUND'] {
      --badge-accent: light-dark(#2563eb, #60a5fa);
      --badge-secondary: light-dark(#06b6d4, #22d3ee);
    }
    .engage-svg-badge[data-kind='WORD_CHALLENGE'] {
      --badge-accent: light-dark(#d97706, #fbbf24);
      --badge-secondary: light-dark(#059669, #34d399);
    }
    .engage-svg-badge[data-kind='FINISH_SENTENCE'],
    .engage-svg-badge[data-kind='STORY'] {
      --badge-accent: light-dark(#0d9488, #2dd4bf);
      --badge-secondary: light-dark(#3b82f6, #93c5fd);
    }
    .engage-svg-badge[data-kind='POLL'] {
      --badge-accent: light-dark(#4f46e5, #818cf8);
      --badge-secondary: light-dark(#e11d48, #fb7185);
    }
    .engage-svg-badge[data-kind='MIC'],
    .engage-svg-badge[data-kind='INVITE'] {
      --badge-accent: light-dark(#059669, #34d399);
      --badge-secondary: light-dark(#0284c7, #38bdf8);
    }
    .engage-svg-badge[data-kind='SPARK'],
    .engage-svg-badge[data-kind='SHUFFLE'] {
      --badge-accent: light-dark(#e11d48, #fb7185);
      --badge-secondary: light-dark(#f59e0b, #fbbf24);
    }
    .engage-svg-badge[data-kind='GAMES'] {
      --badge-accent: light-dark(#6d28d9, #a78bfa);
      --badge-secondary: light-dark(#f97316, #fb923c);
    }
    .engage-svg-badge[data-kind='TROPHY'] {
      --badge-accent: light-dark(#d97706, #fbbf24);
      --badge-secondary: light-dark(#2563eb, #60a5fa);
    }
    .engage-svg-badge[data-kind='PACK_CAPITALS'] {
      --badge-accent: light-dark(#2563eb, #60a5fa);
      --badge-secondary: light-dark(#f59e0b, #fbbf24);
    }
    .engage-svg-badge[data-kind='PACK_FLAGS'] {
      --badge-accent: light-dark(#e11d48, #fb7185);
      --badge-secondary: light-dark(#f59e0b, #fcd34d);
    }
    .engage-svg-badge[data-kind='PACK_LANDMARKS'] {
      --badge-accent: light-dark(#059669, #34d399);
      --badge-secondary: light-dark(#0284c7, #38bdf8);
    }
    .engage-svg-badge[data-kind='PACK_ENGLISH'] {
      --badge-accent: light-dark(#0d9488, #2dd4bf);
      --badge-secondary: light-dark(#d97706, #fbbf24);
    }
    .engage-svg-badge[data-kind='PACK_FOOD'] {
      --badge-accent: light-dark(#dc2626, #f87171);
      --badge-secondary: light-dark(#f59e0b, #fbbf24);
    }
    .engage-svg-badge[data-kind='PACK_SCIENCE'] {
      --badge-accent: light-dark(#0891b2, #22d3ee);
      --badge-secondary: light-dark(#7c3aed, #a78bfa);
    }

    /* Category accents */
    .engage-svg-badge[data-kind='all'] {
      --badge-accent: light-dark(#2563eb, #60a5fa);
      --badge-secondary: light-dark(#0d9488, #2dd4bf);
    }
    .engage-svg-badge[data-kind='science'] {
      --badge-accent: light-dark(#0891b2, #22d3ee);
      --badge-secondary: light-dark(#10b981, #34d399);
    }
    .engage-svg-badge[data-kind='geography'] {
      --badge-accent: light-dark(#0284c7, #38bdf8);
      --badge-secondary: light-dark(#16a34a, #4ade80);
    }
    .engage-svg-badge[data-kind='history'] {
      --badge-accent: light-dark(#b45309, #fbbf24);
      --badge-secondary: light-dark(#dc2626, #f87171);
    }
    .engage-svg-badge[data-kind='tech'] {
      --badge-accent: light-dark(#4f46e5, #818cf8);
      --badge-secondary: light-dark(#06b6d4, #22d3ee);
    }
    .engage-svg-badge[data-kind='film_tv'] {
      --badge-accent: light-dark(#db2777, #f472b6);
      --badge-secondary: light-dark(#8b5cf6, #a78bfa);
    }
    .engage-svg-badge[data-kind='music'] {
      --badge-accent: light-dark(#9333ea, #c084fc);
      --badge-secondary: light-dark(#f43f5e, #fb7185);
    }
    .engage-svg-badge[data-kind='books_language'] {
      --badge-accent: light-dark(#0d9488, #2dd4bf);
      --badge-secondary: light-dark(#d97706, #fbbf24);
    }
    .engage-svg-badge[data-kind='sports'] {
      --badge-accent: light-dark(#16a34a, #4ade80);
      --badge-secondary: light-dark(#eab308, #facc15);
    }
    .engage-svg-badge[data-kind='animals'] {
      --badge-accent: light-dark(#ea580c, #fb923c);
      --badge-secondary: light-dark(#65a30d, #a3e635);
    }
    .engage-svg-badge[data-kind='food'] {
      --badge-accent: light-dark(#dc2626, #f87171);
      --badge-secondary: light-dark(#f59e0b, #fbbf24);
    }
    .engage-svg-badge[data-kind='daily_life'] {
      --badge-accent: light-dark(#d97706, #fbbf24);
      --badge-secondary: light-dark(#0284c7, #38bdf8);
    }
    .engage-svg-badge[data-kind='work_study'] {
      --badge-accent: light-dark(#4338ca, #818cf8);
      --badge-secondary: light-dark(#0d9488, #2dd4bf);
    }
    .engage-svg-badge[data-kind='relationships'] {
      --badge-accent: light-dark(#e11d48, #fb7185);
      --badge-secondary: light-dark(#f59e0b, #fbbf24);
    }
    .engage-svg-badge[data-kind='hobbies'] {
      --badge-accent: light-dark(#7c3aed, #a78bfa);
      --badge-secondary: light-dark(#ec4899, #f472b6);
    }
    .engage-svg-badge[data-kind='wellness'] {
      --badge-accent: light-dark(#059669, #34d399);
      --badge-secondary: light-dark(#0d9488, #2dd4bf);
    }

    .icon-fill-soft {
      fill: color-mix(in srgb, var(--badge-accent) 22%, transparent);
    }

    .icon-surface {
      fill: var(--mat-sys-surface, #ffffff);
    }

    .icon-stroke {
      stroke: var(--badge-accent);
    }

    .icon-accent {
      stroke: var(--badge-secondary);
    }

    .icon-accent-stroke {
      stroke: var(--badge-secondary);
    }

    .icon-accent-dot {
      fill: var(--badge-secondary);
    }
  `,
})
export class EngagementIcon {
  readonly kind = input.required<EngagementIconKind | string>();
  readonly size = input<EngagementIconSize>('md');
  readonly bare = input(false);

  readonly resolvedKind = computed(() => this.kind() || 'all');
}
