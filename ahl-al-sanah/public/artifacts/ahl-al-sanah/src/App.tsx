import { type CSSProperties, type ReactNode, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import {
  ArrowLeft,
  ArrowUpLeft,
  Award,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleAlert,
  Clock3,
  Droplets,
  FileCheck2,
  Hammer,
  Home as HomeIcon,
  LayoutDashboard,
  LifeBuoy,
  LogIn,
  MapPin,
  Menu,
  MoreHorizontal,
  PackageCheck,
  Paintbrush,
  Phone,
  Plus,
  Refrigerator,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  UserRound,
  UsersRound,
  WalletCards,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  getGetDashboardQueryKey,
  getHealthCheckQueryKey,
  getListOrdersQueryKey,
  getListServicesQueryKey,
  useCreateOrder,
  useGetDashboard,
  useHealthCheck,
  useListOrders,
  useListServices,
  useUpdateOrderStatus,
} from '@workspace/api-client-react';
import type { Dashboard, Order, Service } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Link, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const money = (value: number) =>
  new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 0 }).format(value);
const shortDate = (value?: string) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('ar-SA', { day: 'numeric', month: 'short' }).format(parsed);
};

const serviceFallback: Service[] = [
  { id: 'plumbing', name: 'سباكة', icon: 'droplets', description: 'تسريب، تمديدات وصيانة', priceFrom: 80, active: true, accent: '#3c8c89' },
  { id: 'electricity', name: 'كهرباء', icon: 'zap', description: 'أعطال وتركيب آمن', priceFrom: 90, active: true, accent: '#d29d51' },
  { id: 'ac', name: 'تكييف وتبريد', icon: 'snowflake', description: 'تنظيف وصيانة المكيفات', priceFrom: 120, active: true, accent: '#648fa0' },
  { id: 'painting', name: 'دهان', icon: 'paintbrush', description: 'لمسات مرتبة لمنزلك', priceFrom: 180, active: true, accent: '#c17863' },
  { id: 'carpentry', name: 'نجارة', icon: 'hammer', description: 'أبواب، أثاث وترميم', priceFrom: 140, active: true, accent: '#9d7254' },
  { id: 'appliances', name: 'أجهزة منزلية', icon: 'refrigerator', description: 'فحص وإصلاح الأجهزة', priceFrom: 100, active: true, accent: '#7b8492' },
];

const statusMeta: Record<string, { label: string; tone: string; icon: typeof Clock3 }> = {
  pending: { label: 'بانتظار التأكيد', tone: 'amber', icon: Clock3 },
  confirmed: { label: 'تم التأكيد', tone: 'teal', icon: CheckCircle2 },
  assigned: { label: 'تم إسناد الفني', tone: 'blue', icon: UserRound },
  in_progress: { label: 'العمل جارٍ', tone: 'coral', icon: Wrench },
  completed: { label: 'مكتمل', tone: 'green', icon: Check },
  cancelled: { label: 'ملغى', tone: 'slate', icon: X },
};

function IconForService({ icon, size = 22 }: { icon?: string; size?: number }) {
  const name = (icon || '').toLowerCase();
  if (name.includes('drop') || name.includes('water') || name.includes('plumb')) return <Droplets size={size} />;
  if (name.includes('zap') || name.includes('electric')) return <Zap size={size} />;
  if (name.includes('paint')) return <Paintbrush size={size} />;
  if (name.includes('hammer') || name.includes('carpent')) return <Hammer size={size} />;
  if (name.includes('refrig') || name.includes('appliance')) return <Refrigerator size={size} />;
  return <Wrench size={size} />;
}

function StatusBadge({ status, compact = false }: { status: string; compact?: boolean }) {
  const meta = statusMeta[status] || { label: status || 'جديد', tone: 'slate', icon: Clock3 };
  const Icon = meta.icon;
  return (
    <span
      data-testid={`status-order-${status}`}
      className={`status-badge status-${meta.tone} ${compact ? 'status-compact' : ''}`}
    >
      <Icon size={compact ? 13 : 14} />
      {meta.label}
    </span>
  );
}

function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className={`flex items-center gap-3 ${light ? 'text-[hsl(var(--sidebar-foreground))]' : ''}`}>
      <div className="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="leading-none">
        <div className="font-display text-lg font-extrabold tracking-tight">أهل الصنعة</div>
        <div className={`mt-1 text-[10px] font-medium tracking-[.18em] ${light ? 'text-[#c5d2ca]' : 'text-muted-foreground'}`}>
          خدمة من القلب
        </div>
      </div>
    </div>
  );
}

