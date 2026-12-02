import { useEffect, useRef, useState } from 'react'

const THRESHOLD = 70 // px of pull needed to trigger a refresh
const MAX_PULL = 110

// Pull down from the top of any page to reload the app and pick up the
// latest deployed version. Installed/home-screen web apps have no browser
// refresh control, so this gives them one; in a normal mobile browser it
// replaces the built-in gesture (see overscroll-behavior in index.css).
export default function PullToRefresh() {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const start = useRef(null) // { y, x } while a pull is being tracked
  const pullRef = useRef(0)

  useEffect(() => {
    function setPullBoth(value) {
      pullRef.current = value
      setPull(value)
    }

    function onTouchStart(e) {
      start.current = null
      if (e.touches.length !== 1 || window.scrollY > 0) return
      // Don't hijack scrolling inside the Log food dialog or form fields.
      if (e.target.closest?.('.modal-backdrop, input, textarea, select')) return
      start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX }
    }

    function onTouchMove(e) {
      if (!start.current) return
      const dy = e.touches[0].clientY - start.current.y
      const dx = Math.abs(e.touches[0].clientX - start.current.x)
      // Moving up, sideways, or the page has scrolled: not a pull.
      if (dy <= 0 || dx > dy || window.scrollY > 0) {
        if (pullRef.current) setPullBoth(0)
        return
      }
      setPullBoth(Math.min(dy * 0.5, MAX_PULL))
    }

    function onTouchEnd() {
      if (!start.current) return
      start.current = null
      if (pullRef.current >= THRESHOLD) {
        setRefreshing(true)
        window.location.reload()
      } else {
        setPullBoth(0)
      }
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', onTouchEnd)
    window.addEventListener('touchcancel', onTouchEnd)
    return () => {
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [])

  if (!pull && !refreshing) return null

  const label = refreshing ? 'Updating…' : pull >= THRESHOLD ? 'Release to update' : 'Pull to update'
  return (
    <div className="pull-refresh" style={{ transform: `translateY(${(refreshing ? THRESHOLD : pull) - 44}px)` }}>
      {label}
    </div>
  )
}
