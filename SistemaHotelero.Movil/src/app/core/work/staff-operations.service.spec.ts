import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { provideRouter, Router, UrlTree } from '@angular/router';

import { HotelMobileService } from '../hotel-mobile.service';
import { mobileRoleGuard, mobileSessionStateGuard } from '../session/mobile-role.guard';
import { MobileSessionService } from '../session/mobile-session.service';

import { StaffOperationsService } from './staff-operations.service';

describe('Recorridos de trabajo y sesión de muestra', () => {
  let work: StaffOperationsService;
  let session: MobileSessionService;
  let hotel: HotelMobileService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    work = TestBed.inject(StaffOperationsService);
    session = TestBed.inject(MobileSessionService);
    hotel = TestBed.inject(HotelMobileService);
  });

  it('no permite cambios de trabajo desde el recorrido de huésped', () => {
    session.enter('huesped');
    expect(work.tableAction('M01', 'seat', 2)).toBe(false);
    expect(work.taskAction('HK-001', 'start')).toBe(false);
  });

  it('conserva separados el borrador de mesa y el carrito del huésped', () => {
    session.enter('mesero');
    work.adjust('M03', 3, 2);
    expect(work.draft('M03')[0].quantity).toBe(2);
    expect(work.draft('M02')).toHaveLength(0);
    expect(hotel.cartCount()).toBe(0);
  });

  it('recorre atención, entrega, cuenta y limpieza sin borrar comandas del turno', () => {
    session.enter('mesero');
    expect(work.tableAction('M01', 'seat', 3)).toBe(false);
    expect(work.tableAction('M01', 'seat', 2)).toBe(true);
    work.adjust('M01', 3, 1);
    const id = work.send('M01', 'Sin picante')!;
    expect(work.orderAction(id, 'deliver')).toBe(false);
    expect(work.tableAction('M01', 'bill')).toBe(false);
    expect(work.orderAction(id, 'prepare')).toBe(true);
    expect(work.orderAction(id, 'cancel')).toBe(false);
    expect(work.orderAction(id, 'ready')).toBe(true);
    expect(work.orderAction(id, 'deliver')).toBe(true);
    expect(work.tableAction('M01', 'bill')).toBe(true);
    expect(work.tableAction('M01', 'finish')).toBe(true);
    expect(work.tableAction('M01', 'clean')).toBe(true);
    expect(work.orders().find((item) => item.id === id)?.status).toBe('Entregado');
    expect(work.tables().find((item) => item.id === 'M01')?.visit).toBe(2);
  });

  it('respeta No molestar y exige el checklist antes de completar', () => {
    session.enter('camarista');
    expect(work.taskAction('HK-003', 'start')).toBe(false);
    expect(work.taskAction('HK-001', 'start')).toBe(true);
    expect(work.taskAction('HK-001', 'finish')).toBe(false);
    work.tasks()[0].checklist.forEach((_, index) => work.check('HK-001', index, true));
    expect(work.taskAction('HK-001', 'finish')).toBe(true);
    expect(work.tasks()[0].roomStatus).toBe('Lista para revisión');
  });

  it('completar un servicio de estadía no libera la habitación ocupada', () => {
    session.enter('camarista');
    work.taskAction('HK-002', 'start');
    work.tasks()[1].checklist.forEach((_, index) => work.check('HK-002', index, true));
    expect(work.taskAction('HK-002', 'finish')).toBe(true);
    expect(work.tasks()[1].roomStatus).toBe('Ocupada');
  });

  it('exige motivo para bloquear y reanudar y no cambia tareas sin conexión', () => {
    session.enter('camarista');
    expect(work.taskAction('HK-001', 'block', '')).toBe(false);
    expect(work.taskAction('HK-001', 'block', 'Falta ropa limpia')).toBe(true);
    hotel.online.set(false);
    expect(work.taskAction('HK-001', 'resume', 'Ya llegó la ropa limpia')).toBe(false);
    hotel.online.set(true);
    expect(work.taskAction('HK-001', 'resume', 'Ya llegó la ropa limpia')).toBe(true);
  });

  it('filtra los avisos por rol y limpia datos personales al cerrar sesión', () => {
    session.enter('mesero');
    work.tableAction('M02', 'attend');
    expect(work.visibleNotices()).toHaveLength(1);
    session.enter('camarista');
    expect(work.visibleNotices()).toHaveLength(0);
    hotel.profile.update((profile) => ({ ...profile, name: 'Persona de prueba' }));
    hotel.adjust(1, 1);
    session.logout();
    expect(hotel.cartCount()).toBe(0);
    expect(hotel.profile().name).toBe('Invitado');
    expect(session.active()).toBe(false);
  });

  it('dirige el acceso por rol y la sesión vencida a sus estados visuales', () => {
    const router = TestBed.inject(Router);
    const route = { data: { roles: ['mesero'] } } as unknown as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;
    const check = () => TestBed.runInInjectionContext(() => mobileRoleGuard(route, state));
    const initial = check();
    expect(initial instanceof UrlTree && router.serializeUrl(initial)).toBe('/login');
    session.enter('camarista');
    const denied = check();
    expect(denied instanceof UrlTree && router.serializeUrl(denied)).toBe('/access-denied');
    session.enter('mesero');
    expect(check()).toBe(true);
    session.expire();
    const expired = TestBed.runInInjectionContext(() => mobileSessionStateGuard(route, state));
    expect(expired instanceof UrlTree && router.serializeUrl(expired)).toBe('/session-expired');
  });
});