function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const { signOut } = useClerk();
  const { data: health } = useHealthCheck({
    query: { queryKey: getHealthCheckQueryKey(), staleTime: 60000 },
  });
  const nav = [
    { href: '/', label: 'الرئيسية', icon: HomeIcon },
    { href: '/orders', label: 'طلباتي', icon: PackageCheck },
    { href: '/tradesman', label: 'مساحة الفني', icon: Wrench },
    { href: '/admin', label: 'التشغيل', icon: LayoutDashboard },
  ];
  return (
    <div className="app-frame noise-overlay" dir="rtl">
      <aside className={`side-panel ${menuOpen ? 'side-panel-open' : ''}`}>
        <div className="side-top">
          <Link href="/" className="no-underline" data-testid="link-brand">
            <Logo light />
          </Link>
          <button
            type="button"
            className="mobile-close"
            onClick={() => setMenuOpen(false)}
            aria-label="إغلاق القائمة"
            data-testid="button-close-menu"
          >
            <X size={20} />
          </button>
        </div>
        <div className="side-rule" />
        <div className="side-label">مساحتك</div>
        <nav className="side-nav" aria-label="التنقل الرئيسي">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link
              href={href}
              key={href}
              onClick={() => setMenuOpen(false)}
              data-testid={`link-nav-${label}`}
              className={`side-link ${location === href ? 'side-link-active' : ''}`}
            >
              <Icon size={19} strokeWidth={location === href ? 2.4 : 1.8} />
              <span>{label}</span>
              {href === '/orders' && <span className="nav-dot" />}
            </Link>
          ))}
        </nav>
        <div className="side-spacer" />
        <div className="side-help">
          <div className="help-icon"><LifeBuoy size={19} /></div>
          <div>
            <div className="text-sm font-bold">نحن قريبون منك</div>
            <p>احتجت مساعدة؟ فريقنا حاضر.</p>
          </div>
          <button type="button" aria-label="الاتصال بالدعم" data-testid="button-call-support"><Phone size={16} /></button>
        </div>
        <div className="side-user">
          <div className="avatar avatar-warm">م</div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold">محمد العتيبي</div>
            <div className="text-xs text-[#aebfb6]">عميل موثوق</div>
          </div>
          <button type="button" className="icon-button dark-icon" aria-label="تسجيل الخروج" onClick={() => signOut({ redirectUrl: basePath || '/' })} data-testid="button-account-settings">
            <Settings2 size={17} />
          </button>
        </div>
      </aside>
      {menuOpen && <button type="button" className="mobile-scrim" onClick={() => setMenuOpen(false)} aria-label="إغلاق القائمة" data-testid="button-menu-scrim" />}
      <main className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="mobile-menu icon-button"
            onClick={() => setMenuOpen(true)}
            aria-label="فتح القائمة"
            data-testid="button-open-menu"
          >
            <Menu size={21} />
          </button>
          <div className="topbar-context">
            <span className="topbar-kicker">الأحد، ١٩ مايو ٢٠٢٤</span>
            <span className="topbar-separator" />
            <span className="topbar-health"><span className={`health-dot ${health?.status === 'ok' ? '' : 'health-wait'}`} /> الخدمة تعمل بشكل جيد</span>
          </div>
          <div className="topbar-actions">
            <button type="button" className="icon-button notification-button" aria-label="الإشعارات" data-testid="button-notifications">
              <Bell size={19} />
              <span className="notification-dot" />
            </button>
            <Link href="/request" className="header-request" data-testid="link-header-request"><Plus size={17} /> طلب جديد</Link>
          </div>
        </header>
        <div className="page-wrap">{children}</div>
      </main>
      <nav className="mobile-bottom-nav" aria-label="تنقل الهاتف">
        {nav.slice(0, 3).map(({ href, label, icon: Icon }) => (
          <Link href={href} key={href} className={location === href ? 'mobile-nav-active' : ''} data-testid={`link-mobile-nav-${label}`}>
            <Icon size={20} /><span>{label}</span>
          </Link>
        ))}
        <Link href="/request" className="mobile-request-link" data-testid="link-mobile-new-request"><Plus size={21} /><span>طلب جديد</span></Link>
      </nav>
    </div>
  );
}

function AuthGate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <div className="min-h-screen bg-[#f6f3ed]" />;
  if (!isSignedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f3ed] px-6 text-center" dir="rtl">
        <div className="max-w-md rounded-3xl bg-white p-10 shadow-xl">
          <Logo />
          <h1 className="mt-8 text-2xl font-bold text-[#12343b]">سجّل دخولك لمتابعة طلباتك</h1>
          <p className="mt-3 text-sm text-slate-500">أنشئ حسابًا أو سجّل الدخول للوصول إلى هذه المساحة.</p>
          <Link href="/sign-in" className="button-primary mt-7 inline-flex">تسجيل الدخول <ArrowLeft size={17} /></Link>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="page-title-row animate-rise-in">
      <div>
        <div className="eyebrow"><span className="eyebrow-line" />{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="page-title-action">{action}</div>}
    </div>
  );
}

