import { useEffect, useState, type FormEvent, type JSX } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { SgdsAlert } from "@govtechsg/sgds-web-component/react";
import { ApiError } from "../api/client";
import { useAuth } from "../auth";
import { Button } from "../components/ui";
import "./LoginPage.css";

export default function LoginPage(): JSX.Element {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
          : err instanceof Error
            ? err.message
            : "Something went wrong",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <div className="ts-card login-card">
        <h1 className="login-title">Sign in to Tech Scan</h1>
        <p className="login-subtitle">Weekly scan of new technologies for families and social services</p>
        {error !== null && (
          <SgdsAlert variant="danger" show>
            {error}
          </SgdsAlert>
        )}
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="ts-field">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              className="ts-input"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </div>
          <div className="ts-field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              className="ts-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" className="login-submit" disabled={submitting}>
            Sign in
          </Button>
        </form>
      </div>
    </main>
  );
}
