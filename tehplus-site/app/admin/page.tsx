"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Manrope } from "next/font/google";

const manrope = Manrope({ subsets: ["cyrillic", "latin"], weight: ["400", "500", "600", "700", "800"] });
const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

type BookingStatus = "confirmed" | "completed" | "no_show" | "cancelled";

type BookingItem = {
  id: number;
  carNumber: string;
  phone: string | null;
  category: string;
  date: string;
  time: string;
  status: BookingStatus;
  source: string;
  comment: string | null;
  emailStatus: string;
  maxStatus: string;
  utmSource: string | null;
  consentAccepted: boolean;
  consentTimestamp: string;
  clientIp: string | null;
  createdAt: string;
};

type BlockedSlotItem = {
  id: number;
  date: string;
  time: string;
  reason: string | null;
};

type AnalyticsReport = {
  periodDays: number;
  overview: {
    uniqueVisitors: number;
    engagedSessions?: number;
    engagedRatePercent?: number;
    bounceRatePercent?: number;
    avgActiveTimeSec: number;
    confirmedBookings: number;
    manualBookings?: number;
    totalBookings?: number;
    conversionPercent: number;
    completedVisits: number;
    noShowVisits: number;
    cancelledVisits: number;
  };
  formMetrics?: {
    formView: number;
    formStart: number;
    generateLead: number;
  };
  directContacts?: {
    phoneClick: number;
    messengerClick: number;
    mapOrAddressClick: number;
  };
  contentEngagement?: {
    scroll50: number;
    scroll90: number;
    scroll50Percent: number;
    scroll90Percent: number;
    ctaAnchorClicks: Record<string, number>;
    trustInteractions: Record<string, number>;
  };
  bookingFunnel: { step: string; count: number }[];
  hourlyHeatmap: { time: string; count: number }[];
  devices: Record<string, number>;
  sectionsReached: Record<string, number>;
  topUserActions: Record<string, number>;
  trafficSources: Record<string, number>;
};

type LogItem = {
  id: number;
  level: string;
  source: string;
  message: string;
  details: string | null;
  urlPath: string | null;
  clientIp: string | null;
  createdAt: string;
};

const TIME_SLOTS_ALL = [
  "08:00", "08:15", "08:30", "08:45",
  "09:00", "09:15", "09:30", "09:45",
  "10:00", "10:15", "10:30", "10:45",
  "11:00", "11:15", "11:30", "11:45",
  "12:00", "12:15", "12:30", "12:45",
  "13:00", "13:15", "13:30", "13:45",
  "14:00", "14:15", "14:30", "14:45",
  "15:00", "15:15", "15:30", "15:45",
  "16:00", "16:15", "16:30", "16:45",
  "17:00",
];

const ANALYTICS_PERIODS = [
  { days: 1, label: "Сегодня" },
  { days: 7, label: "7 дней" },
  { days: 14, label: "14 дней" },
  { days: 30, label: "30 дней" },
  { days: 90, label: "90 дней" },
];

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDateRu(isoDate: string): string {
  if (!isoDate) return "";
  const clean = isoDate.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function parseRuDateToIso(ruDate: string): string | null {
  const match = ruDate.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2020) return null;
  return `${yyyy}-${mm}-${dd}`;
}

function RuDateInput({
  value,
  onChange,
  placeholder = "ДД.ММ.ГГГГ",
  required = false,
  className = "",
}: {
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
}) {
  const [text, setText] = useState(() => formatDateRu(value));
  const nativeRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(formatDateRu(value));
  }, [value]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}.${digits.slice(2)}`;
    }
    setText(formatted);

    if (formatted === "") {
      onChange("");
    } else {
      const iso = parseRuDateToIso(formatted);
      if (iso) onChange(iso);
    }
  };

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <input
        type="text"
        inputMode="numeric"
        required={required}
        value={text}
        onChange={handleTextChange}
        placeholder={placeholder}
        maxLength={10}
        className="w-full pr-8 bg-transparent focus:outline-none"
      />
      <button
        type="button"
        onClick={() => nativeRef.current?.showPicker?.()}
        title="Выбрать в календаре"
        className="absolute right-2 text-[#657080] hover:text-[#61403A] cursor-pointer"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      </button>
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sr-only"
      />
    </div>
  );
}

function formatDurationRu(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds || 0));
  if (sec < 60) return `${sec} сек`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m} мин ${s} сек` : `${m} мин`;
}

