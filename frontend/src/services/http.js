// Shared request helper for the public site and the admin panel.
// The API is served from the same domain under /api, so no full URL is needed.
// VITE_API_URL can still override it (it must be a full https:// URL or a path starting with /).
const RAW_BASE = import.meta.env.VITE_API_URL || '/api'
export const API_BASE_URL = RAW_BASE.replace(/\/+$/, '')

if (!/^(https?:\/\/|\/)/.test(API_BASE_URL)) {
  console.error(`VITE_API_URL "${API_BASE_URL}" must start with https:// or / — falling back to /api`)
}
const BASE = /^(https?:\/\/|\/)/.test(API_BASE_URL) ? API_BASE_URL : '/api'

const TOKEN_KEY = 'ygc_admin_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem('ygc_admin_logged_in') // old flag from the previous version
}

export const AUTH_EXPIRED_EVENT = 'ygc-auth-expired'

export async function request(path, { method = 'GET', body, auth = false } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) {
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }

  let response
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('Could not reach the server. Check your internet connection and try again.')
  }

  const isJson = (response.headers.get('content-type') || '').includes('application/json')
  const data = isJson ? await response.json().catch(() => null) : null

  if (!response.ok) {
    if (response.status === 401 && auth) {
      clearToken()
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
    }
    throw new Error((data && data.error) || `Request failed (${response.status})`)
  }
  if (!isJson) {
    // Usually means the request hit the website instead of the API (misconfigured URL).
    throw new Error('The server returned an unexpected response.')
  }
  return data
}
