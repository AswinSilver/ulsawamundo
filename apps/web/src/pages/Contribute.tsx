import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ImagePlus, X } from 'lucide-react';
import clsx from 'clsx';
import { ApiError, publicGet, publicPostForm } from '@/lib/api';
import { useAsync, useDebounced } from '@/lib/hooks';
import { usePageMeta } from '@/lib/meta';
import { categoryLabel, CATEGORY_OPTIONS, kindLabel } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { Category, DistrictFeature, FeatureCollection, InstitutionListItem } from '@/lib/types';
import { DateField, ErrorSummary, Field, Notice, Select, Spinner } from '@/components/ui';
import { PinPickerMap } from '@/components/PlacesMap';

const MAX_PHOTOS = 6;
const MAX_BYTES = 8 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PLACE_SEARCH_LIMIT = 6;

// API field keys that differ from the DOM ids used by the contribution form.
const ERROR_FIELD_ALIASES: Record<string, string> = {
  institution_id: 'place.name',
  place: 'place.name',
  taluk_id: 'place.district_id',
  latitude: 'place.latitude',
  longitude: 'place.longitude',
  photos: 'photos',
};

interface SubmitResult {
  kind: string;
  photo_count: number;
  duplicate_warning: {
    score: number;
    matches: { kind: string; id: string; slug: string; name: string; institution_name?: string; score: number }[];
  } | null;
}

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

