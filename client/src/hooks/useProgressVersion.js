import { useSyncExternalStore } from 'react';
import { getProgressVersion, subscribeProgress } from '../utils/progressStore';

// Re-renders the component whenever watch progress changes (local save or server sync).
export default function useProgressVersion() {
  return useSyncExternalStore(subscribeProgress, getProgressVersion, getProgressVersion);
}
