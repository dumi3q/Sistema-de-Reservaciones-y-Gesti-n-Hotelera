import { computed, inject, Injectable, signal } from '@angular/core';

import { HotelMobileService } from '../hotel-mobile.service';
import { MobileSessionService } from '../session/mobile-session.service';

import type { HouseTask, WorkNotice, WorkOrder, WorkTable } from './staff-models';

/** Mantiene mesas, comandas y tareas ficticias; nunca modifica datos del servidor. */
@Injectable({ providedIn: 'root' })
export class StaffOperationsService {
  readonly hotel = inject(HotelMobileService);
  private readonly session = inject(MobileSessionService);
  readonly tables = signal<WorkTable[]>([
    { visit: 1, id: 'M01', zone: 'Salón', seats: 2, people: 0, status: 'Libre' },
    { visit: 1, id: 'M02', zone: 'Salón', seats: 4, people: 3, status: 'Sin atender' },
    { visit: 1, id: 'M03', zone: 'Salón', seats: 4, people: 2, status: 'Tomar pedido' },
    { visit: 1, id: 'M04', zone: 'Salón', seats: 6, people: 4, status: 'En preparación' },
    { visit: 1, id: 'M05', zone: 'Terraza', seats: 4, people: 2, status: 'Listo para servir' },
    { visit: 1, id: 'M06', zone: 'Terraza', seats: 2, people: 2, status: 'Servida' },
    { visit: 1, id: 'M07', zone: 'Terraza', seats: 6, people: 0, status: 'Por limpiar' },
    { visit: 1, id: 'M08', zone: 'Piscina', seats: 4, people: 0, status: 'Libre' },
    { visit: 1, id: 'M09', zone: 'Piscina', seats: 2, people: 2, status: 'Sin atender' },
  ]);
  readonly orders = signal<WorkOrder[]>([
    {
      visit: 1,
      id: 'COM-001',
      tableId: 'M04',
      lines: [{ dishId: 3, name: 'Casado con pollo', quantity: 2, price: 13 }],
      note: 'Sin picante.',
      status: 'En preparación',
      created: new Date().toISOString(),
    },
    {
      visit: 1,
      id: 'COM-002',
      tableId: 'M05',
      lines: [{ dishId: 4, name: 'Pasta al pesto', quantity: 2, price: 14 }],
      note: '',
      status: 'Listo',
      created: new Date().toISOString(),
    },
    {
      visit: 1,
      id: 'COM-003',
      tableId: 'M06',
      lines: [{ dishId: 1, name: 'Gallo pinto completo', quantity: 2, price: 9.5 }],
      note: '',
      status: 'Entregado',
      created: new Date().toISOString(),
    },
  ]);
  readonly tasks = signal<HouseTask[]>([
    this.task('HK-001', 'A-101', 'Limpieza de salida', 'Alta', 'Libre', false, '09:30'),
    this.task('HK-002', 'A-102', 'Entrega de toallas', 'Alta', 'Ocupada', false, '10:00'),
    this.task('HK-003', 'B-201', 'Servicio de estadía', 'Normal', 'Ocupada', true, '10:30'),
    this.task('HK-004', 'B-202', 'Limpieza de salida', 'Normal', 'Libre', false, '11:00'),
    this.task('HK-005', 'C-301', 'Inspección', 'Normal', 'Libre', false, '11:30'),
    this.task('HK-006', 'C-302', 'Servicio de estadía', 'Normal', 'Ocupada', false, '12:00'),
    this.task('HK-007', 'D-401', 'Limpieza de salida', 'Alta', 'Libre', false, '12:30'),
    this.task('HK-008', 'D-402', 'Entrega de toallas', 'Normal', 'Ocupada', false, '13:00'),
  ]);
  readonly notices = signal<WorkNotice[]>([]);
  readonly drafts = signal<Record<string, Record<number, number>>>({});
  readonly visibleNotices = computed(() => this.notices().filter((item) => item.role === this.session.role()));
  readonly unread = computed(() => this.visibleNotices().filter((item) => !item.read).length);
  readonly ready = computed(() => this.orders().filter((item) => item.status === 'Listo').length);
  readonly unattended = computed(() => this.tables().filter((item) => item.status === 'Sin atender').length);
  readonly pendingTasks = computed(() => this.tasks().filter((item) => item.status !== 'Completada').length);

  /** Prepara tareas de ejemplo con controles distintos según el trabajo solicitado. */
  private task(
    id: string,
    room: string,
    type: HouseTask['type'],
    priority: HouseTask['priority'],
    occupancy: HouseTask['occupancy'],
    privacy: boolean,
    due: string,
  ): HouseTask {
    const labels =
      type === 'Entrega de toallas'
        ? ['Verificar cantidad solicitada', 'Entregar y registrar el servicio']
        : type === 'Inspección'
          ? ['Revisar baño y amenidades', 'Revisar mobiliario y equipos', 'Registrar resultado de la inspección']
          : [
              'Verificar permiso de acceso',
              'Retirar residuos y ropa usada',
              'Limpiar baño y superficies',
              'Preparar cama y ropa limpia',
              'Reponer amenidades',
              'Revisar habitación al terminar',
            ];
    return {
      id,
      room,
      type,
      priority,
      occupancy,
      privacy,
      due,
      status: 'Pendiente',
      roomStatus: occupancy === 'Libre' ? 'Por limpiar' : 'Ocupada',
      checklist: labels.map((label) => ({ label, done: false })),
      notes: [],
    };
  }

