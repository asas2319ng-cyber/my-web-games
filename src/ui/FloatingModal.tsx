import { ReactNode, useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface FloatingModalProps {
  readonly open: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly headerBadge?: ReactNode;
  readonly maxWidthClass?: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/**
 * Accessible native <dialog> top-layer Floating Modal with:
 * - Native showModal() focus management, Esc dismissal & inert background
 * - Declarative closedby="any" + Safari pointer-outside fallback
 * - Min 44x44px touch-friendly close button (X)
 */
export function FloatingModal({
  open,
  title,
  subtitle,
  headerBadge,
  maxWidthClass = 'max-w-4xl',
  onClose,
  children,
}: FloatingModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for light-dismiss when native closedby="any" is not yet supported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || !open) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);

    let cleanupFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent): boolean => {
        const panel = dialog.firstElementChild;
        const rect = (panel ?? dialog).getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback?.();
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const closedByProp: Record<string, string> = { closedby: 'any' };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`lw-modal ${maxWidthClass}`}
      {...closedByProp}
    >
      <div className="flex max-h-[calc(100dvh-2.25rem)] w-full flex-col overflow-hidden rounded-2xl border border-amber-500/45 bg-[#181226]/95 shadow-2xl backdrop-blur-md">
        <header className="flex items-center justify-between gap-3 border-b border-amber-800/45 bg-[#120e1c]/95 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1
                id={titleId}
                className="text-base font-bold tracking-wide text-amber-100 sm:text-lg"
              >
                {title}
              </h1>
              {headerBadge}
            </div>
            {subtitle !== undefined && (
              <p className="mt-0.5 text-xs text-amber-200/75">{subtitle}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const dialog = dialogRef.current;
              if (dialog !== null && dialog.open) {
                dialog.close();
              } else {
                onClose();
              }
            }}
            aria-label={`Close ${title}`}
            data-testid="modal-close-button"
            className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-amber-500/45 bg-amber-950/50 text-amber-100 transition hover:bg-amber-500/25 active:scale-95"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {children}
        </div>
      </div>
    </dialog>
  );
}
