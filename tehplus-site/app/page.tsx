"use client";
import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import { Manrope, Playfair_Display } from 'next/font/google';
import { trackUserAction } from "@/components/SiteAnalytics";

import DatePicker, { registerLocale } from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { ru } from "date-fns/locale";
import { motion, Variants } from "framer-motion";

import { LiquidGlassFilter, LiquidGlassLayer, LiquidButton } from "@/components/ui/liquid-glass";

registerLocale("ru", ru);

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const manrope = Manrope({ subsets: ['cyrillic', 'latin'], weight: ['400', '500', '600', '700', '800'] });
const playfair = Playfair_Display({ subsets: ['cyrillic', 'latin'], style: ['italic'], weight: ['600'] });

const fadeInLeft: Variants = { hidden: { opacity: 0, x: -20 }, visible: { opacity: 1, x: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } } };
const fadeInRight: Variants = { hidden: { opacity: 0, x: 20 }, visible: { opacity: 1, x: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } } };
const fadeInUp: Variants = { hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } } };
const zoomIn: Variants = { hidden: { opacity: 0, scale: 0.96 }, visible: { opacity: 1, scale: 1, transition: { duration: 0.55, ease: "easeOut" } } };
const staggerContainer: Variants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.1 } } };

const LATIN_TO_CYRILLIC: Record<string, string> = {
  A: "А",
  B: "В",
  E: "Е",
  K: "К",
  M: "М",
  H: "Н",
  O: "О",
  P: "Р",
  C: "С",
  T: "Т",
  Y: "У",
  X: "Х",
};

