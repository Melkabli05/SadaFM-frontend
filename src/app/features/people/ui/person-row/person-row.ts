import { Component, computed, input, output } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatMenuModule } from "@angular/material/menu";
import { RouterLink } from "@angular/router";
import { DiscoveredUserResponse } from "../../../../core/auth/auth.models";
import {
  countryNameFor,
  languageNameFor,
} from "../../../../core/utils/language-codes";
import { avatarChipClassFor } from "../../../../shared/utils/avatar-chip.utils";
import { FollowButton } from "../../../../shared/ui/follow-button/follow-button";
import { MatchReasons } from "../../../../shared/ui/match-reasons/match-reasons";
import { UserAvatar } from "../../../../shared/ui/user-avatar/user-avatar";
import { UserListItem } from "../../../../shared/ui/user-list-item/user-list-item";

@Component({
  selector: "app-person-row",
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    RouterLink,
    UserAvatar,
    FollowButton,
    MatchReasons,
    UserListItem,
  ],
  host: {
    role: "listitem",
    "[attr.data-layout]": "layout()",
  },
  templateUrl: "./person-row.html",
  styleUrl: "./person-row.scss",
})
export class PersonRow {
  readonly person = input.required<DiscoveredUserResponse>();
  readonly layout = input<"card" | "row">("card");
  readonly busy = input(false);
  readonly showMessage = input(false);
  readonly chatInfo = computed(() => {
    const { id, displayName, avatarUrl, nativeLanguage } = this.person();
    return { chatRecipient: { id, displayName, avatarUrl, nativeLanguage } };
  });
  readonly followToggle = output<DiscoveredUserResponse>();
  readonly blockUser = output<DiscoveredUserResponse>();
  readonly openProfile = output<DiscoveredUserResponse>();

  private readonly partnerLanguages = computed(() => {
    const person = this.person();
    const reasons = person.matchExplanation?.reasons ?? [];
    const spoken = reasons.find(
      (reason) => reason.code === "NATIVE_TARGET_MATCH",
    )?.values ?? [person.nativeLanguage];
    const learning =
      reasons.find((reason) => reason.code === "TARGET_NATIVE_MATCH")?.values ??
      [];
    return {
      spoken: this.languageGroup(spoken),
      learning: this.languageGroup(learning),
    };
  });

  readonly initial = computed(() => {
    const p = this.person();
    return (p.displayName.trim()[0] ?? p.username[0] ?? "U").toUpperCase();
  });
  readonly chipClass = computed(() => avatarChipClassFor(this.person().id));
  readonly country = computed(() => {
    const countryCode = this.person().countryCode;
    return countryCode ? countryNameFor(countryCode) : null;
  });
  readonly languages = this.partnerLanguages;
  /** Compact spoken-language summary for the segmented search row. */
  readonly languageSummary = computed(() => {
    const spoken = this.partnerLanguages().spoken;
    const names = [...spoken.visible, ...spoken.more];
    return names.length ? names.join(", ") : null;
  });

  private languageGroup(codes: readonly string[]): {
    visible: readonly string[];
    more: readonly string[];
  } {
    const names = [...new Set(codes)].map(languageNameFor);
    return { visible: names.slice(0, 2), more: names.slice(2) };
  }
}
