export type Category =
  | 'ulsavam'
  | 'pooram'
  | 'perunnal'
  | 'vela'
  | 'thalappoli'
  | 'ratholsavam'
  | 'church_feast'
  | 'annual_celebration'
  | 'cultural_festival';

export interface Photo {
  id?: string;
  caption: string | null;
  attribution: string | null;
  license: string | null;
  source_url: string | null;
  width: number | null;
  height: number | null;
  thumb: string;
  medium: string;
  full: string;
  is_primary?: boolean;
  status?: string;
  created_at?: string;
}

export interface NextEdition {
  id: string;
  year: number;
  start_date: string;
  end_date: string;
  main_day: string | null;
  festival_id?: string;
  festival_slug?: string;
  festival_name?: string;
  category?: Category;
}

export interface Programme {
  date?: string | null;
  time?: string | null;
  title: string;
  description?: string | null;
}

export interface Edition {
  id: string;
  year: number;
  start_date: string;
  end_date: string;
  main_day: string | null;
  programmes?: Programme[];
  notes?: string | null;
  source?: string | null;
  source_url?: string | null;
  last_verified_at?: string | null;
  festival_id?: string;
  festival_slug?: string;
  festival_name?: string;
  category?: Category;
}

export interface Counts {
  temples: number;
  churches: number;
  institutions: number;
  festivals: number;
  upcoming_editions: number;
}

export interface GalleryPhoto extends Photo {
  festival_slug: string;
  festival_name: string;
  category: Category;
  institution_name: string;
  district_slug: string;
  district_name: string;
}

export interface DistrictFeature {
  type: 'Feature';
  id: number;
  geometry: GeoJSON.MultiPolygon | GeoJSON.Polygon;
  properties: {
    id: number;
    slug: string;
    name: string;
    name_ml: string | null;
    headquarters: string | null;
    area_km2: number | null;
    description: string | null;
    centroid: [number, number];
    counts: Counts;
    next_edition: NextEdition | null;
  };
}

export interface TalukFeature {
  type: 'Feature';
  id: number;
  geometry: GeoJSON.MultiPolygon | GeoJSON.Polygon;
  properties: {
    id: number;
    district_id: number;
    district_slug: string;
    slug: string;
    name: string;
    area_km2: number | null;
    centroid: [number, number];
    counts: Counts;
    next_edition: NextEdition | null;
  };
}

export interface FeatureCollection<F> {
  type: 'FeatureCollection';
  features: F[];
  generated_at?: string;
}

export interface MapPoint {
  id: string;
  slug: string;
  name: string;
  type: 'temple' | 'church';
  latitude: number;
  longitude: number;
}

export interface DistrictUpcomingItem {
  edition_id: string;
  year: number;
  start_date: string;
  end_date: string;
  main_day: string | null;
  festival_id: string;
  festival_slug: string;
  festival_name: string;
  category: Category;
  institution_id: string;
  institution_slug: string;
  institution_name: string;
  institution_type: 'temple' | 'church';
  taluk_name: string | null;
  taluk_slug: string | null;
}

export interface DistrictDetail {
  district: DistrictFeature;
  taluks: FeatureCollection<TalukFeature>;
  upcoming: DistrictUpcomingItem[];
  institutions: { id: string; slug: string; name: string; type: 'temple' | 'church'; taluk_name: string; taluk_slug: string }[];
  points: MapPoint[];
}

export interface TalukInstitution {
  id: string;
  slug: string;
  name: string;
  name_local: string | null;
  type: 'temple' | 'church';
  denomination: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  festival_count: number;
  primary_photo: { thumb: string; medium: string } | null;
  next_edition: (NextEdition & { festival_id: string; festival_slug: string; festival_name: string; category: Category }) | null;
}

export interface TalukDetail {
  taluk: TalukFeature;
  district: { id: number; slug: string; name: string };
  institutions: TalukInstitution[];
}

export interface Division {
  id: number;
  slug: string;
  name: string;
  name_ml?: string | null;
}

export interface TalukDivision extends Division {
  district_id: number;
}

export interface OverviewUpcomingItem {
  edition_id: string;
  year: number;
  start_date: string;
  end_date: string;
  main_day: string | null;
  festival_id: string;
  festival_slug: string;
  festival_name: string;
  category: Category;
  institution_id: string;
  institution_slug: string;
  institution_name: string;
  institution_type: 'temple' | 'church';
  district_slug: string;
  district_name: string;
  taluk_name: string | null;
  photo: { thumb: string; medium: string; full: string; attribution?: string | null; license?: string | null } | null;
}

