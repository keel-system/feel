// La ruta de aprendizaje de Expo (docs/expo/ del proyecto, en inglés): assets/docs/expo/*.md con los datos de la
// app. Son del generador: crecen con cada incremento de PLAN-FEEL-EXPO.md y --refresh los actualiza.

import fs from 'node:fs';
import path from 'node:path';
import { assetsDir } from '../lib/assets.js';
import { SDK } from '../lib/stack-catalog.js';
import { generated } from './render.js';

const DIR = path.join(assetsDir, 'docs', 'expo');

export function docsFiles(model, stack) {
  const values = {
    app: model.name,
    title: model.app.title,
    appId: stack.appId,
    sdk: String(SDK.expo),
    reactNative: SDK.reactNative,
    node: SDK.node
  };
  return fs
    .readdirSync(DIR)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => {
      const content = fs.readFileSync(path.join(DIR, name), 'utf8').replace(/\{\{(\w+)\}\}/g, (match, key) => values[key] ?? match);
      return generated(`docs/expo/${name}`, content);
    });
}
