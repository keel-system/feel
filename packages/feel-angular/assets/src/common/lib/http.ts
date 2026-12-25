import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { type Observable, catchError, firstValueFrom, fromEvent, map, switchMap, takeUntil, throwError, timeout } from 'rxjs';
import { env } from './env';

/** Every request is aborted after this long, besides when its query is cancelled. */
const TIMEOUT_MS = 30_000;

/** Absolute base URL of the backend APIs: a relative base (/api) resolves against the page origin. */
export const API_BASE_URL = new URL(env.apiBaseUrl, globalThis.location?.origin ?? 'http://localhost').href.replace(/\/$/, '');

/** Absolute URL of a contract path, for mocks and tests: apiUrl('/products/:id'). */
export const apiUrl = (path: string): string => `${API_BASE_URL}${path}`;

/** A response outside 2xx. `body` is the parsed error payload of the contract, when there is one. */
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown, statusText = '') {
    super(`HTTP ${status}${statusText ? ` ${statusText}` : ''}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

/** HTTP status of a failed request; undefined for network failures and timeouts. */
export const statusOf = (error: unknown): number | undefined => (error instanceof ApiError ? error.status : undefined);

type SuccessStatus = 200 | 201 | 202 | 203 | 204 | 205 | 206 | '2XX';
type BodyOf<R> = R extends { content: infer C } ? C[keyof C] : undefined;
/** Data of the successful response of an operation; `undefined` when it answers without a body (204). */
export type ApiData<O> = O extends { responses: infer R } ? BodyOf<R[keyof R & SuccessStatus]> : unknown;

/** The params of an operation, by where they go. */
export interface OperationParams {
  path?: object;
  query?: object;
  header?: object;
  cookie?: object;
}

export interface RequestOptions {
  params?: OperationParams;
  body?: unknown;
  /** The body is sent as multipart/form-data. */
  multipart?: boolean;
  signal?: AbortSignal;
}

/** The URL of an operation: path params in their place; a list in the query, as a repeated param. */
export function operationUrl(path: string, { path: values = {}, query = {} }: OperationParams = {}): { url: string; params: HttpParams } {
  const filled = path.replace(/\{([^}]+)\}/g, (_, name: string) => encodeURIComponent(String((values as Record<string, unknown>)[name] ?? '')));
  let params = new HttpParams();
  const append = (key: string, value: unknown): void => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) for (const item of value) append(key, item);
    else if (typeof value === 'object') for (const [field, item] of Object.entries(value)) append(`${key}[${field}]`, item);
    else params = params.append(key, String(value));
  };
  for (const [key, value] of Object.entries(query)) append(key, value);
  return { url: apiUrl(filled), params };
}

/** multipart/form-data body: files as-is, arrays as repeated fields. */
export function formData(body: unknown): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(body ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item === undefined || item === null) continue;
      form.append(key, item instanceof Blob ? item : typeof item === 'object' ? JSON.stringify(item) : String(item));
    }
  }
  return form;
}

/** A failed response as an ApiError; a request that got no answer (offline, timeout) keeps its own error. */
export const toApiError = (error: unknown): unknown =>
  error instanceof HttpErrorResponse && error.status > 0 ? new ApiError(error.status, error.error ?? null, error.statusText) : error;

/** Ends with the reason of the signal when it aborts, which cancels the request. */
export function abortedBy<T>(signal: AbortSignal | undefined) {
  return (source: Observable<T>): Observable<T> =>
    signal ? source.pipe(takeUntil(fromEvent(signal, 'abort').pipe(switchMap(() => throwError(() => signal.reason as unknown))))) : source;
}

/** What HttpClient does not do by itself: errors with their contract payload, a timeout and the signal of a query. */
@Injectable({ providedIn: 'root' })
export class ApiHttp {
  readonly #http = inject(HttpClient);

  request<T>(method: string, path: string, { params, body, multipart = false, signal }: RequestOptions = {}): Promise<T> {
    const target = operationUrl(path, params);
    const headers = Object.fromEntries(
      Object.entries(params?.header ?? {})
        .filter(([, value]) => value !== undefined && value !== null)
        .map(([key, value]) => [key, String(value)]),
    );
    return firstValueFrom(
      this.#http
        .request<T>(method, target.url, {
          params: target.params,
          headers,
          body: multipart ? formData(body) : body,
          credentials: /* credentials */ 'same-origin',
          observe: 'response',
          responseType: 'json',
        })
        .pipe(
          timeout(TIMEOUT_MS),
          abortedBy(signal),
          map((response) => (response.status === 204 ? undefined : response.body) as T),
          catchError((error: unknown) => throwError(() => toApiError(error))),
        ),
    );
  }
}
