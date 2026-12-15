import { computed, Injectable, signal, inject, DestroyRef } from '@angular/core';

/** Habitación de ejemplo que utiliza el selector móvil. */
export interface MobileRoom {
  id: string;
  building: string;
  floor: number;
  type: string;
  adults: number;
  children: number;
  amenities: string[];
  photosAreIllustrative?: boolean;
  photos?: string[];
  description: string;
  price: number;
  maintenance: boolean;
}

/** Reserva ficticia que se conserva durante la sesión de la aplicación. */
export interface MobileBooking {
  id: string;
  room: MobileRoom;
  start: string;
  end: string;
  guests: number;
  children: number;
  guestName: string;
  guestEmail: string;
  note: string;
  status: 'Confirmada' | 'Cancelada';
}

/** Abono ficticio mostrado en el historial, sin datos bancarios. */
export interface MobilePayment {
  bookingId: string;
  amount: number;
  method: string;
  date: string;
}

/** Comparte la demo entre Inicio, Habitaciones, Reservas, Menú, Carrito y Perfil. */
@Injectable({ providedIn: 'root' })
export class HotelMobileService {
  readonly online = signal(typeof navigator === 'undefined' || navigator.onLine);
  readonly notices = signal<{ id: number; text: string; read: boolean; target: string }[]>([]);
  readonly unread = computed(() => this.notices().filter((item) => !item.read).length);
  readonly payments = signal<MobilePayment[]>([]);
  readonly profile = signal({
    name: 'Invitado',
    email: '',
    phone: '',
    documentType: 'Cédula',
    document: '',
    nationality: '',
    birthDate: '',
    preferences: '',
  });
  readonly bookings = signal<MobileBooking[]>([]);
  readonly orders = signal<
    {
      id: string;
      lines: { name: string; quantity: number; price: number }[];
      total: number;
      status: string;
      instructions: string;
      desired: string;
      created: string;
      roomId: string;
    }[]
  >([]);
  readonly requests = signal<{ id: string; type: string; detail: string; status: string }[]>([]);
  readonly rooms: MobileRoom[] = ['A', 'B', 'C', 'D'].flatMap((building, index) =>
    Array.from({ length: 24 }, (_, offset) => ({
      id: building + '-' + (Math.floor(offset / 4) * 100 + 101 + (offset % 4)),
      building,
      floor: Math.floor(offset / 4) + 1,
      type:
        offset === 23 ? 'Suite Presidencial' : ['Simple', 'Doble Estándar', 'Familiar', 'Suite Ejecutiva'][offset % 4],
      adults: [1, 2, 4, 2][offset % 4],
      price: offset === 23 ? 230 : [60, 90, 140, 160][offset % 4],
      children: [0, 1, 2, 1][offset % 4],
      amenities: ['Wi-Fi', 'Aire acondicionado', 'Baño privado', ...(offset % 4 >= 2 ? ['Balcón'] : [])],
      description:
        offset === 23
          ? 'Una suite de muestra con áreas independientes para descansar y compartir. Consulta la capacidad y los servicios de esta ficha antes de reservar.'
          : [
              'Una habitación sencilla para una visita individual, con baño privado y un espacio de descanso compacto.',
              'Una opción para compartir la estancia, con capacidad para dos adultos y un niño según la distribución de muestra.',
              'Un espacio familiar de referencia con balcón y capacidad para cuatro adultos y dos niños.',
              'Una suite de referencia con balcón, pensada para combinar descanso y una estancia de trabajo.',
            ][offset % 4],
      maintenance: (index * 24 + offset) % 17 === 16,
    })),
  );
  readonly dishes = [
    {
      id: 1,
      name: 'Gallo pinto completo',
      category: 'Desayunos',
      description: 'Huevos, plátano, natilla y tortilla.',
      price: 9.5,
    },
    {
      id: 2,
      name: 'Patacones con frijoles',
      category: 'Entradas',
      description: 'Frijol molido y pico de gallo.',
      price: 7,
    },
    {
      id: 3,
      name: 'Casado con pollo',
      category: 'Platos fuertes',
      description: 'Arroz, frijoles, ensalada y plátano.',
      price: 13,
    },
    {
      id: 4,
      name: 'Pasta al pesto',
      category: 'Platos fuertes',
      description: 'Albahaca fresca y parmesano.',
      price: 14,
    },
    { id: 5, name: 'Tres leches', category: 'Postres', description: 'Queque casero con crema.', price: 6 },
    {
      id: 6,
      name: 'Batido de fruta',
      category: 'Bebidas',
      description: 'Fruta de temporada en agua o leche.',
      price: 4,
    },
  ];
  private readonly quantities = signal<Record<number, number>>({});
  readonly cart = computed(() =>
    this.dishes
      .filter((dish) => this.quantities()[dish.id])
      .map((dish) => ({ ...dish, quantity: this.quantities()[dish.id] })),
  );
  readonly cartCount = computed(() => this.cart().reduce((sum, item) => sum + item.quantity, 0));
  readonly cartTotal = computed(() => this.cart().reduce((sum, item) => sum + item.price * item.quantity, 0));

