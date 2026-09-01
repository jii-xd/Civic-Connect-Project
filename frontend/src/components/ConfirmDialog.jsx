import Icon from './Icon';
import Modal from './Modal';
import { cn } from '../utils/cn';

/**
 * Confirmation for anything irreversible. The confirm button keeps the same verb
 * as the control that opened it, so the action never changes name mid-flow.
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
  children,
}) {
  const confirmClass = {
    primary: 'btn btn-primary',
    accent: 'btn btn-accent',
    danger: 'btn btn-danger',
    outline: 'btn btn-outline',
  }[tone] || 'btn btn-primary';

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onCancel}
      title={title}
      description={message}
      size="md"
      footer={
        <>
          <button
            type="button"
            className="btn btn-outline"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={cn(confirmClass)}
            onClick={onConfirm}
            disabled={busy}
            data-autofocus
          >
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : (
              <Icon name="check" size={15} />
            )}
            {confirmLabel}
          </button>
        </>
      }
    >
      {children || null}
    </Modal>
  );
}
