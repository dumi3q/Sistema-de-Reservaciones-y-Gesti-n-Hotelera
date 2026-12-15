import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonInput,
  IonTextarea,
  IonSelect,
  IonSelectOption,
  IonButton,
  IonList,
  IonItem,
  IonLabel,
  IonBadge,
  AlertController,
} from '@ionic/angular';

import { AuthSessionService } from '../core/auth/auth-session.service';
import { HotelMobileService } from '../core/hotel-mobile.service';
import { NotificacionesService } from '../core/notificaciones/notificaciones.service';
import { MobileSessionService } from '../core/session/mobile-session.service';

import { AccountProfileComponent } from './account-profile/account-profile.component';

/** Edita el perfil de muestra y comunica los datos de contacto al servicio compartido. */
@Component({
  selector: 'app-profile',
  imports: [
    AccountProfileComponent,
    FormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonInput,
    IonTextarea,
    IonSelect,
    IonSelectOption,
    IonButton,
    IonList,
    IonItem,
    IonLabel,
    IonBadge,
  ],
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
})
export class ProfilePage {
  readonly auth = inject(AuthSessionService);
  readonly session = inject(MobileSessionService);
  readonly notices = inject(NotificacionesService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  readonly demo = inject(HotelMobileService);
  readonly message = signal('');
  readonly submitted = signal(false);
  draft = { ...this.demo.profile() };

  /** Confirma el cierre de la demo y limpia el perfil y los consumos locales del huésped. */
  async logout(): Promise<void> {
    const alert = await this.alerts.create({
      header: '¿Cerrar sesión?',
      message: 'Para volver a tus datos tendrás que iniciar sesión de nuevo.',
      buttons: [
        { text: 'Volver', role: 'cancel' },
        {
          text: 'Cerrar sesión',
          handler: () => {
            this.session.logout();
            void this.router.navigateByUrl('/login');
          },
        },
      ],
    });
    await alert.present();
  }

  /** Abre el estado de sesión vencida sin usar temporizadores ni tokens. */
  expire(): void {
    this.session.expire();
    void this.router.navigateByUrl('/session-expired');
  }

  /** Da un mensaje por campo sin impedir guardar los datos opcionales vacíos. */
  error(field: string): string {
    if (!this.submitted()) {
      return '';
    }
    if (field === 'name' && this.draft.name.trim().length < 2) {
      return 'Escribe un nombre de al menos dos caracteres.';
    }
    if (field === 'email' && this.draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.draft.email.trim())) {
      return 'Escribe un correo electrónico válido.';
    }
    if (field === 'phone' && this.draft.phone && !/^[+\d\s()-]{7,30}$/.test(this.draft.phone.trim())) {
      return 'Usa un número de contacto válido, con su código de país si corresponde.';
    }
    if (
      field === 'birthDate' &&
      this.draft.birthDate &&
      (this.draft.birthDate > this.demo.today() || !Number.isFinite(Date.parse(this.draft.birthDate)))
    ) {
      return 'La fecha de nacimiento no puede estar en el futuro.';
    }
    return '';
  }

  /** Valida el formulario y conserva el perfil solo en la memoria de la demostración. */
  save(): void {
    this.submitted.set(true);
    if (['name', 'email', 'phone', 'birthDate'].some((field) => this.error(field))) {
      this.message.set('Revisa los campos señalados.');
      return;
    }
    this.demo.profile.set({
      ...this.draft,
      name: this.draft.name.trim(),
      email: this.draft.email.trim(),
      phone: this.draft.phone.trim(),
      document: this.draft.document.trim(),
      nationality: this.draft.nationality.trim(),
      preferences: this.draft.preferences.trim(),
    });
    if (this.session.active() && this.session.role() === 'huesped') {
      this.session.name.set(this.demo.profile().name);
    }
    this.submitted.set(false);
    this.message.set('Perfil de prueba guardado en esta sesión.');
  }

  /** Descarta los cambios del formulario y recupera la última copia guardada. */
  discard(): void {
    this.draft = { ...this.demo.profile() };
    this.submitted.set(false);
    this.message.set('Se recuperaron los datos guardados.');
  }
}
