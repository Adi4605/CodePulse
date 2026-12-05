import Modal from './Modal';
import { AlertTriangle, X } from 'lucide-react';
import useAppStore from '../../stores/appStore';

export default function ConfirmModal() {
  const confirmDialog = useAppStore((s) => s.confirmDialog);
  const closeConfirm = useAppStore((s) => s.closeConfirm);

  if (!confirmDialog) return null;

  const handleConfirm = () => {
    const cb = confirmDialog.onConfirm;
    closeConfirm();
    if (cb) cb();
  };

  return (
    <Modal isOpen={true} onClose={closeConfirm} labelledBy="confirm-dialog-title" zIndex="z-[70]">
      <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#ffa116]/15 border border-[#ffa116]/40 text-[#ffa116]">
              <AlertTriangle size={16} />
            </div>
            <h3 id="confirm-dialog-title" className="text-sm font-bold text-white">
              {confirmDialog.title || 'Confirm Action'}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeConfirm}
            aria-label="Close confirmation"
            className="text-[#8b949e] hover:text-white transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        <p className="text-xs text-[#c9d1d9] leading-relaxed">
          {confirmDialog.message}
        </p>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={closeConfirm}
            className="px-3 py-1.5 rounded-lg bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-xs font-semibold text-[#c9d1d9] transition-colors"
          >
            {confirmDialog.cancelLabel || 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-3.5 py-1.5 rounded-lg bg-[#ffa116] hover:bg-[#ffb340] text-[#0d1117] text-xs font-bold transition-colors"
          >
            {confirmDialog.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
