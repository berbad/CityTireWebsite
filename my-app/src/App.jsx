import React from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './Components/Navbar';
import Footer from './Components/Footer';
import MobileCallButton from './Components/Mobilecallbutton';
import ScrollToTop from './Components/Scrolltotop';
import Home from './pages/Home';
import About from './pages/About';
import Services from './pages/Services';
import Contact from './pages/Contact';
import Service from './pages/Service';
import { publicPath, track, trackLink } from './publicAnalytics.mjs';
import { routes, canonical } from './services.mjs';
const Admin = React.lazy(() => import('./admin/AdminShell'));
const Recovery = React.lazy(() => import('./admin/Recovery'));
const Register = React.lazy(() => import('./pages/Register'));
function App() {
  const { pathname } = useLocation();
  const privateArea = /^\/(admin(?:\/|$)|login\/?$|register\/?$|recover\/?$)/.test(pathname);
  const last = React.useRef(null);
  React.useEffect(() => {
    const page = publicPath(pathname);
    const meta = routes[page];
    if (meta && last.current !== pathname) track('view', 'page', pathname);
    last.current = pathname;
    document.title = meta?.[0] || 'City Tire · Shop admin';
    document
      .querySelector('meta[name="robots"]')
      ?.setAttribute('content', meta ? 'index, follow' : 'noindex');
    if (!meta) return;
    for (const [selector, value] of [
      ['name="description"', meta[1]],
      ['property="og:description"', meta[1]],
      ['property="og:title"', meta[0]],
      ['property="og:url"', canonical + page],
    ])
      document.querySelector('meta[' + selector + ']')?.setAttribute('content', value);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonical + page);
  }, [pathname]);
  if (privateArea)
    return (
      <React.Suspense fallback={<main role="status">Opening shop admin…</main>}>
        <Routes>
          <Route path="/admin/*" element={<Admin />} />
          <Route path="/login" element={<Admin />} />
          <Route path="/register" element={<Register />} />
          <Route path="/recover" element={<Recovery />} />
        </Routes>
      </React.Suspense>
    );
  return (
    <div onClickCapture={trackLink} className="public-shop flex flex-col min-h-screen bg-tire-black">
      <ScrollToTop />
      <Navbar />
      <main className="flex-grow">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/home" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/services" element={<Services />} />
          <Route path="/services/:slug" element={<Service />} />
          <Route path="/contact" element={<Contact />} />
        </Routes>
      </main>
      <Footer />
      <MobileCallButton />
    </div>
  );
}
export default App;
