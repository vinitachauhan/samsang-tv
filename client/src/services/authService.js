import { api } from './api';

const data = (r) => r.data.data ?? r.data;

export const authApi = {
  register: (body) => api.post('/auth/register', body).then(data),
  login: (body) => api.post('/auth/login', body).then(data),
  logout: () => api.post('/auth/logout').then(data),
  logoutAll: () => api.post('/auth/logout-all').then(data),
  me: () => api.get('/auth/me').then(data),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }).then((r) => r.data),
  resetPassword: (token, password) => api.post('/auth/reset-password', { token, password }).then((r) => r.data),
  verifyEmail: (token) => api.post('/auth/verify-email', { token }).then((r) => r.data),
  resendVerification: () => api.post('/auth/resend-verification').then((r) => r.data),
  verifyPassword: (password) => api.post('/auth/verify-password', { password }).then((r) => r.data),
};

export const userApi = {
  updateMe: (body) => api.patch('/users/me', body).then(data),
  changePassword: (body) => api.patch('/users/me/password', body).then((r) => r.data),
  uploadAvatar: (file) => {
    const form = new FormData();
    form.append('avatar', file);
    return api.post('/users/me/avatar', form).then(data);
  },
  deleteAvatar: () => api.delete('/users/me/avatar').then(data),
};

export const profileApi = {
  list: () => api.get('/profiles').then(data),
  create: (body) => api.post('/profiles', body).then(data),
  update: (id, body) => api.patch(`/profiles/${id}`, body).then(data),
  remove: (id) => api.delete(`/profiles/${id}`).then((r) => r.data),
};