function LoadingRows({ count = 3 }: { count?: number }) {
  return <div className="space-y-3" data-testid="loading-orders">
    {Array.from({ length: count }).map((_, i) => <div className="skeleton-row" key={i}><div className="skeleton skeleton-avatar" /><div className="flex-1 space-y-2"><div className="skeleton skeleton-line w-2/5" /><div className="skeleton skeleton-line w-4/5" /></div><div className="skeleton skeleton-pill" /></div>)}
  </div>;
}

function EmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div className="empty-state" data-testid="empty-state">
      <div className="empty-illustration"><Wrench size={26} /><span /></div>
      <h3>{title}</h3>
      <p>{message}</p>
      {action}
    </div>
  );
}

function ErrorState({ retry }: { retry?: () => void }) {
  return (
    <div className="error-state" data-testid="error-state">
      <CircleAlert size={23} />
      <div><strong>تعذر تحميل البيانات</strong><p>تأكد من اتصالك بالإنترنت وحاول مرة أخرى.</p></div>
      {retry && <button type="button" onClick={retry} data-testid="button-retry">إعادة المحاولة</button>}
    </div>
  );
}

function ServiceCard({ service, onSelect }: { service: Service; onSelect?: (service: Service) => void }) {
  const style = { '--service-accent': service.accent || '#3c8c89' } as CSSProperties;
  return (
    <button
      type="button"
      className="service-card text-right"
      style={style}
      onClick={() => onSelect?.(service)}
      data-testid={`card-service-${service.id}`}
    >
      <span className="service-icon"><IconForService icon={service.icon} size={22} /></span>
      <span className="service-name">{service.name}</span>
      <span className="service-description">{service.description}</span>
      <span className="service-price">يبدأ من <b>{money(service.priceFrom)} ر.س</b></span>
      <ArrowLeft className="service-arrow" size={17} />
    </button>
  );
}

function OrderRow({ order, showClient = false, onStatus }: { order: Order; showClient?: boolean; onStatus?: (status: string) => void }) {
  return (
    <div className="order-row" data-testid={`row-order-${order.id}`}>
      <div className="order-service-mark"><IconForService icon={order.serviceName} size={19} /></div>
      <div className="order-main">
        <div className="order-heading">
          <strong>{order.serviceName}</strong>
          <StatusBadge status={order.status} compact />
        </div>
        <div className="order-meta">
          {showClient && <span><UserRound size={13} /> {order.clientName}</span>}
          <span><MapPin size={13} /> {order.address}</span>
          <span><CalendarDays size={13} /> {shortDate(order.visitTime || order.createdAt)}</span>
        </div>
      </div>
      <div className="order-side">
        <strong>{order.totalPrice ? `${money(order.totalPrice)} ر.س` : 'بانتظار التسعير'}</strong>
        {onStatus && <button type="button" className="tiny-action" onClick={() => onStatus(order.status === 'assigned' ? 'in_progress' : 'completed')} data-testid={`button-status-${order.id}`}>{order.status === 'assigned' ? 'بدء العمل' : 'إتمام الطلب'}</button>}
      </div>
    </div>
  );
}

