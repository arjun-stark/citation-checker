"use client";

import { useActionState, useRef, useState } from "react";
import { createFilingAction } from "../../actions";
import { CHARS_PER_PAGE, MAX_FILING_CHARS } from "@/lib/limits";
import { DOC_TYPES } from "@/lib/sanity";

const SAMPLE = `TEST FILING — FICTIONAL PARTIES

Respondent moves to dismiss the Order for Protection.

1. The petitioner bears the burden of proof. Essany v. Bower, 790 N.E.2d 148 (Ind. Ct. App. 2003).

2. An order cannot issue on a single phone call. Prescott v. Vance, 202 N.E.3d 611 (Ind. Ct. App. 2023).

3. See Ind. Code § 34-26-5-9 and Trial Rule 11.1.`;

export function NewFilingForm() {
  const [state, action, pending] = useActionState(createFilingAction, undefined);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [len, setLen] = useState(0);
  const over = len > MAX_FILING_CHARS;
  const pages = Math.max(1, Math.round(len / CHARS_PER_PAGE));
  return (
    <form action={action}>
      {state?.error && <div className="alert bad" style={{ marginBottom: "1rem" }}>{state.error}</div>}
      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <div>
          <label htmlFor="title">Filing title</label>
          <input id="title" name="title" placeholder="Respondent's Motion to Dismiss" required maxLength={200} />
        </div>
        <div>
          <label htmlFor="docType">Type</label>
          <select id="docType" name="docType" defaultValue="Motion">
            {DOC_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="caseNumber">Case number</label>
          <input id="caseNumber" name="caseNumber" placeholder="TEST-49D00-2610-PO-000500" maxLength={60} />
        </div>
        <div>
          <label htmlFor="court">Court</label>
          <input id="court" name="court" placeholder="Marion Superior Court 4" maxLength={80} />
        </div>
        <div>
          <label htmlFor="county">County</label>
          <input id="county" name="county" placeholder="Marion" maxLength={40} />
        </div>
        <div>
          <label htmlFor="caption">Caption</label>
          <input id="caption" name="caption" placeholder="A.B. (Petitioner) v. C.D. (Respondent)" maxLength={200} />
        </div>
        <div>
          <label htmlFor="filer">Filed by</label>
          <input id="filer" name="filer" placeholder="C.D., self-represented" maxLength={120} />
        </div>
      </div>
      <div className="field" style={{ marginTop: "1rem" }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <label htmlFor="text" style={{ margin: 0 }}>Filing text</label>
          <button type="button" className="btn btn-sm" onClick={() => { if (textRef.current) { textRef.current.value = SAMPLE; setLen(SAMPLE.length); } }}>
            Insert sample text
          </button>
        </div>
        <textarea id="text" name="text" ref={textRef} rows={14} required className="serif" style={{ marginTop: 6 }}
          onChange={(e) => setLen(e.target.value.length)} />
        <div className="small" style={{ marginTop: 4, color: over ? "var(--bad)" : "var(--muted)" }}>
          {len.toLocaleString("en-US")} / {MAX_FILING_CHARS.toLocaleString("en-US")} characters
          {len > 0 && <> · about {pages} page{pages === 1 ? "" : "s"}</>}
          {over && <> · too long: split the filing or remove the appendix</>}
        </div>
      </div>
      <button className="btn btn-primary" disabled={pending || over} style={{ marginTop: "1rem" }}>
        {pending ? "Checking citations…" : "Check citations"}
      </button>
    </form>
  );
}
