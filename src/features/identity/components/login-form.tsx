"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Mail, Lock, ArrowRight } from "lucide-react";
import { LocaleSwitcher } from "@/components/shared/locale-switcher";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { WORKSPACE_HOME_ROUTE } from "@/lib/config/routes";
import { formatAuthError } from "../utils/error-formatter";

interface LoginFormProps {
  onSubmitSuccess?: () => void;
  redirectTo?: string;
}

export function LoginForm({
  onSubmitSuccess,
  redirectTo = WORKSPACE_HOME_ROUTE,
}: LoginFormProps) {
  const router = useRouter();
  const { login } = useAuth();
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await login({ email, password });
      if (onSubmitSuccess) {
        onSubmitSuccess();
      } else {
        router.replace(redirectTo);
      }
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err, t, "auth.loginErrorDefault"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative flex flex-col justify-between min-h-screen p-6 sm:p-10 bg-white dark:bg-[#090b0c] text-zinc-900 dark:text-zinc-100 transition-colors duration-300">
      {/* Top Right Controls (VI/EN & Theme Switcher) */}
      <div className="flex items-center justify-end gap-3 w-full">
        <LocaleSwitcher />
        <ThemeToggle />
      </div>

      {/* Main Form Box */}
      <div className="w-full max-w-sm mx-auto my-auto space-y-7 py-6">
        {/* Mobile Logo (Wareflex style) */}
        <div className="lg:hidden flex justify-center pb-4">
          <Image
            src="/logo_logix.png"
            alt="LogiX Logo"
            width={160}
            height={160}
            priority
            style={{ width: "auto" }}
            className="h-32 sm:h-40 max-w-70 object-contain"
          />
        </div>

        {/* Header Title & Subtitle */}
        <div className="text-center lg:text-left space-y-1.5">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t("auth.loginTitle")}
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {t("auth.loginSubtitle")}
          </p>
        </div>

        {/* Form Inputs */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <div className="p-3 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl">
              {errorMessage}
            </div>
          )}

          {/* Email Field */}
          <div className="space-y-1.5">
            <label
              htmlFor="email"
              className="block text-xs mb-2 font-semibold text-zinc-700 dark:text-zinc-300"
            >
              {t("auth.emailLabel")}
            </label>
            <div className="relative flex items-center">
              <Mail className="absolute left-3.5 h-4 w-4 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder={t("auth.emailPlaceholder")}
                className="w-full h-11 pl-10 pr-4 bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800/80 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
              />
            </div>
          </div>

          {/* Password Field */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                {t("auth.passwordLabel")}
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
              >
                {t("auth.forgotPasswordLink")}
              </Link>
            </div>
            <div className="relative flex items-center">
              <Lock className="absolute left-3.5 h-4 w-4 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder={t("auth.passwordPlaceholder")}
                className="w-full h-11 pl-10 pr-4 bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800/80 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
              />
            </div>
          </div>

          {/* Primary Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-11 mt-10 bg-[#10b981] hover:bg-[#059669] text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition-all shadow-md active:scale-[0.99] disabled:opacity-60 cursor-pointer text-sm"
          >
            <span>{isLoading ? "..." : t("auth.submitButton")}</span>
            {!isLoading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        {/* Footer Register Link */}
        <div className="text-center text-xs text-zinc-600 dark:text-zinc-400">
          <span>{t("auth.noAccountText")} </span>
          <Link
            href="/register"
            className="font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
          >
            {t("auth.registerText")}
          </Link>
        </div>
      </div>

      {/* Footer Copyright */}
      <div className="text-center py-2 text-[11px] text-zinc-400 dark:text-zinc-600">
        {t("auth.copyright")}
      </div>
    </div>
  );
}
