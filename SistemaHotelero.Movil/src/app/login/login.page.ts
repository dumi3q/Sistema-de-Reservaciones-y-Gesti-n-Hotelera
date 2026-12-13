import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonHeader, IonToolbar, IonTitle, IonContent, IonInput, IonButton, IonNote } from '@ionic/angular';

import { HotelMobileService } from '../core/hotel-mobile.service';
import { MobileSessionService } from '../core/session/mobile-session.service';
import { HotelImageComponent } from '../shared/hotel-image/hotel-image.component';

/** Valida el acceso y el registro de demostración; no envía credenciales y solo abre una sesión local de muestra. */
@Component({
  selector: 'app-login',
  imports: [
    HotelImageComponent,
    FormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonInput,
    IonButton,
    IonNote,
  ],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly session = inject(MobileSessionService);
  private readonly hotel = inject(HotelMobileService);
  private readonly router = inject(Router);
  readonly visible = signal(false);
  readonly register = signal(false);
  readonly submitted = signal(false);
  readonly message = signal('');
  name = '';
  email = '';
  password = '';
  confirm = '';

  /** Cierra cualquier sesión de muestra anterior y vuelve a la exploración pública. */
  guest(): void {
    this.session.logout();
    void this.router.navigateByUrl('/app/home');
  }

  /** Obtiene un error legible para el campo solicitado. */
  error(field: string): string {
    if (!this.submitted()) {
      return '';
    }
    if (field === 'name' && this.register() && this.name.trim().length < 2) {
      return 'Escribe tu nombre completo.';
    }
    if (field === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      return 'Escribe un correo válido, por ejemplo nombre@correo.com.';
    }
    if (field === 'password' && this.password.length < 8) {
      return 'Usa al menos 8 caracteres.';
    }
    if (field === 'confirm' && this.register() && this.confirm !== this.password) {
      return 'Las contraseñas deben coincidir.';
    }
    return '';
  }

  /** Comprueba los campos y muestra la confirmación visual sin transmitir información. */
  submit(): void {
    this.submitted.set(true);
    if (['name', 'email', 'password', 'confirm'].some((field) => this.error(field))) {
      this.message.set('Revisa los campos señalados antes de continuar.');
      return;
    }
    const name = this.register()
      ? this.name.trim()
      : this.hotel.profile().name === 'Invitado'
        ? 'Huésped de prueba'
        : this.hotel.profile().name;
    this.hotel.profile.update((profile) => ({ ...profile, name, email: this.email.trim() }));
    this.session.enter('huesped', name);
    void this.router.navigateByUrl('/app/home');
    this.password = '';
    this.confirm = '';
    this.submitted.set(false);
  }

  /** Cambia de formulario y elimina mensajes y contraseñas del modo anterior. */
  toggle(): void {
    this.register.update((value) => !value);
    this.submitted.set(false);
    this.message.set('');
    this.password = '';
    this.confirm = '';
  }
}