  /** Retira datos personales, reservas y consumos al salir de la sesión de demostración. */
  resetSession(): void {
    this.profile.set({
      name: 'Invitado',
      email: '',
      phone: '',
      documentType: 'Cédula',
      document: '',
      nationality: '',
      birthDate: '',
      preferences: '',
    });
    this.bookings.set([]);
    this.orders.set([]);
    this.payments.set([]);
    this.requests.set([]);
    this.notices.set([]);
    this.quantities.set({});
  }

  /** Escucha la conexión y retira los eventos cuando Angular destruye el servicio. */
  constructor() {
    const update = () => this.online.set(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    });
  }
  /** Publica avisos locales para la página de notificaciones. */
  notify(text: string, target = '/app/requests'): void {
    this.notices.update((items) => [{ id: (this.notices()[0]?.id ?? 0) + 1, text, read: false, target }, ...items]);
  }
  /** Marca todos los avisos locales como leídos. */
  markRead(): void {
    this.notices.update((items) => items.map((item) => ({ ...item, read: true })));
  }
  /** Obtiene la fecha local para evitar iniciar búsquedas en el pasado. */
  today(offset = 0): string {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return (
      String(date.getFullYear()) +
      '-' +
      String(date.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(date.getDate()).padStart(2, '0')
    );
  }

  /** Comprueba las fechas, la capacidad y los cruces de reservas de esta sesión. */
  available(room: MobileRoom, start: string, end: string, guests: number, children = 0): boolean {
    return (
      this.validDates(start, end) &&
      Number.isInteger(guests) &&
      guests > 0 &&
      room.adults >= guests &&
      Number.isInteger(children) &&
      children >= 0 &&
      children <= room.children &&
      !room.maintenance &&
      !this.bookings().some(
        (booking) =>
          booking.room.id === room.id && booking.status !== 'Cancelada' && start < booking.end && end > booking.start,
      )
    );
  }

  /** Valida que ambas fechas existan y que la salida sea posterior a la entrada. */
  validDates(start: string, end: string): boolean {
    const valid = (date: string) =>
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date;
    return valid(start) && valid(end) && start >= this.today() && start < end;
  }

  /** Guarda una reserva si la habitación continúa disponible. */
  reserve(
    room: MobileRoom,
    start: string,
    end: string,
    guests: number,
    children = 0,
    guestName = '',
    guestEmail = '',
    note = '',
  ): string | null {
    if (!this.online() || !this.available(room, start, end, guests, children)) {
      return null;
    }
    const id = 'MOV-' + String(this.bookings().length + 1).padStart(3, '0');
    this.bookings.update((items) => [
      { id, room, start, end, guests, children, guestName, guestEmail, note, status: 'Confirmada' },
      ...items,
    ]);
    this.notify('Reserva ' + id + ' confirmada en la demostración.', '/app/bookings/' + id);
    return id;
  }

  /** Cancela la reserva seleccionada para liberar sus fechas en la demo. */
  cancel(id: string): void {
    if (!this.online() || !this.bookings().some((item) => item.id === id && item.status === 'Confirmada')) {
      return;
    }
    this.notify('Reserva ' + id + ' cancelada en la demostración.', '/app/bookings/' + id);
    this.bookings.update((items) => items.map((item) => (item.id === id ? { ...item, status: 'Cancelada' } : item)));
  }

  /** Calcula el subtotal de alojamiento de la reserva, sin impuestos de la API. */
  bookingTotal(id: string): number {
    const booking = this.bookings().find((item) => item.id === id);
    return booking ? (booking.room.price * (Date.parse(booking.end) - Date.parse(booking.start))) / 86400000 : 0;
  }
  /** Calcula el saldo pendiente usando únicamente los pagos simulados. */
  balance(id: string): number {
    const paid = this.payments()
      .filter((item) => item.bookingId === id)
      .reduce((sum, item) => sum + item.amount, 0);
    return Math.max(0, Math.round((this.bookingTotal(id) - paid) * 100) / 100);
  }
  /** Registra un pago ficticio válido sin pedir ni conservar datos de tarjeta. */
  pay(id: string, amount: number, method: string): boolean {
    const booking = this.bookings().find((item) => item.id === id);
    if (
      !this.online() ||
      booking?.status !== 'Confirmada' ||
      !Number.isFinite(amount) ||
      amount < 0.01 ||
      Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001 ||
      amount > this.balance(id) ||
      !['Tarjeta', 'Transferencia', 'Efectivo'].includes(method)
    ) {
      return false;
    }
    this.payments.update((items) => [
      { bookingId: id, amount: Math.round(amount * 100) / 100, method, date: new Date().toISOString() },
      ...items,
    ]);
    this.notify('Pago de prueba registrado para ' + id + '.', '/app/bookings/' + id);
    return true;
  }
  /** Cancela un pedido local mientras todavía no ha empezado su preparación. */
  cancelOrder(id: string): void {
    if (
      !this.online() ||
      !this.orders().some((item) => item.id === id && ['Recibido', 'Confirmado'].includes(item.status))
    ) {
      return;
    }
    this.orders.update((items) =>
      items.map((item) =>
        item.id === id && ['Recibido', 'Confirmado'].includes(item.status) ? { ...item, status: 'Cancelado' } : item,
      ),
    );
    this.notify('Cancelación de pedido ' + id + ' registrada en la demostración.', '/app/orders/' + id);
  }

  /** Marca un aviso concreto sin modificar el estado de los demás. */
  readNotice(id: number): void {
    this.notices.update((items) => items.map((item) => (item.id === id ? { ...item, read: true } : item)));
  }

  /** Recorre estados de ejemplo para poder revisar el seguimiento sin una cocina conectada. */
  previewOrder(id: string): void {
    if (!this.online()) {
      return;
    }
    const stages = ['Recibido', 'Confirmado', 'Preparando', 'Listo', 'En camino', 'Entregado'];
    const order = this.orders().find((item) => item.id === id);
    if (!order || !stages.includes(order.status) || order.status === 'Entregado') {
      return;
    }
    const status = stages[stages.indexOf(order.status) + 1];
    this.orders.update((items) => items.map((item) => (item.id === id ? { ...item, status } : item)));
    this.notify('Pedido ' + id + ': ' + status + ' (demostración).', '/app/orders/' + id);
  }

  /** Ajusta una cantidad del carrito entre cero y noventa y nueve unidades. */
  adjust(id: number, step: number): void {
    if (!this.dishes.some((item) => item.id === id)) {
      return;
    }
    this.quantities.update((items) => ({ ...items, [id]: Math.max(0, Math.min(99, (items[id] ?? 0) + step)) }));
  }

  /** Simula el envío del carrito y conserva las líneas originales en el historial. */
  sendOrder(instructions = '', desired = '', bookingId = ''): boolean {
    const booking = this.bookings().find(
      (item) =>
        item.id === bookingId && item.status === 'Confirmada' && item.start <= this.today() && item.end > this.today(),
    );
    if (!this.online() || !this.cart().length || !booking || (desired && !/^([01]\d|2[0-3]):[0-5]\d$/.test(desired))) {
      return false;
    }
    this.orders.update((items) => [
      {
        id: 'PED-' + String(items.length + 1).padStart(3, '0'),
        lines: this.cart().map((item) => ({ name: item.name, price: item.price, quantity: item.quantity })),
        total: this.cartTotal(),
        status: 'Recibido',
        instructions: instructions.trim(),
        desired,
        created: new Date().toISOString(),
        roomId: booking.room.id,
      },
      ...items,
    ]);
    this.notify(
      'Pedido de prueba recibido. Consulta su estado en Carrito y pedidos.',
      '/app/orders/' + this.orders()[0].id,
    );
    this.quantities.set({});
    return true;
  }
}
