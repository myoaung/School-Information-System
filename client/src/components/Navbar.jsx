import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import { useFont } from '../context/FontContext';
import { useTheme } from '../context/ThemeContext';
import { useState, useRef, useEffect } from 'react';
import NotificationBell from './NotificationBell';

export default function Navbar() {
  const { user, logout, isAuthenticated, isAdmin, isTeacher, isStudent, isParent } = useAuth();
  const { t, locale, setLocale } = useTranslation();
  const { fontSize, setFontSize } = useFont();
  const { darkMode, toggleDarkMode } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef(null);
  const hamburgerRef = useRef(null);
  const mobileMenuRef = useRef(null);

  // Close menus on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Focus trap for mobile menu
  useEffect(() => {
    if (!mobileMenuOpen) return;

    // Focus first focusable element in the mobile menu
    const menu = mobileMenuRef.current;
    if (menu) {
      const focusable = menu.querySelectorAll('a, button, [tabindex]:not([tabindex="-1"])');
      if (focusable.length > 0) focusable[0].focus();
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        hamburgerRef.current?.focus();
        return;
      }
      if (e.key === 'Tab' && menu) {
        const focusable = menu.querySelectorAll('a, button, [tabindex]:not([tabindex="-1"])');
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const handleLogout = () => {
    logout();
    navigate('/');
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
  };

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    setTimeout(() => hamburgerRef.current?.focus(), 0);
  };
  const toggleLanguage = () => setLocale(locale === 'mm' ? 'en' : 'mm');

  const isActive = (path) => location.pathname === path;
  const isActiveParent = (path) =>
    location.pathname.startsWith(path + '/') || location.pathname === path;

  // Refined nav link with underline indicator
  const navLinkClass = (path) =>
    `relative px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
      isActive(path)
        ? 'text-white after:absolute after:bottom-0 after:left-3 after:right-3 after:h-0.5 after:bg-white after:rounded-full'
        : 'text-purple-100 hover:text-white hover:bg-white/10'
    }`;

  return (
    <>
      {/* Floating utility sidebar (right side) */}
      <div className="fixed right-3 top-1/2 -translate-y-1/2 z-50 hidden md:flex flex-col items-center gap-1.5 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded-2xl shadow-lg border border-purple-100 dark:border-gray-700 p-1.5">
        {/* Font size */}
        {['sm', 'md', 'lg'].map((size) => (
          <div key={size} className="relative group">
            <button
              onClick={() => setFontSize(size)}
              className={`w-8 h-8 flex items-center justify-center rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                fontSize === size
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-purple-500 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-gray-700'
              }`}
            >
              A
            </button>
            <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150">
              <div className="bg-gray-900 dark:bg-gray-700 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
                {size === 'sm' ? 'Small text' : size === 'md' ? 'Default text' : 'Large text'}
                <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1 w-2 h-2 bg-gray-900 dark:bg-gray-700 rotate-45" />
              </div>
            </div>
          </div>
        ))}
        <div className="w-6 h-px bg-purple-200 dark:bg-gray-600" />
        {/* Dark mode */}
        <div className="relative group">
          <button
            onClick={toggleDarkMode}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-purple-500 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-gray-700 transition-colors cursor-pointer"
          >
            {darkMode ? (
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                />
              </svg>
            ) : (
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                />
              </svg>
            )}
          </button>
          <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150">
            <div className="bg-gray-900 dark:bg-gray-700 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
              {darkMode ? 'Light mode' : 'Dark mode'}
              <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1 w-2 h-2 bg-gray-900 dark:bg-gray-700 rotate-45" />
            </div>
          </div>
        </div>
        {/* Language */}
        <div className="relative group">
          <button
            onClick={toggleLanguage}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-purple-500 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-gray-700 transition-colors cursor-pointer"
          >
            <span className="text-sm">{locale === 'mm' ? '🇲🇲' : '🇬🇧'}</span>
          </button>
          <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150">
            <div className="bg-gray-900 dark:bg-gray-700 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
              {locale === 'mm' ? 'English' : 'မြန်မာ'}
              <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1 w-2 h-2 bg-gray-900 dark:bg-gray-700 rotate-45" />
            </div>
          </div>
        </div>
      </div>

      <nav
        className="sticky top-0 z-50 bg-gradient-to-r from-purple-700 via-purple-600 to-purple-700 shadow-lg shadow-purple-900/20"
        role="navigation"
        aria-label="Main navigation"
      >
        {/* Main nav bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex justify-between h-12 items-center">
            {/* Logo */}
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/"
                className="flex items-center gap-2 group"
                onClick={closeMobileMenu}
                aria-label="SchoolHub - Go to homepage"
              >
                <div className="w-8 h-8 bg-white/15 rounded-lg flex items-center justify-center group-hover:bg-white/25 transition-colors">
                  <svg
                    className="w-5 h-5 text-white"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                    <path d="M6 12v5c0 2 2 3 6 3s6-1 6-3v-5" />
                  </svg>
                </div>
                <span className="text-lg font-extrabold tracking-tight">{t('nav.schoolHub')}</span>
              </Link>
            </div>

            {/* Desktop nav links */}
            <div className="hidden md:flex items-center gap-0.5">
              {/* Public links */}
              <Link
                to="/announcements"
                className={navLinkClass('/announcements')}
                aria-current={isActive('/announcements') ? 'page' : undefined}
              >
                {t('nav.announcements')}
              </Link>
              <Link
                to="/classes"
                className={navLinkClass('/classes')}
                aria-current={isActive('/classes') ? 'page' : undefined}
              >
                {t('nav.classes')}
              </Link>
              <Link
                to="/curriculum"
                className={navLinkClass('/curriculum')}
                aria-current={isActive('/curriculum') ? 'page' : undefined}
              >
                {t('nav.curriculum')}
              </Link>
              <Link
                to="/contact"
                className={navLinkClass('/contact')}
                aria-current={isActive('/contact') ? 'page' : undefined}
              >
                {t('nav.contact')}
              </Link>

              {isAuthenticated ? (
                <>
                  <div className="w-px h-5 bg-white/20 mx-1.5" />
                  <NotificationBell />

                  {/* User dropdown */}
                  <div className="relative ml-1" ref={userMenuRef}>
                    <button
                      onClick={() => setUserMenuOpen(!userMenuOpen)}
                      className="flex items-center gap-2 bg-white/10 hover:bg-white/20 pl-3 pr-2 py-1.5 rounded-full transition-colors cursor-pointer"
                    >
                      <div className="w-6 h-6 bg-purple-300 rounded-full flex items-center justify-center text-purple-700 text-xs font-bold">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-sm font-medium max-w-[100px] truncate">
                        {user.name}
                      </span>
                      <svg
                        className={`w-4 h-4 transition-transform ${userMenuOpen ? 'rotate-180' : ''}`}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                    {userMenuOpen && (
                      <div className="absolute right-0 mt-2 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-purple-100 dark:border-gray-700 max-h-[80vh] overflow-y-auto z-50">
                        {/* User Info Header */}
                        <div className="px-4 py-3 border-b border-purple-100 dark:border-gray-700 bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-gray-700 dark:to-gray-800">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-purple-200 dark:bg-purple-700 rounded-full flex items-center justify-center text-purple-700 dark:text-purple-200 font-bold">
                              {user.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="text-sm font-bold text-purple-900 dark:text-purple-100">
                                {user.name}
                              </p>
                              <p className="text-xs text-purple-500 dark:text-purple-400">
                                {user.email}
                              </p>
                              <span className="inline-block mt-0.5 px-2 py-0.5 bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 rounded-full text-[10px] font-medium capitalize">
                                {user.role}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Responsive Grid Menu - Columns adapt based on role */}
                        <div
                          className={`grid divide-x divide-purple-100 dark:divide-gray-700 ${
                            isAdmin || user?.role === 'accountant' || user?.role === 'hr'
                              ? 'grid-cols-3 w-[480px]'
                              : 'grid-cols-2 w-[320px]'
                          }`}
                        >
                          {/* Column 1 - Main Navigation */}
                          <div className="py-2">
                            <div className="px-3 py-1 text-[10px] font-bold text-purple-400 dark:text-purple-500 uppercase tracking-wider">
                              Main
                            </div>
                            <Link
                              to="/dashboard"
                              onClick={() => setUserMenuOpen(false)}
                              className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                            >
                              Dashboard
                            </Link>
                            <Link
                              to="/my-profile"
                              onClick={() => setUserMenuOpen(false)}
                              className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                            >
                              My Profile
                            </Link>
                            <Link
                              to="/notifications"
                              onClick={() => setUserMenuOpen(false)}
                              className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                            >
                              Notifications
                            </Link>
                            {!isStudent && (
                              <Link
                                to="/messages"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Messages
                              </Link>
                            )}
                            {!isStudent && !isParent && (
                              <Link
                                to="/documents"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Documents
                              </Link>
                            )}
                            {!isStudent && !isParent && user?.role !== 'accountant' && (
                              <Link
                                to="/leaves"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Leave
                              </Link>
                            )}
                            {(isAdmin || isTeacher || user?.role === 'accountant') && (
                              <Link
                                to="/reports"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Reports
                              </Link>
                            )}
                            {(isAdmin || isTeacher) && (
                              <Link
                                to="/certificates"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Certificates
                              </Link>
                            )}
                            {isParent && (
                              <Link
                                to="/parent"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20 font-medium"
                              >
                                Parent Portal
                              </Link>
                            )}
                          </div>

                          {/* Column 2 - Academic */}
                          <div className="py-2">
                            <div className="px-3 py-1 text-[10px] font-bold text-blue-500 dark:text-blue-400 uppercase tracking-wider">
                              Academic
                            </div>
                            {!isParent && user?.role !== 'accountant' && (
                              <Link
                                to="/courses"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Courses
                              </Link>
                            )}
                            {(isStudent || isTeacher || isAdmin) && (
                              <Link
                                to="/assignments"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Assignments
                              </Link>
                            )}
                            {(isStudent || isTeacher || isAdmin) && (
                              <Link
                                to="/quizzes"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Quizzes
                              </Link>
                            )}
                            {(isStudent || isTeacher || isAdmin) && (
                              <Link
                                to="/gradebook"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Gradebook
                              </Link>
                            )}
                            {!isParent && user?.role !== 'accountant' && (
                              <Link
                                to="/library"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Library
                              </Link>
                            )}
                            {!isParent && user?.role !== 'accountant' && (
                              <Link
                                to="/resources"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Resources
                              </Link>
                            )}
                            {(isAdmin || user?.role === 'hr') && (
                              <Link
                                to="/training"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                Training
                              </Link>
                            )}
                            {isAdmin && (
                              <Link
                                to="/academic"
                                onClick={() => setUserMenuOpen(false)}
                                className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                              >
                                {t('academic.title')}
                              </Link>
                            )}
                          </div>

                          {/* Column 3 - Finance & HR (Admin/Accountant/HR only) */}
                          {(isAdmin || user?.role === 'accountant' || user?.role === 'hr') && (
                            <div className="py-2">
                              {/* Finance Section */}
                              {(isAdmin || user?.role === 'accountant') && (
                                <>
                                  <div className="px-3 py-1 text-[10px] font-bold text-cyan-500 dark:text-cyan-400 uppercase tracking-wider">
                                    Finance
                                  </div>
                                  <Link
                                    to="/finance"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Overview
                                  </Link>
                                  <Link
                                    to="/accounting"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Accounting
                                  </Link>
                                  <Link
                                    to="/cash-control"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Cash Control
                                  </Link>
                                  <Link
                                    to="/budgeting"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Budgeting
                                  </Link>
                                  <Link
                                    to="/accounts-receivable"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Receivable
                                  </Link>
                                  <Link
                                    to="/expenses"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Expenses
                                  </Link>
                                </>
                              )}

                              {/* HR Section */}
                              {(isAdmin || user?.role === 'hr') && (
                                <>
                                  <div className="px-3 py-1 mt-1 text-[10px] font-bold text-pink-500 dark:text-pink-400 uppercase tracking-wider">
                                    HR
                                  </div>
                                  <Link
                                    to="/hr"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Staff
                                  </Link>
                                  <Link
                                    to="/recruitment"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Recruitment
                                  </Link>
                                  <Link
                                    to="/payroll"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Payroll
                                  </Link>
                                  <Link
                                    to="/workforce"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Workforce
                                  </Link>
                                  <Link
                                    to="/contracts"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Contracts
                                  </Link>
                                </>
                              )}

                              {/* Admin Section */}
                              {isAdmin && (
                                <>
                                  <div className="px-3 py-1 mt-1 text-[10px] font-bold text-amber-500 dark:text-amber-400 uppercase tracking-wider">
                                    Admin
                                  </div>
                                  <Link
                                    to="/inventory"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Inventory
                                  </Link>
                                  <Link
                                    to="/teacher-workload"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Workload
                                  </Link>
                                  <Link
                                    to="/analytics"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Analytics
                                  </Link>
                                  <Link
                                    to="/admin/audit-logs"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Audit Logs
                                  </Link>
                                  <Link
                                    to="/admin/users"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    User Management
                                  </Link>
                                  <Link
                                    to="/admin/registration"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="block px-3 py-1.5 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-gray-700"
                                  >
                                    Registration
                                  </Link>
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Logout */}
                        <div className="border-t border-purple-100 dark:border-gray-700">
                          <button
                            onClick={handleLogout}
                            className="flex items-center gap-2 w-full px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer"
                          >
                            <svg
                              className="w-4 h-4"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
                              <polyline points="16 17 21 12 16 7" />
                              <line x1="21" y1="12" x2="9" y2="12" />
                            </svg>
                            Sign Out
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="w-px h-5 bg-white/20 mx-1.5" />
                  <Link to="/login" className={navLinkClass('/login')}>
                    {t('nav.login')}
                  </Link>
                  <Link
                    to="/register"
                    className="ml-1 bg-white dark:bg-gray-200 text-purple-700 hover:bg-purple-50 dark:hover:bg-gray-300 px-4 py-2 rounded-full text-sm font-bold shadow-sm transition-all hover:scale-105"
                  >
                    {t('nav.register')}
                  </Link>
                </>
              )}
            </div>

            {/* Mobile hamburger */}
            <div className="md:hidden flex items-center gap-1">
              <button
                onClick={toggleLanguage}
                className="p-1.5 rounded-md hover:bg-white/10 text-purple-200 text-xs font-medium cursor-pointer"
              >
                {locale === 'mm' ? '🇲🇲' : '🇬🇧'}
              </button>
              <button
                ref={hamburgerRef}
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="inline-flex items-center justify-center p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer min-h-[44px] min-w-[44px]"
                aria-expanded={mobileMenuOpen}
                aria-label="Toggle navigation menu"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  {mobileMenuOpen ? (
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  ) : (
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 6h16M4 12h16M4 18h16"
                    />
                  )}
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div
            ref={mobileMenuRef}
            className="md:hidden border-t border-white/10 bg-black/10 animate-in slide-in-from-top-2"
          >
            <div className="max-h-[70vh] overflow-y-auto px-3 pt-2 pb-4 space-y-1">
              <Link to="/announcements" className="mobile-nav-link" onClick={closeMobileMenu}>
                {t('nav.announcements')}
              </Link>
              <Link to="/classes" className="mobile-nav-link" onClick={closeMobileMenu}>
                {t('nav.classes')}
              </Link>
              <Link to="/curriculum" className="mobile-nav-link" onClick={closeMobileMenu}>
                {t('nav.curriculum')}
              </Link>
              <Link to="/contact" className="mobile-nav-link" onClick={closeMobileMenu}>
                {t('nav.contact')}
              </Link>
              {isAuthenticated && (
                <>
                  <div className="border-t border-white/10 my-1" />
                  <Link to="/courses" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('courses.title')}
                  </Link>
                  <Link to="/assignments" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('assignments.title')}
                  </Link>
                  <Link to="/quizzes" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('quizzes.title')}
                  </Link>
                  <Link to="/gradebook" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('gradebook.title')}
                  </Link>
                  <Link to="/resources" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('resources.title')}
                  </Link>
                  <Link to="/documents" className="mobile-nav-link" onClick={closeMobileMenu}>
                    Documents
                  </Link>
                  <Link to="/reports" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('reports.title')}
                  </Link>
                  <Link to="/messages" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('nav.messages')}
                  </Link>
                  <Link to="/finance" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('nav.finance')}
                  </Link>
                  {isAdmin && (
                    <>
                      <Link
                        to="/cash-control"
                        className="mobile-nav-link"
                        onClick={closeMobileMenu}
                      >
                        Cash Control
                      </Link>
                      <Link to="/budgeting" className="mobile-nav-link" onClick={closeMobileMenu}>
                        Budgeting
                      </Link>
                      <Link
                        to="/accounts-receivable"
                        className="mobile-nav-link"
                        onClick={closeMobileMenu}
                      >
                        Accounts Receivable
                      </Link>
                      <Link to="/accounting" className="mobile-nav-link" onClick={closeMobileMenu}>
                        Accounting
                      </Link>
                    </>
                  )}
                  <Link to="/certificates" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('nav.certificates')}
                  </Link>
                  <Link to="/leaves" className="mobile-nav-link" onClick={closeMobileMenu}>
                    Leave
                  </Link>
                  <Link to="/notifications" className="mobile-nav-link" onClick={closeMobileMenu}>
                    Notifications
                  </Link>
                  <Link to="/expenses" className="mobile-nav-link" onClick={closeMobileMenu}>
                    Expenses
                  </Link>
                  <Link to="/inventory" className="mobile-nav-link" onClick={closeMobileMenu}>
                    Inventory
                  </Link>
                  <Link to="/hr" className="mobile-nav-link" onClick={closeMobileMenu}>
                    HR
                  </Link>
                  {isAdmin && (
                    <>
                      <Link to="/payroll" className="mobile-nav-link" onClick={closeMobileMenu}>
                        Payroll
                      </Link>
                      <Link to="/workforce" className="mobile-nav-link" onClick={closeMobileMenu}>
                        Workforce
                      </Link>
                    </>
                  )}
                  <Link to="/my-profile" className="mobile-nav-link" onClick={closeMobileMenu}>
                    My Profile
                  </Link>
                  {isAdmin && (
                    <Link to="/recruitment" className="mobile-nav-link" onClick={closeMobileMenu}>
                      Recruitment
                    </Link>
                  )}
                  <Link to="/training" className="mobile-nav-link" onClick={closeMobileMenu}>
                    Training
                  </Link>
                  <Link to="/library" className="mobile-nav-link" onClick={closeMobileMenu}>
                    Library
                  </Link>
                  {user.role === 'parent' && (
                    <Link to="/parent" className="mobile-nav-link" onClick={closeMobileMenu}>
                      {t('nav.parentPortal')}
                    </Link>
                  )}
                  {(isAdmin || isTeacher) && (
                    <Link to="/analytics" className="mobile-nav-link" onClick={closeMobileMenu}>
                      {t('nav.analytics')}
                    </Link>
                  )}
                </>
              )}
              <div className="border-t border-white/10 my-1" />
              {isAuthenticated ? (
                <>
                  <Link to="/dashboard" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('nav.dashboard')}
                  </Link>
                  {isAdmin && (
                    <Link to="/academic" className="mobile-nav-link" onClick={closeMobileMenu}>
                      {t('academic.title')}
                    </Link>
                  )}
                  {isAdmin && (
                    <Link
                      to="/teacher-workload"
                      className="mobile-nav-link"
                      onClick={closeMobileMenu}
                    >
                      {t('nav.teacherWorkload')}
                    </Link>
                  )}
                  {isAdmin && (
                    <Link
                      to="/admin/audit-logs"
                      className="mobile-nav-link"
                      onClick={closeMobileMenu}
                    >
                      {t('nav.auditLogs', 'Audit Logs')}
                    </Link>
                  )}
                  <div className="flex items-center gap-2 px-3 py-2">
                    <div className="w-7 h-7 bg-purple-300 rounded-full flex items-center justify-center text-purple-700 text-xs font-bold">
                      {user.name.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-sm text-purple-200">
                      {user.name} ({t(`common.role.${user.role}`)})
                    </span>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="mobile-nav-link text-red-300 hover:bg-red-500/10 w-full text-left cursor-pointer"
                  >
                    {t('nav.logout')}
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="mobile-nav-link" onClick={closeMobileMenu}>
                    {t('nav.login')}
                  </Link>
                  <Link
                    to="/register"
                    className="block bg-white text-purple-700 hover:bg-purple-50 px-3 py-3 rounded-lg text-sm font-bold text-center transition-colors mt-2"
                    onClick={closeMobileMenu}
                  >
                    {t('nav.register')}
                  </Link>
                </>
              )}
              {/* Mobile utility controls */}
              <div className="border-t border-white/10 pt-3 mt-2 flex items-center justify-center gap-3">
                <div
                  className="flex items-center bg-white/10 rounded-md overflow-hidden"
                  role="group"
                >
                  {['sm', 'md', 'lg'].map((size) => (
                    <button
                      key={size}
                      onClick={() => setFontSize(size)}
                      className={`px-3 py-1.5 text-xs font-bold cursor-pointer ${fontSize === size ? 'bg-white/25 text-white' : 'text-purple-300'}`}
                    >
                      A
                    </button>
                  ))}
                </div>
                <button
                  onClick={toggleDarkMode}
                  className="p-1.5 rounded-md hover:bg-white/10 cursor-pointer"
                  title="Toggle dark mode"
                >
                  {darkMode ? (
                    <svg
                      className="w-4 h-4 text-purple-200"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="w-4 h-4 text-purple-200"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline style for mobile nav links (avoids Tailwind string bloat) */}
        <style>{`
        .mobile-nav-link {
          display: block;
          padding: 0.625rem 0.75rem;
          border-radius: 0.5rem;
          font-size: 0.875rem;
          line-height: 1.25rem;
          color: rgb(233 213 255);
          transition: all 150ms;
        }
        .mobile-nav-link:hover {
          background: rgba(255,255,255,0.08);
          color: white;
        }
      `}</style>
      </nav>
    </>
  );
}
