"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";

type Props = {
  children: ReactNode;
};

export default function AuthGate({ children }: Props) {
  const [status, setStatus] = useState<"checking" | "authenticated" | "guest">("checking");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    fetch("/api/auth/session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((response) => {
        if (active) {
          setStatus(response.ok ? "authenticated" : "guest");
        }
      })
      .catch(() => {
        if (active) setStatus("guest");
      });

    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const response = await fetch(
        mode === "login" ? "/api/auth/login" : "/api/auth/register",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
          }),
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Authentication failed.");
      }

      setPassword("");
      setStatus("authenticated");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });

      if (!response.ok) throw new Error("Logout failed.");

      setEmail("");
      setPassword("");
      setMode("login");
      setStatus("guest");
    } catch {
      setError("Unable to log out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (status === "checking") {
    return (
      <main style={styles.center}>
        <div style={styles.loading}>Loading Twiggy Genie...</div>
      </main>
    );
  }

  if (status === "guest") {
    return (
      <main style={styles.center}>
        <section style={styles.card}>
          <div style={styles.logo}>TG</div>
          <h1 style={styles.heading}>Twiggy Genie</h1>
          <p style={styles.subtitle}>
            Your personal AI food ordering assistant.
          </p>

          <div style={styles.tabs}>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              style={mode === "login" ? styles.activeTab : styles.tab}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              style={mode === "register" ? styles.activeTab : styles.tab}
            >
              Sign up
            </button>
          </div>

          <form onSubmit={submit} style={styles.form}>
            <label style={styles.label} htmlFor="twiggy-email">Email</label>
            <input
              id="twiggy-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              style={styles.input}
            />

            <label style={styles.label} htmlFor="twiggy-password">Password</label>
            <input
              id="twiggy-password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={10}
              maxLength={128}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 10 characters"
              style={styles.input}
            />

            {error && <p role="alert" style={styles.error}>{error}</p>}

            <button type="submit" disabled={busy} style={styles.submit}>
              {busy
                ? "Please wait..."
                : mode === "login"
                  ? "Log in"
                  : "Create account"}
            </button>
          </form>

          <p style={styles.footer}>
            {mode === "login"
              ? "New to Twiggy Genie? Create an account above."
              : "Already have an account? Choose Login above."}
          </p>
        </section>
      </main>
    );
  }

  return (
    <>
      <div style={styles.accountBar}>
        <span>Signed in to Twiggy Genie</span>
        <button
          type="button"
          onClick={logout}
          disabled={busy}
          style={styles.logout}
        >
          {busy ? "Please wait..." : "Log out"}
        </button>
      </div>
      {children}
    </>
  );
}

const styles = {
  center: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px",
    background: "#fff8f2",
    fontFamily: "Arial, sans-serif",
  },
  card: {
    width: "100%",
    maxWidth: "410px",
    padding: "34px",
    background: "#ffffff",
    border: "1px solid #f0dfd2",
    borderRadius: "18px",
    boxShadow: "0 12px 40px rgba(80, 45, 20, 0.08)",
  },
  logo: {
    width: "48px",
    height: "48px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "14px",
    background: "#f97316",
    color: "#ffffff",
    fontSize: "18px",
    fontWeight: 800,
  },
  heading: {
    margin: "20px 0 6px",
    fontSize: "29px",
    color: "#29201b",
  },
  subtitle: {
    margin: "0 0 24px",
    color: "#77685f",
    fontSize: "14px",
  },
  tabs: {
    display: "flex",
    gap: "8px",
    padding: "4px",
    background: "#f7f1ec",
    borderRadius: "10px",
  },
  tab: {
    flex: 1,
    padding: "11px",
    border: 0,
    borderRadius: "8px",
    background: "transparent",
    color: "#62554c",
    cursor: "pointer",
  },
  activeTab: {
    flex: 1,
    padding: "11px",
    border: 0,
    borderRadius: "8px",
    background: "#ffffff",
    color: "#c2410c",
    fontWeight: 700,
    cursor: "pointer",
    boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
  },
  form: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "10px",
    marginTop: "22px",
  },
  label: {
    marginTop: "5px",
    color: "#40352e",
    fontSize: "13px",
    fontWeight: 600,
  },
  input: {
    width: "100%",
    boxSizing: "border-box" as const,
    padding: "13px",
    border: "1px solid #e5d8ce",
    borderRadius: "9px",
    fontSize: "14px",
    outlineColor: "#f97316",
  },
  submit: {
    marginTop: "12px",
    padding: "14px",
    border: 0,
    borderRadius: "9px",
    background: "#ea580c",
    color: "#ffffff",
    fontSize: "15px",
    fontWeight: 700,
    cursor: "pointer",
  },
  error: {
    margin: "5px 0",
    color: "#b91c1c",
    fontSize: "13px",
  },
  footer: {
    marginTop: "20px",
    color: "#77685f",
    fontSize: "12px",
    textAlign: "center" as const,
  },
  loading: {
    color: "#9a3412",
    fontSize: "15px",
    fontWeight: 600,
  },
  accountBar: {
    display: "flex",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: "14px",
    padding: "9px 18px",
    background: "#fff8f2",
    borderBottom: "1px solid #f0dfd2",
    color: "#62554c",
    fontSize: "12px",
  },
  logout: {
    padding: "7px 13px",
    border: "1px solid #e5d8ce",
    borderRadius: "7px",
    background: "#ffffff",
    color: "#9a3412",
    fontWeight: 600,
    cursor: "pointer",
  },
};
