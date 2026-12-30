import { createElement as h, useLayoutEffect, useRef, type ReactNode } from 'react'

type Rect = Pick<DOMRect, 'top' | 'left' | 'bottom'>
export type Anchor = () => Rect | undefined

export function Popup({ anchor, above, children }: { anchor: Anchor, above?: boolean, children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = ref.current!
    const win = box.ownerDocument.defaultView!
    if (typeof box.showPopover === 'function' && box.isConnected && !box.matches(':popover-open')) {
      box.popover = 'manual'
      box.showPopover()
    }
    const viewport = win.visualViewport
    function place() {
      const w = viewport?.width ?? win.innerWidth
      const h = viewport?.height ?? win.innerHeight
      const x = viewport?.offsetLeft ?? 0
      const y = viewport?.offsetTop ?? 0
      box.style.maxHeight = Math.max(0, h - 16) + 'px'
      const target = anchor()
      const left = target?.left ?? (w - box.offsetWidth) / 2
      const below = (target?.bottom ?? y) + 6
      const up = (target?.top ?? y) - box.offsetHeight - 6
      const top = !target ? y + h - box.offsetHeight - 16 :
        (above || below + box.offsetHeight > y + h - 8) && up >= y + 8 ? up : below
      box.style.left = Math.max(x + 8, Math.min(left, x + w - box.offsetWidth - 8)) + 'px'
      box.style.top = Math.max(y + 8, Math.min(top, y + h - box.offsetHeight - 8)) + 'px'
    }
    place()
    const observer = win.ResizeObserver && new win.ResizeObserver(place)
    observer?.observe(box)
    win.addEventListener('scroll', place, true)
    win.addEventListener('resize', place)
    viewport?.addEventListener('resize', place)
    return () => {
      observer?.disconnect()
      win.removeEventListener('scroll', place, true)
      win.removeEventListener('resize', place)
      viewport?.removeEventListener('resize', place)
    }
  }, [anchor, above])
  return h('div', {
    ref, 'data-review-popup': '', style: { margin: 0, inset: 'auto', position: 'fixed', zIndex: 1000, maxWidth: 'calc(100vw - 16px)' },
    className: 'flex flex-wrap items-center gap-1 overflow-auto rounded-lg border border-border bg-popover p-1 text-xs text-popover-foreground shadow-lg',
  }, children)
}
