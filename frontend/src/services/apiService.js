// API calls used by the public website.
import { request } from './http'

export const fetchGalleryItems = async () => {
  try {
    return await request('/gallery')
  } catch (error) {
    console.error('Error fetching gallery items:', error)
    return []
  }
}

// Throws on failure so the blog page can show an error instead of "no posts".
export const fetchBlogPosts = () => request('/blogs')

export const submitJoinForm = (formData) =>
  request('/join-submissions', { method: 'POST', body: formData })
