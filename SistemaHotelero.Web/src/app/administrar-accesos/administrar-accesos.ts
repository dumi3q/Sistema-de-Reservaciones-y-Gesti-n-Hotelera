import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import type {
  AdminUser,
  AdminRole,
  AdminPermission,
  AdminPerson,
} from '../../../../ContratosFrontend/administracion.models';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { AdministracionApiService } from '../core/administracion/administracion-api.service';
import { AdminOperationStateService } from '../core/administracion/admin-operation-state.service';
import { AdminNav } from '../shared/admin-nav/admin-nav';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Administra cuentas y roles reales. Los permisos se guardan de forma explícita después de revisar su lista completa. */
@Component({
  selector: 'app-administrar-accesos',
  imports: [ReactiveFormsModule, AdminNav, Skeleton],
  providers: [AdminOperationStateService],
  templateUrl: './administrar-accesos.html',
  styleUrls: [
    '../shared/explorer.css',
    '../shared/recepcion.css',
    '../shared/operacion.css',
    '../shared/administracion.css',
    '../shared/inventario-admin.css',
  ],
})
export class AdministrarAccesos {
  readonly state = inject(AdminOperationStateService);
  private readonly api = inject(AdministracionApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly tab = signal('Usuarios');
  readonly page = signal(1);
  readonly total = signal(0);
  readonly query = signal('');
  readonly activeOnly = signal(false);
  readonly users = signal<AdminUser[]>([]);
  readonly roles = signal<AdminRole[]>([]);
  readonly permissions = signal<AdminPermission[]>([]);
  readonly assigned = signal<number[]>([]);
  readonly userId = signal<number | null>(null);
  readonly roleId = signal<number | null>(null);
  readonly editing = signal(false);
  readonly personMode = signal('new');
  readonly personQuery = signal('');
  readonly personPage = signal(1);
  readonly personTotal = signal(0);
  readonly people = signal<AdminPerson[]>([]);
  readonly permissionQuery = signal('');
  readonly userRoles = signal<number[]>([]);
  readonly locked = computed(
    () =>
      this.roles()
        .find((r) => r.id === this.roleId())
        ?.nombre.toUpperCase() === 'ADMINISTRADOR',
  );
  readonly visibleRoles = computed(() =>
    this.roles().filter((r) =>
      r.nombre.toLocaleLowerCase().includes(this.query().trim().toLocaleLowerCase()),
    ),
  );
  readonly visiblePermissions = computed(() =>
    this.permissions().filter((p) =>
      (p.codigo + ' ' + p.descripcion)
        .toLocaleLowerCase()
        .includes(this.permissionQuery().trim().toLocaleLowerCase()),
    ),
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / 20)));
  readonly form = this.fb.group({
    nombreUsuario: ['', [Validators.required, Validators.maxLength(50)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    contrasena: [''],
    nombres: [''],
    apellidos: [''],
    telefono: [''],
    personaId: [0],
  });
  readonly role = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(50)]],
    descripcion: ['', Validators.maxLength(200)],
    activo: [true],
  });

  constructor() {
    effect(() => {
      this.state.identity();
      untracked(() => {
        this.users.set([]);
        this.roles.set([]);
        this.permissions.set([]);
        this.people.set([]);
        this.assigned.set([]);
        this.userRoles.set([]);
        this.userId.set(null);
        this.roleId.set(null);
        this.editing.set(false);
        this.form.reset();
        this.role.reset();
        void this.load();
      });
    });
  }
  /** Busca y pagina en SQL; el refresco también trae el estado real de roles y permisos. */
  async load(): Promise<void> {
    await this.state.read(
      () =>
        Promise.all([
          this.api.users(this.page(), this.query().trim(), this.activeOnly()),
          this.api.roles(),
          this.roleId() ? this.api.permissions(this.roleId()!) : Promise.resolve([]),
          this.api.people(this.personQuery().trim(), this.personPage()),
        ]),
      ([users, roles, permissions, people]) => {
        this.users.set(users.usuarios);
        this.total.set(users.total);
        this.roles.set(roles);
        const currentUser = users.usuarios.find((user) => user.id === this.userId());
        if (currentUser) {
          this.form.patchValue({
            nombreUsuario: currentUser.nombreUsuario,
            email: currentUser.email,
          });
          this.userRoles.set(currentUser.roles.map((role) => role.id));
        } else if (this.userId() && this.tab() === 'Usuarios') {
          this.editing.set(false);
          this.userId.set(null);
          this.userRoles.set([]);
          this.form.reset();
        }
        const currentRole = roles.find((role) => role.id === this.roleId());
        if (currentRole)
          this.role.reset({
            nombre: currentRole.nombre,
            descripcion: currentRole.descripcion ?? '',
            activo: currentRole.activo,
          });
        this.permissions.set(permissions);
        this.assigned.set(permissions.filter((p) => p.asignado).map((p) => p.id));
        this.people.set(people.personas);
        this.personTotal.set(people.total);
      },
      () => {
        this.users.set([]);
        this.roles.set([]);
        this.permissions.set([]);
        this.people.set([]);
      },
    );
  }
  /** Cambia de directorio conservando el tamaño del panel. */
  switchTab(tab: string): void {
    if (this.state.busy()) return;
    this.tab.set(tab);
    this.query.set('');
    this.editing.set(false);
    this.page.set(1);
    void this.load();
  }
  /** Edita la cuenta sin cargar ni simular una contraseña existente. */
  editUser(user?: AdminUser): void {
    if (this.state.busy()) return;
    this.userId.set(user?.id ?? null);
    this.userRoles.set(user?.roles.map((r) => r.id) ?? []);
    this.form.reset({
      nombreUsuario: user?.nombreUsuario ?? '',
      email: user?.email ?? '',
      contrasena: '',
      nombres: '',
      apellidos: '',
      telefono: '',
      personaId: 0,
    });
    this.personMode.set('new');
    this.editing.set(true);
  }
  /** Selecciona un rol y carga sus asignaciones antes de habilitar el guardado de permisos. */
  async editRole(role?: AdminRole): Promise<void> {
    if (this.state.busy()) return;
    this.roleId.set(role?.id ?? null);
    this.role.reset({
      nombre: role?.nombre ?? '',
      descripcion: role?.descripcion ?? '',
      activo: role?.activo ?? true,
    });
    this.permissions.set([]);
    this.assigned.set([]);
    this.permissionQuery.set('');
    this.editing.set(true);
    await this.load();
  }
  /** Modifica listas por identificadores del catálogo, no por nombres de rol o permiso escritos a mano. */
  toggle(kind: 'role' | 'permission', id: number, checked: boolean): void {
    const target = kind === 'role' ? this.userRoles : this.assigned;
    target.update((ids) =>
      checked ? [...new Set([...ids, id])] : ids.filter((item) => item !== id),
    );
  }
  /** Valida el alta de una persona nueva o el vínculo con una persona existente antes de crear su cuenta. */
  async saveUser(): Promise<void> {
    if (!this.canWrite()) return;
    const data = this.form.getRawValue(),
      id = this.userId();
    const selected = this.userRoles();
    if (
      this.form.invalid ||
      !data.nombreUsuario.trim() ||
      !selected.length ||
      selected.some((id) => !this.roles().some((r) => r.id === id))
    ) {
      this.state.error.set('Revisá nombre de usuario, correo y al menos un rol válido.');
      return;
    }
    if (
      !id &&
      (data.contrasena.length < 12 ||
        data.contrasena.length > 128 ||
        (this.personMode() === 'new'
          ? !data.nombres.trim() ||
            data.nombres.length > 100 ||
            !data.apellidos.trim() ||
            data.apellidos.length > 100 ||
            data.telefono.length > 30
          : !this.people().some((p) => p.id === data.personaId)))
    ) {
      this.state.error.set('Completá la persona y una contraseña inicial de 12 a 128 caracteres.');
      return;
    }
    const request = {
      nombreUsuario: data.nombreUsuario.trim(),
      email: data.email.trim(),
      rolIds: [...selected],
    };
    try {
      const result = id
        ? await this.state.write(() => this.api.editUser(id, request), 'Usuario actualizado.')
        : await this.state.write(
            () =>
              this.api.createUser({
                ...request,
                contrasena: data.contrasena,
                ...(this.personMode() === 'new'
                  ? {
                      nuevaPersona: {
                        nombres: data.nombres.trim(),
                        apellidos: data.apellidos.trim(),
                        telefono: data.telefono.trim() || null,
                      },
                    }
                  : { personaId: data.personaId }),
              }),
            'Cuenta creada. Compartí las credenciales por un medio privado.',
          );
      if (result) {
        if (!id && result.value && typeof result.value === 'object' && 'id' in result.value)
          this.userId.set(Number(result.value.id));
        if (id === this.state.identity()) {
          await this.auth.logout();
          await this.router.navigateByUrl('/login');
          return;
        }
        await this.load();
      }
    } finally {
      this.form.controls.contrasena.setValue('');
    }
  }
  /** Cambia el estado por separado; nunca permite desactivar la propia cuenta desde este editor. */
  async toggleUser(user: AdminUser): Promise<void> {
    if (
      !this.canWrite() ||
      user.id === this.state.identity() ||
      !window.confirm(
        user.activo
          ? '¿Desactivar esta cuenta y revocar su renovación de sesión?'
          : '¿Reactivar esta cuenta?',
      )
    )
      return;
    if (
      await this.state.write(
        () => this.api.userActive(user.id, !user.activo),
        'Estado de cuenta actualizado.',
      )
    )
      await this.load();
  }
  /** Guarda datos y estado del rol en una operación. Administrador es un rol protegido. */
  async saveRole(): Promise<void> {
    if (!this.canWrite() || this.locked()) return;
    const data = this.role.getRawValue();
    if (this.role.invalid || !data.nombre.trim()) {
      this.state.error.set('Revisá el nombre del rol.');
      return;
    }
    const result = await this.state.write(
      () =>
        this.api.saveRole(
          { ...data, nombre: data.nombre.trim(), descripcion: data.descripcion.trim() || null },
          this.roleId() ?? undefined,
        ),
      'Rol guardado. Revisá sus permisos antes de asignarlo al personal.',
    );
    if (result) {
      this.roleId.set(result.value.id);
      await this.load();
    }
  }
  /** Envía la lista completa de permisos después de confirmar su impacto sobre usuarios del rol. */
  async savePermissions(): Promise<void> {
    if (
      !this.canWrite() ||
      !this.roleId() ||
      this.locked() ||
      !window.confirm('¿Aplicar estos permisos a todos los usuarios de este rol?')
    )
      return;
    if (
      await this.state.write(
        () => this.api.savePermissions(this.roleId()!, this.assigned()),
        'Permisos actualizados.',
      )
    )
      await this.load();
  }
  /** Nombres reales asignados a una cuenta para el listado. */
  roleNames(user: AdminUser): string {
    return user.roles.map((r) => r.nombre + (r.activo ? '' : ' (inactivo)')).join(', ');
  }
  /** Evita validar o limpiar mensajes durante una operación ya iniciada o pendiente de recarga. */
  private canWrite(): boolean {
    return (
      this.state.allowed() &&
      this.state.ready() &&
      !this.state.busy() &&
      !this.state.loading() &&
      !this.state.uncertain()
    );
  }
}
