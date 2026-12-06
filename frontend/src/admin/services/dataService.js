// Data service for the admin panel. Every change requires the admin login token.
import { request, setToken, clearToken, getToken } from '../../services/http'

// Auth
export const login = async (username, password) => {
  const { token } = await request('/auth/login', { method: 'POST', body: { username, password } })
  setToken(token)
}
export const logout = () => clearToken()
export const checkSession = async () => {
  if (!getToken()) return false
  try {
    await request('/auth/me', { auth: true })
    return true
  } catch {
    return false
  }
}

// Gallery
export const getGalleryItems = () => request('/gallery')
export const addGalleryItem = (item) => request('/gallery', { method: 'POST', body: item, auth: true })
export const updateGalleryItem = (id, updates) => request(`/gallery/${id}`, { method: 'PUT', body: updates, auth: true })
export const deleteGalleryItem = (id) => request(`/gallery/${id}`, { method: 'DELETE', auth: true })

// Blog
export const getBlogPosts = () => request('/blogs')
export const addBlogPost = (post) => request('/blogs', { method: 'POST', body: post, auth: true })
export const updateBlogPost = (id, updates) => request(`/blogs/${id}`, { method: 'PUT', body: updates, auth: true })
export const deleteBlogPost = (id) => request(`/blogs/${id}`, { method: 'DELETE', auth: true })

// Join submissions
export const getJoinSubmissions = () => request('/join-submissions', { auth: true })
export const updateJoinSubmissionStatus = (id, status) =>
  request(`/join-submissions/${id}/status`, { method: 'PUT', body: { status }, auth: true })
export const deleteJoinSubmission = (id) => request(`/join-submissions/${id}`, { method: 'DELETE', auth: true })

// Image upload helper: shrinks photos (max 1600px, JPEG) before sending,
// so uploads stay small and fast. GIFs are sent as-is to keep animation.
export const handleImageUpload = (file, { maxSize = 1600, quality = 0.82 } = {}) => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose an image file.'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the image.'))
    reader.onload = () => {
      if (file.type === 'image/gif') {
        resolve(reader.result)
        return
      }
      const img = new Image()
      img.onerror = () => reject(new Error('Could not open the image.'))
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}
