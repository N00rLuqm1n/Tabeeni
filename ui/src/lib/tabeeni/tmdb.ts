// SPDX-License-Identifier: MIT OR Apache-2.0

import type { Lang } from './i18n.svelte';
import type { ProviderInfo } from './providers';
import type { MediaItem, MediaKind } from './store.svelte';

const TMDB_KEY_STORAGE = 'tabeeni.tmdbApiKey';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMG_POSTER = 'https://image.tmdb.org/t/p/w500';
const IMG_BACKDROP = 'https://image.tmdb.org/t/p/original';

export function getTmdbApiKey(): string {
  try {
    return localStorage.getItem(TMDB_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setTmdbApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(TMDB_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(TMDB_KEY_STORAGE);
    }
  } catch {
    // ignore
  }
}

export interface GenreOption {
  id: number;
  ar: string;
  en: string;
}

export const MOVIE_GENRES: GenreOption[] = [
  { id: 28, ar: 'أكشن', en: 'Action' },
  { id: 12, ar: 'مغامرة', en: 'Adventure' },
  { id: 16, ar: 'أنيميشن', en: 'Animation' },
  { id: 35, ar: 'كوميديا', en: 'Comedy' },
  { id: 80, ar: 'جريمة', en: 'Crime' },
  { id: 99, ar: 'وثائقي', en: 'Documentary' },
  { id: 18, ar: 'دراما', en: 'Drama' },
  { id: 10751, ar: 'عائلي', en: 'Family' },
  { id: 14, ar: 'فانتازيا', en: 'Fantasy' },
  { id: 36, ar: 'تاريخ', en: 'History' },
  { id: 27, ar: 'رعب', en: 'Horror' },
  { id: 10402, ar: 'موسيقى', en: 'Music' },
  { id: 9648, ar: 'غموض', en: 'Mystery' },
  { id: 10749, ar: 'رومانسية', en: 'Romance' },
  { id: 878, ar: 'خيال علمي', en: 'Sci-Fi' },
  { id: 10770, ar: 'فيلم تلفزيوني', en: 'TV Movie' },
  { id: 53, ar: 'إثارة', en: 'Thriller' },
  { id: 10752, ar: 'حرب', en: 'War' },
  { id: 37, ar: 'ويسترن', en: 'Western' },
];

export const TV_GENRES: GenreOption[] = [
  { id: 10759, ar: 'أكشن ومغامرة', en: 'Action & Adventure' },
  { id: 16, ar: 'أنيميشن', en: 'Animation' },
  { id: 35, ar: 'كوميديا', en: 'Comedy' },
  { id: 80, ar: 'جريمة', en: 'Crime' },
  { id: 99, ar: 'وثائقي', en: 'Documentary' },
  { id: 18, ar: 'دراما', en: 'Drama' },
  { id: 10751, ar: 'عائلي', en: 'Family' },
  { id: 10762, ar: 'أطفال', en: 'Kids' },
  { id: 9648, ar: 'غموض', en: 'Mystery' },
  { id: 10763, ar: 'أخبار', en: 'News' },
  { id: 10764, ar: 'واقع', en: 'Reality' },
  { id: 10765, ar: 'خيال علمي وفانتازيا', en: 'Sci-Fi & Fantasy' },
  { id: 10766, ar: 'دراما طويلة', en: 'Soap' },
  { id: 10767, ar: 'حواري', en: 'Talk' },
  { id: 10768, ar: 'حرب وسياسة', en: 'War & Politics' },
  { id: 37, ar: 'ويسترن', en: 'Western' },
];

interface TmdbRawItem {
  id: number;
  media_type?: 'movie' | 'tv';
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  original_language?: string;
}

function mapRawItem(raw: TmdbRawItem, forcedType?: 'movie' | 'tv'): MediaItem {
  const mediaType = forcedType ?? (raw.media_type === 'tv' ? 'tv' : 'movie');
  const genres = raw.genre_ids ?? [];
  const isAnime = genres.includes(16) && raw.original_language === 'ja';
  const kind: MediaKind = isAnime ? 'anime' : mediaType;
  const date = raw.release_date ?? raw.first_air_date ?? '';
  return {
    id: raw.id,
    mediaType,
    kind,
    title: raw.title ?? raw.name ?? 'Untitled',
    originalTitle: raw.original_title ?? raw.original_name,
    overview: raw.overview ?? '',
    posterUrl: raw.poster_path ? `${IMG_POSTER}${raw.poster_path}` : null,
    backdropUrl: raw.backdrop_path ? `${IMG_BACKDROP}${raw.backdrop_path}` : null,
    rating: Math.round((raw.vote_average ?? 0) * 10) / 10,
    year: date.slice(0, 4) || '2025',
    genres,
  };
}

async function tmdbGet<T>(path: string, params: Record<string, string>, lang: Lang): Promise<T> {
  const apiKey = getTmdbApiKey();
  const url = new URL(`${TMDB_BASE}${path}`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('language', lang === 'ar' ? 'ar-SA' : 'en-US');
  for (const [k, v] of Object.entries(params)) {
    if (v !== '') url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`TMDB HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

const DEMO_MOVIES: MediaItem[] = [
  {
    id: 101,
    mediaType: 'movie',
    kind: 'movie',
    title: 'كثبان: الجزء الثاني',
    originalTitle: 'Dune: Part Two',
    overview:
      'يتحد بول أتريديس مع الفريمن في رحلة انتقامية ضد المتآمرين الذين دمروا عائلته، وسط صراع ملحمي على مصير الكون.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.4,
    year: '2024',
    genres: [878, 12],
    accentColor: '#c26d27',
  },
  {
    id: 102,
    mediaType: 'movie',
    kind: 'movie',
    title: 'أوبنهايمر',
    originalTitle: 'Oppenheimer',
    overview:
      'قصة العالم الفيزيائي روبرت أوبنهايمر ودوره المحوري في مشروع مانهاتن وتطوير السلاح النووي.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.2,
    year: '2023',
    genres: [18],
    accentColor: '#b91c1c',
  },
  {
    id: 103,
    mediaType: 'movie',
    kind: 'movie',
    title: 'إنترستيلار',
    originalTitle: 'Interstellar',
    overview:
      'مجموعة من المستكشفين يسافرون عبر ثقب دودي في الفضاء بحثاً عن موطن جديد للبشرية.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.7,
    year: '2014',
    genres: [878, 18],
    accentColor: '#1d4ed8',
  },
  {
    id: 104,
    mediaType: 'movie',
    kind: 'movie',
    title: 'باتمان',
    originalTitle: 'The Batman',
    overview:
      'في عامه الثاني لمكافحة الجريمة، يكشف باتمان الفساد المتجذر في مدينة غوثام أثناء مطاردته للريدلر.',
    posterUrl: null,
    backdropUrl: null,
    rating: 7.7,
    year: '2022',
    genres: [80, 28],
    accentColor: '#991b1b',
  },
  {
    id: 105,
    mediaType: 'movie',
    kind: 'movie',
    title: 'سبايدرمان: عبر عالم العنكبوت',
    originalTitle: 'Spider-Man: Across the Spider-Verse',
    overview:
      'ينطلق مايلز موراليس في مغامرة عبر الأكوان المتعددة مع غوين ستيسي وفريق من أبطال العنكبوت.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.4,
    year: '2023',
    genres: [16, 28],
    accentColor: '#dc2626',
  },
  {
    id: 106,
    mediaType: 'movie',
    kind: 'movie',
    title: 'كل شيء في كل مكان دفعة واحدة',
    originalTitle: 'Everything Everywhere All at Once',
    overview:
      'تجد مهاجرة صينية نفسها متورطة في مغامرة مجنونة عبر الأكوان الموازية لإنقاذ الوجود.',
    posterUrl: null,
    backdropUrl: null,
    rating: 7.8,
    year: '2022',
    genres: [28, 878],
    accentColor: '#7c3aed',
  },
];

const DEMO_TV: MediaItem[] = [
  {
    id: 201,
    mediaType: 'tv',
    kind: 'tv',
    title: 'آخرنا',
    originalTitle: 'The Last of Us',
    overview:
      'بعد عشرين عاماً من انهيار الحضارة الحديثة، يتولى ناجٍ خشن مهمة تهريب فتاة عبر أمريكا المدمرة.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.6,
    year: '2023',
    genres: [18, 10765],
    accentColor: '#15803d',
  },
  {
    id: 202,
    mediaType: 'tv',
    kind: 'tv',
    title: 'اختلال ضال',
    originalTitle: 'Breaking Bad',
    overview:
      'معلم كيمياء في المرحلة الثانوية يتحول إلى تصنيع وتجارة الممنوعات لتأمين مستقبل عائلته.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.9,
    year: '2008',
    genres: [18, 80],
    accentColor: '#047857',
  },
  {
    id: 203,
    mediaType: 'tv',
    kind: 'tv',
    title: 'سيفيرانس',
    originalTitle: 'Severance',
    overview:
      'موظفو شركة غامضة يخضعون لإجراء جراحي يفصل ذكرياتهم المهنية عن حياتهم الشخصية تماماً.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.4,
    year: '2022',
    genres: [18, 9648],
    accentColor: '#0369a1',
  },
  {
    id: 204,
    mediaType: 'tv',
    kind: 'tv',
    title: 'بيت التنين',
    originalTitle: 'House of the Dragon',
    overview:
      'قصة آل تارغاريان والصراع الدموي على العرش الحديدي قبل مئتي عام من أحداث صراع العروش.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.4,
    year: '2022',
    genres: [10765, 18],
    accentColor: '#b91c1c',
  },
  {
    id: 205,
    mediaType: 'tv',
    kind: 'tv',
    title: 'أشياء غريبة',
    originalTitle: 'Stranger Things',
    overview:
      'اختفاء طفل في بلدة صغيرة يكشف عن تجارب سرية وقوى خارقة وبوابة إلى عالم مقلوب.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.6,
    year: '2016',
    genres: [18, 10765],
    accentColor: '#e50914',
  },
];

const DEMO_ANIME: MediaItem[] = [
  {
    id: 301,
    mediaType: 'tv',
    kind: 'anime',
    title: 'هجوم العمالقة',
    originalTitle: 'Attack on Titan',
    overview:
      'تعيش البشرية داخل أسوار شاهقة لحماية نفسها من عمالقة يلتهمون البشر، حتى يسقط السور الأول.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.7,
    year: '2013',
    genres: [16, 10759],
    accentColor: '#991b1b',
  },
  {
    id: 302,
    mediaType: 'tv',
    kind: 'anime',
    title: 'جوجوتسو كايسن',
    originalTitle: 'Jujutsu Kaisen',
    overview:
      'ينضم طالب ثانوي إلى مدرسة سرية للسحرة لمواجهة اللعنات بعد ابتلاعه إصبعاً ملعوناً.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.6,
    year: '2020',
    genres: [16, 10759],
    accentColor: '#1d4ed8',
  },
  {
    id: 303,
    mediaType: 'tv',
    kind: 'anime',
    title: 'فريرين: ما وراء نهاية الرحلة',
    originalTitle: 'Frieren: Beyond Journey’s End',
    overview:
      'تتأمل ساحرة إلف خالدة معنى الحياة والصداقة بعد انتهاء مغامرتها الكبرى بهزيمة ملك الشياطين.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.8,
    year: '2023',
    genres: [16, 10765],
    accentColor: '#0d9488',
  },
  {
    id: 304,
    mediaType: 'movie',
    kind: 'anime',
    title: 'المخطوفة',
    originalTitle: 'Spirited Away',
    overview:
      'تضل فتاة صغيرة طريقها إلى عالم الأرواح والآلهة وعليها العمل لتحرير والديها.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.5,
    year: '2001',
    genres: [16, 14],
    accentColor: '#059669',
  },
  {
    id: 305,
    mediaType: 'tv',
    kind: 'anime',
    title: 'قاتل الشياطين',
    originalTitle: 'Demon Slayer',
    overview:
      'ينطلق تانجيرو في رحلة ليصبح قاتل شياطين ويعيد شقيقته نيزوكو إلى هيئتها البشرية.',
    posterUrl: null,
    backdropUrl: null,
    rating: 8.7,
    year: '2019',
    genres: [16, 10759],
    accentColor: '#ea580c',
  },
];

function demoForLang(items: MediaItem[], lang: Lang): MediaItem[] {
  if (lang === 'ar') return items;
  return items.map((item) => ({
    ...item,
    title: item.originalTitle ?? item.title,
  }));
}

export interface HomeFeed {
  isDemo: boolean;
  hero: MediaItem;
  trending: MediaItem[];
  latestMovies: MediaItem[];
  latestTv: MediaItem[];
  anime: MediaItem[];
  recentlyAdded: MediaItem[];
}

function pickDefined(items: (MediaItem | undefined)[]): MediaItem[] {
  return items.filter((item): item is MediaItem => item !== undefined);
}

const FALLBACK_HERO: MediaItem = {
  id: 101,
  mediaType: 'movie',
  kind: 'movie',
  title: 'كثبان: الجزء الثاني',
  originalTitle: 'Dune: Part Two',
  overview:
    'يتحد بول أتريديس مع الفريمن في رحلة انتقامية ضد المتآمرين الذين دمروا عائلته، وسط صراع ملحمي على مصير الكون.',
  posterUrl: null,
  backdropUrl: null,
  rating: 8.4,
  year: '2024',
  genres: [878, 12],
  accentColor: '#c26d27',
};

export async function fetchHomeFeed(lang: Lang): Promise<HomeFeed> {
  if (!getTmdbApiKey()) {
    const movies = demoForLang(DEMO_MOVIES, lang);
    const tv = demoForLang(DEMO_TV, lang);
    const anime = demoForLang(DEMO_ANIME, lang);
    const trending = pickDefined([movies[0], tv[0], anime[0], movies[1], tv[2], anime[2]]);
    return {
      isDemo: true,
      hero: movies[0] ?? FALLBACK_HERO,
      trending,
      latestMovies: movies,
      latestTv: tv,
      anime,
      recentlyAdded: pickDefined([tv[2], movies[4], anime[3], movies[2], tv[3]]),
    };
  }

  try {
    const [trendRes, movieRes, tvRes, animeRes] = await Promise.all([
      tmdbGet<{ results: TmdbRawItem[] }>('/trending/all/week', {}, lang),
      tmdbGet<{ results: TmdbRawItem[] }>('/movie/now_playing', {}, lang),
      tmdbGet<{ results: TmdbRawItem[] }>('/tv/on_the_air', {}, lang),
      tmdbGet<{ results: TmdbRawItem[] }>(
        '/discover/tv',
        { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' },
        lang,
      ),
    ]);

    const trending = trendRes.results
      .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
      .slice(0, 14)
      .map((r) => mapRawItem(r));
    const latestMovies = movieRes.results.slice(0, 14).map((r) => mapRawItem(r, 'movie'));
    const latestTv = tvRes.results.slice(0, 14).map((r) => mapRawItem(r, 'tv'));
    const anime = animeRes.results
      .slice(0, 14)
      .map((r) => ({ ...mapRawItem(r, 'tv'), kind: 'anime' as const }));

    const hero = trending[0] ?? latestMovies[0] ?? demoForLang(DEMO_MOVIES, lang)[0] ?? FALLBACK_HERO;

    return {
      isDemo: false,
      hero,
      trending,
      latestMovies,
      latestTv,
      anime,
      recentlyAdded: [...latestMovies.slice(0, 5), ...latestTv.slice(0, 5)],
    };
  } catch {
    const movies = demoForLang(DEMO_MOVIES, lang);
    const tv = demoForLang(DEMO_TV, lang);
    const anime = demoForLang(DEMO_ANIME, lang);
    return {
      isDemo: true,
      hero: movies[0] ?? FALLBACK_HERO,
      trending: pickDefined([movies[0], tv[0], anime[0], movies[1]]),
      latestMovies: movies,
      latestTv: tv,
      anime,
      recentlyAdded: [...movies.slice(1, 4), ...tv.slice(0, 3)],
    };
  }
}

export interface DiscoverFilters {
  query: string;
  genre: number | null;
  year: string;
  minRating: number;
  sortBy?: 'popularity.desc' | 'vote_average.desc' | 'newest' | undefined;
}

export async function discoverCatalog(
  kind: MediaKind,
  filters: DiscoverFilters,
  lang: Lang,
  page = 1,
): Promise<{ items: MediaItem[]; totalPages: number; isDemo: boolean }> {
  const apiKey = getTmdbApiKey();
  if (!apiKey) {
    const pool =
      kind === 'movie'
        ? DEMO_MOVIES
        : kind === 'tv'
          ? DEMO_TV
          : DEMO_ANIME;
    const localized = demoForLang(pool, lang).filter((item) => {
      if (filters.query && !item.title.toLowerCase().includes(filters.query.toLowerCase()) && !(item.originalTitle ?? '').toLowerCase().includes(filters.query.toLowerCase())) {
        return false;
      }
      if (filters.genre !== null && !item.genres.includes(filters.genre)) return false;
      if (filters.year && item.year !== filters.year) return false;
      if (filters.minRating > 0 && item.rating < filters.minRating) return false;
      return true;
    });
    return { items: localized, totalPages: 1, isDemo: true };
  }

  try {
    if (filters.query.trim()) {
      const endpoint = kind === 'movie' ? '/search/movie' : '/search/tv';
      const forced: 'movie' | 'tv' = kind === 'movie' ? 'movie' : 'tv';
      const res = await tmdbGet<{ results: TmdbRawItem[]; total_pages?: number }>(
        endpoint,
        { query: filters.query.trim(), page: String(page) },
        lang,
      );
      let items = res.results.map((r) => ({
        ...mapRawItem(r, forced),
        kind,
      }));
      if (filters.minRating > 0) {
        items = items.filter((i) => i.rating >= filters.minRating);
      }
      return { items, totalPages: res.total_pages ?? 1, isDemo: false };
    }

    const endpoint = kind === 'movie' ? '/discover/movie' : '/discover/tv';
    const forced: 'movie' | 'tv' = kind === 'movie' ? 'movie' : 'tv';
    const sortParam =
      filters.sortBy === 'newest'
        ? kind === 'movie'
          ? 'primary_release_date.desc'
          : 'first_air_date.desc'
        : (filters.sortBy ?? 'popularity.desc');
    const params: Record<string, string> = {
      sort_by: sortParam,
      page: String(page),
    };
    if (filters.sortBy === 'vote_average.desc') {
      params['vote_count.gte'] = '200';
    }
    if (kind === 'anime') {
      params.with_genres = filters.genre ? `16,${filters.genre}` : '16';
      params.with_original_language = 'ja';
    } else if (filters.genre !== null) {
      params.with_genres = String(filters.genre);
    }
    if (filters.year) {
      params[kind === 'movie' ? 'primary_release_year' : 'first_air_date_year'] = filters.year;
    }
    if (filters.minRating > 0) {
      params['vote_average.gte'] = String(filters.minRating);
      params['vote_count.gte'] = '50';
    }

    const res = await tmdbGet<{ results: TmdbRawItem[]; total_pages?: number }>(endpoint, params, lang);
    const items = res.results.map((r) => ({
      ...mapRawItem(r, forced),
      kind,
    }));
    return { items, totalPages: Math.min(500, res.total_pages ?? 1), isDemo: false };
  } catch {
    return {
      items: demoForLang(kind === 'movie' ? DEMO_MOVIES : kind === 'tv' ? DEMO_TV : DEMO_ANIME, lang),
      totalPages: 1,
      isDemo: true,
    };
  }
}

export interface PersonResult {
  id: number;
  name: string;
  department: string;
  profileUrl: string | null;
}

export interface MultiSearchResults {
  movies: MediaItem[];
  tv: MediaItem[];
  anime: MediaItem[];
  people: PersonResult[];
}

export async function searchMultiTmdb(query: string, lang: Lang): Promise<MultiSearchResults> {
  const q = query.trim();
  if (!q) return { movies: [], tv: [], anime: [], people: [] };

  if (!getTmdbApiKey()) {
    const low = q.toLowerCase();
    const match = (list: MediaItem[]): MediaItem[] =>
      demoForLang(list, lang).filter(
        (x) => x.title.toLowerCase().includes(low) || (x.originalTitle ?? '').toLowerCase().includes(low),
      );
    return {
      movies: match(DEMO_MOVIES),
      tv: match(DEMO_TV),
      anime: match(DEMO_ANIME),
      people: [],
    };
  }

  try {
    const res = await tmdbGet<{
      results: (TmdbRawItem & {
        name?: string;
        known_for_department?: string;
        profile_path?: string | null;
      })[];
    }>('/search/multi', { query: q }, lang);

    const movies: MediaItem[] = [];
    const tv: MediaItem[] = [];
    const anime: MediaItem[] = [];
    const people: PersonResult[] = [];

    for (const r of res.results) {
      if ((r.media_type as string) === 'person') {
        people.push({
          id: r.id,
          name: r.name ?? 'Unknown',
          department: r.known_for_department ?? 'Acting',
          profileUrl: r.profile_path ? `https://image.tmdb.org/t/p/w185${r.profile_path}` : null,
        });
      } else if (r.media_type === 'movie' || r.media_type === 'tv') {
        const mapped = mapRawItem(r);
        if (mapped.kind === 'anime') anime.push(mapped);
        else if (mapped.mediaType === 'tv') tv.push(mapped);
        else movies.push(mapped);
      }
    }
    return { movies, tv, anime, people };
  } catch {
    return { movies: [], tv: [], anime: [], people: [] };
  }
}

