const state = {
  page: "home",
  selectedGameId: null,
  detailsTab: "about",
  headerQuery: "",
  discoverQuery: "",
  discoverGenre: "All",
  discoverPlatform: "All",
  discoverYear: "All",
  discoverSort: "rating",
  libraryQuery: "",
  libraryFilter: "All",
  librarySort: "recent",
  library: structuredClone(INITIAL_LIBRARY),
  modal: null,
  openMenu: null,
  lightbox: null,
  favoritesEdited: false,
};

const app = document.getElementById("app");
const modalRoot = document.getElementById("modal-root");
const modalBody = document.getElementById("modal-body");
const menuRoot = document.getElementById("menu-root");
const toastEl = document.getElementById("toast");
const headerSearch = document.getElementById("header-search");
let toastTimer = null;

function gameById(id) {
  return CATALOG.find((g) => g.id === id);
}

function libraryEntries() {
  return Object.entries(state.library)
    .map(([id, meta]) => ({ game: gameById(id), ...meta, id }))
    .filter((item) => item.game);
}

function libraryCount(status) {
  if (status === "All") return Object.keys(state.library).length;
  return Object.values(state.library).filter((m) => m.status === status).length;
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2200);
}

function setActiveNav() {
  document.querySelectorAll(".nav-link").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.nav === state.page);
  });
}

function closeMenus() {
  state.openMenu = null;
  menuRoot.hidden = true;
  menuRoot.innerHTML = "";
}

function closeModal() {
  state.modal = null;
  modalRoot.hidden = true;
  modalBody.innerHTML = "";
}