function PhotoPicker({
  files, onChange, error, disabled,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  error?: string;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const previews = useMemo(() => files.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);

  const add = (list: FileList | null) => {
    if (!list || disabled) return;
    setLocalError(null);
    const next = [...files];
    for (const f of Array.from(list)) {
      if (next.length >= MAX_PHOTOS) {
        setLocalError(t(`You can attach up to ${MAX_PHOTOS} photos.`, `പരമാവധി ${MAX_PHOTOS} ഫോട്ടോകൾ അറ്റാച്ച് ചെയ്യാം.`));
        break;
      }
      if (!PHOTO_TYPES.includes(f.type)) {
        setLocalError(t(`${f.name} is not a JPEG, PNG or WebP image.`, `${f.name} ഒരു JPEG, PNG അല്ലെങ്കിൽ WebP ചിത്രമല്ല.`));
        continue;
      }
      if (f.size > MAX_BYTES) {
        setLocalError(t(`${f.name} is larger than 8 MB.`, `${f.name} 8 MB-യിൽ കൂടുതലാണ്.`));
        continue;
      }
      next.push(f);
    }
    onChange(next);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div id="photos" tabIndex={-1} className="focus:outline-none">
      <span className="label">
        {t('Photos', 'ഫോട്ടോകൾ')} <span className="font-normal text-ink-500">({t('optional', 'നിർബന്ധമല്ല')})</span>
      </span>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {previews.map((p, i) => (
          <div key={i} className="group relative aspect-[4/3] overflow-hidden bg-sunk">
            <img src={p.url} alt={p.file.name} className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onChange(files.filter((_, j) => j !== i))}
              className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-[4px] bg-paper text-ink-800 transition-colors hover:text-ink-600"
              aria-label={`${t('Remove', 'നീക്കുക')} ${p.file.name}`}
              disabled={disabled}
            >
              <X size={14} aria-hidden />
            </button>
            <span className="absolute inset-x-0 bottom-0 truncate bg-paper/90 px-2 py-1 text-[13px] font-medium text-ink-700">
              {p.file.name}
            </span>
          </div>
        ))}
        {files.length < MAX_PHOTOS && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-[4px] border border-dashed border-rule bg-paper text-ink-600 transition-colors hover:border-ink-700 hover:text-ink-900"
          >
            <ImagePlus size={20} aria-hidden />
            <span className="text-[13px] font-medium">{t('Add photos', 'ഫോട്ടോകൾ ചേർക്കുക')}</span>
            <span className="tnum text-[13px] text-ink-500">{files.length}/{MAX_PHOTOS}</span>
          </button>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => add(e.target.files)} />
      <div
        id="photos-hint"
        className="mt-2 text-sm leading-relaxed text-ink-500"
      >
        {t(
          'JPEG, PNG or WebP, up to 8 MB each. Photos are re-encoded, stripped of location data and reviewed before they appear.',
          'JPEG, PNG അല്ലെങ്കിൽ WebP, ഓരോന്നും പരമാവധി 8 MB. ഫോട്ടോകൾ വീണ്ടും എൻകോഡ് ചെയ്ത്, ലൊക്കേഷൻ വിവരങ്ങൾ നീക്കി, പരിശോധിച്ച ശേഷം മാത്രം പ്രദർശിപ്പിക്കുന്നു.',
        )}
      </div>
      {(localError || error) && (
        <span id="photos-error" className="field-error" role="alert">{localError ?? error}</span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function ContributePage() {
  const { t, lang } = useI18n();
  usePageMeta({
    title: t('Add a festival', 'ഉത്സവം ചേർക്കുക'),
    description: t(
      'Share the name, dates and place of an ulsavam or perunnal at a Kerala temple or church. No account is needed and every entry is reviewed by hand before it appears on the map.',
      'കേരളത്തിലെ ഒരു ക്ഷേത്രത്തിലോ പള്ളിയിലോ നടക്കുന്ന ഉത്സവത്തിന്റെയോ പെരുന്നാളിന്റെയോ പേര്, തീയതികൾ, സ്ഥലം എന്നിവ പങ്കിടുക. അക്കൗണ്ട് ആവശ്യമില്ല; മാപ്പിൽ വരുന്നതിന് മുൻപ് ഓരോ എൻട്രിയും കൈകൊണ്ട് പരിശോധിക്കുന്നു.',
    ),
    path: '/contribute',
  });
  const districtsRes = useAsync(() => publicGet<FeatureCollection<DistrictFeature>>('/geo/districts'), []);
  const districts = districtsRes.data?.features ?? [];

  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('ulsavam');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [placeType, setPlaceType] = useState<'temple' | 'church'>('temple');
  const [placeMode, setPlaceMode] = useState<'listed' | 'new'>('listed');
  const [pickedInstitutionId, setPickedInstitutionId] = useState<string | null>(null);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [latText, setLatText] = useState('');
  const [lngText, setLngText] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [sourceNote, setSourceNote] = useState('');
  const [submitterName, setSubmitterName] = useState('');
  const [submitterContact, setSubmitterContact] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [placeSuggestions, setPlaceSuggestions] = useState<InstitutionListItem[]>([]);
  const [placeSearchLoading, setPlaceSearchLoading] = useState(false);
  const [placeSearchDone, setPlaceSearchDone] = useState(false);
  const [placeSearchError, setPlaceSearchError] = useState(false);
  const [placeSearchOpen, setPlaceSearchOpen] = useState(false);
  const pickedPlaceNameRef = useRef<string | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const [summaryTick, setSummaryTick] = useState(0);

  const clearError = (key: string) =>
    setErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));

  useEffect(() => {
    if (!summaryTick) return;
    const summary = summaryRef.current;
    if (!summary) return;
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'center' });
  }, [summaryTick]);

  const district = useMemo(
    () => (districtId ? districts.find((d) => String(d.properties.id) === districtId) ?? null : null),
    [districts, districtId],
  );
  const districtSlug = district?.properties.slug ?? null;
  const districtLabel = district ? (lang === 'ml' && district.properties.name_ml ? district.properties.name_ml : district.properties.name) : '';
  // API centroids are [longitude, latitude]; Leaflet wants [latitude, longitude].
  const districtCenter: [number, number] | null = district
    ? [district.properties.centroid[1], district.properties.centroid[0]]
    : null;

  const debouncedPlaceQuery = useDebounced(placeName.trim(), 350);

  // Look up existing temples and churches in the selected district so the place
  // name and exact pin can be filled from a real record instead of only typing.
  useEffect(() => {
    if (placeMode !== 'listed' || !districtSlug || debouncedPlaceQuery.length < 2 || pickedPlaceNameRef.current === debouncedPlaceQuery) {
      setPlaceSuggestions([]);
      setPlaceSearchLoading(false);
      setPlaceSearchError(false);
      setPlaceSearchDone(false);
      if (pickedPlaceNameRef.current === debouncedPlaceQuery) setPlaceSearchOpen(false);
      return;
    }
    let cancelled = false;
    setPlaceSearchLoading(true);
    setPlaceSearchError(false);
    setPlaceSearchDone(false);
    setPlaceSuggestions([]);
    publicGet<{ items: InstitutionListItem[] }>(
      `/institutions?q=${encodeURIComponent(debouncedPlaceQuery)}&district=${encodeURIComponent(districtSlug)}&limit=${PLACE_SEARCH_LIMIT}`,
    )
      .then((res) => {
        if (cancelled) return;
        const items = (res.items ?? [])
          .filter((item) => item.district?.slug === districtSlug && Number.isFinite(item.latitude) && Number.isFinite(item.longitude))
          .slice(0, PLACE_SEARCH_LIMIT);
        setPlaceSuggestions(items);
        setPlaceSearchLoading(false);
        setPlaceSearchDone(true);
      })
      .catch(() => {
        if (cancelled) return;
        setPlaceSuggestions([]);
        setPlaceSearchLoading(false);
        setPlaceSearchDone(true);
        setPlaceSearchError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedPlaceQuery, districtSlug, placeMode]);

  const currentPlaceQuery = placeName.trim();
  const showPlaceSuggestions = Boolean(
    placeMode === 'listed' &&
      placeSearchOpen &&
      districtSlug &&
      debouncedPlaceQuery.length >= 2 &&
      currentPlaceQuery === debouncedPlaceQuery &&
      (placeSearchLoading || placeSearchError || placeSearchDone),
  );

  const pickPlace = (item: InstitutionListItem) => {
    pickedPlaceNameRef.current = item.name;
    setPickedInstitutionId(item.id);
    setPlaceName(item.name);
    setPlaceType(item.type === 'church' ? 'church' : 'temple');
    setLatitude(item.latitude);
    setLongitude(item.longitude);
    setLatText(item.latitude.toFixed(6));
    setLngText(item.longitude.toFixed(6));
    setPlaceSuggestions([]);
    setPlaceSearchOpen(false);
    setPlaceSearchDone(false);
    setErrors((e) => ({ ...e, 'place.name': '', 'place.latitude': '', 'place.longitude': '' }));
  };

  const closePlaceSuggestions = () => setPlaceSearchOpen(false);

  const setPlaceModeTo = (mode: 'listed' | 'new') => {
    if (mode === placeMode) return;
    setPlaceMode(mode);
    setPickedInstitutionId(null);
    pickedPlaceNameRef.current = null;
    setPlaceSuggestions([]);
    setPlaceSearchOpen(mode === 'listed' && Boolean(districtSlug) && placeName.trim().length >= 2);
    setPlaceSearchDone(false);
    setPlaceSearchError(false);
    setErrors((e) => ({ ...e, 'place.name': '', 'place.latitude': '', 'place.longitude': '' }));
  };

  const clearPickedPlace = () => {
    setPickedInstitutionId(null);
    pickedPlaceNameRef.current = null;
    setPlaceName('');
    setPlaceSuggestions([]);
    setPlaceSearchOpen(false);
    setPlaceSearchDone(false);
    setErrors((e) => ({ ...e, 'place.name': '' }));
  };

  const placePinError = errors['place.latitude'] || errors['place.longitude'];

  const changeDistrict = (value: string) => {
    setDistrictId(value);
    setLatitude(null);
    setLongitude(null);
    setLatText('');
    setLngText('');
    setPlaceSuggestions([]);
    setPlaceSearchOpen(placeMode === 'listed' && value !== '' && placeName.trim().length >= 2);
    setPlaceSearchDone(false);
    setPlaceSearchError(false);
    pickedPlaceNameRef.current = null;
    setPickedInstitutionId(null);
    setErrors((e) => ({ ...e, 'place.district_id': '', 'place.latitude': '', 'place.longitude': '' }));
  };

  const handleLatChange = (value: string) => {
    setLatText(value);
    const n = value.trim() === '' ? NaN : Number(value);
    if (Number.isFinite(n) && n >= 8 && n <= 13) {
      setLatitude(n);
      clearError('place.latitude');
    } else {
      setLatitude(null);
    }
  };

  const handleLngChange = (value: string) => {
    setLngText(value);
    const n = value.trim() === '' ? NaN : Number(value);
    if (Number.isFinite(n) && n >= 74.5 && n <= 77.8) {
      setLongitude(n);
      clearError('place.longitude');
      clearError('place.latitude');
    } else {
      setLongitude(null);
    }
  };

  const handleMapPin = (lat: number, lng: number) => {
    setLatitude(lat);
    setLongitude(lng);
    setLatText(lat.toFixed(6));
    setLngText(lng.toFixed(6));
    setErrors((e) => ({ ...e, 'place.latitude': '', 'place.longitude': '' }));
  };

  const resetForm = () => {
    setName('');
    setCategory('ulsavam');
    setStartDate('');
    setEndDate('');
    setDistrictId('');
    setPlaceName('');
    setPlaceType('temple');
    setPlaceMode('listed');
    setPickedInstitutionId(null);
    setLatitude(null);
    setLongitude(null);
    setLatText('');
    setLngText('');
    setPhotos([]);
    setSourceNote('');
    setSubmitterName('');
    setSubmitterContact('');
    setPlaceSuggestions([]);
    setPlaceSearchOpen(false);
    setPlaceSearchDone(false);
    setPlaceSearchError(false);
    pickedPlaceNameRef.current = null;
    setErrors({});
    setFormError(null);
    setResult(null);
  };

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = t('Give the ulsavam or perunnal its name.', 'ഉത്സവത്തിന്റെയോ പെരുന്നാളിന്റെയോ പേര് നൽകുക.');
    if (!startDate) nextErrors.start_date = t('Pick the first day.', 'ആദ്യ ദിവസം തിരഞ്ഞെടുക്കുക.');
    const effectiveEnd = endDate || startDate;
    if (effectiveEnd && startDate && effectiveEnd < startDate) nextErrors.end_date = t('End date cannot be before the start date.', 'അവസാന തീയതി ആരംഭ തീയതിക്ക് മുൻപാകരുത്.');
    if (!placeName.trim() || placeName.trim().length < 2) nextErrors['place.name'] = t('Name the temple or church where it is held.', 'ഉത്സവം നടക്കുന്ന ക്ഷേത്രത്തിന്റെയോ പള്ളിയുടെയോ പേര് നൽകുക.');
    else if (placeMode === 'listed' && !pickedInstitutionId) nextErrors['place.name'] = t('Pick your temple or church from the list, or choose “Not listed yet” to add it as a new place.', 'പട്ടികയിൽ നിന്ന് നിങ്ങളുടെ ക്ഷേത്രമോ പള്ളിയോ തിരഞ്ഞെടുക്കുക, അല്ലെങ്കിൽ പുതിയതായി ചേർക്കാൻ “പട്ടികയിലില്ല” തിരഞ്ഞെടുക്കുക.');
    if (!districtId) nextErrors['place.district_id'] = t('Choose a district.', 'ഒരു ജില്ല തിരഞ്ഞെടുക്കുക.');
    if (placeMode === 'new' && (latitude === null || longitude === null)) {
      const typedCoords = latText.trim() !== '' || lngText.trim() !== '';
      nextErrors['place.latitude'] = typedCoords
        ? t(
            'Enter a latitude between 8 and 13 and a longitude between 74.5 and 77.8, or place the pin on the map.',
            'അക്ഷാംശം 8-നും 13-നും ഇടയിലും രേഖാംശം 74.5-നും 77.8-നും ഇടയിലും നൽകുക, അല്ലെങ്കിൽ മാപ്പിൽ പിൻ വയ്ക്കുക.',
          )
        : t('Tap the map, or type the coordinates, to place the pin on the temple or church.', 'ക്ഷേത്രത്തിലോ പള്ളിയിലോ പിൻ വയ്ക്കാൻ മാപ്പിൽ ടാപ്പ് ചെയ്യുകയോ നിർദ്ദേശാങ്കങ്ങൾ നൽകുകയോ ചെയ്യുക.');
    }
    setErrors(nextErrors);
    setFormError(null);
    if (Object.values(nextErrors).some(Boolean)) {
      setSummaryTick((tick) => tick + 1);
      return;
    }

    const common = {
      name: name.trim(),
      category,
      start_date: startDate,
      end_date: effectiveEnd,
      source_note: sourceNote.trim(),
      submitter_name: submitterName.trim(),
      submitter_contact: submitterContact.trim(),
    };
    const payload = placeMode === 'listed' && pickedInstitutionId
      ? { ...common, institution_id: pickedInstitutionId }
      : {
          ...common,
          place: {
            name: placeName.trim(),
            type: placeType,
            district_id: Number(districtId),
            latitude: latitude as number,
            longitude: longitude as number,
          },
        };

    setSubmitting(true);
    try {
      const form = new FormData();
      form.set('kind', 'festival');
      form.set('payload', JSON.stringify(payload));
      for (const f of photos) form.append('photos', f, f.name);
      const res = await publicPostForm<SubmitResult>('/submissions', form);
      setResult(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ApiError) {
        const flat: Record<string, string> = {};
        if (err.details && typeof err.details === 'object' && !Array.isArray(err.details)) {
          for (const [k, v] of Object.entries(err.details as Record<string, unknown>)) {
            flat[k] = typeof v === 'string' ? v : Array.isArray(v) ? String(v[0]) : JSON.stringify(v);
          }
        }
        const fieldErrorCount = Object.keys(flat).filter((k) => !k.startsWith('_') && flat[k]).length;
        setErrors(flat);
        setFormError(fieldErrorCount > 0 ? null : err.message);
        setSummaryTick((tick) => tick + 1);
      } else {
        setErrors({});
        setFormError(t('The submission could not be sent. Please check your connection and try again.', 'സമർപ്പണം അയയ്ക്കാനായില്ല. ഇന്റർനെറ്റ് കണക്ഷൻ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.'));
        setSummaryTick((tick) => tick + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ---- result screen --------------------------------------------------------
  if (result) {
    return (
      <div className="container-x py-8 sm:py-14">
        <div className="max-w-[640px]">
          <h1 className="font-display text-[32px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
            {t('Submitted for review', 'പരിശോധനയ്ക്കായി സമർപ്പിച്ചു')}
          </h1>
          <p className="mt-3 max-w-[60ch] text-[17px] leading-relaxed text-ink-600">
            {lang === 'ml'
              ? `ഒന്നും സ്വയം പ്രസിദ്ധീകരിക്കുന്നില്ല. മാപ്പിൽ പ്രത്യക്ഷപ്പെടുന്നതിന് മുൻപ് ഒരു മോഡറേറ്റർ നിങ്ങളുടെ ${kindLabel(result.kind, 'ml')}${result.photo_count ? `, ${result.photo_count} ഫോട്ടോ` : ''} പരിശോധിക്കും.`
              : `Nothing publishes automatically. A moderator will check your ${kindLabel(result.kind).toLowerCase()}${result.photo_count ? ` and ${result.photo_count} photo${result.photo_count === 1 ? '' : 's'}` : ''} before it appears on the map.`}
          </p>

          {result.duplicate_warning && (
            <div className="mt-6">
              <Notice tone="gold">
                <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle size={15} aria-hidden /> {t('This looks similar to something already listed', 'ഇത് ഇതിനകം രേഖപ്പെടുത്തിയ ഒന്നിനോട് സാമ്യമുള്ളതായി തോന്നുന്നു')}</p>
                <p className="mt-1">
                  {t(
                    `Our duplicate check found a close match (${Math.round(result.duplicate_warning.score * 100)}% similar). A moderator will compare both before deciding.`,
                    `ഡ്യൂപ്ലിക്കേറ്റ് പരിശോധനയിൽ വളരെ അടുത്ത പൊരുത്തം കണ്ടെത്തി (${Math.round(result.duplicate_warning.score * 100)}% സാമ്യം). തീരുമാനിക്കുന്നതിന് മുൻപ് മോഡറേറ്റർ രണ്ടും താരതമ്യം ചെയ്യും.`,
                  )}
                </p>
                {result.duplicate_warning.matches.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {result.duplicate_warning.matches.map((m) => (
                      <li key={`${m.kind}-${m.id}`}>
                        {m.slug ? (
                          <Link
                            to={`/${m.kind === 'institution' ? 'institutions' : 'festivals'}/${m.slug}`}
                            className="font-medium underline decoration-rule underline-offset-4"
                          >
                            {m.name}
                          </Link>
                        ) : (
                          <span className="font-medium">{m.name}</span>
                        )}
                        {m.institution_name ? `, ${m.institution_name}` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </Notice>
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button type="button" onClick={resetForm} className="btn-outline btn-sm">
              {t('Add another', 'മറ്റൊന്ന് ചേർക്കുക')}
            </button>
            <Link to="/" className="text-[15px] font-semibold text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
              {t('Back to the map', 'മാപ്പിലേക്ക് മടങ്ങുക')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-x py-8 sm:py-12">
      <div className="max-w-[640px]">
        <h1 className="font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
          {t('Add a festival', 'ഉത്സവം ചേർക്കുക')}
        </h1>
        <p className="mt-3 text-[17px] leading-relaxed text-ink-600">
          {t(
            'Share an ulsavam or perunnal at a Kerala temple or church: its name, this year’s dates and the exact place. If the temple or church is not listed yet, you can add it here too. No account is needed, and a person reviews every entry before it goes live.',
            'കേരളത്തിലെ ഒരു ക്ഷേത്രത്തിലോ പള്ളിയിലോ നടക്കുന്ന ഉത്സവത്തിന്റെയോ പെരുന്നാളിന്റെയോ പേര്, ഈ വർഷത്തെ തീയതികൾ, കൃത്യമായ സ്ഥലം എന്നിവ പങ്കിടുക. ക്ഷേത്രമോ പള്ളിയോ ഇതുവരെ പട്ടികയിലില്ലെങ്കിൽ അതും ഇവിടെ ചേർക്കാം. അക്കൗണ്ട് ആവശ്യമില്ല; പ്രസിദ്ധീകരിക്കുന്നതിന് മുൻപ് ഓരോ എൻട്രിയും ഒരു വ്യക്തി പരിശോധിക്കുന്നു.',
          )}
        </p>

        <form
          className="mt-8 min-w-0"
          onSubmit={(e) => { e.preventDefault(); void submit(); }}
          noValidate
        >
          <ErrorSummary ref={summaryRef} message={formError} errors={errors} aliases={ERROR_FIELD_ALIASES} />

          {/* Name and kind */}
          <fieldset>
            <legend className="font-display text-[20px] font-semibold leading-snug text-ink-900">{t('What is it?', 'എന്താണിത്?')}</legend>
            <div className="mt-4 grid gap-4">
              <Field id="name" label={t('Ulsavam or perunnal name', 'ഉത്സവത്തിന്റെയോ പെരുന്നാളിന്റെയോ പേര്')} required error={errors.name}>
                <input
                  value={name}
                  onChange={(e) => { setName(e.target.value); clearError('name'); }}
                  className={clsx('input', errors.name && 'input-error')}
                  maxLength={120}
                  placeholder={t('e.g. Thrissur Pooram', 'ഉദാ: തൃശ്ശൂർ പൂരം')}
                />
              </Field>
              <Field id="category" label={t('Kind', 'തരം')} required error={errors.category}>
                <Select
                  value={category}
                  onChange={(e) => { setCategory(e.target.value as Category); clearError('category'); }}
                >
                  {CATEGORY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{categoryLabel(o.value, lang)}</option>
                  ))}
                </Select>
              </Field>
            </div>
          </fieldset>

          {/* Dates */}
          <fieldset className="mt-8 border-t border-rule pt-7">
            <legend className="float-left w-full font-display text-[20px] font-semibold leading-snug text-ink-900">{t('When is it this year?', 'ഈ വർഷം എപ്പോഴാണ്?')}</legend>
            <div className="clear-both mt-4 grid gap-4 sm:grid-cols-2">
              <Field id="start_date" label={t('Start date', 'ആരംഭ തീയതി')} required error={errors.start_date}>
                <DateField
                  value={startDate}
                  onChange={(v) => { setStartDate(v); clearError('start_date'); }}
                  aria-invalid={errors.start_date ? true : undefined}
                />
              </Field>
              <Field
                id="end_date"
                label={t('End date', 'അവസാന തീയതി')}
                error={errors.end_date}
                hint={t('Leave blank if it is a single day.', 'ഒരു ദിവസം മാത്രമാണെങ്കിൽ ഒഴിച്ചിടുക.')}
              >
                <DateField
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(v) => { setEndDate(v); clearError('end_date'); }}
                  aria-invalid={errors.end_date ? true : undefined}
                />
              </Field>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-500">
              {t('Only add dates you can confirm for this edition. If next year is not announced yet, leave it for later.', 'ഈ പതിപ്പിനായി സ്ഥിരീകരിക്കാവുന്ന തീയതികൾ മാത്രം ചേർക്കുക. അടുത്ത വർഷം ഇതുവരെ പ്രഖ്യാപിച്ചിട്ടില്ലെങ്കിൽ പിന്നീട് ചേർക്കാൻ വിടുക.')}
            </p>
          </fieldset>

          {/* Place */}
          <fieldset className="mt-8 border-t border-rule pt-7">
            <legend className="float-left w-full font-display text-[20px] font-semibold leading-snug text-ink-900">{t('Where is it held?', 'എവിടെയാണ് നടക്കുന്നത്?')}</legend>
            <div className="clear-both mt-4">
              <span className="label" id="place.mode-label">{t('Temple or church', 'ക്ഷേത്രം അല്ലെങ്കിൽ പള്ളി')}</span>
              <div className="seg" role="group" aria-labelledby="place.mode-label">
                <button
                  type="button"
                  aria-pressed={placeMode === 'listed'}
                  onClick={() => setPlaceModeTo('listed')}
                  className={clsx('seg-btn', placeMode === 'listed' && 'seg-btn-on')}
                >
                  {t('Listed', 'പട്ടികയിലുള്ളത്')}
                </button>
                <button
                  type="button"
                  aria-pressed={placeMode === 'new'}
                  onClick={() => setPlaceModeTo('new')}
                  className={clsx('seg-btn', placeMode === 'new' && 'seg-btn-on')}
                >
                  {t('Not listed yet', 'പട്ടികയിലില്ല')}
                </button>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">
                {placeMode === 'listed'
                  ? t(
                      'Find the temple or church that is already on the map. If it is missing, choose “Not listed yet” to add it along with the ulsavam.',
                      'മാപ്പിൽ ഇതിനകം ഉള്ള ക്ഷേത്രമോ പള്ളിയോ കണ്ടെത്തുക. അത് ഇല്ലെങ്കിൽ ഉത്സവത്തോടൊപ്പം ചേർക്കാൻ “പട്ടികയിലില്ല” തിരഞ്ഞെടുക്കുക.',
                    )
                  : t(
                      'Add a temple or church that is not on the map yet. A moderator will review it and list it together with the ulsavam.',
                      'ഇതുവരെ മാപ്പിലില്ലാത്ത ക്ഷേത്രമോ പള്ളിയോ ചേർക്കുക. ഉത്സവത്തോടൊപ്പം ഇതും പരിശോധിച്ച് പട്ടികയിൽ ചേർക്കും.',
                    )}
              </p>
            </div>
            <div className="clear-both mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="place.district_id" label={t('District', 'ജില്ല')} required error={errors['place.district_id']}>
                <Select
                  value={districtId}
                  onChange={(e) => changeDistrict(e.target.value)}
                >
                  <option value="">{t('Choose a district', 'ഒരു ജില്ല തിരഞ്ഞെടുക്കുക')}</option>
                  {districts.map((d) => (
                    <option key={d.properties.id} value={String(d.properties.id)}>
                      {lang === 'ml' && d.properties.name_ml ? d.properties.name_ml : d.properties.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="relative">
                <Field
                  id="place.name"
                  label={placeMode === 'new' ? t('New temple or church name', 'പുതിയ ക്ഷേത്രത്തിന്റെയോ പള്ളിയുടെയോ പേര്') : t('Temple or church name', 'ക്ഷേത്രത്തിന്റെയോ പള്ളിയുടെയോ പേര്')}
                  required
                  error={errors['place.name']}
                  hint={
                    !districtId
                      ? placeMode === 'new'
                        ? t('Choose a district first so the pin can be placed inside it.', 'പിൻ ജില്ലയ്ക്കുള്ളിൽ വയ്ക്കാൻ ആദ്യം ഒരു ജില്ല തിരഞ്ഞെടുക്കുക.')
                        : t('Choose a district first to see matching temples and churches.', 'പൊരുത്തപ്പെടുന്ന ക്ഷേത്രങ്ങളും പള്ളികളും കാണാൻ ആദ്യം ഒരു ജില്ല തിരഞ്ഞെടുക്കുക.')
                      : undefined
                  }
                >
                  <input
                    value={placeName}
                    onChange={(e) => {
                      pickedPlaceNameRef.current = null;
                      setPickedInstitutionId(null);
                      setPlaceName(e.target.value);
                      if (placeMode === 'listed') setPlaceSearchOpen(true);
                      clearError('place.name');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') closePlaceSuggestions();
                    }}
                    className={clsx('input', errors['place.name'] && 'input-error')}
                    maxLength={120}
                    autoComplete="off"
                    placeholder={placeMode === 'new' ? t('e.g. Sree Krishna Temple, Thrikkakara', 'ഉദാ: ശ്രീകൃഷ്ണ ക്ഷേത്രം, തൃക്കാക്കര') : t('e.g. Vadakkunnathan Temple', 'ഉദാ: വടക്കുന്നാഥൻ ക്ഷേത്രം')}
                  />
                </Field>
                {showPlaceSuggestions && (
                  <div
                    id="place-suggestions"
                    role="region"
                    aria-label={t('Matching places of worship', 'പൊരുത്തപ്പെടുന്ന ആരാധനാലയങ്ങൾ')}
                    aria-live="polite"
                    className="mt-2 rounded-[4px] border border-rule bg-surface p-1.5 shadow-pop"
                  >
                    <p className="px-2 py-1 text-sm font-semibold text-ink-700">
                      {t(`Temples and churches in ${districtLabel}`, `${districtLabel}യിലെ ക്ഷേത്രങ്ങളും പള്ളികളും`)}
                    </p>
                    {placeSearchLoading ? (
                      <p className="px-2 py-2 text-sm text-ink-500">{t('Searching…', 'തിരയുന്നു…')}</p>
                    ) : placeSearchError ? (
                      <p className="px-2 py-2 text-sm leading-relaxed text-ink-500">
                        {t('Could not search right now. Enter the name and place the pin on the map.', 'ഇപ്പോൾ തിരയാനായില്ല. പേര് നൽകി മാപ്പിൽ പിൻ വയ്ക്കുക.')}
                      </p>
                    ) : placeSuggestions.length === 0 ? (
                      <p className="px-2 py-2 text-sm leading-relaxed text-ink-500">
                        {t('No matching temple or church here. Choose “Not listed yet” above to add it as a new place.', 'പൊരുത്തപ്പെടുന്ന ക്ഷേത്രമോ പള്ളിയോ ഇവിടെ ഇല്ല. പുതിയ സ്ഥലമായി ചേർക്കാൻ മുകളിൽ “പട്ടികയിലില്ല” തിരഞ്ഞെടുക്കുക.')}
                      </p>
                    ) : (
                      <ul className="space-y-0.5">
                        {placeSuggestions.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => pickPlace(item)}
                              className="flex w-full items-start justify-between gap-2 rounded-[4px] px-2.5 py-2 text-left transition-colors hover:bg-sunk focus-visible:bg-sunk focus-visible:outline-none"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-[15px] font-semibold text-ink-900">
                                  {lang === 'ml' && item.name_local ? item.name_local : item.name}
                                </span>
                                <span className="mt-0.5 block text-sm text-ink-500">
                                  {item.type === 'church' ? t('Church', 'പള്ളി') : t('Temple', 'ക്ഷേത്രം')}
                                  {item.taluk ? `, ${item.taluk.name}` : ''}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="px-2 pb-1 pt-1.5 text-sm leading-snug text-ink-500">
                      {t('Pick a match, or choose “Not listed yet” if it is missing.', 'പൊരുത്തം തിരഞ്ഞെടുക്കുക, ഇല്ലെങ്കിൽ “പട്ടികയിലില്ല” തിരഞ്ഞെടുക്കുക.')}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {placeMode === 'listed' ? (
              pickedInstitutionId ? (
                <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-[4px] border border-rule bg-surface p-4">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-ink-900">{placeName}</p>
                    <p className="mt-0.5 text-sm text-ink-500">
                      {placeType === 'church' ? t('Church', 'പള്ളി') : t('Temple', 'ക്ഷേത്രം')}
                      {districtLabel ? `, ${districtLabel}` : ''}
                    </p>
                    {latitude !== null && longitude !== null && (
                      <p className="tnum mt-1 text-sm text-ink-600">{latitude.toFixed(4)}°N, {longitude.toFixed(4)}°E</p>
                    )}
                  </div>
                  <button type="button" onClick={clearPickedPlace} className="btn btn-outline btn-sm">
                    {t('Choose another', 'മറ്റൊന്ന് തിരഞ്ഞെടുക്കുക')}
                  </button>
                </div>
              ) : !showPlaceSuggestions ? (
                <p className="mt-4 text-sm leading-relaxed text-ink-500">
                  {t(
                    'Pick a temple or church from the list above. To add one that is not listed, choose “Not listed yet”.',
                    'മുകളിലെ പട്ടികയിൽ നിന്ന് ഒരു ക്ഷേത്രമോ പള്ളിയോ തിരഞ്ഞെടുക്കുക. പട്ടികയിലില്ലാത്ത ഒന്ന് ചേർക്കാൻ “പട്ടികയിലില്ല” തിരഞ്ഞെടുക്കുക.',
                  )}
                </p>
              ) : null
            ) : (
              <>
            <div className="mt-4">
              <span className="label">{t('Place of worship', 'ആരാധനാലയം')} <span className="text-ink-600" aria-hidden>*</span></span>
              <div
                id="place.type"
                tabIndex={-1}
                className="seg focus:outline-none"
                role="group"
                aria-label={t('Place type', 'സ്ഥല തരം')}
                aria-invalid={errors['place.type'] ? true : undefined}
                aria-describedby={errors['place.type'] ? 'place.type-error' : undefined}
              >
                {([
                  { value: 'temple' as const, label: t('Temple', 'ക്ഷേത്രം') },
                  { value: 'church' as const, label: t('Church', 'പള്ളി') },
                ]).map((opt) => {
                  const active = placeType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPlaceType(opt.value)}
                      className={clsx('seg-btn', active && 'seg-btn-on')}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {errors['place.type'] && <span id="place.type-error" className="field-error" role="alert">{errors['place.type']}</span>}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="label !mb-0">
                  {t('Pin the exact spot', 'കൃത്യമായ സ്ഥാനം അടയാളപ്പെടുത്തുക')} <span className="text-ink-600" aria-hidden>*</span>
                </span>
                {latitude !== null && longitude !== null && (
                  <span className="tnum text-sm font-medium text-ink-700">
                    {latitude.toFixed(4)}°N, {longitude.toFixed(4)}°E
                  </span>
                )}
              </div>
              {districtId ? (
                <PinPickerMap
                  key={districtId}
                  latitude={latitude}
                  longitude={longitude}
                  center={districtCenter}
                  onChange={handleMapPin}
                  height={300}
                />
              ) : (
                <div className="grid h-[300px] place-items-center border-y border-rule bg-sunk/40 px-6 text-center">
                  <div>
                    <p className="text-[15px] font-semibold text-ink-700">{t('Choose a district first', 'ആദ്യം ഒരു ജില്ല തിരഞ്ഞെടുക്കുക')}</p>
                    <p className="mt-1 text-sm text-ink-500">{t('The map will open there so you can drop the pin.', 'പിൻ വയ്ക്കാൻ മാപ്പ് അവിടെ തുറക്കും.')}</p>
                  </div>
                </div>
              )}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="place.latitude" className="label">
                    {t('Latitude', 'അക്ഷാംശം')}
                  </label>
                  <input
                    id="place.latitude"
                    type="number"
                    inputMode="decimal"
                    step="0.000001"
                    min={8}
                    max={13}
                    value={latText}
                    onChange={(e) => handleLatChange(e.target.value)}
                    disabled={!districtId}
                    className={clsx('input tnum disabled:cursor-not-allowed disabled:opacity-50', placePinError && 'input-error')}
                    aria-invalid={placePinError ? true : undefined}
                    aria-describedby={placePinError ? 'place.latitude-error' : undefined}
                    placeholder="10.527600"
                  />
                </div>
                <div>
                  <label htmlFor="place.longitude" className="label">
                    {t('Longitude', 'രേഖാംശം')}
                  </label>
                  <input
                    id="place.longitude"
                    type="number"
                    inputMode="decimal"
                    step="0.000001"
                    min={74.5}
                    max={77.8}
                    value={lngText}
                    onChange={(e) => handleLngChange(e.target.value)}
                    disabled={!districtId}
                    className={clsx('input tnum disabled:cursor-not-allowed disabled:opacity-50', placePinError && 'input-error')}
                    aria-invalid={placePinError ? true : undefined}
                    aria-describedby={placePinError ? 'place.latitude-error' : undefined}
                    placeholder="76.214400"
                  />
                </div>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">
                {t(
                  'Tap the map or drag the pin to the temple or church. You can also type the coordinates above. It must fall inside the chosen district.',
                  'മാപ്പിൽ ടാപ്പ് ചെയ്യുകയോ പിൻ വലിച്ച് ക്ഷേത്രത്തിലോ പള്ളിയിലോ വയ്ക്കുകയോ ചെയ്യുക. മുകളിൽ നിർദ്ദേശാങ്കങ്ങൾ ടൈപ്പ് ചെയ്യാനും കഴിയും. തിരഞ്ഞെടുത്ത ജില്ലയ്ക്കുള്ളിൽ തന്നെയായിരിക്കണം.',
                )}
              </p>
              {placePinError && (
                <span id="place.latitude-error" className="field-error" role="alert">{placePinError}</span>
              )}
            </div>
              </>
            )}
          </fieldset>

          {/* Photos and source */}
          <fieldset className="mt-8 border-t border-rule pt-7">
            <legend className="float-left w-full font-display text-[20px] font-semibold leading-snug text-ink-900">{t('Photos and source', 'ഫോട്ടോകളും സ്രോതസ്സും')}</legend>
            <div className="clear-both grid gap-4 pt-4">
              <PhotoPicker files={photos} onChange={(next) => { setPhotos(next); clearError('photos'); }} error={errors.photos} disabled={submitting} />
              <Field
                id="source_note"
                label={t('Where did you hear about it?', 'ഇതിനെക്കുറിച്ച് എവിടെ നിന്ന് അറിഞ്ഞു?')}
                error={errors.source_note}
                hint={t('A notice, poster, temple announcement or news report helps the moderator verify.', 'ഒരു നോട്ടീസ്, പോസ്റ്റർ, ക്ഷേത്ര പ്രഖ്യാപനം അല്ലെങ്കിൽ വാർത്താ റിപ്പോർട്ട് മോഡറേറ്ററെ സ്ഥിരീകരിക്കാൻ സഹായിക്കും.')}
              >
                <input
                  value={sourceNote}
                  onChange={(e) => { setSourceNote(e.target.value); clearError('source_note'); }}
                  className={clsx('input', errors.source_note && 'input-error')}
                  maxLength={400}
                  placeholder={t('e.g. Temple notice board, Mathrubhumi, parish bulletin', 'ഉദാ: ക്ഷേത്ര നോട്ടീസ് ബോർഡ്, മാതൃഭൂമി, ഇടവക ബുള്ളറ്റിൻ')}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="submitter_name" label={t('Your name', 'നിങ്ങളുടെ പേര്')} error={errors.submitter_name}>
                  <input
                    value={submitterName}
                    onChange={(e) => { setSubmitterName(e.target.value); clearError('submitter_name'); }}
                    className={clsx('input', errors.submitter_name && 'input-error')}
                    maxLength={80}
                    placeholder={t('Optional credit', 'ക്രെഡിറ്റ് നൽകണമെങ്കിൽ')}
                  />
                </Field>
                <Field
                  id="submitter_contact"
                  label={t('Contact', 'ബന്ധപ്പെടാനുള്ള വിവരം')}
                  error={errors.submitter_contact}
                  hint={t('Never shown publicly. Used only if we need to verify.', 'പരസ്യമായി ഒരിക്കലും കാണിക്കില്ല. സ്ഥിരീകരിക്കേണ്ടി വന്നാൽ മാത്രം ഉപയോഗിക്കും.')}
                >
                  <input
                    value={submitterContact}
                    onChange={(e) => { setSubmitterContact(e.target.value); clearError('submitter_contact'); }}
                    className={clsx('input', errors.submitter_contact && 'input-error')}
                    maxLength={120}
                    placeholder={t('Email or phone', 'ഇമെയിൽ അല്ലെങ്കിൽ ഫോൺ')}
                  />
                </Field>
              </div>
            </div>
          </fieldset>

          {/* Send for review */}
          <fieldset className="mt-8 border-t border-rule pt-7">
            <legend className="float-left w-full font-display text-[20px] font-semibold leading-snug text-ink-900">{t('Send for review', 'പരിശോധനയ്ക്കായി അയയ്ക്കുക')}</legend>
            <div className="clear-both pt-4">
              <button type="submit" className="btn-primary w-full sm:w-auto" disabled={submitting}>
                {submitting ? <Spinner /> : null}
                {submitting ? t('Sending…', 'അയയ്ക്കുന്നു…') : t('Send for review', 'പരിശോധനയ്ക്കായി അയയ്ക്കുക')}
              </button>
            </div>
            <div className="mt-6 max-w-[60ch] text-sm leading-relaxed text-ink-600">
              <p>
                {t(
                  'A moderator checks the place, date and pin by hand, then publishes the entry on the map. Dates are kept per year and never copied over.',
                  'സ്ഥലം, തീയതി, പിൻ എന്നിവ ഒരു മോഡറേറ്റർ കൈകൊണ്ട് പരിശോധിച്ച ശേഷം എൻട്രി മാപ്പിൽ പ്രസിദ്ധീകരിക്കും. തീയതികൾ വർഷം തോറും വെവ്വേറെ സൂക്ഷിക്കുന്നു, ഒരിക്കലും പകർത്തുന്നില്ല.',
                )}
              </p>
              <p className="mt-2">
                {t(
                  'Found a mistake on an existing page? The same form works: add the correct ulsavam with a note on what is wrong and a moderator will merge it.',
                  'നിലവിലുള്ള ഒരു പേജിൽ തെറ്റ് കണ്ടോ? ഇതേ ഫോം തന്നെ ഉപയോഗിക്കാം: ശരിയായ ഉത്സവവും എന്താണ് തെറ്റെന്ന കുറിപ്പും ചേർത്ത് അയയ്ക്കുക; മോഡറേറ്റർ അത് ലയിപ്പിക്കും.',
                )}
              </p>
              <p className="mt-2">
                {t('By sending, you confirm the details are accurate. The ', 'അയയ്ക്കുന്നതിലൂടെ വിവരങ്ങൾ കൃത്യമാണെന്ന് സ്ഥിരീകരിക്കുന്നു. ')}
                <Link to="/terms" className="font-medium text-ink-900 underline decoration-rule underline-offset-4 hover:decoration-ink-900">{t('terms', 'ഉപയോഗ നിബന്ധനകളും')}</Link>
                {t(' and ', ' ')}
                <Link to="/privacy" className="font-medium text-ink-900 underline decoration-rule underline-offset-4 hover:decoration-ink-900">{t('privacy notice', 'സ്വകാര്യതാ നോട്ടീസും')}</Link>
                {t(' apply.', ' ബാധകമാണ്.')}
              </p>
            </div>
          </fieldset>
        </form>
      </div>
    </div>
  );
}