export type ProviderSortMode = 'popularity.desc' | 'newest' | 'vote_average.desc' | 'chronological';

export async function discoverByProvider(
  provider: ProviderInfo,
  tab: 'all' | 'movie' | 'tv' | 'anime',
  lang: Lang,
  page = 1,
  sortMode: ProviderSortMode = 'popularity.desc',
): Promise<{ items: MediaItem[]; totalPages: number; isDemo: boolean }> {
  if (!getTmdbApiKey()) {
    const all = demoForLang([...DEMO_MOVIES, ...DEMO_TV, ...DEMO_ANIME], lang);
    const filtered = tab === 'all' ? all : all.filter((i) => i.kind === tab);
    return { items: filtered, totalPages: 1, isDemo: true };
  }

  const pushUnratedLast = (list: MediaItem[]): MediaItem[] => {
    if (sortMode === 'chronological' || sortMode === 'newest') return list;
    const rated = list.filter((i) => i.rating > 0);
    const unrated = list.filter((i) => i.rating <= 0);
    return [...rated, ...unrated];
  };

  try {
    const buildParams = (isTv: boolean, isAnime: boolean): Record<string, string> => {
      const sortBy =
        sortMode === 'newest'
          ? isTv
            ? 'first_air_date.desc'
            : 'primary_release_date.desc'
          : sortMode === 'chronological'
            ? isTv
              ? 'first_air_date.asc'
              : 'primary_release_date.asc'
            : sortMode;
      const p: Record<string, string> = {
        sort_by: sortBy,
        page: String(page),
      };
      if (sortMode === 'vote_average.desc') {
        p['vote_count.gte'] = '150';
      }
      if (sortMode === 'popularity.desc' || sortMode === 'vote_average.desc') {
        p['vote_count.gte'] = p['vote_count.gte'] ?? '10';
      }
      if (provider.tmdbWatchProviderId) {
        p.with_watch_providers = String(provider.tmdbWatchProviderId);
        p.watch_region = 'US';
      } else if (provider.tmdbCompanyId) {
        p.with_companies = String(provider.tmdbCompanyId);
      } else if (isTv && provider.tmdbNetworkId) {
        p.with_networks = String(provider.tmdbNetworkId);
      }
      if (isAnime) {
        p.with_genres = '16';
        p.with_original_language = 'ja';
      }
      return p;
    };

    if (tab === 'movie') {
      const res = await tmdbGet<{ results: TmdbRawItem[]; total_pages?: number }>(
        '/discover/movie',
        buildParams(false, false),
        lang,
      );
      return {
        items: pushUnratedLast(res.results.map((r) => mapRawItem(r, 'movie'))),
        totalPages: Math.min(500, res.total_pages ?? 1),
        isDemo: false,
      };
    }
    if (tab === 'tv') {
      const res = await tmdbGet<{ results: TmdbRawItem[]; total_pages?: number }>(
        '/discover/tv',
        buildParams(true, false),
        lang,
      );
      return {
        items: pushUnratedLast(res.results.map((r) => mapRawItem(r, 'tv'))),
        totalPages: Math.min(500, res.total_pages ?? 1),
        isDemo: false,
      };
    }
    if (tab === 'anime') {
      const res = await tmdbGet<{ results: TmdbRawItem[]; total_pages?: number }>(
        '/discover/tv',
        buildParams(true, true),
        lang,
      );
      return {
        items: pushUnratedLast(
          res.results.map((r) => ({ ...mapRawItem(r, 'tv'), kind: 'anime' as const })),
        ),
        totalPages: Math.min(500, res.total_pages ?? 1),
        isDemo: false,
      };
    }

    const [mRes, tRes] = await Promise.all([
      tmdbGet<{ results: TmdbRawItem[]; total_pages?: number }>(
        '/discover/movie',
        buildParams(false, false),
        lang,
      ),
      tmdbGet<{ results: TmdbRawItem[]; total_pages?: number }>(
        '/discover/tv',
        buildParams(true, false),
        lang,
      ),
    ]);
    const combined = [
      ...mRes.results.map((r) => mapRawItem(r, 'movie')),
      ...tRes.results.map((r) => mapRawItem(r, 'tv')),
    ];
    if (sortMode === 'chronological') {
      combined.sort((a, b) => a.year.localeCompare(b.year));
    } else if (sortMode === 'newest') {
      combined.sort((a, b) => b.year.localeCompare(a.year));
    } else if (sortMode === 'vote_average.desc') {
      combined.sort((a, b) => b.rating - a.rating);
    }
    const maxPages = Math.min(500, Math.max(mRes.total_pages ?? 1, tRes.total_pages ?? 1));
    return {
      items: pushUnratedLast(combined),
      totalPages: maxPages,
      isDemo: false,
    };
  } catch {
    const all = demoForLang([...DEMO_MOVIES, ...DEMO_TV, ...DEMO_ANIME], lang);
    return { items: tab === 'all' ? all : all.filter((i) => i.kind === tab), totalPages: 1, isDemo: true };
  }
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profileUrl: string | null;
}

