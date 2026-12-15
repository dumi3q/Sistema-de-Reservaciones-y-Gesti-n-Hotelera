import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthSessionService } from './auth-session.service';
import { guestAreaGuard } from './auth.guards';

/** Evita que una sesión de trabajo se presente con la navegación de un huésped. */
describe('Separación de las áreas de cliente y personal', () => {
  for (const home of ['/explorar/inicio', '/explorar/restaurante', '/explorar/solicitudes']) {
    it('devuelve al trabajador a ' + home + ' al abrir una dirección pública', async () => {
      const restore = vi.fn().mockResolvedValue(undefined);
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          {
            provide: AuthSessionService,
            useValue: { restore, staff: () => true, home: () => home },
          },
        ],
      });
      const result = await TestBed.runInInjectionContext(() =>
        guestAreaGuard({} as never, {} as never),
      );
      expect(TestBed.inject(Router).serializeUrl(result as never)).toBe(home);
      expect(restore).toHaveBeenCalledOnce();
    });
  }
  it('permite al cliente y al invitado consultar la zona pública', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthSessionService,
          useValue: { restore: async () => {}, staff: () => false },
        },
      ],
    });
    expect(
      await TestBed.runInInjectionContext(() => guestAreaGuard({} as never, {} as never)),
    ).toBe(true);
  });
});
