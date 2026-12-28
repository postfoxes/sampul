// Pengaturan: backup, restore with preview, name on cards, app status, error log.
import { h, icon, mount } from '../dom.js';
import * as backup from '../backup.js';
import { canShareFiles, shareFile, download } from '../share.js';
import { listErrors, clearErrors, errorsAsText, logError, LOG_MAX } from '../errorlog.js';
import { confirmDialog, toast } from './ui.js';
import { blogSettings } from './blog.js';
import { getAuthor, setAuthor, AUTHOR_MAX } from '../prefs.js';
import { pwaState, onPwaChange, promptInstall, checkForUpdate, applyUpdate, isIos } from '../pwa.js';

const dateTime = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const KIND = { titles: 'judul', entries: 'catatan', longReviews: 'ulasan panjang', rankings: 'list' };
const when = ms => (ms ? dateTime.format(new Date(ms)) : 'belum pernah');

function bytes(n) {
  if (n == null) return '–';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${number.format(n)} ${units[i]}`;
}

const section = (title, ...children) => h('section', { class: 'set' }, h('h2', null, title), ...children);
const row = (label, ...value) => h('div', { class: 'set-row' }, h('dt', null, label), h('dd', null, ...value));
/** "3 catatan, 1 list", leaving out what is zero. */
const summary = counts => Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${number.format(n)} ${KIND[k]}`).join(', ');

function say(el, text, error = false) {
  el.className = error ? 'msg msg-error' : 'msg';
  el.textContent = text;
}

