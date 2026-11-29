import { api, UPLOAD_OPTS } from './api';

const data = (r) => r.data.data;
export const TYPE_PATH = { movie: 'movies', tv: 'tv-shows', 'web-series': 'web-series' };

export const adminApi = {
  stats: () => api.get('/admin/stats').then(data),

  // Titles
  listTitles: (type, params) => api.get(`/${TYPE_PATH[type]}`, { params: { admin: 1, limit: 20, sort: 'newest', ...params } }).then(data),
  getTitle: (type, id) => api.get(`/admin/titles/${type}/${id}`).then((r) => data(r).item),
  createTitle: (type, body) => api.post(`/${TYPE_PATH[type]}`, body).then((r) => data(r).item),
  updateTitle: (type, id, body) => api.put(`/${TYPE_PATH[type]}/${id}`, body).then((r) => data(r).item),
  deleteTitle: (type, id) => api.delete(`/${TYPE_PATH[type]}/${id}`).then(data),

  // Seasons / episodes
  createSeason: (type, showId, body) => api.post(`/${TYPE_PATH[type]}/${showId}/seasons`, body).then(data),
  updateSeason: (id, body) => api.put(`/seasons/${id}`, body).then(data),
  deleteSeason: (id) => api.delete(`/seasons/${id}`).then(data),
  createEpisode: (seasonId, body) => api.post(`/seasons/${seasonId}/episodes`, body).then(data),
  updateEpisode: (id, body) => api.put(`/episodes/${id}`, body).then(data),
  deleteEpisode: (id) => api.delete(`/episodes/${id}`).then(data),

  // Taxonomy & live (generic CRUD)
  list: (resource, params) => api.get(`/${resource}`, { params: { all: 1, ...params } }).then((r) => data(r).items),
  create: (resource, body) => api.post(`/${resource}`, body).then(data),
  update: (resource, id, body) => api.put(`/${resource}/${id}`, body).then(data),
  remove: (resource, id) => api.delete(`/${resource}/${id}`).then(data),

  // Videos & uploads
  videos: () => api.get('/admin/videos').then((r) => data(r).items),
  uploadVideo: (form, onProgress) => api.post('/admin/videos', form, {
    ...UPLOAD_OPTS,
    timeout: 0,
    onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
  }).then((r) => r.data),
  deleteVideo: (key) => api.delete(`/admin/videos/${key}`).then(data),
  addSubtitle: (key, form) => api.post(`/admin/videos/${key}/subtitles`, form, UPLOAD_OPTS).then(data),
  removeSubtitle: (key, lang) => api.delete(`/admin/videos/${key}/subtitles/${lang}`).then(data),
  uploadAdVideo: (file) => {
    const form = new FormData();
    form.append('video', file);
    return api.post('/admin/uploads/ad-video', form, { ...UPLOAD_OPTS, timeout: 0 }).then((r) => data(r).url);
  },
  uploadImage: (file, kind) => {
    const form = new FormData();
    form.append('image', file);
    form.append('kind', kind);
    return api.post('/admin/uploads/image', form, UPLOAD_OPTS).then((r) => data(r).url);
  },

  // Content approval
  approvals: () => api.get('/admin/approvals').then((r) => data(r).items),
  approve: (type, id, note) => api.post(`/admin/approvals/${type}/${id}/approve`, { note }).then(data),
  reject: (type, id, note) => api.post(`/admin/approvals/${type}/${id}/reject`, { note }).then(data),

  // Super Admin
  sup: {
    get: (path, params) => api.get(`/super/${path}`, { params }).then(data),
    post: (path, body) => api.post(`/super/${path}`, body).then((r) => r.data),
    put: (path, body) => api.put(`/super/${path}`, body).then(data),
    patch: (path, body) => api.patch(`/super/${path}`, body).then((r) => r.data),
    del: (path, params) => api.delete(`/super/${path}`, { params }).then((r) => r.data),
    download: (path) => api.get(`/super/${path}`, { responseType: 'blob', timeout: 0 }),
  },

  // Users
  users: (params) => api.get('/admin/users', { params }).then(data),
  user: (id) => api.get(`/admin/users/${id}`).then(data),
  updateUser: (id, body) => api.patch(`/admin/users/${id}`, body).then(data),
  blockUser: (id, blocked) => api.post(`/admin/users/${id}/${blocked ? 'block' : 'unblock'}`).then(data),
  deleteUser: (id) => api.delete(`/admin/users/${id}`).then(data),

  // Admin-only resources (ads, notifications, reviews, reports)
  adminList: (resource, params) => api.get(`/admin/${resource}`, { params }).then(data),
  adminCreate: (resource, body) => api.post(`/admin/${resource}`, body).then(data),
  adminUpdate: (resource, id, body) => api.put(`/admin/${resource}/${id}`, body).then(data),
  adminPatch: (resource, id, body) => api.patch(`/admin/${resource}/${id}`, body).then(data),
  adminRemove: (resource, id) => api.delete(`/admin/${resource}/${id}`).then(data),
};

export const formatBytes = (b) => {
  if (!b) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  return `${(b / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};

export const formatDate = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
