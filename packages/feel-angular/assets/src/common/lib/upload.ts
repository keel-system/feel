import { inject } from '@angular/core';
import { SessionStore } from '../stores/session.store';
import { ApiError, apiUrl } from './http';

export type UploadFn = (method: string, path: string, field: string, file: File, onProgress?: (fraction: number) => void) => Promise<object | null>;

/**
 * Uploads one file as multipart/form-data (the part `field`) to an operation of the contract, reporting progress
 * from 0 to 1, and resolves its JSON response. Fails with an ApiError like the typed client. With XMLHttpRequest: the
 * fetch behind HttpClient does not report the progress of an upload.
 */
export function injectUpload(): UploadFn {
  const session = inject(SessionStore);
  return (method, path, field, file, onProgress) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, apiUrl(path));
      xhr.withCredentials = true;
      const token = session.token();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(event.loaded / event.total);
      };
      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new ApiError(xhr.status, null, xhr.statusText));
          return;
        }
        try {
          resolve(xhr.responseText ? (JSON.parse(xhr.responseText) as object) : null);
        } catch {
          resolve(null);
        }
      };
      xhr.onerror = () => reject(new ApiError(0, null, 'network error'));
      const body = new FormData();
      body.append(field, file);
      xhr.send(body);
    });
}