export default function AdminDashboardPage() {
  const [adminKey, setAdminKey] = useState("");
  const [inputKey, setInputKey] = useState("");
  const [authError, setAuthError] = useState("");
  const [activeTab, setActiveTab] = useState<"bookings" | "analytics" | "system">("bookings");

  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlotItem[]>([]);
  const [selectedBlockedDate, setSelectedBlockedDate] = useState<string | null>(null);
  const [filterDate, setFilterDate] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Форма ручной записи диспетчером
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualCar, setManualCar] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualDate, setManualDate] = useState("");
  const [manualTime, setManualTime] = useState("10:00");
  const [manualComment, setManualComment] = useState("");
  const [manualMsg, setManualMsg] = useState("");

  // Форма закрытия диапазона слотов
  const [showBlockForm, setShowBlockForm] = useState(false);
  const [blockDate, setBlockDate] = useState("");
  const [isBlockTimeFromOpen, setIsBlockTimeFromOpen] = useState(false);
  const [isBlockTimeToOpen, setIsBlockTimeToOpen] = useState(false);
  const [blockTimeFrom, setBlockTimeFrom] = useState("13:00");
  const [blockTimeTo, setBlockTimeTo] = useState("14:00");
  const [blockReason, setBlockReason] = useState("Праздничный / сокращённый день");
  const [isBlockingRange, setIsBlockingRange] = useState(false);
  const [isUnblockingDay, setIsUnblockingDay] = useState(false);

  // Аналитика и диагностика
  const [analyticsDays, setAnalyticsDays] = useState<number>(14);
  const [heatmapOnlyActive, setHeatmapOnlyActive] = useState<boolean>(false);
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [reportError, setReportError] = useState<string>("");
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [blockedAttacks24h, setBlockedAttacks24h] = useState<number>(0);
  const [testNotifyResult, setTestNotifyResult] = useState<{
    email: { status: string; detail: string };
    max: { status: string; detail: string };
  } | null>(null);
  const [isTestingNotify, setIsTestingNotify] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isManualTimeOpen, setIsManualTimeOpen] = useState(false);

  useEffect(() => {
    const today = getTodayIso();
    setManualDate(today);
    setBlockDate(today);
  }, []);

  const fetchAllData = useCallback(
    async (key: string, dateFilter: string, search: string, daysPeriod: number) => {
      setLoading(true);
      setAuthError("");
      const headers = { "X-Admin-Key": key, Accept: "application/json" };

      try {
        const params = new URLSearchParams();
        if (dateFilter) params.set("date", dateFilter);
        if (search.trim()) params.set("search", search.trim());
        const queryStr = params.toString() ? `?${params.toString()}` : "";

        const blockedUrl = dateFilter
          ? `${API_BASE_URL}/api/admin/blocked-slots?date=${encodeURIComponent(dateFilter)}`
          : `${API_BASE_URL}/api/admin/blocked-slots`;

        const [resBookings, resBlocked, resAnalytics, resLogs, resSec] = await Promise.all([
          fetch(`${API_BASE_URL}/api/admin/bookings${queryStr}`, { headers }),
          fetch(blockedUrl, { headers }),
          fetch(`${API_BASE_URL}/api/analytics/report?days=${daysPeriod}`, { headers }),
          fetch(`${API_BASE_URL}/api/admin/logs?limit=100`, { headers }),
          fetch(`${API_BASE_URL}/api/admin/security-stats`, { headers }),
        ]);

        if (resBookings.status === 401 || resBookings.status === 429) {
          const errData = await resBookings.json().catch(() => ({}));
          setAuthError(errData.detail || "Неверный ключ доступа администратора.");
          sessionStorage.removeItem("tp_admin_key");
          setAdminKey("");
          return;
        }

        if (resBookings.ok) setBookings(await resBookings.json());
        if (resBlocked.ok) setBlockedSlots(await resBlocked.json());
        if (resAnalytics.ok) {
          setReport(await resAnalytics.json());
          setReportError("");
        } else {
          const errBody = await resAnalytics.json().catch(() => ({}));
          setReportError(
            `Ошибка загрузки аналитики (HTTP ${resAnalytics.status}): ${errBody.detail || "проверьте /api/analytics/report"}`
          );
        }
        if (resLogs.ok) setLogs(await resLogs.json());
        if (resSec.ok) {
          const secData = await resSec.json();
          setBlockedAttacks24h(secData.blockedAttacks24h || 0);
        }
      } catch {
        setAuthError("Не удалось подключиться к серверу API.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const saved = sessionStorage.getItem("tp_admin_key");
    if (!saved) return;
    setAdminKey(saved);

    const delay = searchQuery ? 350 : 0;
    const timer = setTimeout(() => {
      fetchAllData(saved, filterDate, searchQuery, analyticsDays);
    }, delay);

    return () => clearTimeout(timer);
  }, [fetchAllData, filterDate, searchQuery, analyticsDays]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputKey.trim()) return;
    sessionStorage.setItem("tp_admin_key", inputKey.trim());
    setAdminKey(inputKey.trim());
    fetchAllData(inputKey.trim(), filterDate, searchQuery, analyticsDays);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("tp_admin_key");
    setAdminKey("");
    setInputKey("");
  };

  const adminFetch = useCallback(
    async (url: string, options: RequestInit = {}): Promise<Response | null> => {
      try {
        const res = await fetch(url, {
          ...options,
          headers: {
            Accept: "application/json",
            ...(options.headers || {}),
            "X-Admin-Key": adminKey,
          },
        });

        if (res.status === 401 || res.status === 429) {
          const errData = await res.json().catch(() => ({}));
          setAuthError(errData.detail || "Сессия завершена. Введите ключ доступа заново.");
          sessionStorage.removeItem("tp_admin_key");
          setAdminKey("");
          return null;
        }
        return res;
      } catch {
        alert("Не удалось связаться с сервером API. Проверьте соединение.");
        return null;
      }
    },
    [adminKey]
  );

  // Автовыход через 30 минут бездействия на посту ТО (защита ПДн по 152-ФЗ)
  useEffect(() => {
    if (!adminKey) return;
    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        sessionStorage.removeItem("tp_admin_key");
        setAdminKey("");
        setAuthError("Сессия автоматически завершена после 30 минут бездействия.");
      }, 30 * 60 * 1000);
    };

    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [adminKey]);

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualMsg("");
    const res = await adminFetch(`${API_BASE_URL}/api/admin/bookings/manual`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        carNumber: manualCar,
        phone: manualPhone || null,
        date: manualDate,
        time: manualTime,
        comment: manualComment || null,
      }),
    });
    if (!res) return;
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setManualCar("");
      setManualPhone("");
      setManualComment("");
      setShowManualForm(false);
      setIsManualTimeOpen(false);
      fetchAllData(adminKey, filterDate, searchQuery, analyticsDays);
    } else {
      setManualMsg(data.detail || "Ошибка при добавлении записи.");
    }
  };

  // Группировка закрытых окон по дням
  const blockedByDate = useMemo(() => {
    const map = new Map<string, BlockedSlotItem[]>();
    for (const item of blockedSlots) {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    }
    return Array.from(map.entries())
      .sort(([d1], [d2]) => d1.localeCompare(d2))
      .map(([date, items]) => ({
        date,
        items: [...items].sort((a, b) => a.time.localeCompare(b.time)),
      }));
  }, [blockedSlots]);

  useEffect(() => {
    if (selectedBlockedDate && !blockedByDate.some((g) => g.date === selectedBlockedDate)) {
      setSelectedBlockedDate(null);
    }
  }, [blockedByDate, selectedBlockedDate]);

  // Вычисление списка слотов в выбранном диапазоне "с" -> "по"
  const selectedBlockSlotsRange = useMemo(() => {
    const startIdx = TIME_SLOTS_ALL.indexOf(blockTimeFrom);
    const endIdx = TIME_SLOTS_ALL.indexOf(blockTimeTo);
    if (startIdx === -1 || endIdx === -1) return [blockTimeFrom];
    const [from, to] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
    return TIME_SLOTS_ALL.slice(from, to + 1);
  }, [blockTimeFrom, blockTimeTo]);

  const handleBlockSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBlockingRange) return;
    setIsBlockingRange(true);

    try {
      let blockedCount = 0;
      let lastError = "";

      for (const slotTime of selectedBlockSlotsRange) {
        const res = await adminFetch(`${API_BASE_URL}/api/admin/blocked-slots`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date: blockDate, time: slotTime, reason: blockReason }),
        });
        if (!res) return;
        if (res.ok) {
          blockedCount += 1;
        } else {
          const err = await res.json().catch(() => ({}));
          lastError = err.detail || `Ошибка для слота ${slotTime}`;
        }
      }

      if (blockedCount > 0) {
        setShowBlockForm(false);
        setSelectedBlockedDate(blockDate);
        fetchAllData(adminKey, filterDate, searchQuery, analyticsDays);
      } else {
        alert(lastError || "Не удалось закрыть выбранные слоты.");
      }
    } finally {
      setIsBlockingRange(false);
    }
  };

  const handleUnblockSlot = async (id: number) => {
    const res = await adminFetch(`${API_BASE_URL}/api/admin/blocked-slots/${id}`, { method: "DELETE" });
    if (res?.ok) fetchAllData(adminKey, filterDate, searchQuery, analyticsDays);
  };

  const handleUnblockAllForDate = async (dateStr: string, items: BlockedSlotItem[]) => {
    if (isUnblockingDay) return;
    if (!confirm(`Открыть все закрытые окна на ${formatDateRu(dateStr)} (${items.length} шт.)?`)) return;
    setIsUnblockingDay(true);
    try {
      for (const item of items) {
        const res = await adminFetch(`${API_BASE_URL}/api/admin/blocked-slots/${item.id}`, { method: "DELETE" });
        if (!res) return;
      }
      setSelectedBlockedDate(null);
      fetchAllData(adminKey, filterDate, searchQuery, analyticsDays);
    } finally {
      setIsUnblockingDay(false);
    }
  };

  const handleChangeStatus = async (id: number, status: BookingStatus) => {
    const res = await adminFetch(
      `${API_BASE_URL}/api/admin/bookings/${id}/status?status=${encodeURIComponent(status)}`,
      { method: "PATCH" }
    );
    if (res?.ok) fetchAllData(adminKey, filterDate, searchQuery, analyticsDays);
  };

  const handleDeletePdn = async (id: number) => {
    if (!confirm(`Безвозвратно удалить запись #${id} и персональные данные клиента (ст. 21 152-ФЗ)?`)) return;
    const res = await adminFetch(`${API_BASE_URL}/api/admin/bookings/${id}`, { method: "DELETE" });
    if (res?.ok) fetchAllData(adminKey, filterDate, searchQuery, analyticsDays);
  };

  const handleExportCsv = async () => {
    try {
      const url = filterDate
        ? `${API_BASE_URL}/api/admin/export-csv?date=${filterDate}`
        : `${API_BASE_URL}/api/admin/export-csv`;

      const res = await fetch(url, {
        headers: { "X-Admin-Key": adminKey },
      });

      if (!res.ok) {
        alert(`Ошибка выгрузки таблицы (код ${res.status})`);
        return;
      }

      const blob = await res.blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `tehplus-bookings-${filterDate || "all"}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    } catch {
      alert("Не удалось связаться с сервером API. Проверьте, запущен ли бэкенд.");
    }
  };

  const handleTestNotifications = async () => {
    setIsTestingNotify(true);
    setTestNotifyResult(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/test-notifications`, {
        method: "POST",
        headers: { "X-Admin-Key": adminKey },
      });
      if (res.ok) {
        setTestNotifyResult(await res.json());
      }
    } finally {
      setIsTestingNotify(false);
    }
  };

  const handleClearLogs = async () => {
    if (!confirm("Очистить журнал ошибок и событий?")) return;
    const res = await adminFetch(`${API_BASE_URL}/api/admin/logs`, { method: "DELETE" });
    if (res?.ok) setLogs([]);
  };

  const handleExportAnalyticsCsv = () => {
    if (!report) return;
    const rows: string[][] = [
      ["Отчёт аналитики ООО «ТЕХПЛЮС»", `Период: ${analyticsDays} дн.`],
      [],
      ["Показатель", "Значение"],
      ["Уникальные сеансы", String(report.overview?.uniqueVisitors ?? 0)],
      ["Вовлечённые сеансы (Engaged)", String(report.overview?.engagedSessions ?? 0)],
      ["Процент отказов (%)", String(report.overview?.bounceRatePercent ?? 0)],
      ["Среднее время на сайте (сек)", String(report.overview?.avgActiveTimeSec ?? 0)],
      ["Просмотр формы (form_view)", String(report.formMetrics?.formView ?? 0)],
      ["Начало заполнения (form_start)", String(report.formMetrics?.formStart ?? 0)],
      ["Успешная отправка (generate_lead)", String(report.formMetrics?.generateLead ?? 0)],
      ["Клик по телефону (phone_click)", String(report.directContacts?.phoneClick ?? 0)],
      ["Переход в мессенджер (messenger_click)", String(report.directContacts?.messengerClick ?? 0)],
      ["Клик по карте / маршруту (map_or_address_click)", String(report.directContacts?.mapOrAddressClick ?? 0)],
      ["Дочитали до 50% (scroll_50)", String(report.contentEngagement?.scroll50 ?? 0)],
      ["Дочитали до 90% (scroll_90)", String(report.contentEngagement?.scroll90 ?? 0)],
    ];

    const csvContent = "\uFEFF" + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `tehplus-analytics-${analyticsDays}d-${getTodayIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  };

  if (!adminKey) {
    return (
      <main className={`min-h-screen bg-[#F8F9F7] text-[#151C2B] flex items-center justify-center p-4 ${manrope.className}`}>
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md bg-white rounded-[28px] p-6 sm:p-8 shadow-xl border border-[#E8EBE8] space-y-5"
        >
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-[#EEF3ED] text-[#5B8E52] text-xs font-extrabold uppercase">
              ТЕХПЛЮС • Диспетчерская
            </span>
            <h1 className="text-2xl font-extrabold text-[#61403A] mt-2">Вход для администратора</h1>
            <p className="text-xs sm:text-sm text-[#657080] mt-1">
              Введите секретный ключ доступа (ADMIN_API_KEY) для управления линией, просмотра аналитики и журнала событий.
            </p>
          </div>

          <input
            type="password"
            required
            autoComplete="current-password"
            value={inputKey}
            onChange={(e) => setInputKey(e.target.value)}
            placeholder="Секретный ключ доступа..."
            className="w-full p-3.5 rounded-2xl bg-[#F8F9F7] border border-[#E8EBE8] focus:outline-none focus:border-[#8BBA82] text-sm font-semibold"
          />

          {authError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {authError}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3.5 rounded-full bg-[#61403A] hover:bg-[#4e332e] text-white font-extrabold text-sm transition-colors cursor-pointer"
          >
            Войти в панель
          </button>
        </form>
      </main>
    );
  }

  const errorLogsCount = logs.filter((l) => l.level === "ERROR").length;

  // Данные 4 групп метрик
  const uniqueVisitors = report?.overview?.uniqueVisitors ?? 0;
  const engagedSessions = report?.overview?.engagedSessions ?? 0;
  const engagedRatePct = report?.overview?.engagedRatePercent ?? 0;
  const bounceRatePct = report?.overview?.bounceRatePercent ?? 0;
  const avgTimeSec = report?.overview?.avgActiveTimeSec ?? 0;

  const formViewCount = report?.formMetrics?.formView ?? 0;
  const formStartCount = report?.formMetrics?.formStart ?? 0;
  const generateLeadCount = report?.formMetrics?.generateLead ?? report?.overview?.confirmedBookings ?? 0;

  const formFunnelCards = [
    {
      code: "1. form_view",
      title: "Просмотр формы",
      desc: "Доскроллили до блока записи",
      count: formViewCount,
      pctOfTraffic: uniqueVisitors > 0 ? Math.round((formViewCount / uniqueVisitors) * 100) : 0,
      stepConv: uniqueVisitors > 0 ? Math.round((formViewCount / uniqueVisitors) * 100) : 0,
    },
    {
      code: "2. form_start",
      title: "Начало заполнения",
      desc: "Кликнули в первое поле формы",
      count: formStartCount,
      pctOfTraffic: uniqueVisitors > 0 ? Math.round((formStartCount / uniqueVisitors) * 100) : 0,
      stepConv: formViewCount > 0 ? Math.min(100, Math.round((formStartCount / formViewCount) * 100)) : 0,
    },
    {
      code: "3. generate_lead",
      title: "Успешная отправка",
      desc: "Оформленные записи на ТО",
      count: generateLeadCount,
      pctOfTraffic: uniqueVisitors > 0 ? Math.round((generateLeadCount / uniqueVisitors) * 100) : 0,
      stepConv: formStartCount > 0 ? Math.min(100, Math.round((generateLeadCount / formStartCount) * 100)) : 0,
    },
  ];

  const phoneClickCount = report?.directContacts?.phoneClick ?? 0;
  const messengerClickCount = report?.directContacts?.messengerClick ?? 0;
  const mapClickCount = report?.directContacts?.mapOrAddressClick ?? 0;

  const scroll50Count = report?.contentEngagement?.scroll50 ?? 0;
  const scroll90Count = report?.contentEngagement?.scroll90 ?? 0;
  const scroll50Pct = report?.contentEngagement?.scroll50Percent ?? 0;
  const scroll90Pct = report?.contentEngagement?.scroll90Percent ?? 0;
  const ctaClicksList = Object.entries(report?.contentEngagement?.ctaAnchorClicks || {});
  const trustList = Object.entries(report?.contentEngagement?.trustInteractions || {});

  // График слотов
  const heatmapMap = new Map((report?.hourlyHeatmap || []).map((h) => [h.time, h.count]));
  const fullSlotChartData = TIME_SLOTS_ALL.map((time) => ({
    time,
    count: heatmapMap.get(time) ?? 0,
  })).filter((item) => (!heatmapOnlyActive ? true : item.count > 0));
  const maxHeatCount = Math.max(...fullSlotChartData.map((h) => h.count), 1);
  const peakSlot = [...fullSlotChartData].sort((a, b) => b.count - a.count)[0];

  // Кольцевая диаграмма устройств
  const deviceEntries = [
    { key: "mobile", label: "Смартфоны (Mobile)", count: report?.devices?.mobile ?? 0, color: "#5B8E52" },
    { key: "desktop", label: "Компьютеры (Desktop)", count: report?.devices?.desktop ?? 0, color: "#61403A" },
    { key: "tablet", label: "Планшеты (Tablet)", count: report?.devices?.tablet ?? 0, color: "#D97706" },
  ];
  const totalDevicesCount = deviceEntries.reduce((acc, d) => acc + d.count, 0);
  const donutRadius = 42;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let accumulatedArc = 0;
  const deviceArcs = deviceEntries.map((d) => {
    const pct = totalDevicesCount > 0 ? d.count / totalDevicesCount : 0;
    const strokeDasharray = `${pct * donutCircumference} ${donutCircumference}`;
    const strokeDashoffset = -accumulatedArc * donutCircumference;
    accumulatedArc += pct;
    return { ...d, pctRounded: Math.round(pct * 100), strokeDasharray, strokeDashoffset };
  });

  const trafficList = Object.entries(report?.trafficSources || {}).sort((a, b) => b[1] - a[1]);
  const totalTrafficCount = trafficList.reduce((acc, t) => acc + t[1], 0);

  const activeBlockedDayGroup = blockedByDate.find((g) => g.date === selectedBlockedDate) || null;

  const renderDeliveryBadge = (label: string, state: string) => {
    if (state === "sent") {
      return <span className="px-2 py-0.5 rounded bg-[#EEF3ED] text-[#5B8E52] font-bold">{label} ✓</span>;
    }
    if (state === "error") {
      return <span className="px-2 py-0.5 rounded bg-red-50 text-red-600 font-bold">{label} ✕</span>;
    }
    return <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-500 font-semibold">{label} —</span>;
  };

  return (
    <main className={`min-h-screen bg-[#F8F9F7] text-[#151C2B] pb-16 ${manrope.className}`}>
      {/* Шапка админ-панели */}
      <header className="bg-[#61403A] text-white px-4 sm:px-8 py-4 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-extrabold text-lg sm:text-xl tracking-tight">ТЕХПЛЮС • Управление</span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[#8BBA82] text-xs font-bold">
              РСА № 16412
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchAllData(adminKey, filterDate, searchQuery, analyticsDays)}
              className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold transition-colors cursor-pointer"
            >
              {loading ? "Обновление..." : "Обновить"}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-1.5 rounded-full bg-red-500/20 hover:bg-red-500/35 text-red-200 text-xs font-bold transition-colors cursor-pointer"
            >
              Выйти
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
        {/* Навигация по 3 вкладкам */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("bookings")}
            className={`px-4 py-2.5 rounded-full text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
              activeTab === "bookings"
                ? "bg-[#61403A] text-white shadow-md"
                : "bg-white text-[#657080] border border-[#E8EBE8]"
            }`}
          >
            1. Линия и расписание ({bookings.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={`px-4 py-2.5 rounded-full text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
              activeTab === "analytics"
                ? "bg-[#61403A] text-white shadow-md"
                : "bg-white text-[#657080] border border-[#E8EBE8]"
            }`}
          >
            2. Аналитика, воронка и поведение
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("system")}
            className={`px-4 py-2.5 rounded-full text-xs sm:text-sm font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "system"
                ? "bg-[#61403A] text-white shadow-md"
                : "bg-white text-[#657080] border border-[#E8EBE8]"
            }`}
          >
            <span>3. Диагностика, MAX и защита</span>
            {errorLogsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-500 text-white text-[11px] font-black">
                {errorLogsCount}
              </span>
            )}
          </button>
        </div>

        {/* =====================================================================
            ВКЛАДКА 1: ОПЕРАТИВНОЕ УПРАВЛЕНИЕ ЛИНИЕЙ И РАСПИСАНИЕМ
           ===================================================================== */}
        {activeTab === "bookings" && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-[#E8EBE8] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFilterDate(getTodayIso())}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                      filterDate === getTodayIso()
                        ? "bg-[#8BBA82] text-white"
                        : "bg-[#F8F9F7] text-[#61403A] border border-[#E8EBE8]"
                    }`}
                  >
                    Сегодня
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterDate("")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                      filterDate === ""
                        ? "bg-[#8BBA82] text-white"
                        : "bg-[#F8F9F7] text-[#61403A] border border-[#E8EBE8]"
                    }`}
                  >
                    Все даты
                  </button>
                  <RuDateInput
                    value={filterDate}
                    onChange={setFilterDate}
                    placeholder="ДД.ММ.ГГГГ"
                    className="w-[135px] px-3 py-1.5 rounded-xl border border-[#E8EBE8] bg-white text-xs font-bold text-[#61403A]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowManualForm((v) => !v);
                      setShowBlockForm(false);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#8BBA82] hover:bg-[#77a66f] text-white text-xs font-extrabold cursor-pointer shadow-sm"
                  >
                    + Записать по звонку
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowBlockForm((v) => !v);
                      setShowManualForm(false);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-extrabold cursor-pointer"
                  >
                    Закрыть слоты
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="px-3.5 py-2 rounded-xl bg-[#F8F9F7] hover:bg-[#EEF3ED] text-[#61403A] border border-[#E8EBE8] text-xs font-extrabold cursor-pointer"
                  >
                    Выгрузить Excel (.xlsx)
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Быстрый поиск у ворот: введите госномер (например, А123АА) или последние цифры телефона..."
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F8F9F7] border border-[#E8EBE8] focus:outline-none focus:border-[#8BBA82] text-xs sm:text-sm font-semibold"
                />
              </div>
            </div>

            {showManualForm && (
              <form
                onSubmit={handleCreateManual}
                className="bg-white p-5 rounded-2xl border-2 border-[#8BBA82] shadow-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-[#61403A] text-sm sm:text-base">
                    Новая ручная запись (по звонку / живая очередь)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowManualForm(false)}
                    className="text-xs font-bold text-[#657080] cursor-pointer"
                  >
                    Закрыть ✕
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <input
                    required
                    type="text"
                    placeholder="Госномер (А 123 АА 161)"
                    value={manualCar}
                    onChange={(e) => setManualCar(e.target.value)}
                    className="p-2.5 rounded-xl border border-[#E8EBE8] text-sm font-bold uppercase"
                  />
                  <input
                    type="tel"
                    placeholder="Телефон (необязательно)"
                    value={manualPhone}
                    onChange={(e) => setManualPhone(e.target.value)}
                    className="p-2.5 rounded-xl border border-[#E8EBE8] text-sm"
                  />
                  <RuDateInput
                    required
                    value={manualDate}
                    onChange={setManualDate}
                    className="p-2.5 rounded-xl border border-[#E8EBE8] bg-white text-sm font-semibold text-[#61403A]"
                  />
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setIsManualTimeOpen((prev) => !prev)}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl border border-[#E8EBE8] bg-white text-sm font-bold text-[#61403A] hover:border-[#8BBA82] transition-colors cursor-pointer"
                    >
                      <span>{manualTime}</span>
                      <svg
                        className={`h-4 w-4 text-[#657080] transition-transform ${isManualTimeOpen ? "rotate-180" : ""}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>

                    {isManualTimeOpen && (
                      <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-[#E8EBE8] bg-white p-1.5 shadow-lg">
                        <div className="grid grid-cols-3 gap-1">
                          {TIME_SLOTS_ALL.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => {
                                setManualTime(t);
                                setIsManualTimeOpen(false);
                              }}
                              className={`rounded-lg py-1.5 text-center text-xs font-bold transition-colors cursor-pointer ${
                                manualTime === t
                                  ? "bg-[#8BBA82] text-white"
                                  : "text-[#61403A] hover:bg-[#F4F6F4]"
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Примечание (например, Газель)"
                    value={manualComment}
                    onChange={(e) => setManualComment(e.target.value)}
                    className="p-2.5 rounded-xl border border-[#E8EBE8] text-sm"
                  />
                </div>

                {manualMsg && <div className="text-xs font-bold text-red-600">{manualMsg}</div>}

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#8BBA82] text-white text-xs font-extrabold cursor-pointer"
                >
                  Сохранить и занять 1 место в слоте
                </button>
              </form>
            )}

            {showBlockForm && (
              <form
                onSubmit={handleBlockSlot}
                className="bg-white p-5 rounded-2xl border-2 border-amber-300 shadow-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-extrabold text-[#61403A] text-sm sm:text-base">
                      Закрыть окна для онлайн-записи (праздники / сокращённый день)
                    </h3>
                    <p className="text-xs text-[#657080]">
                      Выберите дату и диапазон времени «С» и «По» — закроются все 15-минутные окна в этом интервале
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBlockForm(false)}
                    className="text-xs font-bold text-[#657080] cursor-pointer"
                  >
                    Закрыть ✕
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#657080] mb-1">Дата</label>
                    <RuDateInput
                      required
                      value={blockDate}
                      onChange={setBlockDate}
                      className="w-full p-2.5 rounded-xl border border-[#E8EBE8] bg-white text-sm font-semibold text-[#61403A]"
                    />
                  </div>

                  {/* С какого окна */}
                  <div className="relative">
                    <label className="block text-[10px] font-bold uppercase text-[#657080] mb-1">С какого окна</label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsBlockTimeFromOpen((prev) => !prev);
                        setIsBlockTimeToOpen(false);
                      }}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl border border-[#E8EBE8] bg-white text-sm font-bold text-[#61403A] hover:border-amber-400 transition-colors cursor-pointer"
                    >
                      <span>{blockTimeFrom}</span>
                      <svg
                        className={`h-4 w-4 text-[#657080] transition-transform ${isBlockTimeFromOpen ? "rotate-180" : ""}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>

                    {isBlockTimeFromOpen && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setIsBlockTimeFromOpen(false)} />
                        <div className="absolute left-0 top-full z-30 mt-1.5 w-[270px] sm:w-[300px] max-h-64 overflow-y-auto rounded-2xl border border-[#E8EBE8] bg-white p-2.5 shadow-xl">
                          <div className="grid grid-cols-4 gap-1.5">
                            {TIME_SLOTS_ALL.map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => {
                                  setBlockTimeFrom(t);
                                  if (TIME_SLOTS_ALL.indexOf(t) > TIME_SLOTS_ALL.indexOf(blockTimeTo)) {
                                    setBlockTimeTo(t);
                                  }
                                  setIsBlockTimeFromOpen(false);
                                }}
                                className={`rounded-lg py-1.5 text-center text-xs font-bold transition-colors cursor-pointer ${
                                  blockTimeFrom === t
                                    ? "bg-amber-600 text-white"
                                    : "text-[#61403A] hover:bg-[#F4F6F4]"
                                }`}
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* По какое окно */}
                  <div className="relative">
                    <label className="block text-[10px] font-bold uppercase text-[#657080] mb-1">По какое окно</label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsBlockTimeToOpen((prev) => !prev);
                        setIsBlockTimeFromOpen(false);
                      }}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl border border-[#E8EBE8] bg-white text-sm font-bold text-[#61403A] hover:border-amber-400 transition-colors cursor-pointer"
                    >
                      <span>{blockTimeTo}</span>
                      <svg
                        className={`h-4 w-4 text-[#657080] transition-transform ${isBlockTimeToOpen ? "rotate-180" : ""}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>

                    {isBlockTimeToOpen && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setIsBlockTimeToOpen(false)} />
                        <div className="absolute left-0 sm:left-auto sm:right-0 top-full z-30 mt-1.5 w-[270px] sm:w-[300px] max-h-64 overflow-y-auto rounded-2xl border border-[#E8EBE8] bg-white p-2.5 shadow-xl">
                          <div className="grid grid-cols-4 gap-1.5">
                            {TIME_SLOTS_ALL.map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => {
                                  setBlockTimeTo(t);
                                  if (TIME_SLOTS_ALL.indexOf(t) < TIME_SLOTS_ALL.indexOf(blockTimeFrom)) {
                                    setBlockTimeFrom(t);
                                  }
                                  setIsBlockTimeToOpen(false);
                                }}
                                className={`rounded-lg py-1.5 text-center text-xs font-bold transition-colors cursor-pointer ${
                                  blockTimeTo === t
                                    ? "bg-amber-600 text-white"
                                    : "text-[#61403A] hover:bg-[#F4F6F4]"
                                }`}
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#657080] mb-1">Причина</label>
                    <input
                      type="text"
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      placeholder="Причина закрытия..."
                      className="w-full p-2.5 rounded-xl border border-[#E8EBE8] text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-bold text-amber-900">
                    Выбран диапазон: {blockTimeFrom} — {blockTimeTo} ({selectedBlockSlotsRange.length} ок.)
                  </span>

                  <button
                    type="submit"
                    disabled={isBlockingRange}
                    className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {isBlockingRange
                      ? "Закрываем окна..."
                      : `Закрыть выбранные окна (${selectedBlockSlotsRange.length} шт.)`}
                  </button>
                </div>
              </form>
            )}

            {/* Компактная группировка закрытых окон по дням */}
            {blockedByDate.length > 0 && (
              <div className="bg-amber-50/80 border border-amber-200 p-3.5 rounded-2xl space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-amber-900 mr-1">
                    Закрытые окна по дням:
                  </span>
                  {blockedByDate.map(({ date, items }) => {
                    const isSelected = selectedBlockedDate === date;
                    return (
                      <button
                        key={date}
                        type="button"
                        onClick={() => setSelectedBlockedDate(isSelected ? null : date)}
                        className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-all cursor-pointer ${
                          isSelected
                            ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                            : "bg-white text-[#61403A] border-amber-200 hover:border-amber-400"
                        }`}
                      >
                        <span>{formatDateRu(date)}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                            isSelected ? "bg-white/20 text-white" : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {items.length} ок.
                        </span>
                        <svg
                          className={`w-3.5 h-3.5 transition-transform ${isSelected ? "rotate-180" : ""}`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                    );
                  })}
                </div>

                {activeBlockedDayGroup && (
                  <div className="bg-white/95 border border-amber-200 rounded-xl p-3 space-y-2.5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 pb-2">
                      <span className="text-xs font-extrabold text-[#61403A]">
                        Закрытые слоты на {formatDateRu(activeBlockedDayGroup.date)} ({activeBlockedDayGroup.items.length} шт.)
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={isUnblockingDay}
                          onClick={() =>
                            handleUnblockAllForDate(activeBlockedDayGroup.date, activeBlockedDayGroup.items)
                          }
                          className="text-xs font-extrabold text-red-600 hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {isUnblockingDay ? "Открываем..." : "Открыть все на этот день"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedBlockedDate(null)}
                          className="text-xs font-bold text-[#657080] hover:text-[#61403A] cursor-pointer"
                        >
                          Свернуть ✕
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activeBlockedDayGroup.items.map((bs) => (
                        <span
                          key={bs.id}
                          title={bs.reason || "Закрыто"}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-xs font-bold text-[#61403A]"
                        >
                          <span>{bs.time}</span>
                          {bs.reason && (
                            <span className="text-[11px] font-medium text-[#657080] max-w-[160px] truncate">
                              • {bs.reason}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleUnblockSlot(bs.id)}
                            className="text-red-600 font-black hover:underline ml-0.5 cursor-pointer"
                            title="Открыть это окно"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {bookings.length === 0 ? (
              <div className="bg-white p-8 rounded-2xl border border-[#E8EBE8] text-center text-sm text-[#657080]">
                Записей по выбранному фильтру пока нет.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {bookings.map((item) => (
                  <div
                    key={item.id}
                    className={`p-4 sm:p-5 rounded-2xl border shadow-sm space-y-3 ${
                      item.status === "cancelled"
                        ? "bg-gray-50 border-gray-200 opacity-65"
                        : item.status === "completed"
                        ? "bg-[#EEF3ED]/40 border-[#8BBA82]/50"
                        : "bg-white border-[#E8EBE8]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-[#657080]">#{item.id}</span>
                          <span className="px-2 py-0.5 rounded bg-[#F8F9F7] border border-[#E8EBE8] text-[10px] font-bold text-[#657080]">
                            {item.source === "online" ? "Сайт" : "Звонок / Диспетчер"}
                          </span>
                        </div>
                        <div className="text-lg font-black text-[#61403A] mt-0.5">
                          {formatDateRu(item.date)} • {item.time}
                        </div>
                      </div>

                      <select
                        value={item.status}
                        onChange={(e) => handleChangeStatus(item.id, e.target.value as BookingStatus)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                          item.status === "completed"
                            ? "bg-[#EEF3ED] text-[#5B8E52] border-[#8BBA82]"
                            : item.status === "no_show"
                            ? "bg-amber-50 text-amber-800 border-amber-300"
                            : item.status === "cancelled"
                            ? "bg-red-50 text-red-600 border-red-200"
                            : "bg-white text-[#61403A] border-[#E8EBE8]"
                        }`}
                      >
                        <option value="confirmed">Ожидается</option>
                        <option value="completed">Приехал / Прошёл ТО ✓</option>
                        <option value="no_show">Не явился ✕</option>
                        <option value="cancelled">Отменена (освободить слот)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm bg-[#F8F9F7] p-3 rounded-xl border border-[#E8EBE8]">
                      <div>
                        <div className="text-[10px] uppercase font-bold text-[#657080]">Госномер ТС</div>
                        <div className="font-black text-[#151C2B] text-base">{item.carNumber}</div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase font-bold text-[#657080]">Телефон</div>
                        <div className="font-bold text-[#151C2B]">
                          {item.phone ? (
                            <a href={`tel:${item.phone}`} className="text-[#5B8E52] underline">
                              {item.phone}
                            </a>
                          ) : (
                            "Не указан"
                          )}
                        </div>
                      </div>
                    </div>

                    {item.comment && (
                      <div className="text-xs font-semibold text-[#61403A] bg-amber-50/70 px-3 py-1.5 rounded-lg">
                        Примечание: {item.comment}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        {renderDeliveryBadge("MAX", item.maxStatus)}
                        {renderDeliveryBadge("Email", item.emailStatus)}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeletePdn(item.id)}
                        className="text-red-600 hover:underline font-bold cursor-pointer"
                      >
                        Удалить ПДн (152-ФЗ)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* =====================================================================
            ВКЛАДКА 2: МНОГОФУНКЦИОНАЛЬНАЯ АНАЛИТИКА (4 ГРУППЫ МЕТРИК + ГРАФИКИ)
           ===================================================================== */}
        {activeTab === "analytics" && (
          !report ? (
            <div className="bg-white p-6 rounded-2xl border border-[#E8EBE8] text-center space-y-2">
              <div className="text-sm font-bold text-[#61403A]">
                {loading ? "Загрузка данных аналитики..." : "Не удалось отобразить отчёт аналитики"}
              </div>
              {reportError && (
                <div className="text-xs font-mono text-red-600 bg-red-50 p-3 rounded-xl inline-block">
                  {reportError}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Панель выбора периода и выгрузки отчёта */}
              <div className="bg-white p-4 rounded-2xl border border-[#E8EBE8] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-[#61403A] mr-1">Период статистики:</span>
                  {ANALYTICS_PERIODS.map((p) => (
                    <button
                      key={p.days}
                      type="button"
                      onClick={() => setAnalyticsDays(p.days)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                        analyticsDays === p.days
                          ? "bg-[#61403A] text-white shadow-sm"
                          : "bg-[#F8F9F7] text-[#657080] hover:text-[#61403A] border border-[#E8EBE8]"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleExportAnalyticsCsv}
                  className="px-3.5 py-1.5 rounded-xl bg-[#EEF3ED] hover:bg-[#dfe9dd] text-[#5B8E52] border border-[#8BBA82]/40 text-xs font-extrabold cursor-pointer"
                >
                  Скачать отчёт (.csv)
                </button>
              </div>

              {/* БЛОК 4: КАЧЕСТВО ТРАФИКА (Engaged Sessions & Bounce Rate) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white p-4 rounded-2xl border border-[#E8EBE8]">
                  <div className="text-xs font-bold text-[#657080]">Всего сеансов ({analyticsDays} дн.)</div>
                  <div className="text-2xl sm:text-3xl font-black text-[#61403A] mt-1">{uniqueVisitors}</div>
                  <div className="text-[11px] text-[#657080] mt-1">
                    Ср. время: <strong>{formatDurationRu(avgTimeSec)}</strong>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-[#E8EBE8]">
                  <div className="text-xs font-bold text-[#657080]">Вовлечённые (Engaged)</div>
                  <div className="text-2xl sm:text-3xl font-black text-[#5B8E52] mt-1">{engagedSessions}</div>
                  <div className="text-[11px] text-[#5B8E52] font-bold mt-1">
                    Доля: {engagedRatePct}% (≥15 сек / клик)
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-[#E8EBE8]">
                  <div className="text-xs font-bold text-[#657080]">Показатель отказов</div>
                  <div className="text-2xl sm:text-3xl font-black text-amber-700 mt-1">{bounceRatePct}%</div>
                  <div className="text-[11px] text-[#657080] mt-1">
                    Ушли без действий (&lt;15 сек)
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-[#E8EBE8]">
                  <div className="text-xs font-bold text-[#657080]">Конверсия в запись</div>
                  <div className="text-2xl sm:text-3xl font-black text-[#5B8E52] mt-1">
                    {report.overview?.conversionPercent ?? 0}%
                  </div>
                  <div className="text-[11px] text-[#657080] mt-1">
                    Заявок с сайта: <strong>{generateLeadCount}</strong>
                  </div>
                </div>
              </div>

              {/* БЛОК 1: ВОРОНКА САМОЙ ФОРМЫ ЗАПИСИ (form_view -> form_start -> generate_lead) */}
              <div className="bg-white p-5 rounded-2xl border border-[#E8EBE8] space-y-4">
                <div>
                  <h3 className="font-extrabold text-[#61403A] text-base">
                    1. Воронка самой формы записи (3 ключевых этапа)
                  </h3>
                  <p className="text-xs text-[#657080]">
                    Показывает, доходят ли люди до блока записи, начинают ли заполнять поля и сколько доходят до отправки
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {formFunnelCards.map((stage, idx) => (
                    <div
                      key={stage.code}
                      className={`p-4 rounded-2xl border space-y-2 ${
                        idx === 2
                          ? "bg-[#EEF3ED]/60 border-[#8BBA82]"
                          : "bg-[#F8F9F7] border-[#E8EBE8]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded bg-white border border-[#E8EBE8] font-mono text-[11px] font-bold text-[#61403A]">
                          {stage.code}
                        </span>
                        <span className="text-xs font-extrabold text-[#5B8E52]">
                          {idx === 0 ? `${stage.pctOfTraffic}% от всех` : `переход: ${stage.stepConv}%`}
                        </span>
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-[#151C2B]">{stage.count}</div>
                      <div>
                        <div className="text-xs font-extrabold text-[#61403A]">{stage.title}</div>
                        <div className="text-[11px] text-[#657080]">{stage.desc}</div>
                      </div>
                      <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-[#E8EBE8]">
                        <div
                          className={`h-full rounded-full ${idx === 2 ? "bg-[#5B8E52]" : "bg-[#8BBA82]"}`}
                          style={{ width: `${Math.min(100, stage.pctOfTraffic)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* БЛОК 2: ПРЯМЫЕ КОНТАКТЫ + БЛОК 3: ВОВЛЕЧЁННОСТЬ В КОНТЕНТ */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Прямые контакты (альтернатива форме) */}
                <div className="bg-white p-5 rounded-2xl border border-[#E8EBE8] space-y-4">
                  <div>
                    <h3 className="font-extrabold text-[#61403A] text-base">
                      2. Прямые контакты (альтернатива форме)
                    </h3>
                    <p className="text-xs text-[#657080]">
                      Горячие клиенты, которые сразу звонят, пишут в мессенджер или строят маршрут до Доватора, 271
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-3.5 rounded-2xl bg-[#F8F9F7] border border-[#E8EBE8]">
                      <div className="font-mono text-[10px] font-bold text-[#657080]">phone_click</div>
                      <div className="text-2xl font-black text-[#5B8E52] mt-1">{phoneClickCount}</div>
                      <div className="text-xs font-extrabold text-[#151C2B] mt-0.5">Звонки (tel:)</div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-[#F8F9F7] border border-[#E8EBE8]">
                      <div className="font-mono text-[10px] font-bold text-[#657080]">messenger_click</div>
                      <div className="text-2xl font-black text-[#61403A] mt-1">{messengerClickCount}</div>
                      <div className="text-xs font-extrabold text-[#151C2B] mt-0.5">Мессенджеры</div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-[#F8F9F7] border border-[#E8EBE8]">
                      <div className="font-mono text-[10px] font-bold text-[#657080]">map_or_address</div>
                      <div className="text-2xl font-black text-amber-700 mt-1">{mapClickCount}</div>
                      <div className="text-xs font-extrabold text-[#151C2B] mt-0.5">Карта / Маршрут</div>
                    </div>
                  </div>

                  {/* Глубина скролла 50% и 90% */}
                  <div className="pt-1 space-y-2.5 border-t border-[#F8F9F7]">
                    <div className="text-xs font-extrabold text-[#61403A]">
                      Глубина скролла страницы (scroll_depth)
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>Дочитали до середины (50%)</span>
                        <span className="text-[#61403A]">
                          {scroll50Count} сеансов ({scroll50Pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#F8F9F7] rounded-full overflow-hidden">
                        <div className="h-full bg-[#8BBA82] rounded-full" style={{ width: `${Math.min(100, scroll50Pct)}%` }} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>Дочитали до конца / формы (90%)</span>
                        <span className="text-[#5B8E52]">
                          {scroll90Count} сеансов ({scroll90Pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#F8F9F7] rounded-full overflow-hidden">
                        <div className="h-full bg-[#5B8E52] rounded-full" style={{ width: `${Math.min(100, scroll90Pct)}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Вовлеченность: CTA-кнопки и доказательства доверия */}
                <div className="bg-white p-5 rounded-2xl border border-[#E8EBE8] space-y-4">
                  <div>
                    <h3 className="font-extrabold text-[#61403A] text-base">
                      3. Вовлечённость в контент и доверие
                    </h3>
                    <p className="text-xs text-[#657080]">
                      С каких блоков нажимают «Записаться» (cta_anchor_click) и какие доказательства изучают (trust_interaction)
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-[#F8F9F7] p-3.5 rounded-xl border border-[#E8EBE8] space-y-2">
                      <div className="text-xs font-extrabold text-[#61403A]">
                        Кнопки «Записаться» (CTA)
                      </div>
                      {ctaClicksList.length === 0 ? (
                        <p className="text-[11px] text-[#657080]">Клики по якорным CTA накапливаются.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {ctaClicksList.slice(0, 5).map(([label, cnt]) => (
                            <div key={label} className="flex justify-between text-xs">
                              <span className="text-[#151C2B] truncate pr-2">{label}</span>
                              <span className="font-extrabold text-[#5B8E52] shrink-0">{cnt}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-[#F8F9F7] p-3.5 rounded-xl border border-[#E8EBE8] space-y-2">
                      <div className="text-xs font-extrabold text-[#61403A]">
                        Изучение доверия (FAQ, РСА, отзывы)
                      </div>
                      {trustList.length === 0 ? (
                        <p className="text-[11px] text-[#657080]">Клики по FAQ и документам накапливаются.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {trustList.slice(0, 5).map(([label, cnt]) => (
                            <div key={label} className="flex justify-between text-xs">
                              <span className="text-[#151C2B] truncate pr-2">{label}</span>
                              <span className="font-extrabold text-[#61403A] shrink-0">{cnt}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* График загрузки слотов по часам */}
              <div className="bg-white p-5 rounded-2xl border border-[#E8EBE8] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-[#61403A] text-base">
                      График загрузки линии по временным слотам ({analyticsDays} дн.)
                    </h3>
                    <p className="text-xs text-[#657080]">
                      Распределение автомобилей по окнам приёма с 08:00 до 17:00
                      {peakSlot && peakSlot.count > 0 && (
                        <>
                          {" • "}Пиковый час:{" "}
                          <strong className="text-[#61403A]">
                            {peakSlot.time} ({peakSlot.count} авт.)
                          </strong>
                        </>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setHeatmapOnlyActive((v) => !v)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      heatmapOnlyActive
                        ? "bg-[#8BBA82] text-white border-[#8BBA82]"
                        : "bg-[#F8F9F7] text-[#61403A] border-[#E8EBE8]"
                    }`}
                  >
                    {heatmapOnlyActive ? "Показать все слоты" : "Скрыть пустые слоты"}
                  </button>
                </div>

                {fullSlotChartData.every((s) => s.count === 0) ? (
                  <p className="text-xs text-[#657080] py-6 text-center bg-[#F8F9F7] rounded-xl">
                    За выбранный период ({analyticsDays} дн.) записей по слотам ещё не зафиксировано.
                  </p>
                ) : (
                  <div className="overflow-x-auto pb-1">
                    <div className="min-w-[640px] pt-4">
                      <div className="h-44 flex items-end gap-1.5 border-b border-[#E8EBE8] pb-2 px-1">
                        {fullSlotChartData.map((slot) => {
                          const heightPct = slot.count > 0 ? Math.max(12, Math.round((slot.count / maxHeatCount) * 100)) : 4;
                          const isPeak = peakSlot && slot.time === peakSlot.time && slot.count > 0;
                          return (
                            <div key={slot.time} className="flex-1 flex flex-col items-center justify-end h-full group">
                              <span
                                className={`text-[11px] font-black mb-1 ${
                                  slot.count > 0 ? "text-[#61403A]" : "text-gray-300"
                                }`}
                              >
                                {slot.count}
                              </span>
                              <div
                                title={`${slot.time}: ${slot.count} авт.`}
                                style={{ height: `${heightPct}%` }}
                                className={`w-full max-w-[28px] rounded-t-lg transition-all ${
                                  isPeak
                                    ? "bg-[#61403A]"
                                    : slot.count > 0
                                    ? "bg-[#8BBA82] group-hover:bg-[#6fa366]"
                                    : "bg-[#EEF3ED]"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex gap-1.5 pt-2 px-1">
                        {fullSlotChartData.map((slot) => (
                          <div key={slot.time} className="flex-1 text-center text-[10px] font-bold text-[#657080]">
                            {slot.time}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Устройства (SVG Donut) и Источники трафика */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-[#E8EBE8] flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="font-extrabold text-[#61403A] text-base">Устройства посетителей</h3>
                    <p className="text-xs text-[#657080]">Соотношение смартфонов и компьютеров</p>
                  </div>

                  <div className="flex items-center justify-around gap-4 py-1">
                    <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                        <circle cx="50" cy="50" r={donutRadius} fill="transparent" stroke="#F1F4F1" strokeWidth="12" />
                        {totalDevicesCount > 0 &&
                          deviceArcs.map((seg) => (
                            <circle
                              key={seg.key}
                              cx="50"
                              cy="50"
                              r={donutRadius}
                              fill="transparent"
                              stroke={seg.color}
                              strokeWidth="12"
                              strokeDasharray={seg.strokeDasharray}
                              strokeDashoffset={seg.strokeDashoffset}
                            />
                          ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-lg font-black text-[#61403A]">{totalDevicesCount}</span>
                        <span className="text-[9px] font-bold uppercase text-[#657080]">сеансов</span>
                      </div>
                    </div>

                    <div className="flex-1 space-y-2">
                      {deviceArcs.map((d) => (
                        <div key={d.key} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                            <span className="font-semibold text-[#151C2B]">{d.label}</span>
                          </div>
                          <span className="font-extrabold text-[#61403A]">
                            {d.count} ({d.pctRounded}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-[#E8EBE8] space-y-3">
                  <div>
                    <h3 className="font-extrabold text-[#61403A] text-base">Источники трафика (UTM / Переходы)</h3>
                    <p className="text-xs text-[#657080]">Откуда приходят водители на сайт</p>
                  </div>
                  {trafficList.length === 0 ? (
                    <p className="text-xs text-[#657080] py-4">Нет данных об источниках за период.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {trafficList.map(([src, cnt]) => {
                        const sharePct = totalTrafficCount > 0 ? Math.round((cnt / totalTrafficCount) * 100) : 0;
                        return (
                          <div key={src} className="space-y-1">
                            <div className="flex justify-between text-xs font-bold">
                              <span className="text-[#151C2B] truncate pr-2">{src}</span>
                              <span className="text-[#61403A] shrink-0">
                                {cnt} ({sharePct}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-[#F8F9F7] rounded-full overflow-hidden">
                              <div className="h-full bg-[#61403A] rounded-full" style={{ width: `${sharePct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        )}

        {/* =====================================================================
            ВКЛАДКА 3: ДИАГНОСТИКА ПОЧТЫ/MAX, ЗАЩИТА ОТ БОТОВ И ЖУРНАЛ ОШИБОК
           ===================================================================== */}
        {activeTab === "system" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 bg-white p-5 rounded-2xl border border-[#E8EBE8] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-[#61403A] text-base">
                      Проверка доставки в мессенджер MAX и Яндекс.Почту
                    </h3>
                    <p className="text-xs text-[#657080]">
                      Отправит тестовое сообщение, чтобы убедиться, что токен бота и пароль SMTP работают
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isTestingNotify}
                    onClick={handleTestNotifications}
                    className="px-4 py-2.5 rounded-xl bg-[#61403A] hover:bg-[#4b312c] text-white text-xs font-extrabold cursor-pointer"
                  >
                    {isTestingNotify ? "Отправка теста..." : "Тест почты и MAX"}
                  </button>
                </div>

                {testNotifyResult && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                    <div
                      className={`p-3 rounded-xl border ${
                        testNotifyResult.max.status === "ok"
                          ? "bg-[#EEF3ED] border-[#8BBA82] text-[#151C2B]"
                          : "bg-red-50 border-red-200 text-red-800"
                      }`}
                    >
                      <div className="font-extrabold">Мессенджер MAX:</div>
                      <div className="mt-0.5">{testNotifyResult.max.detail}</div>
                    </div>
                    <div
                      className={`p-3 rounded-xl border ${
                        testNotifyResult.email.status === "ok"
                          ? "bg-[#EEF3ED] border-[#8BBA82] text-[#151C2B]"
                          : "bg-red-50 border-red-200 text-red-800"
                      }`}
                    >
                      <div className="font-extrabold">Почта Яндекс (SMTP):</div>
                      <div className="mt-0.5">{testNotifyResult.email.detail}</div>
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-[#61403A] text-white p-5 rounded-2xl shadow-sm flex flex-col justify-between">
                <div className="text-xs font-extrabold uppercase text-[#8BBA82]">
                  Киберзащита (24 часа)
                </div>
                <div className="text-3xl sm:text-4xl font-black my-2">{blockedAttacks24h}</div>
                <div className="text-xs text-white/80">
                  Заблокировано спам-ботов и подозрительных запросов (Honeypot / таймер)
                </div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-[#E8EBE8] flex items-center justify-between">
              <span className="text-xs sm:text-sm font-bold text-[#657080]">
                Журнал ошибок бэкенда, фронтенда, SMTP, MAX и событий безопасности
              </span>
              {logs.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearLogs}
                  className="px-3.5 py-1.5 rounded-xl bg-red-50 text-red-700 text-xs font-extrabold cursor-pointer"
                >
                  Очистить журнал
                </button>
              )}
            </div>

            {logs.length === 0 ? (
              <div className="bg-white p-8 rounded-2xl border border-[#E8EBE8] text-center text-sm text-[#5B8E52] font-bold">
                Ошибок и инцидентов не зафиксировано — все модули работают штатно.
              </div>
            ) : (
              <div className="space-y-2.5">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-white p-4 rounded-2xl border border-[#E8EBE8] shadow-sm space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            log.level === "ERROR"
                              ? "bg-red-100 text-red-700"
                              : log.level === "SECURITY"
                              ? "bg-purple-100 text-purple-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {log.level}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#EEF3ED] text-[#61403A] text-[11px] font-bold">
                          {log.source}
                        </span>
                        {log.urlPath && <span className="text-xs text-[#657080] font-mono">{log.urlPath}</span>}
                      </div>
                      <span className="text-[11px] text-[#657080]">
                        {new Date(log.createdAt).toLocaleString("ru-RU")} • IP: {log.clientIp || "—"}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-[#151C2B]">{log.message}</div>
                    {log.details && (
                      <pre className="text-[11px] bg-[#F8F9F7] p-2.5 rounded-xl overflow-x-auto text-[#657080] border border-[#E8EBE8]">
                        {log.details}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}