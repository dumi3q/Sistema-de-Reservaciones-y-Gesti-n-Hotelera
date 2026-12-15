import { DatePipe, PercentPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HotelPanel } from '../../../../ContratosFrontend/informacion.models';
import { hotelToday, shiftDate } from '../../../../ContratosFrontend/informacion.models';
import { InformacionApiService } from '../core/informacion/informacion-api.service';
import { InformacionStateService } from '../core/informacion/informacion-state.service';
import { Skeleton } from '../shared/skeleton/skeleton';

/** Muestra inventario actual y agenda real. Elegir otro día no inventa una ocupación histórica. */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe, PercentPipe, Skeleton],
  providers: [InformacionStateService],
  templateUrl: './dashboard.html',
  styleUrls: [
    '../shared/explorer.css',
    './dashboard.css',
    './calendar.css',
    '../shared/inventario-admin.css',
  ],
})
export class Dashboard {
  readonly state = inject(InformacionStateService);
  private readonly api = inject(InformacionApiService);
  readonly data = signal<HotelPanel | null>(null);
  readonly day = signal(hotelToday());
  readonly month = signal(new Date(this.day().slice(0, 7) + '-01T12:00:00Z'));
  readonly selectedKind = signal<'Llegada' | 'Salida'>('Llegada');
  readonly eventPage = signal(1);
  readonly weekdayNames = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  readonly stateNames = [
    '',
    'Disponibles',
    'Reservadas',
    'Ocupadas',
    'En limpieza',
    'En mantenimiento',
    'Bloqueadas',
    'Fuera de servicio',
  ];
  readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      this.month(),
    ),
  );
  readonly dayEvents = computed(
    () => this.data()?.movimientos.filter((e) => e.fecha === this.day()) ?? [],
  );
  readonly filteredEvents = computed(() =>
    this.dayEvents().filter((e) => e.tipo === this.selectedKind()),
  );
  readonly visibleEvents = computed(() =>
    this.filteredEvents().slice((this.eventPage() - 1) * 20, this.eventPage() * 20),
  );
  readonly eventPages = computed(() => Math.max(1, Math.ceil(this.filteredEvents().length / 20)));
  readonly calendarDays = computed(() => {
    const month = this.month(),
      first = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1)),
      offset = (first.getUTCDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(
          Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1 - offset + index),
        ),
        key = date.toISOString().slice(0, 10);
      return {
        key,
        number: date.getUTCDate(),
        inMonth: date.getUTCMonth() === month.getUTCMonth(),
        hasEvents: this.data()?.movimientos.some((e) => e.fecha === key) ?? false,
      };
    });
  });
  constructor() {
    effect(() => {
      this.state.identity();
      untracked(() => {
        this.data.set(null);
        void this.load();
      });
    });
  }
  /** Consulta seis semanas de agenda y actualiza el resumen del momento presente. */
  async load(): Promise<void> {
    if (!this.state.canPanel()) return;
    const start = this.calendarDays()[0].key;
    await this.state.read(
      () => this.api.panel(start, shiftDate(start, 42)),
      (data) => this.data.set(data),
      () => this.data.set(null),
    );
  }
  /** Cuenta movimientos por habitación, sin tratar una reserva de varias habitaciones como una sola fila. */
  count(kind: 'Llegada' | 'Salida'): number {
    return this.dayEvents().filter((e) => e.tipo === kind).length;
  }
  /** Recupera una cifra del resumen actual calculado por el servidor. */
  rooms(state: number): number {
    return this.data()?.porEstado.find((s) => s.estado === state)?.cantidad ?? 0;
  }
  /** Avanza el calendario y consulta nuevamente la agenda del mes seleccionado. */
  shiftMonth(change: number): void {
    const current = this.month(),
      next = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + change, 1));
    this.month.set(next);
    this.day.set(next.toISOString().slice(0, 10));
    this.eventPage.set(1);
    void this.load();
  }
  /** Selecciona un día de la agenda; los indicadores actuales conservan su significado. */
  selectDay(key: string): void {
    const oldMonth = this.month().toISOString().slice(0, 7);
    this.day.set(key);
    this.eventPage.set(1);
    if (oldMonth !== key.slice(0, 7)) {
      this.month.set(new Date(key.slice(0, 7) + '-01T12:00:00Z'));
      void this.load();
    }
  }
  /** Vuelve al día del hotel indicado por el servidor, o al reloj local de Costa Rica antes de la primera carga. */
  resetDate(): void {
    this.day.set(this.data()?.hoy ?? hotelToday());
    this.month.set(new Date(this.day().slice(0, 7) + '-01T12:00:00Z'));
    this.eventPage.set(1);
    void this.load();
  }
}