function navigate(page, options = {}) {
  state.page = page;
  if (options.gameId) state.selectedGameId = options.gameId;
  if (options.libraryFilter) state.libraryFilter = options.libraryFilter;
  if (options.discoverQuery != null) state.discoverQuery = options.discoverQuery;
  if (options.discoverGenre) state.discoverGenre = options.discoverGenre;
  if (options.discoverPlatform) state.discoverPlatform = options.discoverPlatform;
  if (options.detailsTab) state.detailsTab = options.detailsTab;
  else if (page === "details") state.detailsTab = "about";
  closeModal();
  closeMenus();
  closeLightbox();
  render();
  enterPage();
  if (page === "home" || page === "profile") countUp();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* One shared "sequence number" so the most recently played game is always on top of Home */
function nextStamp() {
  return Math.max(0, ...Object.values(state.library).map((m) => m.lastPlayedAt || m.addedAt || 0)) + 1;
}

function addToLibrary(gameId, status = "Plan to Play") {
  const maxAdded = Math.max(0, ...Object.values(state.library).map((m) => m.addedAt));
  const meta = { status, addedAt: maxAdded + 1 };
  if (status === "Playing") meta.lastPlayedAt = nextStamp();
  state.library[gameId] = meta;
  showToast(`Added ${gameById(gameId).title} to Library`);
  render();
}

function updateStatus(gameId, status) {
  if (!state.library[gameId]) {
    addToLibrary(gameId, status);
    return;
  }
  const meta = state.library[gameId];
  meta.status = status;
  if (status === "Playing") meta.lastPlayedAt = nextStamp();
  else delete meta.lastPlayedAt; // no longer the game you just played
  showToast(`${gameById(gameId).title} → ${status}`);
  closeMenus();
  closeModal();
  render();
}

/* Favorites: up to 3, shown on Profile */
function toggleFavorite(gameId) {
  const meta = state.library[gameId];
  if (!meta) {
    showToast("Add the game to your library first");
    return;
  }
  const title = gameById(gameId).title;
  if (!meta.favorite) {
    const count = Object.values(state.library).filter((m) => m.favorite).length;
    if (count >= 3) {
      showToast("You can keep 3 favorites. Unfavorite one first.");
      return;
    }
    meta.favorite = true;
    showToast(`♥ ${title} added to favorites`);
  } else {
    delete meta.favorite;
    showToast(`${title} removed from favorites`);
  }
  state.favoritesEdited = true;
  render();
}

/* Your own 1–5 rating (tap the same star again to clear it) */
function rateGame(gameId, value) {
  const meta = state.library[gameId];
  if (!meta) return;
  if (meta.myRating === value) {
    delete meta.myRating;
    showToast("Rating cleared");
  } else {
    meta.myRating = value;
    showToast(`You rated ${gameById(gameId).title} ${"★".repeat(value)}${"☆".repeat(5 - value)}`);
  }
  render();
}

/* "Now playing" on Home = the Playing game most recently marked as played */
function setNowPlaying(gameId) {
  const meta = state.library[gameId];
  if (!meta) return;
  meta.status = "Playing";
  meta.lastPlayedAt = nextStamp();
  // Always push the others back, so the pick wins even on an exact-number tie
  Object.entries(state.library).forEach(([id, m]) => {
    if (id !== gameId && m.lastPlayedAt != null && m.lastPlayedAt >= meta.lastPlayedAt) m.lastPlayedAt = meta.lastPlayedAt - 1;
  });
  showToast(`Now playing ${gameById(gameId).title}`);
  closeMenus();
  render();
}

function surpriseMe() {
  const pool = CATALOG.filter((g) => !state.library[g.id]);
  const pick = (pool.length ? pool : CATALOG)[Math.floor(Math.random() * (pool.length || CATALOG.length))];
  navigate("details", { gameId: pick.id });
  showToast(`Surprise! How about ${pick.title}?`);
}

/* Full-screen screenshot viewer */
const lightboxRoot = document.getElementById("lightbox-root");

function renderLightbox() {
  if (!state.lightbox) {
    lightboxRoot.hidden = true;
    lightboxRoot.innerHTML = "";
    return;
  }
  const game = gameById(state.lightbox.gameId);
  const n = game.shots.length;
  const i = state.lightbox.index;
  lightboxRoot.hidden = false;
  lightboxRoot.innerHTML = `
    <div class="lb-backdrop" data-lb-close></div>
    <figure class="lb-figure">
      <img src="${game.shots[i]}" alt="${game.title} screenshot ${i + 1}" />
      <figcaption>${game.title} · ${i + 1} / ${n}</figcaption>
    </figure>
    <button type="button" class="lb-btn lb-prev" data-lb-step="-1" aria-label="Previous screenshot">‹</button>
    <button type="button" class="lb-btn lb-next" data-lb-step="1" aria-label="Next screenshot">›</button>
    <button type="button" class="lb-btn lb-close" data-lb-close aria-label="Close viewer">✕</button>
  `;
}

function openLightbox(gameId, index) {
  state.lightbox = { gameId, index };
  renderLightbox();
}

function stepLightbox(delta) {
  if (!state.lightbox) return;
  const n = gameById(state.lightbox.gameId).shots.length;
  state.lightbox.index = (state.lightbox.index + delta + n) % n;
  renderLightbox();
}

function closeLightbox() {
  if (!state.lightbox) return;
  state.lightbox = null;
  renderLightbox();
}

/* Cards pop in one after another when you land on a page (never while searching) */
let enterTimer = null;
let enterGen = 0;
function enterPage() {
  if (reduceMotion.matches) return;
  const gen = ++enterGen;
  app.classList.add("is-entering");
  clearTimeout(enterTimer);
  enterTimer = setTimeout(() => {
    if (gen === enterGen) app.classList.remove("is-entering");
  }, 1300);
}

/* While typing, hold the entry animation off so the results don't re-pop on every keystroke */
function holdEntry() {
  clearTimeout(enterTimer);
  enterGen += 1;
  app.classList.remove("is-entering");
}

function removeFromLibrary(gameId) {
  const title = gameById(gameId).title;
  delete state.library[gameId];
  showToast(`Removed ${title}`);
  closeMenus();
  closeModal();
  render();
}

function statusSelect(gameId, current, compact = false) {
  const value = current || "";
  return `
    <label class="status-select ${compact ? "is-compact" : ""}">
      <span class="sr-only">Status</span>
      <select data-status-change="${gameId}">
        ${!value ? `<option value="" selected disabled>Set status</option>` : ""}
        ${STATUSES.map(
          (status) =>
            `<option value="${status}" ${status === value ? "selected" : ""}>${status}</option>`
        ).join("")}
      </select>
    </label>
  `;
}

function stars(rating) {
  const full = Math.round(rating);
  return `<span class="stars" aria-label="${rating} out of 5">${"★".repeat(full)}${"☆".repeat(5 - full)}</span>`;
}

function favoriteEntries() {
  const fromLibrary = libraryEntries().filter((e) => e.favorite);
  if (fromLibrary.length || state.favoritesEdited) return fromLibrary.slice(0, 3);
  return (USER.favoriteIds || [])
    .map((id) => {
      const game = gameById(id);
      return game ? { game, id, status: state.library[id]?.status || "Completed" } : null;
    })
    .filter(Boolean)
    .slice(0, 3);
}

function nowPlayingEntry() {
  const playing = libraryEntries().filter((e) => e.status === "Playing");
  if (!playing.length) return null;
  // Latest "played" wins. A Playing game with no stamp yet (for example a freshly added one) is treated as newest.
  return playing.sort((a, b) => (b.lastPlayedAt ?? Infinity) - (a.lastPlayedAt ?? Infinity))[0];
}

function tasteFromLibrary() {
  const genres = {};
  const platforms = {};
  libraryEntries().forEach(({ game }) => {
    genres[game.genre] = (genres[game.genre] || 0) + 1;
    game.platforms.forEach((platform) => {
      platforms[platform] = (platforms[platform] || 0) + 1;
    });
  });
  const rank = (map) => Object.entries(map).sort((a, b) => b[1] - a[1]);
  return { genres: rank(genres), platforms: rank(platforms) };
}

function renderProfile() {
  const favorites = favoriteEntries();
  const topFavorite = favorites[0]?.game;
  const taste = tasteFromLibrary();

  return `
    <section class="page profile-page">
      <div class="profile-hero">
        <img class="profile-avatar" src="${topFavorite?.image || "assets/covers/zelda-totk.jpg"}" alt="${USER.name} avatar" />
        <div class="profile-copy">
          <p class="eyebrow">Player profile</p>
          <h1>${USER.name}</h1>
          <p class="handle">${USER.handle}</p>
          <p class="lead">${USER.bio}</p>
        </div>
      </div>

      <section class="profile-facts" aria-label="Player details">
        <div class="fact">
          <span>Main platform</span>
          <strong>${USER.mainPlatform}</strong>
        </div>
        <div class="fact">
          <span>Play style</span>
          <strong>${USER.style}</strong>
        </div>
        <div class="fact">
          <span>Collecting since</span>
          <strong>${USER.joined}</strong>
        </div>
        <div class="fact">
          <span>Top favorite</span>
          <strong>${topFavorite?.title || "None yet"}</strong>
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <h2>Favorite games</h2>
        </div>
        <div class="profile-favs">
          ${
            favorites.length
              ? favorites
                  .map(
                    ({ game }, i) => `
            <button type="button" class="fav-card" data-tilt="12" style="--i:${i}" data-open-details="${game.id}">
              <img src="${game.image}" alt="${game.title} cover" />
              <span>${game.title}</span>
            </button>`
                  )
                  .join("")
              : `<div class="empty">No favorites yet. Tap the ♥ on any game in your Library.</div>`
          }
        </div>
      </section>

      <section class="profile-taste">
        <div class="panel-block">
          <h2>Genres you play</h2>
          <div class="taste-list">
            ${taste.genres
              .map(
                ([name, count], i) => `
              <button type="button" class="taste-row" data-taste-genre="${name}" style="--i:${i}; --w:${Math.round((count / taste.genres[0][1]) * 100)}%" title="Browse ${name} games in Discover">
                <span class="taste-name">${name}</span>
                <span class="taste-bar" aria-hidden="true"><i></i></span>
                <strong>${count}</strong>
              </button>`
              )
              .join("")}
          </div>
        </div>
        <div class="panel-block">
          <h2>Platforms in your library</h2>
          <div class="taste-list">
            ${taste.platforms
              .map(
                ([name, count], i) => `
              <button type="button" class="taste-row" data-taste-platform="${name}" style="--i:${i}; --w:${Math.round((count / taste.platforms[0][1]) * 100)}%" title="Browse ${name} games in Discover">
                <span class="taste-name">${name}</span>
                <span class="taste-bar" aria-hidden="true"><i></i></span>
                <strong>${count}</strong>
              </button>`
              )
              .join("")}
          </div>
        </div>
      </section>
    </section>
  `;
}

/* ---------- Hero deck (interactive card fan) ---------- */
const HERO_IDS = ["elden-ring", "hades", "spider-man", "hollow-knight", "god-of-war"];
let heroIndex = 2; // which card sits in the middle (Spider-Man by default)
let heroPaused = false; // true while the pointer / focus is inside the deck
let heroLastTouch = 0; // last time the user interacted with the deck
let heroSwapToken = 0;

function heroGames() {
  return HERO_IDS.map(gameById).filter(Boolean);
}

/* Offset of card i from the centre card, wrapped so it is always -2..2 for 5 cards */
function fanOffset(i, center, n) {
  let d = (((i - center) % n) + n) % n;
  if (d > n / 2) d -= n;
  return d;
}

function renderHome() {
  const total = libraryCount("All");
  const spotlight = nowPlayingEntry();
  const collage = heroGames();
  const center = collage[heroIndex] || collage[0];
  const recent = libraryEntries()
    .sort((a, b) => b.addedAt - a.addedAt)
    .slice(0, 3);
  const recommended = CATALOG.filter((g) => {
      const meta = state.library[g.id];
      return !meta || meta.status === "Plan to Play" || meta.status === "On Hold";
    })
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 4);

  return `
    <section class="page home-page">
      <section class="collection-hero">
        <div class="hero-bg" aria-hidden="true">
          <img class="is-on" src="${center.hero || center.image}" alt="" />
          <img alt="" />
          <div class="hero-wash"></div>
        </div>

        <div class="hero-layout">
          <div class="collection-copy">
            <p class="greeting">Welcome back, <strong>${USER.name}</strong></p>
            <p class="eyebrow">Your vault</p>
            <h1>My Collection</h1>
            <p class="collection-count"><span>${total}</span> Games</p>
            <p class="lead">Track what you play. Save what’s next.</p>
            <div class="cta-row">
              <button type="button" class="btn btn-primary" data-nav="discover">Explore Games</button>
              <button type="button" class="btn btn-secondary" data-nav="library">My Library</button>
            </div>
            ${
              spotlight
                ? `<button type="button" class="now-playing" data-open-details="${spotlight.game.id}">
              <img src="${spotlight.game.image}" alt="" />
              <div>
                <span class="now-label">Now playing</span>
                <strong>${spotlight.game.title}</strong>
              </div>
            </button>`
                : ""
            }
          </div>

          <div class="collection-art">
            <div class="cover-fan" role="group" aria-label="Featured games">
              ${collage
                .map(
                  (game, i) => `
                <button type="button" class="fan-card" data-fan-card="${i}" data-pos="${fanOffset(i, heroIndex, collage.length)}" aria-label="${i === heroIndex ? `Open ${game.title}` : `Show ${game.title}`}">
                  <img src="${game.image}" alt="" draggable="false" />
                </button>`
                )
                .join("")}
            </div>
            <div class="fan-caption">
              <button type="button" class="fan-step" data-fan-step="-1" aria-label="Previous game">‹</button>
              <button type="button" class="fan-info" data-open-details="${center.id}" aria-label="Open ${center.title} details">
                <strong data-fan-title>${center.title}</strong>
                <span data-fan-meta>${center.genre} · ${center.year} · ★ ${center.rating}</span>
              </button>
              <button type="button" class="fan-step" data-fan-step="1" aria-label="Next game">›</button>
            </div>
            <div class="fan-dots">
              ${collage
                .map(
                  (game, i) =>
                    `<button type="button" class="fan-dot ${i === heroIndex ? "is-on" : ""}" data-fan-dot="${i}" aria-label="Show ${game.title}"></button>`
                )
                .join("")}
            </div>
          </div>
        </div>
      </section>

      <section class="stat-row" aria-label="Collection by status">
        ${STATUSES.map((status) => {
          const count = libraryCount(status);
          return `
            <button type="button" class="stat-card" data-nav="library" data-library-filter="${status}">
              <span class="stat-icon">${STATUS_META[status].icon}</span>
              <span class="stat-label">${status}</span>
              <span class="stat-value">${count}</span>
            </button>`;
        }).join("")}
      </section>

      <section class="section">
        <div class="section-head">
          <h2>Recently Added</h2>
          <button type="button" class="text-link" data-nav="library">View All →</button>
        </div>
        <div class="recent-grid">
          ${recent
            .map(
              ({ game, status }) => `
            <article class="recent-card">
              <button type="button" class="recent-cover" data-open-details="${game.id}">
                <img src="${game.image}" alt="${game.title} cover" />
              </button>
              <div class="recent-body">
                <span class="genre-tag">${game.genre}</span>
                <h3>${game.title}</h3>
                <p>${game.platforms.slice(0, 2).join(" · ")}</p>
                ${statusSelect(game.id, status, true)}
              </div>
            </article>`
            )
            .join("")}
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <h2>Suggested next</h2>
          <button type="button" class="text-link" data-nav="discover">Discover →</button>
        </div>
        <div class="recommend-grid">
          ${
            recommended.length
              ? recommended
                  .map((game) => {
                    const inLibrary = Boolean(state.library[game.id]);
                    return `
            <article class="recommend-card">
              <button type="button" class="recommend-cover" data-open-details="${game.id}">
                <img src="${game.image}" alt="${game.title} cover" />
              </button>
              <div class="recommend-body">
                <span class="genre-tag">${game.genre}</span>
                <h3>${game.title}</h3>
                <p>★ ${game.rating.toFixed(1)} · ${inLibrary ? state.library[game.id].status : "Not in library"}</p>
                ${
                  inLibrary
                    ? `<button type="button" class="btn btn-secondary btn-tiny" data-open-details="${game.id}">Open details</button>`
                    : `<button type="button" class="btn btn-secondary btn-tiny" data-add-library="${game.id}">Add to library</button>`
                }
              </div>
            </article>`;
                  })
                  .join("")
              : `<div class="empty">Your queue is clear. Browse Discover for new games.</div>`
          }
        </div>
      </section>
    </section>
  `;
}

