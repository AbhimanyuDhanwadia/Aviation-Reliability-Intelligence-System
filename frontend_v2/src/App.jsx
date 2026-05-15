import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import Dashboard from './pages/Dashboard';
import LiveMap from './pages/LiveMap';
import Analytics from './pages/Analytics';
import FlightDetails from './pages/FlightDetails';
import PageTransition from './components/PageTransition';

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <Routes location={location} key={location.pathname}>
      <Route path="/"           element={<PageTransition><LandingPage /></PageTransition>} />
      <Route path="/dashboard"  element={<PageTransition><Dashboard /></PageTransition>} />
      <Route path="/map"        element={<PageTransition><LiveMap /></PageTransition>} />
      <Route path="/analytics"  element={<PageTransition><Analytics /></PageTransition>} />
      <Route path="/flight/:id" element={<PageTransition><FlightDetails /></PageTransition>} />
    </Routes>
  );
}

export default function App() {
  return (
    <Router>
      <AnimatedRoutes />
    </Router>
  );
}
