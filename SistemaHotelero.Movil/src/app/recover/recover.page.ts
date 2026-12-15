import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonBackButton,
  IonContent,
  IonInput,
  IonButton,
} from '@ionic/angular';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { AuthSessionService } from '../core/auth/auth-session.service';

/** Gestiona la recuperación con AuthSessionService sin conservar códigos ni contraseñas. */
@Component({
  selector: 'app-recover',
  imports: [
    FormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonContent,
    IonInput,
    IonButton,
  ],
  templateUrl: './recover.page.html',
  styleUrl: './recover.page.scss',
})
export class RecoverPage {
  private readonly auth = inject(AuthSessionService);
  readonly loading = signal(false);
  code = '';
  readonly step = signal<'email' | 'sent' | 'reset' | 'done'>('email');
  readonly message = signal('');
  readonly visible = signal(false);
  email = '';
  password = '';
  confirm = '';

  /** Solicita a la API el código de recuperación para el correo indicado. */
  async request(): Promise<void> {
    if (this.loading()) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      this.message.set('Escribe un correo electrónico válido.');
      return;
    }
    this.message.set('');
    this.loading.set(true);
    try {
      await this.auth.recover(this.email.trim());
      this.step.set('sent');
    } catch (error) {
      this.message.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  /** Valida el código y la nueva contraseña antes de enviarlos a la API. */
  async reset(): Promise<void> {
    if (this.loading()) return;
    if (!this.code.trim() || this.password.length < 10 || this.password !== this.confirm) {
      this.message.set('Escribe el código recibido y usa al menos 10 caracteres; las contraseñas deben coincidir.');
      return;
    }
    this.loading.set(true);
    try {
      await this.auth.resetPassword(this.email.trim(), this.code.trim(), this.password);
      this.code = '';
      this.message.set('');
      this.step.set('done');
    } catch (error) {
      this.message.set(apiFailure(error).message);
    } finally {
      this.password = '';
      this.confirm = '';
      this.loading.set(false);
    }
  }
}
