import { AbazaFooter, AbazaHeader } from '@/components/website-templates/abaza-chrome';
import { AbazaSymbol } from '@/components/website-templates/abaza-assets';
import '@/components/website-templates/abaza-finish.css';
import { AbazaDesign } from '@/components/website-templates/abaza-assets';
import { isVehiclePagePath } from '@workspace/vehicle-meta';
import { useStock } from '@/lib/stock-context';
import { websiteText } from "@/lib/website-content";
import { DealerWordmark } from "@/components/brand/wordmark";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useLocation } from 'wouter';
import { Menu, X, Phone, MessageCircle, ArrowRight, Heart, CalendarDays } from '@/components/icons';
import { navigateToHomeTarget } from '@/lib/home-navigation';
import { getEnquiryHref, getVehicleContactPageHref, getWhatsAppHref } from '@/lib/cta-helpers';
import { Button } from '@/components/ui/button';
import { useDealerSettings } from '@/lib/dealer-settings-context';
import { useStockHeader } from '@/hooks/use-stock-header';
import { useSavedCars } from '@/lib/saved-cars-context';
import { isWritableFormControl } from '@/lib/form-draft';
import { formatPhoneDisplay } from '@/lib/utils';
import { CustomerFooter } from '@/components/customer-footer';
import { PrivacyNoticeLink } from '@/components/privacy-notice-link';
import { MultiHomeHeader } from '@/components/multi-home-header';
import { MultiHomeFooter } from '@/components/multi-home-footer';
import { isMultiChoiceWebsite } from '@/lib/multi-home-scope';
import './premium-showroom.css';
import './stock-browsing-header.css';
import './portal/portal-workspace.css';
import './customer-finish.css';
import { readableAccentForHsl, readableForegroundForHsl } from '@/lib/brand-colour';
import { customerThemeVariables } from '@/lib/customer-theme';
import { isCustomerWebsiteRoute, multiCustomerThemeVariables, multiPortalThemeVariables } from '@/lib/multi-customer-theme';
import { useCustomerBodyTheme, usePortalBodyTheme } from '@/components/multi-customer-theme';
import './portal/dealer-portal-theme.css';
import { isModernShowroom, selectedWebsiteTemplate } from '@/lib/website-template';
import { websiteTemplateThemeVariables } from '@/lib/website-template-theme';
import './website-templates/customer-templates.css';
import { ShowroomHeader, ShowroomFooter } from './website-templates/showroom-shell';
import './website-templates/grand-touring-system.css';
import './website-templates/autodeal-system.css';
import './website-templates/regent-lane-system.css';
import { GraphiteHeader, GraphiteFooter } from './graphite/graphite-shell';
import './graphite/graphite-system.css';
import './modern-showroom/modern-showroom-system.css';
import './modern-showroom/modern-showroom-car-card.css';
import './modern-showroom/modern-showroom-workflows.css';
import { ModernShowroomHeader, ModernShowroomFooter } from './modern-showroom/modern-showroom-shell';
export { readableForegroundForHsl } from '@/lib/brand-colour';

const navLinkClass =
  'inline-flex min-h-11 items-center whitespace-nowrap font-display text-[14px] font-semibold tracking-normal text-primary/75 transition-colors hover:text-accent';
const mobileNavRowClass =
  'flex min-h-12 items-center justify-between border-b border-primary/10 py-2 text-left font-display text-base font-semibold text-primary transition-colors hover:text-accent';

