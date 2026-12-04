import { NavLink, useLocation } from 'react-router-dom'
import { HomeIcon, DiaryIcon, FoodsIcon, MoreIcon, PlusIcon } from './Icons'
import { useLog } from '../context/LogContext'

// Pages that live under the More tab, so it stays highlighted on them.
const MORE_PATHS = ['/more', '/goals', '/calculator', '/recipes', '/history', '/weight', '/settings']

function Tab({ to, label, icon, end, active }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `tab${isActive || active ? ' active' : ''}`}
    >
      <span className="tab-icon">{icon}</span>
      <span className="tab-label">{label}</span>
    </NavLink>
  )
}

export default function BottomNav() {
  const { pathname } = useLocation()
  const { openAdd } = useLog()
  const moreActive = MORE_PATHS.includes(pathname)

  return (
    <nav className="bottom-nav" aria-label="Main">
      <Tab to="/" end label="Home" icon={<HomeIcon />} />
      <Tab to="/diary" label="Diary" icon={<DiaryIcon />} />
      <button type="button" className="tab-add" onClick={() => openAdd()} aria-label="Log food">
        <PlusIcon />
      </button>
      <Tab to="/foods" label="Foods" icon={<FoodsIcon />} />
      <Tab to="/more" label="More" icon={<MoreIcon />} active={moreActive} />
    </nav>
  )
}
