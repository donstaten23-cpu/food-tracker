import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import Today from './pages/Today'
import Foods from './pages/Foods'
import Recipes from './pages/Recipes'
import History from './pages/History'
import Weight from './pages/Weight'
import Settings from './pages/Settings'
import AppShell from './components/AppShell'
import Home from './pages/Home'
import More from './pages/More'
import Goals from './pages/Goals'
import Calculator from './pages/Calculator'
import PullToRefresh from './components/PullToRefresh'

function Gate() {
  const { session, household } = useAuth()

  if (session === undefined) return <div className="loading-screen">Loading…</div>
  if (!session) return <Login />
  if (household === undefined) return <div className="loading-screen">Loading…</div>
  if (!household) return <Onboarding />

  // HashRouter (URLs like /#/history) because GitHub Pages has no server-side
  // fallback: refreshing on a BrowserRouter path like /history would 404.
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/diary" element={<Today />} />
          <Route path="/foods" element={<Foods />} />
          <Route path="/more" element={<More />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/calculator" element={<Calculator />} />
          <Route path="/recipes" element={<Recipes />} />
          <Route path="/history" element={<History />} />
          <Route path="/weight" element={<Weight />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <PullToRefresh />
      <Gate />
    </AuthProvider>
  )
}
