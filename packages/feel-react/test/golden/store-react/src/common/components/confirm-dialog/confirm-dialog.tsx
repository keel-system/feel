import { useConfirmStore } from '../../stores/confirm.store';
import { messages } from '../../messages';
import { Button } from '../button/button';
import { Modal } from '../modal/modal';

/** Mounted once in the providers. Ask with `await confirm('Delete?')` (stores/confirm.store). */
export function ConfirmDialog() {
  const request = useConfirmStore((state) => state.request);
  const answer = useConfirmStore((state) => state.answer);
  return (
    <Modal
      open={request !== null}
      onClose={() => answer(false)}
      title={messages.confirmTitle}
      actions={
        <>
          <Button appearance="outline" onClick={() => answer(false)}>
            {messages.cancel}
          </Button>
          <Button variant={request?.tone === 'error' ? 'error' : 'primary'} onClick={() => answer(true)}>
            {messages.confirm}
          </Button>
        </>
      }
    >
      {request?.message}
    </Modal>
  );
}
