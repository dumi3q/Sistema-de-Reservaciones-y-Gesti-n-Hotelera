import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonHeader, IonToolbar, IonTitle, IonContent, IonInput, IonButton, IonNote } from '@ionic/angular';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { EmailVerificationRequired } from '../../../../ContratosFrontend/verificacion-correo';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { MobileSessionService } from '../core/session/mobile-session.service';
import { HotelImageComponent } from '../shared/hotel-image/hotel-image.component';

/** Envía el acceso o registro a AuthSessionService y abre el recorrido autorizado por la API. */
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
  private readonly auth = inject(AuthSessionService);
  readonly loading = signal(false);
  surname = '';
  username = '';
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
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
    if (field === 'email' && this.register() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      return 'Escribe un correo válido, por ejemplo nombre@correo.com.';
    }
    if (field === 'surname' && this.register() && !this.surname.trim()) return 'Escribe tus apellidos.';
    if (field === 'username' && !this.username.trim()) return 'Escribe tu usuario o correo.';
    if (field === 'password' && this.password.length < (this.register() ? 8 : 1)) {
      return 'Usa al menos 8 caracteres.';
    }
    if (field === 'confirm' && this.register() && this.confirm !== this.password) {
      return 'Las contraseñas deben coincidir.';
    }
    return '';
  }

  /** Valida el formulario, espera la API y elimina las contraseñas después del intento. */
  async submit(): Promise<void> {
    if (this.loading()) return;
    this.submitted.set(true);
    if (['name', 'surname', 'username', 'email', 'password', 'confirm'].some((field) => this.error(field))) {
      this.message.set('Revisa los campos señalados antes de continuar.');
      return;
    }
    this.loading.set(true);
    this.message.set('');
    try {
      if (this.register()) {
        await this.auth.register({
          nombres: this.name.trim(),
          apellidos: this.surname.trim(),
          nombreUsuario: this.username.trim(),
          email: this.email.trim(),
          contrasena: this.password,
        });
      } else {
        await this.auth.login(this.username.trim(), this.password);
      }
      this.session.useAccount();
      const destination = this.route.snapshot.queryParamMap.get('returnUrl');
      const guestDestination =
        destination === '/app/rooms' ||
        destination?.startsWith('/app/rooms?') ||
        /^\/app\/(?:notifications|requests|cart|orders\/\d+|bookings(?:\/\d+)?|invoices\/\d+|payments(?:\?[^#]*)?)$/.test(
          destination ?? '',
        );
      await this.router.navigateByUrl(
        (!this.session.staff() && guestDestination) ||
          (this.session.staff() && destination === '/app/work-notifications')
          ? destination!
          : this.session.home(),
      );
    } catch (error) {
      if (error instanceof EmailVerificationRequired) {
        this.message.set('Contactá al hotel para revisar el acceso a tu cuenta.');
      } else {
        this.message.set(apiFailure(error).message);
      }
    } finally {
      this.password = '';
      this.confirm = '';
      this.loading.set(false);
    }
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