export function settingsView() {
  // ---------- Backup ----------
  const lastBackup = h('p', { class: 'note' });
  const exportMsg = h('p', { class: 'msg', role: 'status' });
  const exportBtn = h('button', { class: 'btn btn-wide', type: 'button', disabled: true }, icon('download'), 'Unduh backup');
  const saveBtn = h('button', { class: 'btn btn-ghost btn-wide', type: 'button', hidden: true }, icon('download'), 'Unduh file');
  let file = null;

  // Built ahead of the click: Safari only opens the share menu directly from a tap.
  async function prepare() {
    try {
      file = await backup.exportAll();
      const share = canShareFiles(file);
      mount(exportBtn, icon(share ? 'share' : 'download'), share ? 'Kirim backup' : 'Unduh backup');
      saveBtn.hidden = !share;
      exportBtn.disabled = false;
    } catch (err) {
      logError(err, { where: 'backup.export' });
      say(exportMsg, err.message, true);
    }
  }
  async function done(verb) {
    const { name, lastModified } = file;
    try {
      await backup.markBackedUp(lastModified);
      say(exportMsg, `${name} ${verb}. Simpan di luar perangkat ini, misalnya di Google Drive.`);
      refreshHealth();
    } catch (err) { logError(err, { where: 'backup.mark' }); }
  }
  const save = () => { if (file) { download(file); done('diunduh'); } };
  exportBtn.addEventListener('click', () => {
    if (!file || !canShareFiles(file)) { save(); return; }
    shareFile(file, { title: 'Backup Sampul' }).then(() => done('dikirim')).catch(err => { if (err.code !== 'SHARE_CANCELLED') save(); });
  });
  saveBtn.addEventListener('click', save);

  // ---------- Restore ----------
  const input = h('input', { type: 'file', id: 'set-import', accept: '.json,application/json', class: 'visually-hidden' });
  const pick = h('label', { for: 'set-import', class: 'btn btn-ghost btn-wide' }, icon('upload'), 'Pilih file backup');
  const preview = h('div', { class: 'set-preview', hidden: true });
  const importMsg = h('p', { class: 'msg', role: 'status' });

  const skippedList = skipped => (skipped.length ? h('details', null,
    h('summary', null, `${skipped.length} data tidak bisa dibaca`),
    h('ul', { class: 'set-skipped' }, skipped.slice(0, 50).map(s => h('li', null, `${KIND[s.kind]}${s.id != null ? ` ${String(s.id).slice(0, 40)}` : ''}: ${s.reason}`)),
      skipped.length > 50 && h('li', null, `dan ${skipped.length - 50} lainnya`))) : null);

  // A wrong file is not an app error, so it stays out of the log.
  const failed = (err, where) => { if (!String(err.code).startsWith('IMPORT_')) logError(err, { where }); say(importMsg, err.message, true); };

  async function runImport(chosen, mode) {
    const buttons = [...preview.querySelectorAll('button')];
    buttons.forEach(b => { b.disabled = true; });
    say(importMsg, 'Memulihkan…');
    try {
      const r = await backup.importAll(chosen, { mode });
      const got = summary({ entries: r.added, longReviews: r.longReviews, rankings: r.rankings });
      say(importMsg, mode === 'replace' ? `Data diganti. Sekarang ada ${got}.` : got ? `Ditambahkan: ${got}.` : 'Tidak ada data baru di file ini.');
      preview.hidden = true;
      refreshHealth();
      prepare();
    } catch (err) {
      failed(err, 'backup.import');
      buttons.forEach(b => { b.disabled = false; });
    }
  }

  input.addEventListener('change', async () => {
    const chosen = input.files?.[0];
    if (!chosen) return;
    input.value = '';   // choosing the same file again must fire "change"
    preview.hidden = true;
    say(importMsg, 'Memeriksa file…');
    try {
      const info = await backup.inspect(chosen);
      say(importMsg, '');
      const c = info.counts;
      const merge = h('button', { class: 'btn btn-wide', type: 'button', onclick: () => runImport(chosen, 'merge') }, 'Gabungkan');
      const replace = h('button', { class: 'link-btn link-danger', type: 'button', onclick: async () => {
        if (await confirmDialog({
          title: 'Ganti semua data?',
          text: `${info.stored} catatan di perangkat ini dihapus, termasuk semua ulasan panjang dan list, lalu diganti ${c.entries} catatan dari file. Ini tidak bisa diurungkan.`,
          confirmLabel: 'Ganti semua', danger: true,
        })) runImport(chosen, 'replace');
      } }, 'Ganti semua data dengan isi file');
      const usable = c.entries + c.rankings > 0;
      mount(preview,
        h('p', { class: 'set-file' }, h('strong', null, chosen.name),
          info.exportedAt && h('span', null, `Dibuat ${dateTime.format(new Date(info.exportedAt))}`)),
        h('dl', null,
          row('Catatan', number.format(c.entries), info.newEntries < c.entries && h('small', null, `${number.format(info.newEntries)} baru`)),
          row('Judul', number.format(c.titles)), row('Ulasan panjang', number.format(c.longReviews)), row('List', number.format(c.rankings))),
        skippedList(info.skipped),
        h('p', { class: 'note' }, usable ? 'Gabungkan hanya menambah yang belum ada. Catatan di perangkat ini tidak diubah.' : 'Tidak ada catatan yang bisa dipulihkan dari file ini.'),
        usable && h('div', { class: 'form-actions' }, merge, replace));
      preview.hidden = false;
    } catch (err) { failed(err, 'backup.inspect'); }
  });

  // ---------- Name on cards ----------
  const author = h('input', { id: 'set-author', class: 'input', maxlength: AUTHOR_MAX, value: getAuthor(), autocomplete: 'name' });
  author.addEventListener('input', () => setAuthor(author.value));

  // ---------- App ----------
  const installBox = h('div');
  const health = h('dl');
  const updateMsg = h('p', { class: 'msg', role: 'status' });
  let checking = false;
  let stored = null;

  const updateBtn = h('button', { class: 'btn btn-ghost btn-wide', type: 'button', onclick: async () => {
    if (pwaState().waiting) { updateBtn.disabled = true; applyUpdate(); return; }
    checking = true;
    say(updateMsg, 'Mengecek…');
    renderApp();
    try {
      const found = await checkForUpdate({ onDownload: () => say(updateMsg, 'Mengunduh versi baru…') });
      say(updateMsg, found ? 'Versi baru siap dipasang.' : 'Ini sudah versi terbaru.');
    } catch (err) {
      const online = pwaState().online;
      if (online) logError(err, { where: 'pwa.check' });
      say(updateMsg, online ? 'Gagal mengecek. Coba lagi nanti.' : 'Butuh internet untuk mengecek versi baru.', true);
    }
    checking = false;
    renderApp();
  } });

  function renderApp() {
    const s = pwaState();
    const x = stored;
    mount(installBox, s.standalone ? null : s.canInstall
      ? h('button', { class: 'btn btn-wide', type: 'button', onclick: promptInstall }, icon('download'), 'Pasang di perangkat')
      : h('p', { class: 'note' }, isIos()
        ? 'Untuk memasang: buka di Safari, ketuk Bagikan, lalu Tambah ke Layar Utama.'
        : 'Untuk memasang: buka menu browser, lalu pilih Instal aplikasi atau Tambahkan ke layar utama.'));
    const ready = Boolean(s.registration?.active);
    mount(health,
      row('Versi', x?.appVersion ?? '–'),
      row('Mode offline', !s.enabled ? 'Mati di server lokal' : ready ? 'Siap' : 'Menyiapkan…'),
      x && row('Tersimpan', summary({ entries: x.entries, titles: x.titles, longReviews: x.longReviews, rankings: x.rankings }) || 'Belum ada'),
      x?.usage != null && row('Ruang terpakai', bytes(x.usage)),
      x?.persisted != null && row('Dilindungi dari pembersihan otomatis', x.persisted ? 'Ya' : h('button', { class: 'link-btn', type: 'button', onclick: async () => {
        const ok = await backup.requestPersist();
        toast(ok ? 'Data sekarang dilindungi.' : 'Browser belum mengizinkan. Pasang app dulu, lalu coba lagi.');
        refreshHealth();
      } }, 'Aktifkan')));
    updateBtn.hidden = !ready;
    updateBtn.disabled = checking;
    mount(updateBtn, icon(s.waiting ? 'download' : 'repeat'), s.waiting ? `Perbarui ke ${s.newVersion || 'versi baru'}` : 'Cek versi baru');
  }

  async function refreshHealth() {
    try {
      stored = await backup.health();
      lastBackup.textContent = `Backup terakhir: ${when(stored.lastBackupAt)}`;
      renderApp();
    } catch (err) {
      logError(err, { where: 'settings.health' });
      say(exportMsg, err.message, true);
    }
  }

  // ---------- Error log ----------
  const errBox = h('div', { class: 'set-errors' });
  function renderErrors() {
    const list = listErrors();
    if (!list.length) { mount(errBox, h('p', { class: 'note' }, 'Tidak ada error tercatat.')); return; }
    mount(errBox,
      h('p', { class: 'note' }, `Paling banyak ${LOG_MAX} error terakhir. Judul dan isi review tidak ikut tercatat.`),
      h('ol', null, list.slice(0, 10).map(e => h('li', null, h('strong', null, e.code), ` ${dateTime.format(new Date(e.at))}`, h('br'), e.message))),
      h('div', { class: 'actions' },
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => {
          try { await navigator.clipboard.writeText(errorsAsText(list)); toast('Laporan error disalin.'); } catch { toast('Browser tidak mengizinkan menyalin.'); }
        } }, icon('copy'), 'Salin'),
        h('button', { class: 'link-btn', type: 'button', onclick: () => { clearErrors(); renderErrors(); } }, 'Hapus laporan')));
  }

  const body = h('div', { class: 'settings' },
    section('Backup',
      h('p', null, 'Semua catatan hanya ada di perangkat ini. Simpan backup di tempat lain supaya tidak hilang.'),
      lastBackup,
      h('div', { class: 'form-actions' }, exportBtn, saveBtn), exportMsg),
    section('Pulihkan', h('div', null, input, pick), importMsg, preview),
    section('Kartu dan slide',
      h('div', { class: 'field' }, h('label', { for: 'set-author', class: 'field-label' }, 'Namamu di kartu'), author),
      h('p', { class: 'note' }, 'Boleh kosong. Nama tidak ikut masuk backup.')),
    section('Blog', blogSettings()),
    section('Aplikasi', installBox, health, updateBtn, updateMsg),
    section('Laporan error', errBox));

  const off = onPwaChange(() => { if (body.isConnected) renderApp(); else off(); });
  renderApp();
  prepare();
  refreshHealth();
  renderErrors();
  return { title: 'Pengaturan', body };
}
