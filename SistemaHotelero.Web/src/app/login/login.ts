import { AuthSessionService } from '../core/auth/auth-session.service';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthCarousel } from '../shared/auth-carousel/auth-carousel';

/**
 * Valida el acceso real y permite entrar a la vista pública o al panel de
 * prueba. Usa el enrutador para conservar el recorrido de reserva.
 */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthCarousel],
  templateUrl: './login.html',
  styleUrls: ['./login.css', './auth-access.css'],
})
export class Login {
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly visible = signal(false);
  readonly loading = signal(false);
  readonly message = signal('');
  readonly reservationContext = this.route.snapshot.queryParamMap.has('habitacion');
  readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(150)],
    }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  /** Valida el formulario, inicia sesión en la API y recupera la operación pendiente. */
  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.message.set('');
    try {
      const values = this.form.getRawValue();
      await this.auth.login(values.email.trim(), values.password);
      const destination = this.route.snapshot.queryParamMap.get('returnUrl');
      await this.router.navigateByUrl(
        destination?.startsWith('/visitar/') ||
          (this.auth.staff() && destination?.startsWith('/explorar/'))
          ? destination
          : this.auth.home(),
      );
    } catch (error) {
      this.message.set(apiFailure(error).message);
    } finally {
      this.loading.set(false);
      this.form.controls.password.reset();
    }
  }

  /** Abre la portada para continuar como invitado cuando no hay una operación pendiente. */
  async explore() {
    if (!this.loading()) {
      await this.router.navigateByUrl('/visitar');
    }
  }
}
