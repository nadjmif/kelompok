import Draw from 'ol/interaction/Draw.js';
import GeoJSON from 'ol/format/GeoJSON.js';
import VectorLayer from 'ol/layer/Vector.js';
import { Vector as VectorSource } from 'ol/source.js';
import { Circle as CircleStyle, Fill, Stroke, Style } from 'ol/style.js';
import {
  databaseLayers,
  getSafeImageUrl,
  getSupabaseConfig,
  initialDataLoad,
  map,
  reloadTable,
  showFeature,
  tableConfigs,
} from './main.js';

const pageSize = 10;
const geometryTypes = {
  spatial_point: 'Point',
  spatial_polyline: 'LineString',
  spatial_polygon: 'Polygon',
};
const fieldConfigs = {
  spatial_point: [
    { name: 'nama', label: 'Nama', required: true },
    {
      name: 'jenis_fasilitas',
      label: 'Jenis fasilitas',
      required: true,
      options: ['Apotek', 'Rumah Sakit', 'Klinik'],
    },
    { name: 'kapasitas_pelayanan', label: 'Kapasitas pelayanan' },
    { name: 'jam_operasional', label: 'Jam operasional' },
    { name: 'kelengkapan_layanan', label: 'Kelengkapan layanan', multiline: true },
    { name: 'jarak_jalan_utama', label: 'Jarak ke jalan utama (meter)', numeric: true },
    { name: 'foto', label: 'Foto fasilitas', file: true },
  ],
  spatial_polyline: [
    { name: 'nama', label: 'Nama', required: true },
    { name: 'nama_jalan', label: 'Nama jalan', required: true },
    { name: 'kelas_jalan', label: 'Kelas jalan' },
    { name: 'kondisi', label: 'Kondisi' },
    { name: 'panjang_km_survei', label: 'Panjang jalan (km)', numeric: true },
    { name: 'aksesibilitas', label: 'Aksesibilitas' },
  ],
  spatial_polygon: [
    { name: 'nama', label: 'Nama', required: true },
    { name: 'nama_area', label: 'Nama area' },
    { name: 'zona', label: 'Zona' },
    { name: 'radius_m_survei', label: 'Radius survei (meter)', numeric: true },
    { name: 'luas_ha_survei', label: 'Luas survei (ha)', numeric: true },
    { name: 'rentang_jarak', label: 'Rentang jarak' },
    { name: 'jumlah_fasilitas_survei', label: 'Jumlah fasilitas survei', numeric: true },
  ],
};
const displayColumns = {
  spatial_point: [
    ['nama', 'Nama'],
    ['jenis_fasilitas', 'Jenis'],
    ['kapasitas_pelayanan', 'Kapasitas'],
    ['jam_operasional', 'Jam operasional'],
    ['foto', 'Foto'],
  ],
  spatial_polyline: [
    ['nama', 'Nama'],
    ['nama_jalan', 'Nama jalan'],
    ['kelas_jalan', 'Kelas'],
    ['kondisi', 'Kondisi'],
    ['panjang_km_survei', 'Panjang (km)'],
    ['aksesibilitas', 'Aksesibilitas'],
  ],
  spatial_polygon: [
    ['nama', 'Nama'],
    ['nama_area', 'Nama area'],
    ['zona', 'Zona'],
    ['radius_m_survei', 'Radius (m)'],
    ['luas_ha_survei', 'Luas (ha)'],
    ['jumlah_fasilitas_survei', 'Jumlah fasilitas'],
  ],
};

const statusElement = document.getElementById('management-status');
const recordsView = document.getElementById('records-view');
const editor = document.getElementById('record-editor');
const fieldsElement = document.getElementById('record-fields');
const tableHead = document.getElementById('records-head');
const tableBody = document.getElementById('records-body');
const searchInput = document.getElementById('record-search');
const paginationInfo = document.getElementById('pagination-info');
const previousButton = document.getElementById('page-previous');
const nextButton = document.getElementById('page-next');
const refreshButton = document.getElementById('refresh-records');
const drawButton = document.getElementById('draw-geometry');
const geometrySummary = document.getElementById('geometry-summary');
const saveButton = document.getElementById('save-record');