function libraryRow({ game, status, favorite, myRating }, hidden = false) {
  return `
            <article class="library-row" data-row-id="${game.id}"${hidden ? " hidden" : ""}>
              <button type="button" class="row-cover" data-open-details="${game.id}">
                <img src="${game.image}" alt="${game.title} cover" />
              </button>
              <div class="row-copy">
                <h3>${game.title}
                  <button type="button" class="heart ${favorite ? "is-on" : ""}" data-toggle-fav="${game.id}" aria-pressed="${favorite ? "true" : "false"}" aria-label="${favorite ? "Remove" : "Add"} ${game.title} ${favorite ? "from" : "to"} favorites">♥</button>
                </h3>
                <p>${game.genre} — ${game.platforms.join(", ")}${myRating ? ` · <span class="mine">You: ${"★".repeat(myRating)}</span>` : ""}</p>
              </div>
              <span class="status-pill" data-status="${status}">${STATUS_META[status].short}</span>
              ${statusSelect(game.id, status, true)}
              <button type="button" class="kebab" data-open-menu="${game.id}" aria-label="More options for ${game.title}">⋮</button>
            </article>`;
}

function filteredLibraryEntries() {
  let entries = libraryEntries();
  if (state.libraryFilter !== "All") {
    entries = entries.filter((e) => e.status === state.libraryFilter);
  }
  if (state.libraryQuery.trim()) {
    const words = state.libraryQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    entries = entries.filter((e) => {
      const hay = `${e.game.title} ${e.game.genre}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }
  if (state.librarySort === "title") {
    entries.sort((a, b) => a.game.title.localeCompare(b.game.title));
  } else if (state.librarySort === "rating") {
    entries.sort((a, b) => b.game.rating - a.game.rating);
  } else {
    entries.sort((a, b) => b.addedAt - a.addedAt);
  }
  return entries;
}

function renderLibrary() {
  const filters = ["All", ...STATUSES];
  const all = libraryEntries();
  const matches = filteredLibraryEntries();
  const matchIds = new Set(matches.map((e) => e.id));
  const ordered = [...matches, ...all.filter((e) => !matchIds.has(e.id))];

  return `
    <section class="page split-page">
      <aside class="side-panel">
        <h2 class="side-title">Library</h2>
        <div class="side-list" role="tablist" aria-label="Status filters">
          ${filters
            .map((filter) => {
              const label = filter === "All" ? "All Games" : filter === "On Hold" ? "Hold" : filter === "Dropped" ? "Drop" : filter;
              return `
              <button type="button" class="side-item ${state.libraryFilter === filter ? "is-active" : ""}" data-library-filter="${filter}">
                <span>${label}</span>
                <span class="count">${libraryCount(filter)}</span>
              </button>`;
            })
            .join("")}
        </div>
      </aside>

      <div class="split-main">
        <div class="toolbar">
          <label class="field grow">
            <span class="field-label">Search Library</span>
            <input type="search" placeholder="Find a saved game…" value="${state.libraryQuery.replace(/"/g, "&quot;")}" data-library-search />
          </label>
          <label class="field">
            <span class="field-label">Sort By</span>
            <select data-library-sort>
              <option value="recent" ${state.librarySort === "recent" ? "selected" : ""}>Recent Added</option>
              <option value="title" ${state.librarySort === "title" ? "selected" : ""}>Title A–Z</option>
              <option value="rating" ${state.librarySort === "rating" ? "selected" : ""}>Highest Rated</option>
            </select>
          </label>
        </div>

        <p class="discover-count" role="status" aria-live="polite">${matches.length} game${matches.length === 1 ? "" : "s"} found</p>
        <div class="library-list" data-library-results>
          ${ordered.map((entry) => libraryRow(entry, !matchIds.has(entry.id))).join("")}
          <div class="empty" data-empty${matches.length ? " hidden" : ""}>No games here yet. Discover something new and add it to your library.</div>
        </div>
      </div>
    </section>
  `;
}

const DISCOVER_GENRES = ["All", "Action", "Adventure", "RPG", "Sports", "Racing", "Simulation"];
const DISCOVER_PLATFORMS = ["All", "PC", "PlayStation", "Xbox", "Switch"];
const DISCOVER_YEARS = ["All", "2023", "2022", "2021", "2020", "2018", "2017", "2016", "2015", "2011"];

function filteredGames() {
  let games = [...CATALOG];
  // Match every typed word, in any order, against the title (and genre, for less frustration)
  const words = state.discoverQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length) {
    games = games.filter((g) => {
      const hay = `${g.title} ${g.genre}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }
  if (state.discoverGenre !== "All") games = games.filter((g) => g.genre === state.discoverGenre);
  if (state.discoverPlatform !== "All") {
    games = games.filter((g) => g.platforms.includes(state.discoverPlatform));
  }
  if (state.discoverYear !== "All") {
    games = games.filter((g) => String(g.year) === state.discoverYear);
  }
  if (state.discoverSort === "title") games.sort((a, b) => a.title.localeCompare(b.title));
  else if (state.discoverSort === "year") games.sort((a, b) => b.year - a.year);
  else games.sort((a, b) => b.rating - a.rating);
  return games;
}

