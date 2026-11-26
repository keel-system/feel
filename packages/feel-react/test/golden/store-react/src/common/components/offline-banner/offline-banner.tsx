import { useOnline } from '../../hooks/use-online';
import { OFFLINE_TEXT } from '../../lib/errors.gen';

/** The notice while there is no connection (errors.offline: banner): in the notifications region of the layout. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="alert" className="alert alert-warning sticky top-0 z-40 justify-center rounded-none">
      {OFFLINE_TEXT}
    </div>
  );
}
