// Preguntas de stack de feel-react. Hoy cada una tiene una sola opción (las decididas en
// PLAN-FEEL-REACT.md): se registran en feel-stack.json para que una opción nueva se pregunte sola
// a los proyectos que no la tienen, sin cambiar a los que ya eligieron.

export const STACK_QUESTIONS = [
  { key: 'router', label: 'Router', options: [{ value: 'tanstack-router', label: 'TanStack Router' }], default: 'tanstack-router' },
  { key: 'serverState', label: 'Estado asíncrono', options: [{ value: 'tanstack-query', label: 'TanStack Query' }], default: 'tanstack-query' },
  { key: 'clientState', label: 'Estado síncrono', options: [{ value: 'zustand', label: 'Zustand' }], default: 'zustand' },
  { key: 'forms', label: 'Formularios', options: [{ value: 'react-hook-form-zod', label: 'React Hook Form + Zod' }], default: 'react-hook-form-zod' },
  { key: 'http', label: 'Cliente HTTP', options: [{ value: 'openapi-fetch', label: 'fetch nativo vía openapi-fetch' }], default: 'openapi-fetch' },
  { key: 'mocks', label: 'Mocks de la API', options: [{ value: 'msw', label: 'MSW' }], default: 'msw' },
  { key: 'messages', label: 'Textos', options: [{ value: 'module-catalog', label: 'Catálogo de mensajes por módulo' }], default: 'module-catalog' },
  // De dónde sale @feel-system/ui (src/lib/ui-source.js). Mientras no esté publicado en npm: vendor.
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