function normalizePlateRaw(value: string): string {
  return value
    .replace(/[^А-ЯA-Z0-9]/gi, "")
    .toUpperCase()
    .split("")
    .map((ch) => LATIN_TO_CYRILLIC[ch] || ch)
    .join("");
}

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isSameDay(a: Date | null, b: Date): boolean {
  if (!a) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

const TiltCard = ({ children, className }: { children: React.ReactNode; className?: string }) => {
  return (
    <motion.div
      variants={fadeInUp}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={`w-full h-full relative cursor-default ${className}`}
    >
      <div className="w-full h-full">
        {children}
      </div>
    </motion.div>
  );
};

export default function Home() {
  const [formData, setFormData] = useState<{
    carNumber: string;
    phone: string;
    date: Date | null;
    time: string;
  }>({
    carNumber: '',
    phone: '',
    date: null,
    time: '',
  });

  const [status, setStatus] = useState<{ type: 'idle' | 'error' | 'success' | 'loading'; text: string }>({ type: 'idle', text: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [cameraModalTab, setCameraModalTab] = useState<'fines' | 'regress'>('fines');
  const [openService, setOpenService] = useState<number | null>(null);

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [formOpenedAt, setFormOpenedAt] = useState<number>(0);
  const [isTuningOpen, setIsTuningOpen] = useState(false);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMandatoryOpen, setIsMandatoryOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<'cameras' | 'plates' | 'tuning' | null>(null);
  const [lawTab, setLawTab] = useState<'to' | 'plates' | 'tuning'>('to');

  const tuningExamples = [
    "Газобаллонное оборудование (ГБО)",
    "Тягово-сцепное устройство (фаркоп)",
    "Монтаж лебёдки",
    "Воздухозаборник (шноркель)",
    "Пороги, молдинги, бамперы, спойлер",
    "Кондиционер и спальник над кабиной",
    "Кронштейн запасного колеса",
    "Инструментальный ящик",
    "Дополнительный топливный бак",
    "Гидроборт и КМУ",
    "Колёса с шинами большего диаметра",
    "Расширители колёсных арок",
    "Изменение загрузочного пространства",
    "Переоборудование в автодом или учебное ТС",
    "Монтаж / демонтаж брони",
    "Замена двигателя (другой тип или объём)",
    "Перепланировка салона",
  ];

  const [today, setToday] = useState<Date | null>(null);

  useEffect(() => {
    setToday(new Date());
    setFormOpenedAt(Date.now());
  }, []);

  const quickDates = useMemo(() => {
    if (!today) {
      return [
        { label: "Сегодня", offset: 0, date: null },
        { label: "Завтра", offset: 1, date: null },
        { label: "Послезавтра", offset: 2, date: null },
      ];
    }
    return [0, 1, 2].map((offset) => {
      const d = new Date(today);
      d.setDate(d.getDate() + offset);
      const label = offset === 0 ? "Сегодня" : offset === 1 ? "Завтра" : "Послезавтра";
      return { label, offset, date: d };
    });
  }, [today]);

  const galleryPhotos = [
    { src: "/photo/ph-1.webp", title: "Линия технического осмотра автомобилей в пункте ТЕХПЛЮС, Ростов-на-Дону, ул. Доватора 271" },
    { src: "/photo/ph-2.webp", title: "Диагностика тормозной системы и ходовой части на стенде при прохождении техосмотра" },
    { src: "/photo/ph-3.webp", title: "Проверка регулировки фар и световых приборов для получения диагностической карты ЕАИСТО" },
    { src: "/photo/ph-4.webp", title: "Аккредитованный пункт техосмотра ТЕХПЛЮС (РСА № 16412) в 175 метрах от МРЭО ГИБДД" },
    { src: "/photo/ph-5.webp", title: "Комфортная зона ожидания для клиентов при оформлении техосмотра, ОСАГО и дубликатов госномеров" },
  ];

  const handleNext = () => {
    setCurrentPhotoIndex((prev) => (prev + 1) % galleryPhotos.length);
  };

  const handlePrev = () => {
    setCurrentPhotoIndex((prev) => (prev - 1 + galleryPhotos.length) % galleryPhotos.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const diff = touchStartX - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) handleNext();
      else handlePrev();
    }
    setTouchStartX(null);
  };

  // Сброс скролла при загрузке
  useEffect(() => {
    window.scrollTo(0, 0);
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  // Блокировка скролла фона и закрытие модального окна по Escape
  useEffect(() => {
    if (!activeDrawer) return;
    setMobileMenuOpen(false);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveDrawer(null);
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeDrawer]);

  // Загрузка занятых слотов с бэкенда при выборе даты
  useEffect(() => {
    if (!formData.date) {
      setBookedSlots([]);
      return;
    }

    const controller = new AbortController();
    const dateStr = formatLocalDate(formData.date);

    const fetchBookedSlots = async () => {
      setIsLoadingSlots(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/slots?date=${encodeURIComponent(dateStr)}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.bookedSlots)) {
            setBookedSlots(data.bookedSlots.filter((s: unknown): s is string => typeof s === "string"));
          } else {
            setBookedSlots([]);
          }
        } else {
          setBookedSlots([]);
        }
      } catch (err: unknown) {
        if ((err as Error)?.name !== "AbortError") {
          setBookedSlots([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingSlots(false);
        }
      }
    };

    fetchBookedSlots();
    return () => controller.abort();
  }, [formData.date]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (
      (name === "carNumber" || name === "phone") &&
      !formData.carNumber &&
      !formData.phone &&
      value.trim().length > 0
    ) {
      trackUserAction("form_start");
    }
    if (status.type === 'error') {
      setStatus({ type: 'idle', text: '' });
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSelectDate = (date: Date | null) => {
    if (date) trackUserAction("booking_date_selected");
    if (status.type === 'error') {
      setStatus({ type: 'idle', text: '' });
    }
    setFormData((prev) => ({ ...prev, date, time: '' }));
  };

  // Генерация слотов с отсечением прошедшего времени на сегодня (+30 мин буфер), Вс с 9:00
  const availableSlots = useMemo(() => {
    if (!formData.date) return [];

    const now = new Date();
    const isToday = isSameDay(formData.date, now);
    const currentMinutesWithBuffer = now.getHours() * 60 + now.getMinutes() + 30;

    const dayOfWeek = formData.date.getDay();
    const startHour = dayOfWeek === 0 ? 9 : 8;
    const endHour = dayOfWeek === 0 ? 17 : 18;

    const slots: { time: string; isBooked: boolean }[] = [];
    for (let h = startHour; h < endHour; h++) {
      for (const m of [0, 30]) {
        const slotTotalMinutes = h * 60 + m;
        if (isToday && slotTotalMinutes < currentMinutesWithBuffer) {
          continue;
        }
        const timeStr = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
        slots.push({
          time: timeStr,
          isBooked: bookedSlots.includes(timeStr),
        });
      }
    }
    return slots;
  }, [formData.date, bookedSlots]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!formData.date || !formData.time) {
      setStatus({ type: 'error', text: 'Пожалуйста, выберите дату и время визита.' });
      return;
    }

    if (!consentAccepted) {
      setStatus({ type: 'error', text: 'Пожалуйста, подтвердите согласие на обработку персональных данных.' });
      return;
    }

    if (!availableSlots.some((s) => s.time === formData.time && !s.isBooked)) {
      setStatus({ type: 'error', text: 'Выбранное время уже недоступно. Пожалуйста, выберите другой слот.' });
      setFormData((prev) => ({ ...prev, time: '' }));
      return;
    }

    // Номер машины — обязательный (авто, мото и прицепы, с нормализацией в кириллицу)
    const cleanedNumber = normalizePlateRaw(formData.carNumber);
    const validLetters = 'АВЕКМНОРСТУХ';
    const isCarValid = new RegExp(`^[${validLetters}]\\d{3}[${validLetters}]{2}\\d{2,3}$`).test(cleanedNumber);
    const isMotoValid = new RegExp(`^\\d{4}[${validLetters}]{2}\\d{2,3}$`).test(cleanedNumber);
    const isTrailerValid = new RegExp(`^[${validLetters}]{2}\\d{4}\\d{2,3}$`).test(cleanedNumber);

    if (!cleanedNumber || (!isCarValid && !isMotoValid && !isTrailerValid)) {
      setStatus({
        type: 'error',
        text: 'Укажите корректный госномер ТС. Пример: А 123 АА 161 (или 1234 АА 161 для мото).',
      });
      return;
    }

    // Телефон — необязательный, проверяем только если пользователь начал его вводить
    const digitsOnly = formData.phone.replace(/\D/g, '');
    let normalizedPhone: string | null = null;
    if (digitsOnly.length > 0) {
      if (digitsOnly.length < 10 || digitsOnly.length > 12) {
        setStatus({ type: 'error', text: 'Введите корректный номер телефона (минимум 10 цифр) или оставьте поле пустым.' });
        return;
      }
      normalizedPhone = digitsOnly.length === 10
        ? `+7${digitsOnly}`
        : digitsOnly.startsWith('8') && digitsOnly.length === 11
        ? `+7${digitsOnly.slice(1)}`
        : `+${digitsOnly}`;
    }

    const formattedDate = formatLocalDate(formData.date);

    setIsSubmitting(true);
    setStatus({ type: 'loading', text: 'Отправка заявки...' });

    const utmSource =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("utm_source") ||
          sessionStorage.getItem("tp_utm_source") ||
          null
        : null;

    try {
      const response = await fetch(`${API_BASE_URL}/api/leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          carNumber: cleanedNumber,
          phone: normalizedPhone,
          category: 'M1 Легковые автомобили',
          date: formattedDate,
          time: formData.time,
          consentAccepted,
          website: honeypot,
          utmSource,
          formFillTimeMs: formOpenedAt ? Date.now() - formOpenedAt : 5000,
        }),
      });

      if (response.ok) {
        trackUserAction("booking_completed", { category: "M1" });
        setStatus({ type: 'success', text: 'Заявка успешно отправлена! Талон активирован — ждём вас.' });
        setBookedSlots((prev) => [...prev, formData.time]);
        setFormData((prev) => ({ carNumber: '', phone: '', date: prev.date, time: '' }));
        setConsentAccepted(false);
        setFormOpenedAt(Date.now());
      } else if (response.status === 409) {
        trackUserAction("booking_slot_conflict");
        setStatus({ type: 'error', text: 'Выбранное время уже занято. Пожалуйста, выберите другой слот.' });
        setBookedSlots((prev) => [...prev, formData.time]);
        setFormData((prev) => ({ ...prev, time: '' }));
      } else {
        setStatus({ type: 'error', text: 'Произошла ошибка при сохранении. Проверьте введённые данные.' });
      }
    } catch {
      setStatus({ type: 'error', text: 'Ошибка соединения с сервером. Попробуйте позже или позвоните нам.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Разбор введённого номера для красивого отображения на электронном талоне
  const ticketPlate = useMemo(() => {
    const raw = normalizePlateRaw(formData.carNumber);
    if (!raw) {
      return { main: "А 123 АА", region: "161", isPlaceholder: true };
    }
    const match = raw.match(/^([А-Я0-9]{6})(\d{2,3})$/);
    if (match) {
      const base = match[1];
      const isMoto = /^\d{4}[А-Я]{2}$/.test(base);
      const isTrailer = /^[А-Я]{2}\d{4}$/.test(base);
      const formattedBase = isMoto
        ? `${base.slice(0, 4)} ${base.slice(4, 6)}`
        : isTrailer
        ? `${base.slice(0, 2)} ${base.slice(2, 6)}`
        : `${base[0]} ${base.slice(1, 4)} ${base.slice(4, 6)}`;
      return { main: formattedBase, region: match[2], isPlaceholder: false };
    }
    return { main: raw.slice(0, 6), region: raw.slice(6, 9) || "161", isPlaceholder: false };
  }, [formData.carNumber]);

  const mandatoryList = [
    "Если автомобиль используется в служебных целях или оформлен на юридическое лицо",
    "Автомобиль оформлен на физлицо, но используется в коммерческих целях (например, в бизнесе для доставки товаров)",
    "При постановке на учёт автомобиля старше 4 лет (часто при покупке подержанного авто)",
    "При внесении изменений в конструкцию авто (установка фаркопа, газового оборудования (ГБО), замена двигателя и другие изменения)",
    "Грузовые автомобили категории B до 3,5 тонн (например, Газель)",
    "Легковые такси, автобусы, грузовые авто свыше 3,5 тонн и прицепы к ним",
    "Учебные автомобили, а также транспортные средства для перевозки опасных грузов и прицепы к ним",
    "При выезде за границу (могут потребовать наличие пройденного ТО — рекомендуем уточнять заранее перед поездкой)",
  ];

  const faqs = [
    {
      q: "Нужны ли аптечка, огнетушитель и знак?",
      a: "Технический эксперт проверяет машину по списку параметров. Наличие аптечки, огнетушителя и знака экспертом не проверяется.",
    },
    {
      q: "Обязательна ли запись?",
      a: "Нет, запись не является обязательной. Можем принять в любое удобное для вас время в порядке живой очереди.",
    },
    {
      q: "Можно ли оплатить услуги банковской картой?",
      a: "Да, мы принимаем оплату наличными, картами любых банков и по QR-коду (СБП). Для юрлиц доступна оплата по счету.",
    },
    {
      q: "Обязательно ли собственник проходит техосмотр?",
      a: "Нет, пройти техосмотр может любой человек (представитель собственника). При себе необходимо иметь свидетельство о регистрации ТС или ПТС/ЭПТС, а также документ, удостоверяющий личность.",
    },
    {
      q: "Как быстро диагностическая карта появляется в базе ЕАИСТО и ГИБДД?",
      a: "Данные передаются в единую автоматизированную информационную систему технического осмотра (ЕАИСТО) моментально сразу после завершения осмотра. Вы можете сразу ехать в МРЭО (175 метров от нас) для постановки ТС на учёт.",
    },
    {
      q: "Сколько времени занимает техосмотр и изготовление дубликатов госномеров?",
      a: "Прохождение технического осмотра категорий L, M1, N1 занимает около 30 минут. Изготовление дубликатов государственных регистрационных знаков по ГОСТ Р 50577-2018 (стандартных, квадратных тип 1А и на прицепы) выполняется на месте за 1–2 минуты.",
    },
  ];

  return (
    <main className={`min-h-screen bg-[#F8F9F7] text-[#151C2B] selection:bg-[#8BBA82] selection:text-white overflow-x-clip relative ${manrope.className}`}>
      <LiquidGlassFilter />

      {/* ФОН */}
<div className="fixed inset-0 z-0 pointer-events-none overflow-hidden transform-gpu">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8BBA8220_1px,transparent_1px),linear-gradient(to_bottom,#8BBA8220_1px,transparent_1px)] bg-[size:40px_40px]"></div>

        <svg className="absolute top-[5%] left-0 h-[80vh] w-auto opacity-[0.14] text-[#61403A] drop-shadow-2xl" viewBox="0 0 200 800" fill="currentColor">
          <path d="M0,0 C150,120 220,280 150,480 C90,680 40,740 0,800 Z" />
        </svg>
        <svg className="absolute bottom-[0%] right-0 h-[85vh] w-auto opacity-[0.12] text-[#61403A] drop-shadow-2xl" viewBox="0 0 200 800" fill="currentColor">
          <path d="M200,0 C60,140 10,280 90,500 C140,700 180,750 200,800 Z" />
        </svg>

        <svg className="absolute top-[45%] w-[120%] h-auto opacity-[0.08] text-[#61403A] -right-[10%]" viewBox="0 0 1440 320" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M1440,160 C1120,0, 1020,320, 720,160 C420,0, 320,300, 0,160" />
        </svg>

        <div className="absolute top-[-10%] right-[-5%] w-[350px] md:w-[650px] h-[350px] md:h-[650px] rounded-full bg-gradient-to-br from-[#8BBA82] to-[#EEF3ED] opacity-55 blur-[60px] md:blur-[90px]"></div>
        <div className="hidden md:block absolute bottom-[10%] left-[-10%] w-[550px] h-[550px] rounded-full bg-gradient-to-tr from-[#61403A] to-[#8BBA82] opacity-[0.25] blur-[110px]"></div>
        <div className="hidden md:block absolute top-[35%] left-[-15%] w-[450px] h-[450px] rounded-full bg-[#8BBA82] opacity-35 blur-[90px]"></div>
      </div>

      {/* ШАПКА (Десктопное меню с lg:1024px, чтобы на 768-1023px номер телефона не обрезался) */}
      <motion.header
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="fixed top-3 sm:top-3.5 left-3 right-3 sm:left-4 sm:right-4 lg:left-1/2 lg:-translate-x-1/2 lg:w-[calc(100%-2rem)] max-w-[1280px] z-50 bg-white/85 backdrop-blur-2xl border border-white/80 rounded-[24px] lg:rounded-full shadow-[0_10px_40px_rgba(0,0,0,0.06)]"
      >
        <div className="w-full mx-auto px-3.5 sm:px-5 lg:px-6 xl:px-8 h-[60px] sm:h-[66px] lg:h-[72px] flex justify-between items-center gap-2">
          <a href="#" className="text-[17px] sm:text-xl lg:text-[22px] xl:text-[24px] font-extrabold tracking-tight text-[#61403A] flex items-center gap-1.5 shrink-0">
            ТЕХПЛЮС<span className="w-2 h-2 rounded-full bg-[#8BBA82] inline-block mb-0.5"></span>
          </a>

          <nav className="hidden lg:flex items-center gap-3.5 xl:gap-7 text-[13.5px] xl:text-[15px] font-bold text-[#657080]">
            <a href="#docs" className="hover:text-[#151C2B] transition-colors whitespace-nowrap">Документы</a>
            <a href="#services" className="hover:text-[#151C2B] transition-colors whitespace-nowrap">Услуги</a>
            <a href="#law" className="hover:text-[#151C2B] transition-colors whitespace-nowrap">Кому нужен ТО</a>
            <a
              href="#booking"
              onClick={() => trackUserAction("click_cta_booking", { location: "header" })}
              className="bg-[#8BBA82]/10 hover:bg-[#8BBA82] text-[#8BBA82] hover:text-white px-4 xl:px-5 py-1.5 xl:py-2 rounded-full transition-all whitespace-nowrap"
            >
              Записаться
            </a>
            <a href="#faq" className="hover:text-[#151C2B] transition-colors whitespace-nowrap">FAQ</a>
            <a href="#contacts" className="hover:text-[#151C2B] transition-colors whitespace-nowrap">Контакты</a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="tel:+79882556547"
              onClick={() => trackUserAction("click_phone", { location: "header" })}
              className="flex items-center gap-1.5 sm:gap-2 bg-[#F8F9F7] border border-[#E8EBE8] hover:bg-[#EEF3ED] text-[#151C2B] font-bold text-[12px] sm:text-[13.5px] xl:text-[15px] px-3 py-2 sm:px-3.5 xl:px-5 rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#8BBA82] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
              <span className="hidden sm:inline">+7 (988) 255-65-47</span>
              <span className="inline sm:hidden">Позвонить</span>
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Открыть меню разделов"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#EEF3ED] text-[#61403A] flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
            >
              {mobileMenuOpen ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="lg:hidden px-4 pb-4 pt-2 border-t border-[#E8EBE8]/80 flex flex-col gap-1.5 text-[15px] font-bold text-[#657080]">
            <a href="#docs" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2.5 rounded-xl hover:bg-[#F8F9F7] text-[#151C2B]">Документы</a>
            <a href="#services" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2.5 rounded-xl hover:bg-[#F8F9F7] text-[#151C2B]">Услуги</a>
            <a href="#law" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2.5 rounded-xl hover:bg-[#F8F9F7] text-[#151C2B]">Кому нужен ТО</a>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2.5 rounded-xl hover:bg-[#F8F9F7] text-[#151C2B]">FAQ</a>
            <a href="#contacts" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2.5 rounded-xl hover:bg-[#F8F9F7] text-[#151C2B]">Контакты</a>
            <a
              href="#booking"
              onClick={() => {
                setMobileMenuOpen(false);
                trackUserAction("click_cta_booking", { location: "mobile_menu" });
              }}
              className="mt-1 bg-[#8BBA82] text-white text-center py-3 rounded-full shadow-md"
            >
              Записаться на техосмотр
            </a>
          </nav>
        )}
      </motion.header>

      {/* ПЕРВЫЙ ЭКРАН (Сбалансированные колонки без наезда фото на заголовок) */}
      <section className="relative pt-[98px] pb-10 sm:pt-[122px] sm:pb-14 lg:pt-[142px] lg:pb-20 px-4 sm:px-6 md:px-10 max-w-[1280px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10 xl:gap-12 items-center z-10 overflow-hidden">
        <motion.div initial="hidden" animate="visible" variants={fadeInLeft} className="space-y-4 sm:space-y-5 min-w-0">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E8EBE8] text-[#151C2B] text-xs sm:text-[13px] font-bold shadow-sm relative overflow-hidden max-w-full">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#8BBA82]"></div>
            <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#8BBA82] ml-1 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
            <span className="truncate">Аккредитация РСА: № 16412 (реестр операторов ТО)</span>
          </div>

          <h1 className="font-bold tracking-tight leading-[1.1] text-[#151C2B]">
            <span className="block text-[30px] min-[375px]:text-[33px] sm:text-[44px] md:text-[52px] lg:text-[42px] xl:text-[54px]">
              Официальный
            </span>
            <span className={`${playfair.className} text-[#61403A] text-[40px] min-[375px]:text-[44px] sm:text-[60px] md:text-[72px] lg:text-[58px] xl:text-[74px] font-semibold leading-[0.95] block pt-1 pb-2 sm:pt-1.5 sm:pb-2.5 drop-shadow-sm`}>
              техосмотр
            </span>
            <span className="block text-[22px] min-[375px]:text-[25px] sm:text-[34px] md:text-[42px] lg:text-[32px] xl:text-[42px]">
              в Ростове-на-Дону
            </span>
          </h1>

          <p className="text-[14.5px] sm:text-[16px] xl:text-[17.5px] text-[#657080] max-w-lg leading-relaxed font-medium">
            Аккредитованный пункт. Моментальная передача данных в ЕАИСТО для успешной регистрации в ГИБДД. Выполним работу за 30 минут. 175 метров до МРЭО.
          </p>

          <div className="space-y-3 pt-1 sm:pt-2">
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center lg:items-stretch xl:items-center gap-3 sm:gap-4">
              {/* Карточка графика работы */}
              <div className="flex items-center gap-3.5 sm:gap-4 bg-white/40 px-4 py-3 sm:px-5 sm:py-3.5 rounded-[20px] sm:rounded-[22px] border border-white/80 relative overflow-hidden group shrink-0">
                <LiquidGlassLayer roundedClass="rounded-[20px] sm:rounded-[22px]" />
                <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#8BBA82] z-10"></div>
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/85 flex items-center justify-center text-[#8BBA82] shrink-0 group-hover:scale-105 transition-transform shadow-sm border border-white/70 relative z-10">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                </div>
                <div className="font-semibold text-[#151C2B] leading-snug relative z-10 min-w-0">
                  <div className="text-[#61403A] font-black mb-0.5 text-[11px] sm:text-[12px] uppercase tracking-wider">Режим работы</div>
                  <div className="text-[13.5px] sm:text-[14.5px]">Пн–Сб: <span className="text-[#151C2B]/75 font-medium">8:00 – 18:00</span></div>
                  <div className="text-[13.5px] sm:text-[14.5px]">Вс: <span className="text-[#151C2B]/75 font-medium">9:00 – 17:00</span></div>
                </div>
              </div>

              {/* Кнопка записи */}
              <div
                onClick={() => trackUserAction("click_cta_booking", { location: "hero" })}
                className="w-full sm:w-auto lg:w-full xl:w-auto"
              >
                <LiquidButton
                  href="#booking"
                  className="bg-[#8BBA82]/85 hover:bg-[#8BBA82] text-white shadow-[0_10px_30px_rgba(139,186,130,0.4)] hover:-translate-y-0.5 w-full group z-20 justify-center whitespace-nowrap"
                >
                  Выбрать время
                  <span className="bg-white text-[#8BBA82] w-7 h-7 rounded-full flex items-center justify-center group-hover:translate-x-1 transition-transform shadow-sm shrink-0">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M9 5l7 7-7 7" /></svg>
                  </span>
                </LiquidButton>
              </div>
            </div>

            <p className="text-[14px] sm:text-[15px] text-[#61403A] font-bold pl-1 flex items-start sm:items-center gap-2 leading-snug">
              <span className="w-2 h-2 rounded-full bg-[#8BBA82] shrink-0 mt-1.5 sm:mt-0"></span>
              <span>Ждём в любое удобное для вас время — или можете записаться заранее.</span>
            </p>
          </div>
        </motion.div>

        {/* Правая колонка: Фотография (строго внутри своей колонки, с отступом под коричневую подложку) */}
        <motion.div initial="hidden" animate="visible" variants={fadeInRight} className="relative w-full h-[310px] sm:h-[420px] md:h-[480px] lg:h-[500px] xl:h-[550px] pl-2.5 sm:pl-3.5 md:pl-4 pb-3 sm:pb-4 isolate">
          <div className="relative w-full h-full">
            <div className="absolute inset-0 bg-[#61403A] -translate-x-2.5 translate-y-2.5 sm:-translate-x-3.5 sm:translate-y-3.5 md:-translate-x-4 md:translate-y-4 rounded-[22px] sm:rounded-[28px] md:rounded-[36px] z-0"></div>
            <div className="relative w-full h-full z-10 rounded-[22px] sm:rounded-[28px] md:rounded-[36px] overflow-hidden bg-gray-100 shadow-[0_20px_40px_rgba(97,64,58,0.15)]">
              <Image
                src="/hero.webp"
                alt="Официальный пункт техосмотра ТЕХПЛЮС в Ростове-на-Дону, ул. Доватора зд. 271"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-[25%_center] z-0 brightness-105 saturate-[1.10]"
                priority
              />
            </div>

            <a
              href="https://yandex.ru/maps/?text=Ростов-на-Дону%2C%20улица%20Доватора%2C%20271"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackUserAction("map_or_address_click", { location: "hero_photo_badge" })}
              title="Открыть на Яндекс Картах и построить маршрут"
              className="absolute top-3 right-3 sm:top-5 sm:right-5 overflow-hidden bg-white/55 hover:bg-white/85 px-3 py-2 sm:px-4 sm:py-3 rounded-[16px] sm:rounded-[20px] flex items-center gap-2 sm:gap-3 z-20 border border-white/90 max-w-[calc(100%-24px)] shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all cursor-pointer group"
            >
              <LiquidGlassLayer roundedClass="rounded-[16px] sm:rounded-[20px]" />
              <div className="relative z-10 bg-white/90 p-1.5 sm:p-2 rounded-full text-[#8BBA82] group-hover:bg-[#8BBA82] group-hover:text-white transition-colors shadow-sm border border-white/80 shrink-0">
                <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" /></svg>
              </div>
              <div className="relative z-10 flex flex-col min-w-0">
                <span className="text-[#151C2B] font-extrabold text-[12.5px] sm:text-[14px] leading-tight truncate">Ростов-на-Дону</span>
                <span className="text-[#151C2B]/90 font-bold text-[11px] sm:text-[12.5px] mt-0.5 truncate flex items-center gap-1">
                  <span>ул. Доватора, зд. 271</span>
                  <svg className="w-3 h-3 text-[#5B8E52] shrink-0 group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                </span>
              </div>
            </a>

            <div className="absolute bottom-3 right-3 sm:bottom-5 sm:right-5 overflow-hidden bg-white/45 px-3.5 py-2 sm:px-5 sm:py-3 rounded-[16px] sm:rounded-[20px] flex items-center gap-2 sm:gap-2.5 z-20 border border-white/80 max-w-[calc(100%-24px)]">
              <LiquidGlassLayer roundedClass="rounded-[16px] sm:rounded-[20px]" />
              <div className="relative z-10 bg-white/85 p-1 sm:p-1.5 rounded-full border border-white/80 shadow-sm shrink-0">
                <svg className="w-3.5 h-3.5 text-[#61403A]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
              </div>
              <span className="relative z-10 text-[#151C2B] font-extrabold text-[11px] sm:text-[13px] tracking-wide truncate">Быстро • Надёжно • Официально</span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* === БЛОК 1: ВСЕ ДЛЯ ПОСТАНОВКИ НА УЧЕТ === */}
      <section id="docs" className="scroll-mt-24 md:scroll-mt-28 py-10 md:py-16 max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10 relative z-10">
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-80px" }} variants={fadeInUp} className="text-center mb-7 md:mb-10">
          <div className="flex items-center justify-center gap-3 sm:gap-4 mb-3">
            <div className="h-px bg-[#E8EBE8] w-10 sm:w-12 md:w-20"></div>
            <div className="w-9 h-9 rounded-full border border-[#E8EBE8] flex items-center justify-center text-[#8BBA82] bg-white shadow-sm">
              <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
            </div>
            <div className="h-px bg-[#E8EBE8] w-10 sm:w-12 md:w-20"></div>
          </div>
          <h2 className="text-[24px] sm:text-[30px] md:text-[38px] font-extrabold text-[#61403A] tracking-tight leading-tight">
            Все для постановки <span className="text-[#8BBA82]">на учет</span>
          </h2>
        </motion.div>

        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-80px" }} variants={staggerContainer} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {/* Карточка 1: Документы */}
          <div className="md:col-span-2 lg:col-span-2 h-full">
            <TiltCard className="bg-gradient-to-br from-[#9DC895] to-[#8BBA82] rounded-[22px] md:rounded-[28px] p-5 sm:p-6 md:p-8 shadow-lg border border-[#8BBA82]/30 flex flex-col md:flex-row items-start md:items-center justify-between overflow-hidden relative h-full">
              <div className="absolute top-[-50%] left-[-10%] w-[260px] h-[260px] bg-white/20 rounded-full blur-[60px] pointer-events-none"></div>
              <div className="relative z-10 w-full md:w-[75%]">
                <h3 className="text-[18px] sm:text-xl md:text-[26px] font-extrabold text-white leading-tight mb-4 md:mb-5 tracking-tight uppercase drop-shadow-sm">Всё, что нужно от вас:</h3>
                <ul className="flex flex-col gap-2.5 sm:gap-3">
                  <li className="flex items-center gap-3.5 bg-white/15 backdrop-blur-md px-4 py-3 rounded-[14px] sm:rounded-[16px] border border-white/25 shadow-sm">
                    <span className="w-7 h-7 rounded-full bg-white text-[#8BBA82] flex items-center justify-center shrink-0 shadow-md font-black text-sm">1</span>
                    <span className="text-white font-semibold text-[14px] sm:text-[15px] md:text-[16.5px] leading-snug">
                      Документ, удостоверяющий личность (паспорт или водительское удостоверение)
                    </span>
                  </li>
                  <li className="flex items-center gap-3.5 bg-white/15 backdrop-blur-md px-4 py-3 rounded-[14px] sm:rounded-[16px] border border-white/25 shadow-sm">
                    <span className="w-7 h-7 rounded-full bg-white text-[#8BBA82] flex items-center justify-center shrink-0 shadow-md font-black text-sm">2</span>
                    <span className="text-white font-semibold text-[14px] sm:text-[15px] md:text-[16.5px] leading-snug">
                      Свидетельство о регистрации ТС или ПТС
                    </span>
                  </li>
                </ul>
              </div>
              <div className="hidden md:flex absolute bottom-7 right-7 items-center justify-center z-10 pointer-events-none">
                <div className="w-24 h-24 lg:w-28 lg:h-28 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm border border-white/30 shadow-md">
                  <svg className="w-12 h-12 lg:w-14 lg:h-14 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                </div>
              </div>
            </TiltCard>
          </div>

          {/* Карточка 2: 30 минут */}
          <div className="h-full">
            <TiltCard className="bg-white rounded-[20px] md:rounded-[28px] p-4 md:p-8 shadow-[0_8px_30px_rgba(30,40,30,0.04)] border border-[#E8EBE8]/80 group h-full">
              <div className="flex flex-row md:flex-col items-center md:items-start md:justify-center gap-3 md:gap-4 h-full w-full">
                <div className="w-11 h-11 md:w-13 md:h-13 rounded-2xl bg-[#EEF3ED] text-[#8BBA82] flex items-center justify-center shrink-0 shadow-sm border border-[#8BBA82]/10 group-hover:bg-[#8BBA82] group-hover:text-white transition-colors duration-500">
                  <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                </div>
                <div className="text-left flex-1 md:flex-none min-w-0">
                  <h3 className="font-extrabold text-[16px] sm:text-[17px] md:text-[22px] text-[#61403A] leading-tight">Сделаем за <span className="text-[#8BBA82]">30 минут</span></h3>
                  <p className="hidden md:block text-[#657080] font-medium text-[14.5px] leading-relaxed mt-2">Ценим ваше время — быстрый и точный осмотр.</p>
                </div>
              </div>
            </TiltCard>
          </div>

          {/* Карточка 3: 175 метров до МРЭО */}
          <div className="h-full">
            <TiltCard className="bg-white rounded-[20px] md:rounded-[28px] p-4 md:p-8 shadow-[0_8px_30px_rgba(30,40,30,0.04)] border border-[#E8EBE8]/80 group relative overflow-hidden h-full">
              <div className="hidden md:block absolute -right-4 -bottom-4 opacity-5 group-hover:scale-110 transition-transform duration-700 pointer-events-none">
                <svg className="w-32 h-32" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" /></svg>
              </div>
              <div className="flex flex-row md:flex-col items-center md:items-start md:justify-center gap-3 md:gap-4 h-full w-full relative z-10">
                <div className="w-11 h-11 md:w-13 md:h-13 rounded-2xl bg-[#EEF3ED] text-[#8BBA82] flex items-center justify-center shrink-0 shadow-sm border border-[#8BBA82]/10 group-hover:bg-[#8BBA82] group-hover:text-white transition-colors duration-500">
                  <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                </div>
                <div className="text-left flex-1 md:flex-none min-w-0">
                  <h3 className="font-extrabold text-[16px] sm:text-[17px] md:text-[22px] text-[#61403A] leading-tight">175 метров до МРЭО</h3>
                  <p className="hidden md:block text-[#657080] font-medium text-[14.5px] leading-relaxed mt-2">Идеальное расположение. Диагностика прямо у ГИБДД.</p>
                </div>
              </div>
            </TiltCard>
          </div>

          {/* Карточка 4: ЕАИСТО */}
          <div className="md:col-span-2 lg:col-span-2 h-full">
            <TiltCard className="bg-[#61403A] rounded-[20px] md:rounded-[28px] p-4 md:p-8 shadow-lg md:shadow-xl border border-white/10 overflow-hidden group h-full relative">
              <div className="absolute right-[-10%] top-[-20%] w-64 h-64 bg-[#8BBA82]/20 rounded-full blur-[60px] pointer-events-none group-hover:bg-[#8BBA82]/40 transition-colors duration-700"></div>
              <div className="flex flex-row items-center gap-3.5 md:gap-5 w-full h-full relative z-10">
                <div className="w-11 h-11 md:w-14 md:h-14 rounded-xl md:rounded-2xl bg-white/10 border border-white/20 text-[#8BBA82] flex items-center justify-center shrink-0 backdrop-blur-md shadow-inner">
                  <svg className="w-5 h-5 md:w-7 md:h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" /></svg>
                </div>
                <div className="text-left flex-1 min-w-0">
                  <h3 className="font-extrabold text-[16px] sm:text-[18px] md:text-[24px] text-white leading-tight tracking-wide drop-shadow-sm">Официально в ЕАИСТО</h3>
                  <p className="hidden md:block text-white/80 font-medium text-[14.5px] md:text-[15.5px] leading-relaxed max-w-md mt-1.5">Моментально вносим данные в единую базу ГИБДД.</p>
                </div>
              </div>
            </TiltCard>
          </div>
        </motion.div>
      </section>

      {/* === БЛОК 2: ЗОНА «УСЛУГИ» === */}
      <section id="services" className="scroll-mt-24 md:scroll-mt-28 py-8 md:py-14 max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10 relative z-10">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
          variants={fadeInUp}
          className="relative overflow-hidden rounded-[24px] sm:rounded-[32px] md:rounded-[38px] bg-white/95 backdrop-blur-md border border-white/90 shadow-[0_20px_60px_rgba(97,64,58,0.06)] p-4 sm:p-7 md:p-10 lg:p-11"
        >
          <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#8BBA82]/15 blur-3xl pointer-events-none"></div>
          <div className="absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-[#61403A]/10 blur-3xl pointer-events-none"></div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-3 mb-6 sm:mb-8 md:mb-10">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEF3ED] text-[#8BBA82] text-[11px] sm:text-xs font-extrabold uppercase tracking-wider mb-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#8BBA82]"></span>
                Комплексный сервис у МРЭО
              </div>
              <h2 className="text-[24px] sm:text-[32px] md:text-[40px] font-extrabold text-[#61403A] tracking-tight leading-[1.08]">
                Наши <span className={`${playfair.className} font-semibold text-[#8BBA82]`}>услуги</span>
              </h2>
            </div>
            <p className="text-[#657080] font-medium text-[13.5px] sm:text-[14.5px] md:text-[15.5px] max-w-md leading-relaxed">
              Всё необходимое для регистрации транспорта в ГИБДД в одном месте — без лишних поездок по городу.
            </p>
          </div>

          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-60px" }}
            variants={staggerContainer}
            className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-5 items-start md:items-stretch"
          >
            {/* Услуга 01: Техосмотр */}
            <TiltCard className="bg-gradient-to-br from-[#9DC895] to-[#8BBA82] rounded-[20px] md:rounded-[24px] p-4 sm:p-6 md:p-7 border border-[#8BBA82]/30 shadow-lg hover:shadow-xl transition-all duration-300 group h-full relative overflow-hidden">
              <div className="absolute -right-12 -top-12 w-44 h-44 rounded-full bg-white/15 blur-2xl pointer-events-none"></div>

              <div className="relative z-10 flex flex-col justify-between h-full">
                <div className="flex flex-col gap-3 md:gap-4 w-full">
                  <button
                    type="button"
                    onClick={() => setOpenService(openService === 0 ? null : 0)}
                    aria-expanded={openService === 0}
                    className="w-full flex items-center justify-between gap-2.5 text-left md:cursor-default focus:outline-none"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-11 h-11 md:w-12 md:h-12 rounded-2xl bg-white/20 border border-white/30 text-white flex items-center justify-center shrink-0 backdrop-blur-md shadow-sm">
                        <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                      </div>
                      <div className="md:hidden flex-1 min-w-0 pr-1">
                        <h3 className="font-extrabold text-[15px] sm:text-[16px] text-white leading-tight drop-shadow-sm">Категории L, M1, N1</h3>
                        <span className="block text-[11px] font-bold text-white/90 mt-0.5 truncate">Диагностическая карта ЕАИСТО</span>
                      </div>
                    </div>

                    <div className={`md:hidden w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all duration-300 ${openService === 0 ? 'rotate-180 bg-white border-white text-[#61403A] shadow-sm' : 'border-white/35 text-white bg-white/15'}`}>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                    </div>

                    <div className="hidden md:flex items-center gap-2 shrink-0">
                      <span className="px-3 py-1 rounded-full bg-white/20 text-white text-xs font-extrabold border border-white/25 backdrop-blur-sm">Официально</span>
                      <span className="text-xl font-black text-white/35">01</span>
                    </div>
                  </button>

                  <div className={`${openService === 0 ? 'block pt-3 border-t border-white/25' : 'hidden'} md:block md:pt-0 md:border-none`}>
                    <h3 className="hidden md:block font-extrabold text-[20px] text-white mb-1.5 leading-tight drop-shadow-sm">Техосмотр категорий L, M1, N1</h3>
                    <p className="text-white/95 font-medium text-[13.5px] sm:text-[14.5px] leading-relaxed">
                      Любые марки легковых и грузовых автомобилей до 3,5 тонн и мотоциклы. Внесение в базу ЕАИСТО.
                    </p>
                  </div>
                </div>

                <div className={`${openService === 0 ? 'flex' : 'hidden'} md:flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pt-3.5 mt-3.5 border-t border-white/25`}>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white/85">За 30 минут</span>
                  <button
                    type="button"
                    onClick={() => {
                      trackUserAction("open_modal_cameras");
                      setCameraModalTab('fines');
                      setActiveDrawer('cameras');
                    }}
                    className="w-full sm:w-auto text-center sm:text-right px-4 py-2 sm:px-3.5 sm:py-1.5 rounded-xl sm:rounded-full bg-white text-[12.5px] sm:text-xs font-extrabold text-[#61403A] hover:bg-[#61403A] hover:text-white transition-colors cursor-pointer shadow-sm"
                  >
                    Камеры и штрафы →
                  </button>
                </div>
              </div>
            </TiltCard>

            {/* Услуга 02: Оформление ОСАГО */}
            <TiltCard className="bg-[#F8F9F7] hover:bg-white rounded-[20px] md:rounded-[24px] p-4 sm:p-6 md:p-7 border border-[#E8EBE8] hover:border-[#8BBA82]/50 shadow-sm hover:shadow-xl transition-all duration-300 group h-full">
              <div className="flex flex-col justify-between h-full">
                <div className="flex flex-col gap-3 md:gap-4 w-full">
                  <button
                    type="button"
                    onClick={() => setOpenService(openService === 1 ? null : 1)}
                    aria-expanded={openService === 1}
                    className="w-full flex items-center justify-between gap-2.5 text-left md:cursor-default focus:outline-none"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-11 h-11 md:w-12 md:h-12 rounded-2xl bg-[#EEF3ED] text-[#8BBA82] flex items-center justify-center shrink-0 group-hover:bg-[#8BBA82] group-hover:text-white transition-colors duration-300 shadow-sm">
                        <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                      </div>
                      <div className="md:hidden flex-1 min-w-0 pr-1">
                        <h3 className="font-extrabold text-[15px] sm:text-[16px] text-[#61403A] leading-tight">Оформление ОСАГО</h3>
                        <span className="block text-[11px] font-bold text-[#8BBA82] mt-0.5 truncate">Полис сразу на месте</span>
                      </div>
                    </div>

                    <div className={`md:hidden w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all duration-300 ${openService === 1 ? 'rotate-180 bg-[#8BBA82] border-[#8BBA82] text-white shadow-sm' : 'border-[#E8EBE8] text-[#8BBA82] bg-white'}`}>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                    </div>

                    <div className="hidden md:flex items-center gap-2 shrink-0">
                      <span className="px-3 py-1 rounded-full bg-[#EEF3ED] text-[#8BBA82] text-xs font-extrabold">Без переплат</span>
                      <span className="text-xl font-black text-[#61403A]/15 group-hover:text-[#8BBA82]/40 transition-colors">02</span>
                    </div>
                  </button>

                  <div className={`${openService === 1 ? 'block pt-3 border-t border-[#E8EBE8]/80' : 'hidden'} md:block md:pt-0 md:border-none`}>
                    <h3 className="hidden md:block font-extrabold text-[20px] text-[#61403A] mb-1.5 leading-tight">Оформление ОСАГО</h3>
                    <p className="text-[#657080] font-medium text-[13.5px] sm:text-[14.5px] leading-relaxed">
                      Подберем и оформим страховой полис прямо на месте во время прохождения осмотра. Сравним предложения ведущих страховых компаний.
                    </p>
                  </div>
                </div>

                <div className={`${openService === 1 ? 'flex' : 'hidden'} md:flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pt-3.5 mt-3.5 border-t border-[#E8EBE8]`}>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#657080]">Е-ОСАГО и бумажный бланк</span>
                  <a
                    href="/osago"
                    onClick={() => trackUserAction("click_service_osago")}
                    className="text-xs font-extrabold text-[#5B8E52] hover:underline"
                  >
                    Подробнее об ОСАГО →
                  </a>
                </div>
              </div>
            </TiltCard>

            {/* Услуга 03: Новые госномера */}
            <TiltCard className="bg-[#F8F9F7] hover:bg-white rounded-[20px] md:rounded-[24px] p-4 sm:p-6 md:p-7 border border-[#E8EBE8] hover:border-[#8BBA82]/50 shadow-sm hover:shadow-xl transition-all duration-300 group h-full">
              <div className="flex flex-col justify-between h-full">
                <div className="flex flex-col gap-3 md:gap-4 w-full">
                  <button
                    type="button"
                    onClick={() => setOpenService(openService === 2 ? null : 2)}
                    aria-expanded={openService === 2}
                    className="w-full flex items-center justify-between gap-2.5 text-left md:cursor-default focus:outline-none"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-11 h-11 md:w-12 md:h-12 rounded-2xl bg-[#EEF3ED] text-[#8BBA82] flex items-center justify-center shrink-0 group-hover:bg-[#8BBA82] group-hover:text-white transition-colors duration-300 shadow-sm">
                        <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                      </div>
                      <div className="md:hidden flex-1 min-w-0 pr-1">
                        <h3 className="font-extrabold text-[15px] sm:text-[16px] text-[#61403A] leading-tight">Новые госномера</h3>
                        <span className="block text-[11px] font-bold text-[#8BBA82] mt-0.5 truncate">За 1–2 минуты • Любые форматы</span>
                      </div>
                    </div>

                    <div className={`md:hidden w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all duration-300 ${openService === 2 ? 'rotate-180 bg-[#8BBA82] border-[#8BBA82] text-white shadow-sm' : 'border-[#E8EBE8] text-[#8BBA82] bg-white'}`}>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                    </div>

                    <div className="hidden md:flex items-center gap-2 shrink-0">
                      <span className="px-3 py-1 rounded-full bg-[#EEF3ED] text-[#8BBA82] text-xs font-extrabold">За 1–2 минуты</span>
                      <span className="text-xl font-black text-[#61403A]/15 group-hover:text-[#8BBA82]/40 transition-colors">03</span>
                    </div>
                  </button>

                  <div className={`${openService === 2 ? 'block pt-3 border-t border-[#E8EBE8]/80' : 'hidden'} md:block md:pt-0 md:border-none`}>
                    <h3 className="hidden md:block font-extrabold text-[20px] text-[#61403A] mb-1.5 leading-tight">Изготовление госномеров</h3>
                    <p className="text-[#657080] font-medium text-[13.5px] sm:text-[14.5px] leading-relaxed">
                      Сделаем дубликаты по ГОСТ за 1–2 минуты: стандартные прямоугольные, квадратные (тип 1А) и на прицепы — любые варианты.
                    </p>
                  </div>
                </div>

                <div className={`${openService === 2 ? 'flex' : 'hidden'} md:flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pt-3.5 mt-3.5 border-t border-[#E8EBE8]`}>
                  <a
                    href="/dublikaty-gosnomerov"
                    onClick={() => trackUserAction("click_service_plates")}
                    className="text-xs font-extrabold text-[#5B8E52] hover:underline"
                  >
                    Виды знаков и цены →
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      trackUserAction("open_modal_plates");
                      setActiveDrawer('plates');
                    }}
                    className="w-full sm:w-auto text-center sm:text-right px-4 py-2 sm:p-0 rounded-xl sm:rounded-none bg-[#8BBA82] sm:bg-transparent text-[12.5px] sm:text-xs font-extrabold text-white sm:text-[#5B8E52] hover:text-[#61403A] transition-colors cursor-pointer shadow-sm sm:shadow-none"
                  >
                    Штрафы за стёртые номера →
                  </button>
                </div>
              </div>
            </TiltCard>

            {/* Услуга 04: Переоборудование автомобилей */}
            <TiltCard className="bg-[#61403A] rounded-[20px] md:rounded-[24px] p-4 sm:p-6 md:p-7 border border-white/10 shadow-lg hover:shadow-xl transition-all duration-300 group relative overflow-hidden h-full">
              <div className="absolute -right-12 -bottom-12 w-44 h-44 rounded-full bg-[#8BBA82]/20 blur-2xl pointer-events-none group-hover:bg-[#8BBA82]/35 transition-colors"></div>

              <div className="relative z-10 flex flex-col justify-between h-full">
                <div className="flex flex-col gap-3 md:gap-4 w-full">
                  <button
                    type="button"
                    onClick={() => setOpenService(openService === 3 ? null : 3)}
                    aria-expanded={openService === 3}
                    className="w-full flex items-center justify-between gap-2.5 text-left md:cursor-default focus:outline-none"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-11 h-11 md:w-12 md:h-12 rounded-2xl bg-white/10 border border-white/15 text-[#8BBA82] flex items-center justify-center shrink-0 backdrop-blur-md">
                        <svg className="w-5 h-5 md:w-6 md:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                      </div>
                      <div className="md:hidden flex-1 min-w-0 pr-1">
                        <h3 className="font-extrabold text-[15px] sm:text-[16px] text-white leading-tight">Переоборудование ТС</h3>
                        <span className="block text-[11px] font-bold text-[#8BBA82] mt-0.5 truncate">Фаркоп • ГБО • Замена двигателя</span>
                      </div>
                    </div>

                    <div className={`md:hidden w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all duration-300 ${openService === 3 ? 'rotate-180 bg-[#8BBA82] border-[#8BBA82] text-white shadow-sm' : 'border-white/20 text-[#8BBA82] bg-white/10'}`}>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                    </div>

                    <div className="hidden md:flex items-center gap-2 shrink-0">
                      <span className="px-3 py-1 rounded-full bg-white/10 text-[#8BBA82] text-xs font-extrabold border border-white/15">Регистрация в ГИБДД</span>
                      <span className="text-xl font-black text-white/15">04</span>
                    </div>
                  </button>

                  <div className={`${openService === 3 ? 'block pt-3 border-t border-white/15' : 'hidden'} md:block md:pt-0 md:border-none`}>
                    <h3 className="hidden md:block font-extrabold text-[20px] text-white mb-1.5 leading-tight">Переоборудование автомобилей</h3>
                    <p className="text-white/80 font-medium text-[13.5px] sm:text-[14.5px] leading-relaxed">
                      Помогаем с оформлением внесения изменений в конструкцию ТС: установка фаркопа, газового оборудования, замена двигателя и другие доработки.
                    </p>
                  </div>
                </div>

                <div className={`${openService === 3 ? 'flex' : 'hidden'} md:flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pt-3.5 mt-3.5 border-t border-white/15`}>
                  <a
                    href="/pereoborudovanie"
                    onClick={() => trackUserAction("click_service_tuning")}
                    className="text-xs font-extrabold text-[#8BBA82] hover:underline"
                  >
                    Порядок регистрации →
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      trackUserAction("open_modal_tuning");
                      setActiveDrawer('tuning');
                    }}
                    className="w-full sm:w-auto text-center sm:text-right px-4 py-2 sm:p-0 rounded-xl sm:rounded-none bg-[#8BBA82] sm:bg-transparent text-[12.5px] sm:text-xs font-extrabold text-white sm:text-[#9FD196] hover:text-white transition-colors cursor-pointer shadow-sm sm:shadow-none"
                  >
                    Что считается изменением (список) →
                  </button>
                </div>
              </div>
            </TiltCard>
          </motion.div>
        </motion.div>
      </section>

      {/* === БЛОК: ЗАКОН И БЕЗОПАСНОСТЬ === */}
      <motion.section
        id="law"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={fadeInUp}
        className="scroll-mt-24 md:scroll-mt-28 py-10 md:py-16 max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10 relative z-10 border-t border-[#E8EBE8]/50"
      >
        <div className="text-center mb-6 sm:mb-8">
          <div className="flex items-center justify-center gap-3 sm:gap-4 mb-3">
            <div className="h-px bg-[#E8EBE8] w-10 sm:w-12 md:w-20"></div>
            <div className="w-9 h-9 rounded-full border border-[#E8EBE8] flex items-center justify-center text-[#8BBA82] bg-white shadow-sm">
              <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
            </div>
            <div className="h-px bg-[#E8EBE8] w-10 sm:w-12 md:w-20"></div>
          </div>
          <h2 className="text-[23px] sm:text-[30px] md:text-[38px] font-extrabold text-[#61403A] tracking-tight leading-tight">
            Закон, камеры и <span className={`${playfair.className} font-semibold text-[#8BBA82]`}>требования ГИБДД</span>
          </h2>
          <p className="text-[#657080] mt-2 font-medium text-[13.5px] sm:text-[15px] max-w-2xl mx-auto">
            Выберите нужный раздел справочника: правила прохождения ТО, требования ГОСТ к госномерам или порядок оформления переоборудования.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2 sm:gap-3 mb-6 sm:mb-8">
          {[
            { id: 'to', label: '1. Техосмотр и камеры' },
            { id: 'plates', label: '2. Госномера и ГОСТ' },
            { id: 'tuning', label: '3. Переоборудование ТС' },
          ].map((tab) => {
            const active = lawTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  trackUserAction(`view_law_tab_${tab.id}`);
                  setLawTab(tab.id as 'to' | 'plates' | 'tuning');
                }}
                className={`w-full sm:w-auto px-4 py-2.5 sm:px-5 sm:py-2.5 rounded-2xl sm:rounded-full text-[13px] sm:text-sm font-extrabold transition-all cursor-pointer text-center ${
                  active
                    ? 'bg-[#61403A] text-white shadow-md sm:scale-[1.02]'
                    : 'bg-white text-[#657080] border border-[#E8EBE8] hover:border-[#8BBA82] hover:text-[#151C2B]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Вкладка 1: Техосмотр и камеры */}
        {lawTab === 'to' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
            <div className="bg-white rounded-[22px] sm:rounded-[28px] p-4 sm:p-6 md:p-8 shadow-sm border border-[#E8EBE8]">
              <button
                type="button"
                onClick={() => setIsMandatoryOpen((prev) => !prev)}
                aria-expanded={isMandatoryOpen}
                className="w-full flex items-center justify-between gap-2.5 text-left lg:cursor-default focus:outline-none"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-[#EEF3ED] text-[#8BBA82] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-extrabold text-[16px] sm:text-[20px] md:text-[22px] text-[#61403A] leading-tight">
                      Для кого техосмотр обязателен
                    </h3>
                    <p className="lg:hidden text-[11.5px] text-[#8BBA82] font-bold mt-0.5">
                      {isMandatoryOpen ? "Скрыть список категорий" : "Нажмите, чтобы посмотреть (8 категорий)"}
                    </p>
                  </div>
                </div>
                <div className={`lg:hidden w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-transform duration-300 ${isMandatoryOpen ? 'rotate-180 bg-[#8BBA82] border-[#8BBA82] text-white' : 'border-[#E8EBE8] text-[#8BBA82]'}`}>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                </div>
              </button>

              <div className={`${isMandatoryOpen ? 'block mt-4 pt-4 border-t border-[#E8EBE8]/70' : 'hidden'} lg:block lg:mt-5`}>
                <ul className="space-y-2.5 text-[#151C2B]/90 font-medium text-[13px] sm:text-[14px] leading-snug">
                  {mandatoryList.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#EEF3ED] text-[#8BBA82] flex items-center justify-center shrink-0 mt-0.5 font-bold text-xs">✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="bg-[#61403A] rounded-[22px] sm:rounded-[28px] p-4 sm:p-6 md:p-8 shadow-xl text-white space-y-3">
              <h3 className="font-extrabold text-[18px] sm:text-[22px] text-white mb-1">Камеры, ДПС и штрафы</h3>

              <div className="bg-white/10 p-3.5 sm:p-4 rounded-2xl border border-white/15">
                <div className="text-[10.5px] sm:text-[11px] uppercase font-extrabold text-[#8BBA82] mb-1">Проверка инспектором и камерами (ч. 5 ст. 4.1 КоАП РФ)</div>
                <p className="text-[13px] sm:text-[14px] text-white/95 leading-snug">
                  Наличие ТО проверяет инспектор ГИБДД при остановке, также нарушение фиксируют камеры. Дважды оштрафовать за одно и то же нарушение нельзя (например, если две камеры сработали одновременно). Но если в тот же день на этом же месте либо в другом вас остановили или зафиксировали снова без ТО — <strong>второй штраф будет правомерным</strong>.
                </p>
              </div>

              <div className="bg-white/10 p-3.5 sm:p-4 rounded-2xl border border-white/15">
                <div className="text-[10.5px] sm:text-[11px] uppercase font-extrabold text-[#8BBA82] mb-1">Водитель ТС (личные поездки) • Штраф 2 000 ₽</div>
                <p className="text-[13px] sm:text-[14px] text-white/95 leading-snug">
                  Для личного авто ТО не требуется — контроль за водителем и ДПС. <strong>При наличии действующей диагностической карты проверка техсостояния на дороге не проводится (исключение — неисправности, при которых запрещается эксплуатация ТС).</strong> Если ТО обязателен и отсутствует — штраф водителю ТС <strong>2 000 ₽</strong> (ст. 12.5 КоАП).
                </p>
              </div>

              <div className="bg-white/10 p-3.5 sm:p-4 rounded-2xl border border-white/15">
                <div className="text-[10.5px] sm:text-[11px] uppercase font-extrabold text-[#8BBA82] mb-1">Должностные лица, ИП и юрлица (ч. 1 ст. 12.31 КоАП РФ)</div>
                <p className="text-[13px] sm:text-[14px] text-white/95 leading-snug">
                  За выпуск авто на линию без пройденного ТО: штраф для должностного лица (механик, директор) — <strong>500 ₽</strong>; для юридического лица и <strong>ИП</strong> — <strong>50 000 ₽</strong>.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Вкладка 2: Госномера и ГОСТ */}
        {lawTab === 'plates' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            <div className="bg-white rounded-[22px] sm:rounded-[28px] p-4 sm:p-6 md:p-8 shadow-sm border border-[#E8EBE8] space-y-3.5">
              <div className="inline-flex px-3 py-1 rounded-full bg-[#EEF3ED] text-[#8BBA82] text-xs font-extrabold">ГОСТ Р 50577-2018</div>
              <h3 className="font-extrabold text-[18px] sm:text-[22px] text-[#61403A]">Требования к знакам и срок службы</h3>
              <p className="text-[#657080] font-medium text-[13.5px] sm:text-[14.5px] leading-relaxed">
                Цифры и буквы на лицевой стороне регистрационного знака должны быть читаемыми и выпуклыми, а сам знак — со световозвращающим покрытием.
              </p>
              <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F8F9F7] border border-[#E8EBE8]">
                <div className="font-extrabold text-[#61403A] text-sm sm:text-base mb-1">Гарантийный срок службы знаков</div>
                <p className="text-[#657080] text-[13px] sm:text-[14px]">
                  Со дня изготовления составляет <strong>2 или 3 года</strong> в зависимости от условий эксплуатации (согласно ГОСТ 9.407 и ГОСТ 9.104). При появлении потёртостей лучше сразу сделать дубликат за 1–2 минуты.
                </p>
              </div>
            </div>

            <div className="bg-[#61403A] rounded-[22px] sm:rounded-[28px] p-4 sm:p-6 md:p-8 shadow-xl text-white space-y-3.5">
              <div className="inline-flex px-3 py-1 rounded-full bg-white/10 text-[#8BBA82] text-xs font-extrabold">ст. 12.2 КоАП РФ</div>
              <h3 className="font-extrabold text-[18px] sm:text-[22px] text-white">Штрафы за стёртые и нечитаемые знаки</h3>

              <div className="bg-white/10 p-3.5 sm:p-4 rounded-2xl border border-white/15">
                <div className="text-[11px] sm:text-xs font-extrabold uppercase text-[#8BBA82] mb-1">Ч. 1 ст. 12.2 КоАП РФ • Штраф водителю ТС 500 ₽</div>
                <p className="text-[13px] sm:text-[14px] text-white/95 leading-snug">
                  Если номер просто плохо читается (краска сошла естественным путём, после ДТП или трения о сугроб), но все символы остаются однозначно узнаваемыми — предупреждение или штраф водителю ТС <strong>500 ₽</strong>.
                </p>
              </div>

              <div className="bg-white/10 p-3.5 sm:p-4 rounded-2xl border border-red-400/40">
                <div className="text-[11px] sm:text-xs font-extrabold uppercase text-red-300 mb-1">Ч. 2 ст. 12.2 КоАП РФ • Штраф водителю ТС 5 000 ₽ или лишение прав</div>
                <p className="text-[13px] sm:text-[14px] text-white/95 leading-snug">
                  Если из-за потёртости символ визуально начинает напоминать другой знак (например, <strong>«О»</strong> стёрлась и похожа на <strong>«С»</strong>, или <strong>«Х»</strong> — на <strong>«У»</strong>) — штраф водителю ТС <strong>5 000 ₽</strong> или лишение прав на <strong>1–3 месяца</strong>.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Вкладка 3: Переоборудование ТС */}
        {lawTab === 'tuning' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
            <div className="bg-white rounded-[22px] sm:rounded-[28px] p-4 sm:p-6 md:p-8 shadow-sm border border-[#E8EBE8]">
              <button
                type="button"
                onClick={() => setIsTuningOpen((prev) => !prev)}
                aria-expanded={isTuningOpen}
                className="w-full flex items-center justify-between gap-2.5 text-left lg:cursor-default focus:outline-none"
              >
                <div className="flex-1 min-w-0">
                  <div className="inline-flex px-3 py-1 rounded-full bg-[#EEF3ED] text-[#5B8E52] text-[11px] sm:text-xs font-extrabold mb-2">
                    Примеры конструктивных изменений
                  </div>
                  <h3 className="font-extrabold text-[17px] sm:text-[20px] md:text-[22px] text-[#61403A] leading-tight">
                    Что нужно регистрировать в ГИБДД
                  </h3>
                  <p className="lg:hidden text-[11.5px] text-[#5B8E52] font-bold mt-1">
                    {isTuningOpen ? "Скрыть список примеров" : `Нажмите, чтобы посмотреть (${tuningExamples.length} примеров)`}
                  </p>
                </div>

                <div
                  className={`lg:hidden w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-transform duration-300 ${
                    isTuningOpen
                      ? 'rotate-180 bg-[#8BBA82] border-[#8BBA82] text-white'
                      : 'border-[#E8EBE8] text-[#8BBA82] bg-[#F8F9F7]'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </button>

              <div className={`${isTuningOpen ? 'block mt-4 pt-4 border-t border-[#E8EBE8]/70' : 'hidden'} lg:block lg:mt-4`}>
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {tuningExamples.map((tag, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-[#F8F9F7] border border-[#E8EBE8] text-[#151C2B] font-semibold text-[11.5px] sm:text-[12.5px] leading-snug"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-[#61403A] rounded-[22px] sm:rounded-[28px] p-4 sm:p-6 md:p-8 shadow-xl text-white space-y-3.5">
              <h3 className="font-extrabold text-[18px] sm:text-[22px] text-white">Ответственность и порядок устранения</h3>

              <div className="bg-white/10 p-3.5 sm:p-4 rounded-2xl border border-red-400/40">
                <div className="text-[11px] sm:text-xs font-extrabold uppercase text-red-300 mb-1">
                  1. Предписание • до 10 дней (ч. 1 ст. 12.5 КоАП)
                </div>
                <p className="text-[13px] sm:text-[14px] text-white/95 leading-snug">
                  За незарегистрированные в ПТС/СТС изменения — штраф водителю ТС <strong>500 ₽</strong> и <strong>до 10 дней</strong> на демонтаж или официальное оформление через экспертизу и ГАИ.
                </p>
              </div>

              <div className="bg-white/10 p-3.5 sm:p-4 rounded-2xl border border-red-400/40">
                <div className="text-[11px] sm:text-xs font-extrabold uppercase text-red-300 mb-1">
                  2. Прекращение регистрации и лишение прав (ст. 12.1 КоАП)
                </div>
                <p className="text-[13px] sm:text-[14px] text-white/95 leading-snug">
                  Если проигнорировать предписание, ГАИ <strong>прекращает регистрацию авто</strong>. За езду на таком авто: первый раз — штраф водителю ТС <strong>500–800 ₽</strong>, повторно — штраф водителю ТС <strong>5 000 ₽</strong> или лишение прав на срок <strong>до 3 месяцев</strong>.
                </p>
              </div>
            </div>
          </div>
        )}
      </motion.section>

      {/* ИНТЕРАКТИВНАЯ ГАЛЕРЕЯ */}
      <motion.section initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-80px" }} variants={fadeInUp} className="py-10 md:py-16 overflow-hidden relative z-10 border-t border-[#E8EBE8]/50">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 mb-6 md:mb-10 text-center">
          <h2 className="text-[26px] sm:text-[32px] md:text-[42px] font-extrabold text-[#61403A] tracking-tight">
            Наша <span className={`${playfair.className} font-semibold text-[#61403A]`}>галерея</span>
          </h2>
        </div>

        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative w-full max-w-[1280px] mx-auto h-[310px] sm:h-[390px] md:h-[450px] flex items-center justify-center touch-pan-y"
        >
          <button type="button" onClick={handlePrev} aria-label="Предыдущее фото" className="absolute left-1 sm:left-4 lg:left-[calc(50%-340px)] top-1/2 -translate-y-1/2 z-[100] text-[#61403A] drop-shadow-[0_2px_6px_rgba(255,255,255,0.9)] hover:scale-110 transition-transform duration-200 cursor-pointer p-2 md:p-3 focus:outline-none">
            <svg className="w-8 h-8 sm:w-10 sm:h-10 md:w-11 md:h-11" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" /></svg>
          </button>

          <button type="button" onClick={handleNext} aria-label="Следующее фото" className="absolute right-1 sm:right-4 lg:right-[calc(50%-340px)] top-1/2 -translate-y-1/2 z-[100] text-[#61403A] drop-shadow-[0_2px_6px_rgba(255,255,255,0.9)] hover:scale-110 transition-transform duration-200 cursor-pointer p-2 md:p-3 focus:outline-none">
            <svg className="w-8 h-8 sm:w-10 sm:h-10 md:w-11 md:h-11" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" /></svg>
          </button>

          <div className="relative w-full max-w-4xl h-full flex items-center justify-center pointer-events-none">
            {galleryPhotos.map((item, index) => {
              const isCurrent = index === currentPhotoIndex;
              const isPrev = index === (currentPhotoIndex - 1 + galleryPhotos.length) % galleryPhotos.length;
              const isNext = index === (currentPhotoIndex + 1) % galleryPhotos.length;

              let positionClasses = "opacity-0 scale-75 z-0";
              if (isCurrent) positionClasses = "translate-x-0 scale-100 z-30 opacity-100 blur-none shadow-2xl pointer-events-auto cursor-default";
              else if (isPrev) positionClasses = "-translate-x-[35%] sm:-translate-x-[40%] md:-translate-x-[55%] scale-[0.85] z-20 opacity-60 blur-[4px] cursor-pointer hover:opacity-100 pointer-events-auto";
              else if (isNext) positionClasses = "translate-x-[35%] sm:translate-x-[40%] md:translate-x-[55%] scale-[0.85] z-20 opacity-60 blur-[4px] cursor-pointer hover:opacity-100 pointer-events-auto";

              return (
                <div
                  key={index}
                  onClick={() => { if (isPrev) handlePrev(); if (isNext) handleNext(); }}
                  className={`absolute w-[84%] sm:w-[70%] md:w-[540px] h-[94%] rounded-2xl sm:rounded-3xl border border-gray-200 flex items-center justify-center transition-all duration-700 ease-out overflow-hidden ${positionClasses}`}
                >
                  <Image
                    src={item.src}
                    alt={item.title}
                    fill
                    sizes="(max-width: 768px) 85vw, 540px"
                    className="object-cover"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </motion.section>

      {/* ФОРМА БРОНИРОВАНИЯ + ЖИВОЙ ЭЛЕКТРОННЫЙ ТАЛОН */}
      <section className="relative z-10 pt-6 md:pt-10 pb-12 md:pb-20 overflow-hidden">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-80px" }}
            variants={zoomIn}
            id="booking"
            className="scroll-mt-24 md:scroll-mt-28 bg-[#61403A] p-4 sm:p-7 md:p-10 lg:p-11 rounded-[24px] sm:rounded-[36px] text-white shadow-2xl relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-80 h-80 bg-white/5 rounded-full blur-3xl -mr-28 -mt-28 pointer-events-none"></div>
            <div className="absolute bottom-0 left-0 w-80 h-80 bg-[#8BBA82]/10 rounded-full blur-3xl -ml-28 -mb-28 pointer-events-none"></div>

            <div className="relative z-10">
              <div className="mb-6 sm:mb-8">
                <h2 className="text-[23px] sm:text-3xl md:text-[34px] font-extrabold mb-1.5 leading-tight">Бронирование времени</h2>
                <p className="text-[#8BBA82] font-medium opacity-95 text-[13.5px] sm:text-[15px] leading-relaxed">
                  Укажите госномер автомобиля и выберите удобное время — ваш электронный талон сформируется автоматически.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-7 lg:gap-8 items-start">
                {/* ЛЕВЫЙ СТОЛБИК НА ДЕСКТОПЕ */}
                <div className="contents lg:block lg:space-y-5 lg:bg-white/5 lg:p-7 lg:rounded-[24px] lg:border lg:border-white/10">
                  <div className="order-1 space-y-4 bg-white/5 lg:bg-transparent p-4 sm:p-5 lg:p-0 rounded-[18px] lg:rounded-none border border-white/10 lg:border-none">
                    <div>
                      <label className="block text-[10px] md:text-xs font-bold uppercase tracking-wider text-white/60 mb-1.5 pl-1">
                        Номер машины
                      </label>
                      <input
                        required
                        type="text"
                        name="carNumber"
                        autoComplete="off"
                        autoCapitalize="characters"
                        maxLength={12}
                        value={formData.carNumber}
                        onChange={handleChange}
                        className="w-full p-3.5 sm:p-4 bg-white/10 border border-white/20 rounded-[14px] sm:rounded-[18px] text-white placeholder-white/30 focus:outline-none focus:border-[#8BBA82] focus:bg-white/20 uppercase text-[16px] transition-all"
                        placeholder="А 123 АА 161"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] md:text-xs font-bold uppercase tracking-wider text-white/60 mb-1.5 pl-1">
                        Телефон для связи <span className="normal-case font-medium text-white/45">(необязательно)</span>
                      </label>
                      <input
                        type="tel"
                        inputMode="tel"
                        name="phone"
                        maxLength={20}
                        value={formData.phone}
                        onChange={handleChange}
                        className="w-full p-3.5 sm:p-4 bg-white/10 border border-white/20 rounded-[14px] sm:rounded-[18px] text-white placeholder-white/30 focus:outline-none focus:border-[#8BBA82] focus:bg-white/20 text-[16px] transition-all"
                        placeholder="+7 (___) ___-__-__"
                      />
                    </div>
                  </div>

                  {/* Живой электронный талончик */}
                  <div className="order-3 relative overflow-hidden bg-white/10 backdrop-blur-xl border border-white/25 rounded-[18px] sm:rounded-[20px] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5">
                    <div className="flex flex-col gap-2 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#8BBA82] animate-pulse shrink-0"></span>
                        <span className="text-[10px] font-extrabold uppercase tracking-widest text-white/75">
                          {status.type === 'success' ? 'Талон подтверждён' : 'Электронный талон на линию'}
                        </span>
                      </div>

                      <div className="inline-flex items-stretch bg-white text-[#151C2B] rounded-lg border-2 border-[#151C2B] overflow-hidden shadow-md w-fit max-w-full">
                        <div className={`px-3 py-1.5 font-black tracking-wider text-[15px] sm:text-base flex items-center whitespace-nowrap ${ticketPlate.isPlaceholder ? 'opacity-40' : ''}`}>
                          {ticketPlate.main}
                        </div>
                        <div className="border-l-2 border-[#151C2B] px-2.5 py-1 flex flex-col items-center justify-center bg-white leading-none shrink-0">
                          <span className={`font-black text-xs sm:text-sm ${ticketPlate.isPlaceholder ? 'opacity-40' : ''}`}>
                            {ticketPlate.region}
                          </span>
                          <span className="text-[8px] font-extrabold tracking-tighter flex items-center gap-0.5 mt-0.5">
                            RUS
                            <span className="inline-block w-2.5 h-1.5 border border-black/20 overflow-hidden">
                              <span className="block h-1/3 bg-white"></span>
                              <span className="block h-1/3 bg-[#0039A6]"></span>
                              <span className="block h-1/3 bg-[#D52B1E]"></span>
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 sm:border-l border-white/15 sm:pl-4 flex flex-row sm:flex-col justify-between gap-2.5 text-xs">
                      <div>
                        <div className="text-white/50 text-[10px] uppercase font-bold">Дата и время</div>
                        <div className="font-extrabold text-white text-[13px] mt-0.5">
                          {formData.date
                            ? `${formData.date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}${formData.time ? ` • ${formData.time}` : ''}`
                            : 'Не выбрано'}
                        </div>
                      </div>
                      <div className="text-right sm:text-left">
                        <div className="text-white/50 text-[10px] uppercase font-bold">Пост ТО</div>
                        <div className="font-bold text-[#8BBA82] text-[13px] mt-0.5">Доватора, зд. 271</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ПРАВЫЙ СТОЛБИК НА ДЕСКТОПЕ */}
                <div className="contents lg:flex lg:flex-col lg:justify-between lg:space-y-5 lg:bg-white/5 lg:p-7 lg:rounded-[24px] lg:border lg:border-white/10 lg:h-full">
                  <div className="order-2 space-y-4 bg-white/5 lg:bg-transparent p-4 sm:p-5 lg:p-0 rounded-[18px] lg:rounded-none border border-white/10 lg:border-none">
                    <div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 pl-1">
                        <label className="block text-[10px] md:text-xs font-bold uppercase tracking-wider text-white/60">
                          Выберите день визита
                        </label>

                        <div className="grid grid-cols-3 sm:flex items-center gap-1.5">
                          {quickDates.map((qd) => {
                            const active = qd.date ? isSameDay(formData.date, qd.date) : false;
                            return (
                              <button
                                key={qd.label}
                                type="button"
                                onClick={() => {
                                  const target = new Date();
                                  target.setDate(target.getDate() + qd.offset);
                                  handleSelectDate(target);
                                }}
                                className={`px-2 py-2 sm:px-2.5 sm:py-1 rounded-xl sm:rounded-full text-[11.5px] sm:text-[11px] font-bold transition-all cursor-pointer text-center ${
                                  active
                                    ? 'bg-[#8BBA82] text-white shadow-sm'
                                    : 'bg-white/10 text-white/85 hover:bg-white/20'
                                }`}
                              >
                                {qd.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {today ? (
                        <DatePicker
                          selected={formData.date}
                          onChange={handleSelectDate}
                          locale="ru"
                          dateFormat="dd MMMM yyyy"
                          minDate={today}
                          popperPlacement="bottom-start"
                          onFocus={(e) => e.target.blur()}
                          placeholderText="Или выберите дату в календаре"
                          className="w-full p-3.5 sm:p-4 bg-white/10 border border-white/20 rounded-[14px] sm:rounded-[18px] text-white placeholder-white/50 focus:outline-none focus:border-[#8BBA82] focus:bg-white/20 text-[15px] sm:text-[16px] font-bold cursor-pointer transition-all"
                          wrapperClassName="w-full"
                        />
                      ) : (
                        <div className="w-full p-3.5 sm:p-4 bg-white/10 border border-white/20 rounded-[14px] sm:rounded-[18px] text-white/50 text-[15px] sm:text-[16px] font-bold">
                          Или выберите дату в календаре
                        </div>
                      )}
                    </div>

                    {formData.date ? (
                      <div className="relative z-20 pt-1">
                        <div className="flex items-center justify-between gap-2 mb-2.5 pl-1">
                          <label className="block text-[10px] md:text-xs font-bold uppercase tracking-wider text-white/60">
                            {isLoadingSlots ? 'Обновление расписания...' : 'Доступные слоты'}
                          </label>
                          {bookedSlots.length > 0 && (
                            <span className="text-[11px] text-white/50">Серые слоты заняты</span>
                          )}
                        </div>

                        {availableSlots.length === 0 ? (
                          <div className="p-4 rounded-xl bg-white/10 border border-white/15 text-xs sm:text-sm text-white/80 text-center">
                            На сегодня свободных слотов уже нет. Пожалуйста, выберите другой день.
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-52 overflow-y-auto pr-1 custom-scrollbar relative z-20">
                            {availableSlots.map(({ time, isBooked }) => {
                              const isSelected = formData.time === time;
                              return (
                                <button
                                  key={time}
                                  type="button"
                                  disabled={isBooked}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (status.type === 'error') {
                                      setStatus({ type: 'idle', text: '' });
                                    }
                                    trackUserAction("booking_time_selected", { time });
                                    setFormData((prev) => ({ ...prev, time }));
                                  }}
                                  title={isBooked ? "Это время уже занято" : `Выбрать ${time}`}
                                  className={`py-2.5 px-1 text-[13.5px] sm:text-sm font-bold rounded-xl border transition-all whitespace-nowrap select-none ${
                                    isBooked
                                      ? 'bg-white/5 border-white/10 text-white/30 line-through cursor-not-allowed'
                                      : isSelected
                                      ? 'bg-[#8BBA82] border-[#8BBA82] text-white shadow-lg scale-[1.03] cursor-pointer'
                                      : 'bg-white/5 border-white/20 text-white hover:border-[#8BBA82] hover:bg-white/15 cursor-pointer'
                                  }`}
                                >
                                  {time}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 rounded-[14px] sm:rounded-[18px] bg-white/5 border border-dashed border-white/20 text-white/65 text-xs sm:text-sm text-center leading-relaxed">
                        Нажмите «Сегодня», «Завтра» или выберите дату в календаре, чтобы увидеть свободные окна
                      </div>
                    )}
                  </div>

                  {/* Согласие и кнопка отправки */}
                  <div className="order-4 pt-1 space-y-3.5 bg-white/5 lg:bg-transparent p-4 sm:p-5 lg:p-0 rounded-[18px] lg:rounded-none border border-white/10 lg:border-none">
                    <input
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                      className="hidden"
                      aria-hidden="true"
                    />

                    <label className="flex items-start gap-3 cursor-pointer select-none text-left">
                      <input
                        type="checkbox"
                        checked={consentAccepted}
                        onChange={(e) => {
                          if (status.type === 'error') {
                            setStatus({ type: 'idle', text: '' });
                          }
                          setConsentAccepted(e.target.checked);
                        }}
                        className="mt-0.5 w-5 h-5 sm:w-4 sm:h-4 rounded border-white/30 accent-[#8BBA82] shrink-0 cursor-pointer"
                      />
                      <span className="text-xs text-white/75 leading-snug">
                        Я даю согласие ООО «ТЕХПЛЮС» на обработку персональных данных (телефон, госномер авто) для записи на техосмотр в соответствии с{" "}
                        <a
                          href="/privacy"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline text-[#8BBA82] hover:text-white transition-colors"
                        >
                          Политикой конфиденциальности
                        </a>.
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={!formData.time || !consentAccepted || isSubmitting}
                      className={`w-full font-bold py-3.5 sm:py-4 rounded-[14px] sm:rounded-[18px] transition-all shadow-lg text-[15px] sm:text-[16px] ${
                        formData.time && consentAccepted && !isSubmitting
                          ? 'bg-[#8BBA82] hover:bg-[#77a66f] text-white shadow-[#8BBA82]/30 hover:-translate-y-0.5 cursor-pointer'
                          : 'bg-white/10 text-white/40 cursor-not-allowed shadow-none'
                      }`}
                    >
                      {isSubmitting
                        ? 'Отправляем заявку...'
                        : !formData.time
                        ? 'Выберите дату и время'
                        : !consentAccepted
                        ? 'Подтвердите согласие выше'
                        : `Забронировать на ${formData.time}`}
                    </button>

                    {status.text && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`p-3.5 rounded-[14px] border mt-3 ${
                          status.type === 'success'
                            ? 'bg-[#8BBA82]/20 border-[#8BBA82]/50 text-[#8BBA82]'
                            : status.type === 'loading'
                            ? 'bg-white/10 border-white/20 text-white'
                            : 'bg-red-500/20 border-red-500/50 text-red-200'
                        } text-center text-xs sm:text-sm font-medium`}
                      >
                        {status.text}
                      </motion.div>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      </section>

      {/* FAQ */}
      <motion.section initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-50px" }} variants={fadeInUp} id="faq" className="scroll-mt-24 md:scroll-mt-28 py-10 md:py-16 relative z-10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10">
          <div className="grid lg:grid-cols-[35fr_65fr] gap-8 md:gap-12 items-start">
            <div className="lg:sticky lg:top-28 space-y-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#EEF3ED] text-[#8BBA82] text-xs font-extrabold uppercase tracking-wider">
                Помощь и ответы
              </div>
              <h2 className="text-[30px] sm:text-[40px] md:text-[46px] font-bold text-[#61403A] tracking-tight leading-[1.05]">
                Часто задаваемые <br />
                <span className={playfair.className}>вопросы</span>
              </h2>
              <p className="text-[#657080] font-medium text-[14px] sm:text-[15px] leading-relaxed max-w-sm">
                Мы собрали ответы на самые популярные вопросы о прохождении техосмотра, документах и оплате.
              </p>
            </div>

            <div className="space-y-3">
              {faqs.map((faq, index) => {
                const isOpen = openFaq === index;
                return (
                  <motion.div
                    key={index}
                    initial={false}
                    animate={{ backgroundColor: isOpen ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 255, 255, 0.6)' }}
                    className="backdrop-blur-xl border border-[#E8EBE8] rounded-[18px] sm:rounded-[22px] overflow-hidden shadow-sm hover:border-[#8BBA82]/40 transition-all duration-300"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!isOpen) trackUserAction("open_faq", { index });
                        setOpenFaq(isOpen ? null : index);
                      }}
                      className="w-full px-4 py-4 sm:px-6 sm:py-5 text-left flex justify-between items-center gap-3 focus:outline-none cursor-pointer"
                    >
                      <span className="font-extrabold text-[#151C2B] text-[15px] sm:text-[16.5px] md:text-[18px] leading-snug pr-2">{faq.q}</span>
                      <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center flex-shrink-0 transition-all duration-300 ${isOpen ? 'rotate-180 bg-[#8BBA82] border-[#8BBA82] text-white shadow-md' : 'border-[#E8EBE8] text-[#8BBA82] bg-white'}`}>
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                      </div>
                    </button>
                    <motion.div
                      initial={false}
                      animate={{ height: isOpen ? 'auto' : 0, opacity: isOpen ? 1 : 0 }}
                      transition={{ duration: 0.3, ease: "easeInOut" }}
                      className="overflow-hidden px-4 sm:px-6"
                    >
                      <p className="text-[#657080] font-medium leading-relaxed text-[14px] sm:text-[15px] pb-4 sm:pb-5">{faq.a}</p>
                    </motion.div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </motion.section>

      {/* КОНТАКТЫ */}
      <motion.section initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-50px" }} variants={fadeInUp} id="contacts" className="scroll-mt-24 md:scroll-mt-28 py-10 md:py-16 max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10 relative z-10 overflow-hidden">
        <div className="bg-gradient-to-br from-[#9DC895] to-[#8BBA82] rounded-[24px] sm:rounded-[34px] md:rounded-[40px] p-4 sm:p-6 md:p-10 shadow-2xl border border-[#8BBA82]/30 relative overflow-hidden">
          <div className="absolute top-[-50%] right-[-10%] w-[360px] h-[360px] bg-white/20 rounded-full blur-[80px] pointer-events-none"></div>

          <div className="grid lg:grid-cols-3 gap-5 sm:gap-7 md:gap-10 relative z-10">
            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={fadeInLeft} className="lg:col-span-1 flex flex-col justify-between space-y-6 bg-white/95 backdrop-blur-2xl p-5 sm:p-7 md:p-8 rounded-[22px] sm:rounded-[28px] border border-white/60 shadow-lg">
              <div>
                <h2 className="text-[24px] sm:text-[28px] font-extrabold text-[#61403A] mb-5 tracking-tight">Ждем вас</h2>
                <div className="space-y-4 sm:space-y-5 text-[#657080]">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#8BBA82] mb-1">Адрес СТО</div>
                    <div className="font-bold text-[#151C2B] leading-snug text-[14.5px] sm:text-[15.5px]">344090, Ростовская обл.,<br />г. Ростов-на-Дону,<br />ул. Доватора, зд. 271, стр. 1</div>
                    <p className="text-xs sm:text-[13px] text-[#657080] mt-1.5 leading-relaxed">
                      Советский район, ориентир — 175 метров от МРЭО ГИБДД на Доватора. Удобный заезд для легковых авто, Газелей (N1) и мотоциклов.
                    </p>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#8BBA82] mb-1">Часы работы</div>
                    <div className="font-bold text-[#151C2B] text-[14.5px] sm:text-[15.5px] leading-snug">Пн - Сб • 8:00 - 18:00<br />Вс • 9:00 - 17:00</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#8BBA82] mb-1">Связь</div>
                    <a
                      href="tel:+79882556547"
                      onClick={() => trackUserAction("click_phone", { location: "contacts" })}
                      className="font-black text-[20px] sm:text-[23px] text-[#61403A] block hover:text-[#8BBA82] transition-colors mb-1 whitespace-nowrap"
                    >
                      +7 (988) 255-65-47
                    </a>
                    <a href="mailto:tekhplus@yandex.ru" className="font-bold text-[#657080] hover:text-[#8BBA82] transition-colors text-[14.5px] sm:text-[15.5px]">tekhplus@yandex.ru</a>
                  </div>
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-[#E8EBE8]">
                <a
                  href="https://yandex.ru/maps/?rtext=~Ростов-на-Дону,+улица+Доватора,+271с1&rtt=auto"
                  onClick={() => trackUserAction("click_route")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2.5 bg-[#8BBA82] hover:bg-[#77a66f] text-white font-extrabold py-3.5 px-5 rounded-full transition-all w-full text-[14.5px] sm:text-[15px] group shadow-md"
                >
                  <svg className="w-5 h-5 group-hover:animate-bounce" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" /></svg>
                  Построить маршрут
                </a>
              </div>
            </motion.div>

            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={fadeInRight} className="lg:col-span-2 h-[300px] sm:h-[380px] md:h-auto min-h-[300px] sm:min-h-[420px] bg-white rounded-[22px] sm:rounded-[28px] overflow-hidden relative shadow-lg border border-white/60">
              <iframe src="https://yandex.ru/map-widget/v1/?um=constructor%3A009b3fe9901a3701834297769ac0653821d629ea2a870450b2fdf9bd86a0c8be&source=constructor" title="Карта проезда к пункту техосмотра ТЕХПЛЮС" className="absolute inset-0 w-full h-full z-10 border-0" allowFullScreen={true}></iframe>
            </motion.div>
          </div>
        </div>
      </motion.section>

      {/* ФУТЕР */}
      <motion.footer initial="hidden" whileInView="visible" viewport={{ once: true }} variants={fadeInUp} className="bg-white border-t border-[#E8EBE8] text-[#657080] py-7 sm:py-9 text-[13px] sm:text-[13.5px] relative z-10 font-medium">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 md:px-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-5">
          <div className="space-y-1">
            <p className="text-[#151C2B] font-extrabold text-[14px]">ООО &quot;ТЕХПЛЮС&quot; • ИНН 6168125681 • ОГРН 1256100025697</p>
            <p>Адрес: 344090, Ростовская обл., г. Ростов-на-Дону, ул. Доватора, зд. 271, стр. 1</p>
          </div>
          <div className="md:text-right space-y-2 border-t border-[#E8EBE8] w-full md:w-auto pt-4 md:border-none md:pt-0">
            <p>© Copyright 2026 • <a href="https://tehosmotr-dovatora.ru" className="hover:text-[#8BBA82] transition-colors underline decoration-[#E8EBE8] underline-offset-4 break-words">tehosmotr-dovatora.ru</a></p>
            <p className="flex flex-wrap md:justify-end gap-x-4 gap-y-2 pt-1">
              <a href="/dublikaty-gosnomerov" className="hover:text-[#8BBA82] transition-colors underline decoration-[#E8EBE8] underline-offset-4">Дубликаты госномеров</a>
              <a href="/osago" className="hover:text-[#8BBA82] transition-colors underline decoration-[#E8EBE8] underline-offset-4">ОСАГО</a>
              <a href="/pereoborudovanie" className="hover:text-[#8BBA82] transition-colors underline decoration-[#E8EBE8] underline-offset-4">Переоборудование ТС</a>
              <a href="/privacy" className="hover:text-[#8BBA82] transition-colors underline decoration-[#E8EBE8] underline-offset-4">Политика конфиденциальности</a>
            </p>
          </div>
        </div>
      </motion.footer>

      <style dangerouslySetInnerHTML={{
        __html: `
        html { scroll-behavior: smooth; }
        .hide-scrollbar::-webkit-scrollbar { display: none; }
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: rgba(255,255,255,0.05); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.3); border-radius: 10px; }

        .react-datepicker {
          font-family: inherit !important;
          background-color: #61403A !important;
          border: 1px solid rgba(255,255,255,0.2) !important;
          border-radius: 16px !important;
          color: white !important;
          padding: 10px;
          box-shadow: 0 20px 50px rgba(0,0,0,0.4);
          max-width: calc(100vw - 2rem);
        }
        .react-datepicker-popper[data-placement^="bottom"] .react-datepicker__triangle::before,
        .react-datepicker-popper[data-placement^="bottom"] .react-datepicker__triangle::after {
          border-bottom-color: #61403A !important;
        }
        .react-datepicker__header { background-color: transparent !important; border-bottom: 1px solid rgba(255,255,255,0.1) !important; }
        .react-datepicker__current-month, .react-datepicker__day-name { color: white !important; }
        .react-datepicker__day { color: rgba(255,255,255,0.8) !important; border-radius: 8px !important; }
        .react-datepicker-popper { z-index: 9999 !important; }

        .react-datepicker__day--disabled,
        .react-datepicker__day--outside-month {
          color: rgba(255,255,255,0.3) !important;
          cursor: not-allowed !important;
          opacity: 0.5 !important;
        }
        .react-datepicker__day:hover:not(.react-datepicker__day--selected):not(.react-datepicker__day--disabled) {
          background-color: #8BBA82 !important;
          color: white !important;
          border-radius: 50% !important;
        }
        .react-datepicker__day--selected {
          background-color: #8BBA82 !important;
          color: white !important;
          border-radius: 50% !important;
          font-weight: bold;
        }
        .react-datepicker__day--keyboard-selected {
          background-color: transparent !important;
        }
      ` }} />

      {/* === МОДАЛЬНОЕ ОКНО «ПАМЯТКА ВОДИТЕЛЯ» === */}
      {activeDrawer && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onClick={() => setActiveDrawer(null)}
            className="fixed inset-0 bg-[#151C2B]/65 backdrop-blur-md transition-opacity cursor-pointer"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            className="relative z-10 w-full max-w-[640px] max-h-[90dvh] bg-[#F8F9F7] text-[#151C2B] rounded-[24px] sm:rounded-[32px] shadow-[0_30px_90px_rgba(0,0,0,0.35)] border border-white/80 flex flex-col overflow-hidden"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-[#8BBA82] via-[#61403A] to-[#8BBA82] shrink-0" />

            <div className="relative px-4 py-4 sm:px-7 sm:py-5 bg-[#61403A] text-white flex items-start justify-between gap-3 shrink-0 overflow-hidden">
              <div className="absolute -right-12 -top-12 w-40 h-40 rounded-full bg-[#8BBA82]/25 blur-2xl pointer-events-none" />

              <div className="relative z-10 flex items-start gap-3 flex-1 min-w-0">
                <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-white/10 border border-white/20 text-[#8BBA82] items-center justify-center shrink-0 backdrop-blur-md shadow-inner mt-0.5">
                  {activeDrawer === 'cameras' && (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                  )}
                  {activeDrawer === 'plates' && (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                  )}
                  {activeDrawer === 'tuning' && (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[#8BBA82] text-[10px] font-extrabold uppercase tracking-wider border border-white/10">
                    Памятка водителя • КоАП и ГОСТ
                  </span>
                  <h3 className="text-[16px] sm:text-xl font-extrabold text-white leading-snug mt-1">
                    {activeDrawer === 'cameras' && 'Камеры, ДПС и повторные штрафы'}
                    {activeDrawer === 'plates' && 'ГОСТ на госномера и штрафы'}
                    {activeDrawer === 'tuning' && 'Переоборудование и регистрация ТС'}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                aria-label="Закрыть окно"
                className="relative z-10 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-3 sm:space-y-4 text-[13px] sm:text-[14.5px] leading-relaxed custom-scrollbar overscroll-contain">
              {activeDrawer === 'cameras' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#EEF3ED] border border-[#E8EBE8]">
                    <button
                      type="button"
                      onClick={() => {
                        trackUserAction("modal_cameras_tab_fines");
                        setCameraModalTab('fines');
                      }}
                      className={`py-2 px-3 rounded-xl text-xs sm:text-[13px] font-extrabold transition-all cursor-pointer ${
                        cameraModalTab === 'fines'
                          ? 'bg-[#61403A] text-white shadow-sm'
                          : 'text-[#61403A]/75 hover:text-[#61403A]'
                      }`}
                    >
                      Камеры и штрафы
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        trackUserAction("modal_cameras_tab_regress");
                        setCameraModalTab('regress');
                      }}
                      className={`py-2 px-3 rounded-xl text-xs sm:text-[13px] font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        cameraModalTab === 'regress'
                          ? 'bg-[#61403A] text-white shadow-sm'
                          : 'text-[#61403A]/75 hover:text-[#61403A]'
                      }`}
                    >
                      <span>ДТП и регресс ОСАГО</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                    </button>
                  </div>

                  {cameraModalTab === 'fines' ? (
                    <>
                      <div className="p-3.5 sm:p-5 rounded-2xl bg-white border border-[#E8EBE8] shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                          <span className="font-extrabold text-[#61403A] text-[14.5px] sm:text-base">Проверка инспектором и камерами</span>
                          <span className="px-2.5 py-0.5 rounded-lg bg-[#EEF3ED] text-[#5B8E52] text-[11px] font-extrabold shrink-0">ч. 5 ст. 4.1 КоАП</span>
                        </div>
                        <p className="text-[#657080]">
                          Наличие техосмотра проверяет инспектор ГИБДД при остановке, также нарушение фиксируют дорожные камеры. Штрафовать дважды за одно и то же правонарушение незаконно (например, если две камеры одновременно зафиксировали отсутствие ТО). Но если в тот же день на этом же месте либо в другом вас остановили или зафиксировали снова без ТО — <strong>второй штраф будет правомерным</strong>.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="p-3.5 rounded-2xl bg-white border border-[#E8EBE8] shadow-sm">
                          <div className="text-[10.5px] font-extrabold uppercase text-[#5B8E52] mb-0.5">Должностные лица</div>
                          <div className="text-xl font-black text-[#61403A] mb-1">500 ₽</div>
                          <p className="text-xs text-[#657080] leading-snug">Механик или директор за выпуск авто без ТО (ч. 1 ст. 12.31 КоАП).</p>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-white border border-[#E8EBE8] shadow-sm">
                          <div className="text-[10.5px] font-extrabold uppercase text-[#5B8E52] mb-0.5">Водитель ТС (когда ТО нужен)</div>
                          <div className="text-xl font-black text-[#61403A] mb-1">2 000 ₽</div>
                          <p className="text-xs text-[#657080] leading-snug">При отсутствии диагностической карты (ст. 12.5 КоАП РФ).</p>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-[#61403A] text-white shadow-sm">
                          <div className="text-[10.5px] font-extrabold uppercase text-[#8BBA82] mb-0.5">Юрлица и ИП</div>
                          <div className="text-xl font-black text-white mb-1">50 000 ₽</div>
                          <p className="text-xs text-white/80 leading-snug">ИП несут ответственность наравне с юрлицами (ч. 1 ст. 12.31 КоАП).</p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-red-400/60 shadow-sm space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-extrabold text-[#61403A] text-[15px]">
                          ДТП без диагностической карты — регресс по ОСАГО
                        </span>
                        <span className="px-2.5 py-0.5 rounded-lg bg-red-50 text-red-600 text-[11px] font-extrabold">
                          ст. 14 ФЗ-40
                        </span>
                      </div>

                      <p className="text-[13px] sm:text-[14px] text-[#151C2B]/90 leading-relaxed">
                        Когда виновником аварии оказывается водитель машины без действующей диагностической карты (владелец такси, автобуса, грузового автомобиля, спецтранспорта и др., пропустивший обязательный по закону техосмотр), пострадавший всё равно получает выплату по ОСАГО.{" "}
                        <strong className="text-[#61403A]">
                          А страховая компания потребует вернуть выплаченные пострадавшему деньги (регресс).
                        </strong>
                      </p>

                      <div className="pt-2 border-t border-[#E8EBE8] space-y-1 text-[11.5px] text-[#657080] font-medium">
                        <div>• ФЗ от 25.04.2002 № 40-ФЗ «Об обязательном страховании гражданской ответственности владельцев транспортных средств», статья 14.</div>
                        <div>• Письмо Банка России № ИН 018-53/9 от 10.02.2022 о регрессе по ОСАГО (Центральный банк России).</div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {activeDrawer === 'plates' && (
                <>
                  <div className="p-3.5 sm:p-5 rounded-2xl bg-white border border-[#E8EBE8] shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                      <span className="font-extrabold text-[#61403A] text-[14.5px] sm:text-base">Требования ГОСТ и срок службы</span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#EEF3ED] text-[#8BBA82] text-[11px] font-extrabold shrink-0">ГОСТ Р 50577-2018</span>
                    </div>
                    <p className="text-[#657080]">
                      Цифры и буквы должны быть читаемыми и выпуклыми, а покрытие — световозвращающим. Гарантийный срок службы знаков составляет <strong>2 или 3 года</strong> в зависимости от условий эксплуатации (ГОСТ 9.407 и ГОСТ 9.104).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#E8EBE8] shadow-sm">
                      <div className="inline-block px-2.5 py-0.5 rounded-lg bg-[#EEF3ED] text-[#8BBA82] text-[11px] font-extrabold mb-1.5">
                        ч. 1 ст. 12.2 КоАП • 500 ₽
                      </div>
                      <div className="font-extrabold text-[#61403A] mb-1">Нечитаемый номер</div>
                      <p className="text-xs sm:text-sm text-[#657080] leading-snug">
                        Если краска сошла естественным путём, после ДТП или трения о сугроб, но все символы остаются узнаваемыми — предупреждение или штраф водителю ТС <strong>500 ₽</strong>.
                      </p>
                    </div>

                    <div className="p-3.5 sm:p-4 rounded-2xl bg-[#61403A] text-white shadow-sm border border-red-400/30">
                      <div className="inline-block px-2.5 py-0.5 rounded-lg bg-red-500/20 text-red-200 text-[11px] font-extrabold mb-1.5">
                        ч. 2 ст. 12.2 КоАП • 5 000 ₽ / Лишение
                      </div>
                      <div className="font-extrabold text-white mb-1">Видоизменённый знак</div>
                      <p className="text-xs sm:text-sm text-white/85 leading-snug">
                        Если потёртый символ напоминает другой (например, <strong>«О»</strong> стала как <strong>«С»</strong>, или <strong>«Х»</strong> как <strong>«У»</strong>) — штраф водителю ТС <strong>5 000 ₽</strong> или <strong>лишение прав на 1–3 месяца</strong>.
                      </p>
                    </div>
                  </div>
                </>
              )}

              {activeDrawer === 'tuning' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-white text-[#151C2B] shadow-sm border-2 border-red-400/70">
                      <div className="inline-block px-2.5 py-0.5 rounded-lg bg-red-50 text-red-600 text-[11px] font-extrabold mb-1.5">
                        1. Предписание • до 10 дней
                      </div>
                      <p className="text-xs sm:text-sm text-[#151C2B]/90 leading-snug">
                        За незарегистрированные в ПТС/СТС изменения — штраф водителю ТС <strong className="text-[#61403A]">500 ₽</strong> (ч. 1 ст. 12.5 КоАП) и <strong className="text-red-600">до 10 дней</strong> на демонтаж или официальное оформление через экспертизу и ГАИ.
                      </p>
                    </div>

                    <div className="p-3.5 sm:p-4 rounded-2xl bg-[#61403A] text-white shadow-sm border border-red-400/30">
                      <div className="inline-block px-2.5 py-0.5 rounded-lg bg-red-500/20 text-red-200 text-[11px] font-extrabold mb-1.5">
                        2. Прекращение регистрации
                      </div>
                      <p className="text-xs sm:text-sm text-white/85 leading-snug">
                        При игнорировании предписания ГАИ аннулирует учёт. Езда на таком авто (ст. 12.1 КоАП): штраф водителю ТС <strong>500–800 ₽</strong>, повторно — <strong>5 000 ₽</strong> или лишение прав <strong>до 3 мес.</strong>
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#E8EBE8] shadow-sm">
                    <div className="font-extrabold text-[#61403A] text-sm sm:text-base mb-2">
                      Что относится к конструктивным изменениям:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {tuningExamples.map((tag, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-xl bg-[#F8F9F7] border border-[#E8EBE8] text-[11.5px] font-semibold text-[#151C2B] leading-snug"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-white border-t border-[#E8EBE8] shrink-0 space-y-2.5">
              <p className="text-center text-[13px] sm:text-[14px] font-bold text-[#61403A] leading-snug">
                Ждём в любое удобное для вас время — или можете записаться заранее.
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
                <a
                  href="#booking"
                  onClick={() => {
                    setActiveDrawer(null);
                    trackUserAction("click_cta_booking", { location: "modal" });
                  }}
                  className="w-full sm:flex-1 bg-[#8BBA82] hover:bg-[#77a66f] text-white font-extrabold py-3 px-5 rounded-full text-center text-[14px] sm:text-[15px] transition-all shadow-md hover:-translate-y-0.5"
                >
                  Записаться на визит
                </a>
                <a
                  href="tel:+79882556547"
                  onClick={() => trackUserAction("click_phone", { location: "modal" })}
                  className="w-full sm:w-auto px-5 py-3 rounded-full bg-[#F8F9F7] hover:bg-[#EEF3ED] border border-[#E8EBE8] text-[#61403A] font-extrabold text-center text-[14px] sm:text-[15px] transition-colors whitespace-nowrap"
                >
                  +7 (988) 255-65-47
                </a>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </main>
  );
}