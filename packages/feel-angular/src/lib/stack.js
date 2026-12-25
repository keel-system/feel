// Preguntas de stack de feel-angular. Hoy cada una tiene una sola opción (las decididas en PLAN-FEEL-ANGULAR.md): se
// registran en feel-stack.json para que una opción nueva se pregunte sola a los proyectos que no la tienen.

export const STACK_QUESTIONS = [
  { key: 'router', label: 'Router', options: [{ value: 'angular-router', label: 'Angular Router' }], default: 'angular-router' },
  { key: 'serverState', label: 'Estado asíncrono', options: [{ value: 'tanstack-query', label: 'TanStack Query' }], default: 'tanstack-query' },
  { key: 'clientState', label: 'Estado síncrono', options: [{ value: 'ngrx-signals', label: 'NgRx SignalStore' }], default: 'ngrx-signals' },
  { key: 'forms', label: 'Formularios', options: [{ value: 'signal-forms-zod', label: 'Signal Forms + Zod' }], default: 'signal-forms-zod' },
  { key: 'http', label: 'Cliente HTTP', options: [{ value: 'httpclient', label: 'HttpClient con interceptores funcionales' }], default: 'httpclient' },
  { key: 'mocks', label: 'Mocks de la API', options: [{ value: 'msw', label: 'MSW' }], default: 'msw' },
  { key: 'messages', label: 'Textos', options: [{ value: 'module-catalog', label: 'Catálogo de mensajes por módulo' }], default: 'module-catalog' },
  // De dónde sale @feel-system/ui (feel-core, gen/code/ui-source.js). Mientras no esté publicado en npm: vendor.
  {
    key: 'ui',
    label: '@feel-system/ui',
    options: [
      { value: 'registry', label: 'npm (^versión publicada)' },
      { value: 'vendor', label: 'empaquetado en vendor/ del proyecto (mientras no esté en npm)' },
      { value: 'link', label: 'enlace a la carpeta local de feel-ui (desarrollo de feel)' }
    ],
    default: 'registry'
  }
];
