import { supabase } from './supabase';

export type NewBadge = { badge_id: string; name: string; family: string };
type Listener = (badges: NewBadge[]) => void;

const listeners = new Set<Listener>();

// The celebration pop-up listens here
export function onNewBadges(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// Ask the database to award anything you've now earned, and announce new badges
export async function checkForNewBadges(): Promise<NewBadge[]> {
  const { data, error } = await supabase.rpc('check_badges');
  if (error || !data || data.length === 0) return [];
  const badges = data as NewBadge[];
  listeners.forEach((fn) => fn(badges));
  return badges;
}