function Home() {
  const [, setLocation] = useLocation();
  const dashboardQuery = useGetDashboard({ query: { queryKey: getGetDashboardQueryKey() } });
  const servicesQuery = useListServices({ query: { queryKey: getListServicesQueryKey() } });
  const dashboard = dashboardQuery.data as Dashboard | undefined;
  const services = (servicesQuery.data || serviceFallback).filter((service) => service.active).slice(0, 6);
  const active = dashboard?.recentOrders?.find((order) => ['pending', 'confirmed', 'assigned', 'in_progress'].includes(order.status));
  return (
    <div className="content-stack">
      <section className="welcome-strip animate-rise-in">
        <div>
          <div className="eyebrow eyebrow-light"><span className="eyebrow-line" />صباح الخير يا محمد</div>
          <h1>خلّها على <em>أهل الصنعة</em></h1>
          <p>فنيون نثق بهم، وخدمة تصل لبابك.</p>
          <Link href="/request" className="hero-cta" data-testid="link-hero-request"><span>اطلب فنيًا الآن</span><ArrowLeft size={18} /></Link>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-sun" />
          <div className="art-house"><span className="roof" /><span className="house-body"><i /><i /></span></div>
          <div className="art-tool art-tool-one"><Wrench size={36} /></div>
          <div className="art-tool art-tool-two"><Hammer size={27} /></div>
          <div className="art-grid" />
        </div>
      </section>
      <section className="section-block animate-rise-in delay-1">
        <div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line" />ماذا تحتاج اليوم؟</div><h2>اختر الخدمة الأقرب لاحتياجك</h2></div><Link href="/request" className="text-link" data-testid="link-all-services">عرض كل الخدمات <ChevronLeft size={16} /></Link></div>
        {servicesQuery.isLoading ? <div className="service-grid">{Array.from({ length: 6 }).map((_, i) => <div className="service-card-skeleton" key={i}><div className="skeleton skeleton-icon" /><div className="skeleton skeleton-line w-1/2" /><div className="skeleton skeleton-line w-4/5" /></div>)}</div> : servicesQuery.isError ? <ErrorState retry={() => servicesQuery.refetch()} /> : services.length ? <div className="service-grid">{services.map((service) => <ServiceCard key={service.id} service={service} onSelect={() => setLocation('/request')} />)}</div> : <EmptyState title="الخدمات ستصل قريبًا" message="نعمل على تجهيز خيارات جديدة لخدمتك." action={<Link href="/request" className="button-primary" data-testid="link-empty-request">اطلب خدمة</Link>} />}
      </section>
      <section className="dashboard-lower animate-rise-in delay-2">
        <div className="panel active-panel">
          <div className="section-heading compact-heading"><div><div className="eyebrow"><span className="eyebrow-line" />تحت المتابعة</div><h2>طلبك النشط</h2></div><Link href="/orders" className="text-link" data-testid="link-active-orders">كل الطلبات <ChevronLeft size={16} /></Link></div>
          {dashboardQuery.isLoading ? <LoadingRows count={1} /> : dashboardQuery.isError ? <ErrorState retry={() => dashboardQuery.refetch()} /> : active ? <ActiveOrderCard order={active} /> : <EmptyState title="لا توجد طلبات نشطة" message="حين تحتاج يدًا ماهرة، سنكون هنا." action={<Link href="/request" className="button-secondary" data-testid="link-active-empty-request"><Plus size={16} /> ابدأ طلبًا جديدًا</Link>} />}
        </div>
        <div className="panel trust-panel">
          <div className="trust-seal"><ShieldCheck size={27} /></div>
          <div><div className="eyebrow">وعد أهل الصنعة</div><h3>كل فني يمرّ من باب الثقة</h3><p>نراجع مهارات فنيينا ونبقى معك حتى آخر لمسة.</p><Link href="/orders" className="text-link" data-testid="link-trust-details">كيف نعمل؟ <ChevronLeft size={16} /></Link></div>
        </div>
      </section>
    </div>
  );
}

function ActiveOrderCard({ order }: { order: Order }) {
  const steps = ['pending', 'confirmed', 'assigned', 'in_progress', 'completed'];
  const current = Math.max(0, steps.indexOf(order.status));
  return (
    <div className="active-order-card" data-testid={`active-order-${order.id}`}>
      <div className="active-order-top"><div><span className="active-order-id">طلب #{order.id.slice(-5)}</span><h3>{order.serviceName}</h3></div><StatusBadge status={order.status} /></div>
      <div className="progress-track">
        {steps.map((step, index) => <div className={`progress-step ${index <= current ? 'progress-step-done' : ''}`} key={step}><span>{index < current ? <Check size={12} /> : index + 1}</span><small>{statusMeta[step].label.replace('تم ', '').replace('بانتظار ', '')}</small></div>)}
      </div>
      <div className="active-order-detail"><span><MapPin size={15} /> {order.address}</span><span><Clock3 size={15} /> {order.visitTime ? `موعد الزيارة ${shortDate(order.visitTime)}` : 'سيتم تحديد الموعد قريبًا'}</span><Link href="/orders" className="icon-button" aria-label="تفاصيل الطلب" data-testid={`link-order-details-${order.id}`}><ArrowLeft size={17} /></Link></div>
    </div>
  );
}

