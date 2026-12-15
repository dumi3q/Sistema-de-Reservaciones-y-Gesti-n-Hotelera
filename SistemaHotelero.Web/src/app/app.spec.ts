import { Subject } from 'rxjs';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
describe('App', () => {
  it('contains the route outlet', async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
  });
});

describe('Recuperación de navegación', () => {
  it('muestra un error de navegación y lo retira tras una navegación correcta', () => {
    const events = new Subject();
    TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: { events } }] });
    const app = TestBed.runInInjectionContext(() => new App());
    events.next(
      new NavigationError(
        1,
        '/visitar/habitaciones',
        new Error('Failed to fetch dynamically imported module'),
      ),
    );
    expect(app.navigationFailure()).toContain('No se pudo abrir');
    events.next(new NavigationEnd(2, '/visitar', '/visitar'));
    expect(app.navigationFailure()).toBe('');
  });
});