function discoverCard(game, i, hidden = false) {
  const inLib = !!state.library[game.id];
  return `
            <article class="discover-card" data-card-id="${game.id}" data-tilt="7" style="--i:${i}"${hidden ? " hidden" : ""}>
              <div class="cover-wrap">
                <button type="button" class="discover-cover" data-open-details="${game.id}">
                  <img src="${game.image}" alt="${game.title} cover" />
                  <span class="rating-chip">${stars(game.rating)} ${game.rating} · ${game.reviews}</span>
                </button>
                ${
                  inLib
                    ? `<span class="quick-add is-added" title="In your library" aria-label="${game.title} is in your library">✓</span>`
                    : `<button type="button" class="quick-add" data-add-library="${game.id}" title="Add to Library" aria-label="Add ${game.title} to library">+</button>`
                }
              </div>
              <div class="discover-body">
                <h3>${game.title}</h3>
                <p>${game.genre} · ${game.year}</p>
                <button type="button" class="btn btn-secondary btn-block" data-open-details="${game.id}">Details</button>
              </div>
            </article>`;
}

function renderDiscover() {
  const genres = DISCOVER_GENRES;
  const platforms = DISCOVER_PLATFORMS;
  const years = DISCOVER_YEARS;
  const games = filteredGames();
  const matchIds = new Set(games.map((g) => g.id));
  const ordered = [...games, ...CATALOG.filter((g) => !matchIds.has(g.id))];

  return `
    <section class="page split-page">
      <aside class="side-panel">
        <h2 class="side-title">Genres</h2>
        <div class="side-list">
          ${genres
            .map(
              (genre) => `
            <button type="button" class="side-item ${state.discoverGenre === genre ? "is-active" : ""}" data-discover-genre="${genre}">
              <span>${genre === "All" ? "All Genres" : genre}</span>
            </button>`
            )
            .join("")}
        </div>
      </aside>

      <div class="split-main">
        <div class="discover-head">
          <div class="discover-title-row">
            <h1>Discover Games</h1>
            <button type="button" class="btn btn-secondary" data-surprise>✦ Surprise me</button>
          </div>
          <label class="discover-search">
            <span class="sr-only">Search catalog</span>
            <input type="search" placeholder="Search the catalog…" value="${state.discoverQuery.replace(/"/g, "&quot;")}" data-discover-search aria-label="Search catalog" />
          </label>
          <div class="filter-row">
            <label class="field">
              <span class="field-label">Genre</span>
              <select data-discover-genre-select>
                ${genres.map((g) => `<option value="${g}" ${state.discoverGenre === g ? "selected" : ""}>${g}</option>`).join("")}
              </select>
            </label>
            <label class="field">
              <span class="field-label">Platform</span>
              <select data-discover-platform>
                ${platforms.map((p) => `<option value="${p}" ${state.discoverPlatform === p ? "selected" : ""}>${p}</option>`).join("")}
              </select>
            </label>
            <label class="field">
              <span class="field-label">Year</span>
              <select data-discover-year>
                ${years.map((y) => `<option value="${y}" ${state.discoverYear === y ? "selected" : ""}>${y}</option>`).join("")}
              </select>
            </label>
            <label class="field">
              <span class="field-label">Sort</span>
              <select data-discover-sort>
                <option value="rating" ${state.discoverSort === "rating" ? "selected" : ""}>Top Rated</option>
                <option value="year" ${state.discoverSort === "year" ? "selected" : ""}>Newest</option>
                <option value="title" ${state.discoverSort === "title" ? "selected" : ""}>Title A–Z</option>
              </select>
            </label>
          </div>
        </div>

        <p class="discover-count" role="status" aria-live="polite">${games.length} game${games.length === 1 ? "" : "s"} found</p>
        <div class="discover-grid" data-discover-results>
          ${ordered.map((game, i) => discoverCard(game, i, !matchIds.has(game.id))).join("")}
          <div class="empty" data-empty style="grid-column:1/-1"${games.length ? " hidden" : ""}>No matches. Try clearing a filter.</div>
        </div>
      </div>
    </section>
  `;
}