  /** Verifica el rol local y la conexión antes de simular un cambio operativo. */
  private can(role: 'mesero' | 'camarista'): boolean {
    return this.hotel.online() && this.session.active() && this.session.role() === role;
  }

  /** Publica un aviso de trabajo sin mezclarlo con los avisos privados del huésped. */
  private notice(role: 'mesero' | 'camarista', text: string, target: string): void {
    this.notices.update((items) => [{ id: (items[0]?.id ?? 0) + 1, role, text, target, read: false }, ...items]);
  }

  /** Actualiza la lectura de los avisos del rol activo. */
  markNotice(id?: number): void {
    this.notices.update((items) =>
      items.map((item) =>
        item.role === this.session.role() && (id === undefined || item.id === id) ? { ...item, read: true } : item,
      ),
    );
  }

  /** Obtiene un color complementario al texto del estado; el color nunca es la única señal. */
  tableColor(status: WorkTable['status']): string {
    return status === 'Libre'
      ? 'success'
      : ['Sin atender', 'Listo para servir'].includes(status)
        ? 'warning'
        : status === 'Por limpiar'
          ? 'medium'
          : 'primary';
  }

  /** Cambia una mesa entre las acciones permitidas por su estado actual. */
  tableAction(id: string, action: 'seat' | 'attend' | 'bill' | 'finish' | 'clean', people = 0): boolean {
    const table = this.tables().find((item) => item.id === id);
    if (!this.can('mesero') || !table) {
      return false;
    }
    const orders = this.orders().filter((item) => item.tableId === id && item.visit === table.visit);
    const active = orders.some((item) => !['Entregado', 'Cancelado'].includes(item.status));
    let status: WorkTable['status'] | null = null;
    if (
      action === 'seat' &&
      table.status === 'Libre' &&
      Number.isInteger(people) &&
      people > 0 &&
      people <= table.seats
    ) {
      status = 'Tomar pedido';
    }
    if (action === 'attend' && table.status === 'Sin atender') {
      status = 'Tomar pedido';
    }
    if (action === 'bill' && table.status === 'Servida' && !active) {
      status = 'Cuenta solicitada';
    }
    if (action === 'finish' && table.status === 'Cuenta solicitada' && !active) {
      status = 'Por limpiar';
    }
    if (action === 'clean' && table.status === 'Por limpiar') {
      status = 'Libre';
    }
    if (!status) {
      return false;
    }
    this.tables.update((items) =>
      items.map((item) =>
        item.id === id
          ? {
              ...item,
              status: status!,
              visit: action === 'clean' ? item.visit + 1 : item.visit,
              people: action === 'seat' ? people : ['finish', 'clean'].includes(action) ? 0 : item.people,
            }
          : item,
      ),
    );
    if (action === 'clean') {
      this.drafts.update((items) => ({ ...items, [id]: {} }));
    }
    this.notice('mesero', 'Mesa ' + id + ': ' + status + '.', '/app/waiter/tables/' + id);
    return true;
  }

  /** Consulta el borrador independiente de una mesa, conservando cantidades al navegar. */
  draft(tableId: string): { dishId: number; name: string; price: number; quantity: number }[] {
    const quantities = this.drafts()[tableId] ?? {};
    return this.hotel.dishes
      .filter((item) => quantities[item.id] > 0)
      .map((item) => ({ dishId: item.id, name: item.name, price: item.price, quantity: quantities[item.id] }));
  }

  /** Modifica una cantidad de la comanda antes de enviarla. */
  adjust(tableId: string, dishId: number, step: number): void {
    if (!this.can('mesero') || !this.hotel.dishes.some((item) => item.id === dishId)) {
      return;
    }
    this.drafts.update((items) => ({
      ...items,
      [tableId]: { ...items[tableId], [dishId]: Math.max(0, Math.min(20, (items[tableId]?.[dishId] ?? 0) + step)) },
    }));
  }