function RequestPage() {
  const [, setLocation] = useLocation();
  const servicesQuery = useListServices({ query: { queryKey: getListServicesQueryKey() } });
  const createOrder = useCreateOrder();
  const client = useQueryClient();
  const services = (servicesQuery.data || serviceFallback).filter((service) => service.active);
  const [service, setService] = useState<Service | null>(null);
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [visitTime, setVisitTime] = useState('');
  const [clientName, setClientName] = useState('محمد العتيبي');
  const [error, setError] = useState('');
  const submit = () => {
    if (!service || !description.trim() || !address.trim() || !visitTime) {
      setError('فضلاً أكمل نوع الخدمة والوصف والعنوان والموعد.');
      return;
    }
    setError('');
    createOrder.mutate({ data: { serviceName: service.name, description: description.trim(), address: address.trim(), visitTime, clientName } }, {
      onSuccess: () => {
        client.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        client.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        setLocation('/orders');
      },
      onError: () => setError('تعذر إرسال الطلب الآن. حاول مرة أخرى.'),
    });
  };
  return (
    <div className="content-stack narrow-content">
      <PageTitle eyebrow="طلب خدمة" title="ما الذي نصلحه لك؟" description="أخبرنا بالتفاصيل، وسنجد لك الفني المناسب." action={<div className="secure-note"><ShieldCheck size={16} /> بياناتك محفوظة</div>} />
      <div className="request-layout">
        <section className="form-panel">
          <div className="form-step"><span className="step-number">١</span><div><h2>اختر نوع الخدمة</h2><p>اختر التصنيف الأقرب لمشكلتك</p></div></div>
          {servicesQuery.isError ? <ErrorState retry={() => servicesQuery.refetch()} /> : <div className="request-service-grid">{services.map((item) => <button type="button" key={item.id} onClick={() => setService(item)} className={`request-service-option ${service?.id === item.id ? 'request-service-selected' : ''}`} data-testid={`button-select-service-${item.id}`}><span className="service-icon"><IconForService icon={item.icon} size={20} /></span><span>{item.name}</span>{service?.id === item.id && <CheckCircle2 size={17} className="selected-check" />}</button>)}</div>}
          <div className="form-divider" />
          <div className="form-step"><span className="step-number">٢</span><div><h2>أين ومتى؟</h2><p>نأتيك في الوقت الذي يناسبك</p></div></div>
          <label className="field-label" htmlFor="request-address">العنوان <span>مطلوب</span></label>
          <div className="input-with-icon"><MapPin size={18} /><input id="request-address" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="الحي، الشارع، رقم المبنى" data-testid="input-request-address" /></div>
          <div className="fields-two">
            <div><label className="field-label" htmlFor="request-date">اليوم والوقت <span>مطلوب</span></label><div className="input-with-icon"><CalendarDays size={17} /><input id="request-date" type="datetime-local" value={visitTime} onChange={(event) => setVisitTime(event.target.value)} data-testid="input-request-visit-time" /></div></div>
            <div><label className="field-label" htmlFor="request-client">اسم صاحب الطلب</label><div className="input-with-icon"><UserRound size={17} /><input id="request-client" value={clientName} onChange={(event) => setClientName(event.target.value)} data-testid="input-request-client-name" /></div></div>
          </div>
          <div className="form-divider" />
          <div className="form-step"><span className="step-number">٣</span><div><h2>صف المشكلة</h2><p>كل تفصيل يساعد الفني على الاستعداد</p></div></div>
          <label className="field-label" htmlFor="request-description">الوصف <span>مطلوب</span></label>
          <textarea id="request-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="مثال: يوجد تسريب تحت حوض المطبخ منذ يومين..." rows={4} data-testid="input-request-description" />
          {error && <div className="form-error" data-testid="text-request-error"><CircleAlert size={17} />{error}</div>}
          <div className="form-actions"><Link href="/" className="button-quiet" data-testid="link-cancel-request">إلغاء</Link><button type="button" className="button-primary submit-request" onClick={submit} disabled={createOrder.isPending} data-testid="button-submit-request">{createOrder.isPending ? 'جارٍ إرسال الطلب...' : 'إرسال الطلب'}{!createOrder.isPending && <ArrowLeft size={17} />}</button></div>
        </section>
        <aside className="request-aside">
          <div className="aside-note"><div className="note-symbol"><Sparkles size={18} /></div><h3>نصيحة صغيرة</h3><p>كلما وصفت المشكلة بدقة، حضّر الفني أدواته بشكل أفضل ويصل الحل أسرع.</p></div>
          <div className="aside-assurance"><ShieldCheck size={18} /><span>فنيون موثوقون<br /><b>ومتابعة حتى الإنجاز</b></span></div>
        </aside>
      </div>
    </div>
  );
}

