// App entry: builds the shell and renders the view for the current route.
import { h, mount, icon } from './dom.js';
import { startRouter, href } from './router.js';
import { APP_VERSION } from '../version.js';
import { installGlobalHandlers, logError } from './errorlog.js';
import * as entries from './entries.js';
import { ensurePersistOnce } from './backup.js';
import { applyUpdate, onPwaChange, startPwa } from './pwa.js';
import { diaryView } from './views/diary.js';
import { searchView } from './views/search.js';
import { newEntryView, editEntryView } from './views/editor.js';
import { entryDetailView, titleView } from './views/detail.js';
import { listsView, listView } from './views/lists.js';
import { longReviewView } from './views/longreview.js';
import { settingsView } from './views/settings.js';
import { slidesView } from './views/slides.js';
import { statsView } from './views/stats.js';
import { listStoryView, storyView } from './views/story.js';
import { manualNewView, titleEditView } from './views/manual.js';

installGlobalHandlers();

const views = {
  diary: diaryView, search: searchView, entryNew: newEntryView, entryEdit: editEntryView, entryDetail: entryDetailView,
  title: titleView, titleEdit: titleEditView, manualNew: manualNewView,
  story: storyView, longReview: longReviewView, slides: slidesView, lists: listsView, list: listView, listStory: listStoryView,
  stats: statsView, settings: settingsView,
};
const TABS = [
  { name: 'diary', label: 'Diary', icon: 'diary', match: ['diary', 'entryDetail', 'entryEdit', 'title', 'titleEdit', 'story', 'longReview', 'slides'] },
  { name: 'search', label: 'Cari', icon: 'search', match: ['search', 'entryNew', 'manualNew'] },
  { name: 'lists', label: 'List', icon: 'list', match: ['lists', 'list', 'listStory'] },
  { name: 'stats', label: 'Statistik', icon: 'stats', match: ['stats'] },
];

const titleEl = h('h1', { class: 'bar-title' });
const mark = h('a', { class: 'bar-mark', href: href('diary'), 'aria-label': 'Sampul, ke Diary' }, 'Sampul');
const backBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Kembali', onclick: () => (history.length > 1 ? history.back() : (location.hash = href('diary'))) }, icon('back'));
const settingsLink = h('a', { class: 'icon-btn bar-settings', href: href('settings'), 'aria-label': 'Pengaturan' }, icon('settings'));
const offlineTag = h('span', { class: 'bar-offline', hidden: true, role: 'status' }, 'Offline');
const updateBar = h('div', { class: 'update-bar', hidden: true, role: 'status' },
  h('p', null, 'Versi baru tersedia.'),
  h('button', { class: 'link-btn', type: 'button', onclick: applyUpdate }, 'Muat ulang'));
const main = h('main', { id: 'view', tabindex: '-1' });
const tabLinks = TABS.map(t => h('a', { href: href(t.name), class: 'tab', dataset: { tab: t.name } }, icon(t.icon), h('span', null, t.label)));

document.body.replaceChildren(
  h('header', { class: 'bar' }, backBtn, mark, titleEl, offlineTag, settingsLink),
  updateBar,
  main,
  h('nav', { class: 'tabs', 'aria-label': 'Navigasi utama' }, tabLinks),
);
document.documentElement.dataset.version = APP_VERSION;

startRouter(route => {
  const view = views[route.name](route.params);
  titleEl.textContent = view.title;
  document.title = `${view.title} · Sampul`;
  backBtn.hidden = !view.back;
  mark.hidden = Boolean(view.back);
  const active = TABS.find(t => t.match.includes(route.name));
  for (const a of tabLinks) {
    if (a.dataset.tab === active?.name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (route.name === 'settings') settingsLink.setAttribute('aria-current', 'page'); else settingsLink.removeAttribute('aria-current');
  mount(main, view.body);
  main.focus({ preventScroll: true });
  scrollTo(0, 0);
});

// Ask the browser to keep our data once the first entry exists.
let persistTimer = null;
const askPersist = () => { clearTimeout(persistTimer); persistTimer = setTimeout(() => ensurePersistOnce().catch(() => {}), 1500); };
entries.onChange(askPersist);
askPersist();

// A new version never reloads the page by itself: the user may be writing.
onPwaChange(s => { offlineTag.hidden = s.online; updateBar.hidden = !s.waiting; });
startPwa().catch(err => logError(err, { where: 'pwa.start' }));
