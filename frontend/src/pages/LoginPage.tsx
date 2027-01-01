import { useEffect, useRef, useState, type FormEvent, type JSX } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../auth";
import { errorText, usePageTitle } from "../components/common";
import { Button, Notice } from "../components/ui";
import "./LoginPage.css";

export default function LoginPage(): JSX.Element {
  const { user, signIn, sessionEnded } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [usernameError, setUsernameError] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  usePageTitle("Sign in");

  useEffect(() => {
    if (user !== null && target !== null) {
      navigate(target, { replace: true });
    }
  }, [user, target, navigate]);

  if (user !== null && target === null) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    const missingUsername = username.trim() === "";
    const missingPassword = password === "";
    setUsernameError(missingUsername);
    setPasswordError(missingPassword);
    if (missingUsername || missingPassword) {
      (missingUsername ? usernameRef : passwordRef).current?.focus();
      return;
    }
    const next = searchParams.get("next");
    setTarget(next !== null && next.startsWith("/") ? next : "/");
    setSubmitting(true);
    try {
      await signIn(username, password);
    } catch (err) {
      setTarget(null);
      setError(
        err instanceof ApiError && err.status === 401
          ? "Invalid username or password"
          : errorText(err),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <div className="ts-card login-card">
        <h1 className="login-title">Sign in to Tech Scan</h1>
        <p className="login-subtitle">Weekly scan of emerging technologies</p>
        {error !== null ? (
          <Notice variant="error">
            <p>{error}</p>
          </Notice>
        ) : sessionEnded ? (
          <Notice>
            <p>Your session has ended. Sign in to go back to the page you were on.</p>
          </Notice>
        ) : null}
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="ts-field">
            <label htmlFor="username">Username</label>
            <input
              ref={usernameRef}
              id="username"
              className="ts-input"
              type="text"
              autoComplete="username"
              value={username}
              aria-invalid={usernameError || undefined}
              aria-describedby={usernameError ? "username-error" : undefined}
              onChange={(event) => setUsername(event.target.value)}
            />
            {usernameError ? (
              <p id="username-error" className="login-field-error">
                Enter your username
              </p>
            ) : null}
          </div>
          <div className="ts-field">
            <label htmlFor="password">Password</label>
            <input
              ref={passwordRef}
              id="password"
              className="ts-input"
              type="password"
              autoComplete="current-password"
              value={password}
              aria-invalid={passwordError || undefined}
              aria-describedby={passwordError ? "password-error" : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
            {passwordError ? (
              <p id="password-error" className="login-field-error">
                Enter your password
              </p>
            ) : null}
          </div>
          <Button type="submit" variant="primary" className="login-submit" disabled={submitting}>
            Sign in
          </Button>
        </form>
      </div>
    </main>
  );
}
