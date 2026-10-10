interface ToastProps {
  message: string
  onDismiss: () => void
}

// A small banner for a failed IPC call (save, snip, open) that would
// otherwise fail silently into the console with no sign of it on screen -
// see App.tsx's showToast. Auto-dismisses itself (showToast sets its own
// timer), but can also be dismissed by hand.
export function Toast({ message, onDismiss }: ToastProps): React.JSX.Element {
  return (
    <div className="toast" role="alert">
      <span>{message}</span>
      <button type="button" className="toast-dismiss" onClick={onDismiss} aria-label="Dismiss">
        &times;
      </button>
    </div>
  )
}