export interface Overview {
  today: string;
  totals: { institutions: number; temples: number; churches: number; festivals: number; upcoming_editions: number; districts: number; taluks: number };
  windows: { today: number; week: number; month: number; upcoming: number };
  categories: { category: Category; festivals: number; upcoming_editions: number }[];
  upcoming: OverviewUpcomingItem[];
  monthly: { month: string; label: string; editions: number }[];
}

export interface UpcomingItem extends OverviewUpcomingItem {
  notes: string | null;
  description: string | null;
  main_day_rule: string | null;
  taluk_slug: string | null;
  latitude: number;
  longitude: number;
  photo: { thumb: string; medium: string; full: string; attribution?: string | null; license?: string | null } | null;
}

export interface InstitutionListItem {
  id: string;
  slug: string;
  name: string;
  name_local: string | null;
  type: 'temple' | 'church';
  denomination: string | null;
  address: string | null;
  district: { id: number; slug: string; name: string };
  taluk: { id: number; slug: string; name: string } | null;
  latitude: number;
  longitude: number;
  festival_count: number;
  photo_count: number;
  verified_at: string | null;
  primary_photo: Photo | null;
  next_edition: (NextEdition & { festival_slug: string; festival_name: string; category: Category }) | null;
}

export interface InstitutionDetail {
  id: string;
  slug: string;
  name: string;
  name_local: string | null;
  type: 'temple' | 'church';
  denomination: string | null;
  address: string | null;
  district: { id: number; slug: string; name: string; name_ml: string | null };
  taluk: { id: number; slug: string; name: string } | null;
  latitude: number;
  longitude: number;
  description: string | null;
  history: string | null;
  website: string | null;
  phone: string | null;
  source: string;
  source_url: string | null;
  wikidata_qid: string | null;
  osm_id: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
  photo_count: number;
  photos: Photo[];
  festivals: {
    id: string;
    slug: string;
    name: string;
    name_local: string | null;
    category: Category;
    description: string | null;
    main_day_rule: string | null;
    last_verified_at: string | null;
    next_edition: (Edition & { programmes?: Programme[] }) | null;
    last_edition: Edition | null;
  }[];
  upcoming_editions: (Edition & { festival_slug: string; festival_name: string; category: Category })[];
  past_editions: (Edition & { festival_slug: string; festival_name: string; category: Category })[];
  nearby: {
    id: string;
    slug: string;
    name: string;
    type: 'temple' | 'church';
    district_slug: string;
    district_name: string;
    latitude: number;
    longitude: number;
    distance_km: number;
    thumb: string | null;
  }[];
  festival_count: number;
  community_updates: { kind: string; summary: string; published_at: string }[];
}

export interface FestivalCardItem {
  id: string;
  slug: string;
  name: string;
  name_local: string | null;
  category: Category;
  description: string | null;
  main_day_rule: string | null;
  programmes: Programme[];
  last_verified_at: string | null;
  edition_count: number;
  edition: Edition;
  institution: {
    id: string;
    slug: string;
    name: string;
    type: 'temple' | 'church';
    denomination: string | null;
    district: { id: number; slug: string; name: string };
    taluk: { id: number; slug: string; name: string } | null;
    latitude: number;
    longitude: number;
    thumb: string | null;
  };
  photo: Photo | null;
}

export interface FestivalDetail {
  id: string;
  slug: string;
  name: string;
  name_local: string | null;
  category: Category;
  description: string | null;
  main_day_rule: string | null;
  programmes: Programme[];
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
  institution: {
    id: string;
    slug: string;
    name: string;
    name_local: string | null;
    type: 'temple' | 'church';
    denomination: string | null;
    address: string | null;
    district: { slug: string; name: string };
    taluk: { slug: string; name: string } | null;
    latitude: number;
    longitude: number;
    thumb: string | null;
  };
  upcoming_editions: Edition[];
  past_editions: Edition[];
  editions: Edition[];
  photos: Photo[];
  siblings: { id: string; slug: string; name: string; category: Category; next_start: string | null }[];
}

export interface CalendarItem {
  edition_id: string;
  year: number;
  start_date: string;
  end_date: string;
  main_day: string | null;
  festival_id: string;
  festival_slug: string;
  festival_name: string;
  category: Category;
  institution_id: string;
  institution_slug: string;
  institution_name: string;
  institution_type: 'temple' | 'church';
  district_slug: string;
  district_name: string;
  taluk_name: string | null;
}

export interface SearchResults {
  query: string;
  institutions: { id: string; slug: string; name: string; name_local: string | null; type: string; district_name: string; district_slug: string; taluk_name: string | null }[];
  festivals: { id: string; slug: string; name: string; category: Category; institution_name: string; district_name: string; next_start: string | null }[];
  districts: { id: number; slug: string; name: string }[];
  taluks: { id: number; slug: string; name: string; district_slug: string; district_name: string }[];
}