let activeTable = 'spatial_point';
let currentPage = 0;
let searchTerm = '';
let editingFeature = null;
let draftGeometry = null;
let activeDraw = null;
let isSaving = false;

const drawSource = new VectorSource();
const drawLayer = new VectorLayer({
  source: drawSource,
  style: new Style({
    image: new CircleStyle({
      radius: 8,
      fill: new Fill({ color: '#18a999' }),
      stroke: new Stroke({ color: '#ffffff', width: 2 }),
    }),
    fill: new Fill({ color: 'rgba(24, 169, 153, 0.18)' }),
    stroke: new Stroke({ color: '#087e75', width: 3, lineDash: [8, 5] }),
  }),
});
map.addLayer(drawLayer);

function setStatus(message, kind = '') {
  statusElement.textContent = message;
  statusElement.className = `management-status${kind ? ` is-${kind}` : ''}`;
}

setStatus('Memuat data dari Supabase...');

function createButton(label, action, className = 'button button-secondary') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.dataset.action = action;
  return button;
}

function currentConfig() {
  return tableConfigs.find((config) => config.table === activeTable);
}

function featuresForActiveTable() {
  return databaseLayers.get(activeTable).getSource().getFeatures();
}

function featureRows() {
  return featuresForActiveTable()
    .map((feature) => ({ feature, properties: feature.getProperties() }))
    .sort((left, right) => String(left.properties[currentConfig().idColumn]).localeCompare(
      String(right.properties[currentConfig().idColumn]),
      undefined,
      {
        numeric: true,
      },
    ));
}

function getFilteredRows() {
  const query = searchTerm.toLocaleLowerCase('id');
  return featureRows().filter(({ properties }) => (
    !query || currentConfig().fields.some((field) => (
      String(properties[field] ?? '').toLocaleLowerCase('id').includes(query)
    ))
  ));
}

function renderTable() {
  const columns = displayColumns[activeTable];
  const headerRow = document.createElement('tr');
  for (const [, label] of columns) {
    const header = document.createElement('th');
    header.scope = 'col';
    header.textContent = label;
    headerRow.append(header);
  }
  const actionHeader = document.createElement('th');
  actionHeader.scope = 'col';
  actionHeader.textContent = 'Aksi';
  headerRow.append(actionHeader);
  tableHead.replaceChildren(headerRow);

  const rows = getFilteredRows();
  const pageCount = Math.ceil(rows.length / pageSize);
  currentPage = Math.min(currentPage, Math.max(pageCount - 1, 0));
  const visibleRows = rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  tableBody.replaceChildren();

  if (visibleRows.length === 0) {
    const emptyRow = document.createElement('tr');
    const emptyCell = document.createElement('td');
    emptyCell.colSpan = columns.length + 1;
    emptyCell.className = 'empty-cell';
    emptyCell.textContent = rows.length === 0
      ? (searchTerm ? 'Tidak ada data yang cocok dengan pencarian.' : 'Belum ada data untuk kategori ini.')
      : 'Tidak ada data pada halaman ini.';
    emptyRow.append(emptyCell);
    tableBody.append(emptyRow);
  }

  for (const { feature, properties } of visibleRows) {
    const row = document.createElement('tr');
    for (const [field] of columns) {
      const cell = document.createElement('td');
      if (field === 'foto' && properties.foto) {
        const imageUrl = getSafeImageUrl(properties.foto);
        if (imageUrl) {
          const image = document.createElement('img');
          image.src = imageUrl;
          image.alt = `Foto ${properties.nama || 'fasilitas'}`;
          image.loading = 'lazy';
          image.className = 'table-photo';
          cell.append(image);
        } else {
          cell.textContent = 'URL foto tidak valid';
        }
      } else {
        cell.textContent = String(properties[field] ?? '—');
      }
      row.append(cell);
    }

    const actions = document.createElement('td');
    actions.className = 'row-actions';
    actions.append(
      createButton('Peta', 'view', 'button button-small button-secondary'),
      createButton('Edit', 'edit', 'button button-small button-secondary'),
      createButton('Hapus', 'delete', 'button button-small button-danger'),
    );
    actions.querySelectorAll('button').forEach((button) => {
      button.dataset.recordId = String(properties[currentConfig().idColumn]);
    });
    row.append(actions);
    tableBody.append(row);
  }

  const start = rows.length === 0 ? 0 : currentPage * pageSize + 1;
  const end = Math.min((currentPage + 1) * pageSize, rows.length);
  paginationInfo.textContent = `${start}–${end} dari ${rows.length} data`;
  previousButton.disabled = currentPage <= 0;
  nextButton.disabled = pageCount === 0 || currentPage >= pageCount - 1;
}

