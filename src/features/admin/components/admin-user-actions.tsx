"use client";

import { useState } from "react";
import { Loader2, LockKeyhole, LockOpen, MoreHorizontal, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslation } from "@/lib/i18n";
import { adminErrorKey, updateAdminUserStatusApi } from "../api/admin.api";
import type { UserPage } from "../types/admin.types";

type AdminUserItem = UserPage["items"][number];

export function AdminUserActions({
  user,
  currentUserId,
  onUpdated,
}: {
  user: AdminUserItem;
  currentUserId?: string;
  onUpdated: () => void;
}) {
  const { t } = useTranslation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isProtected = user.isSuperAdmin || user.id === currentUserId;
  const isActive = user.status === "ACTIVE";
  const nextStatus: "ACTIVE" | "LOCKED" = isActive ? "LOCKED" : "ACTIVE";

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      await updateAdminUserStatusApi(user.id, nextStatus);
      toast.success(
        t(
          isActive
            ? "admin.actions.lockAccountSuccess"
            : "admin.actions.unlockAccountSuccess",
          { name: user.displayName },
        ),
      );
      setConfirmOpen(false);
      onUpdated();
    } catch (cause: unknown) {
      toast.error(t(adminErrorKey(cause)));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("admin.actions.userMenu", { name: user.displayName })}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {isProtected ? (
            <DropdownMenuItem disabled>
              <ShieldCheck className="size-4" />
              {t("admin.actions.protectedAccount")}
            </DropdownMenuItem>
          ) : isActive ? (
            <DropdownMenuItem
              onClick={() => setConfirmOpen(true)}
              className="text-destructive focus:text-destructive cursor-pointer"
            >
              <LockKeyhole className="size-4" />
              {t("admin.actions.lockAccount")}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onClick={() => setConfirmOpen(true)}
              className="text-emerald-600 focus:text-emerald-600 dark:text-emerald-400 dark:focus:text-emerald-400 cursor-pointer"
            >
              <LockOpen className="size-4" />
              {t("admin.actions.unlockAccount")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-lg p-6 gap-5">
          <AlertDialogHeader className="gap-2">
            <AlertDialogTitle className="text-base sm:text-lg font-semibold">
              {t(
                isActive
                  ? "admin.actions.lockConfirmTitle"
                  : "admin.actions.unlockConfirmTitle",
              )}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed">
              {t(
                isActive
                  ? "admin.actions.lockConfirmDescription"
                  : "admin.actions.unlockConfirmDescription",
                { name: user.displayName, email: user.email },
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2.5 pt-1">
            <AlertDialogCancel disabled={isSubmitting}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant={isActive ? "destructive" : "default"}
              disabled={isSubmitting}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirm();
              }}
            >
              {isSubmitting ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : null}
              {t(
                isActive
                  ? "admin.actions.lockAccount"
                  : "admin.actions.unlockAccount",
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
