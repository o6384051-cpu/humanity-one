'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLanguage, translateText } from '../components/LanguageProvider';
import { Home, Bot, FolderKanban, CheckSquare, BookOpen, BarChart3, Settings, Search, Bell, Mail, Sun, Leaf, CheckCircle2, Users, Lightbulb, Send, ShieldCheck, HeartHandshake, BadgeInfo, Menu, X, MapPinned } from 'lucide-react';

export default function Dashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const { language } = useLanguage();
  const tx = (value: string) => translateText(value, language);
  const tr = (ar: string, en: string) => language === 'ar' ? ar : en;
  const [searchQuery, setSearchQuery] = useState('');
  const [assistantQuery, setAssistantQuery] = useState('');
  const [lightMode, setLightMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const serviceRoutes = ['/ai-core', '/agents', '/memory', '/admin', '/mail', '/verified-sources', '/organizations', '/fees', '/jobs', '/personal-plan', '/resume', '/small-business', '/projects', '/tasks', '/knowledge', '/analytics'];
  const [servicesOpen, setServicesOpen] = useState(() => serviceRoutes.includes(pathname ?? ''));
  const isActive = (href: string) => pathname === href || (href !== '/' && Boolean(pathname?.startsWith(`${href}/`)));

  useEffect(() => {
    if (serviceRoutes.includes(pathname ?? '')) setServicesOpen(true);
  }, [pathname]);

  const openAssistant = (query: string) => {
    const value = query.trim();
    router.push(value ? `/ai-core?prompt=${encodeURIComponent(value)}` : '/ai-core');
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    openAssistant(searchQuery);
  };

  return (
    <div className={`ho-shell${lightMode ? " ho-light" : ""}`}>
      {/* الشريط الجانبي */}
      {mobileMenuOpen && <button type="button" className="ho-overlay" aria-label={tr("إغلاق القائمة","Close menu")} onClick={() => setMobileMenuOpen(false)} />}
      <aside id="main-navigation" className={`ho-sidebar${mobileMenuOpen ? " is-open" : ""}`}>
        <button type="button" className="ho-close" aria-label={tr("إغلاق القائمة","Close menu")} onClick={() => setMobileMenuOpen(false)}><X size={21} /></button>
        <div className="ho-brand">
          <div className="ho-brand-mark"><span>∞</span><i></i></div>
          <div><strong>HUMANITY <b>ONE</b></strong><small>Together for a Better Tomorrow</small></div>
        </div>
        <div className="ho-workspace">
          <div className="ho-avatar">{tx("أ")}</div>
          <div><b>{tr("مساحة العمل","Workspace")}</b><small>{tr("ابدأ مبادرتك الإنسانية","Start your humanitarian initiative")}</small></div>
        </div>
        <div className="ho-nav-label">{tr("القائمة الرئيسية","MAIN MENU")}</div>
        
        {/* القائمة المحدثة بالروابط */}
        <nav className="ho-nav" aria-label={tr("القائمة الرئيسية","Main navigation")} onClick={(event) => { if ((event.target as HTMLElement).closest("a")) setMobileMenuOpen(false); }}>
          <Link href="/" className={isActive('/') ? "active" : undefined} aria-current={isActive('/') ? "page" : undefined}><Home size={18} />{tr("الرئيسية","Home")}</Link>
          <Link href="/ai-core" className={isActive('/ai-core') ? "active" : undefined} aria-current={isActive('/ai-core') ? "page" : undefined}><Bot size={18} />{tr("المساعد الذكي","AI Assistant")}</Link>
          <Link href="/radar" className={isActive('/radar') ? "active" : undefined} aria-current={isActive('/radar') ? "page" : undefined}><MapPinned size={18} />{tr("الرادار الإنساني","Humanity Radar")}</Link>
          <Link href="/beneficiary" className={isActive('/beneficiary') ? "active" : undefined} aria-current={isActive('/beneficiary') ? "page" : undefined}><HeartHandshake size={18} />{tr("منصة المستفيدين وطلبات المساعدة","Beneficiary Support Requests")}</Link>
          <Link href="/opportunities" className={isActive('/opportunities') ? "active" : undefined} aria-current={isActive('/opportunities') ? "page" : undefined}><HeartHandshake size={18} />{tr("مركز الفرص الإنسانية","Humanitarian Opportunities")}</Link>
          <div className="ho-nav-group">
            <button type="button" className="ho-nav-group-toggle" aria-expanded={servicesOpen} aria-controls="ho-more-services" onClick={() => setServicesOpen((open) => !open)}><span className="ho-nav-group-title">{tr("باقي الخدمات","More services")} <small>16</small></span><span className={`ho-nav-group-arrow${servicesOpen ? " is-open" : ""}`} aria-hidden="true">⌄</span></button>
            <div className={`ho-nav-sub${servicesOpen ? " is-open" : ""}`} id="ho-more-services">
              <Link href="/ai-core" className={isActive('/ai-core') ? "active" : undefined} aria-current={isActive('/ai-core') ? "page" : undefined}><Bot size={18} />{tr("مركز الذكاء والعمل الإنساني","Humanitarian AI & Action Hub")}</Link>
              <Link href="/agents" className={isActive('/agents') ? "active" : undefined} aria-current={isActive('/agents') ? "page" : undefined}><Users size={18} />{tr("فريق الوكلاء","Agent Team")}</Link>
              <Link href="/memory" className={isActive('/memory') ? "active" : undefined} aria-current={isActive('/memory') ? "page" : undefined}><BookOpen size={18} />{tr("الذاكرة والخصوصية","Memory & Privacy")}</Link>
              <Link href="/admin" className={isActive('/admin') ? "active" : undefined} aria-current={isActive('/admin') ? "page" : undefined}><ShieldCheck size={18} />{tr("إدارة المنظومة","Administration")}</Link>
              <Link href="/mail" className={isActive('/mail') ? "active" : undefined} aria-current={isActive('/mail') ? "page" : undefined}><Mail size={18} />{tr("مركز المراسلات","Internal Mail")}</Link>
              <Link href="/verified-sources" className={isActive('/verified-sources') ? "active" : undefined} aria-current={isActive('/verified-sources') ? "page" : undefined}><BookOpen size={18} />{tr("دليل المصادر الموثوقة","Verified Resources")}</Link>
              <Link href="/organizations" className={isActive('/organizations') ? "active" : undefined} aria-current={isActive('/organizations') ? "page" : undefined}><HeartHandshake size={18} />{tr("شبكة المنظمات والشراكات","Organizations & Partnerships")}</Link>
              <Link href="/fees" className={isActive('/fees') ? "active" : undefined} aria-current={isActive('/fees') ? "page" : undefined}><BadgeInfo size={18} />{tr("الرسوم والخدمات المجانية","Fees & Free Services")}</Link>
              <Link href="/jobs" className={isActive('/jobs') ? "active" : undefined} aria-current={isActive('/jobs') ? "page" : undefined}><Users size={18} />{tr("سوق العمل","Job Marketplace")}</Link>
              <Link href="/personal-plan" className={isActive('/personal-plan') ? "active" : undefined} aria-current={isActive('/personal-plan') ? "page" : undefined}><CheckSquare size={18} />{tr("خطتي الشخصية","My Personal Plan")}</Link>
              <Link href="/resume" className={isActive('/resume') ? "active" : undefined} aria-current={isActive('/resume') ? "page" : undefined}><BookOpen size={18} />{tr("إنشاء سيرة ذاتية","Build a Resume")}</Link>
              <Link href="/small-business" className={isActive('/small-business') ? "active" : undefined} aria-current={isActive('/small-business') ? "page" : undefined}><Leaf size={18} />{tr("تخطيط مشروع صغير","Small Business Planner")}</Link>
              <Link href="/projects" className={isActive('/projects') ? "active" : undefined} aria-current={isActive('/projects') ? "page" : undefined}><FolderKanban size={18} />{tr("المشاريع","Projects")}</Link>
              <Link href="/tasks" className={isActive('/tasks') ? "active" : undefined} aria-current={isActive('/tasks') ? "page" : undefined}><CheckSquare size={18} />{tr("المهام","Tasks")}</Link>
              <Link href="/knowledge" className={isActive('/knowledge') ? "active" : undefined} aria-current={isActive('/knowledge') ? "page" : undefined}><BookOpen size={18} />{tr("محرك المعرفة","Knowledge Hub")}</Link>
              <Link href="/analytics" className={isActive('/analytics') ? "active" : undefined} aria-current={isActive('/analytics') ? "page" : undefined}><BarChart3 size={18} />{tr("التقارير","Analytics")}</Link>
            </div>
          </div>
        </nav>

        <div className="ho-sidebar-bottom">
          <div className="ho-trust">
            <ShieldCheck size={18} />
            <div><b>{tr("بيانات محمية","Data protected")}</b><small>{tr("خصوصيتك أولويتنا","Your privacy comes first")}</small></div>
          </div>
          <Link href="/settings" className="ho-settings"><Settings size={18} />{tr("الإعدادات","Settings")}</Link>
          <div className="ho-version"><span>{tr("الإصدار 1.0.0","Version 1.0.0")}</span><span>2026</span></div>
        </div>
      </aside>

      {/* المحتوى الرئيسي */}
      <main className="ho-main">
        <header className="ho-topbar">
          <div className="ho-top-left">
            <button type="button" className="ho-menu" aria-label={tr("فتح القائمة","Open menu")} aria-controls="main-navigation" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)}><Menu size={20} /></button>
            <div className="ho-breadcrumb">{tr("الرئيسية","Home")} <b>{tr("لوحة التحكم","Dashboard")}</b></div>
          </div>
          <div className="ho-top-actions">
            <Link href="/mail" aria-label={tr("مركز المراسلات","Internal Mail")} title={tr("مركز المراسلات","Internal Mail")} style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 36, padding: "0 12px", border: "1px solid rgba(83,211,205,.35)", borderRadius: 10, background: "rgba(56,185,183,.12)", color: "#69e0d7", fontSize: 11, fontWeight: 800, textDecoration: "none", whiteSpace: "nowrap" }}><Mail size={16} />{tr("المراسلات","Mail")}</Link>
            <a href="https://t.me/HumanityOneConnectBot" target="_blank" rel="noopener noreferrer" aria-label={tr("تواصل معنا عبر تيليجرام","Contact us on Telegram")} title={tr("تواصل معنا عبر تيليجرام","Contact us on Telegram")} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 36, padding: "0 12px", border: "1px solid rgba(83,211,205,.45)", borderRadius: 10, background: "rgba(56,185,183,.18)", color: "#69e0d7", fontSize: 11, fontWeight: 800, textDecoration: "none", whiteSpace: "nowrap" }}><Send size={16} />{tr("تيليجرام","Telegram")}</a>
            <Link href="/admin" aria-label={tr("لوحة المدير","Admin dashboard")} title={tr("لوحة المدير","Admin dashboard")} style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 36, padding: "0 12px", border: "1px solid rgba(83,211,205,.35)", borderRadius: 10, background: "rgba(56,185,183,.12)", color: "#69e0d7", fontSize: 11, fontWeight: 800, textDecoration: "none", whiteSpace: "nowrap" }}><ShieldCheck size={16} />{tr("لوحة المدير","Admin")}</Link>
            <form className="ho-search" onSubmit={handleSearch}>
              <Search size={16} />
              <input 
                placeholder={tr("البحث في المنظومة...","Search the platform...")} 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </form>
            <Link href="/beneficiary" className="ho-icon-btn" aria-label={tr("فتح الإشعارات وطلبات المساعدة","Open notifications and assistance requests")} title={tr("الإشعارات وطلبات المساعدة","Notifications and assistance requests")} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}><Bell size={18} /></Link>
            <Link href="/mail" className="ho-icon-btn" aria-label={tr("مركز الرسائل","Message center")} title={tr("مركز الرسائل","Message center")} style={{display:"inline-flex",alignItems:"center",justifyContent:"center",textDecoration:"none"}}><Mail size={18} /></Link>
            <button type="button" className="ho-icon-btn" aria-label={lightMode ? tr("تفعيل الوضع الداكن","Enable dark mode") : tr("تفعيل الوضع الفاتح","Enable light mode")} title={lightMode ? tr("الوضع الداكن","Dark mode") : tr("الوضع الفاتح","Light mode")} onClick={() => setLightMode((mode) => !mode)}>{lightMode ? <Sun size={18} /> : <Sun size={18} />}</button>
            <div className="ho-user">{tx("أ")}</div>
          </div>
        </header>

        <div className="ho-content">
          {/* البانر */}
          <section className="ho-welcome">
            <div className="ho-welcome-copy">
              <div className="ho-eyebrow"><span></span> HUMANITY ONE <span className="ho-eyebrow-line"></span></div>
              <h1>{tr("المنظومة الرقمية المستقلة","An independent digital platform")} <em>{tr("للذكاء الاصطناعي","powered by AI")}</em></h1>
              <p>{tr("معاً.. نبني مستقبلاً أكثر إشراقاً للبشرية. منصة تجمع المعرفة، الأدوات، والوكلاء الذكيين في مكان واحد.","Together, we build a brighter future. One place for knowledge, tools, and intelligent agents.")}</p>
              <div className="ho-welcome-actions">
                <Link href="/projects" className="ho-primary">{tr("استكشاف المنصة","Explore the platform")}</Link>
                <Link href="/projects" className="ho-secondary">{tr("ابدأ مبادرة إنسانية","Start an initiative")}</Link>
              </div>
            </div>
            <div className="ho-orbit">
              <div className="ho-orbit-ring ring-one"></div>
              <div className="ho-orbit-ring ring-two"></div>
              <div className="ho-orbit-core">∞</div>
            </div>
          </section>

          {/* ركائز العمل الإنساني */}
          <section className="ho-stats">
            <article>
              <div className="stat-icon blue"><Leaf size={20} /></div>
              <div><small>{tr("الاستدامة","Sustainability")}</small><b>{tr("أثر طويل الأمد","Long-term impact")}</b></div>
            </article>
            <article>
              <div className="stat-icon violet"><ShieldCheck size={20} /></div>
              <div><small>{tr("السلامة والكرامة","Safety & dignity")}</small><b>{tr("الإنسان أولًا","People first")}</b></div>
            </article>
            <article>
              <div className="stat-icon mint"><Users size={20} /></div>
              <div><small>{tr("التعاون","Collaboration")}</small><b>{tr("العمل معًا","Working together")}</b></div>
            </article>
          </section>

          {/* الخدمات */}
          <div className="ho-section-head">
            <div>
              <div className="ho-section-kicker">{tr("الخدمات الأساسية","CORE SERVICES")}</div>
              <h2>{tr("ماذا تريد أن تنجز اليوم؟","What would you like to accomplish today?")}</h2>
            </div>
            <Link href="/projects" className="ho-link-btn">{tr("عرض كل المبادرات ←","View all initiatives →")}</Link>
          </div>

          <section className="ho-services">
            <Link href="/projects" className="ho-service-card">
              <div className="ho-service-icon tone-0"><Leaf size={20} /></div>
              <h3>{tr("الطاقة النظيفة","Clean energy")}</h3>
              <p>{tr("خطط مبادرات للاستدامة والبيئة","Plan sustainability and environmental initiatives")}</p>
              <span className="ho-card-arrow">←</span>
            </Link>
            <Link href="/projects" className="ho-service-card">
              <div className="ho-service-icon tone-1"><Lightbulb size={20} /></div>
              <h3>{tr("الزراعة الذكية","Smart agriculture")}</h3>
              <p>{tr("مبادرات زراعية ومائية مستدامة","Sustainable agriculture and water initiatives")}</p>
              <span className="ho-card-arrow">←</span>
            </Link>
            <Link href="/projects" className="ho-service-card">
              <div className="ho-service-icon tone-2"><HeartHandshake size={20} /></div>
              <h3>{tr("الخدمات الإنسانية","Humanitarian services")}</h3>
              <p>{tr("خطط لدعم المجتمع وحفظ الكرامة","Plans that support communities and protect dignity")}</p>
              <span className="ho-card-arrow">←</span>
            </Link>
            <Link href="/knowledge" className="ho-service-card">
              <div className="ho-service-icon tone-3"><BookOpen size={20} /></div>
              <h3>{tr("محرك المعرفة","Knowledge hub")}</h3>
              <p>{tr("مساحة للمعرفة والتعلم","A space for knowledge and learning")}</p>
              <span className="ho-card-arrow">←</span>
            </Link>
          </section>

          {/* المساعد الذكي */}
          <div className="ho-lower-grid">
            <section className="ho-assistant-panel">
              <div className="ho-panel-head">
                <div className="ho-panel-symbol"><Bot size={20} /></div>
                <div><h3>{tr("المساعد الذكي","AI Assistant")}</h3><p>{tr("جاهز لمساعدتك في أي وقت","Ready to help whenever you need")}</p></div>
                <span className="ho-beta">BETA</span>
              </div>
              <div className="ho-prompt-box">
                <form onSubmit={(e) => { e.preventDefault(); openAssistant(assistantQuery); }}>
                  <textarea value={assistantQuery} onChange={(e) => setAssistantQuery(e.target.value)} placeholder={tr("اكتب طلبك هنا...","Type your request here...")} />
                  <div className="ho-prompt-tools">
                    <span>{tr("سيتم فتح مساحة المحادثة الذكية","Your AI workspace will open")}</span>
                    <button className="ho-send" type="submit" aria-label={tr("ابدأ المحادثة","Start conversation")} disabled={!assistantQuery.trim()}><Send size={14} /></button>
                  </div>
                </form>
              </div>
            </section>

            {/* المبادئ */}
            <section className="ho-principles">
              <div className="ho-principles-title">
                <div><span className="ho-section-kicker">{tr("مبادئنا","OUR PRINCIPLES")}</span><h3>{tr("قيم المنصة","Platform values")}</h3></div>
              </div>
              <div className="ho-principle">
                <span><CheckCircle2 size={16} /></span>
                <div><b>{tr("الشفافية","Transparency")}</b><small>{tr("نوضح كيف نستخدم بياناتك","We explain how your data is used")}</small></div>
              </div>
              <div className="ho-principle">
                <span><CheckCircle2 size={16} /></span>
                <div><b>{tr("التحقق البشري","Human review")}</b><small>{tr("المحتوى الحساس يراجعه خبراء","Sensitive content is reviewed by people")}</small></div>
              </div>
            </section>
          </div>
          
          <footer className="ho-footer">
            <span>HUMANITY ONE © 2026</span>
            <Link href="/mail" aria-label="Open HUMANITY ONE internal mail" style={{display:"inline-flex",alignItems:"center",gap:7,color:"#80dacf",textDecoration:"none"}}><Mail size={15} /> {tr("مركز المراسلات","Internal Mail")}</Link>
            <a href="https://t.me/HumanityOneConnectBot" target="_blank" rel="noopener noreferrer" aria-label="Contact HUMANITY ONE on Telegram" style={{display:"inline-flex",alignItems:"center",gap:7,color:"#80dacf",textDecoration:"none"}}><Send size={15} /> {tr("تواصل معنا عبر تيليجرام","Contact us on Telegram")}</a>
            <a href="mailto:humanityone.contact@gmail.com" aria-label="Email HUMANITY ONE" style={{display:"inline-flex",alignItems:"center",gap:7,color:"#80dacf",textDecoration:"none",direction:"ltr"}}>
              <Mail size={15} /> humanityone.contact@gmail.com
            </a>
            <span><span className="status-dot"></span> {tr("نسخة تجريبية — بعض الخدمات قيد التطوير","Beta version — some services are still in development")}</span>
          </footer>
        </div>
      </main>
    </div>
  );
                }
