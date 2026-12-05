// CI/CD con EAS Workflows (`.eas/workflows/`): los corre Expo en su nube, como los builds. Son del usuario (semillas,
// como eas.json): se ajustan a cómo trabaja el equipo. docs/expo/10-ci-cd.md explica cada uno.
//
//   - checks.yml: cada pull request pasa typecheck, lint, tests, el export web y la aceptación web (Playwright).
//   - e2e.yml: cada push a main busca un build e2e con la misma huella nativa (fingerprint); si lo hay solo le cambia
//     el JavaScript (repack), si no lo compila; corre los flujos de Maestro contra el servidor de mocks en el mismo
//     equipo y, si pasan, publica el JavaScript para los builds de preview (EAS Update, canal preview).
//   - release.yml: una etiqueta v* compila producción y la sube a las tiendas.
//   - hotfix.yml: a mano, una actualización de producción al 10 % de los teléfonos.
//
// e2e solo en Android: el emulador no necesita cuenta de Apple; iOS (simulador) se añade igual.

import { MAESTRO_DIR, MOCKS_PORT } from '@feel-system/feel-core/gen';
import { seed } from './render.js';

export const WORKFLOWS_DIR = '.eas/workflows';

const checks = `# Quality gate of every pull request: typecheck, lint, unit tests, web export and the acceptance of the spec in a
# phone-sized Chromium. The same as \`npm run check\` and \`npm run accept\` on your computer.
# On demand, with this folder as it is: npm run workflow:checks. See docs/expo/10-ci-cd.md.
name: Checks

on:
  pull_request:
    branches: ['main']

jobs:
  checks:
    name: Typecheck, lint, tests and web acceptance
    steps:
      - uses: eas/checkout
      - uses: eas/install_node_modules
      - name: Typecheck, lint, unit tests and web export
        run: npm run check
      - name: Acceptance on the web (Playwright)
        run: |
          npx playwright install --with-deps chromium
          npm run accept
`;

const e2e = `# The acceptance of the spec on Android (Maestro), then the JavaScript to the preview builds (EAS Update).
# On every push to main; on demand: npm run workflow:e2e. See docs/expo/10-ci-cd.md.
#
# The e2e build (profile e2e of eas.json) is the preview app wired to the mock server. A native build is only made
# when the native side changed: the fingerprint finds an e2e build with the same native code and only its
# JavaScript is replaced (repack), which takes minutes instead of a full build.
name: E2E

on:
  push:
    branches: ['main']

jobs:
  fingerprint:
    name: Fingerprint of the native code
    type: fingerprint
    environment: preview
    env:
      APP_VARIANT: preview
      EXPO_PUBLIC_E2E: 'true'

  get_android_build:
    name: Find an e2e build with that fingerprint
    needs: [fingerprint]
    type: get-build
    params:
      platform: android
      profile: e2e
      fingerprint_hash: \${{ needs.fingerprint.outputs.android_fingerprint_hash }}

  repack_android:
    name: Repack it with this JavaScript
    needs: [get_android_build]
    if: \${{ needs.get_android_build.outputs.build_id }}
    type: repack
    params:
      build_id: \${{ needs.get_android_build.outputs.build_id }}

  build_android:
    name: Build the e2e app
    needs: [get_android_build]
    if: \${{ !needs.get_android_build.outputs.build_id }}
    type: build
    params:
      platform: android
      profile: e2e

  maestro_android:
    name: Maestro on an Android emulator
    after: [repack_android, build_android]
    type: maestro
    # The Android emulator needs a worker with nested virtualization.
    runs_on: linux-medium-nested-virtualization
    params:
      build_id: \${{ needs.repack_android.outputs.build_id || needs.build_android.outputs.build_id }}
      flow_path: ['${MAESTRO_DIR}']
      record_screen: true
    hooks:
      before_maestro_tests:
        # The stateful mock server of the acceptance, on this worker: the emulator sees it at 10.0.2.2:${MOCKS_PORT}.
        - name: Start the mock server
          run: |
            nohup node accept/mock-server.mjs > mock-server.log 2>&1 &
            for i in $(seq 1 30); do curl -sf -X POST http://localhost:${MOCKS_PORT}/__feel/reset > /dev/null && break; sleep 1; done

  update_preview:
    name: JavaScript to the preview builds (EAS Update)
    needs: [maestro_android]
    type: update
    environment: preview
    params:
      channel: preview
`;

const release = `# A release: tag a commit with v<version> (git tag v1.2.0 && git push --tags) to build the production apps and send
# them to TestFlight and the internal track of Google Play (submit.production of eas.json). See docs/expo/10-ci-cd.md.
# iOS needs the Apple Developer Program (docs/expo/05-store-accounts.md): until then, delete its two jobs.
name: Release

on:
  push:
    tags: ['v*']

jobs:
  build_android:
    name: Build for Google Play
    type: build
    params:
      platform: android
      profile: production

  build_ios:
    name: Build for the App Store
    type: build
    params:
      platform: ios
      profile: production

  submit_android:
    name: Submit to Google Play
    needs: [build_android]
    type: submit
    params:
      build_id: \${{ needs.build_android.outputs.build_id }}

  submit_ios:
    name: Submit to TestFlight
    needs: [build_ios]
    type: submit
    params:
      build_id: \${{ needs.build_ios.outputs.build_id }}
`;

const hotfix = `# A JavaScript-only fix for the store apps, without going through the stores: an EAS Update to the production channel
# for 10% of the phones. Watch it in expo.dev (Updates, and Insights), then raise it with
#   npx eas-cli@latest update:edit --rollout-percentage 100
# or undo it with npx eas-cli@latest update:rollback. Native changes never go this way: they need a release.
# Run it from expo.dev (Workflows) or: npx eas-cli@latest workflow:run .eas/workflows/hotfix.yml
name: Hotfix

on:
  workflow_dispatch: {}

jobs:
  update_production:
    name: Update production (10% of the phones)
    type: update
    environment: production
    params:
      channel: production
      rollout_percentage: 10
`;

export function workflowFiles() {
  return [
    seed(`${WORKFLOWS_DIR}/checks.yml`, checks),
    seed(`${WORKFLOWS_DIR}/e2e.yml`, e2e),
    seed(`${WORKFLOWS_DIR}/release.yml`, release),
    seed(`${WORKFLOWS_DIR}/hotfix.yml`, hotfix)
  ];
}
