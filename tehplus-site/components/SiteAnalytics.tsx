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
let engagedSent = false;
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

function sendYmGoal(goalName: string, params?: Record<string, unknown>) {
  if (typeof window === "undefined" || !isConsentAccepted()) return;
  const ymFn = (
    window as unknown as {
      ym?: (id: number, cmd: string, goal: string, p?: Record<string, unknown>) => void;
    }
  ).ym;
  if (YM_ID && typeof ymFn === "function") {
    ymFn(YM_ID, "reachGoal", goalName, params);
  }
}

function flushEvents() {
  if (eventQueue.length === 0) return;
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

function markSessionEngaged(reason: string) {
  if (engagedSent || typeof window === "undefined") return;
  engagedSent = true;
  eventQueue.push({
    sessionId: getSessionId(),
    eventType: "engaged_session",
    eventLabel: reason,
    durationSec: activeSeconds,
    deviceType: getDeviceType(),
    utmSource: utmCache.source,
    utmCampaign: utmCache.campaign,
  });
  sendYmGoal("engaged_session", { reason });
}

function pushMetricEvent(
  eventType: string,
  eventLabel: string,
  ymGoalName?: string,
  params?: Record<string, unknown>,
  immediate = false
) {
  if (typeof window === "undefined") return;

  if (ymGoalName) {
    sendYmGoal(ymGoalName, params);
  }

  eventQueue.push({
    sessionId: getSessionId(),
    eventType,
    eventLabel: eventLabel.slice(0, 120),
    durationSec: activeSeconds,
    deviceType: getDeviceType(),
    utmSource: utmCache.source,
    utmCampaign: utmCache.campaign,
  });

  if (immediate || eventQueue.length >= 4) {
    flushEvents();
  }
}

/**
 * Универсальный вызов из компонентов сайта (формы, кнопки, карточки услуг).
 * Поддерживает как старые имена событий (booking_completed, click_phone), так и новые (generate_lead, phone_click).
 */
export function trackUserAction(actionName: string, params?: Record<string, unknown>) {
  if (typeof window === "undefined") return;

  const normalized = actionName.trim();

  // Нормализация к новым стандартным метрикам
  if (normalized === "booking_completed" || normalized === "generate_lead") {
    markSessionEngaged("generate_lead");
    pushMetricEvent("funnel_step", "generate_lead", "generate_lead", params, true);
    sendYmGoal("booking_completed", params);
    return;
  }

  if (normalized === "form_start") {
    markSessionEngaged("form_start");
    pushMetricEvent("funnel_step", "form_start", "form_start", params, true);
    return;
  }

  if (normalized === "click_phone" || normalized === "phone_click") {
    markSessionEngaged("phone_click");
    pushMetricEvent("contact_action", "phone_click", "phone_click", params, true);
    sendYmGoal("click_phone", params);
    return;
  }

  if (normalized === "click_route" || normalized === "map_or_address_click") {
    markSessionEngaged("map_or_address_click");
    pushMetricEvent("contact_action", "map_or_address_click", "map_or_address_click", params, true);
    sendYmGoal("click_route", params);
    return;
  }

  if (normalized === "messenger_click") {
    markSessionEngaged("messenger_click");
    pushMetricEvent("contact_action", "messenger_click", "messenger_click", params, true);
    return;
  }

  markSessionEngaged(normalized);
  pushMetricEvent("click_action", normalized, normalized, params);
}

export function SiteAnalytics() {
  const pathname = usePathname();
  const isFirstRoute = useRef(true);
  const [consent, setConsent] = useState<ConsentStatus | null>(null);

  // 1. Читаем сохранённый выбор пользователя по cookie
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

  // 2. Учёт переходов между страницами в SPA
  useEffect(() => {
    if (isFirstRoute.current) {
      isFirstRoute.current = false;
      return;
    }

    if (consent === "accepted") {
      const ymFn = (window as unknown as { ym?: (id: number, cmd: string, url: string) => void }).ym;
      if (YM_ID && typeof ymFn === "function") {
        ymFn(YM_ID, "hit", window.location.href);
      }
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

  // 3. Сбор всех 10 поведенческих метрик
  useEffect(() => {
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

    // Таймер активного времени + автоматический критерий Engaged Session (>= 15 сек)
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        activeSeconds += 1;
        if (activeSeconds === 15) {
          markSessionEngaged("active_15s");
        }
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

    // Метрика 7: Глубина скролла (25%, 50%, 75%, 90%, 100%)
    const reachedScroll = new Set<number>();
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const percent = Math.round((window.scrollY / docHeight) * 100);
      for (const milestone of [25, 50, 75, 90, 100]) {
        if (percent >= milestone && !reachedScroll.has(milestone)) {
          reachedScroll.add(milestone);
          if (milestone >= 50) {
            markSessionEngaged(`scroll_${milestone}`);
          }
          pushMetricEvent(
            "scroll_depth",
            `${milestone}%`,
            milestone === 50 || milestone === 90 ? `scroll_${milestone}` : undefined
          );
        }
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // Метрика 1 (form_view) + просмотр секций сайта
    const seenSections = new Set<string>();
    let formViewed = false;
    const sectionIds = ["docs", "services", "law", "booking", "faq", "contacts"];
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          if (id && !seenSections.has(id)) {
            seenSections.add(id);
            pushMetricEvent("section_view", id);
          }
          if ((id === "booking" || entry.target.tagName === "FORM") && !formViewed) {
            formViewed = true;
            pushMetricEvent("funnel_step", "form_view", "form_view", undefined, true);
          }
        });
      },
      { threshold: 0.25 }
    );

    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    const bookingFormEl = document.querySelector("#booking form") || document.querySelector("form");
    if (bookingFormEl) observer.observe(bookingFormEl);

    // Метрика 2 (form_start) и Метрика 3 (generate_lead) — автоперехват на форме записи
    let formStarted = false;
    const onFormFocusIn = (e: FocusEvent) => {
      if (formStarted) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("#booking") || target.closest("form")) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
          formStarted = true;
          markSessionEngaged("form_start");
          pushMetricEvent("funnel_step", "form_start", "form_start", undefined, true);
        }
      }
    };

    const onFormSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement | null;
      if (!form) return;
      if (form.closest("#booking") || form.querySelector('input[name="carNumber"], input[type="tel"]')) {
        markSessionEngaged("generate_lead");
        pushMetricEvent("funnel_step", "generate_lead", "generate_lead", undefined, true);
        sendYmGoal("booking_completed");
      }
    };

    // Метрики 4, 5, 6, 8, 9 — единый делегированный перехватчик кликов
    const sentOnceActions = new Set<string>();
    const onDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const anchor = target.closest("a") as HTMLAnchorElement | null;
      const button = target.closest("button") as HTMLButtonElement | null;
      const clickable = anchor || button;
      const href = anchor?.getAttribute("href") || "";
      const text = (clickable?.innerText || clickable?.getAttribute("aria-label") || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 60);

      // 4. Клик по телефону (tel:)
      if (href.startsWith("tel:")) {
        markSessionEngaged("phone_click");
        pushMetricEvent("contact_action", "phone_click", "phone_click", { phone: href }, true);
        sendYmGoal("click_phone");
        return;
      }

      // 5. Переход в мессенджер (WhatsApp, Telegram, MAX, Viber)
      if (/wa\.me|whatsapp\.com|t\.me|telegram\.me|max\.ru|viber:/i.test(href)) {
        markSessionEngaged("messenger_click");
        pushMetricEvent("contact_action", "messenger_click", "messenger_click", { href }, true);
        return;
      }

      // 6. Клик по карте, адресу или маршруту
      if (
        /yandex\.ru\/maps|yandex\.com\/maps|2gis\.ru|google\.com\/maps|maps\.apple\.com/i.test(href) ||
        /маршрут|на карте|добраться|доватора,\s*271/i.test(text)
      ) {
        markSessionEngaged("map_or_address_click");
        pushMetricEvent("contact_action", "map_or_address_click", "map_or_address_click", { label: text }, true);
        sendYmGoal("click_route");
        return;
      }

      // 8. Якорные CTA-кнопки «Записаться» (ведущие к #booking)
      if (
        href === "#booking" ||
        href.endsWith("/#booking") ||
        (button && /записаться|выбрать время|оформить/i.test(text) && !button.closest("#booking"))
      ) {
        const parentSection = clickable?.closest("section, header, footer");
        const blockName = parentSection?.id || parentSection?.tagName.toLowerCase() || "page";
        const ctaLabel = `${blockName}: ${text || "Записаться"}`;
        markSessionEngaged("cta_anchor_click");
        pushMetricEvent("cta_anchor_click", ctaLabel, "cta_anchor_click", { block: blockName });
        return;
      }

      // 9. Взаимодействие с доказательствами доверия (FAQ, отзывы, аттестат РСА, видео/фото)
      const isFaqClick = Boolean(target.closest("summary, details, #faq"));
      const isTrustBlock = Boolean(target.closest("#docs, #reviews, [data-trust]")) || /отзыв|рса|аттестат|лиценз|вопрос|видео/i.test(text);
      if (isFaqClick || isTrustBlock) {
        const trustLabel = isFaqClick ? `FAQ: ${text || "Вопрос"}` : `Доверие: ${text || "Документ / отзыв"}`;
        const key = `trust:${trustLabel}`;
        if (!sentOnceActions.has(key)) {
          sentOnceActions.add(key);
          markSessionEngaged("trust_interaction");
          pushMetricEvent("trust_interaction", trustLabel, "trust_interaction");
        }
      }
    };

    document.addEventListener("focusin", onFormFocusIn, true);
    document.addEventListener("submit", onFormSubmit, true);
    document.addEventListener("click", onDocumentClick, true);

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
      document.removeEventListener("focusin", onFormFocusIn, true);
      document.removeEventListener("submit", onFormSubmit, true);
      document.removeEventListener("click", onDocumentClick, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flushOnLeave);
      observer.disconnect();
    };
  }, [consent, pathname]);

  // 4. Технический мониторинг JS-ошибок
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