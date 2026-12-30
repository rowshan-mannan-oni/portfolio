"use client";

import { createContext, useContext, useOptimistic, useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/admin/action-result";
import { cn } from "@/lib/utils";

type Props<Id extends string> = {
  items: Array<{ id: Id; className?: string; content: React.ReactNode }>;
  /** Saves the complete new order. Null (e.g. while a filter is active) turns reordering off. */
  reorder: ((ids: Id[]) => Promise<ActionResult>) | null;
  className?: string;
};

type Row = {
  index: number;
  isLast: boolean;
  pending: boolean;
  dragging: boolean;
  move: (delta: -1 | 1) => void;
  startDrag: (event: React.PointerEvent<HTMLElement>) => void;
  onDrag: (event: React.PointerEvent) => void;
  endDrag: (event: React.PointerEvent, drop: boolean) => void;
};

/** Null outside a list, or when its order cannot be changed. */
const RowContext = createContext<Row | null>(null);
export const useSortableRow = () => useContext(RowContext);

type Grab = {
  pointerId: number;
  from: number;
  startY: number;
  top: number;
  bottom: number;
  /** Offsets that keep the row inside the list, so it cannot stretch the page. */
  min: number;
  max: number;
  mids: number[];
  span: number;
};

/** Distance from the viewport edge at which a drag scrolls the page. */
const SCROLL_EDGE = 80;

function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = list.filter((_, i) => i !== from);
  next.splice(to, 0, list[from]);
  return next;
}

/**
 * A list whose rows are reordered by dragging. Each row's content places a
 * <DragHandle /> and <MoveButtons /> where they fit; content may be server-rendered.
 */
export function SortableList<Id extends string>({ items, reorder, className }: Props<Id>) {
  const [pending, startTransition] = useTransition();
  const [order, setOrder] = useOptimistic(items.map((item) => item.id));
  const [drag, setDrag] = useState<{ from: number; to: number; offset: number; span: number } | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Row positions measured once per drag: rows only shift visually until the drop.
  const grab = useRef<Grab | null>(null);

  const move = (from: number, to: number) => {
    if (!reorder || pending || from === to) return;
    const next = moveItem(order, from, to);
    startTransition(async () => {
      setOrder(next);
      const result = await reorder(next);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  };

  const startDrag = (event: React.PointerEvent<HTMLElement>, from: number) => {
    if (event.button !== 0 || pending || grab.current || !listRef.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const rects = Array.from(listRef.current.children, (row) => row.getBoundingClientRect());
    const gap = rects.length > 1 ? rects[1].top - rects[0].bottom : 0;
    grab.current = {
      pointerId: event.pointerId,
      from,
      startY: event.clientY + window.scrollY,
      top: rects[from].top,
      bottom: rects[from].bottom,
      min: rects[0].top - rects[from].top,
      max: rects[rects.length - 1].bottom - rects[from].bottom,
      mids: rects.map((r) => r.top + r.height / 2),
      span: rects[from].height + gap,
    };
    setDrag({ from, to: from, offset: 0, span: grab.current.span });
  };

  const locate = (g: Grab, clientY: number) => {
    const offset = Math.min(g.max, Math.max(g.min, clientY + window.scrollY - g.startY));
    // A row is passed when the leading edge crosses its middle, so tall (open) rows move as easily as closed ones.
    const passed = g.mids.filter((mid, i) => (i < g.from ? mid <= g.top + offset : i > g.from && mid < g.bottom + offset));
    return { offset, to: passed.length };
  };

  const onDrag = (event: React.PointerEvent) => {
    const g = grab.current;
    if (g?.pointerId !== event.pointerId) return;
    // shortcut: scrolls only while the pointer moves, use a rAF loop if the list gets much longer than the screen.
    if (event.clientY < SCROLL_EDGE) window.scrollBy({ top: -12, behavior: "instant" });
    else if (event.clientY > window.innerHeight - SCROLL_EDGE) window.scrollBy({ top: 12, behavior: "instant" });
    setDrag({ from: g.from, span: g.span, ...locate(g, event.clientY) });
  };

  const endDrag = (event: React.PointerEvent, drop: boolean) => {
    const g = grab.current;
    if (g?.pointerId !== event.pointerId) return;
    grab.current = null;
    setDrag(null);
    if (drop) move(g.from, locate(g, event.clientY).to);
  };

  const shift = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.offset;
    if (i > drag.from && i <= drag.to) return -drag.span;
    if (i < drag.from && i >= drag.to) return drag.span;
    return 0;
  };

  const byId = new Map(items.map((item) => [item.id, item]));

  return (
    <ul ref={listRef} className={className} aria-busy={pending}>
      {order.map((id, i) => {
        const item = byId.get(id);
        if (!item) return null; // Deleted while an earlier order was still being saved.
        const dragged = drag?.from === i;
        return (
          <li
            key={id}
            className={cn(item.className, drag && "relative", dragged ? "z-10 shadow-xl" : drag && "transition-transform duration-200")}
            style={
              drag
                ? { transform: `translateY(${shift(i)}px)`, backgroundColor: dragged ? "var(--surface)" : undefined }
                : undefined
            }
          >
            <RowContext.Provider
              value={
                reorder && {
                  index: i,
                  isLast: i === order.length - 1,
                  pending,
                  dragging: drag !== null,
                  move: (delta) => move(i, i + delta),
                  startDrag: (event) => startDrag(event, i),
                  onDrag,
                  endDrag,
                }
              }
            >
              {item.content}
            </RowContext.Provider>
          </li>
        );
      })}
    </ul>
  );
}

/** Pointer-only grip: <MoveButtons /> is the keyboard and screen reader path. */
export function DragHandle() {
  const row = useSortableRow();
  if (!row) return null;
  return (
    <span
      aria-hidden="true"
      title="Drag to reorder"
      className={cn(
        "-my-2 -ml-2 shrink-0 touch-none select-none p-2 text-subtle hover:text-fg",
        row.pending ? "opacity-40" : row.dragging ? "cursor-grabbing" : "cursor-grab",
      )}
      // Inside a <summary>, a click would also toggle the row.
      onClick={(e) => e.preventDefault()}
      onPointerDown={row.startDrag}
      onPointerMove={row.onDrag}
      onPointerUp={(e) => row.endDrag(e, true)}
      onPointerCancel={(e) => row.endDrag(e, false)}
    >
      <GripVertical className="size-4" />
    </span>
  );
}

const MOVE_BTN = "btn btn-ghost btn-icon size-8 min-h-8";

export function MoveButtons({ title }: { title: string }) {
  const row = useSortableRow();
  if (!row) return null;
  return (
    <>
      <button
        type="button"
        className={MOVE_BTN}
        aria-label={`Move “${title}” up`}
        title="Move up"
        disabled={row.pending || row.index === 0}
        onClick={() => row.move(-1)}
      >
        <ArrowUp className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        className={MOVE_BTN}
        aria-label={`Move “${title}” down`}
        title="Move down"
        disabled={row.pending || row.isLast}
        onClick={() => row.move(1)}
      >
        <ArrowDown className="size-4" aria-hidden="true" />
      </button>
    </>
  );
}
