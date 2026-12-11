import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SesionApi } from '../core/api/sesion-api';
import { AuthCarousel } from '../shared/auth-carousel/auth-carousel';

/** Comprueba que la contraseña y su confirmación coincidan en el formulario de registro. */
export function passwordsMatch(control: AbstractControl) {
  return control.get('password')?.value === control.get('confirm')?.value
    ? null
    : { passwordMismatch: true };
}

@Component({
  selector: 'app-registro',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthCarousel],
  templateUrl: './registro.html',
  styleUrls: ['../login/login.css', '../login/auth-access.css', './registro.css'],
})
export class Registro {
  private readonly api = inject(SesionApi);
  private readonly router = inject(Router);
  readonly reservationContext = inject(ActivatedRoute).snapshot.queryParamMap.has('habitacion');
  readonly visible = signal(false);
  readonly loading = signal(false);
  readonly message = signal('');
  readonly form = new FormGroup(
    {
      names: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(100)],
      }),
      surnames: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(100)],
      }),
      username: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(50)],
      }),
      email: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.email, Validators.maxLength(150)],
      }),
      password: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.minLength(8), Validators.maxLength(128)],
      }),
      confirm: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    },
    { validators: passwordsMatch },
  );

  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.message.set('');
    try {
      const { names, surnames, username, email, password } = this.form.getRawValue();
      await this.api.registrar({
        nombres: names.trim(),
        apellidos: surnames.trim(),
        nombreUsuario: username.trim(),
        email: email.trim(),
        contrasena: password,
      });
      await this.router.navigate(['/login'], { queryParamsHandling: 'preserve' });
    } catch (error) {
      this.message.set(error instanceof Error ? error.message : 'No se pudo registrar la cuenta.');
    } finally {
      this.loading.set(false);
    }
  }
}
