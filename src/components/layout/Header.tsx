'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV_GROUPS } from '@/lib/constants';
import { NavGroup } from '@/types';
import Button from '@/components/common/Button';
import Logo from '@/components/common/Logo';
import MobileMenu from './MobileMenu';
import ThemeToggle from '@/components/common/ThemeToggle';
import ServicesMegaMenu from './ServicesMegaMenu';
import { cn } from '@/lib/utils';

function DropdownMenu({ group, isActive }: { group: NavGroup; isActive: (href: string) => boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = `${group.label.replace(/\s+/g, '-').toLowerCase()}-menu`;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const onScroll = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const active = group.children?.some((c) => isActive(c.href)) ?? false;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
          active
            ? 'text-slate-900 bg-slate-900/8 dark:text-white dark:bg-white/10'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/5 dark:text-white/65 dark:hover:text-white dark:hover:bg-white/5'
        )}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls={menuId}
      >
        {group.label}
        <svg
          className={cn('w-3.5 h-3.5 transition-transform duration-200', open && 'rotate-180')}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div
          id={menuId}
          className="absolute top-full left-1/2 -translate-x-1/2 mt-2 min-w-[220px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-2xl shadow-xl shadow-slate-900/10 dark:shadow-black/60 py-2 z-50"
        >
          {group.children?.map((child) => (
            <Link
              key={child.href}
              href={child.href}
              onClick={() => setOpen(false)}
              className={cn(
                'block px-4 py-2.5 text-sm transition-colors',
                isActive(child.href)
                  ? 'text-primary-600 dark:text-primary-400 bg-primary-500/10 font-medium'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-white/65 dark:hover:text-white dark:hover:bg-white/5'
              )}
            >
              {child.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const [menuPathname, setMenuPathname] = useState(pathname);

  // Close the mobile menu on navigation (state adjusted during render, not in an effect)
  if (pathname !== menuPathname) {
    setMenuPathname(pathname);
    setMobileMenuOpen(false);
  }

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isActive = (href: string) => {
    const path = href.split('#')[0];
    return path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`);
  };

  return (
    <>
      <header
        className={cn(
          'fixed top-0 left-0 right-0 z-50 transition-smooth',
          isScrolled
            ? 'bg-white/90 dark:bg-navy-950/90 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10 shadow-lg shadow-slate-900/5 dark:shadow-black/20'
            : 'bg-white/80 dark:bg-transparent backdrop-blur-md dark:backdrop-blur-none border-b border-slate-200/60 dark:border-transparent'
        )}
      >
        <nav className="container-custom py-4 flex items-center justify-between" aria-label="Main">
          <Logo />

          <div className="hidden lg:flex items-center gap-0.5">
            {NAV_GROUPS.map((group) =>
              group.variant === 'mega' ? (
                <ServicesMegaMenu key={group.label} />
              ) : group.children ? (
                <DropdownMenu key={group.label} group={group} isActive={isActive} />
              ) : (
                <Link
                  key={group.href}
                  href={group.href!}
                  className={cn(
                    'px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                    isActive(group.href!)
                      ? 'text-slate-900 bg-slate-900/8 dark:text-white dark:bg-white/10'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/5 dark:text-white/65 dark:hover:text-white dark:hover:bg-white/5'
                  )}
                  aria-current={isActive(group.href!) ? 'page' : undefined}
                >
                  {group.label}
                </Link>
              )
            )}
          </div>

          <div className="hidden lg:flex items-center gap-2">
            <ThemeToggle />
            <Button asLink href="/contact" variant="primary" size="md">
              Book a Consultation
            </Button>
          </div>

          <div className="flex items-center gap-1 lg:hidden">
            <ThemeToggle />
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="flex flex-col gap-1.5 p-2 -mr-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 rounded-lg"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
            >
              <span
                className={cn(
                  'h-0.5 w-6 bg-current transition-all duration-300 dark:bg-white',
                  mobileMenuOpen && 'rotate-45 translate-y-2'
                )}
              />
              <span
                className={cn(
                  'h-0.5 w-6 bg-current transition-all duration-300 dark:bg-white',
                  mobileMenuOpen && 'opacity-0 w-0'
                )}
              />
              <span
                className={cn(
                  'h-0.5 w-6 bg-current transition-all duration-300 dark:bg-white',
                  mobileMenuOpen && '-rotate-45 -translate-y-2'
                )}
              />
            </button>
          </div>
        </nav>
      </header>

      <MobileMenu isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} pathname={pathname} />
    </>
  );
}
