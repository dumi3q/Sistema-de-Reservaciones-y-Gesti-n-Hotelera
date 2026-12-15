import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';

/** Aloja las páginas y permite recuperar una ruta si falla la descarga de un módulo. */
@Component({
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
  imports: [RouterOutlet],
})
export class App {
  protected readonly title = signal('SistemaHotelero.Web');
  readonly navigationFailure = signal('');
  private failedUrl = '/visitar';

  /** Los errores de navegación se muestran sin confundirlos con un rechazo de permisos. */
  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationEnd) this.navigationFailure.set('');
        if (event instanceof NavigationError) {
          this.failedUrl =
            event.url.startsWith('/') && !event.url.startsWith('//') ? event.url : '/visitar';
          this.navigationFailure.set(
            'No se pudo abrir esta página. Puede haberse actualizado el sitio o interrumpido la conexión.',
          );
        }
      });
  }

  /** Solicita de nuevo la ruta completa para recuperar los archivos de la versión vigente. */
  reloadRoute(): void {
    window.location.assign(this.failedUrl);
  }
}
