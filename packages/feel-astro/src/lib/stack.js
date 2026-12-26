// Preguntas de stack de feel-astro. Hoy cada una tiene una sola opción (las decididas en PLAN-FEEL-ASTRO.md): se
// registran en feel-stack.json para que una opción nueva se pregunte sola a los proyectos que no la tienen.

export const STACK_QUESTIONS = [
  { key: 'render', label: 'Render', options: [{ value: 'on-demand-node', label: 'Bajo demanda, con @astrojs/node' }], default: 'on-demand-node' },
  { key: 'islands', label: 'Islas', options: [{ value: 'react', label: 'React' }], default: 'react' },
  { key: 'session', label: 'Sesión', options: [{ value: 'server-cookie', label: 'Cookie httpOnly y proxy de la API' }], default: 'server-cookie' },
  { key: 'serverState', label: 'Estado asíncrono', options: [{ value: 'tanstack-query', label: 'TanStack Query' }], default: 'tanstack-query' },
  { key: 'clientState', label: 'Estado síncrono', options: [{ value: 'zustand', label: 'Zustand' }], default: 'zustand' },
  { key: 'forms', label: 'Formularios', options: [{ value: 'react-hook-form-zod', label: 'React Hook Form + Zod' }], default: 'react-hook-form-zod' },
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
