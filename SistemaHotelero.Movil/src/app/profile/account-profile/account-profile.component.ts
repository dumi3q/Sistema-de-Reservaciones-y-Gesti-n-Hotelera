import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonInput, IonTextarea } from '@ionic/angular';

import { apiFailure } from '../../../../../ContratosFrontend/api-error';
import { AuthSessionService } from '../../core/auth/auth-session.service';

/** Edita el perfil propio con AuthSessionService; los permisos y el documento se conservan en el servidor. */
@Component({
  selector: 'app-account-profile',
  imports: [FormsModule, IonButton, IonInput, IonTextarea],
  templateUrl: './account-profile.component.html',
  styleUrl: './account-profile.component.scss',
})
export class AccountProfileComponent {
  readonly auth = inject(AuthSessionService);
  readonly saving = signal(false);
  readonly message = signal('');
  readonly profile = this.auth.profile()!;
  draft = {
    nombres: this.profile.nombres,
    apellidos: this.profile.apellidos,
    emailContacto: this.profile.emailContacto ?? '',
    telefono: this.profile.telefono ?? '',
    nacionalidad: this.profile.nacionalidad ?? '',
    fechaNacimiento: this.profile.fechaNacimiento?.slice(0, 10) ?? '',
    preferencias: this.profile.preferencias ?? '',
  };

  /** Guarda campos personales y mantiene las referencias que esta pantalla no modifica. */
  async save(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.message.set('');
    try {
      await this.auth.saveProfile({
        ...this.draft,
        emailContacto: this.draft.emailContacto.trim() || null,
        fechaNacimiento: this.draft.fechaNacimiento || null,
        tipoDocumentoId: this.profile.tipoDocumentoId,
        numeroDocumento: this.profile.numeroDocumento,
      });
      this.message.set('Tus datos se guardaron correctamente.');
    } catch (error) {
      this.message.set(apiFailure(error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
