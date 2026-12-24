"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { buildLoginRedirectUrl, LOGIN_ROUTE } from "@/lib/config/routes";
import { clearSessionAndThread } from "@/features/chat/lib/session";

export function ChatAuthGuard({ children }: { children: React.ReactNode }) {
  const {
    isAuthenticated,
    isLoading,
    accessToken,
    tenantTransition,
    recoverTenantContext,
  } = useAuth();
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  React.useEffect(() => {
    if (
      !isLoading &&
      (!isAuthenticated || !accessToken) &&
      tenantTransition !== "unknown" &&
      tenantTransition !== "switching"
    ) {
      clearSessionAndThread();
      router.replace(buildLoginRedirectUrl(pathname, search));
    }
  }, [
    accessToken,
    isAuthenticated,
    isLoading,
    pathname,
    router,
    search,
    tenantTransition,
  ]);

  if (tenantTransition === "switching") {
    return (
      <div
        className="flex h-dvh w-full flex-col items-center justify-center gap-3 bg-background p-6 text-center text-foreground"
        role="status"
      >
        <Loader2
          aria-hidden="true"
          className="size-8 animate-spin text-primary"
        />
        <p className="text-sm text-muted-foreground">
          {t("admin.inject.switching")}
        </p>
      </div>
    );
  }

  if (tenantTransition === "unknown") {
    return (
      <div
        className="flex h-dvh w-full flex-col items-center justify-center gap-4 bg-background p-6 text-center text-foreground"
        role="status"
      >
        <p>{t("admin.inject.unknown")}</p>
        <Button
          onClick={async () => {
            try {
              await recoverTenantContext();
            } catch {
              toast.error(t("admin.inject.recoveryError"));
            }
          }}
        >
          {t("admin.inject.verify")}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            clearSessionAndThread();
            window.location.replace(
              buildLoginRedirectUrl(pathname, search) || LOGIN_ROUTE,
            );
          }}
        >
          {t("admin.actions.login")}
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex h-dvh w-full flex-col items-center justify-center gap-3 bg-background text-foreground">
        <Loader2
          aria-hidden="true"
          className="size-7 animate-spin text-primary"
        />
        <p className="text-xs text-muted-foreground">
          {t("chat.initializingSession")}
        </p>
      </div>
    );
  }

  if (!isAuthenticated || !accessToken) {
    return null;
  }

  return <>{children}</>;
}