export interface SeasonSummary {
  seasonNumber: number;
  name: string;
  episodeCount: number;
}

export interface EpisodeItem {
  episodeNumber: number;
  name: string;
  overview: string;
  stillUrl: string | null;
  runtime: number | null;
}

export interface FullMediaDetails {
  imdbId: string | null;
  logoUrl: string | null;
  trailerKey: string | null;
  seasons: SeasonSummary[];
  director: string | null;
  writers: string[];
  production: string[];
  originalLanguage: string;
  status: string;
  runtimeMins: number | null;
  cast: CastMember[];
  collectionName: string | null;
  collectionParts: MediaItem[];
  recommendations: MediaItem[];
}

interface TmdbDetailResponse {
  imdb_id?: string | null;
  original_language?: string;
  status?: string;
  runtime?: number | null;
  episode_run_time?: number[];
  seasons?: { season_number: number; name?: string; episode_count?: number }[];
  production_companies?: { name: string }[];
  belongs_to_collection?: { id: number; name: string } | null;
  external_ids?: { imdb_id?: string | null };
  images?: {
    logos?: { file_path?: string; iso_639_1?: string | null }[];
  };
  videos?: {
    results?: { key: string; site: string; type: string; official?: boolean }[];
  };
  credits?: {
    cast?: { id: number; name: string; character?: string; profile_path?: string | null }[];
    crew?: { name: string; job?: string; department?: string }[];
  };
  recommendations?: { results?: TmdbRawItem[] };
}

