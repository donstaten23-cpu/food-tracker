import { createContext, useContext } from 'react'

// Lets any page open the "Log food" dialog (the + in the bottom bar, the
// buttons on Home) and lets pages know when something was logged so they can
// reload. `version` goes up by one every time food is logged from the shell.
export const LogContext = createContext({ version: 0, openAdd: () => {} })

export function useLog() {
  return useContext(LogContext)
}
