import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { CloseIcon as X } from '@solar-icons/react/bold/close'

/* 14/12: o modal da Agenda aparecia cortado por cima/não centrado em
   ecrãs mais baixos, mesmo com o painel a caber. Causa real: este
   componente nunca foi portalado, fica aninhado dentro da página que o
   abriu. Qualquer página com a animação de entrada ".sdb-page"/
   ".page-content" (translateY(0) com animation-fill-mode: both) deixa
   um transform "parado" no computed style, mesmo a 0px — e um
   antepassado com transform cria um novo "containing block" para
   descendentes position:fixed, fazendo este modal passar a ficar
   fixo relativamente a essa página (que rola e tem a altura do
   conteúdo todo), não ao ecrã. Com createPortal para o body, o modal
   fica sempre fora dessa árvore, imune a isto, em qualquer página. */
export default function Modal({ children, onClose, title, subtitle, width = 440 }) {
  useEffect(() => {
    const handleEsc = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handleEsc)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleEsc)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return createPortal(
    <div
      onClick={e => e.target === e.currentTarget && onClose()}
      style={{
        position: 'fixed', inset: 0, zIndex: 2000,
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 'var(--sp-4)',
        animation: 'ui-modal-backdrop-in 0.15s ease-out both',
      }}
    >
      <style>{'@keyframes ui-modal-backdrop-in { from { opacity: 0; } to { opacity: 1; } } @keyframes ui-modal-panel-in { from { opacity: 0; transform: scale(0.96) translateY(4px); } to { opacity: 1; transform: scale(1) translateY(0); } } .ui-modal-close:active { transform: scale(0.9); } @media (prefers-reduced-motion: reduce) { .ui-modal-panel { animation: none !important; } }'}</style>
      <div className="ui-modal-panel" style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-xl)',
        padding: 'var(--sp-6)',
        width: '100%',
        maxWidth: width,
        maxHeight: 'calc(100dvh - 48px)',
        overflowY: 'auto',
        boxShadow: 'var(--shadow-xl)',
        animation: 'ui-modal-panel-in 0.2s ease-out both',
      }}>
        {(title || onClose) && (
          <div style={{
            display: 'flex', alignItems: 'flex-start',
            justifyContent: 'space-between',
            marginBottom: 'var(--sp-5)',
          }}>
            <div>
              {title && (
                <h3 style={{
                  margin: 0, fontSize: 'var(--text-lg)',
                  fontWeight: 700, color: 'var(--color-text)',
                  fontFamily: 'var(--font-heading)',
                  letterSpacing: '-0.02em',
                }}>
                  {title}
                </h3>
              )}
              {subtitle && (
                <p style={{
                  margin: '4px 0 0', fontSize: 'var(--text-sm)',
                  color: 'var(--color-text-secondary)',
                }}>
                  {subtitle}
                </p>
              )}
            </div>
            {onClose && (
              <button
                className="ui-modal-close"
                onClick={onClose}
                style={{
                  background: 'transparent', border: 'none',
                  color: 'var(--color-text-tertiary)',
                  cursor: 'pointer', padding: 0, display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                  width: 44, height: 44, flexShrink: 0,
                  borderRadius: 'var(--radius-sm)',
                  transition: 'color var(--duration-fast), transform 0.1s',
                }}
                onMouseEnter={e => e.currentTarget.style.color = 'var(--color-text)'}
                onMouseLeave={e => e.currentTarget.style.color = 'var(--color-text-tertiary)'}
              >
                <X size={18} />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body
  )
}

export function ModalActions({ children }) {
  return (
    <div style={{
      display: 'flex', gap: 'var(--sp-2)',
      justifyContent: 'flex-end',
      marginTop: 'var(--sp-5)',
    }}>
      {children}
    </div>
  )
}
