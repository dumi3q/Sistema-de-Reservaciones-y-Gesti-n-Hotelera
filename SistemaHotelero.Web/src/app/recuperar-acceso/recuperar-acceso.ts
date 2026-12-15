import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { AuthSessionService } from '../core/auth/auth-session.service';

/** Solicita y utiliza el código de recuperación, sin almacenar las contraseñas. */
@Component({
  selector: 'app-recuperar-acceso',
  imports: [FormsModule, RouterLink],
  templateUrl: './recuperar-acceso.html',
  styleUrls: ['../login/login.css', '../login/auth-access.css'],
})
export class RecuperarAcceso {
  private readonly auth = inject(AuthSessionService);
  readonly sent = signal(false);
  readonly done = signal(false);
  readonly busy = signal(false);
  readonly message = signal('');
  email = '';
  code = '';
  password = '';
  confirm = '';

  /** Valida el correo antes de solicitar un código al servicio de autenticación. */
  async request(): Promise<void> {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      this.message.set('Escribe un correo válido.');
      return;
    }
    this.busy.set(true);
    try {
      await this.auth.recover(this.email.trim());
      this.sent.set(true);
      this.message.set('Si existe una cuenta activa recibirás un código por correo.');
    } catch (error) {
      this.message.set(apiFailure(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Envía el código y limpia los campos sensibles al terminar. */
  async reset(): Promise<void> {
    if (!this.code.trim() || this.password.length < 10 || this.password !== this.confirm) {
      this.message.set('Indica el código y dos contraseñas iguales de al menos 10 caracteres.');
      return;
    }
    this.busy.set(true);
    try {
      await this.auth.resetPassword(this.email.trim(), this.code.trim(), this.password);
      this.done.set(true);
      this.message.set('Contraseña actualizada. Ya puedes iniciar sesión.');
    } catch (error) {
      this.message.set(apiFailure(error).message);
    } finally {
      this.busy.set(false);
      this.password = '';
      this.confirm = '';
    }
  }
}
