"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export type FilingTab = "check" | "petition";

/** Switches between the citation-check view and the full petition without a page reload. */
export function FilingTabs({ initial, check, petition }: { initial: FilingTab; check: ReactNode; petition: ReactNode }) {
  const [tab, setTab] = useState<FilingTab>(initial);
  const go = (t: FilingTab) => (e: React.MouseEvent) => {
    e.preventDefault();
    setTab(t);
    const u = new URL(window.location.href);
    if (t === "petition") u.searchParams.set("view", "petition");
    else u.searchParams.delete("view");
    u.hash = "";
    window.history.replaceState(null, "", u);
  };
  return (
    <>
      <div className="subtabs" role="tablist" style={{ marginBottom: 0 }}>
        <a href="?" role="tab" aria-selected={tab === "check"} className={tab === "check" ? "on" : ""} onClick={go("check")}>
          Citation check
        </a>
        <a href="?view=petition" role="tab" aria-selected={tab === "petition"} className={tab === "petition" ? "on" : ""} onClick={go("petition")}>
          Full petition
        </a>
      </div>
      <div role="tabpanel" hidden={tab !== "check"} className="stack">{check}</div>
      <div role="tabpanel" hidden={tab !== "petition"}>{petition}</div>
    </>
  );
}

export interface TocItem { id: string; level: number; label: string }

/**
 * Table of contents for the petition. Clicking a heading scrolls the petition pane (not the whole page) to
 * it and briefly highlights it; the heading currently at the top of the pane is marked as you scroll.
 */
export function PetitionToc({ items, docId }: { items: TocItem[]; docId: string }) {
  const [active, setActive] = useState<string | null>(items[0]?.id ?? null);
  const flashTimer = useRef<number | undefined>(undefined);
  const locked = useRef(false); // true while a clicked heading's scroll is still running
  const unlockTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const doc = document.getElementById(docId);
    if (!doc || !items.length) return;
    const onScroll = () => {
      if (locked.current) {
        // A click chose the heading: keep it marked until the scroll has been still for a moment.
        window.clearTimeout(unlockTimer.current);
        unlockTimer.current = window.setTimeout(() => (locked.current = false), 250);
        return;
      }
      const box = doc.getBoundingClientRect();
      const atBottom = doc.scrollTop >= doc.scrollHeight - doc.clientHeight - 2;
      // Normally the last heading above the top of the pane; at the very end, the last one on screen.
      const line = atBottom ? box.bottom : box.top + 24;
      let current = items[0].id;
      for (const it of items) {
        const el = document.getElementById(it.id);
        if (el && el.getBoundingClientRect().top <= line) current = it.id;
      }
      setActive(current);
    };
    doc.addEventListener("scroll", onScroll, { passive: true });
    return () => doc.removeEventListener("scroll", onScroll);
  }, [items, docId]);

  const jump = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    const doc = document.getElementById(docId);
    const el = document.getElementById(id);
    if (!doc || !el) return;
    doc.scrollTo({ top: doc.scrollTop + el.getBoundingClientRect().top - doc.getBoundingClientRect().top - 16, behavior: "smooth" });
    setActive(id);
    locked.current = true;
    window.clearTimeout(unlockTimer.current);
    unlockTimer.current = window.setTimeout(() => (locked.current = false), 600); // in case nothing scrolls
    document.querySelectorAll(".doc-h.flash").forEach((x) => x.classList.remove("flash"));
    el.classList.add("flash");
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => el.classList.remove("flash"), 1800);
  };

  if (!items.length) return <p className="small muted">No headings were found in this filing. The full text is on the right.</p>;
  // Indent by rank among the levels this filing actually uses, so a motion's paragraphs aren't pushed right.
  const ranks = [...new Set(items.map((i) => i.level))].sort((x, y) => x - y);
  return (
    <nav aria-label="Table of contents">
      <ol className="toc">
        {items.map((it) => (
          <li key={it.id} className={`l${ranks.indexOf(it.level) + 1}`}>
            <a href={`#${it.id}`} onClick={jump(it.id)} className={active === it.id ? "on" : ""} aria-current={active === it.id ? "location" : undefined}>
              {it.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
