// URLs de Figma. Hay dos que importan y no son intercambiables:
//
//   · la del ARCHIVO   figma.com/design/<fileKey>/<nombre>             → design.figma de la app
//   · la de un NODO    figma.com/design/<fileKey>/<nombre>?node-id=1-2 → reference.figma de una pieza
//
// La de un nodo es la que permite al agente leer UNA pantalla; la del archivo solo sirve para
// el inventario. Prototipos (proto/) y FigJam (board/) no son referencias de diseño.

const FIGMA_URL = /^https:\/\/(?:www\.)?figma\.com\/(design|file|proto|board)\/([A-Za-z0-9]+)(?:\/branch\/([A-Za-z0-9]+))?/;

/**
 * { kind, fileKey, nodeId } de una URL de Figma; kind es null si no es de Figma.
 * Con rama, el archivo efectivo es la rama. El node-id se normaliza a 12-34 (Figma usa
 * también 12:34, codificado como 12%3A34).
 */
export function parseFigmaUrl(url) {
  const match = typeof url === 'string' ? url.match(FIGMA_URL) : null;
  if (!match) return { kind: null, fileKey: null, nodeId: null };
  let nodeId = null;
  try {
    nodeId = new URL(url).searchParams.get('node-id')?.replace(/:/g, '-') || null;
  } catch {
    // URL mal formada más allá de la ruta: sin node-id.
  }
  return { kind: match[1], fileKey: match[3] ?? match[2], nodeId };
}

/** Las únicas que valen como referencia de diseño. */
export const isDesignUrl = (parsed) => parsed.kind === 'design' || parsed.kind === 'file';

export const COPY_LINK_HINT = 'en Figma, selecciona el frame → clic derecho → Copy link to selection';