function findFeature(gid) {
  return featuresForActiveTable().find((feature) => (
    String(feature.get(currentConfig().idColumn)) === String(gid)
  ));
}

function focusFeature(feature) {
  const geometry = feature.getGeometry();
  if (!geometry) return;
  const extent = geometry.getExtent();
  const size = map.getSize();
  if (!size) return;

  window.location.hash = '#map';
  requestAnimationFrame(() => {
    map.updateSize();
    if (geometry.getType() === 'Point') {
      map.getView().animate({ center: geometry.getCoordinates(), zoom: 16, duration: 450 });
    } else {
      map.getView().fit(extent, { size: map.getSize(), padding: [40, 40, 40, 40], maxZoom: 16, duration: 450 });
    }
    showFeature(feature, geometry.getFirstCoordinate());
  });
}

function createField(field, value = '') {
  const wrapper = document.createElement('label');
  wrapper.className = 'form-field';
  const label = document.createElement('span');
  label.textContent = field.label;
  wrapper.append(label);

  let input;
  if (field.options) {
    input = document.createElement('select');
    input.required = Boolean(field.required);
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Pilih jenis fasilitas';
    input.append(placeholder);
    field.options.forEach((option) => {
      const item = document.createElement('option');
      item.value = option;
      item.textContent = option;
      input.append(item);
    });
    input.value = value || '';
  } else if (field.multiline) {
    input = document.createElement('textarea');
    input.rows = 3;
    input.value = value ?? '';
  } else if (field.file) {
    input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('aria-describedby', 'photo-hint');
  } else {
    input = document.createElement('input');
    input.type = field.numeric ? 'number' : 'text';
    if (field.numeric) {
      input.min = '0';
      input.step = 'any';
    }
    input.value = value ?? '';
  }

  input.name = field.name;
  input.id = `field-${field.name}`;
  input.required = Boolean(field.required);
  wrapper.append(input);

  if (field.file) {
    const hint = document.createElement('small');
    hint.id = 'photo-hint';
    hint.textContent = value ? 'Foto saat ini dipertahankan jika tidak memilih file baru.' : 'Format gambar umum seperti JPG atau PNG.';
    wrapper.append(hint);
    if (value) {
      const imageUrl = getSafeImageUrl(value);
      if (imageUrl) {
        const preview = document.createElement('img');
        preview.src = imageUrl;
        preview.alt = 'Foto fasilitas saat ini';
        preview.className = 'editor-photo';
        wrapper.append(preview);
      }
    }
  }
  return wrapper;
}

