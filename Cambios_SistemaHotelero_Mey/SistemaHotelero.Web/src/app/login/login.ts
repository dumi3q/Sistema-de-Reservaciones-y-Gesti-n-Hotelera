import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SesionApi } from '../core/api/sesion-api';
import { AuthCarousel } from '../shared/auth-carousel/auth-carousel';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthCarousel],
  templateUrl: './login.html',
  styleUrls: ['./login.css', './auth-access.css'],
})
export class Login {
  private readonly api = inject(SesionApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly visible = signal(false);
  readonly loading = signal(false);
  readonly message = signal('');
  readonly reservationContext = this.route.snapshot.queryParamMap.has('habitacion');
  readonly form = new FormGroup({
    username: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50)],
    }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.message.set('');
    try {
      const { username, password } = this.form.getRawValue();
      const sesion = await this.api.login(username.trim(), password);
      if (sesion.esAdministrador) {
        await this.router.navigateByUrl('/explorar/caja');
      } else if (this.reservationContext) {
        await this.router.navigate(['/visitar/confirmar-reserva'], {
          queryParamsHandling: 'preserve',
        });
      } else {
        await this.router.navigateByUrl('/visitar');
      }
    } catch (error) {
      this.message.set(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Abre la portada para continuar como invitado cuando no hay una operación pendiente. */
  async explore() {
    if (!this.loading()) {
      await this.router.navigateByUrl('/visitar');
    }
  }
}