function renderDetails() {
  const game = gameById(state.selectedGameId) || CATALOG[0];
  const entry = state.library[game.id];
  const tab = state.detailsTab;

  const tabContent =
    tab === "screenshots"
      ? `<div class="shot-grid">${game.shots
          .map(
            (src, i) =>
              `<button type="button" class="shot" data-lightbox="${i}" aria-label="View screenshot ${i + 1} full size"><img src="${src}" alt="${game.title} screenshot ${i + 1}" /></button>`
          )
          .join("")}</div>`
      : tab === "details"
        ? `<ul class="spec-list">
            <li><strong>Publisher</strong><span>${game.publisher}</span></li>
            <li><strong>Release Year</strong><span>${game.year}</span></li>
            <li><strong>Platforms</strong><span>${game.platforms.join(", ")}</span></li>
            <li><strong>Genre</strong><span>${game.genre}</span></li>
            <li><strong>Typical Playtime</strong><span>${game.playtime}</span></li>
            <li><strong>Community Rating</strong><span>${game.rating} / 5 (${game.reviews} reviews)</span></li>
          </ul>`
        : `<p class="about">${game.description}</p>`;

  return `
    <section class="page details-page">
      <button type="button" class="text-link back" data-nav="discover">← Back to Discover</button>
      <div class="details-shell">
        <div class="details-media">
          <img class="details-cover" src="${game.image}" alt="${game.title} cover" />
          <div class="thumb-row">
            ${game.shots
              .slice(0, 4)
              .map(
                (src, i) =>
                  `<button type="button" class="thumb" data-lightbox="${i}" aria-label="View screenshot ${i + 1} full size"><img src="${src}" alt="" /></button>`
              )
              .join("")}
          </div>
        </div>
        <div class="details-copy">
          <p class="eyebrow">${game.genre}</p>
          <h1>${game.title}</h1>
          <p class="meta-line">${game.platforms.join(" · ")} · ${game.year}</p>
          <p class="rating-line">${stars(game.rating)} <strong>${game.rating}</strong> <span>(${game.reviews} reviews)</span></p>

          <div class="details-actions">
            ${
              entry
                ? `<div class="status-block"><span>Status</span>${statusSelect(game.id, entry.status)}</div>
                   <button type="button" class="btn btn-secondary fav-btn ${entry.favorite ? "is-on" : ""}" data-toggle-fav="${game.id}" aria-pressed="${entry.favorite ? "true" : "false"}">${entry.favorite ? "♥ Favorited" : "♡ Favorite"}</button>`
                : `<button type="button" class="btn btn-primary btn-lg" data-add-library="${game.id}">+ Add to Library</button>
                   <div class="status-block"><span>Status</span>${statusSelect(game.id, "")}</div>`
            }
          </div>

          <div class="my-rating">
            ${
              entry
                ? `<span class="my-rating-label">Your rating</span>
                   <div class="rate-stars" role="group" aria-label="Your rating">
                     ${[5, 4, 3, 2, 1]
                       .map(
                         (n) =>
                           `<button type="button" class="rate-star ${n <= (entry.myRating || 0) ? "is-on" : ""}" data-rate="${n}" aria-label="Rate ${n} out of 5">★</button>`
                       )
                       .join("")}
                   </div>
                   <span class="my-rating-value">${entry.myRating ? `${entry.myRating} / 5` : "Tap a star"}</span>`
                : `<span class="my-rating-label">Add this game to your library to rate it</span>`
            }
          </div>

          <div class="tabs" role="tablist">
            ${["about", "screenshots", "details"]
              .map(
                (name) => `
              <button type="button" class="tab ${tab === name ? "is-active" : ""}" data-details-tab="${name}" role="tab">
                ${name[0].toUpperCase()}${name.slice(1)}
              </button>`
              )
              .join("")}
          </div>
          <div class="tab-panel">${tabContent}</div>
        </div>
      </div>
    </section>
  `;
}

