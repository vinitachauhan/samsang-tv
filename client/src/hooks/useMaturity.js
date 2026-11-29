import { useAuth } from '../context/AuthContext';

// Highest age rating the active profile may watch.
//   kids   → the parental-control limit chosen for that profile (3 / 7 / 12)
//   family → up to U/A 13+ (no adult content)
//   adult / guest → everything
export function maxAgeForProfile(profile) {
  if (!profile) return 18;
  if (profile.type === 'kids') return profile.kidsAgeLimit ?? 7;
  if (profile.type === 'family') return 13;
  return 18;
}

export default function useMaturity() {
  const { activeProfile } = useAuth();
  return {
    maxAge: maxAgeForProfile(activeProfile),
    isKidsProfile: activeProfile?.type === 'kids',
    profile: activeProfile,
  };
}
