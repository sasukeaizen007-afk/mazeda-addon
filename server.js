import express from 'express';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 7000;
const API_KEY = process.env.TMDB_API_KEY;
const IMAGE = 'https://image.tmdb.org/t/p/w500';

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  next();
});

const manifest = {
  id: 'com.mazeda.local',
  version: '1.1.0',
  name: 'Mazeda Addon',
  description: 'Mazeda Movies and Series powered by TMDB',
  types: ['movie', 'series'],
  resources: ['catalog', 'meta', 'stream'],
  catalogs: [
    {
      type: 'movie',
      id: 'mazeda-movies',
      name: 'Popular Movies',
      extra: [{ name: 'search', isRequired: false }]
    },
    {
      type: 'series',
      id: 'mazeda-series',
      name: 'Popular Series',
      extra: [{ name: 'search', isRequired: false }]
    }
  ]
};

app.get('/manifest.json', (req, res) => {
  res.json(manifest);
});

async function getCatalog(type, extra = '') {
  if (!API_KEY) throw new Error('TMDB API key missing');

  const media = type === 'series' ? 'tv' : 'movie';
  const params = new URLSearchParams({
    api_key: API_KEY,
    language: 'en-US',
    page: '1'
  });

  let endpoint = `https://api.themoviedb.org/3/${media}/popular`;

  if (extra) {
    const search = new URLSearchParams(extra).get('search');
    if (search) {
      endpoint = `https://api.themoviedb.org/3/search/${media}`;
      params.set('query', search);
    }
  }

  const response = await fetch(`${endpoint}?${params}`);
  if (!response.ok) throw new Error(`TMDB error: ${response.status}`);

  const data = await response.json();

  return (data.results || []).map(item => ({
    id: `tmdb:${type}:${item.id}`,
    type,
    name: item.title || item.name || 'Untitled',
    poster: item.poster_path ? IMAGE + item.poster_path : undefined,
    background: item.backdrop_path
      ? 'https://image.tmdb.org/t/p/w1280' + item.backdrop_path
      : undefined,
    description: item.overview || '',
    releaseInfo: (item.release_date || item.first_air_date || '').slice(0, 4),
    imdbRating: item.vote_average
      ? item.vote_average.toFixed(1)
      : undefined
  }));
}

async function catalogHandler(req, res) {
  try {
    const type = req.params.type;
    if (!['movie', 'series'].includes(type)) {
      return res.status(400).json({ metas: [] });
    }

    const metas = await getCatalog(type, req.params.extra || '');
    res.json({ metas });
  } catch (error) {
    console.error('Catalog error:', error.message);
    res.status(500).json({ metas: [], error: 'Could not load TMDB catalog' });
  }
}

app.get('/catalog/:type/:id.json', catalogHandler);
app.get('/catalog/:type/:id/:extra.json', catalogHandler);

app.get('/meta/:type/:id.json', async (req, res) => {
  try {
    if (!API_KEY) throw new Error('TMDB API key missing');

    const parts = req.params.id.split(':');
    const media = parts[1] === 'series' ? 'tv' : 'movie';
    const tmdbId = parts[2];

    if (parts[0] !== 'tmdb' || !tmdbId) {
      return res.json({ meta: null });
    }

    const url = `https://api.themoviedb.org/3/${media}/${tmdbId}?api_key=${encodeURIComponent(API_KEY)}&language=en-US`;
    const response = await fetch(url);
    if (!response.ok) return res.json({ meta: null });

    const item = await response.json();
    const type = media === 'tv' ? 'series' : 'movie';

    res.json({
      meta: {
        id: req.params.id,
        type,
        name: item.title || item.name || 'Untitled',
        poster: item.poster_path ? IMAGE + item.poster_path : undefined,
        background: item.backdrop_path
          ? 'https://image.tmdb.org/t/p/w1280' + item.backdrop_path
          : undefined,
        description: item.overview || '',
        releaseInfo: (item.release_date || item.first_air_date || '').slice(0, 4),
        imdbRating: item.vote_average
          ? item.vote_average.toFixed(1)
          : undefined,
        genres: (item.genres || []).map(g => g.name)
      }
    });
  } catch (error) {
    console.error('Meta error:', error.message);
    res.json({ meta: null });
  }
});

app.get('/stream/:type/:id.json', (req, res) => {
  res.json({ streams: [] });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Mazeda Addon running on port ${PORT}`);
});