function updateGeometrySummary() {
  const geometry = draftGeometry || editingFeature?.getGeometry();
  const expectedType = geometryTypes[activeTable];
  if (!geometry) {
    geometrySummary.textContent = 'Belum ada geometri yang dipilih.';
    return;
  }

  if (geometry.getType() !== expectedType) {
    geometrySummary.textContent = `Geometri tidak sesuai. Diperlukan ${expectedType}.`;
    return;
  }
  if (draftGeometry && geometry.getType() === 'Point') {
    const geoJson = new GeoJSON().writeGeometryObject(geometry, {
      featureProjection: 'EPSG:3857',
      dataProjection: 'EPSG:4326',
    });
    const [longitude, latitude] = geoJson.coordinates;
    geometrySummary.textContent = `Titik dipilih: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    return;
  }
  geometrySummary.textContent = draftGeometry
    ? `${expectedType} baru siap disimpan.`
    : `${expectedType} saat ini akan dipertahankan.`;
}

function stopDrawing() {
  if (activeDraw) {
    map.removeInteraction(activeDraw);
    activeDraw = null;
  }
  drawButton.textContent = editingFeature ? 'Gambar ulang geometri' : 'Pilih di peta';
}

function startDrawing() {
  if (activeDraw) {
    stopDrawing();
    setStatus('Penggambaran geometri dibatalkan.');
    return;
  }

  draftGeometry = null;
  drawSource.clear();
  activeDraw = new Draw({
    source: drawSource,
    type: geometryTypes[activeTable],
  });
  map.addInteraction(activeDraw);
  drawButton.textContent = 'Batalkan gambar';
  setStatus(activeTable === 'spatial_point'
    ? 'Klik peta untuk memilih lokasi point.'
    : `Gambar ${geometryTypes[activeTable]} pada peta, lalu klik dua kali untuk menyelesaikan.`);

  activeDraw.once('drawend', (event) => {
    draftGeometry = event.feature.getGeometry().clone();
    stopDrawing();
    updateGeometrySummary();
    setStatus('Geometri siap disimpan.', 'success');
  });
}

function openEditor(feature = null) {
  stopDrawing();
  editingFeature = feature;
  draftGeometry = null;
  drawSource.clear();
  fieldsElement.replaceChildren();
  fieldConfigs[activeTable].forEach((field) => {
    fieldsElement.append(createField(field, feature?.get(field.name)));
  });
  document.getElementById('editor-title').textContent = feature ? 'Edit data' : 'Tambah data';
  saveButton.textContent = feature ? 'Simpan perubahan' : 'Simpan data';
  recordsView.hidden = true;
  editor.hidden = false;
  updateGeometrySummary();
  setStatus('');
  fieldsElement.querySelector('input, select, textarea')?.focus();
}

function closeEditor() {
  stopDrawing();
  editingFeature = null;
  draftGeometry = null;
  drawSource.clear();
  editor.hidden = true;
  recordsView.hidden = false;
  setStatus('');
}

function validateGeometry(geometry) {
  if (!geometry || geometry.getType() !== geometryTypes[activeTable]) {
    throw new Error(`Geometri ${geometryTypes[activeTable]} wajib dipilih pada peta.`);
  }

  const geoJson = new GeoJSON().writeGeometryObject(geometry, {
    featureProjection: 'EPSG:3857',
    dataProjection: 'EPSG:4326',
  });
  const geometryText = serializeWkt(geoJson);
  return `SRID=4326;${geometryText}`;
}

function coordinateText(coordinate) {
  if (!Array.isArray(coordinate) || coordinate.length < 2) {
    throw new Error('Koordinat geometri tidak valid.');
  }
  const [longitude, latitude] = coordinate.map(Number);
  if (
    !Number.isFinite(longitude) ||
    !Number.isFinite(latitude) ||
    longitude < -180 ||
    longitude > 180 ||
    latitude < -90 ||
    latitude > 90
  ) {
    throw new Error('Koordinat harus berada pada rentang longitude -180..180 dan latitude -90..90.');
  }
  return `${longitude} ${latitude}`;
}

function serializeWkt(geometry) {
  if (geometry.type === 'Point') {
    return `POINT(${coordinateText(geometry.coordinates)})`;
  }
  if (geometry.type === 'LineString') {
    if (geometry.coordinates.length < 2) throw new Error('Garis harus memiliki minimal dua titik.');
    return `LINESTRING(${geometry.coordinates.map(coordinateText).join(', ')})`;
  }
  if (geometry.type === 'Polygon') {
    if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length === 0) {
      throw new Error('Area harus memiliki minimal satu ring koordinat.');
    }
    const rings = geometry.coordinates.map((ring) => {
      if (ring.length < 4) throw new Error('Ring polygon harus memiliki minimal empat titik.');
      const points = ring.map(coordinateText);
      if (points[0] !== points[points.length - 1]) {
        throw new Error('Ring polygon harus tertutup.');
      }
      return `(${points.join(', ')})`;
    });
    return `POLYGON(${rings.join(', ')})`;
  }
  throw new Error(`Tipe geometri tidak didukung: ${geometry.type}`);
}

function getFormPayload() {
  const payload = {};
  for (const field of fieldConfigs[activeTable]) {
    if (field.file) continue;
    const input = editor.elements.namedItem(field.name);
    const value = input.value.trim();
    if (field.required && !value) {
      input.focus();
      throw new Error(`${field.label} wajib diisi.`);
    }
    if (field.numeric) {
      payload[field.name] = value === '' ? null : Number(value);
      if (payload[field.name] !== null && (!Number.isFinite(payload[field.name]) || payload[field.name] < 0)) {
        input.focus();
        throw new Error(`${field.label} harus berupa angka nol atau lebih.`);
      }
    } else {
      payload[field.name] = value || null;
    }
  }

  if (activeTable === 'spatial_point') {
    const previousPhoto = editingFeature?.get('foto');
    payload.foto = previousPhoto || null;
  }
  return payload;
}

async function requestSupabase(url, { method = 'GET', body, prefer } = {}) {
  const supabase = getSupabaseConfig();
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi. Isi URL dan anon/publishable key di .env.local.');
  }
  const headers = {
    apikey: supabase.key,
    Authorization: `Bearer ${supabase.key}`,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;

  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let result = null;
  if (text) {
    try {
      result = JSON.parse(text);
    } catch {
      result = text;
    }
  }
  if (!response.ok) {
    const message = typeof result === 'string' ? result : JSON.stringify(result);
    throw new Error(`Supabase HTTP ${response.status}: ${message || response.statusText}`);
  }
  return result;
}

async function uploadPhoto(file) {
  const supabase = getSupabaseConfig();
  const bucket = import.meta.env.VITE_SUPABASE_STORAGE_BUCKET?.trim();
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }
  if (!bucket) {
    throw new Error('Isi VITE_SUPABASE_STORAGE_BUCKET dengan nama bucket Storage sebelum mengunggah foto.');
  }
  if (!file.type.startsWith('image/')) {
    throw new Error('File foto harus berupa gambar.');
  }

  const fileName = file.name
    .split(/[\\/]/)
    .pop()
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .slice(-100) || 'facility-image';
  const objectPath = `facilities/${crypto.randomUUID()}-${fileName}`;
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const endpoint = `${supabase.url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apikey: supabase.key,
      Authorization: `Bearer ${supabase.key}`,
      'Content-Type': file.type,
      'x-upsert': 'false',
    },
    body: file,
  });
  if (!response.ok) {
    throw new Error(`Gagal mengunggah foto (HTTP ${response.status}): ${await response.text()}`);
  }
  return `${supabase.url}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodedPath}`;
}

