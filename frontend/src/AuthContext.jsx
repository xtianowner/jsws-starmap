import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getToken, setToken, getMe, login as apiLogin, register as apiRegister } from './api.js'

const AuthCtx = createContext(null)
export function useAuth() { return useContext(AuthCtx) }

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (getToken()) {
      getMe().then(setUser).catch(() => setToken('')).finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [])

  const login = useCallback(async (u, p) => {
    const r = await apiLogin(u, p); setToken(r.token); setUser(r.user); return r
  }, [])
  const register = useCallback(async (u, p, d) => {
    const r = await apiRegister(u, p, d); setToken(r.token); setUser(r.user); return r
  }, [])
  const logout = useCallback(() => { setToken(''); setUser(null) }, [])

  return (
    <AuthCtx.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthCtx.Provider>
  )
}
