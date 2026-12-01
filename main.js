import './style.css';
import { Map as OlMap, View } from 'ol';
import TileLayer from 'ol/layer/Tile';
import OSM from 'ol/source/OSM';
import { Vector as VectorSource } from 'ol/source.js';
import VectorLayer from 'ol/layer/Vector';
import GeoJSON from 'ol/format/GeoJSON.js';
import { fromLonLat } from 'ol/proj.js';
import { Fill, Icon, Stroke, Style } from 'ol/style.js';
import Overlay from 'ol/Overlay.js';
import hospitalIconUrl from './icon/hospital.png';

export const tableConfigs = [
  {
    table: 'spatial_point',
    idColumn: 'gid',
    geometryColumn: import.meta.env.VITE_SPATIAL_POINT_GEOMETRY_COLUMN || 'geom',
    fields: [
      'gid',
      'source_id',
      'nama',
      'jenis_fasilitas',
      'kapasitas_pelayanan',
      'jam_operasional',
      'kelengkapan_layanan',
      'jarak_jalan_utama',
      'foto',
    ],
    titleField: 'nama',
    style: new Style({
      image: new Icon({
        src: hospitalIconUrl,
        anchor: [0.5, 1],
        anchorXUnits: 'fraction',
        anchorYUnits: 'fraction',
        width: 32,
        height: 32,
      }),
    }),
  },
  {
    table: 'spatial_polyline',
    idColumn: 'id',
    geometryColumn: import.meta.env.VITE_SPATIAL_POLYLINE_GEOMETRY_COLUMN || 'geom',
    fields: ['id', 'source_id', 'nama', 'nama_jalan', 'kelas_jalan', 'kondisi', 'panjang_km_survei', 'aksesibilitas'],
    titleField: 'nama',
    style: new Style({
      stroke: new Stroke({ color: '#fd7e14', width: 4 }),
    }),
  },
  {
    table: 'spatial_polygon',
    idColumn: 'gid',
    geometryColumn: import.meta.env.VITE_SPATIAL_POLYGON_GEOMETRY_COLUMN || 'geom',
    fields: [
      'gid',
      'source_id',
      'nama',
      'nama_area',
      'zona',
      'radius_m_survei',
      'luas_ha_survei',
      'rentang_jarak',
      'jumlah_fasilitas_survei',
    ],
    titleField: 'nama',
    style: new Style({
      fill: new Fill({ color: 'rgba(25, 135, 84, 0.18)' }),
      stroke: new Stroke({ color: '#198754', width: 2 }),
    }),
  },
];

const selectedFacilityTypes = new Set(['apotek', 'rumah sakit', 'klinik']);

export const databaseLayers = new Map(
  tableConfigs.map((config) => [
    config.table,
    new VectorLayer({
      source: new VectorSource(),
      style: config.table === 'spatial_point'
        ? (feature) => (
          selectedFacilityTypes.has(normalizeFacilityType(feature.get('jenis_fasilitas')))
            ? config.style
            : undefined
        )
        : config.style,
    }),
  ]),
);

const riau = new VectorLayer({
  source: new VectorSource({
    format: new GeoJSON(),
    url: 'data/polygon_riau.json',
  }),
});

const container = document.getElementById('popup');
const contentElement = document.getElementById('popup-content');
const closer = document.getElementById('popup-closer');
const statusElement = document.getElementById('data-status');
const overlay = new Overlay({
  element: container,
  autoPan: {
    animation: {
      duration: 250,
    },
  },
});

export const map = new OlMap({
  target: 'map',
  layers: [
    new TileLayer({ source: new OSM() }),
    riau,
    ...databaseLayers.values(),
  ],
  overlays: [overlay],
  view: new View({
    center: fromLonLat([101.438309, 0.510440]),
    zoom: 12,
  }),
});

document.querySelectorAll('#layer-filter input[data-facility-type]').forEach((checkbox) => {
  checkbox.addEventListener('change', () => {
    if (checkbox.checked) {
      selectedFacilityTypes.add(checkbox.dataset.facilityType);
    } else {
      selectedFacilityTypes.delete(checkbox.dataset.facilityType);
    }

    databaseLayers.get('spatial_point').changed();
  });
});

document.querySelectorAll('#layer-filter input[data-layer]').forEach((checkbox) => {
  const layer = databaseLayers.get(checkbox.dataset.layer);
  if (!layer) {
    throw new Error(`Layer tidak ditemukan: ${checkbox.dataset.layer}`);
  }

  checkbox.addEventListener('change', () => {
    layer.setVisible(checkbox.checked);
  });
});

