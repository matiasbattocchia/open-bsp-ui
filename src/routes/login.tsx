import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { returnPath, supabase } from "@/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { GoogleOutlined, GithubOutlined } from "@ant-design/icons";

type OAuthProvider = "google" | "github";

/** What the site says of the service, for whoever gets here first. */
const LINKS = [
  { label: "Precios", path: "pricing" },
  { label: "Términos", path: "terms" },
  { label: "Privacidad", path: "privacy-policy" },
  { label: "Reembolsos", path: "refund-policy" },
];

export const Route = createFileRoute("/login")({
  validateSearch: (search): { redirect?: string; email?: string } => ({
    redirect: (search.redirect as string) || undefined,
    email: (search.email as string) || undefined,
  }),
  component: Login,
});

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const { redirect, email: showEmail } = Route.useSearch();

  const { translate: t } = useTranslation();

  async function handleLogInWithOauth(provider: OAuthProvider) {
    await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: window.location.origin + returnPath(redirect || "/"),
      },
    });
  }

  async function handleLogInWithEmail(e?: React.FormEvent) {
    if (e) e.preventDefault();

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setMessage(t("¡Credenciales inválidas!"));
    } else {
      setEmail("");
      setPassword("");
    }
  }

  return (
    <div className="flex flex-col gap-9 justify-center-safe items-center bg-background text-foreground h-dvh w-screen overflow-y-auto py-6">
      <div className="flex flex-col gap-3 items-center w-[300px] text-center">
        <div className="text-primary tracking-tighter font-bold text-[36px]">
          OpenBSP
        </div>

        <div className="text-[16px] leading-relaxed">
          {t(
            "Respondé a tus clientes en WhatsApp, Instagram y TikTok desde un solo lugar, a mano o con agentes de IA.",
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 w-[250px]">
        <button
          type="button"
          className="primary bg-blue-500 hover:bg-blue-400 text-white w-full border-none"
          onClick={() => handleLogInWithOauth("google")}
        >
          <GoogleOutlined /> {t("Continuar con Google")}
        </button>

        <button
          type="button"
          className="primary bg-gray-900 hover:bg-gray-800 text-white w-full border-none"
          onClick={() => handleLogInWithOauth("github")}
        >
          <GithubOutlined /> {t("Continuar con GitHub")}
        </button>

        <div
          className={`border-b border-border w-full ${showEmail ? "" : "hidden"}`}
        />

        <form
          onSubmit={handleLogInWithEmail}
          className={`login-form ${showEmail ? "" : "hidden"}`}
        >
          <label>
            <div className="label">{t("Correo electrónico")}</div>
            <input
              className="text"
              placeholder="gori@gmail.com"
              type="text"
              onChange={(e) => setEmail(e.target.value)}
              value={email}
            />
          </label>

          <label>
            <div className="label">{t("Contraseña")}</div>
            <input
              className="text"
              placeholder="******"
              type="password"
              onChange={(e) => setPassword(e.target.value)}
              value={password}
            />
          </label>

          {message && (
            <div className="self-center text-destructive text-md">
              {message}
            </div>
          )}

          <button type="submit" className="primary w-full mt-[16px]">
            {t("Entrar")}
          </button>
        </form>
      </div>

      <div className="flex flex-col gap-3 items-center w-[300px] text-center text-muted-foreground">
        <div className="text-[14px] leading-relaxed">
          <div>{t("Empezá gratis, sin tarjeta de crédito.")}</div>
          <div>{t("Planes desde $5 al mes.")}</div>
        </div>

        <div className="flex gap-4 text-[12px]">
          {LINKS.map(({ label, path }) => (
            <a
              key={path}
              href={`https://openbsp.dev/${path}`}
              target="_blank"
              rel="noreferrer"
            >
              {t(label)}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
