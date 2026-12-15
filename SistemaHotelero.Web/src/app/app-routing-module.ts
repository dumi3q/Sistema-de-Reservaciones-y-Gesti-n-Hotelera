import { guestAreaGuard, permissionGuard, sessionGuard, staffGuard } from './core/auth/auth.guards';
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
// Separa la navegaciÃ³n del huÃ©sped de la del personal y carga cada pantalla al abrirla.
const routes: Routes = [
  { path: 'verificar-correo', redirectTo: 'login', pathMatch: 'full' },
  { path: 'recuperar-acceso', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', loadComponent: () => import('./login/login').then((module) => module.Login) },
  {
    path: 'registro',
    loadComponent: () => import('./registro/registro').then((module) => module.Registro),
  },
  {
    path: 'visitar',
    canActivateChild: [guestAreaGuard],
    loadComponent: () => import('./layout/layout').then((module) => module.Layout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./inicio/inicio').then((module) => module.Inicio),
      },
      {
        path: 'habitaciones',
        loadComponent: () => import('./reservar/reservar').then((module) => module.Reservar),
      },
      {
        path: 'confirmar-reserva',
        canActivate: [sessionGuard],
        loadComponent: () =>
          import('./confirmar-reserva/confirmar-reserva').then((module) => module.ConfirmarReserva),
      },
      {
        path: 'pago-reserva',
        canActivate: [sessionGuard],
        loadComponent: () =>
          import('./pago-reserva/pago-reserva').then((module) => module.PagoReserva),
      },
      {
        path: 'mis-facturas/:id',
        canActivate: [sessionGuard],
        loadComponent: () => import('./facturas/facturas').then((module) => module.Facturas),
      },
      {
        path: 'mis-facturas',
        canActivate: [sessionGuard],
        loadComponent: () => import('./facturas/facturas').then((module) => module.Facturas),
      },
      {
        path: 'mi-perfil',
        canActivate: [sessionGuard],
        loadComponent: () => import('./mi-perfil/mi-perfil').then((module) => module.MiPerfil),
      },
      {
        path: 'mis-solicitudes',
        canActivate: [sessionGuard],
        loadComponent: () =>
          import('./solicitudes/solicitudes').then((module) => module.Solicitudes),
      },
      {
        path: 'mis-pedidos',
        canActivate: [sessionGuard],
        loadComponent: () =>
          import('./pedidos-habitacion/pedidos-habitacion').then(
            (module) => module.PedidosHabitacion,
          ),
      },
      {
        path: 'mis-reservaciones',
        canActivate: [sessionGuard],
        loadComponent: () =>
          import('./mis-reservaciones/mis-reservaciones').then((module) => module.MisReservaciones),
      },
      {
        path: 'reservar-mesa',
        loadComponent: () =>
          import('./reservas-mesa/reservas-mesa').then((module) => module.ReservasMesa),
      },
      {
        path: 'servicio-habitacion',
        data: { roomService: true },
        loadComponent: () => import('./menu/menu').then((module) => module.Menu),
      },
      {
        path: 'restaurante',
        loadComponent: () => import('./menu/menu').then((module) => module.Menu),
      },
    ],
  },
  {
    // Rutas del personal, autorizadas tambiÃ©n en cada endpoint del servidor.
    path: 'explorar',
    canActivate: [staffGuard],
    loadComponent: () => import('./layout/layout').then((module) => module.Layout),
    children: [
      {
        path: 'inicio',
        canActivate: [permissionGuard],
        data: { permissions: ['ESTADIAS.GESTIONAR'] },
        loadComponent: () => import('./dashboard/dashboard').then((module) => module.Dashboard),
      },
      {
        path: 'reservaciones/nueva',
        canActivate: [permissionGuard],
        data: { permissions: ['Reservaciones.Gestionar', 'Clientes.Gestionar'] },
        loadComponent: () =>
          import('./editar-reserva/editar-reserva').then((module) => module.EditarReserva),
      },
      {
        path: 'reservaciones/editar/:id',
        canActivate: [permissionGuard],
        data: { permissions: ['Reservaciones.Gestionar', 'Clientes.Gestionar'] },
        loadComponent: () =>
          import('./editar-reserva/editar-reserva').then((module) => module.EditarReserva),
      },
      {
        path: 'reservaciones',
        canActivate: [permissionGuard],
        data: { permissions: ['Reservaciones.Gestionar'] },
        loadComponent: () =>
          import('./reservaciones/reservaciones').then((module) => module.Reservaciones),
      },
      {
        path: 'mi-perfil',
        data: { staff: true },
        loadComponent: () => import('./mi-perfil/mi-perfil').then((module) => module.MiPerfil),
      },
      {
        path: 'reportes',
        canActivate: [permissionGuard],
        data: { permissions: ['REPORTES.VER'] },
        loadComponent: () => import('./reportes/reportes').then((module) => module.Reportes),
      },
      {
        path: 'solicitudes',
        data: { staff: true },
        loadComponent: () =>
          import('./solicitudes/solicitudes').then((module) => module.Solicitudes),
      },
      {
        path: 'estadias',
        canActivate: [permissionGuard],
        data: { permissions: ['Reservaciones.Gestionar', 'Estadias.Gestionar'] },
        loadComponent: () => import('./estadias/estadias').then((module) => module.Estadias),
      },
      {
        path: 'huespedes',
        canActivate: [permissionGuard],
        data: { permissions: ['Clientes.Gestionar'] },
        loadComponent: () => import('./huespedes/huespedes').then((module) => module.Huespedes),
      },
      {
        path: 'reservar',
        loadComponent: () => import('./reservar/reservar').then((module) => module.Reservar),
      },
      {
        path: 'administracion',
        children: [
          { path: '', redirectTo: 'habitaciones', pathMatch: 'full' },
          {
            path: 'habitaciones',
            canActivate: [permissionGuard],
            data: { permissions: ['HABITACIONES.GESTIONAR'] },
            loadComponent: () =>
              import('./administrar-habitaciones/administrar-habitaciones').then(
                (module) => module.AdministrarHabitaciones,
              ),
          },
          {
            path: 'tarifas',
            canActivate: [permissionGuard],
            data: { permissions: ['HABITACIONES.GESTIONAR'] },
            loadComponent: () =>
              import('./administrar-tarifas/administrar-tarifas').then(
                (module) => module.AdministrarTarifas,
              ),
          },
          {
            path: 'auditoria',
            canActivate: [permissionGuard],
            data: { administratorOnly: true },
            loadComponent: () => import('./auditoria/auditoria').then((module) => module.Auditoria),
          },
          {
            path: 'configuracion',
            canActivate: [permissionGuard],
            data: { administratorOnly: true },
            loadComponent: () =>
              import('./configuracion-general/configuracion-general').then(
                (module) => module.ConfiguracionGeneral,
              ),
          },
          {
            path: 'accesos',
            canActivate: [permissionGuard],
            data: { administratorOnly: true },
            loadComponent: () =>
              import('./administrar-accesos/administrar-accesos').then(
                (module) => module.AdministrarAccesos,
              ),
          },
          {
            path: 'menu',
            canActivate: [permissionGuard],
            data: { administratorOnly: true },
            loadComponent: () =>
              import('./administrar-menu/administrar-menu').then(
                (module) => module.AdministrarMenu,
              ),
          },
        ],
      },
      {
        path: 'caja/facturas',
        data: { staff: true },
        loadComponent: () => import('./facturas/facturas').then((module) => module.Facturas),
      },
      {
        path: 'caja/factura/:id',
        data: { staff: true },
        loadComponent: () => import('./facturas/facturas').then((module) => module.Facturas),
      },
      {
        path: 'caja',
        loadComponent: () => import('./caja/caja').then((module) => module.Caja),
      },
      {
        path: 'restaurante/reservas',
        canActivate: [permissionGuard],
        data: { staff: true, permissions: ['PEDIDOS.GESTIONAR'] },
        loadComponent: () =>
          import('./reservas-mesa/reservas-mesa').then((module) => module.ReservasMesa),
      },
      {
        path: 'restaurante/comanda/:id',
        canActivate: [permissionGuard],
        data: { permissions: ['PEDIDOS.GESTIONAR'] },
        loadComponent: () => import('./comanda-mesa/comanda-mesa').then((m) => m.ComandaMesa),
      },
      {
        path: 'restaurante/habitaciones',
        canActivate: [permissionGuard],
        data: { modality: 1, permissions: ['PEDIDOS.GESTIONAR'] },
        loadComponent: () =>
          import('./cola-pedidos/cola-pedidos').then((module) => module.ColaPedidos),
      },
      {
        path: 'restaurante/pedidos',
        canActivate: [permissionGuard],
        data: { modality: 2, permissions: ['PEDIDOS.GESTIONAR'] },
        loadComponent: () =>
          import('./cola-pedidos/cola-pedidos').then((module) => module.ColaPedidos),
      },
      {
        path: 'restaurante',
        canActivate: [permissionGuard],
        data: { permissions: ['PEDIDOS.GESTIONAR'] },
        loadComponent: () =>
          import('./restaurante/restaurante').then((module) => module.Restaurante),
      },
      { path: '', redirectTo: 'inicio', pathMatch: 'full' },
    ],
  },
  { path: '', redirectTo: 'visitar', pathMatch: 'full' },
  {
    path: 'acceso-denegado',
    data: { forbidden: true },
    loadComponent: () =>
      import('./estado-pagina/estado-pagina').then((module) => module.EstadoPagina),
  },
  {
    path: '**',
    loadComponent: () =>
      import('./estado-pagina/estado-pagina').then((module) => module.EstadoPagina),
  },
];

/**
 * Relaciona las direcciones de la web con sus componentes. Organiza las rutas pÃºblicas y las
 * del personal bajo Layout.
 */
@NgModule({
  imports: [RouterModule.forRoot(routes, { scrollPositionRestoration: 'enabled' })],
  exports: [RouterModule],
})
export class AppRoutingModule {}