export function Layout({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const isHomePage = location === '/';
  const isMultiChoiceBrand = isMultiChoiceWebsite();
  const { vehicle } = useStock();
  const testDriveHref = getEnquiryHref('viewing', vehicle ?? undefined);
  const isStaff = /^\/portal(?:\/|$)/.test(location);
  const isSharedPortal = isStaff;
  const isCustomerWebsite = isCustomerWebsiteRoute(location);
  const isCustomerTask = /^\/(sign|customer-details|viewing)\//.test(location);
  const isPremiumShowroom = location === '/' || location === '/stock' || isVehiclePagePath(location);
  const isVehiclePage = isVehiclePagePath(location);
  const isBrowsingPage = location === '/stock' || isVehiclePagePath(location);
  const { settings: dealerConfig, hasLoadedSettings, publicEnquiriesEnabled, isLoading: settingsLoading, isError: settingsError } = useDealerSettings();
  const websiteTemplate = isCustomerWebsite ? selectedWebsiteTemplate(dealerConfig.presentation) : null;
  const vehicleContactHref = isMultiChoiceBrand && websiteTemplate === 'autodeal' &&
    isVehiclePage && publicEnquiriesEnabled && vehicle?.id
    ? getVehicleContactPageHref(vehicle.id) : undefined;
  const graphiteWebsite = isCustomerWebsite && websiteTemplate === null;
  const modernShowroom = graphiteWebsite && isModernShowroom(dealerConfig.presentation);
  const graphiteThemeClass = modernShowroom ? ' modern-showroom-site' : ' graphite-site';
  const DealerHeader = modernShowroom ? ModernShowroomHeader : GraphiteHeader;
  const DealerFooter = modernShowroom ? ModernShowroomFooter : GraphiteFooter;
  const whatsAppHref = getWhatsAppHref(undefined, dealerConfig);
  const { savedCount } = useSavedCars();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const darkHomeHeader = location === '/' && !scrolled && !mobileMenuOpen;
  const headerLogo = isMultiChoiceBrand
    ? '/brand/multi-choice-motors/multi-choice-wordmark.svg'
    : darkHomeHeader
    ? dealerConfig.presentation?.footerLogoUrl || dealerConfig.identity.logoAsset
    : dealerConfig.identity.logoAsset;
  const headerRef = useRef<HTMLElement>(null);
  const stockHeader = useStockHeader(isBrowsingPage, mobileMenuOpen, headerRef, location);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLElement>(null);
  const hasEditedFormRef = useRef(false);

  // One presentation foundation applies to every current and future dealership.
  // Saved branding remains authoritative for identity and financial documents.
  const brandPrimary = dealerConfig.identity.brandColors?.primaryHsl;
  // The supplied Multi-Choice wordmark is an identity override for its verified
  // origin only. Other dealerships keep their own logo and content.
  const footerSettings = isMultiChoiceBrand ? {
    ...dealerConfig,
    identity: { ...dealerConfig.identity, logoAsset: '/brand/multi-choice-motors/multi-choice-wordmark.svg' },
    presentation: { ...dealerConfig.presentation, footerLogoUrl: readableForegroundForHsl(brandPrimary ?? '195 22% 13%') === '0 0% 100%'
      ? '/brand/multi-choice-motors/multi-choice-wordmark-white.svg'
      : '/brand/multi-choice-motors/multi-choice-wordmark.svg' },
  } : dealerConfig;
  const brandAccent = dealerConfig.identity.brandColors?.accentHsl;
  const customerAccent = readableAccentForHsl(brandAccent ?? '203.226 58.491% 31.176%');
  const accent = isStaff ? brandAccent : customerAccent;
  const brandStyle = useMemo(() => ({
    '--premium-accent': `hsl(${customerAccent})`,
    '--premium-accent-foreground': `hsl(${readableForegroundForHsl(customerAccent)})`,
    ...(isStaff ? Object.fromEntries(([ ["pageColour", "--dealer-page"], ["panelColour", "--dealer-panel"], ["headingColour", "--dealer-heading"], ["linkColour", "--dealer-link"] ] as const).flatMap(([key, variable]) => { const value = dealerConfig.presentation?.[key]; return value && /^#[0-9a-fA-F]{6}$/.test(value) ? [[variable, value]] : []; })) : {}),
    ...(brandPrimary
      ? {
          '--dealer-primary': brandPrimary,
          '--dealer-primary-foreground': readableForegroundForHsl(brandPrimary),
          '--primary': brandPrimary,
          '--primary-foreground': readableForegroundForHsl(brandPrimary),
        }
      : {}),
    ...(accent
      ? {
          '--dealer-accent': accent,
          '--dealer-accent-foreground': readableForegroundForHsl(accent),
          '--accent': accent,
          '--accent-foreground': readableForegroundForHsl(accent),
        }
      : {}),
    ...(!isStaff ? customerThemeVariables({ ...dealerConfig.presentation, primaryHsl: brandPrimary, accentHsl: customerAccent }) : {}),
    ...(isCustomerWebsite ? multiCustomerThemeVariables(modernShowroom ? 'modern-showroom' : graphiteWebsite ? 'graphite' : 'showroom-navy') : {}),
    ...websiteTemplateThemeVariables(websiteTemplate),
    ...(isSharedPortal ? multiPortalThemeVariables() : {}),
  }) as CSSProperties, [brandPrimary, accent, customerAccent, dealerConfig.presentation, isStaff, isCustomerWebsite, isSharedPortal, websiteTemplate, graphiteWebsite, modernShowroom]);

  useCustomerBodyTheme(brandStyle, isCustomerWebsite);
  usePortalBodyTheme(brandStyle, isSharedPortal);
  useEffect(() => {
    if (!graphiteWebsite) return;
    const attribute = modernShowroom ? 'data-customer-modern-showroom' : 'data-customer-graphite';
    document.body.setAttribute(attribute, 'true');
    return () => document.body.removeAttribute(attribute);
  }, [graphiteWebsite, modernShowroom]);

  useEffect(() => {
    const url = dealerConfig.presentation?.faviconUrl;
    if (!url || !/^https:\/\//.test(url)) return;
    const icon = document.createElement('link'); icon.rel = 'icon'; icon.href = url;
    document.head.appendChild(icon);
    return () => icon.remove();
  }, [dealerConfig.presentation?.faviconUrl]);


  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    mobileMenuRef.current?.querySelector<HTMLElement>('button, a')?.focus();

    const handleMenuKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMobileMenuOpen(false);
      requestAnimationFrame(() => menuButtonRef.current?.focus());
    };

    document.addEventListener('keydown', handleMenuKeyDown);
    return () => document.removeEventListener('keydown', handleMenuKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    hasEditedFormRef.current = false;
  }, [location]);

  useEffect(() => {
    const markFormAsEdited = (event: Event) => {
      if (isWritableFormControl(event.target)) {
        hasEditedFormRef.current = true;
      }
    };

    document.addEventListener('input', markFormAsEdited, true);
    document.addEventListener('change', markFormAsEdited, true);
    return () => {
      document.removeEventListener('input', markFormAsEdited, true);
      document.removeEventListener('change', markFormAsEdited, true);
    };
  }, []);

  useEffect(() => {
    if (isStaff) {
      document.documentElement.style.setProperty('--site-header-height', '0px');
      return () => document.documentElement.style.removeProperty('--site-header-height');
    }
    const header = headerRef.current;
    if (!header) return;

    const updateHeaderHeight = () => {
      document.documentElement.style.setProperty(
        '--site-header-height',
        `${header.getBoundingClientRect().height}px`,
      );
    };

    updateHeaderHeight();
    const observer = new ResizeObserver(updateHeaderHeight);
    observer.observe(header);

    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--site-header-height');
    };
  }, [isStaff, isHomePage, isCustomerWebsite, hasLoadedSettings, websiteTemplate]);

  const handleNav = (target: string) => {
    setMobileMenuOpen(false);
    if (target === 'part-exchange' || target === 'delivery') {
      setLocation(publicEnquiriesEnabled ? `/enquire?type=${target === 'part-exchange' ? 'part_exchange' : 'general'}` : '/contact');
      return;
    }
    navigateToHomeTarget(target, location, setLocation);
  };

  const handleLogoClick = () => {
    if (
      location !== '/' &&
      hasEditedFormRef.current &&
      document.querySelector('form:not([data-preserves-draft])') &&
      !window.confirm('You have unfinished details on this page. Leave them and return to the homepage?')
    ) {
      return;
    }
    handleNav('top');
  };

  // Wait for this tenant's first real settings on every customer route. A
  // background error must not replace already loaded dealership details.
  const standaloneAbaza = import.meta.env.VITE_ABAZA_TEST_SITE === 'true';
  if (isCustomerWebsite && !hasLoadedSettings && standaloneAbaza) return <main className="az-boot" aria-busy={!settingsError}>
    <img src="/brand/multi-choice-motors/multi-choice-wordmark.svg" alt="Multi Choice Motors" />
    <p role="status">{settingsError ? 'The showroom could not load.' : 'Opening the showroom…'}</p>{settingsError && <button onClick={()=>window.location.reload()}>Try again</button>}
  </main>;
  if (isCustomerWebsite && websiteTemplate === 'abaza' && hasLoadedSettings) return <AbazaDesign.Provider value>
    <div id="top" data-website-template="abaza" data-dealer-brand={isMultiChoiceBrand?'multi-choice':undefined} className="az-site customer-site website-template--abaza" style={brandStyle}>
      <a className="az-skip" href="#main-content">Skip to content</a>
      <AbazaHeader settings={dealerConfig} headerRef={headerRef} logo={isMultiChoiceBrand?'/brand/multi-choice-motors/multi-choice-wordmark.svg':dealerConfig.identity.logoAsset} book={testDriveHref} enquiries={publicEnquiriesEnabled} saved={savedCount}/>
      <main id="main-content" tabIndex={-1}>{children}</main><AbazaFooter settings={dealerConfig}/>
      {whatsAppHref && <a className="az-chat" href={whatsAppHref} aria-label="Message us on WhatsApp"><AbazaSymbol name="whatsapp"/></a>}
    </div></AbazaDesign.Provider>;
  if (isCustomerWebsite && !hasLoadedSettings && (settingsLoading || settingsError)) return <div style={brandStyle} data-default-website-design={graphiteWebsite ? 'graphite' : undefined} className={`luxxy-shell customer-site dealer-site-theme multi-home-shell min-h-[100dvh]${graphiteWebsite ? graphiteThemeClass : ' showroom-navy-site'}`}>
    <header ref={headerRef} data-site-header className={graphiteWebsite ? 'gr-header' : 'multi-home-header'}><div className={graphiteWebsite ? 'gr-container gr-header__inner' : 'multi-home-header__inner'}><a href="#main-content" className={graphiteWebsite ? 'gr-header__brand' : 'multi-home-header__brand'} aria-label="Skip to website content">{isMultiChoiceBrand ? <img src={graphiteWebsite ? '/brand/graphite/brand-wordmark.svg' : '/brand/multi-choice-motors/multi-choice-wordmark.svg'} alt="Multi-Choice Motors" width={graphiteWebsite ? 250 : 205} height={graphiteWebsite ? 52.8 : 43} /> : <span>Car showroom</span>}</a></div></header>
    <main id="main-content" className={`multi-home-loading${graphiteWebsite ? ' gr-container' : ''}`} aria-busy={settingsLoading || undefined}>
      <h1>{settingsError ? 'Website details are temporarily unavailable' : 'Loading the dealership…'}</h1>
      {settingsError ? <><p>Please reload the page to try again.</p><button type="button" className={graphiteWebsite ? 'gr-button' : undefined} onClick={() => window.location.reload()}>Reload page</button></> : <p role="status">Getting the dealership’s latest information.</p>}
    </main>
  </div>;

  return (
    <AbazaDesign.Provider value={isCustomerWebsite && websiteTemplate === 'abaza'}>
    <div id={isHomePage ? 'top' : undefined} style={brandStyle} data-dealer-brand={isMultiChoiceBrand ? "multi-choice" : undefined} data-website-template={modernShowroom ? 'modern-showroom' : websiteTemplate ?? undefined} data-default-website-design={graphiteWebsite && !modernShowroom ? 'graphite' : undefined} className={`luxxy-shell min-h-[100dvh] flex flex-col bg-background font-sans text-foreground${isPremiumShowroom ? ' premium-showroom' : ''}${isStaff ? ' premium-portal' : ' customer-site'}${isCustomerWebsite ? ' dealer-site-theme showroom-navy-site' : ''}${graphiteWebsite ? graphiteThemeClass : ''}${isSharedPortal ? ' dealer-portal-theme' : ''}${isHomePage ? ' multi-home-shell' : ''}${websiteTemplate ? ` website-template website-template--${websiteTemplate}` : ''}${websiteTemplate === 'grand-touring' ? ` gt-design${isVehiclePage ? ' gt-vehicle-shell' : ''}` : ''}`}>
      <a href="#main-content" className="fixed left-4 top-3 z-[100] -translate-y-24 rounded-md bg-primary px-5 py-3 text-primary-foreground focus:translate-y-0">Skip to content</a>
      {isCustomerWebsite && (graphiteWebsite ? <DealerHeader ref={headerRef} settings={dealerConfig} savedCount={savedCount} testDriveHref={testDriveHref} isHomepage={isHomePage} enquiriesEnabled={publicEnquiriesEnabled} onLogoClick={isHomePage ? undefined : handleLogoClick} /> : websiteTemplate === 'grand-touring' ? <ShowroomHeader ref={headerRef} settings={dealerConfig} savedCount={savedCount} testDriveHref={testDriveHref} isHomepage={isHomePage} enquiriesEnabled={publicEnquiriesEnabled} onLogoClick={isHomePage ? undefined : handleLogoClick} /> : <MultiHomeHeader ref={headerRef} settings={dealerConfig} savedCount={savedCount} testDriveHref={testDriveHref} contactHref={vehicleContactHref} isHomepage={isHomePage} enquiriesEnabled={publicEnquiriesEnabled} onLogoClick={isHomePage ? undefined : handleLogoClick} />)}
      {!isStaff && !isCustomerWebsite && <header
        ref={headerRef}
        data-site-header
        data-scroll-hidden={stockHeader.hidden}
        onFocusCapture={stockHeader.reveal}
        className={`fixed top-0 left-0 right-0 z-50 w-full border-b transition-all duration-300 ${isBrowsingPage ? 'stock-browsing-header' : ''} ${isVehiclePage ? 'vehicle-page-header' : ''} ${darkHomeHeader ? "stock-home-header" : ""} ${
          scrolled
            ? 'border-primary/15 bg-background shadow-none'
            : 'border-primary/10 bg-background'
        }`}
      >
        <div className="site-header-inner container mx-auto flex h-[4.75rem] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <button type="button" onClick={handleLogoClick} className="site-header-brand flex min-w-0 items-center gap-3 text-left group" aria-label={`${dealerConfig.identity.name || 'Our dealership'} home`} title={dealerConfig.identity.name || 'Our dealership'}>
            <DealerWordmark {...dealerConfig.identity} logoAsset={headerLogo} className="text-primary" />
          </button>

          {isStaff ? <Button variant="outline" className="shrink-0 px-3 text-xs" onClick={() => handleNav('top')}>View showroom <ArrowRight className="h-4 w-4" /></Button> : <>
          {/* Desktop Nav - Condensed */}
          <nav className="site-header-nav hidden items-center gap-4 lg:flex 2xl:hidden" aria-label="Primary navigation">
            <button onClick={() => handleNav('stock')} className={navLinkClass}>{websiteText(dealerConfig, "navigationStock")}</button>
            {dealerConfig.contact.phone && <a className={navLinkClass} href={`tel:${dealerConfig.contact.phone.replace(/[^0-9+]/g, '')}`}><Phone className="mr-2 h-4 w-4" aria-hidden="true" />{formatPhoneDisplay(dealerConfig.contact.phone)}</a>}
            {dealerConfig.warranty?.enabled && <Link href="/warranty" aria-current={location === '/warranty' ? 'page' : undefined} className={`inline-flex min-h-11 items-center ${navLinkClass}`}>Warranty</Link>}
            <Link href="/contact" aria-current={location === '/contact' ? 'page' : undefined} className={`inline-flex min-h-11 items-center ${navLinkClass}`}>{websiteText(dealerConfig, "navigationContact")}</Link>
            <button
              type="button"
              onClick={() => setLocation('/saved')}
              aria-label={savedCount > 0 ? `Saved cars, ${savedCount} saved` : 'Saved cars'}
              data-testid="link-saved-cars-condensed"
              className="relative flex h-11 min-w-11 items-center justify-center gap-2 font-display text-[13px] font-bold tracking-normal text-primary/80 transition-colors hover:text-accent"
            >
              <Heart className={`h-5 w-5 ${savedCount > 0 ? 'text-accent fill-current' : ''}`} />
              {savedCount > 0 && (
                <span className="absolute -top-2 -right-2.5 bg-accent text-accent-foreground text-[10px] font-semibold px-1.5 min-w-[20px] text-center h-5 flex items-center justify-center rounded-md shadow-none">
                  {savedCount}
                </span>
              )}
            </button>
            {dealerConfig.testDriveBooking?.enabled && <Button
              onClick={() => setLocation(testDriveHref)}
              className="h-11 px-4 font-display text-[13px] font-bold tracking-normal bg-primary text-primary-foreground hover:bg-accent hover:text-accent-foreground rounded-md shadow-none transition-all"
            >
              {dealerConfig.bookViewing.ctaLabel}
            </Button>}
          </nav>

          {/* Desktop Nav - Full */}
          <nav className="site-header-nav hidden 2xl:flex items-center gap-6" aria-label="Primary navigation">
            <button onClick={() => handleNav('stock')} className={navLinkClass}>{websiteText(dealerConfig, "navigationStock")}</button>
            {dealerConfig.partExchange?.enabled && <button onClick={() => handleNav('part-exchange')} className={navLinkClass}>{websiteText(dealerConfig, "navigationPartExchange")}</button>}
            {dealerConfig.warranty?.enabled && <Link href="/warranty" aria-current={location === '/warranty' ? 'page' : undefined} className={`inline-flex min-h-11 items-center ${navLinkClass}`}>Warranty</Link>}
            {dealerConfig.delivery?.enabled && <button onClick={() => handleNav('delivery')} className={navLinkClass}>Delivery</button>}
            <Link href="/contact" aria-current={location === '/contact' ? 'page' : undefined} className={`inline-flex min-h-11 items-center ${navLinkClass}`}>{websiteText(dealerConfig, "navigationContact")}</Link>

            <div className="flex items-center gap-4 pl-6 border-l border-primary/10">
              {dealerConfig.contact.phone && (
                <a href={`tel:${dealerConfig.contact.phone.replace(/[^0-9+]/g, '')}`} className="group flex min-h-11 items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0 text-accent transition-transform group-hover:scale-110" />
                  <span className="whitespace-nowrap font-display text-[14px] font-bold tracking-normal text-primary transition-colors group-hover:text-accent">
                    {formatPhoneDisplay(dealerConfig.contact.phone)}
                  </span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setLocation('/saved')}
                aria-label={savedCount > 0 ? `Saved cars, ${savedCount} saved` : 'Saved cars'}
                data-testid="link-saved-cars"
                className={`group relative flex items-center gap-2 ${navLinkClass}`}
              >
                <Heart className={`h-5 w-5 transition-transform group-hover:scale-110 ${savedCount > 0 ? 'text-accent fill-current' : 'group-hover:text-accent'}`} />
                <span>Saved</span>
                {savedCount > 0 && (
                  <span className="absolute -top-2 -right-3 bg-accent text-accent-foreground text-[10px] font-semibold px-1.5 min-w-[20px] text-center h-5 flex items-center justify-center rounded-md shadow-none">
                    {savedCount}
                  </span>
                )}
              </button>
               {dealerConfig.testDriveBooking?.enabled && <Button
                 onClick={() => setLocation(testDriveHref)}
                 className="h-11 px-6 font-display text-[13px] font-bold tracking-normal bg-primary text-primary-foreground hover:bg-accent hover:text-accent-foreground rounded-md shadow-none transition-all"
               >
                 {dealerConfig.bookViewing.ctaLabel}
              </Button>}
            </div>
          </nav>

          <div className="site-mobile-actions ml-auto flex items-center gap-2 lg:hidden">
            <button type="button" onClick={() => setLocation('/saved')} aria-label={`Saved cars${savedCount ? `, ${savedCount} saved` : ''}`} className="relative grid h-11 w-11 place-items-center text-primary"><Heart className="h-5 w-5" />{savedCount > 0 && <span className="absolute right-0 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-accent text-[10px] text-accent-foreground">{savedCount}</span>}</button>
          {/* Mobile Menu Toggle */}
          <button
            ref={menuButtonRef}
            type="button"
             className="lg:hidden flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-secondary/60 text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
          </div>
          </>}
        </div>


        {/* Mobile Nav Dropdown */}
        {mobileMenuOpen && (
          <nav id="mobile-navigation" ref={mobileMenuRef} aria-label="Mobile navigation" onBlur={(event) => {
            const nextFocus = event.relatedTarget;
            if (!nextFocus || (!event.currentTarget.contains(nextFocus) && nextFocus !== menuButtonRef.current)) setMobileMenuOpen(false);
          }} className="lg:hidden absolute left-0 top-full flex max-h-[calc(100dvh-var(--site-header-height))] w-full flex-col overflow-y-auto border-b border-primary/15 bg-background px-4 pb-8 pt-4 shadow-none">
            <button onClick={() => handleNav('top')} className={mobileNavRowClass}>Home <ArrowRight className="w-5 h-5 opacity-40" /></button>
            <button onClick={() => handleNav('stock')} className={mobileNavRowClass}>{websiteText(dealerConfig, "navigationStock")} <ArrowRight className="w-5 h-5 text-accent" />
            </button>
            {dealerConfig.testDriveBooking?.enabled && <button onClick={() => { setMobileMenuOpen(false); setLocation(testDriveHref); }} className={mobileNavRowClass}>{dealerConfig.bookViewing.ctaLabel} <CalendarDays className="h-5 w-5 text-accent" /></button>}
            {dealerConfig.partExchange?.enabled && <button onClick={() => handleNav('part-exchange')} className={mobileNavRowClass}>{websiteText(dealerConfig, "navigationPartExchange")} <ArrowRight className="w-5 h-5 opacity-40" /></button>}
            {dealerConfig.warranty?.enabled && <Link href="/warranty" onClick={() => setMobileMenuOpen(false)} aria-current={location === '/warranty' ? 'page' : undefined} className={mobileNavRowClass}>Warranty <ArrowRight className="w-5 h-5 opacity-40" /></Link>}
            {dealerConfig.delivery?.enabled && <button onClick={() => handleNav('delivery')} className={mobileNavRowClass}>Delivery <ArrowRight className="w-5 h-5 opacity-40" /></button>}
            <button
              onClick={() => { setMobileMenuOpen(false); setLocation('/saved'); }}
              data-testid="link-saved-cars-mobile"
              className={mobileNavRowClass}
            >
              <span className="flex items-center gap-3">
                Saved Cars
                {savedCount > 0 && (
                  <span className="grid h-6 min-w-[24px] place-items-center bg-accent px-1.5 font-display text-[12px] font-semibold text-accent-foreground rounded-md shadow-none">
                    {savedCount}
                  </span>
                )}
              </span>
              <Heart className={`w-5 h-5 text-accent ${savedCount > 0 ? 'fill-current' : ''}`} />
            </button>
            <button onClick={() => handleNav('about')} className={mobileNavRowClass}>Why Buy From Us <ArrowRight className="w-5 h-5 opacity-40" /></button>
            <Link href="/contact" onClick={() => setMobileMenuOpen(false)} aria-current={location === '/contact' ? 'page' : undefined} className={mobileNavRowClass}>{websiteText(dealerConfig, "navigationContact")} <ArrowRight className="w-5 h-5 opacity-40" /></Link>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4">
              {dealerConfig.contact.phone && (
                <a
                  href={`tel:${dealerConfig.contact.phone.replace(/[^0-9+]/g, '')}`}
                  className="flex min-h-11 items-center justify-center rounded-md border border-border px-3 text-primary hover:bg-secondary"
                  aria-label="Call Us"
                >
                  <span className="flex flex-col items-center gap-1 text-sm font-medium"><span className="flex items-center gap-2"><Phone className="h-4 w-4" aria-hidden="true" />Call Us</span><span className="text-xs font-normal">{formatPhoneDisplay(dealerConfig.contact.phone)}</span></span>
                </a>
              )}
              {whatsAppHref && (
                <a
                  href={whatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-center rounded-md border border-border px-3 text-primary hover:bg-secondary"
                >
                  <span className="flex items-center gap-2 text-sm font-medium"><MessageCircle className="h-4 w-4" /> WhatsApp</span>
                </a>
              )}
            </div>
          </nav>
        )}
      </header>}

      <main id="main-content" tabIndex={-1} className={`flex-1 w-full flex flex-col ${location === '/' || isStaff || graphiteWebsite ? '' : 'pt-[var(--site-header-height)]'}`}>
        {children}
      </main>

      {isCustomerTask && (
        <footer className="mt-auto border-t border-border bg-card px-4 py-6 sm:px-6" data-testid="customer-task-footer">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-8 gap-y-3 text-sm">
            <div><p className="font-semibold">{dealerConfig.identity.name}</p><p className="mt-1 text-muted-foreground">Questions? Call or email us.</p></div>
            <div className="flex flex-wrap items-center gap-x-5">
              {dealerConfig.contact.phone && <a className="text-link min-h-11" href={`tel:${dealerConfig.contact.phone.replace(/[^0-9+]/g, '')}`}>{formatPhoneDisplay(dealerConfig.contact.phone)}</a>}
              {dealerConfig.contact.email && <a className="text-link min-h-11 break-all" href={`mailto:${dealerConfig.contact.email}`}>Email us</a>}
              <PrivacyNoticeLink url={dealerConfig.legal.privacyUrl} className="text-link min-h-11" />
            </div>
          </div>
        </footer>
      )}
      {isCustomerWebsite && !isCustomerTask ? graphiteWebsite ? <DealerFooter settings={dealerConfig} enquiriesEnabled={publicEnquiriesEnabled} testDriveHref={testDriveHref} /> : websiteTemplate === 'autodeal' ? <CustomerFooter id="dealership-footer" settings={dealerConfig} testDriveHref={testDriveHref} enquiriesEnabled={publicEnquiriesEnabled} partExchangeHref={publicEnquiriesEnabled ? '/enquire?type=part_exchange' : '/contact'} /> : websiteTemplate === 'grand-touring' ? <ShowroomFooter settings={dealerConfig} enquiriesEnabled={publicEnquiriesEnabled} /> : <MultiHomeFooter settings={dealerConfig} enquiriesEnabled={publicEnquiriesEnabled} isHomepage={isHomePage} /> : !isStaff && !isCustomerTask && <CustomerFooter settings={footerSettings} testDriveHref={testDriveHref} enquiriesEnabled={publicEnquiriesEnabled} />}
      <div data-home-scroll-spacer aria-hidden="true" className="bg-primary" />

    </div>
    </AbazaDesign.Provider>
  );
}
