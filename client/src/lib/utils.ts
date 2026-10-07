// utils.ts — helpers shared by the shadcn components in components/ui
// Owner: Whole team (shared)
// cn() joins class names and lets later Tailwind classes win over earlier ones.

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
