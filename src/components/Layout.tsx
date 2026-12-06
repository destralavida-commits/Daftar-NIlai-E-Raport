import React, { useState } from 'react';
import {
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  ClipboardEdit,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { MenuId } from '../types';

interface NavItem {
  id: MenuId;
  label: string;
  icon: React.FC<{ className?: string }>;
  accentClass: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    accentClass: 'bg-blue-600 text-white shadow-sm',
  },
  {
    id: 'classes-students',
    label: 'Data Kelas & Siswa',
    icon: Users,
    accentClass: 'bg-violet-600 text-white shadow-sm',
  },
  {
    id: 'master-tp',
    label: 'Master Tujuan Pembelajaran',
    icon: BookOpenCheck,
    accentClass: 'bg-emerald-600 text-white shadow-sm',
  },
  {
    id: 'grade-input',
    label: 'Input Nilai',
    icon: ClipboardEdit,
    accentClass: 'bg-amber-600 text-white shadow-sm',
  },
  {
    id: 'grade-analysis',
    label: 'Analisis Nilai',
    icon: BarChart3,
    accentClass: 'bg-pink-600 text-white shadow-sm',
  },
  {
    id: 'export-reports',
    label: 'Ekspor Laporan',
    icon: FileSpreadsheet,
    accentClass: 'bg-indigo-600 text-white shadow-sm',
  },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeMenu,
    setActiveMenu,
    schoolProfile,
    academicYears,
    semesters,
    activeAcademicYearId,
    activeSemesterId,
    setCurrentAcademicYearAndSemester,
    saveStatus,
  } = useAppData();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeMenu);

  const handleSelectMenu = (id: MenuId) => {
    setActiveMenu(id);
    setMobileMenuOpen(false);
  };

  const handleYearChange = (yearId: string) => {
    const firstSem = semesters.find((s) => s.academicYearId === yearId);
    if (firstSem) {
      setCurrentAcademicYearAndSemester(yearId, firstSem.id);
    }
  };

  const semestersForActiveYear = semesters.filter(
    (s) => s.academicYearId === activeAcademicYearId
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="block text-base font-bold tracking-tight text-slate-900 truncate">
                E-NILAI TP
              </span>
              <span className="block text-xs text-slate-500 truncate">
                Pengolahan Nilai SD
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectMenu(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                  isActive
                    ? item.accentClass
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 bg-slate-50/70">
          <p className="text-xs font-semibold text-slate-800 truncate">
            {schoolProfile.schoolName}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 truncate">
            {schoolProfile.teacherName}
          </p>
          <p className="text-xs text-slate-400 truncate">{schoolProfile.teacherRole}</p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
                {currentNav?.label ?? 'Dashboard'}
              </h1>
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
                <span className="truncate max-w-[200px]">{schoolProfile.schoolName}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[180px]">{schoolProfile.teacherName}</span>
                <span aria-hidden="true">·</span>
                <span>{schoolProfile.teacherRole}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {saveStatus === 'saving' && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-amber-700 font-medium">
                Menyimpan...
              </span>
            )}
            {saveStatus === 'saved' && (
              <span className="hidden md:inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Tersimpan otomatis
              </span>
            )}
            {saveStatus === 'error' && (
              <span className="hidden md:inline-flex items-center gap-1 text-xs text-rose-700 font-medium">
                Gagal menyimpan
              </span>
            )}

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Pilih Tahun Ajaran"
                value={activeAcademicYearId}
                onChange={(e) => handleYearChange(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                {academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    TA {y.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Pilih Semester"
                value={activeSemesterId}
                onChange={(e) =>
                  setCurrentAcademicYearAndSemester(activeAcademicYearId, e.target.value)
                }
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                {semestersForActiveYear.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
