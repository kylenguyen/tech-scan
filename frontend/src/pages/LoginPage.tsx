import { useEffect, useState, type FormEvent, type JSX } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { SgdsAlert } from "@govtechsg/sgds-web-component/react";
import { ApiError } from "../api/client";
import { useAuth } from "../auth";

export default function LoginPage(): JSX.Element {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);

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
    }
  }

  return (
    <main className="ts-container">
      <h1 className="ts-page-title">Sign in to Tech Scan</h1>
      {error !== null && (
        <SgdsAlert variant="danger" show>
          {error}
        </SgdsAlert>
      )}
      <form className="ts-section" onSubmit={handleSubmit}>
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
        <button type="submit" className="ts-button-primary">
          Sign in
        </button>
      </form>
    </main>
  );
}
