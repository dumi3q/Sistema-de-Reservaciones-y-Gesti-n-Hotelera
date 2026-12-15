import { EmailVerificationRequired } from '../../../../ContratosFrontend/verificacion-correo';
import { Router } from '@angular/router';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthCarousel } from '../shared/auth-carousel/auth-carousel';

/** Comprueba que la contraseña y su confirmación coincidan en el formulario de registro. */
export function passwordsMatch(control: AbstractControl) {
  return control.get('password')?.value === control.get('confirm')?.value
    ? null
    : { passwordMismatch: true };
}

/**
 * Valida los datos de registro, incluida la coincidencia de
 * contraseñas. La vista conserva la ruta de reserva al volver al acceso.
 */
@Component({
  selector: 'app-registro',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthCarousel],
  templateUrl: './registro.html',
  styleUrls: ['../login/login.css', '../login/auth-access.css', './registro.css'],
})
export class Registro {
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly reservationContext =
    this.route.snapshot.queryParamMap.has('habitacion') ||
    this.route.snapshot.queryParamMap.get('returnUrl')?.startsWith('/visitar/confirmar-reserva') ===
      true;
  readonly visible = signal(false);
  readonly loading = signal(false);
  readonly message = signal('');
  readonly form = new FormGroup(
    {
      username: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(50)],
      }),
      names: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(100)],
      }),
      surnames: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(100)],
      }),
      email: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.email],
      }),
      password: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.minLength(8)],
      }),
      confirm: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    },
    { validators: passwordsMatch },
  );

  /** Valida el formulario y registra el huésped mediante el servicio de sesión. */
  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.message.set('');
    try {
      const v = this.form.getRawValue();
      await this.auth.register({
        nombres: v.names.trim(),
        apellidos: v.surnames.trim(),
        nombreUsuario: v.username.trim(),
        email: v.email.trim(),
        contrasena: v.password,
      });
      const destination = this.route.snapshot.queryParamMap.get('returnUrl');
      await this.router.navigateByUrl(
        destination?.startsWith('/visitar/') ? destination : '/visitar/mi-perfil',
      );
    } catch (error) {
      if (error instanceof EmailVerificationRequired) {
        this.message.set('Contactá al hotel para revisar el acceso a tu cuenta.');
      } else {
        this.message.set(apiFailure(error).message);
      }
    } finally {
      this.loading.set(false);
      this.form.controls.password.reset();
      this.form.controls.confirm.reset();
    }
  }
}