  /** Suma las líneas sin agregar impuestos ficticios a la cotización local. */
  total(lines: { price: number; quantity: number }[]): number {
    return Math.round(lines.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
  }

  /** Envía una comanda de muestra y abre el seguimiento correspondiente. */
  send(tableId: string, note: string): string | null {
    const table = this.tables().find((item) => item.id === tableId);
    const lines = this.draft(tableId);
    if (
      !this.can('mesero') ||
      !table ||
      !['Tomar pedido', 'Servida', 'En preparación', 'Listo para servir'].includes(table.status) ||
      !lines.length
    ) {
      return null;
    }
    const id =
      'COM-' + String(Math.max(3, ...this.orders().map((item) => Number(item.id.slice(4)))) + 1).padStart(3, '0');
    this.orders.update((items) => [
      {
        id,
        tableId,
        visit: table.visit,
        lines,
        note: note.trim(),
        status: 'Confirmado',
        created: new Date().toISOString(),
      },
      ...items,
    ]);
    this.drafts.update((items) => ({ ...items, [tableId]: {} }));
    this.refreshTable(tableId);
    this.notice('mesero', 'Comanda ' + id + ' enviada (demo).', '/app/waiter/orders/' + id);
    return id;
  }

  /** Avanza o cancela una comanda únicamente en las transiciones permitidas. */
  orderAction(id: string, action: 'prepare' | 'ready' | 'deliver' | 'cancel'): boolean {
    const order = this.orders().find((item) => item.id === id);
    if (!this.can('mesero') || !order) {
      return false;
    }
    const next =
      action === 'prepare' && order.status === 'Confirmado'
        ? 'En preparación'
        : action === 'ready' && order.status === 'En preparación'
          ? 'Listo'
          : action === 'deliver' && order.status === 'Listo'
            ? 'Entregado'
            : action === 'cancel' && order.status === 'Confirmado'
              ? 'Cancelado'
              : null;
    if (!next) {
      return false;
    }
    this.orders.update((items) => items.map((item) => (item.id === id ? { ...item, status: next } : item)));
    this.refreshTable(order.tableId);
    this.notice('mesero', 'Comanda ' + id + ': ' + next + '.', '/app/waiter/orders/' + id);
    return true;
  }

  /** Refleja en la mesa si hay platos listos, en preparación o ya entregados. */
  private refreshTable(id: string): void {
    const table = this.tables().find((item) => item.id === id);
    const orders = this.orders().filter(
      (item) => item.tableId === id && item.visit === table?.visit && item.status !== 'Cancelado',
    );
    const status = orders.some((item) => item.status === 'Listo')
      ? 'Listo para servir'
      : orders.some((item) => ['Confirmado', 'En preparación'].includes(item.status))
        ? 'En preparación'
        : orders.length
          ? 'Servida'
          : 'Tomar pedido';
    this.tables.update((items) => items.map((item) => (item.id === id ? { ...item, status } : item)));
  }

  /** Cambia el estado de una tarea sin declarar disponible una habitación ocupada. */
  taskAction(id: string, action: 'start' | 'block' | 'resume' | 'finish', note = ''): boolean {
    const task = this.tasks().find((item) => item.id === id);
    if (!this.can('camarista') || !task) {
      return false;
    }
    let status: HouseTask['status'] | null = null;
    if (action === 'start' && task.status === 'Pendiente' && !task.privacy) {
      status = 'En curso';
    }
    if (action === 'block' && ['Pendiente', 'En curso'].includes(task.status) && note.trim().length >= 5) {
      status = 'Bloqueada';
    }
    if (action === 'resume' && task.status === 'Bloqueada' && !task.privacy && note.trim().length >= 5) {
      status = 'En curso';
    }
    if (action === 'finish' && task.status === 'En curso' && task.checklist.every((item) => item.done)) {
      status = 'Completada';
    }
    if (!status) {
      return false;
    }
    this.tasks.update((items) =>
      items.map((item) =>
        item.id === id
          ? {
              ...item,
              status: status!,
              roomStatus:
                status === 'Completada'
                  ? task.occupancy === 'Libre'
                    ? 'Lista para revisión'
                    : 'Ocupada'
                  : status === 'En curso' && task.occupancy === 'Libre'
                    ? 'En limpieza'
                    : task.roomStatus,
              notes: [
                {
                  text: 'Estado: ' + status + (note.trim() ? ' · ' + note.trim() : ''),
                  date: new Date().toISOString(),
                },
                ...item.notes,
              ],
            }
          : item,
      ),
    );
    this.notice('camarista', task.room + ': tarea ' + status.toLowerCase() + '.', '/app/housekeeping/tasks/' + id);
    return true;
  }

  /** Marca una comprobación solo mientras la tarea está en curso. */
  check(id: string, index: number, done: boolean): void {
    if (!this.can('camarista')) {
      return;
    }
    this.tasks.update((items) =>
      items.map((item) =>
        item.id === id && item.status === 'En curso'
          ? {
              ...item,
              checklist: item.checklist.map((check, position) => (position === index ? { ...check, done } : check)),
            }
          : item,
      ),
    );
  }

  /** Agrega una incidencia sin incluir información personal del huésped. */
  report(id: string, note: string): boolean {
    const task = this.tasks().find((item) => item.id === id);
    if (!this.can('camarista') || !task || note.trim().length < 5) {
      return false;
    }
    this.tasks.update((items) =>
      items.map((item) =>
        item.id === id
          ? { ...item, notes: [{ text: note.trim(), date: new Date().toISOString() }, ...item.notes] }
          : item,
      ),
    );
    this.notice('camarista', 'Incidencia registrada en ' + task.room + '.', '/app/housekeeping/tasks/' + id);
    return true;
  }
}
