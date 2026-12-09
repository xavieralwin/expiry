import { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import OverviewDashboard from './pages/OverviewDashboard';
import AllRecords from './pages/AllRecords';
import ExpiringSoon from './pages/ExpiringSoon';
import VanityURLs from './pages/VanityURLs';
import AkamaiRedirects from './pages/AkamaiRedirects';
import RewriteRules from './pages/RewriteRules';
import MALeaveTracker from './pages/MALeaveTracker';
import SOEAccessMatrix from './pages/SOEAccessMatrix';
import ResourceTracker from './pages/ResourceTracker';
import CalculatorDiffTracker from './pages/CalculatorDiffTracker';
import UrlMonitor from './pages/UrlMonitor';
import Login from './pages/Login';
import { trackUserVisit } from './lib/analytics';

function ProtectedRoute({ children }) {
  const isAuth = localStorage.getItem('isAuthenticated') === 'true';
  
  if (!isAuth) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function App() {
  const location = useLocation();

  useEffect(() => {
    // Check and track if the user is a new or repeated user
    trackUserVisit();
  }, []);

  useEffect(() => {
    // Record page view on path change
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'page_view', {
        page_path: location.pathname
      });
    }
  }, [location.pathname]);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      
      <Route 
        path="/" 
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<OverviewDashboard />} />
        <Route path="records" element={<AllRecords />} />
        <Route path="ma-leave-tracker" element={<MALeaveTracker />} />
        <Route path="soe-access-matrix" element={<SOEAccessMatrix />} />
        <Route path="expiring" element={<ExpiringSoon />} />
        <Route path="tracker" element={<ResourceTracker />} />
        <Route path="page-tracker" element={<CalculatorDiffTracker />} />
        <Route path="calculator-tracker" element={<Navigate to="/page-tracker" replace />} />
        <Route path="vanity" element={<VanityURLs />} />
        <Route path="akamai" element={<AkamaiRedirects />} />
        <Route path="rewrite-rules" element={<RewriteRules />} />
        <Route path="url-monitor" element={<UrlMonitor />} />
      </Route>
    </Routes>
  );
}

export default App;
