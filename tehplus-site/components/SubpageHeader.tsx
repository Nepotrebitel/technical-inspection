"use client";

import Link from "next/link";
import { trackUserAction } from "@/components/SiteAnalytics";

export function SubpageHeader() {
  return (
    <header className="sticky top-0 z-50 px-3 sm:px-6 md:px-12 pt-3 sm:pt-4">
      <div className="max-w-6xl mx-auto bg-white/90 backdrop-blur-xl border border-[#E8EBE8] shadow-sm rounded-2xl sm:rounded-full px-3.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2">
        {/* Логотип */}
        <Link
          href="/"
          className="text-lg sm:text-xl md:text-2xl font-black tracking-tight text-[#61403A] flex items-center gap-1.5 shrink-0"
        >
          ТЕХПЛЮС
          <span className="w-2 h-2 rounded-full bg-[#8BBA82] inline-block" />
        </Link>

        {/* Навигация на планшетах и ПК */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-bold text-[#657080]">
          <Link href="/" className="hover:text-[#61403A] transition-colors">
            Техосмотр
          </Link>
          <Link href="/dublikaty-gosnomerov" className="hover:text-[#61403A] transition-colors">
            Дубликаты номеров
          </Link>
          <Link href="/osago" className="hover:text-[#61403A] transition-colors">
            ОСАГО
          </Link>
          <Link href="/pereoborudovanie" className="hover:text-[#61403A] transition-colors">
            Переоборудование
          </Link>
        </nav>

        {/* Телефон и кнопка записи в одну линию без переносов */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <a
            href="tel:+79882556547"
            onClick={() => trackUserAction("click_phone_header")}
            aria-label="Позвонить +7 (988) 255-65-47"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-full bg-[#F8F9F7] hover:bg-[#EEF3ED] border border-[#E8EBE8] text-[#151C2B] font-extrabold text-xs sm:text-sm transition-colors whitespace-nowrap"
          >
            <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#5B8E52] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            <span className="hidden xs:inline sm:inline">+7 (988) 255-65-47</span>
            <span className="inline sm:hidden">Позвонить</span>
          </a>

          <Link
            href="/#booking"
            className="inline-flex items-center justify-center px-3.5 sm:px-5 py-2 rounded-full bg-[#8BBA82] hover:bg-[#77a66f] text-white font-extrabold text-xs sm:text-sm transition-colors shadow-sm whitespace-nowrap"
          >
            Записаться
          </Link>
        </div>
      </div>
    </header>
  );
}