function renderMenu() {
  if (!state.openMenu) {
    menuRoot.hidden = true;
    menuRoot.innerHTML = "";
    return;
  }

  const { gameId, rect } = state.openMenu;
  const game = gameById(gameId);
  menuRoot.hidden = false;
  menuRoot.innerHTML = `
    <button class="menu-backdrop" data-close-menu aria-label="Close menu"></button>
    <div class="floating-menu" style="visibility:hidden">
      <p class="menu-title">${game.title}</p>
      <button type="button" data-open-details="${gameId}">View Details</button>
      <button type="button" data-set-playing="${gameId}">Set as Now Playing</button>
      <button type="button" data-focus-status="${gameId}">Change Status</button>
      <button type="button" class="danger" data-open-remove="${gameId}">Remove from Library</button>
    </div>
  `;

  /* The menu lives in a fixed layer, so place it with viewport coordinates:
     drop below the ⋮ button, flip above if there is no room, and never leave the screen. */
  const menu = menuRoot.querySelector(".floating-menu");
  const pad = 12;
  const w = menu.offsetWidth;
  const h = menu.offsetHeight;
  let y = rect.bottom + 8;
  if (y + h > window.innerHeight - pad) y = rect.top - h - 8;
  y = Math.max(pad, Math.min(y, window.innerHeight - h - pad));
  const x = Math.max(pad, Math.min(rect.right - w, window.innerWidth - w - pad));
  menu.style.top = `${y}px`;
  menu.style.left = `${x}px`;
  menu.style.visibility = "";
}

function renderModal() {
  if (!state.modal) {
    modalRoot.hidden = true;
    modalBody.innerHTML = "";
    return;
  }
  const game = gameById(state.modal.gameId);
  modalRoot.hidden = false;
  modalBody.innerHTML = `
    <h2 id="modal-title">Remove Game?</h2>
    <p>Remove <strong>${game.title}</strong> from My Library?</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
      <button type="button" class="btn btn-danger" data-confirm-remove="${game.id}">Remove</button>
    </div>
  `;
}

function render() {
  setActiveNav();
  if (headerSearch && document.activeElement !== headerSearch) {
    headerSearch.value = state.headerQuery;
  }
  if (state.page === "home") app.innerHTML = renderHome();
  else if (state.page === "library") app.innerHTML = renderLibrary();
  else if (state.page === "discover") app.innerHTML = renderDiscover();
  else if (state.page === "details") app.innerHTML = renderDetails();
  else if (state.page === "profile") app.innerHTML = renderProfile();
  renderMenu();
  renderModal();
}

/* -------------------------------------------------------------
   Zero-flicker live filtering.

   All cards/rows stay in the DOM so existing <img> nodes are never
   destroyed, reloaded, or faded out. Filtering simply toggles `hidden`
   and only reorders nodes when the sort order actually changes.
   ------------------------------------------------------------- */
function paintGrid() {
  const grid = app.querySelector("[data-discover-results]");
  if (!grid) return;
  const matches = filteredGames();
  const matchIds = new Set(matches.map((g) => g.id));
  const cards = [...grid.querySelectorAll(".discover-card")];
  const byId = new Map(cards.map((el) => [el.dataset.cardId, el]));

  cards.forEach((el) => {
    const shouldHide = !matchIds.has(el.dataset.cardId);
    if (el.hidden !== shouldHide) el.hidden = shouldHide;
  });

  // Only reorder DOM nodes if the visible order actually changed (e.g. Sort dropdown)
  const visibleOrder = cards.filter((el) => !el.hidden).map((el) => el.dataset.cardId);
  const desiredOrder = matches.map((g) => g.id);
  const needsReorder =
    visibleOrder.length !== desiredOrder.length ||
    desiredOrder.some((id, idx) => visibleOrder[idx] !== id);
  if (needsReorder) {
    const emptyEl = grid.querySelector("[data-empty]");
    desiredOrder.forEach((id) => {
      const el = byId.get(id);
      if (el) grid.insertBefore(el, emptyEl);
    });
  }

  const emptyEl = grid.querySelector("[data-empty]");
  if (emptyEl) emptyEl.hidden = matches.length > 0;

  const count = app.querySelector(".discover-count");
  if (count) count.textContent = `${matches.length} game${matches.length === 1 ? "" : "s"} found`;

  // Keep sidebar and Genre dropdown in sync without re-rendering
  app.querySelectorAll("[data-discover-genre]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.discoverGenre === state.discoverGenre);
  });
  const genreSelect = app.querySelector("[data-discover-genre-select]");
  if (genreSelect && genreSelect.value !== state.discoverGenre) genreSelect.value = state.discoverGenre;
}

function paintLibraryList() {
  const list = app.querySelector("[data-library-results]");
  if (!list) return;
  const matches = filteredLibraryEntries();
  const matchIds = new Set(matches.map((e) => e.id));
  const rows = [...list.querySelectorAll(".library-row")];
  const byId = new Map(rows.map((el) => [el.dataset.rowId, el]));

  rows.forEach((el) => {
    const shouldHide = !matchIds.has(el.dataset.rowId);
    if (el.hidden !== shouldHide) el.hidden = shouldHide;
  });

  const visibleOrder = rows.filter((el) => !el.hidden).map((el) => el.dataset.rowId);
  const desiredOrder = matches.map((e) => e.id);
  const needsReorder =
    visibleOrder.length !== desiredOrder.length ||
    desiredOrder.some((id, idx) => visibleOrder[idx] !== id);
  if (needsReorder) {
    const emptyEl = list.querySelector("[data-empty]");
    desiredOrder.forEach((id) => {
      const el = byId.get(id);
      if (el) list.insertBefore(el, emptyEl);
    });
  }

  const emptyEl = list.querySelector("[data-empty]");
  if (emptyEl) emptyEl.hidden = matches.length > 0;

  const count = app.querySelector(".discover-count");
  if (count) count.textContent = `${matches.length} game${matches.length === 1 ? "" : "s"} found`;

  app.querySelectorAll("[data-library-filter]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.libraryFilter === state.libraryFilter);
  });
}

document.getElementById("header-search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  state.headerQuery = headerSearch.value;
  if (state.page === "discover") {
    state.discoverQuery = headerSearch.value;
    const input = document.querySelector("[data-discover-search]");
    if (input) input.value = state.discoverQuery;
    holdEntry();
    paintGrid();
    return;
  }
  navigate("discover", { discoverQuery: headerSearch.value });
});

headerSearch.addEventListener("input", () => {
  state.headerQuery = headerSearch.value;
});

