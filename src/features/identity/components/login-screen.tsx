"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { getSafeRedirectPath, WORKSPACE_HOME_ROUTE } from "@/lib/config/routes";
import { BrandingPanel } from "./branding-panel";
import { LoginForm } from "./login-form";

export function LoginScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading } = useAuth();
  const redirectTo = getSafeRedirectPath(
    searchParams.get("redirect"),
    WORKSPACE_HOME_ROUTE,
  );

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(redirectTo);
    }
  }, [isLoading, isAuthenticated, redirectTo, router]);

  if (isAuthenticated) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
        </div>
      </div>
    );
  }

  return (
    <main className="grid grid-cols-1 lg:grid-cols-2 min-h-screen w-full bg-background text-foreground overflow-x-hidden">
      <BrandingPanel />
      <LoginForm redirectTo={redirectTo} />
    </main>
  );
}
