import { HttpClient } from '@angular/common/http';
import { DOCUMENT, inject } from '@angular/core';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import { type OperationParams, operationUrl, toApiError } from './http';

export type DownloadFn = (path: string, params: OperationParams, filename: string) => Promise<void>;

/**
 * Saves what an operation returns as a file, named as the server says (Content-Disposition) or by filename.
 * Fails with an ApiError like the typed client.
 */
export function injectDownload(): DownloadFn {
  const http = inject(HttpClient);
  const document = inject(DOCUMENT);
  return async (path, params, filename) => {
    const target = operationUrl(path, params);
    const response = await firstValueFrom(
      http
        .get(target.url, { params: target.params, credentials: 'include', observe: 'response', responseType: 'blob' })
        .pipe(catchError((error: unknown) => throwError(() => toApiError(error)))),
    );
    const named = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(response.headers.get('content-disposition') ?? '');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(response.body ?? new Blob());
    link.download = named ? decodeURIComponent(named[1] ?? filename) : filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
  };
}
