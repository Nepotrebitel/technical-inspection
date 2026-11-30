"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import Link from "next/link";

const YM_ID = Number(process.env.NEXT_PUBLIC_YM_ID || "114773817");
const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const CONSENT_STORAGE_KEY = "tp_cookie_consent";

type ConsentStatus = "pending" | "accepted" | "rejected";

type QueuedEvent = {
  sessionId: string;
  eventType: string;
  eventLabel?: string;
  durationSec: number;
  deviceType: string;
  utmSource?: string;
  utmCampaign?: string;
};

let eventQueue: QueuedEvent[] = [];
let activeSeconds = 0;
let sessionIdCache = "";
let utmCache: { source?: string; campaign?: string } = {};
const reportedErrors = new Set<string>();

function isConsentAccepted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(CONSENT_STORAGE_KEY) === "accepted";
  } catch {
    return false;
  }
}

function getDeviceType(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  if (window.innerWidth < 768) return "mobile";
  if (window.innerWidth < 1024) return "tablet";
  return "desktop";
}

function getSessionId(): string {
  if (sessionIdCache) return sessionIdCache;
  if (typeof window === "undefined") return "ssr-session";
  try {
    const existing = sessionStorage.getItem("tp_sid");
    if (existing) {
      sessionIdCache = existing;
      return existing;
    }
    const generated = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem("tp_sid", generated);
    sessionIdCache = generated;
    return generated;
  } catch {
    sessionIdCache = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return sessionIdCache;
  }
}

function flushEvents() {
  if (!isConsentAccepted() || eventQueue.length === 0) return;
  const batch = eventQueue.slice(0, 30);
  eventQueue = eventQueue.slice(30);

  const body = JSON.stringify({ events: batch });
  const url = `${API_BASE_URL}/api/analytics/track`;

  if (typeof navigator !== "undefined" && navigator.sendBeacon) {
    const blob = new Blob([body], { type: "application/json" });
    navigator.sendBeacon(url, blob);
  } else {
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }
}

/**
 * Отправка целевого действия в Яндекс.Метрику и в БД FastAPI.
 * Срабатывает ТОЛЬКО после того, как пользователь нажал «Принять» в cookie-баннере.
 */
export function trackUserAction(actionName: string, params?: Record<string, unknown>) {
  if (typeof window === "undefined" || !isConsentAccepted()) return;

  const ymFn = (
    window as unknown as {
      ym?: (id: number, cmd: string, goal: string, p?: Record<string, unknown>) => void;
    }
  ).ym;
  if (YM_ID && typeof ymFn === "function") {
    ymFn(YM_ID, "reachGoal", actionName, params);
  }

  eventQueue.push({
    sessionId: getSessionId(),
    eventType: "click_action",
    eventLabel: actionName,
    durationSec: activeSeconds,
    deviceType: getDeviceType(),
    utmSource: utmCache.source,
    utmCampaign: utmCache.campaign,
  });

  if (eventQueue.length >= 5) {
    flushEvents();
  }
}

