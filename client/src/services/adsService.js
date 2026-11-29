import { api } from './api';

// Ads never reach Kids profiles: the server returns enabled=false / ad=null for them.
export async function getAdConfig() {
  try {
    return (await api.get('/ads/config')).data.data;
  } catch {
    return { enabled: false };
  }
}

export async function fetchAd(placement) {
  try {
    return (await api.get('/ads/serve', { params: { placement } })).data.data.ad;
  } catch {
    return null; // an ad problem must never block the video
  }
}

export function trackAd(id, type) {
  api.post(`/ads/${id}/event`, { type }).catch(() => {});
}
