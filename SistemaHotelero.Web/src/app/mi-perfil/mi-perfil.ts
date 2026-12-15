import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { apiFailure } from '../../../../ContratosFrontend/api-error';
import { AuthSessionService } from '../core/auth/auth-session.service';

/** Edita el perfil propio a través de la sesión; no acepta id ni permisos desde el formulario. */
@Component({
  selector: 'app-mi-perfil',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './mi-perfil.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/administracion.css',
    './mi-perfil.css',
  ],
})
export class MiPerfil {
  readonly auth = inject(AuthSessionService);
  readonly staff = inject(ActivatedRoute).snapshot.data['staff'] === true;
  readonly message = signal('');
  readonly error = signal('');
  readonly saving = signal(false);
  readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    surnames: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.email, Validators.maxLength(150)],
    }),
    phone: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/^[+\d ().-]{7,30}$/)],
    }),
  });

  /** Carga los datos obtenidos del perfil del servidor al abrir la página. */
  ngOnInit(): void {
    this.reset();
  }

  /** Descarta la edición y recupera la última versión confirmada por la API. */
  reset(): void {
    const profile = this.auth.profile();
    this.form.reset({
      name: profile?.nombres ?? '',
      surnames: profile?.apellidos ?? '',
      email: profile?.emailContacto ?? '',
      phone: profile?.telefono ?? '',
    });
    this.error.set('');
    this.message.set('');
  }

  /** Conserva los campos opcionales que esta vista no edita y guarda solo datos personales. */
  async save(): Promise<void> {
    this.form.markAllAsTouched();
    const profile = this.auth.profile();
    if (this.form.invalid || !profile || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const v = this.form.getRawValue();
      await this.auth.saveProfile({
        nombres: v.name.trim(),
        apellidos: v.surnames.trim(),
        emailContacto: v.email.trim() || null,
        telefono: v.phone.trim() || null,
        nacionalidad: profile.nacionalidad,
        fechaNacimiento: profile.fechaNacimiento,
        tipoDocumentoId: profile.tipoDocumentoId,
        numeroDocumento: profile.numeroDocumento,
        preferencias: profile.preferencias,
      });
      this.reset();
      this.message.set('Perfil actualizado.');
    } catch (error) {
      this.error.set(apiFailure(error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
