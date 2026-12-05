// Las notificaciones push (`mobile.push`, D11): `src/notifications/push.gen.ts` pide el permiso cuando lo dice el
// diseño (`ask`), obtiene el token de Expo Push del dispositivo, lo registra en el backend con la operación de
// `register` y lo borra al cerrar la sesión (`unregister`); tocar una notificación abre la ruta de su `data.url`.
// El envío es del backend, con el servicio de Expo Push (docs/expo/09-push.md).

import { camelCase } from '@feel-system/feel-core/gen';
import { HEADER, generated, str } from './render.js';

export const PUSH_FILE = 'src/notifications/push.gen.ts';

/** Las notificaciones push con sus operaciones resueltas, o null si el diseño no las declara. */
export function pushOf(model) {
  const push = model.mobile?.push;
  const register = push ? model.operations.get(push.register) : null;
  if (!register) return null;
  return { ...push, ops: { register, unregister: push.unregister ? (model.operations.get(push.unregister) ?? null) : null } };
}

const api = (op) => `${camelCase(op.service)}Api`;

/**
 * La llamada con el token donde la operación lo recibe (en la ruta, `{token}`, o en el cuerpo) y la plataforma si
 * su cuerpo la declara. La validación (CHK-MOBILE-PUSH) ya exige que lo reciba en algún sitio.
 */
function call(op) {
  const props = op.body?.properties ?? [];
  const inPath = op.pathParams.includes('token');
  const fields = [props.includes('token') ? 'token' : null, props.includes('platform') ? "platform: Platform.OS as 'ios' | 'android'" : null].filter(Boolean);
  const init = [inPath ? 'params: { path: { token } }' : null, fields.length ? `body: { ${fields.join(', ')} }` : null].filter(Boolean);
  return `request(${api(op)}.${op.method}(${str(op.path)}${init.length ? `, { ${init.join(', ')} }` : ''}))`;
}

const ASK = {
  signIn: 'when the session opens (mobile.push.ask: signIn): the backend knows whose phone it is',
  launch: 'when the app starts (mobile.push.ask: launch)',
  manual: 'when a screen asks for it (mobile.push.ask: manual): call registerForPush() from it'
};

export function pushFiles(model) {
  const push = pushOf(model);
  if (!push) return [];
  const { register, unregister } = push.ops;
  const services = [...new Set([register, unregister].filter(Boolean).map((op) => op.service))].sort();
  const signIn = push.ask === 'signIn';
  const imports = [
    "import Constants from 'expo-constants';",
    "import * as Device from 'expo-device';",
    "import * as Notifications from 'expo-notifications';",
    "import { AndroidImportance } from 'expo-notifications';",
    "import { router, type Href } from 'expo-router';",
    "import { useEffect } from 'react';",
    "import { Platform } from 'react-native';",
    ...services.map((service) => `import { ${camelCase(service)}Api } from '../api/${service}/client.gen';`),
    "import { request } from '../common/lib/http';",
    signIn ? "import { useSessionStore } from '../common/stores/session.store';" : null
  ].filter(Boolean);
  const registration =
    push.ask === 'manual'
      ? ''
      : signIn
        ? `  const user = useSessionStore((state) => state.user);
  useEffect(() => {
    if (user) void registerForPush();
  }, [user]);
`
        : `  useEffect(() => {
    void registerForPush();
  }, []);
`;
  return [
    generated(
      PUSH_FILE,
      `${HEADER(model.name)}// Push notifications (mobile.push). The permission is asked ${ASK[push.ask]}.
// Sending is the backend's job, through the Expo Push service: see docs/expo/09-push.md.
${imports.join('\n')}

/** Push needs a real phone and a native build: not the web, an iOS simulator or an emulator without Google Play. */
const SUPPORTED = Platform.OS !== 'web' && Device.isDevice;

if (Platform.OS !== 'web') {
  // A notification that arrives while the app is open shows like one that arrives while it is closed.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** The token this run of the app registered with the backend${unregister ? ' (removed again on sign-out)' : ''}. */
let registered: string | null = null;

export type PushStatus = 'registered' | 'denied' | 'unavailable' | 'failed';

const warn = (message: string, error?: unknown) => {
  if (__DEV__) console.warn(\`[push] \${message}\`, error ?? '');
};

/**
 * Asks for the permission (the system asks only once and remembers the answer), gets the Expo push token of this
 * phone and registers it with the backend (${push.register}). Never throws: it says what happened.
 */
export async function registerForPush(): Promise<PushStatus> {
  if (!SUPPORTED) return 'unavailable';
  try {
    if (Platform.OS === 'android') {
      // Android 13+ shows the permission prompt only once a channel exists.
      await Notifications.setNotificationChannelAsync('default', { name: 'Notifications', importance: AndroidImportance.DEFAULT });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return 'denied';
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      warn('no EAS project id: run \`npx eas-cli@latest init\` (docs/expo/02-development-build.md)');
      return 'unavailable';
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    // To try it by hand: paste it in expo.dev/notifications (docs/expo/09-push.md).
    if (__DEV__) console.log('[push] token', token);
    if (token !== registered) {
      await ${call(register)};
      registered = token;
    }
    return 'registered';
  } catch (error) {
    // On Android without google-services.json (docs/expo/09-push.md) the token cannot be created.
    warn('registration failed', error);
    return 'failed';
  }
}
${
  unregister
    ? `
/** Removes this phone from the backend (${push.unregister}) before the session closes: nobody else gets its notifications. */
export async function unregisterFromPush(): Promise<void> {
  const token = registered;
  if (!token) return;
  registered = null;
  try {
    await ${call(unregister)};
  } catch (error) {
    warn('unregistration failed', error);
  }
}
`
    : ''
}
/** A tap on a notification opens the route in its data.url ("/orders/42"), with the same guards as a link. */
function open(response: Notifications.NotificationResponse | null): void {
  if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const url = response.notification.request.content.data?.url;
  if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) router.push(url as Href);
}

/** Mounted once in the root layout: registers this phone ${push.ask === 'manual' ? 'when a screen asks (registerForPush)' : ASK[push.ask].split(' (')[0]} and opens tapped notifications. */
export function PushNotifications(): null {
${registration}  useEffect(() => {
    if (!SUPPORTED) return;
    // The app opened from a notification (it was closed): open its route once.
    open(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);
  return null;
}
`
    )
  ];
}
