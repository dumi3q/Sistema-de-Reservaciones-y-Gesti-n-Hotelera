import { RoomOrderCartService } from '../core/restaurante/room-order-cart.service';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/**
 * Es el marco común de las pantallas públicas y del personal. Observa la ruta de Angular para
 * mostrar el menú correspondiente y aloja la pantalla activa.
 */
@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './layout.html',
  styleUrl: './layout.css',
})
export class Layout {
  readonly auth = inject(AuthSessionService);
  readonly roomCart = inject(RoomOrderCartService);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly menuOpen = signal(false);

  /** Solo ofrece enlaces cuyos permisos coinciden con las rutas y operaciones disponibles de la API actual. */
  readonly links = computed(() => {
    const item = (label: string, path: string) => ({ label, path });
    if (this.publicMode()) {
      const links = [
        item('Inicio', '/visitar'),
        item('Habitaciones', '/visitar/habitaciones'),
        item('Restaurante', '/visitar/restaurante'),
      ];
      if (this.auth.authenticated() && !this.auth.staff())
        links.push(
          item('Mis reservaciones', '/visitar/mis-reservaciones'),
          item('Servicio a la habitación', '/visitar/servicio-habitacion'),
          item('Mi carrito y pedidos', '/visitar/mis-pedidos'),
          item('Mis solicitudes', '/visitar/mis-solicitudes'),
          item('Mi perfil', '/visitar/mi-perfil'),
        );
      if (this.auth.staff()) links.push(item('Mi trabajo', this.auth.home()));
      return links;
    }
    const links = [];
    if (this.auth.can('ESTADIAS.GESTIONAR')) links.push(item('Inicio', '/explorar/inicio'));
    if (this.auth.can('RESERVACIONES.GESTIONAR'))
      links.push(item('Reservaciones', '/explorar/reservaciones'));
    if (this.auth.can('RESERVACIONES.GESTIONAR') && this.auth.can('ESTADIAS.GESTIONAR'))
      links.push(item('Estadías', '/explorar/estadias'));
    if (this.auth.can('CLIENTES.GESTIONAR')) links.push(item('Huéspedes', '/explorar/huespedes'));
    if (this.auth.can('PEDIDOS.GESTIONAR'))
      links.push(
        item('Mesas y restaurante', '/explorar/restaurante'),
        item('Reservas de mesas', '/explorar/restaurante/reservas'),
        item('Servicio a habitación', '/explorar/restaurante/habitaciones'),
        item('Pedidos de restaurante', '/explorar/restaurante/pedidos'),
      );
    if (this.auth.can('SOLICITUDES.ATENDER') || this.auth.can('SOLICITUDES.GESTIONAR'))
      links.push(
        item(
          this.auth.can('SOLICITUDES.GESTIONAR')
            ? 'Solicitudes de servicio'
            : 'Mis solicitudes asignadas',
          '/explorar/solicitudes',
        ),
      );
    if (this.auth.can('HABITACIONES.GESTIONAR'))
      links.push(
        item('Administrar habitaciones', '/explorar/administracion/habitaciones'),
        item('Tarifas y amenidades', '/explorar/administracion/tarifas'),
      );
    // Estas operaciones aún requieren administrador en la API publicada, aunque existan permisos más finos en SQL.
    if (this.auth.administrator())
      links.push(
        item('Caja', '/explorar/caja'),
        item('Facturas', '/explorar/caja/facturas'),
        item('Reportes', '/explorar/reportes'),
        item('Auditoría', '/explorar/administracion/auditoria'),
        item('Usuarios y roles', '/explorar/administracion/accesos'),
        item('Configuración', '/explorar/administracion/configuracion'),
        item('Administrar menú', '/explorar/administracion/menu'),
      );
    links.push(item('Mi perfil', '/explorar/mi-perfil'));
    return links;
  });

  /** Indica si la ruta corresponde a la web pública. */
  readonly publicMode = computed(() => this.url().startsWith('/visitar'));

  /** Mantiene activa la sección de reservas al abrir el selector del personal. */
  readonly roomPickerActive = computed(() => this.url().split('?')[0] === '/explorar/reservar');
  /** Revoca la sesión del servidor y vuelve al acceso desde el marco común. */
  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
