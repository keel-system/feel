// Páginas (E5). La lógica es la de feel-react (`pageHook` de feel-react/shared con la plataforma Expo): por página,
// use-<página>.gen.ts (generado) con un hook por sección, y su vista sembrada <página>-screen.tsx (del agente),
// compuesta con los renderers de src/common/sections. Con ellas, lo que esos hooks importan y depende de la
// plataforma, con la misma API que en feel-react: la cabecera de la pantalla (document.ts), cerrar la sesión, las
// columnas elegidas (ui.store.ts), descargas, subidas, tiempo real y el archivo elegido de un formulario. Y lo que no
// depende de ella (schema de formularios, textos, auth, errores, flags y analítica), tal cual.

import {
  AUTH_FILE,
  ANALYTICS_FILE,
  DOCUMENT_FILE,
  ERRORS_FILE,
  SIGN_OUT_FILE,
  analyticsLib,
  authLibFile,
  authOf,
  customSectionFiles,
  errorsLib,
  featuresLib,
  pageHook,
  pageNeeds,
  pageSupportFiles,
  pageView,
  rebrand,
  signedOutPath,
  usesFeatures,
  usesTracking
} from '@feel-system/feel-react/shared';
import { allFields } from '@feel-system/feel-core/gen';
import { EXPO_PLATFORM, PICKED_FILE_LIB } from './platform.js';
import { pushOf } from './push.js';
import { HEADER, generated, screenComponent, screenFile, seed, str } from './render.js';

export { AUTH_FILE, ERRORS_FILE };
export const UI_STORE_FILE = 'src/common/stores/ui.store.ts';
export const DOWNLOAD_FILE = 'src/common/lib/download.ts';
export const UPLOAD_FILE = 'src/common/lib/upload.ts';
export const REALTIME_FILE = 'src/common/lib/realtime.ts';

/** Lo que emiten los renderizadores compartidos lleva la cabecera de feel-react: se cambia por la de feel-expo. */
const expo = (model, files) => rebrand(files.filter(Boolean), model.name, 'feel-expo');

/** La cabecera nativa de cada pantalla: su título (el del documento en la web) y, si lo hay, el de la miga. */
function documentFile(model) {
  return generated(
    DOCUMENT_FILE,
    `${HEADER(model.name)}import { useNavigation } from 'expo-router';
import { useEffect } from 'react';

/** A template of the spec with its values: fillTemplate('Order {item.number}', { 'item.number': '42' }). */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\\{([^{}]+)\\}/g, (_, key: string) => values[key.trim()] ?? '');
}

/**
 * While the screen is shown: the title of its native header (and of the browser tab on the web). A phone has no
 * breadcrumb, so the text of the breadcrumb (the record on screen) wins over the title of the page.
 */
export function usePageHead(title: string, crumb: string | null = null): void {
  const navigation = useNavigation();
  useEffect(() => {
    navigation.setOptions({ title: crumb || title });
  }, [navigation, title, crumb]);
}
`
  );
}

function signOutFile(model) {
  const auth = authOf(model);
  // El teléfono se borra del backend antes de cerrar la sesión (la llamada la necesita): a nadie más le llegan sus avisos.
  const unregister = Boolean(auth && pushOf(model)?.ops.unregister);
  return generated(
    SIGN_OUT_FILE,
    `${HEADER(model.name)}import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
${auth ? "import { signOut } from '../lib/auth.gen';" : "import { useSessionStore } from '../stores/session.store';"}${unregister ? "\nimport { unregisterFromPush } from '../../notifications/push.gen';" : ''}

/** Where signing out lands: ${model.routing.login ? 'routing.login' : 'the home page'}. */
const SIGNED_OUT_PATH = ${str(signedOutPath(model))};

/** Signs out${auth?.ops.signOut ? ` (${auth.signOut})` : ''}, drops the cached data of that user and leaves the screen. */
export function useSignOut(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    ${unregister ? 'await unregisterFromPush();\n    ' : ''}${auth ? 'await signOut();' : 'useSessionStore.getState().signOut();'}
    queryClient.clear();
    router.replace(SIGNED_OUT_PATH as Href);
  };
}
`
  );
}

/** Las preferencias de la interfaz que leen los hooks: las columnas que cada usuario muestra en cada tabla. */
function uiStoreFile(model) {
  return generated(
    UI_STORE_FILE,
    `${HEADER(model.name)}import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { appStorage } from '../lib/storage';

export interface UiState {
  /** Columns the user chose to show, per table ("<module>/<page>#<section>"). */
  columns: Record<string, string[]>;
  setColumns: (table: string, fields: string[]) => void;
}

/** Interface preferences, kept on the device (MMKV). Select single fields: useUiStore((s) => s.columns). */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      columns: {},
      setColumns: (table, fields) => set((state) => ({ columns: { ...state.columns, [table]: fields } })),
    }),
    { name: '${model.name}.ui', storage: createJSONStorage(() => appStorage), partialize: (state) => ({ columns: state.columns }) },
  ),
);
`
  );
}