document.addEventListener("change", (event) => {
  const t = event.target;
  if (t.matches("[data-status-change]")) {
    const id = t.dataset.statusChange;
    if (!t.value) return;
    if (!state.library[id]) addToLibrary(id, t.value);
    else updateStatus(id, t.value);
    return;
  }
  if (t.matches("[data-library-sort]")) {
    state.librarySort = t.value;
    paintLibraryList();
    return;
  }
  if (t.matches("[data-discover-genre-select]")) {
    state.discoverGenre = t.value;
    paintGrid();
    return;
  }
  if (t.matches("[data-discover-platform]")) {
    state.discoverPlatform = t.value;
    paintGrid();
    return;
  }
  if (t.matches("[data-discover-year]")) {
    state.discoverYear = t.value;
    paintGrid();
    return;
  }
  if (t.matches("[data-discover-sort]")) {
    state.discoverSort = t.value;
    paintGrid();
  }
});

document.addEventListener("input", (event) => {
  const t = event.target;
  if (t.matches("[data-library-search]")) {
    state.libraryQuery = t.value;
    holdEntry(); // silence the entry animation while typing
    paintLibraryList(); // only the list changes: no rebuild, no focus jump, no flicker
    return;
  }
  if (t.matches("[data-discover-search]")) {
    state.discoverQuery = t.value;
    holdEntry();
    paintGrid();
  }
});

document.addEventListener("click", (event) => {
  const target = event.target.closest(
    "[data-nav], [data-open-details], [data-library-filter], [data-discover-genre], [data-add-library], [data-open-menu], [data-close-menu], [data-open-remove], [data-confirm-remove], [data-close-modal], [data-details-tab], [data-focus-status], [data-fan-card], [data-fan-step], [data-fan-dot], [data-toggle-fav], [data-rate], [data-set-playing], [data-surprise], [data-lightbox], [data-lb-step], [data-lb-close], [data-taste-genre], [data-taste-platform]"
  );
  if (!target) {
    if (!event.target.closest(".floating-menu")) closeMenus();
    return;
  }

  if (target.hasAttribute("data-lb-close")) {
    closeLightbox();
    return;
  }
  if (target.dataset.lbStep !== undefined) {
    stepLightbox(Number(target.dataset.lbStep));
    return;
  }
  if (target.dataset.lightbox !== undefined) {
    openLightbox(state.selectedGameId, Number(target.dataset.lightbox));
    return;
  }
  if (target.dataset.toggleFav) {
    toggleFavorite(target.dataset.toggleFav);
    return;
  }
  if (target.dataset.rate) {
    rateGame(state.selectedGameId, Number(target.dataset.rate));
    return;
  }
  if (target.dataset.setPlaying) {
    setNowPlaying(target.dataset.setPlaying);
    return;
  }
  if (target.hasAttribute("data-surprise")) {
    surpriseMe();
    return;
  }
  if (target.dataset.tasteGenre) {
    state.discoverPlatform = "All";
    state.discoverYear = "All";
    navigate("discover", { discoverQuery: "", discoverGenre: target.dataset.tasteGenre });
    return;
  }
  if (target.dataset.tastePlatform) {
    state.discoverGenre = "All";
    state.discoverYear = "All";
    navigate("discover", { discoverQuery: "", discoverPlatform: target.dataset.tastePlatform });
    return;
  }

  if (target.dataset.fanStep !== undefined) {
    heroLastTouch = Date.now();
    setHero(heroIndex + Number(target.dataset.fanStep));
    return;
  }
  if (target.dataset.fanDot !== undefined) {
    heroLastTouch = Date.now();
    setHero(Number(target.dataset.fanDot));
    return;
  }
  if (target.dataset.fanCard !== undefined) {
    if (fanDragMoved) return; // that was a drag, not a click
    heroLastTouch = Date.now();
    const i = Number(target.dataset.fanCard);
    if (i === heroIndex) navigate("details", { gameId: heroGames()[i].id });
    else setHero(i);
    return;
  }

  if (target.hasAttribute("data-close-menu")) {
    closeMenus();
    return;
  }
  if (target.hasAttribute("data-close-modal")) {
    closeModal();
    return;
  }
  if (target.dataset.nav) {
    const options = {};
    if (target.dataset.libraryFilter) options.libraryFilter = target.dataset.libraryFilter;
    navigate(target.dataset.nav, options);
    return;
  }
  if (target.dataset.openDetails) {
    navigate("details", { gameId: target.dataset.openDetails });
    return;
  }
  if (target.dataset.libraryFilter) {
    state.libraryFilter = target.dataset.libraryFilter;
    if (state.page !== "library") navigate("library");
    else {
      holdEntry();
      paintLibraryList();
    }
    return;
  }
  if (target.dataset.discoverGenre) {
    state.discoverGenre = target.dataset.discoverGenre;
    holdEntry();
    paintGrid();
    return;
  }
  if (target.dataset.addLibrary) {
    addToLibrary(target.dataset.addLibrary, "Plan to Play");
    return;
  }
  if (target.dataset.openMenu) {
    const r = target.getBoundingClientRect();
    state.openMenu = {
      gameId: target.dataset.openMenu,
      rect: { top: r.top, bottom: r.bottom, right: r.right },
    };
    renderMenu();
    return;
  }
  if (target.dataset.focusStatus) {
    const id = target.dataset.focusStatus;
    closeMenus();
    const select = app.querySelector(`[data-status-change="${id}"]`);
    if (select) select.focus();
    return;
  }
  if (target.dataset.openRemove) {
    state.modal = { type: "remove", gameId: target.dataset.openRemove };
    closeMenus();
    renderModal();
    return;
  }
  if (target.dataset.confirmRemove) {
    removeFromLibrary(target.dataset.confirmRemove);
    return;
  }
  if (target.dataset.detailsTab) {
    state.detailsTab = target.dataset.detailsTab;
    render();
  }
});

document.addEventListener("keydown", (event) => {
  if (state.lightbox) {
    if (event.key === "Escape") closeLightbox();
    else if (event.key === "ArrowRight") stepLightbox(1);
    else if (event.key === "ArrowLeft") stepLightbox(-1);
    return;
  }
  if (event.key === "Escape") {
    closeMenus();
    closeModal();
  }
  if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && document.activeElement?.closest?.(".collection-art")) {
    event.preventDefault();
    heroLastTouch = Date.now();
    setHero(heroIndex + (event.key === "ArrowRight" ? 1 : -1));
    app.querySelector('.fan-card[data-pos="0"]')?.focus({ preventScroll: true });
  }
});

/* ---------- Hero deck behaviour ---------- */
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let fanDrag = null;
let fanDragMoved = false;
let tiltCard = null;
let spotHero = null;

