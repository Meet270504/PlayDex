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
  if (options.detailsTab) state.detailsTab = options.detailsTab;
  else if (page === "details") state.detailsTab = "about";
  closeModal();
  closeMenus();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function addToLibrary(gameId, status = "Plan to Play") {
  const maxAdded = Math.max(0, ...Object.values(state.library).map((m) => m.addedAt));
  state.library[gameId] = { status, addedAt: maxAdded + 1 };
  showToast(`Added ${gameById(gameId).title} to Library`);
  render();
}

function updateStatus(gameId, status) {
  if (!state.library[gameId]) {
    addToLibrary(gameId, status);
    return;
  }
  state.library[gameId].status = status;
  showToast(`${gameById(gameId).title} → ${status}`);
  closeMenus();
  closeModal();
  render();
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
  if (fromLibrary.length) return fromLibrary.slice(0, 3);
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
  return playing.sort((a, b) => (b.lastPlayedAt || b.addedAt || 0) - (a.lastPlayedAt || a.addedAt || 0))[0];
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
                    ({ game }) => `
            <button type="button" class="fav-card" data-open-details="${game.id}">
              <img src="${game.image}" alt="${game.title} cover" />
              <span>${game.title}</span>
            </button>`
                  )
                  .join("")
              : `<div class="empty">No favorites marked yet.</div>`
          }
        </div>
      </section>

      <section class="profile-taste">
        <div class="panel-block">
          <h2>Genres you play</h2>
          <div class="taste-list">
            ${taste.genres
              .map(
                ([name, count]) => `
              <div class="taste-row">
                <span>${name}</span>
                <strong>${count}</strong>
              </div>`
              )
              .join("")}
          </div>
        </div>
        <div class="panel-block">
          <h2>Platforms in your library</h2>
          <div class="taste-list">
            ${taste.platforms
              .map(
                ([name, count]) => `
              <div class="taste-row">
                <span>${name}</span>
                <strong>${count}</strong>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </section>
    </section>
  `;
}

function renderHome() {
  const total = libraryCount("All");
  const featured = favoriteEntries()[0]?.game || gameById("zelda-totk") || CATALOG[0];
  const spotlight = nowPlayingEntry();
  const collage = ["elden-ring", "hades", "spider-man", "hollow-knight", "god-of-war"]
    .map(gameById)
    .filter(Boolean);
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
          <img src="${featured.hero || featured.image}" alt="" />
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
            <div class="cover-fan">
              ${collage
                .map(
                  (game, i) => `
                <button type="button" class="fan-card fan-${i}" data-open-details="${game.id}" aria-label="Open ${game.title}">
                  <img src="${game.image}" alt="" />
                </button>`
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

function renderLibrary() {
  const filters = ["All", ...STATUSES];
  let entries = libraryEntries();

  if (state.libraryFilter !== "All") {
    entries = entries.filter((e) => e.status === state.libraryFilter);
  }
  if (state.libraryQuery.trim()) {
    const q = state.libraryQuery.trim().toLowerCase();
    entries = entries.filter((e) => e.game.title.toLowerCase().includes(q));
  }
  if (state.librarySort === "title") {
    entries.sort((a, b) => a.game.title.localeCompare(b.game.title));
  } else if (state.librarySort === "rating") {
    entries.sort((a, b) => b.game.rating - a.game.rating);
  } else {
    entries.sort((a, b) => b.addedAt - a.addedAt);
  }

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

        <div class="library-list">
          ${
            entries.length
              ? entries
                  .map(
                    ({ game, status }) => `
            <article class="library-row">
              <button type="button" class="row-cover" data-open-details="${game.id}">
                <img src="${game.image}" alt="${game.title} cover" />
              </button>
              <div class="row-copy">
                <h3>${game.title}</h3>
                <p>${game.genre} — ${game.platforms.join(", ")}</p>
              </div>
              <span class="status-pill" data-status="${status}">${STATUS_META[status].short}</span>
              ${statusSelect(game.id, status, true)}
              <button type="button" class="kebab" data-open-menu="${game.id}" aria-label="More options for ${game.title}">⋮</button>
            </article>`
                  )
                  .join("")
              : `<div class="empty">No games here yet. Discover something new and add it to your library.</div>`
          }
        </div>
      </div>
    </section>
  `;
}

function renderDiscover() {
  const genres = ["All", "Action", "Adventure", "RPG", "Sports", "Racing", "Simulation"];
  const platforms = ["All", "PC", "PlayStation", "Xbox", "Switch"];
  const years = ["All", "2023", "2022", "2021", "2020", "2018", "2017", "2016", "2015", "2011"];

  let games = [...CATALOG];
  const q = state.discoverQuery.trim().toLowerCase();
  if (q) games = games.filter((g) => g.title.toLowerCase().includes(q));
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
          <h1>Discover Games</h1>
          <label class="discover-search">
            <span class="sr-only">Search catalog</span>
            <input type="search" placeholder="Search the catalog…" value="${state.discoverQuery.replace(/"/g, "&quot;")}" data-discover-search />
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

        <div class="discover-grid">
          ${
            games.length
              ? games
                  .map(
                    (game) => `
            <article class="discover-card">
              <button type="button" class="discover-cover" data-open-details="${game.id}">
                <img src="${game.image}" alt="${game.title} cover" />
                <span class="rating-chip">${stars(game.rating)} ${game.rating} · ${game.reviews}</span>
              </button>
              <div class="discover-body">
                <h3>${game.title}</h3>
                <p>${game.genre} · ${game.year}</p>
                <button type="button" class="btn btn-secondary btn-block" data-open-details="${game.id}">Details</button>
              </div>
            </article>`
                  )
                  .join("")
              : `<div class="empty" style="grid-column:1/-1">No matches. Try clearing a filter.</div>`
          }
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
          .map((src, i) => `<img src="${src}" alt="${game.title} screenshot ${i + 1}" />`)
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
                  `<button type="button" class="thumb" data-details-tab="screenshots" aria-label="Screenshot ${i + 1}"><img src="${src}" alt="" /></button>`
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
                ? `<div class="status-block"><span>Status</span>${statusSelect(game.id, entry.status)}</div>`
                : `<button type="button" class="btn btn-primary btn-lg" data-add-library="${game.id}">+ Add to Library</button>
                   <div class="status-block"><span>Status</span>${statusSelect(game.id, "")}</div>`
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

  const { gameId, x, y } = state.openMenu;
  const game = gameById(gameId);
  menuRoot.hidden = false;
  menuRoot.innerHTML = `
    <button class="menu-backdrop" data-close-menu aria-label="Close menu"></button>
    <div class="floating-menu" style="top:${y}px;left:${Math.min(x, window.innerWidth - 220)}px">
      <p class="menu-title">${game.title}</p>
      <button type="button" data-open-details="${gameId}">View Details</button>
      <button type="button" data-focus-status="${gameId}">Change Status</button>
      <button type="button" class="danger" data-open-remove="${gameId}">Remove from Library</button>
    </div>
  `;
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

document.getElementById("header-search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  state.headerQuery = headerSearch.value;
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
    render();
    return;
  }
  if (t.matches("[data-discover-genre-select]")) {
    state.discoverGenre = t.value;
    render();
    return;
  }
  if (t.matches("[data-discover-platform]")) {
    state.discoverPlatform = t.value;
    render();
    return;
  }
  if (t.matches("[data-discover-year]")) {
    state.discoverYear = t.value;
    render();
    return;
  }
  if (t.matches("[data-discover-sort]")) {
    state.discoverSort = t.value;
    render();
  }
});

document.addEventListener("input", (event) => {
  const t = event.target;
  if (t.matches("[data-library-search]")) {
    state.libraryQuery = t.value;
    render();
    const input = app.querySelector("[data-library-search]");
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
    return;
  }
  if (t.matches("[data-discover-search]")) {
    state.discoverQuery = t.value;
    render();
    const input = app.querySelector("[data-discover-search]");
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }
});

document.addEventListener("click", (event) => {
  const target = event.target.closest(
    "[data-nav], [data-open-details], [data-library-filter], [data-discover-genre], [data-add-library], [data-open-menu], [data-close-menu], [data-open-remove], [data-confirm-remove], [data-close-modal], [data-details-tab], [data-focus-status]"
  );
  if (!target) {
    if (!event.target.closest(".floating-menu")) closeMenus();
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
    else render();
    return;
  }
  if (target.dataset.discoverGenre) {
    state.discoverGenre = target.dataset.discoverGenre;
    render();
    return;
  }
  if (target.dataset.addLibrary) {
    addToLibrary(target.dataset.addLibrary, "Plan to Play");
    return;
  }
  if (target.dataset.openMenu) {
    const rect = target.getBoundingClientRect();
    state.openMenu = {
      gameId: target.dataset.openMenu,
      x: rect.right - 200,
      y: rect.bottom + 8 + window.scrollY,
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
  if (event.key === "Escape") {
    closeMenus();
    closeModal();
  }
});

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

render();