function recordEndpoint() {
  const supabase = getSupabaseConfig();
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  return new URL(`${supabase.url}/rest/v1/${activeTable}`);
}

function verifyReturnedRow(result, action) {
  if (Array.isArray(result) && result.length === 0) {
    throw new Error(`Tidak ada data yang ${action}. Record mungkin sudah tidak ada atau izin RLS belum mengizinkan operasi ini.`);
  }
}

async function saveRecord(event) {
  event.preventDefault();
  if (isSaving) return;
  if (!editor.reportValidity()) return;

  isSaving = true;
  saveButton.disabled = true;
  drawButton.disabled = true;
  setStatus('Menyimpan data...');

  try {
    const geometry = draftGeometry || editingFeature?.getGeometry();
    const payload = getFormPayload();
    payload[currentConfig().geometryColumn] = validateGeometry(geometry);

    if (activeTable === 'spatial_point') {
      const photoInput = editor.elements.namedItem('foto');
      const file = photoInput.files?.[0];
      if (file) payload.foto = await uploadPhoto(file);
    }

    const endpoint = recordEndpoint();
    const isEditing = Boolean(editingFeature);
    if (isEditing) {
      endpoint.searchParams.set(currentConfig().idColumn, `eq.${editingFeature.get(currentConfig().idColumn)}`);
    }
    const result = await requestSupabase(endpoint, {
      method: isEditing ? 'PATCH' : 'POST',
      body: payload,
      prefer: 'return=representation',
    });
    verifyReturnedRow(result, isEditing ? 'diperbarui' : 'ditambahkan');

    await reloadTable(currentConfig());
    closeEditor();
    renderTable();
    setStatus(isEditing ? 'Perubahan berhasil disimpan.' : 'Data baru berhasil ditambahkan.', 'success');
  } catch (error) {
    console.error('Gagal menyimpan data:', error);
    setStatus(error.message, 'error');
  } finally {
    isSaving = false;
    saveButton.disabled = false;
    drawButton.disabled = false;
  }
}

