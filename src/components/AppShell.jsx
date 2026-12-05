import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import BottomNav from './BottomNav'
import { BackIcon } from './Icons'
import AddEntryModal from './AddEntryModal'
import { LogContext } from '../context/LogContext'
import { todayIso, suggestedMeal, validIsoDate } from '../lib/nutrition'

// The four main tabs, in bottom-bar order. Swiping moves between them.
const TABS = ['/', '/diary', '/foods', '/more']

const SWIPE_MIN_X = 70 // px of horizontal travel
const SWIPE_MAX_MS = 700

export default function AppShell() {
  const { pathname, key } = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [version, setVersion] = useState(0)
  const [adding, setAdding] = useState(null) // { meal, date } while the dialog is open
  const [toast, setToast] = useState(null)
  const swipe = useRef(null)

  const index = TABS.indexOf(pathname)
  // Slide in from the side the new tab sits on; anything else just fades up.
  // Derived while rendering (React's "adjust state when a prop changes").
  const [nav, setNav] = useState({ pathname, index, direction: 'fade' })
  if (nav.pathname !== pathname) {
    const known = nav.index >= 0 && index >= 0
    setNav({ pathname, index, direction: known ? (index > nav.index ? 'forward' : 'back') : 'fade' })
  }
  const direction = nav.pathname === pathname ? nav.direction : 'fade'

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // On the Diary, + logs to the day being viewed; everywhere else, to today.
  const diaryDate = pathname === '/diary' ? validIsoDate(searchParams.get('date')) : null
  const openAdd = useCallback(
    (meal) => setAdding({ meal: meal || suggestedMeal(), date: diaryDate || todayIso() }),
    [diaryDate]
  )
  const ctx = useMemo(() => ({ version, openAdd }), [version, openAdd])

  function onTouchStart(e) {
    swipe.current = null
    if (index < 0 || e.touches.length !== 1) return
    // Leave form fields and scrollable bits alone.
    if (e.target.closest('input, textarea, select, .no-swipe')) return
    swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
  }

  function onTouchEnd(e) {
    const s = swipe.current
    swipe.current = null
    if (!s || index < 0) return
    const dx = e.changedTouches[0].clientX - s.x
    const dy = e.changedTouches[0].clientY - s.y
    if (Math.abs(dx) < SWIPE_MIN_X || Math.abs(dx) < Math.abs(dy) * 1.8) return
    if (Date.now() - s.t > SWIPE_MAX_MS) return
    const next = TABS[index + (dx < 0 ? 1 : -1)]
    if (next) navigate(next)
  }

  // Back goes to the previous screen; if this page was opened directly (no
  // history in the app), fall back to Home.
  function goBack() {
    if (key === 'default') navigate('/', { replace: true })
    else navigate(-1)
  }

  return (
    <LogContext.Provider value={ctx}>
      <header className="app-header">
        {pathname !== '/' && (
          <button type="button" className="header-back" onClick={goBack} aria-label="Go back">
            <BackIcon />
          </button>
        )}
        <span className="nav-brand">Don's Macro Tracker</span>
      </header>

      <main className="app-main" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div key={pathname} className={`route-view ${direction}`}>
          <Outlet />
        </div>
      </main>

      <BottomNav />

      {adding && (
        <AddEntryModal
          mealType={adding.meal}
          date={adding.date}
          onClose={() => setAdding(null)}
          onLogged={() => {
            setAdding(null)
            setVersion((v) => v + 1)
            // The Diary shows its own confirmation when it reloads.
            if (pathname !== '/diary') {
              setToast('✓ Logged')
              setTimeout(() => setToast(null), 2200)
            }
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </LogContext.Provider>
  )
}