function downloadFile(model) {
  return generated(
    DOWNLOAD_FILE,
    `${HEADER(model.name)}import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { useSessionStore } from '../stores/session.store';
import { ApiError, apiUrl } from './http';

/** The params of an operation, as the typed client takes them. */
interface DownloadParams {
  path?: Record<string, unknown>;
  query?: Record<string, unknown>;
}

function urlOf(path: string, params: DownloadParams): string {
  const filled = path.replace(/\\{([^}]+)\\}/g, (_, name: string) => encodeURIComponent(String(params.path?.[name] ?? '')));
  const query = Object.entries(params.query ?? {}).flatMap(([key, value]) =>
    (Array.isArray(value) ? value : [value])
      .filter((item) => item !== undefined && item !== null && item !== '')
      .map((item) => \`\${encodeURIComponent(key)}=\${encodeURIComponent(String(item))}\`),
  );
  return \`\${apiUrl(filled)}\${query.length ? \`?\${query.join('&')}\` : ''}\`;
}

/**
 * Saves what an operation returns as a file named \`filename\`: on a phone it is downloaded to the cache and handed
 * to the share sheet (save to Files, send, open with…); on the web the browser downloads it. Fails with an ApiError
 * like the typed client.
 */
export async function downloadFile(path: string, params: DownloadParams, filename: string): Promise<void> {
  const token = useSessionStore.getState().token;
  const headers: Record<string, string> = token ? { Authorization: \`Bearer \${token}\` } : {};
  const url = urlOf(path, params);
  if (Platform.OS === 'web') {
    const response = await fetch(url, { credentials: 'include', headers });
    if (!response.ok) throw new ApiError(response.status, null, response.statusText);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
    return;
  }
  let file: File;
  try {
    file = await File.downloadFileAsync(url, new File(Paths.cache, filename), { headers, idempotent: true });
  } catch (error) {
    throw new ApiError(0, null, error instanceof Error ? error.message : 'download failed');
  }
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri);
}
`
  );
}

function uploadFile(model) {
  return generated(
    UPLOAD_FILE,
    `${HEADER(model.name)}import { Platform } from 'react-native';
import type { PickedFile } from '../sections/section-types';
import { useSessionStore } from '../stores/session.store';
import { ApiError, apiUrl } from './http';

/**
 * Uploads one picked file as multipart/form-data (the part \`field\`) to an operation of the contract, reporting
 * progress from 0 to 1, and resolves its JSON response. Fails with an ApiError like the typed client.
 */
export async function uploadFile(method: string, path: string, field: string, file: PickedFile, onProgress?: (fraction: number) => void): Promise<object | null> {
  const body = new FormData();
  if (Platform.OS === 'web') body.append(field, await (await fetch(file.uri)).blob(), file.name);
  // React Native sends a part from the file on the device: { uri, name, type }.
  else body.append(field, { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream' } as unknown as Blob);
  return new Promise((resolve, reject) => {
    // XHR, not fetch: fetch does not report the progress of an upload.
    const xhr = new XMLHttpRequest();
    xhr.open(method, apiUrl(path));
    xhr.withCredentials = true;
    const token = useSessionStore.getState().token;
    if (token) xhr.setRequestHeader('Authorization', \`Bearer \${token}\`);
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
    xhr.send(body);
  });
}
`
  );
}