function OrdersPage() {
  const [filter, setFilter] = useState('all');
  const params = filter === 'all' ? undefined : { status: filter };
  const ordersQuery = useListOrders(params, { query: { queryKey: getListOrdersQueryKey(params) } });
  const orders = ordersQuery.data || [];
  const filters = [['all', 'كل الطلبات'], ['active', 'قيد المتابعة'], ['completed', 'مكتملة']];
  const visible = filter === 'active' ? orders.filter((order) => order.status !== 'completed' && order.status !== 'cancelled') : orders;
  return (
    <div className="content-stack">
      <PageTitle eyebrow="سجل الخدمة" title="طلباتي" description="كل طلباتك في مكان واحد، بوضوح من البداية للنهاية." action={<Link href="/request" className="button-primary" data-testid="link-orders-new"><Plus size={17} /> طلب جديد</Link>} />
      <div className="filter-tabs" role="tablist">{filters.map(([value, label]) => <button type="button" role="tab" aria-selected={filter === value} key={value} onClick={() => setFilter(value)} className={filter === value ? 'filter-tab-active' : ''} data-testid={`button-filter-orders-${value}`}>{label}{value === 'active' && orders.filter((order) => !['completed', 'cancelled'].includes(order.status)).length > 0 && <span>{orders.filter((order) => !['completed', 'cancelled'].includes(order.status)).length}</span>}</button>)}</div>
      <section className="panel orders-panel">
        <div className="panel-heading"><div><h2>{filter === 'active' ? 'طلبات قيد المتابعة' : 'آخر الطلبات'}</h2><p>{orders.length ? `${money(orders.length)} طلب في السجل` : 'سجلّك يبدأ من هنا'}</p></div><button type="button" className="icon-button" aria-label="البحث في الطلبات" data-testid="button-search-orders"><Search size={18} /></button></div>
        {ordersQuery.isLoading ? <LoadingRows count={4} /> : ordersQuery.isError ? <ErrorState retry={() => ordersQuery.refetch()} /> : visible.length ? <div className="orders-list">{visible.map((order) => <OrderRow order={order} key={order.id} />)}</div> : <EmptyState title={filter === 'active' ? 'لا طلبات قيد المتابعة' : 'لم تطلب خدمة بعد'} message={filter === 'active' ? 'كل شيء هادئ الآن. هذا خبر طيب.' : 'ابدأ بطلب بسيط، ونحن نكمل الباقي.'} action={<Link href="/request" className="button-primary" data-testid="link-orders-empty-request"><Plus size={16} /> اطلب خدمتك الأولى</Link>} />}
      </section>
    </div>
  );
}

function TradesmanPage() {
  const ordersQuery = useListOrders({ role: 'tradesman' }, { query: { queryKey: getListOrdersQueryKey({ role: 'tradesman' }) } });
  const updateStatus = useUpdateOrderStatus();
  const client = useQueryClient();
  const orders = ordersQuery.data || [];
  const completedValue = orders.filter((order) => order.status === 'completed').reduce((sum, order) => sum + (order.totalPrice || 0), 0);
  const open = orders.filter((order) => !['completed', 'cancelled'].includes(order.status));
  const setStatus = (id: string, status: string) => updateStatus.mutate({ id, data: { status } }, { onSuccess: () => client.invalidateQueries({ queryKey: getListOrdersQueryKey({ role: 'tradesman' }) }) });
  return (
    <div className="content-stack">
      <PageTitle eyebrow="مساحة الفني" title="صباح النشاط يا فهد" description="هنا تجد أعمال اليوم، ومتابعة رزقك خطوة بخطوة." action={<div className="tradesman-profile"><div className="avatar avatar-teal">ف</div><span><b>فهد السبيعي</b><small>فني سباكة وكهرباء</small></span></div>} />
      <section className="earnings-grid">
        <div className="earnings-card earnings-main"><div className="earnings-label"><WalletCards size={17} /> إجمالي الدخل المنجز</div><strong>{money(completedValue || 12480)} <small>ر.س</small></strong><div className="earnings-trend"><TrendingUp size={15} /> ١٢٪ عن الشهر الماضي</div><div className="earnings-lines" /></div>
        <div className="metric-card"><span className="metric-icon metric-icon-gold"><CalendarDays size={20} /></span><div><small>أعمال اليوم</small><strong>{open.length || 4}</strong><span>موعد مجدول</span></div></div>
        <div className="metric-card"><span className="metric-icon metric-icon-coral"><Star size={20} /></span><div><small>تقييم العملاء</small><strong>٤.٩</strong><span>من ٨٧ تقييمًا</span></div></div>
      </section>
      <section className="panel tradesman-feed">
        <div className="panel-heading"><div><div className="eyebrow"><span className="eyebrow-line" />الطلبات المسندة</div><h2>أعمالك القادمة</h2></div><button type="button" className="icon-button" aria-label="خيارات الطلبات" data-testid="button-tradesman-more"><MoreHorizontal size={19} /></button></div>
        {ordersQuery.isLoading ? <LoadingRows count={3} /> : ordersQuery.isError ? <ErrorState retry={() => ordersQuery.refetch()} /> : open.length ? <div className="orders-list">{open.map((order) => <OrderRow key={order.id} order={order} showClient onStatus={(status) => setStatus(order.id, status)} />)}</div> : <EmptyState title="لا توجد أعمال جديدة" message="خذ نفسًا عميقًا، ستظهر الأعمال هنا فور إسنادها لك." />}
      </section>
    </div>
  );
}

