import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, YearProvider } from './store';
import { ToastProvider } from './toast';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Projects } from './pages/Projects';
import { ProjectDetail } from './pages/ProjectDetail';
import { Objectives } from './pages/Objectives';
import { Bilan } from './pages/Bilan';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <ToastProvider>
        <AppProvider>
          <YearProvider>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="projets" element={<Projects />} />
                <Route path="projets/:id" element={<ProjectDetail />} />
                <Route path="objectifs" element={<Objectives />} />
                <Route path="rythme" element={<Bilan />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </YearProvider>
        </AppProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
