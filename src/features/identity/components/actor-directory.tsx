"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { isApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { EntityLabel } from "@/components/shared/entity-label";
import { getOrganizationMembersApi } from "../api/auth.api";
import { IAM_PERMISSIONS, type OrgMember } from "../schemas/auth.schema";

type ActorProfile = Pick<OrgMember, "displayName" | "email">;
type ActorState =
  | { kind: "system" }
  | { kind: "known"; profile: ActorProfile }
  | { kind: "loading" | "unavailable" | "denied" | "failed" };

export function ActorDirectory({
  actorIds,
  hideNotice = false,
  children,
}: {
  actorIds: readonly (string | null)[];
  hideNotice?: boolean;
  children: (resolve: (actorId: string | null) => ActorState) => ReactNode;
}) {
  const { user, activeTenant, accessToken, hasPermission } = useAuth();
  const { t } = useTranslation();
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    scope: string;
    members: Map<string, ActorProfile>;
    error: unknown;
    failed: boolean;
  } | null>(null);
  const tenantId = activeTenant?.id;
  const userId = user?.id;
  const canReadMembers = hasPermission(IAM_PERMISSIONS.MEMBER_READ);
  const needsDirectory = actorIds.some((id) => id !== null && id !== userId);
  const scope = JSON.stringify([tenantId, userId, accessToken, retry]);
  const current = result?.scope === scope ? result : null;

  useEffect(() => {
    if (!needsDirectory || !canReadMembers || !tenantId || !accessToken) return;
    const controller = new AbortController();
    getOrganizationMembersApi(tenantId, accessToken, controller.signal)
      .then((members) => {
        if (!controller.signal.aborted)
          setResult({
            scope,
            members: new Map(members.map((member) => [member.userId, member])),
            error: null,
            failed: false,
          });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setResult({ scope, members: new Map(), error, failed: true });
      });
    return () => controller.abort();
  }, [needsDirectory, canReadMembers, tenantId, accessToken, scope]);

  const denied =
    !canReadMembers ||
    (isApiError(current?.error) &&
      (current.error.status === 401 || current.error.status === 403));

  const resolve = (actorId: string | null): ActorState => {
    if (actorId === null) return { kind: "system" };
    if (!tenantId || !user || !accessToken) return { kind: "unavailable" };
    if (actorId === user.id) return { kind: "known", profile: user };
    if (!canReadMembers) return { kind: "denied" };
    if (!current) return { kind: "loading" };
    if (current.failed) return denied ? { kind: "denied" } : { kind: "failed" };
    const profile = current.members.get(actorId);
    return profile ? { kind: "known", profile } : { kind: "unavailable" };
  };

  return (
    <>
      {!hideNotice && needsDirectory && current?.failed && !denied ? (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-xs text-destructive"
        >
          <div className="flex items-start gap-2">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <span className="leading-relaxed">
              {t("displayLabels.actorLoadError")}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={() => setRetry((value) => value + 1)}
          >
            <RefreshCw aria-hidden="true" className="size-3" />
            {t("displayLabels.retry")}
          </Button>
        </div>
      ) : null}
      {children(resolve)}
    </>
  );
}

export function ActorLabel({
  actorId,
  actor,
}: {
  actorId: string | null;
  actor: ActorState;
}) {
  const { t } = useTranslation();
  if (actor.kind === "system") return <span>{t("displayLabels.system")}</span>;
  if (!actorId) return <span>{t("displayLabels.actorUnavailable")}</span>;
  if (actor.kind === "denied") {
    return (
      <span className="text-muted-foreground">
        {t("displayLabels.actorDeniedShort")}
      </span>
    );
  }
  return (
    <EntityLabel
      id={actorId}
      name={actor.kind === "known" ? actor.profile.displayName : undefined}
      code={actor.kind === "known" ? actor.profile.email : undefined}
      fallback={t(
        actor.kind === "loading"
          ? "displayLabels.loading"
          : actor.kind === "failed"
            ? "displayLabels.actorLoadError"
            : "displayLabels.actorUnavailable"
      )}
    />
  );
}