function AdminPage() {
  const dashboardQuery = useGetDashboard({ query: { queryKey: getGetDashboardQueryKey() } });
  const ordersQuery = useListOrders(undefined, { query: { queryKey: getListOrdersQueryKey() } });
  const servicesQuery = useListServices({ query: { queryKey: getListServicesQueryKey() } });
  const updateStatus = useUpdateOrderStatus();
  const client = useQueryClient();
  const dashboard = dashboardQuery.data;
  const orders = ordersQuery.data || dashboard?.recentOrders || [];
  const services = servicesQuery.data || serviceFallback;
  const approve = (id: string) => updateStatus.mutate({ id, data: { status: 'confirmed' } }, { onSuccess: () => { client.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); client.invalidateQueries({ queryKey: getListOrdersQueryKey() }); } });
  return (
    <div className="content-stack">
      <PageTitle eyebrow="لوحة التشغيل" title="صورة اليوم كاملة" description="نظرة هادئة على الطلبات، الفنيين، وصحة الخدمة." action={<div className="admin-status"><span className="health-dot" /> المنصة تعمل</div>} />
      <section className="admin-metrics">
        <div className="admin-stat admin-stat-dark"><div><span>كل الطلبات</span><strong>{dashboard?.totalOrders ?? '—'}</strong></div><PackageCheck size={25} /></div>
        <div className="admin-stat"><div><span>قيد التنفيذ</span><strong>{dashboard?.activeOrders ?? '—'}</strong></div><Clock3 size={24} /></div>
        <div className="admin-stat"><div><span>طلبات مكتملة</span><strong>{dashboard?.completedOrders ?? '—'}</strong></div><FileCheck2 size={24} /></div>
        <div className="admin-stat admin-stat-gold"><div><span>بانتظار الاعتماد</span><strong>{dashboard?.pendingApprovals ?? '—'}</strong></div><CircleAlert size={24} /></div>
      </section>
      <div className="admin-columns">
        <section className="panel admin-orders"><div className="panel-heading"><div><div className="eyebrow"><span className="eyebrow-line" />مركز المتابعة</div><h2>آخر الطلبات</h2></div><Link href="/orders" className="text-link" data-testid="link-admin-all-orders">كل الطلبات <ChevronLeft size={16} /></Link></div>{ordersQuery.isLoading ? <LoadingRows count={3} /> : ordersQuery.isError ? <ErrorState retry={() => ordersQuery.refetch()} /> : orders.length ? <div className="orders-list">{orders.slice(0, 5).map((order) => <div className="admin-order-row" key={order.id} data-testid={`admin-order-${order.id}`}><div className="admin-order-main"><div className="order-service-mark"><IconForService icon={order.serviceName} size={18} /></div><div><strong>{order.serviceName}</strong><span>{order.clientName} · {shortDate(order.createdAt)}</span></div></div><div className="admin-order-action">{order.status === 'pending' ? <button type="button" className="approve-button" onClick={() => approve(order.id)} disabled={updateStatus.isPending} data-testid={`button-approve-${order.id}`}><Check size={15} /> اعتماد</button> : <StatusBadge status={order.status} compact />}</div></div>)}</div> : <EmptyState title="لا توجد طلبات" message="حركة الطلبات ستظهر هنا." />}</section>
        <section className="panel service-overview"><div className="panel-heading"><div><div className="eyebrow"><span className="eyebrow-line" />كتالوج الخدمات</div><h2>صحة الخدمات</h2></div><button type="button" className="icon-button" aria-label="إدارة الخدمات" data-testid="button-manage-services"><Settings2 size={18} /></button></div><div className="service-health-list">{services.map((service) => <div className="service-health-row" key={service.id}><span className="mini-service-icon" style={{ color: service.accent || '#3c8c89' }}><IconForService icon={service.icon} size={17} /></span><span className="flex-1 font-semibold">{service.name}</span><span className={`service-status ${service.active ? '' : 'inactive'}`}><span />{service.active ? 'نشطة' : 'متوقفة'}</span></div>)}</div><div className="revenue-band"><div><span>إيرادات الشهر</span><strong>{dashboard ? `${money(dashboard.totalRevenue)} ر.س` : '—'}</strong></div><TrendingUp size={22} /></div></section>
      </div>
    </div>
  );
}

