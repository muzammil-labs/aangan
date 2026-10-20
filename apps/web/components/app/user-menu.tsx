"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { DropdownMenu } from "radix-ui";
import { Check, Inbox, Languages, LogOut, Moon, UserRound } from "lucide-react";
import { setLanguage } from "@/app/(app)/account/actions";
import { useI18n } from "@/components/app/i18n-provider";
import { READY_LOCALES } from "@/lib/i18n";

const itemClass =
  "flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 text-sm outline-none select-none data-[highlighted]:bg-muted";

/** Avatar button with the person's name, role, dark-mode choice and log out. */
export function UserMenu({ name, email, role }: { name: string; email: string | null; role: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  // Read lazily in the browser. The switch only renders inside the opened menu, so the server's
  // "light" value never has to match during hydration.
  const [dark, setDark] = useState(() => typeof document !== "undefined" && document.documentElement.dataset.theme === "dark");
  const signOut = useRef<HTMLFormElement>(null);
  const { t, locale } = useI18n();
  const [pending, startTransition] = useTransition();

  function toggleDark(on: boolean) {
    setDark(on);
    if (on) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem("aangan-theme", on ? "dark" : "light");
    } catch {
      // Private mode: the choice just isn't remembered.
    }
  }

  return (
    <>
      <form ref={signOut} action="/auth/signout" method="post" className="hidden" />
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          aria-label={t("shell.accountMenu", { name })}
          className="inline-flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="inline-flex size-9 items-center justify-center rounded-full bg-brand text-sm font-semibold text-primary-foreground">
            {initials}
          </span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={8}
            className="z-50 w-64 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          >
            <div className="px-3 py-2.5">
              <p className="truncate text-sm font-semibold">{name}</p>
              {email && <p className="truncate text-xs text-muted-foreground">{email}</p>}
              <p className="mt-1 text-xs font-medium text-brand">{role}</p>
            </div>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item asChild className={itemClass}>
              <Link href="/inbox">
                <Inbox className="size-4 text-muted-foreground" aria-hidden="true" /> {t("shell.inbox")}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild className={itemClass}>
              <Link href="/account">
                <UserRound className="size-4 text-muted-foreground" aria-hidden="true" /> {t("shell.yourAccount")}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.CheckboxItem
              checked={dark}
              onCheckedChange={(v) => toggleDark(v === true)}
              onSelect={(e) => e.preventDefault()}
              className={itemClass}
            >
              <Moon className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="flex-1">{t("shell.darkMode")}</span>
              <span
                aria-hidden="true"
                className={`relative h-5 w-9 rounded-full transition-colors ${dark ? "bg-brand" : "bg-input/60"}`}
              >
                <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] ${dark ? "left-[18px]" : "left-0.5"}`} />
              </span>
            </DropdownMenu.CheckboxItem>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Label className="flex items-center gap-2 px-3 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
              <Languages className="size-3.5" aria-hidden="true" /> {t("language.label")}
            </DropdownMenu.Label>
            <DropdownMenu.RadioGroup value={locale} onValueChange={(v) => startTransition(() => setLanguage(v))}>
              {READY_LOCALES.map((l) => (
                <DropdownMenu.RadioItem key={l} value={l} disabled={pending} lang={l} onSelect={(e) => e.preventDefault()} className={itemClass}>
                  <span className="flex-1">{t(`language.names.${l}`)}</span>
                  <DropdownMenu.ItemIndicator>
                    <Check className="size-4 text-brand" aria-hidden="true" />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item onSelect={() => signOut.current?.requestSubmit()} className={`${itemClass} text-destructive`}>
              <LogOut className="size-4" aria-hidden="true" /> {t("shell.logOut")}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </>
  );
}
