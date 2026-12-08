import { NgTemplateOutlet } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { IonSearchbar } from '@ionic/angular';
import { RouterLink } from '@angular/router';
import { isNative } from '../../../../core/native/platform';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { PeopleFacade } from '../../store/people.facade';
import { PersonRow } from '../../ui/person-row/person-row';

@Component({
  selector: 'app-people-page',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatListModule,
    IonSearchbar,
    PersonRow,
    SkeletonLoader,
  ],
  templateUrl: './people-page.html',
  styleUrl: './people-page.scss',
})
export class PeoplePage {
  readonly facade = inject(PeopleFacade);
  readonly useIonicControls = isNative();

  onSearchInput(value: string | null | undefined): void {
    this.facade.setQuery(value ?? '');
  }
}