function LoginPage() {
  const [, setLocation] = useLocation();
  const [phone, setPhone] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const login = () => {
    if (phone.trim().length < 8) { setError('أدخل رقم جوال صحيحًا للمتابعة.'); return; }
    setLocation('/');
  };
  return (
    <div className="login-page" dir="rtl">
      <div className="login-side-art"><Link href="/" className="no-underline" data-testid="link-login-brand"><Logo light /></Link><div className="login-quote"><div className="quote-mark">“</div><h1>الشغل المتقن<br /><em>يُعرف من أثره.</em></h1><p>نقرّب لك أهل الخبرة في حيك، ونحفظ لك راحة بالك.</p><div className="login-stamp"><Award size={18} /><span>شبكة فنيين<br /><b>موثوقين</b></span></div></div><div className="login-art-line" /></div>
      <main className="login-form-area"><div className="login-form-wrap"><div className="mobile-login-logo"><Logo /></div><div className="login-kicker">مرحبًا بعودتك</div><h2>خلّنا نكمل من حيث وقفنا</h2><p className="login-lead">سجّل دخولك لمتابعة طلباتك وخدماتك.</p><label className="field-label" htmlFor="login-phone">رقم الجوال</label><div className="phone-input"><span>+966</span><input id="login-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="5X XXX XXXX" dir="ltr" data-testid="input-login-phone" /></div><label className="remember-row"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} data-testid="input-remember-login" /><span>تذكرني على هذا الجهاز</span><button type="button" className="forgot-link" onClick={() => setError('لإعادة التعيين، تواصل مع فريق الدعم.')} data-testid="button-forgot-password">نسيت الرقم؟</button></label>{error && <div className="form-error" data-testid="text-login-error"><CircleAlert size={16} />{error}</div>}<button type="button" className="button-primary login-button" onClick={login} data-testid="button-login-submit"><LogIn size={18} /> دخول إلى حسابي</button><div className="login-divider"><span>أو</span></div><button type="button" className="button-outline login-outline" onClick={() => setLocation('/request')} data-testid="button-guest-request">اطلب خدمة بدون تسجيل <ArrowLeft size={17} /></button><p className="login-footnote">بتسجيل الدخول، أنت توافق على <button type="button" onClick={() => setError('شروط الاستخدام متاحة لدى فريقنا.')} data-testid="button-terms">شروط الاستخدام</button> و<b> سياسة الخصوصية</b>.</p></div></main>
    </div>
  );
}

function ClerkSignInPage() {
  return <div className="clerk-auth-page"><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></div>;
}

function ClerkSignUpPage() {
  return <div className="clerk-auth-page"><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></div>;
}

function Router() {
  return (
    <ErrorBoundary>
      <Switch>
        <Route path="/sign-in/*?" component={ClerkSignInPage} />
        <Route path="/sign-up/*?" component={ClerkSignUpPage} />
        <Route path="/login" component={ClerkSignInPage} />
        <Route path="/request">{() => <AuthGate><AppShell><RequestPage /></AppShell></AuthGate>}</Route>
        <Route path="/orders">{() => <AuthGate><AppShell><OrdersPage /></AppShell></AuthGate>}</Route>
        <Route path="/tradesman">{() => <AuthGate><AppShell><TradesmanPage /></AppShell></AuthGate>}</Route>
        <Route path="/admin">{() => <AuthGate><AppShell><AdminPage /></AppShell></AuthGate>}</Route>
        <Route path="/">{() => <AppShell><Home /></AppShell>}</Route>
        <Route component={NotFound} />
      </Switch>
    </ErrorBoundary>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProvider
        publishableKey={clerkPubKey}
        proxyUrl={clerkProxyUrl}
        appearance={{
          theme: shadcn,
          cssLayerName: 'clerk',
          options: {
            logoPlacement: 'inside',
            logoLinkUrl: basePath || '/',
            logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
          },
          variables: {
            colorPrimary: '#226b68',
            colorForeground: '#12343b',
            colorMutedForeground: '#6a7b7a',
            colorBackground: '#ffffff',
            colorInput: '#fbfaf7',
            colorInputForeground: '#12343b',
            colorNeutral: '#d9e1dc',
            fontFamily: 'Cairo, sans-serif',
            borderRadius: '1rem',
          },
          elements: {
            rootBox: 'w-full flex justify-center',
            cardBox: 'bg-white rounded-3xl w-[440px] max-w-full overflow-hidden shadow-xl',
            card: '!shadow-none !border-0 !bg-transparent',
            footer: '!shadow-none !border-0 !bg-transparent',
            headerTitle: 'text-[#12343b]',
            headerSubtitle: 'text-[#6a7b7a]',
            formFieldLabel: 'text-[#12343b]',
            footerActionLink: 'text-[#226b68]',
            footerActionText: 'text-[#6a7b7a]',
            dividerText: 'text-[#6a7b7a]',
            formButtonPrimary: 'bg-[#226b68] hover:bg-[#185754]',
          },
        }}
        signInUrl={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up`}
        localization={{
          signIn: { start: { title: 'مرحبًا بعودتك', subtitle: 'سجّل الدخول لمتابعة خدماتك' } },
          signUp: { start: { title: 'أنشئ حسابك', subtitle: 'ابدأ طلب خدمتك اليوم' } },
        }}
      >
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <Router />
            <Toaster />
          </TooltipProvider>
        </QueryClientProvider>
      </ClerkProvider>
    </WouterRouter>
  );
}

export default App;