function realtimeFile(model) {
  return generated(
    REALTIME_FILE,
    `${HEADER(model.name)}import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { fetch } from 'expo/fetch';
import { useEffect, useRef } from 'react';
import { useSessionStore } from '../stores/session.store';
import { apiUrl } from './http';

/** How long to wait before opening a dropped stream again. */
const RETRY_MS = 3_000;

type Listener = (event: string) => void;

/** One stream per path, shared by the sections that listen to it and closed when the last one leaves. */
const streams = new Map<string, { listeners: Set<Listener>; abort: AbortController }>();

/** Reads server-sent events (text/event-stream) from a streaming fetch and calls \`onEvent\` with each event name. */
async function read(path: string, signal: AbortSignal, onEvent: Listener): Promise<void> {
  const token = useSessionStore.getState().token;
  const response = await fetch(apiUrl(path), {
    headers: { Accept: 'text/event-stream', ...(token ? { Authorization: \`Bearer \${token}\` } : {}) },
    signal,
  });
  if (!response.ok || !response.body) throw new Error(\`stream \${path}: \${response.status}\`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let event = 'message';
  let data = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    let end = buffer.indexOf('\\n');
    while (end >= 0) {
      const line = buffer.slice(0, end).replace(/\\r$/, '');
      buffer = buffer.slice(end + 1);
      if (line === '') {
        if (data) onEvent(event);
        event = 'message';
        data = false;
      } else if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data = true;
      end = buffer.indexOf('\\n');
    }
  }
}

function open(path: string) {
  const abort = new AbortController();
  const stream = { listeners: new Set<Listener>(), abort };
  const loop = async () => {
    while (!abort.signal.aborted) {
      try {
        await read(path, abort.signal, (event) => stream.listeners.forEach((listener) => listener(event)));
      } catch {
        // Dropped (or the server is down): wait and open it again while someone listens.
      }
      if (!abort.signal.aborted) await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  };
  void loop();
  streams.set(path, stream);
  return stream;
}

/**
 * Server-sent events on \`path\` (relative to the API base URL), read with expo/fetch: each \`event\` marks these
 * queries stale, so the ones on screen fetch again. The event only says that something changed; the data comes from
 * the usual read. Unlike the browser's EventSource, the stream carries the session token.
 */
export function useRealtime(path: string, event: string, queryKeys: readonly QueryKey[]): void {
  const queryClient = useQueryClient();
  const keys = useRef(queryKeys);
  useEffect(() => {
    keys.current = queryKeys;
  });
  useEffect(() => {
    const stream = streams.get(path) ?? open(path);
    const listener: Listener = (name) => {
      if (name !== event) return;
      for (const queryKey of keys.current) void queryClient.invalidateQueries({ queryKey });
    };
    stream.listeners.add(listener);
    return () => {
      stream.listeners.delete(listener);
      if (stream.listeners.size === 0) {
        stream.abort.abort();
        streams.delete(path);
      }
    };
  }, [path, event, queryClient]);
}
`
  );
}

/** El schema de un archivo elegido en el teléfono (un campo file que viaja en el cuerpo del formulario). */
function pickedFileLib(model) {
  return generated(
    PICKED_FILE_LIB,
    `${HEADER(model.name)}import { z } from 'zod';
import type { PickedFile } from '../sections/section-types';

const isPickedFile = (value: unknown): value is PickedFile =>
  typeof value === 'object' && value !== null && typeof (value as { uri?: unknown }).uri === 'string';

/** A file picked on the device (document or image picker); \`error\`: the message when there is none. */
export const pickedFile = (error?: string) => z.custom<PickedFile>(isPickedFile, error ? { error } : undefined);
`
  );
}

/** Dónde conectar el proveedor de analítica (del agente). */
function analyticsAdapter() {
  return seed(
    ANALYTICS_FILE,
    `/**
 * Where the tracked events go (track in the spec): connect your analytics provider here, e.g.
 * \`posthog.capture(event, props)\` or the Firebase Analytics \`logEvent\`. analytics.gen.ts calls it for every event;
 * until you connect one, events only reach the feel:track event on the web.
 */
export function sendEvent(event: string, props: Readonly<Record<string, unknown>>): void {
  void event;
  void props;
}
`
  );
}

/** ¿Algún formulario lleva un archivo en su cuerpo (campo file sin upload.operation)? */
const sendsFiles = (model) =>
  model.pages.some((page) =>
    [...(page.spec.sections ?? []), ...(page.spec.modals ?? []).flatMap((m) => m.sections ?? [])].some((section) =>
      allFields(section.fields).some((f) => f.widget === 'file' && !f.upload?.operation)
    )
  );

/** Qué piezas de plataforma piden las páginas (y con ellas, qué dependencias opcionales instala el proyecto). */
export function pageUses(model) {
  const needs = pageNeeds(model);
  return { ...needs, files: needs.upload || sendsFiles(model) };
}

export function pageFiles(model) {
  const files = [];
  for (const page of model.pages) {
    const { file, hooks } = pageHook(model, page, { platform: EXPO_PLATFORM });
    files.push(file, pageView(model, page, hooks, { platform: EXPO_PLATFORM, file: screenFile(page), component: screenComponent(page) }));
    files.push(...customSectionFiles(model, page, hooks, { platform: EXPO_PLATFORM }));
  }
  const uses = pageUses(model);
  files.push(
    ...pageSupportFiles(model),
    authLibFile(model),
    model.errors ? errorsLib(model) : null,
    usesFeatures(model) ? featuresLib(model, { envVar: 'EXPO_PUBLIC_FEATURES', override: 'the list in the browser storage (web only)' }) : null,
    usesTracking(model) ? analyticsLib(model) : null
  );
  return [
    ...expo(model, files),
    documentFile(model),
    signOutFile(model),
    ...(uses.columns ? [uiStoreFile(model)] : []),
    ...(uses.download ? [downloadFile(model)] : []),
    ...(uses.upload ? [uploadFile(model)] : []),
    ...(uses.realtime ? [realtimeFile(model)] : []),
    ...(sendsFiles(model) ? [pickedFileLib(model)] : []),
    ...(usesTracking(model) ? [analyticsAdapter()] : [])
  ];
}
