/**
 * Where the tracked events go (track in the spec): connect your analytics provider here, e.g.
 * `posthog.capture(event, props)` or `window.gtag('event', event, props)`. analytics.gen.ts calls it for every
 * event; until you connect one, events only reach the feel:track CustomEvent on window.
 */
export function sendEvent(event: string, props: Readonly<Record<string, unknown>>): void {
  void event;
  void props;
}
