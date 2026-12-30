// El inventario de TODO(feel) (src/lib/todos.js): cada tipo reconoce el texto que emite su sitio del generador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { KINDS, todoInventory, todoKind } from '../src/lib/todos.js';

// Un ejemplo por tipo, con la línea tal como la emite el generador.
const SAMPLES = {
  'auth-operation-args': 'me: getMe /* TODO(feel): identity.getMe needs path params or a body the session cannot give */',
  'i18n-untranslated': '// TODO(feel): translate the texts of "ja": they are in English.',
  'region-notifications': '{/* TODO(feel): region "alerts" — notifications, with nothing to show (errors.offline is not banner) */}',
  'region-custom': '{/* TODO(feel): region "promo" — banner */}',
  'unresolved-args': '// TODO(feel): resolve path.id (not derivable from the spec).',
  'action-is-read': '// TODO(feel): catalog.getProduct is a read: run it from the view.',
  'action-needs': '// TODO(feel): no operation yet (needs): wire it when its contract arrives.',
  optimistic: '// TODO(feel): optimistic: no rows of this section to change at once (no read, or rows without an id).',
  'client-state': '// TODO(feel): to: state.cart no es una lista (add añade y quita elementos).',
  'download-needs': '// TODO(feel): no operation yet (needs): wire the download when its contract arrives.',
  'upload-path-params': "upload: () => Promise.reject(new Error('TODO(feel): files.upload takes path params: upload it from the view'))",
  'options-not-query': 'options: [] /* TODO(feel): options from catalog.createProduct */',
  'options-no-collection': 'options: [] /* TODO(feel): catalog.getProduct returns no collection */',
  'rows-no-collection': '  // TODO(feel): catalog.getStats returns no collection in its example: point rows at it.',
  'record-not-single': '  // TODO(feel): catalog.listProducts does not return one record: pick it from the response.',
  'rows-no-operation': '  // TODO(feel): no operation: the rows come from the agent.',
  'record-no-operation': '  // TODO(feel): no operation yet (needs): the record comes from the agent.',
  'points-no-operation': '  // TODO(feel): no operation: the points come from the agent.',
  'sort-no-param': '// TODO(feel): catalog.listProducts takes no sort param: sort the rows here or add one to the contract.',
  'search-no-param': '// TODO(feel): catalog.listProducts takes no "q" query param: filter the rows here or add it to the contract.',
  'page-no-param': '// TODO(feel): catalog.listProducts takes no page param: it loads one page until the contract has one.',
  'page-no-count': '// TODO(feel): the contract returns no page count: next stays enabled while the page has rows.',
  'chart-fields': '// TODO(feel): a chart needs two fields (label, value).',
  'body-required': '// TODO(feel): the contract requires vatId and the form does not always send it: make the field required in the spec or send a value here.',
  'form-no-submit': '// TODO(feel): catalog.getProduct is a read, not a submit: send the values when its contract arrives.',
  'button-style': '{/* TODO(feel): style "btn-wide" is no variant of Button: add one in button.variants.ts or drop it. */}',
  'section-notes': '// TODO(feel): build what the notes of this section say and its view does not do yet, then remove this comment:',
  'custom-section': '  // TODO(feel): build it from common components and variants (src/common/components/catalog.json).',
  'button-unwired': '<Button onClick={() => undefined /* TODO(feel): catalog.archiveProduct */}>',
  'custom-action': '<Button onClick={() => undefined /* TODO(feel): Opens the share sheet */}>'
};

test('cada tipo de TODO tiene su ejemplo y lo reconoce', () => {
  assert.deepEqual(Object.keys(SAMPLES).sort(), KINDS.map((k) => k.id).sort(), 'un tipo nuevo necesita su ejemplo aquí');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feel-todos-'));
  try {
    fs.mkdirSync(path.join(dir, 'src'));
    // CRLF a propósito: un proyecto editado en Windows no cambia el tipo.
    fs.writeFileSync(path.join(dir, 'src', 'all.tsx'), `${Object.values(SAMPLES).join('\r\n')}\r\n`);
    const { items, total } = todoInventory(dir);
    assert.equal(total, KINDS.length);
    assert.deepEqual(items.map((item) => item.kind), Object.keys(SAMPLES));
    assert.equal(items.at(-1).text, 'Opens the share sheet');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('un TODO que no emite ningún sitio conocido es other', () => {
  assert.equal(todoKind('something new'), 'other');
});
