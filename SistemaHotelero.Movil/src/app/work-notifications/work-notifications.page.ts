import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { StaffOperationsService } from '../core/work/staff-operations.service';

/** Presenta avisos del rol de trabajo sin mezclar los datos personales del huésped. */
@Component({
  selector: 'app-work-notifications',
  imports: [
    RouterLink,
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './work-notifications.page.html',
  styleUrl: './work-notifications.page.scss',
})
export class WorkNotificationsPage {
  readonly work = inject(StaffOperationsService);
}
