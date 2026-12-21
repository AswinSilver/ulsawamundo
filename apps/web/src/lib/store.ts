import { create } from 'zustand';

interface MapExplorerState {
  /** Selected district slug when drilled into a district level. */
  districtSlug: string | null;
  /** Hovered taluk id at district level. */
  hoveredTalukId: number | null;
  /** When true, the 3D map shows only temples, only churches, or both. */
  typeFilter: 'all' | 'temple' | 'church';
  setDistrictSlug: (slug: string | null) => void;
  setHoveredTalukId: (id: number | null) => void;
  setTypeFilter: (t: 'all' | 'temple' | 'church') => void;
  reset: () => void;
}

export const useMapExplorer = create<MapExplorerState>((set) => ({
  districtSlug: null,
  hoveredTalukId: null,
  typeFilter: 'all',
  setDistrictSlug: (slug) => set({ districtSlug: slug, hoveredTalukId: null }),
  setHoveredTalukId: (id) => set({ hoveredTalukId: id }),
  setTypeFilter: (t) => set({ typeFilter: t }),
  reset: () => set({ districtSlug: null, hoveredTalukId: null, typeFilter: 'all' }),
}));

// ---- Admin session store (in-memory CSRF; never persisted to localStorage) ----
export interface AdminUser {
  id: string;
  username: string;
  display_name: string | null;
  totp_enabled: boolean;
  last_login_at: string | null;
  created_at: string;
}

interface AdminState {
  admin: AdminUser | null;
  csrf: string | null;
  checked: boolean;
  setSession: (admin: AdminUser | null, csrf: string | null) => void;
  setChecked: (v: boolean) => void;
  clear: () => void;
}

export const useAdminStore = create<AdminState>((set) => ({
  admin: null,
  csrf: null,
  checked: false,
  setSession: (admin, csrf) => set({ admin, csrf, checked: true }),
  setChecked: (v) => set({ checked: v }),
  clear: () => set({ admin: null, csrf: null }),
}));
