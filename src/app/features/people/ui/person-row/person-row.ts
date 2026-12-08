import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { NativeActionMenuTrigger } from '../../../../core/native/native-action-menu-trigger';
import type { NativeActionMenuGroup } from '../../../../core/native/native-action-menu';
import { DiscoveredUserResponse } from '../../../../core/auth/auth.models';
import { languageNameFor } from '../../../../core/utils/language-codes';
import { avatarChipClassFor } from '../../../../shared/utils/avatar-chip.utils';

@Component({
  selector: 'app-person-row',
  imports: [MatButtonModule, MatIconModule, MatListModule, MatMenuModule, NativeActionMenuTrigger],
  host: {
    class: 'person',
  },
  templateUrl: './person-row.html',
  styleUrl: './person-row.scss',
})
export class PersonRow {
  readonly person = input.required<DiscoveredUserResponse>();
  readonly busy = input(false);
  readonly followToggle = output<DiscoveredUserResponse>();
  readonly blockUser = output<DiscoveredUserResponse>();
  readonly openProfile = output<DiscoveredUserResponse>();

  readonly initial = computed(() => {
    const p = this.person();
    return (p.displayName.trim()[0] ?? p.username[0] ?? 'U').toUpperCase();
  });
  readonly chipClass = computed(() => avatarChipClassFor(this.person().id));
  readonly languages = computed(() => `Speaks ${languageNameFor(this.person().nativeLanguage)}`);

  readonly nativeMenuGroups = computed<readonly NativeActionMenuGroup[]>(() => [
    {
      items: [
        { id: 'profile', label: 'View profile', icon: 'person' },
        {
          id: 'block',
          label: `Block @${this.person().username}`,
          icon: 'block',
          destructive: true,
        },
      ],
    },
  ]);

  onNativeMenuSelect(id: string): void {
    const person = this.person();
    if (id === 'profile') this.openProfile.emit(person);
    if (id === 'block') this.blockUser.emit(person);
  }
}