function normalizeFacilityType(value) {
  const type = String(value ?? '')
    .trim()
    .toLocaleLowerCase('id')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');

  if (type.includes('apotek')) return 'apotek';
  if (type.includes('rumah sakit') || type === 'rs' || type.startsWith('rs ')) return 'rumah sakit';
  if (type.includes('klinik')) return 'klinik';
  return null;
}

function appendAttribute(label, value) {
  const paragraph = document.createElement('p');
  const heading = document.createElement('b');
  heading.textContent = `${label}: `;
  paragraph.append(heading, document.createTextNode(String(value ?? '-')));
  contentElement.append(paragraph);
}

export function showFeature(feature, coordinate) {
  contentElement.replaceChildren();

  const sourceTable = feature.get('_sourceTable');
  const config = tableConfigs.find((item) => item.table === sourceTable);
  if (config) {
    const title = document.createElement('h3');
    title.textContent = feature.get(config.titleField) || config.table;
    contentElement.append(title);

    for (const field of config.fields) {
      if (field === config.idColumn || field === 'source_id') continue;
      const value = feature.get(field);
      if (field === 'foto' && value) {
        const imageUrl = getSafeImageUrl(value);
        if (imageUrl) {
          const image = document.createElement('img');
          image.src = imageUrl;
          image.alt = feature.get('nama') || 'Foto fasilitas';
          image.className = 'popup-photo';
          contentElement.append(image);
        } else {
          appendAttribute('Foto', value);
        }
      } else {
        const labels = {
          nama: 'Nama',
          jenis_fasilitas: 'Jenis Fasilitas',
          kapasitas_pelayanan: 'Kapasitas Pelayanan',
          jam_operasional: 'Jam Operasional',
          kelengkapan_layanan: 'Kelengkapan Layanan',
          jarak_jalan_utama: 'Jarak ke Jalan Utama (meter)',
          foto: 'Foto',
          nama_area: 'Nama Area',
          radius_m_survei: 'Radius (meter) Survei',
          panjang_km_survei: 'Panjang (km) Survei',
          nama_jalan: 'Nama Jalan',
          kelas_jalan: 'Kelas Jalan',
          kondisi: 'Kondisi',
          aksesibilitas: 'Aksesibilitas',
          zona: 'Zona',
          rentang_jarak: 'Rentang Jarak',
          luas_ha_survei: 'Luas (ha) Survei',
          jumlah_fasilitas_survei: 'Jumlah Fasilitas Survei',
        };
        appendAttribute(labels[field], value);
      }
    }
  } else {
    const title = feature.get('Nama_Pemetaan') || '-';
    const heading = document.createElement('h3');
    heading.textContent = `Nama Fasilitas: ${title}`;
    contentElement.append(heading);
    appendAttribute('Jenis Fasilitas', feature.get('Jenis_Fasilitas'));
    appendAttribute('Kapasitas Pelayanan', feature.get('Kapasitas_Pelayanan'));
    appendAttribute('Jam Operasional', feature.get('Jam_Operasional'));
    appendAttribute('Kelengkapan Layanan', feature.get('Kelengkapan_Layanan'));
    appendAttribute('Jarak ke Jalan Utama (meter)', feature.get('Jarak_Jalan_Utama_m'));
  }

  overlay.setPosition(coordinate);
}

export function getSafeImageUrl(value) {
  try {
    const url = new URL(value, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

map.on('singleclick', (event) => {
  if (window.location.hash === '#manage') {
    overlay.setPosition(undefined);
    return;
  }
  const feature = map.forEachFeatureAtPixel(event.pixel, (item) => item);
  if (!feature) {
    overlay.setPosition(undefined);
    return;
  }

  showFeature(feature, event.coordinate);
});

closer.onclick = () => {
  overlay.setPosition(undefined);
  closer.blur();
  return false;
};

const pageNames = new Set(['home', 'map', 'manage', 'about']);
const navToggle = document.getElementById('nav-toggle');
const primaryNav = document.getElementById('primary-nav');

function showPage(name) {
  const page = pageNames.has(name) ? name : 'map';
  if (page !== 'map') overlay.setPosition(undefined);
  document.querySelectorAll('.page-view').forEach((section) => {
    section.hidden = section.id !== `${page}-page`;
  });
  document.querySelectorAll('#primary-nav [data-page]').forEach((link) => {
    if (link.dataset.page === page) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  if (page === 'map') {
    map.setTarget('map');
  } else if (page === 'manage') {
    map.setTarget('manage-map');
  } else {
    map.setTarget(undefined);
  }
  if (page === 'map' || page === 'manage') {
    requestAnimationFrame(() => map.updateSize());
  }

  primaryNav.classList.remove('is-open');
  navToggle.setAttribute('aria-expanded', 'false');
}

function handlePageChange() {
  showPage(window.location.hash.slice(1));
}

window.addEventListener('hashchange', handlePageChange);
handlePageChange();

navToggle.addEventListener('click', () => {
  const isOpen = primaryNav.classList.toggle('is-open');
  navToggle.setAttribute('aria-expanded', String(isOpen));
});

export function getSupabaseConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !key || url.includes('your-project')) {
    return null;
  }

  const parsedUrl = new URL(url);
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('VITE_SUPABASE_URL harus menggunakan http:// atau https://.');
  }

  return { url: parsedUrl.href.replace(/\/$/, ''), key };
}

function validateColumnName(column) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(column)) {
    throw new Error(`Nama kolom geometri tidak valid: "${column}".`);
  }
  return column;
}

