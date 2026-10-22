"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@aangan/ui";
import { useI18n } from "@/components/app/i18n-provider";
import { removePushDevice, savePushDevice, sendTestNotification } from "./push-actions";

type State = "checking" | "on" | "off" | "working" | "denied" | "failed";
type Test = "idle" | "sending" | "sent" | "none" | "tooMany";

const subscribeNothing = () => () => {};
const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
// An iPhone shows web push only from a Home Screen app.
const needsHomeScreen = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !("standalone" in navigator && (navigator as { standalone?: boolean }).standalone);

/** The VAPID public key (URL-safe base64) as the bytes PushManager.subscribe wants. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const b64 = (key + "=".repeat((4 - (key.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Turns web push on or off for this device (account page). Hidden where the browser can't do it. */
export function PushSwitch({ publicKey }: { publicKey: string }) {
  const { t } = useI18n();
  const supported = useSyncExternalStore(subscribeNothing, canPush, () => false);
  const iphoneHint = useSyncExternalStore(subscribeNothing, () => !canPush() && needsHomeScreen(), () => false);
  const [state, setState] = useState<State>("checking");
  const [test, setTest] = useState<Test>("idle");

  useEffect(() => {
    if (!supported) return;
    let live = true;
    navigator.serviceWorker.getRegistration("/").then(async (reg) => {
      const sub = await reg?.pushManager.getSubscription();
      if (live) setState(Notification.permission === "denied" ? "denied" : sub ? "on" : "off");
    }).catch(() => live && setState("off"));
    return () => { live = false; };
  }, [supported]);

  if (!supported) return <p className="text-sm text-muted-foreground">{iphoneHint ? t("push.iphone") : t("push.unsupported")}</p>;

  async function turnOn() {
    setState("working");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      const r = await savePushDevice(sub.toJSON());
      if (!r.ok) {
        await sub.unsubscribe().catch(() => undefined);
        return setState("failed");
      }
      setState("on");
    } catch {
      setState("failed");
    }
  }

  async function turnOff() {
    setState("working");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushDevice(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } catch {
      setState("failed");
    }
  }

  async function sendTest() {
    setTest("sending");
    try {
      const r = await sendTestNotification();
      setTest(r.tooMany ? "tooMany" : r.ok ? "sent" : "none");
    } catch {
      setTest("none");
    }
  }

  const testMessage = { idle: "", sending: t("push.working"), sent: t("push.testSent"), none: t("push.testNone"), tooMany: t("push.testTooMany") }[test];
  const message = { checking: "", on: t("push.on"), off: t("push.off"), working: t("push.working"), denied: t("push.denied"), failed: t("push.failed") }[state];
  return (
    <div className="space-y-3">
      <p aria-live="polite" className="text-sm">{message}</p>
      <p aria-live="polite" className="text-sm text-muted-foreground">{testMessage}</p>
      {state === "on" ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={sendTest} disabled={test === "sending"} className="gap-2 bg-card">
            <Bell className="size-4" aria-hidden="true" /> {t("push.sendTest")}
          </Button>
          <Button type="button" variant="outline" onClick={turnOff} className="gap-2 bg-card">
            <BellOff className="size-4" aria-hidden="true" /> {t("push.turnOff")}
          </Button>
        </div>
      ) : (
        <Button type="button" onClick={turnOn} disabled={state === "working" || state === "checking"} className="gap-2">
          <Bell className="size-4" aria-hidden="true" /> {t("push.turnOn")}
        </Button>
      )}
    </div>
  );
}