interface TmdbCollectionResponse {
  name?: string;
  parts?: TmdbRawItem[];
}

const DEMO_IMDB: Record<number, string> = {
  101: 'tt15239678',
  102: 'tt15398776',
  103: 'tt0816692',
  104: 'tt1877830',
  105: 'tt9362722',
  106: 'tt6710474',
  201: 'tt3581920',
  202: 'tt0903747',
  203: 'tt11280740',
  204: 'tt11198330',
  205: 'tt4574334',
  301: 'tt2560140',
  302: 'tt12343534',
  303: 'tt22248376',
  304: 'tt0245429',
  305: 'tt9335498',
};

export async function fetchFullDetails(
  item: MediaItem,
  lang: Lang,
): Promise<FullMediaDetails> {
  if (!getTmdbApiKey()) {
    const pool = demoForLang([...DEMO_MOVIES, ...DEMO_TV, ...DEMO_ANIME], lang);
    const recs = pool.filter((x) => x.id !== item.id).slice(0, 6);
    return {
      imdbId: DEMO_IMDB[item.id] ?? null,
      logoUrl: null,
      trailerKey: null,
      seasons:
        item.mediaType === 'tv'
          ? [
              { seasonNumber: 1, name: lang === 'ar' ? 'الموسم 1' : 'Season 1', episodeCount: 8 },
              { seasonNumber: 2, name: lang === 'ar' ? 'الموسم 2' : 'Season 2', episodeCount: 8 },
            ]
          : [],
      director: item.mediaType === 'movie' ? 'Denis Villeneuve' : 'Craig Mazin',
      writers: ['Jon Spaihts', 'Craig Mazin'],
      production: ['Legendary Pictures', 'Warner Bros.'],
      originalLanguage: item.kind === 'anime' ? 'ja' : 'en',
      status: 'Released',
      runtimeMins: item.mediaType === 'movie' ? 148 : 52,
      cast: [
        { id: 1, name: 'Timothée Chalamet', character: 'Paul Atreides', profileUrl: null },
        { id: 2, name: 'Zendaya', character: 'Chani', profileUrl: null },
        { id: 3, name: 'Rebecca Ferguson', character: 'Lady Jessica', profileUrl: null },
        { id: 4, name: 'Javier Bardem', character: 'Stilgar', profileUrl: null },
        { id: 5, name: 'Josh Brolin', character: 'Gurney Halleck', profileUrl: null },
        { id: 6, name: 'Austin Butler', character: 'Feyd-Rautha', profileUrl: null },
      ],
      collectionName: item.id === 101 ? (lang === 'ar' ? 'سلسلة كثبان' : 'Dune Collection') : null,
      collectionParts: item.id === 101 ? pool.filter((x) => x.id === 101 || x.id === 103) : [],
      recommendations: recs,
    };
  }

  try {
    const data = await tmdbGet<TmdbDetailResponse>(
      `/${item.mediaType}/${item.id}`,
      {
        append_to_response: 'videos,credits,recommendations,images,external_ids',
        include_video_language: 'ar,en,null',
        include_image_language: 'ar,en,null',
      },
      lang,
    );

    const videos = data.videos?.results ?? [];
    const ytTrailer =
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ??
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ??
      videos.find((v) => v.site === 'YouTube' && v.type === 'Teaser') ??
      videos.find((v) => v.site === 'YouTube');

    const crew = data.credits?.crew ?? [];
    const director = crew.find((c) => c.job === 'Director')?.name ?? null;
    const writers = Array.from(
      new Set(
        crew
          .filter((c) => c.department === 'Writing' || c.job === 'Writer' || c.job === 'Screenplay')
          .map((c) => c.name),
      ),
    ).slice(0, 4);

    const cast: CastMember[] = (data.credits?.cast ?? []).slice(0, 16).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character ?? '',
      profileUrl: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null,
    }));

    let collectionName: string | null = null;
    let collectionParts: MediaItem[] = [];
    if (data.belongs_to_collection?.id) {
      try {
        const col = await tmdbGet<TmdbCollectionResponse>(
          `/collection/${data.belongs_to_collection.id}`,
          {},
          lang,
        );
        collectionName = col.name ?? data.belongs_to_collection.name;
        collectionParts = (col.parts ?? [])
          .filter((p) => p.id !== item.id)
          .map((p) => mapRawItem(p, 'movie'));
      } catch {
        // ignore collection error
      }
    }

    const recommendations = (data.recommendations?.results ?? [])
      .slice(0, 12)
      .map((r) => mapRawItem(r, item.mediaType));

    const logos = data.images?.logos ?? [];
    const bestLogo =
      logos.find((l) => l.iso_639_1 === lang) ??
      logos.find((l) => l.iso_639_1 === 'en') ??
      logos.find((l) => l.iso_639_1 === null) ??
      logos[0];

    return {
      imdbId: data.external_ids?.imdb_id ?? data.imdb_id ?? null,
      logoUrl: bestLogo?.file_path ? `https://image.tmdb.org/t/p/w500${bestLogo.file_path}` : null,
      trailerKey: ytTrailer?.key ?? null,
      seasons: (data.seasons ?? [])
        .filter((s) => s.season_number > 0)
        .map((s) => ({
          seasonNumber: s.season_number,
          name: s.name ?? `${lang === 'ar' ? 'الموسم' : 'Season'} ${s.season_number}`,
          episodeCount: s.episode_count ?? 0,
        })),
      director,
      writers,
      production: (data.production_companies ?? []).slice(0, 4).map((c) => c.name),
      originalLanguage: data.original_language ?? 'en',
      status: data.status ?? '',
      runtimeMins: data.runtime ?? data.episode_run_time?.[0] ?? null,
      cast,
      collectionName,
      collectionParts,
      recommendations,
    };
  } catch {
    return {
      imdbId: DEMO_IMDB[item.id] ?? null,
      logoUrl: null,
      trailerKey: null,
      seasons: [],
      director: null,
      writers: [],
      production: [],
      originalLanguage: 'en',
      status: '',
      runtimeMins: null,
      cast: [],
      collectionName: null,
      collectionParts: [],
      recommendations: [],
    };
  }
}

