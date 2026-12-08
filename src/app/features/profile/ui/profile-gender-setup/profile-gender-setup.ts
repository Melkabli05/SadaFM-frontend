import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { IonButton, IonLabel, IonSegment, IonSegmentButton } from '@ionic/angular';
import { isNative } from '../../../../core/native/platform';
import type { ProfileGender } from '../../../../core/auth/auth.models';

@Component({
  selector: 'app-profile-gender-setup',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatIconModule,
    IonButton,
    IonLabel,
    IonSegment,
    IonSegmentButton,
  ],
  templateUrl: './profile-gender-setup.html',
  styleUrl: './profile-gender-setup.scss',
})
export class ProfileGenderSetup {
  readonly useIonicControls = isNative();
  readonly gender = input<ProfileGender | null>(null);
  readonly saving = input(false);
  readonly error = input<string | null>(null);

  readonly genderChange = output<ProfileGender>();
  readonly save = output<void>();

  onGenderChange(value: string | number | undefined): void {
    if (value === 'MALE' || value === 'FEMALE') {
      this.genderChange.emit(value);
    }
  }
}