export async function reloadTable(config) {
  const supabase = getSupabaseConfig();
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi. Isi URL dan anon/publishable key di .env.local.');
  }
  return loadTable(config, supabase);
}

async function loadTable(config, supabase) {
  const geometryColumn = validateColumnName(config.geometryColumn);
  const columns = [...config.fields, geometryColumn];
  const pageSize = 1000;
  const rows = [];

  for (let offset = 0; ; offset += pageSize) {
    const endpoint = new URL(`${supabase.url}/rest/v1/${config.table}`);
    endpoint.searchParams.set('select', columns.join(','));
    endpoint.searchParams.set('limit', String(pageSize));
    endpoint.searchParams.set('offset', String(offset));
    const response = await fetch(endpoint, {
      headers: {
        apikey: supabase.key,
        Authorization: `Bearer ${supabase.key}`,
      },
    });

    if (!response.ok) {
      const message = await response.text();
      throw new Error(`${config.table}: HTTP ${response.status} ${message}`);
    }

    const page = await response.json();
    if (!Array.isArray(page)) {
      throw new Error(`${config.table}: respons API bukan array data.`);
    }
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  const geoJson = new GeoJSON();
  const features = rows.map((row, index) => {
    const geometryValue = row[geometryColumn];
    if (geometryValue == null) {
      throw new Error(`${config.table}: baris ke-${index + 1} tidak memiliki geometri "${geometryColumn}".`);
    }

    let geometry = geometryValue;
    if (typeof geometry === 'string') {
      try {
        geometry = JSON.parse(geometry);
      } catch {
        throw new Error(
          `${config.table}: kolom "${geometryColumn}" harus berisi GeoJSON. Jika kolom PostGIS berupa WKB, sajikan sebagai GeoJSON melalui view atau RPC.`,
        );
      }
    }
    if (geometry?.type === 'Feature') {
      geometry = geometry.geometry;
    }
    if (!geometry || typeof geometry.type !== 'string' || !Array.isArray(geometry.coordinates)) {
      throw new Error(
        `${config.table}: kolom "${geometryColumn}" harus berisi geometri GeoJSON (Point, LineString, atau Polygon).`,
      );
    }

    const { [geometryColumn]: _geometry, ...properties } = row;
    const feature = geoJson.readFeature(
      { type: 'Feature', geometry, properties },
      { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' },
    );
    feature.set('_sourceTable', config.table);
    return feature;
  });

  const source = databaseLayers.get(config.table).getSource();
  source.clear();
  source.addFeatures(features);
  return rows.length;
}

async function loadSupabaseLayers() {
  try {
    const supabase = getSupabaseConfig();
    if (!supabase) {
      statusElement.textContent =
        'Supabase belum dikonfigurasi. Salin .env.example menjadi .env.local lalu isi URL dan anon key.';
      return { configured: false, results: [] };
    }

    statusElement.textContent = 'Memuat data dari Supabase...';
    const results = await Promise.all(
      tableConfigs.map(async (config) => {
        try {
          const count = await loadTable(config, supabase);
          return { table: config.table, count };
        } catch (error) {
          console.error(`Gagal memuat tabel ${config.table}:`, error);
          return { table: config.table, error: error.message };
        }
      }),
    );

    const succeeded = results.filter((result) => !result.error);
    const failed = results.filter((result) => result.error);
    const summary = succeeded.map(({ table, count }) => `${table}: ${count}`).join(' | ');
    statusElement.textContent = [
      summary && `Data Supabase dimuat — ${summary}`,
      ...failed.map(({ table, error }) => `Gagal ${table}: ${error}`),
    ]
      .filter(Boolean)
      .join(' — ');
    return { configured: true, results };
  } catch (error) {
    console.error('Konfigurasi Supabase tidak valid:', error);
    statusElement.textContent = `Konfigurasi Supabase tidak valid: ${error.message}`;
    return { configured: false, error: error.message, results: [] };
  }
}

export const initialDataLoad = loadSupabaseLayers();