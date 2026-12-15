import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router, UrlTree } from '@angular/router';
import type { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { BehaviorSubject } from 'rxjs';

import type { RestaurantDish, RestaurantOrderDetail } from '../../../../../ContratosFrontend/restaurante.models';
import { WaiterComposePage } from '../../waiter-compose/waiter-compose.page';
import { WaiterOrderDetailPage } from '../../waiter-order-detail/waiter-order-detail.page';
import { AuthSessionService } from '../auth/auth-session.service';
import { restaurantGuard, guestOrdersGuard } from '../auth/auth.guards';
import { MobileSessionService } from '../session/mobile-session.service';

import { RestaurantApiService } from './restaurant-api.service';
import { RestaurantStateService } from './restaurant-state.service';

describe('Operaciones Ionic reales', () => {
  const auth = {
    profile: signal<{ id: number } | null>({ id: 1 }),
    restore: vi.fn(),
    authenticated: vi.fn(),
    can: vi.fn(),
  };
  const api = { quote: vi.fn(), createTable: vi.fn(), advance: vi.fn(), cancel: vi.fn(), detail: vi.fn() };
  const alerts = { create: vi.fn() };
  const session = { demoMode: vi.fn() };
  const dish = { id: 8, nombre: 'Sopa', categoriaNombre: 'Entradas', precio: 10, disponible: true } as RestaurantDish;
  beforeEach(() => {
    Object.values(api).forEach((m) => m.mockReset());
    auth.profile.set({ id: 1 });
    auth.restore.mockResolvedValue(undefined);
    auth.authenticated.mockReturnValue(true);
    auth.can.mockReturnValue(true);
    alerts.create.mockReset();
    session.demoMode.mockReturnValue(false);
    api.quote.mockResolvedValue({ subtotal: 10, impuestos: 1.3, total: 11.3, detalles: [] });
    api.createTable.mockResolvedValue({ id: 31, cuentaId: 90 });
    api.advance.mockResolvedValue({});
    api.detail.mockResolvedValue({ id: 10, modalidad: 1, estadoPedido: 6 });
    TestBed.configureTestingModule({
      providers: [
        { provide: MobileSessionService, useValue: session },
        provideRouter([]),
        RestaurantStateService,
        { provide: AuthSessionService, useValue: auth },
        { provide: RestaurantApiService, useValue: api },
        { provide: AlertController, useValue: alerts },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ id: '10' }) },
            paramMap: new BehaviorSubject(convertToParamMap({ id: '10' })),
          },
        },
      ],
    });
  });
  function composer() {
    const p = TestBed.runInInjectionContext(() => new WaiterComposePage());
    TestBed.tick();
    p.state.map.set({
      consultadoUtc: '',
      mesas: [
        {
          id: 10,
          numero: 'R1',
          capacidad: 4,
          ubicacion: 1,
          estado: 'Por tomar orden',
          reservacionMesaId: 70,
          clienteNombre: 'Titular',
          personas: 2,
          minutos: 0,
          cuentaIds: [],
          saldo: 0,
        },
      ],
    });
    p.state.menu.set([dish]);
    p.adjust(dish, 1);
    return p;
  }
  it('no envía al seleccionar o cotizar y exige recotizar las notas', async () => {
    const p = composer();
    await p.send();
    expect(api.createTable).not.toHaveBeenCalled();
    await p.price();
    expect(p.quote()?.total).toBe(11.3);
    p.note(8, 'Sin sal');
    expect(p.quote()).toBeNull();
  });
  it('envía solamente visita, líneas y total aceptado, y navega al pedido real', async () => {
    const p = composer();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await p.price();
    await p.send();
    expect(api.createTable).toHaveBeenCalledExactlyOnceWith(
      70,
      [{ platilloId: 8, cantidad: 1, instrucciones: null }],
      null,
      11.3,
    );
    expect(navigate).toHaveBeenCalledWith(['/app/waiter/orders', 31]);
  });
  it('conserva el borrador y bloquea reenvíos al perder la respuesta', async () => {
    const p = composer();
    api.createTable.mockRejectedValue({ status: 0 });
    await p.price();
    await p.send();
    await p.price();
    await p.send();
    expect(api.createTable).toHaveBeenCalledTimes(1);
    expect(p.count()).toBe(1);
    expect(p.state.uncertain()).toBe(true);
  });
  it('permite recotizar un precio rechazado sin tratarlo como un envío desconocido', async () => {
    const p = composer();
    api.createTable.mockRejectedValue({ status: 409, error: { mensaje: 'El precio cambió.' } });
    await p.price();
    await p.send();
    expect(p.quote()).toBeNull();
    expect(p.state.uncertain()).toBe(false);
    expect(p.state.error()).toContain('precio cambió');
    expect(p.count()).toBe(1);
  });
  it('no cambia de página si el envío termina después de salir del compositor', async () => {
    const p = composer();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await p.price();
    p.ionViewWillLeave();
    await p.send();
    expect(navigate).not.toHaveBeenCalled();
  });
  it('espera la confirmación Ionic antes de entregar y conserva el estado observado', async () => {
    const p = TestBed.runInInjectionContext(() => new WaiterOrderDetailPage());
    TestBed.tick();
    const order = { id: 10, modalidad: 1, estadoPedido: 5 } as RestaurantOrderDetail;
    p.state.detail.set(order);
    let dismiss!: (v: { role: string }) => void;
    alerts.create.mockResolvedValue({
      present: vi.fn(),
      onDidDismiss: () =>
        new Promise((r) => {
          dismiss = r;
        }),
    });
    const action = p.confirm();
    await vi.waitFor(() => expect(dismiss).toBeDefined());
    expect(api.advance).not.toHaveBeenCalled();
    dismiss({ role: 'confirm' });
    await action;
    expect(api.advance).toHaveBeenCalledExactlyOnceWith(order, 6);
  });
  it('no cancela si el usuario confirma sin motivo', async () => {
    const p = TestBed.runInInjectionContext(() => new WaiterOrderDetailPage());
    TestBed.tick();
    p.state.detail.set({ id: 10, modalidad: 2, estadoPedido: 1 } as RestaurantOrderDetail);
    alerts.create.mockResolvedValue({
      present: vi.fn(),
      onDidDismiss: () => Promise.resolve({ role: 'confirm', data: { values: { motivo: '  ' } } }),
    });
    await p.confirm(true);
    expect(api.cancel).not.toHaveBeenCalled();
    expect(p.state.error()).toContain('motivo');
  });
  it('un rol de muestra sin cuenta real no abre las operaciones', async () => {
    auth.authenticated.mockReturnValue(false);
    const result = await TestBed.runInInjectionContext(() =>
      restaurantGuard({} as ActivatedRouteSnapshot, { url: '/app/waiter' } as RouterStateSnapshot),
    );
    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toContain('/login');
  });
  it('rechaza una cuenta sin permiso de gestionar pedidos', async () => {
    auth.can.mockReturnValue(false);
    const result = await TestBed.runInInjectionContext(() =>
      restaurantGuard({} as ActivatedRouteSnapshot, { url: '/app/waiter' } as RouterStateSnapshot),
    );
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/access-denied');
  });
  it('no ejecuta operaciones reales dentro de un recorrido elegido como muestra', async () => {
    session.demoMode.mockReturnValue(true);
    const result = await TestBed.runInInjectionContext(() =>
      restaurantGuard({} as ActivatedRouteSnapshot, { url: '/app/waiter' } as RouterStateSnapshot),
    );
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toContain('/login');
  });
  it('no abre los pedidos propios desde un rol elegido como muestra', async () => {
    session.demoMode.mockReturnValue(true);
    const result = await TestBed.runInInjectionContext(() =>
      guestOrdersGuard({} as ActivatedRouteSnapshot, { url: '/app/cart' } as RouterStateSnapshot),
    );
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toContain('/login');
  });
});