function setHero(index) {
  const stage = app.querySelector(".cover-fan");
  if (!stage) return;
  const games = heroGames();
  const n = games.length;
  heroIndex = ((index % n) + n) % n;
  const game = games[heroIndex];

  stage.querySelectorAll(".fan-card").forEach((card, i) => {
    card.dataset.pos = String(fanOffset(i, heroIndex, n));
    card.setAttribute("aria-label", i === heroIndex ? `Open ${games[i].title}` : `Show ${games[i].title}`);
  });
  app.querySelectorAll(".fan-dot").forEach((dot, i) => dot.classList.toggle("is-on", i === heroIndex));

  const info = app.querySelector(".fan-info");
  if (info) {
    info.dataset.openDetails = game.id;
    info.setAttribute("aria-label", `Open ${game.title} details`);
    info.querySelector("[data-fan-title]").textContent = game.title;
    info.querySelector("[data-fan-meta]").textContent = `${game.genre} · ${game.year} · ★ ${game.rating}`;
    info.classList.remove("is-swap");
    void info.offsetWidth; // restart the little swap animation
    info.classList.add("is-swap");
  }

  /* Cross-fade the hero backdrop to the focused game's artwork */
  const imgs = [...app.querySelectorAll(".hero-bg img")];
  const current = imgs.find((el) => el.classList.contains("is-on"));
  const spare = imgs.find((el) => el !== current);
  const src = game.hero || game.image;
  if (!current || !spare || current.getAttribute("src") === src) return;
  const token = ++heroSwapToken;
  spare.src = src;
  const swap = () => {
    if (token !== heroSwapToken) return;
    spare.classList.add("is-on");
    current.classList.remove("is-on");
  };
  if (spare.decode) spare.decode().then(swap, swap);
  else swap();
}

/* Auto-advance, but stay out of the way while the user is playing with it */
setInterval(() => {
  if (state.page !== "home" || document.hidden || heroPaused || reduceMotion.matches) return;
  if (Date.now() - heroLastTouch < 7000) return;
  setHero(heroIndex + 1);
}, 4500);

document.addEventListener("pointerover", (e) => {
  heroPaused = !!e.target.closest?.(".collection-art");
});
document.addEventListener("focusin", (e) => {
  heroPaused = !!e.target.closest?.(".collection-art");
});
document.addEventListener("focusout", () => {
  heroPaused = false;
});

/* Drag / swipe the deck */
document.addEventListener("pointerdown", (e) => {
  const stage = e.target.closest?.(".cover-fan");
  if (!stage || (e.pointerType === "mouse" && e.button !== 0)) return;
  fanDrag = { x: e.clientX, stage };
  fanDragMoved = false;
});

function endFanDrag(e) {
  if (!fanDrag) return;
  const dx = e.clientX - fanDrag.x;
  fanDrag.stage.classList.remove("is-dragging");
  if (e.type === "pointerup" && Math.abs(dx) > 40) {
    heroLastTouch = Date.now();
    setHero(heroIndex + (dx < 0 ? 1 : -1));
  }
  fanDrag = null;
  setTimeout(() => {
    fanDragMoved = false;
  }, 60);
}
document.addEventListener("pointerup", endFanDrag);
document.addEventListener("pointercancel", endFanDrag);

/* Pointer-follow effects: 3D tilt on cards (deck + anything marked data-tilt), gentle parallax on the hero */
function resetTilt() {
  if (!tiltCard) return;
  tiltCard.classList.remove("is-tilting");
  ["--rx", "--ry"].forEach((p) => tiltCard.style.removeProperty(p));
  tiltCard = null;
}

function resetSpot() {
  if (!spotHero) return;
  ["--px", "--py"].forEach((p) => spotHero.style.removeProperty(p));
  spotHero = null;
}

document.addEventListener("pointermove", (e) => {
  if (fanDrag && Math.abs(e.clientX - fanDrag.x) > 8) {
    fanDragMoved = true;
    fanDrag.stage.classList.add("is-dragging");
  }
  if (e.pointerType === "touch" || reduceMotion.matches) return;

  const card = !fanDrag ? e.target.closest?.(".fan-card, [data-tilt]") : null;
  if (card !== tiltCard) resetTilt();
  if (card) {
    const max = Number(card.dataset.tilt) || 24;
    const r = card.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    card.classList.add("is-tilting");
    card.style.setProperty("--ry", `${((px - 0.5) * max).toFixed(1)}deg`);
    card.style.setProperty("--rx", `${((0.5 - py) * max).toFixed(1)}deg`);
    tiltCard = card;
  }

  const hero = e.target.closest?.(".collection-hero");
  if (hero !== spotHero) resetSpot();
  if (hero) {
    const r = hero.getBoundingClientRect();
    hero.style.setProperty("--px", (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
    hero.style.setProperty("--py", (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
    spotHero = hero;
  }
});

/* Numbers count up when you land on Home */
function countUp() {
  if (reduceMotion.matches) return;
  app.querySelectorAll(".collection-count span, .stat-value, .taste-row strong").forEach((el) => {
    const end = parseInt(el.textContent, 10);
    if (!Number.isFinite(end) || end <= 0) return;
    const start = performance.now();
    const dur = 750;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      el.textContent = String(Math.round(end * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(tick);
    };
    el.textContent = "0";
    requestAnimationFrame(tick);
    setTimeout(() => {
      el.textContent = String(end); // safety net if the tab was in the background
    }, dur + 150);
  });
}

const THEME_KEY = "playdex-theme";
const themeToggle = document.getElementById("theme-toggle");

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function syncThemeToggle(theme) {
  if (!themeToggle) return;
  const next = theme === "light" ? "dark" : "light";
  themeToggle.setAttribute("aria-label", `Switch to ${next} mode`);
  themeToggle.title = `Switch to ${next} mode`;
}

function setTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(THEME_KEY, next);
  syncThemeToggle(next);
}

if (themeToggle) {
  syncThemeToggle(currentTheme());
  themeToggle.addEventListener("click", () => {
    setTheme(currentTheme() === "dark" ? "light" : "dark");
  });
}

/* The ⋮ menu is anchored to its button, so close it if the page moves underneath it */
window.addEventListener("scroll", () => state.openMenu && closeMenus(), { passive: true });
window.addEventListener("resize", () => state.openMenu && closeMenus());

render();
countUp();
enterPage();