export async function fetchSeasonEpisodes(
  tvId: number,
  seasonNumber: number,
  lang: Lang,
): Promise<EpisodeItem[]> {
  if (!getTmdbApiKey()) {
    return Array.from({ length: 6 }, (_, i) => ({
      episodeNumber: i + 1,
      name: lang === 'ar' ? `الحلقة ${i + 1}` : `Episode ${i + 1}`,
      overview:
        lang === 'ar'
          ? 'ملخص تجريبي للحلقة في وضع العرض دون اتصال بـ TMDB.'
          : 'Demo episode synopsis when browsing without a TMDB API key.',
      stillUrl: null,
      runtime: 48,
    }));
  }

  try {
    const data = await tmdbGet<{
      episodes?: {
        episode_number: number;
        name?: string;
        overview?: string;
        still_path?: string | null;
        runtime?: number | null;
      }[];
    }>(`/tv/${tvId}/season/${seasonNumber}`, {}, lang);

    return (data.episodes ?? []).map((ep) => ({
      episodeNumber: ep.episode_number,
      name: ep.name ?? `${lang === 'ar' ? 'الحلقة' : 'Episode'} ${ep.episode_number}`,
      overview: ep.overview ?? '',
      stillUrl: ep.still_path ? `https://image.tmdb.org/t/p/w300${ep.still_path}` : null,
      runtime: ep.runtime ?? null,
    }));
  } catch {
    return [];
  }
}

