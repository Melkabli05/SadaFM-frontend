import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import type { ProfileGender } from '../../../../core/auth/auth.models';

@Component({
  selector: 'app-profile-gender-setup',
  imports: [MatButtonModule, MatButtonToggleModule, MatCardModule, MatIconModule],
  templateUrl: './profile-gender-setup.html',
  styleUrl: './profile-gender-setup.scss',
})
export class ProfileGenderSetup {
  readonly gender = input<ProfileGender | null>(null);
  readonly saving = input(false);
  readonly error = input<string | null>(null);

  readonly genderChange = output<ProfileGender>();
  readonly save = output<void>();

  onGenderChange(value: string): void {
    if (value === 'MALE' || value === 'FEMALE') {
      this.genderChange.emit(value);
    }
  }
}