export function SiteAnalytics() {
  const pathname = usePathname();
  const isFirstRoute = useRef(true);
  const [consent, setConsent] = useState<ConsentStatus | null>(null);

  // 1. Читаем сохранённый выбор пользователя при загрузке страницы
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (saved === "accepted" || saved === "rejected") {
        setConsent(saved);
      } else {
        setConsent("pending");
      }
    } catch {
      setConsent("pending");
    }
  }, []);

  // 2. Учёт переходов между страницами в режиме SPA (только если согласие получено)
  useEffect(() => {
    if (consent !== "accepted") return;

    if (isFirstRoute.current) {
      isFirstRoute.current = false;
      return;
    }

    const ymFn = (window as unknown as { ym?: (id: number, cmd: string, url: string) => void }).ym;
    if (YM_ID && typeof ymFn === "function") {
      ymFn(YM_ID, "hit", window.location.href);
    }

    eventQueue.push({
      sessionId: getSessionId(),
      eventType: "page_view",
      eventLabel: pathname,
      durationSec: activeSeconds,
      deviceType: getDeviceType(),
      utmSource: utmCache.source,
      utmCampaign: utmCache.campaign,
    });
  }, [pathname, consent]);

  // 3. Запуск поведенческой аналитики строго ПОСЛЕ согласия пользователя
  useEffect(() => {
    if (consent !== "accepted") return;

    const sid = getSessionId();
    const device = getDeviceType();

    const searchParams = new URLSearchParams(window.location.search);
    let src: string | undefined;
    let cmp: string | undefined;
    try {
      src = searchParams.get("utm_source") || sessionStorage.getItem("tp_utm_source") || undefined;
      cmp = searchParams.get("utm_campaign") || sessionStorage.getItem("tp_utm_campaign") || undefined;
      if (src) sessionStorage.setItem("tp_utm_source", src);
      if (cmp) sessionStorage.setItem("tp_utm_campaign", cmp);
    } catch {
      src = searchParams.get("utm_source") || undefined;
      cmp = searchParams.get("utm_campaign") || undefined;
    }
    utmCache = { source: src, campaign: cmp };

    // Фиксируем вход на сайт
    eventQueue.push({
      sessionId: sid,
      eventType: "page_view",
      eventLabel: window.location.pathname,
      durationSec: 0,
      deviceType: device,
      utmSource: src,
      utmCampaign: cmp,
    });

    // Счётчик активного времени на странице
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        activeSeconds += 1;
        if (activeSeconds % 15 === 0) {
          eventQueue.push({
            sessionId: sid,
            eventType: "session_heartbeat",
            durationSec: activeSeconds,
            deviceType: device,
            utmSource: src,
            utmCampaign: cmp,
          });
          flushEvents();
        }
      }
    }, 1000);

    // Глубина прокрутки (25%, 50%, 75%, 100%)
    const reachedScroll = new Set<number>();
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const percent = Math.round((window.scrollY / docHeight) * 100);
      for (const milestone of [25, 50, 75, 100]) {
        if (percent >= milestone && !reachedScroll.has(milestone)) {
          reachedScroll.add(milestone);
          eventQueue.push({
            sessionId: sid,
            eventType: "scroll_depth",
            eventLabel: `${milestone}%`,
            durationSec: activeSeconds,
            deviceType: device,
            utmSource: src,
            utmCampaign: cmp,
          });
        }
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // Просмотр секций сайта
    const seenSections = new Set<string>();
    const sectionIds = ["docs", "services", "law", "booking", "faq", "contacts"];
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.target.id && !seenSections.has(entry.target.id)) {
            seenSections.add(entry.target.id);
            eventQueue.push({
              sessionId: sid,
              eventType: "section_view",
              eventLabel: entry.target.id,
              durationSec: activeSeconds,
              deviceType: device,
              utmSource: src,
              utmCampaign: cmp,
            });
          }
        });
      },
      { threshold: 0.35 }
    );

    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    // Отправка при уходе со страницы
    const flushOnLeave = () => {
      eventQueue.push({
        sessionId: sid,
        eventType: "session_heartbeat",
        durationSec: activeSeconds,
        deviceType: device,
        utmSource: src,
        utmCampaign: cmp,
      });
      flushEvents();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushOnLeave();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flushOnLeave);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flushOnLeave);
      observer.disconnect();
    };
  }, [consent]);

  // 4. Технический мониторинг JS-ошибок (без cookie и без идентификаторов пользователя)
  useEffect(() => {
    const sendErrorToBackend = (message: string, details?: string) => {
      const fingerprint = `${message}:${details || ""}`;
      if (reportedErrors.has(fingerprint) || reportedErrors.size >= 5) return;
      reportedErrors.add(fingerprint);

      fetch(`${API_BASE_URL}/api/analytics/client-error`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message.slice(0, 480),
          details: details ? details.slice(0, 1900) : undefined,
          urlPath: window.location.pathname,
        }),
        keepalive: true,
      }).catch(() => {});
    };

    const onWindowError = (event: ErrorEvent) => {
      sendErrorToBackend(
        event.message || "JS Error",
        `${event.filename}:${event.lineno}:${event.colno}`
      );
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error
          ? `${event.reason.message}\n${event.reason.stack}`
          : String(event.reason);
      sendErrorToBackend("Unhandled Promise Rejection", reason);
    };

    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);

    return () => {
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  const handleAccept = () => {
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, "accepted");
    } catch {}
    setConsent("accepted");
  };

  const handleReject = () => {
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, "rejected");
    } catch {}
    eventQueue = [];
    setConsent("rejected");
  };

  return (
    <>
      {/* Скрипт Яндекс.Метрики монтируется ТОЛЬКО после нажатия «Принять» */}
      {consent === "accepted" && YM_ID > 0 && (
        <>
          <Script id="yandex-metrika" strategy="afterInteractive">
            {`
              (function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
              m[i].l=1*new Date();
              for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
              k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
              (window, document, "script", "https://mc.yandex.ru/metrika/tag.js?id=${YM_ID}", "ym");

              ym(${YM_ID}, "init", {
                ssr:true,
                webvisor:true,
                clickmap:true,
                ecommerce:"dataLayer",
                accurateTrackBounce:true,
                trackLinks:true
              });
            `}
          </Script>
          <noscript>
            <div>
              <img
                src={`https://mc.yandex.ru/watch/${YM_ID}`}
                style={{ position: "absolute", left: "-9999px" }}
                alt=""
              />
            </div>
          </noscript>
        </>
      )}

      {/* Баннер согласия на обработку cookie по 152-ФЗ */}
      {consent === "pending" && (
        <div
          role="region"
          aria-label="Уведомление об использовании файлов cookie"
          className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 sm:max-w-[440px] z-[150] bg-white/95 backdrop-blur-xl border border-[#E8EBE8] shadow-[0_14px_45px_rgba(0,0,0,0.14)] rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <p className="text-xs sm:text-[13px] text-[#657080] leading-relaxed">
            Мы используем файлы cookie и сервис{" "}
            <strong className="text-[#151C2B] font-semibold">Яндекс.Метрика</strong> для анализа посещаемости и улучшения работы сайта. Подробнее — в{" "}
            <Link href="/privacy" className="underline text-[#5B8E52] font-bold hover:text-[#61403A]">
              Политике конфиденциальности
            </Link>.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleReject}
              className="px-3.5 py-2 rounded-xl bg-[#F8F9F7] hover:bg-[#E8EBE8]/70 border border-[#E8EBE8] text-[#657080] text-xs font-bold transition-colors cursor-pointer"
            >
              Отклонить
            </button>
            <button
              type="button"
              onClick={handleAccept}
              className="px-4 py-2 rounded-xl bg-[#8BBA82] hover:bg-[#77a66f] text-white text-xs font-extrabold transition-colors cursor-pointer shadow-sm"
            >
              Принять
            </button>
          </div>
        </div>
      )}
    </>
  );
}