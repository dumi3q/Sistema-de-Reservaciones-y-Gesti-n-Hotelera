import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { ApiEnvelope } from '../../../../../ContratosFrontend/auth.models';
import { apiFailure, ApiFailure } from '../../../../../ContratosFrontend/api-error';
import { API_BASE_URL } from './api-config';

/** Transporte para los módulos que se irán conectando; distingue objetos directos y sobres. */
@Injectable({ providedIn: 'root' })
export class ApiClientService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL).replace(/\/$/, '');

  /** Ejecuta una operación de la API y normaliza sus errores sin registrar datos personales. */
  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    try {
      const result = await firstValueFrom(
        this.http.request<T | ApiEnvelope<T>>(method, this.base + '/' + path.replace(/^\//, ''), {
          body,
        }),
      );
      if (result && typeof result === 'object' && 'success' in result) {
        const envelope = result as ApiEnvelope<T>;
        if (!envelope.success) throw new ApiFailure(400, envelope.error);
        return envelope.data;
      }
      return result as T;
    } catch (error) {
      throw apiFailure(error);
    }
  }
}
