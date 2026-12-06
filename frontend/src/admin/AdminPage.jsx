import React, { useState, useEffect } from 'react'
import Login from './Login'
import AdminPanel from './AdminPanel'
import { checkSession } from './services/dataService'
import { AUTH_EXPIRED_EVENT } from '../services/http'

const AdminPage = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    // Ask the server whether the saved login token is still valid
    checkSession().then((ok) => {
      setIsLoggedIn(ok)
      setChecking(false)
    })
    // If any admin request comes back "not logged in", return to the login form
    const onExpired = () => setIsLoggedIn(false)
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired)
  }, [])

  const handleLogin = () => {
    setIsLoggedIn(true)
  }

  const handleLogout = () => {
    setIsLoggedIn(false)
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
      </div>
    )
  }

  return (
    <div>
      {isLoggedIn ? (
        <AdminPanel onLogout={handleLogout} />
      ) : (
        <Login onLogin={handleLogin} />
      )}
    </div>
  )
}

export default AdminPage 