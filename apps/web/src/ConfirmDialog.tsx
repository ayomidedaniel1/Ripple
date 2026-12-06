import { useEffect, useId, useRef } from 'react'

/** Native modal supplies focus containment and makes the rest of the document inert. */
export function ConfirmDialog({ title, children, confirmLabel, onConfirm, onCancel, busy = false }: {
  title: string; children: React.ReactNode; confirmLabel: string
  onConfirm: () => void; onCancel: () => void; busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    const previous = document.activeElement
    const element = dialog.current!
    element.showModal()
    cancel.current?.focus()
    return () => { element.close(); if (previous instanceof HTMLElement && previous.isConnected) previous.focus() }
  }, [])
  return <dialog ref={dialog} className="confirm-dialog" role="alertdialog" aria-labelledby={id} aria-describedby={id + '-body'}
    onCancel={event => { event.preventDefault(); if (!busy) onCancel() }}
    onKeyDown={event => {
      event.stopPropagation()
      if (event.key !== 'Tab') return
      const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
      const first = buttons[0]
      const last = buttons.at(-1)
      if (!first || (event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first)?.focus()
      }
    }}>
    <h2 id={id}>{title}</h2><div id={id + '-body'}>{children}</div>
    <div className="dialog-actions"><button ref={cancel} disabled={busy} onClick={onCancel}>Keep editing</button>
      <button disabled={busy} onClick={onConfirm}>{busy ? 'Please wait…' : confirmLabel}</button></div>
  </dialog>
}
