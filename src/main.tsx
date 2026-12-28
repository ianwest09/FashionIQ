import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import '@fontsource/fraunces/latin-400.css';
import '@fontsource/fraunces/latin-600.css';
import './styles.css';
import { AppProvider, useApp } from './lib/context';
import { sb } from './lib/supabase';
import { label } from './lib/format';
import { AuthScreen, Onboarding, NewPassword } from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Business from './pages/Business';
import { Products, ProductDetail } from './pages/Products';
import { Costing, CostSheet } from './pages/Costing';
import { Production, ProductionOrder, PurchaseOrder } from './pages/Production';
import { Customers, Sale } from './pages/Customers';
import { Passports, PublicPassport } from './pages/Passports';
import { Documents, DocumentView } from './pages/Documents';
import { Academy, Lesson } from './pages/Academy';
import Assistant from './pages/Assistant';
import Settings from './pages/Settings';
import FittingRoom, { FittingRoomCore } from './pages/FittingRoom';

const NAV = [['/', 'Dashboard', '◧'], ['/business', 'My Business', '◎'], ['/products', 'Products', '✂'], ['/costing', 'Costing', '∑'], ['/production', 'Production', '⚙'],
  ['/customers', 'Customers', '☺'], ['/passports', 'Passports', '▦'], ['/academy', 'Academy', '✎'], ['/assistant', 'AI Assistant', '✦'], ['/documents', 'Documents', '▤'], ['/fitting', 'Fitting Room', '◐'], ['/settings', 'Settings', '☰']];
const PRIMARY = ['/', '/products', '/costing', '/production'];

function Shell() {
  const { business, memberships, bid, roles, select } = useApp();
  const [more, setMore] = useState(false);
  const loc = useLocation();
  useEffect(() => { setMore(false); window.scrollTo(0, 0); }, [loc.pathname]);
  const link = ([to, name, icon]: string[]) => <NavLink key={to} to={to} end={to === '/'}><i aria-hidden>{icon}</i><span>{name}</span></NavLink>;
  return (
    <div className="shell">
      <aside className="side">
        <p className="wordmark">FASHION <em>IQ</em></p>
        <select value={bid} onChange={(e) => select(e.target.value)} aria-label="Business">
          {memberships.map((m) => <option key={m.business_id} value={m.business_id}>{m.businesses?.name}</option>)}
        </select>
        <p className="role">{roles.map(label).join(' · ')}</p>
        <nav>{NAV.map(link)}</nav>
      </aside>
      <header className="top"><p className="wordmark">FASHION <em>IQ</em></p><span>{business?.name}</span></header>
      <main key={bid}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/business" element={<Business />} />
          <Route path="/products" element={<Products />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/costing" element={<Costing />} />
          <Route path="/costing/:id" element={<CostSheet />} />
          <Route path="/production" element={<Production />} />
          <Route path="/production/:id" element={<ProductionOrder />} />
          <Route path="/po/:id" element={<PurchaseOrder />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/sales/:id" element={<Sale />} />
          <Route path="/passports" element={<Passports />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/doc/:kind/:id" element={<DocumentView />} />
          <Route path="/academy" element={<Academy />} />
          <Route path="/academy/:slug" element={<Lesson />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/fitting" element={<FittingRoom />} />
          <Route path="*" element={<Dashboard />} />
        </Routes>
      </main>
      <nav className="bottom">
        {NAV.filter(([to]) => PRIMARY.includes(to)).map(link)}
        <button onClick={() => setMore(!more)} aria-expanded={more}><i aria-hidden>⋯</i><span>More</span></button>
      </nav>
      {more && (
        <div className="sheet-scrim" onClick={() => setMore(false)}>
          <nav className="sheet" onClick={(e) => e.stopPropagation()}>
            {NAV.filter(([to]) => !PRIMARY.includes(to)).map(link)}
            {memberships.length > 1 && <select value={bid} onChange={(e) => select(e.target.value)} aria-label="Business">{memberships.map((m) => <option key={m.business_id} value={m.business_id}>{m.businesses?.name}</option>)}</select>}
          </nav>
        </div>
      )}
    </div>
  );
}

function Gate() {
  const { session, loading, memberships, recovering, error } = useApp();
  if (loading) return <p className="splash">FASHION <em>IQ</em></p>;
  if (!session) return <AuthScreen />;
  if (recovering) return <NewPassword />;
  if (error) return <div className="auth"><div className="auth-card"><p className="alert">{error}</p><button onClick={() => location.reload()}>Retry</button> <button onClick={() => sb.auth.signOut()}>Sign out</button></div></div>;
  if (!memberships.length) return <Onboarding />;
  return <Shell />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route path="/p/:code" element={<PublicPassport />} />
        <Route path="/fitting-demo" element={<FittingRoomCore products={[]} demo />} />
        <Route path="*" element={<AppProvider><Gate /></AppProvider>} />
      </Routes>
    </HashRouter>
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
