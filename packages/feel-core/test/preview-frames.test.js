import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extraFrameRequests, extraFrames, extraShots } from '../src/lib/preview-frames.js';

// Lo que el diseño dibuja además del frame de la página. Antes el visor solo pintaba ese: en `offering`, 1 de 13.
const url = (id) => `https://www.figma.com/design/AbC/T?node-id=${id}`;
const page = () => ({
  reference: { figma: url('1-1'), variants: [{ width: 393, figma: url('2-1') }] },
  sections: [
    {
      id: 'products',
      type: 'tabs',
      reference: { figma: url('1-2'), variants: [{ width: 393, figma: url('2-2') }] },
      tabs: [
        {
          id: 'vida',
          label: 'Vida',
          sections: [
            {
              id: 'vida-form',
              type: 'form',
              reference: {
                figma: url('1-3'),
                states: [{ id: 'menu-open', figma: url('3-1'), part: 'popup', when: [{ open: 'Cobertura' }], variants: [{ width: 393, figma: url('3-2') }] }]
              },
              fields: [{ name: 'name', label: 'Nombre' }],
              actions: [{ kind: 'navigate', label: 'Volver', to: 'a/b' }],
              unsaved: { message: '¿Salir?', reference: { figma: url('4-1') } }
            }
          ]
        },
        { id: 'salud', label: 'Salud', sections: [{ id: 'salud-form', type: 'form', reference: { figma: url('1-4') } }] }
      ]
    }
  ],
  modals: [
    { id: 'detail', kind: 'drawer', title: 'Detalle', reference: { figma: url('5-1'), variants: [{ width: 393, figma: url('5-2') }] }, sections: [{ id: 'coverage', type: 'detail', reference: { figma: url('5-3') } }] },
    { id: 'whole', reference: { figma: url('6-1') }, sections: [] },
    { id: 'undrawn', sections: [] }
  ]
});
const layout = { regions: [{ id: 'header', type: 'header', reference: { figma: url('1-9'), variants: [{ width: 393, figma: url('2-9') }] } }] };

test('extraFrames: cada modal, ancho, pestaña que no es la primera y estado dibujado tiene su frame', () => {
  const frames = extraFrames(page(), layout);
  assert.deepEqual(
    frames.map((f) => [f.kind, f.id, f.width, f.node]),
    [
      ['variant', '@393', 393, 'P'],
      ['modal', 'detail', null, 'M:detail'],
      ['modal', 'whole', null, 'M:whole'],
      // La sección de la primera pestaña ya se ve en el frame de la página; sus estados, no.
      ['state', 'vida-form@menu-open', null, 'S:vida-form'],
      ['state', 'vida-form@unsaved', null, 'S:vida-form'],
      ['tab', 'salud-form', null, 'S:salud-form'],
      ['modal', 'detail@393', 393, 'M:detail'],
      ['state', 'vida-form@menu-open@393', 393, 'S:vida-form']
    ]
  );
  assert.equal(frames.find((f) => f.id === 'vida-form@menu-open').note, 'abrir «Cobertura»');
  assert.equal(frames.find((f) => f.id === 'vida-form@unsaved').note, 'rellenar «Nombre» con «Sin guardar», pulsar «Volver»');
  assert.match(frames.find((f) => f.id === 'vida-form@unsaved').title, /^Salir con cambios/);
  // A 393 px se recuadran las piezas que declaran su nodo a ese ancho.
  assert.deepEqual(frames[0].inside.map((p) => p.node), ['L:header', 'S:products']);
  assert.deepEqual(extraFrames({ reference: { figma: url('1-1') }, sections: [] }), []);
});

test('extraFrameRequests: los frames se renderizan y lo de dentro solo se mide', () => {
  const requests = extraFrameRequests([{ data: page(), layout }]);
  const of = (list) => requests.filter((r) => r.list === list).map((r) => r.nodeId).sort();
  assert.deepEqual(of('frames'), ['1-4', '2-1', '3-1', '3-2', '4-1', '5-1', '5-2', '6-1']);
  assert.deepEqual(of('nodes'), ['2-2', '2-9', '5-3']);
  assert.ok(requests.every((r) => r.fileKey === 'AbC'));
});

test('extraShots: el render con sus recuadros, el modal que cita la pantalla entera y el nodo que no llegó', () => {
  const box = (x, y, w, h) => ({ x, y, w, h });
  const figma = {
    frames: new Map([
      ['AbC/1-1', { name: 'Página', box: box(0, 0, 1440, 900), image: 'AbC_1-1.png' }],
      ['AbC/2-1', { name: 'Página móvil', box: box(2000, 0, 393, 2000), image: 'AbC_2-1.png' }],
      ['AbC/5-1', { name: 'Drawer', box: box(4000, 0, 500, 800), image: 'AbC_5-1.png' }],
      ['AbC/6-1', { name: 'Pantalla con modal', box: box(6000, 0, 1440, 900), image: 'AbC_6-1.png' }]
    ]),
    nodes: new Map([
      ['AbC/2-2', { box: box(2016, 200, 361, 1000) }],
      ['AbC/2-9', { box: box(9000, 0, 393, 80) }],
      ['AbC/5-3', { box: box(4020, 100, 460, 400) }]
    ])
  };
  const shots = extraShots(page(), layout, figma);
  const shot = (id) => shots.find((s) => s.id === id);
  assert.equal(shot('@393').src, 'figma/AbC_2-1.png');
  assert.equal(shot('@393').pixels, 393);
  assert.deepEqual(shot('@393').layers.map((l) => [l.node, Math.round(l.box.x), Math.round(l.box.y)]), [['S:products', 4, 10]]);
  assert.deepEqual(shot('@393').missing, ['LAYOUT header'], 'una pieza cuyo nodo queda fuera del frame se dice');
  assert.deepEqual(shot('detail').layers.map((l) => l.node), ['S:coverage']);
  assert.equal(shot('detail').screen, false);
  assert.equal(shot('whole').screen, true);
  assert.equal(shot('vida-form@menu-open').src, null, 'lo que Figma no devolvió queda dicho, no escondido');
  assert.deepEqual(extraShots(page(), layout, null), []);
});
