import { messages } from '../../messages';
import { useConfirmStore } from '../../stores/confirm.store';
import { Button } from '../button/button';
import { Modal } from '../modal/modal';

const VARIANT = { default: 'primary', warning: 'warning', error: 'error' } as const;

/** Mounted once in the root layout. Ask with `await confirm('Delete?')` (stores/confirm.store). */
export function ConfirmDialog() {
  const request = useConfirmStore((state) => state.request);
  const answer = useConfirmStore((state) => state.answer);
  return (
    <Modal
      open={request !== null}
      onClose={() => answer(false)}
      title={request?.title ?? messages.confirmTitle}
      actions={
        <>
          <Button appearance="outline" onPress={() => answer(false)}>
            {request?.cancelLabel ?? messages.cancel}
          </Button>
          <Button variant={VARIANT[request?.tone ?? 'default']} onPress={() => answer(true)}>
            {request?.confirmLabel ?? messages.confirm}
          </Button>
        </>
      }
    >
      {request?.message}
    </Modal>
  );
}
