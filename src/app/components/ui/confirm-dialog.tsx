import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from './dialog';
import { Button } from './button';

interface ConfirmDialogProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'default';
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onConfirm,
  onCancel,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent className="max-w-[340px] sm:max-w-[340px] rounded-[24px] sm:rounded-[24px]">
        <DialogHeader>
          <DialogTitle className="text-[17px] font-bold text-center">
            {title}
          </DialogTitle>
          {description && (
            <DialogDescription className="text-[14px] text-center text-[var(--sazon-muted)] mt-1">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>
        <DialogFooter className="flex-row gap-3 mt-4 sm:flex-row">
          <Button
            variant="secondary"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 h-12 rounded-[16px] text-[15px] font-semibold"
          >
            {cancelLabel}
          </Button>
          <Button
            onClick={onConfirm}
            disabled={loading}
            className={`flex-1 h-12 rounded-[16px] text-[15px] font-semibold ${
              variant === 'danger'
                ? 'bg-red-500 hover:bg-red-600 text-white shadow-[0_4px_14px_rgba(239,68,68,0.25)]'
                : ''
            }`}
          >
            {loading ? 'Deleting...' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
