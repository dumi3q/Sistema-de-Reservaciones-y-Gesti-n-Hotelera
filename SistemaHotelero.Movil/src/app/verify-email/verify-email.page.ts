import type { OnDestroy } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonHeader, IonToolbar, IonTitle, IonContent, IonInput, IonButton } from '@ionic/angular';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { AuthSessionService } from '../core/auth/auth-session.service';

/** Verifica un correo pendiente con un código de un solo uso; se comunica con AuthSessionService. */
@Component({
  selector: 'app-verify-email',
  imports: [FormsModule, RouterLink, IonHeader, IonToolbar, IonTitle, IonContent, IonInput, IonButton],
  templateUrl: './verify-email.page.html',
  styleUrls: ['./verify-email.page.scss'],
})
export class VerifyEmailPage implements OnDestroy {
  private readonly auth = inject(AuthSessionService);
  private readonly route = inject(ActivatedRoute);
  email = this.route.snapshot.queryParamMap.get('email') ?? '';
  code = '';
  readonly busy = signal(false);
  readonly done = signal(false);
  readonly message = signal('El código vence en 10 minutos. Revisá también el correo no deseado.');
  readonly seconds = signal(0);
  private timer?: ReturnType<typeof setInterval>;
  readonly returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');

  /** Ionic conserva algunas vistas; al volver revisa el destinatario de la nueva navegación. */
  ionViewWillEnter(): void {
    const email = this.route.snapshot.queryParamMap.get('email');
    if (email && email !== this.email) {
      this.email = email;
      this.code = '';
      this.done.set(false);
      this.message.set('El código vence en 10 minutos. Revisá también el correo no deseado.');
    }
  }

  /** Valida el formato antes de consumir uno de los intentos del servidor. */
  async verify(): Promise<void> {
    if (this.busy()) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim()) || !/^\d{6}$/.test(this.code)) {
      this.message.set('Escribí tu correo y el código de seis dígitos.');
      return;
    }
    this.busy.set(true);
    try {
      await this.auth.verifyEmail(this.email.trim(), this.code);
      this.done.set(true);
      this.message.set('Correo verificado. Ya podés iniciar sesión con tu usuario y contraseña.');
    } catch (error) {
      this.message.set(apiFailure(error).message);
    } finally {
      this.code = '';
      this.busy.set(false);
    }
  }

  /** Mantiene la espera visible; el servidor aplica además su propio límite de reenvíos. */
  async resend(): Promise<void> {
    if (this.busy() || this.seconds() > 0) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      this.message.set('Escribí un correo válido.');
      return;
    }
    this.busy.set(true);
    try {
      await this.auth.resendVerification(this.email.trim());
      this.message.set('Si hay una cuenta pendiente, recibirás un nuevo código. Usá el último correo.');
      this.seconds.set(60);
      this.timer = setInterval(() => {
        this.seconds.update((s) => Math.max(0, s - 1));
        if (!this.seconds()) clearInterval(this.timer);
      }, 1000);
    } catch (error) {
      this.message.set(apiFailure(error).message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Libera el contador al abandonar la pantalla. */
  ngOnDestroy(): void {
    clearInterval(this.timer);
  }
}
