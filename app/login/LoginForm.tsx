"use client";

import { useActionState } from "react";
import { loginAction } from "../actions";

export function LoginForm({ portal }: { portal: "staff" | "admin" }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} autoComplete="on">
      <input type="hidden" name="portal" value={portal} />
      {state?.error && (
        <div className="alert bad" role="alert" style={{ marginBottom: "1rem" }}>
          {state.error}
        </div>
      )}
      <div className="field">
        <label htmlFor="username">Username</label>
        <input id="username" name="username" autoComplete="username" required autoFocus maxLength={64} />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={256} />
      </div>
      <button className="btn btn-primary" type="submit" disabled={pending} style={{ width: "100%", justifyContent: "center", marginTop: "1.2rem", padding: "0.65rem" }}>
        {pending ? "Signing in…" : portal === "admin" ? "Sign in as administrator" : "Sign in"}
      </button>
      <p className="muted small" style={{ marginBottom: 0 }}>
        5 failed attempts lock the account for 15 minutes. Sessions expire after 60 minutes idle.
      </p>
    </form>
  );
}
