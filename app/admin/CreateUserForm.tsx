"use client";

import { useActionState } from "react";
import { adminCreateUser } from "../actions";

export function CreateUserForm() {
  const [state, action, pending] = useActionState(adminCreateUser, undefined);
  return (
    <form action={action}>
      {state?.error && <div className="alert bad" style={{ marginBottom: "0.8rem" }}>{state.error}</div>}
      {state?.ok && <div className="alert ok" style={{ marginBottom: "0.8rem" }}>{state.ok}</div>}
      <div className="field"><label htmlFor="nu-name">Full name</label><input id="nu-name" name="name" required maxLength={80} /></div>
      <div className="field"><label htmlFor="nu-username">Username</label><input id="nu-username" name="username" required maxLength={32} /></div>
      <div className="field">
        <label htmlFor="nu-title">Position</label>
        <select id="nu-title" name="title" defaultValue="Clerk">
          <option>Clerk</option>
          <option>Law Clerk</option>
          <option>Protection Order Specialist</option>
          <option>Magistrate</option>
          <option>Office of Court Technology</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="nu-role">Access</label>
        <select id="nu-role" name="role" defaultValue="staff">
          <option value="staff">Staff (review filings)</option>
          <option value="admin">Administrator</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="nu-password">Temporary password</label>
        <input id="nu-password" name="password" type="password" required minLength={10} autoComplete="new-password" />
        <div className="small muted">At least 10 characters with letters and numbers.</div>
      </div>
      <button className="btn btn-primary" disabled={pending} style={{ marginTop: "1rem" }}>{pending ? "Creating…" : "Create account"}</button>
    </form>
  );
}
