import { MotionConfig } from 'framer-motion';
import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { LoadingBlock } from '@/components/ui';
import { getAdminPath } from '@/lib/admin-path';
import HomePage from '@/pages/Home';

// Public pages are split into their own chunks so the first paint on the home
// page does not carry the weight of maps, charts or the admin panel.
const ExplorePage = lazy(() => import('@/pages/Explore'));
const DistrictPage = lazy(() => import('@/pages/DistrictPage'));
const TalukPage = lazy(() => import('@/pages/TalukPage'));
const InstitutionPage = lazy(() => import('@/pages/InstitutionPage'));
const FestivalPage = lazy(() => import('@/pages/FestivalPage'));
const UpcomingPage = lazy(() => import('@/pages/Upcoming'));
const CalendarPage = lazy(() => import('@/pages/Calendar'));
const SearchPage = lazy(() => import('@/pages/Search'));
const ContributePage = lazy(() => import('@/pages/Contribute'));
const AboutPage = lazy(() => import('@/pages/About'));
const PrivacyPage = lazy(() => import('@/pages/Privacy'));
const TermsPage = lazy(() => import('@/pages/Terms'));
const NotFoundPage = lazy(() => import('@/pages/NotFound'));
const AdminApp = lazy(() => import('@/admin/AdminApp'));

function PageFallback() {
  return (
    <div className="container-x py-24">
      <LoadingBlock label="Loading…" />
    </div>
  );
}

export default function App() {
  const adminPath = getAdminPath();
  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<PageFallback />}>
        {adminPath ? (
          <Routes>
            {/* Private owner area, mounted under the configurable secret basename. */}
            <Route path="/*" element={<AdminApp />} />
          </Routes>
        ) : (
          <Routes>
            <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/map" element={<HomePage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/districts/:slug" element={<DistrictPage />} />
            <Route path="/taluks/:id" element={<TalukPage />} />
            <Route path="/institutions/:slug" element={<InstitutionPage />} />
            <Route path="/festivals/:slug" element={<FestivalPage />} />
            <Route path="/upcoming" element={<UpcomingPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/contribute" element={<ContributePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/map3d" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        )}
      </Suspense>
    </MotionConfig>
  );
}