export interface PersonDetails {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  profileUrl: string | null;
  knownFor: string;
  credits: MediaItem[];
}

export async function fetchPersonDetails(personId: number, lang: Lang): Promise<PersonDetails | null> {
  if (!getTmdbApiKey()) return null;
  try {
    interface RawPersonResponse {
      id: number;
      name?: string;
      biography?: string;
      birthday?: string | null;
      deathday?: string | null;
      place_of_birth?: string | null;
      profile_path?: string | null;
      known_for_department?: string;
      combined_credits?: {
        cast?: {
          id: number;
          media_type?: string;
          title?: string;
          name?: string;
          original_title?: string;
          original_name?: string;
          overview?: string;
          poster_path?: string | null;
          backdrop_path?: string | null;
          vote_average?: number;
          release_date?: string;
          first_air_date?: string;
          genre_ids?: number[];
        }[];
      };
    }

    const data = await tmdbGet<RawPersonResponse>(
      `/person/${personId}`,
      { append_to_response: 'combined_credits' },
      lang,
    );

    let biography = (data.biography ?? '').trim();
    if (!biography && lang !== 'en') {
      try {
        const en = await tmdbGet<RawPersonResponse>(`/person/${personId}`, {}, 'en');
        biography = (en.biography ?? '').trim();
      } catch {
        // ignore fallback error
      }
    }

    const seen = new Set<string>();
    const credits: MediaItem[] = [];
    for (const c of data.combined_credits?.cast ?? []) {
      if (c.media_type !== 'movie' && c.media_type !== 'tv') continue;
      const key = `${c.media_type}-${c.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const dateStr = c.release_date ?? c.first_air_date ?? '';
      credits.push({
        id: c.id,
        mediaType: c.media_type,
        kind: c.media_type,
        title: c.title ?? c.name ?? '',
        originalTitle: c.original_title ?? c.original_name,
        overview: c.overview ?? '',
        posterUrl: c.poster_path ? `${IMG_POSTER}${c.poster_path}` : null,
        backdropUrl: c.backdrop_path ? `${IMG_BACKDROP}${c.backdrop_path}` : null,
        rating: c.vote_average ?? 0,
        year: dateStr.slice(0, 4),
        genres: c.genre_ids ?? [],
      });
    }

    credits.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));

    return {
      id: data.id,
      name: data.name ?? '',
      biography,
      birthday: data.birthday ?? null,
      deathday: data.deathday ?? null,
      placeOfBirth: data.place_of_birth ?? null,
      profileUrl: data.profile_path ? `https://image.tmdb.org/t/p/w300${data.profile_path}` : null,
      knownFor: data.known_for_department ?? '',
      credits,
    };
  } catch {
    return null;
  }
}
