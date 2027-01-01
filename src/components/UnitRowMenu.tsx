import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { MoreVertical, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../lib/cn'

interface UnitRowMenuProps {
  unitName: string
  onRename: () => void
  onDelete: () => void
}

export function UnitRowMenu({ unitName, onRename, onDelete }: UnitRowMenuProps) {
  const prefersReducedMotion = useReducedMotion()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  })

  const closeMenu = () => {
    setOpen(false)
    setConfirming(false)
  }

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const menuW = confirming ? 236 : 168
      const menuH = confirming ? 116 : 96
      const left = Math.max(
        8,
        Math.min(window.innerWidth - menuW - 8, rect.right - menuW),
      )
      const fitsBelow = rect.bottom + 6 + menuH <= window.innerHeight - 8
      const top = fitsBelow
        ? rect.bottom + 6
        : Math.max(8, rect.top - menuH - 6)
      setCoords({ top, left })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, confirming])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return
      }
      closeMenu()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeMenu()
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (open) closeMenu()
          else {
            setConfirming(false)
            setOpen(true)
          }
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${unitName}`}
        className="inline-flex size-[44px] items-center justify-center text-[#90a299] transition-all hover:bg-[#141d1a] hover:text-[#3dfc8a] active:scale-[0.94]"
      >
        <MoreVertical className="size-4" aria-hidden="true" />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                role={confirming ? 'alertdialog' : 'menu'}
                aria-label={
                  confirming
                    ? `Confirm deleting ${unitName}`
                    : `Actions for ${unitName}`
                }
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.96, y: -4 }
                }
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.96, y: -4 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.14, ease: [0.22, 1, 0.36, 1] }
                }
                style={{ top: coords.top, left: coords.left }}
                className={cn(
                  'fixed z-50 border border-[#3dfc8a]/60 bg-[#0d1412] p-1.5',
                  confirming ? 'w-[236px]' : 'w-[172px]',
                )}
              >
                {confirming ? (
                  <div className="p-2">
                    <p className="font-display text-xs font-bold uppercase tracking-wider leading-snug text-[#e6f0ea]">
                      Delete &ldquo;{unitName}&rdquo;?
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#90a299]">
                      You can undo right after.
                    </p>
                    <div className="mt-2.5 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={closeMenu}
                        className="min-h-[36px] border border-[#223029] bg-[#080c0a] px-2.5 font-mono text-[11px] font-semibold uppercase text-[#e6f0ea] hover:border-[#3dfc8a]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeMenu()
                          onDelete()
                        }}
                        className="min-h-[36px] bg-[#ff4d5a] px-2.5 font-mono text-[11px] font-bold uppercase text-[#060907] hover:opacity-90"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu()
                        onRename()
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2 px-2.5 text-left font-mono text-[11px] font-semibold uppercase tracking-wider text-[#e6f0ea] transition-colors hover:bg-[#141d1a] hover:text-[#3dfc8a]"
                    >
                      <Pencil className="size-3.5 text-[#3dfc8a]" aria-hidden="true" />
                      Rename unit
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => setConfirming(true)}
                      className="flex min-h-[40px] w-full items-center gap-2 px-2.5 text-left font-mono text-[11px] font-semibold uppercase tracking-wider text-[#ff6b76] transition-colors hover:bg-[#ff4d5a]/15"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Delete unit
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  )
}