async function deleteRecord(gid) {
  const feature = findFeature(gid);
  const name = feature?.get('nama') || feature?.get('nama_jalan') || feature?.get('nama_area') || `ID ${gid}`;
  if (!window.confirm(`Hapus "${name}"? Tindakan ini tidak dapat dibatalkan.`)) return;

  setStatus('Menghapus data...');
  try {
    const endpoint = recordEndpoint();
    endpoint.searchParams.set(currentConfig().idColumn, `eq.${gid}`);
    const result = await requestSupabase(endpoint, {
      method: 'DELETE',
      prefer: 'return=representation',
    });
    verifyReturnedRow(result, 'dihapus');
    await reloadTable(currentConfig());
    renderTable();
    setStatus('Data berhasil dihapus.', 'success');
  } catch (error) {
    console.error('Gagal menghapus data:', error);
    setStatus(error.message, 'error');
  }
}

async function refreshRecords() {
  refreshButton.disabled = true;
  setStatus('Memuat ulang data...');
  try {
    const count = await reloadTable(currentConfig());
    currentPage = 0;
    renderTable();
    setStatus(`${count} data berhasil dimuat ulang.`, 'success');
  } catch (error) {
    console.error(`Gagal memuat ulang ${activeTable}:`, error);
    setStatus(error.message, 'error');
  } finally {
    refreshButton.disabled = false;
  }
}

function selectTable(table) {
  if (!tableConfigs.some((config) => config.table === table)) return;
  stopDrawing();
  activeTable = table;
  currentPage = 0;
  searchTerm = '';
  searchInput.value = '';
  document.querySelectorAll('#data-tabs [data-table]').forEach((button) => {
    button.setAttribute('aria-selected', String(button.dataset.table === activeTable));
  });
  if (!editor.hidden) closeEditor();
  renderTable();
  const layerResult = initialDataResult?.results.find((result) => result.table === activeTable);
  if (layerResult?.error) {
    setStatus(`Gagal memuat ${activeTable}: ${layerResult.error}`, 'error');
  } else if (initialDataResult?.configured) {
    setStatus(`${featuresForActiveTable().length} data dimuat.`, 'success');
  } else {
    setStatus(initialDataResult?.error || 'Supabase belum dikonfigurasi.', 'error');
  }
}

let initialDataResult = null;

document.getElementById('data-tabs').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-table]');
  if (button) selectTable(button.dataset.table);
});

document.getElementById('add-record').addEventListener('click', () => openEditor());
refreshButton.addEventListener('click', refreshRecords);
document.getElementById('cancel-editor').addEventListener('click', closeEditor);
document.getElementById('cancel-editor-footer').addEventListener('click', closeEditor);
document.getElementById('record-editor').addEventListener('submit', saveRecord);
drawButton.addEventListener('click', startDrawing);

searchInput.addEventListener('input', () => {
  searchTerm = searchInput.value.trim();
  currentPage = 0;
  renderTable();
});

previousButton.addEventListener('click', () => {
  currentPage -= 1;
  renderTable();
});
nextButton.addEventListener('click', () => {
  currentPage += 1;
  renderTable();
});

tableBody.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const feature = findFeature(button.dataset.recordId);
  if (!feature) {
    setStatus('Record tidak ditemukan pada layer yang dimuat. Muat ulang halaman dan coba kembali.', 'error');
    return;
  }

  if (button.dataset.action === 'view') {
    focusFeature(feature);
  } else if (button.dataset.action === 'edit') {
    openEditor(feature);
  } else if (button.dataset.action === 'delete') {
    deleteRecord(button.dataset.recordId);
  }
});

initialDataLoad.then((result) => {
  initialDataResult = result;
  selectTable(activeTable);
}).catch((error) => {
  console.error('Gagal menyiapkan halaman manajemen:', error);
  setStatus(error.message, 'error');
});

window.addEventListener('hashchange', () => {
  if (window.location.hash !== '#manage' && activeDraw) {
    stopDrawing();
    draftGeometry = null;
    drawSource.clear();
  }
});
