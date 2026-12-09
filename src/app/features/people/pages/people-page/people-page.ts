import { NgTemplateOutlet } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { SkeletonLoader } from '../../../../shared/ui/skeleton-loader/skeleton-loader';
import { PeopleFacade } from '../../store/people.facade';
import { PersonRow } from '../../ui/person-row/person-row';

@Component({
  selector: 'app-people-page',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    PersonRow,
    SkeletonLoader,
  ],
  templateUrl: './people-page.html',
  styleUrl: './people-page.scss',
})
export class PeoplePage {
  readonly facade = inject(PeopleFacade);
}
