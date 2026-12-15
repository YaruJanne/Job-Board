(function () {
  const TRACKER_KEY = "syafiq_job_tracker_v2";
  const CUSTOM_KEY = "syafiq_custom_jobs_v2";
  const THEME_KEY = "syafiq_job_theme_v1";

  const STATUS_OPTIONS = [
    "Not Applied",
    "Saved / To Apply",
    "Submitted - Pending Response",
    "Shortlisted",
    "Interview Scheduled",
    "Offer Received",
    "Rejected",
    "Withdrawn",
    "Skipped"
  ];

  const REJECTION_OPTIONS = [
    "N/A",
    "No Response / Ghosted",
    "Experience Gap",
    "Skill Stack Mismatch",
    "Salary Mismatch",
    "Position Filled",
    "Location / Commute",
    "Other"
  ];

  const data = window.JOB_DIGEST_DATA || { lastUpdated: "—", jobs: [] };

  let trackerMap = {};
  let customJobs = [];
  try {
    trackerMap = JSON.parse(localStorage.getItem(TRACKER_KEY) || "{}");
    customJobs = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]");
  } catch (e) {
    trackerMap = {};
    customJobs = [];
  }

  data.jobs.forEach((j) => {
    const key = String(j.id);
    if (j.defaultStatus && (!trackerMap[key] || trackerMap[key].status === "Not Applied")) {
      trackerMap[key] = {
        status: j.defaultStatus,
        dateSubmitted: j.defaultDateSubmitted || "",
        rejectionReason: "N/A",
        notes: j.defaultNotes || j.source
      };
    }
  });

  const state = {
    tab: "discovery",
    search: "",
    website: "All",
    date: "All",
    sort: "match",
    groupBy: "flat",
    tier: "All",
    track: "All",
    status: "All",
    trackerFilter: "ActiveOnly"
  };

  // Elements
  const jobsContainer = document.getElementById("jobsContainer");
  const websiteTabsBar = document.getElementById("websiteTabsBar");
  const discoveryView = document.getElementById("discoveryView");
  const trackerView = document.getElementById("trackerView");
  const trackerTableBody = document.getElementById("trackerTableBody");
  const lastUpdatedEl = document.getElementById("lastUpdated");

  const searchInput = document.getElementById("searchInput");
  const tierSelect = document.getElementById("tierSelect");
  const trackSelect = document.getElementById("trackSelect");
  const sortSelect = document.getElementById("sortSelect");
  const statusSelect = document.getElementById("statusSelect");
  const dateSelect = document.getElementById("dateSelect");
  const groupSelect = document.getElementById("groupSelect");
  const moreFiltersBtn = document.getElementById("moreFiltersBtn");
  const moreFiltersPanel = document.getElementById("moreFiltersPanel");
  const resetFiltersBtn = document.getElementById("resetFiltersBtn");

  const trackerStatusFilter = document.getElementById("trackerStatusFilter");
  const themeToggle = document.getElementById("themeToggle");
  const toastEl = document.getElementById("toast");
  const addCustomForm = document.getElementById("addCustomForm");
  const toggleAddFormBtn = document.getElementById("toggleAddFormBtn");

  const statTotal = document.getElementById("statTotal");
  const statMatch = document.getElementById("statMatch");
  const statAbove = document.getElementById("statAbove");
  const statSaved = document.getElementById("statSaved");
  const statSubmitted = document.getElementById("statSubmitted");
  const statShortlisted = document.getElementById("statShortlisted");

  lastUpdatedEl.textContent = `Updated ${data.lastUpdated} · Malaysia RM 2,800+`;

  // Theme
  const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);
  themeToggle.textContent = savedTheme === "dark" ? "☀️" : "🌙";
  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
    themeToggle.textContent = next === "dark" ? "☀️" : "🌙";
  });

  // Populate dates & websites
  const uniqueWebsites = [...new Set(data.jobs.map((j) => j.source))].sort();
  const uniqueDates = [...new Set(data.jobs.map((j) => j.dateFound))].sort().reverse();
  uniqueDates.forEach((d) => {
    const opt = document.createElement("option");
    opt.value = d;
    opt.textContent = d;
    dateSelect.appendChild(opt);
  });

  trackerStatusFilter.value = state.trackerFilter;

  function todayStr() {
    const d = new Date();
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  }

  function saveState() {
    localStorage.setItem(TRACKER_KEY, JSON.stringify(trackerMap));
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(customJobs));
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2500);
  }

  function getTrackRecord(job) {
    const key = String(job.id);
    if (!trackerMap[key]) {
      return {
        status: "Not Applied",
        dateSubmitted: "",
        rejectionReason: "N/A",
        notes: job.source || ""
      };
    }
    return trackerMap[key];
  }

  function updateTrackRecord(job, patch) {
    const key = String(job.id);
    const current = getTrackRecord(job);
    const next = { ...current, ...patch };
    if (
      patch.status &&
      ["Submitted - Pending Response", "Shortlisted", "Interview Scheduled", "Offer Received"].includes(patch.status) &&
      !next.dateSubmitted
    ) {
      next.dateSubmitted = todayStr();
    }
    trackerMap[key] = next;
    saveState();
    renderAll();
  }

  function statusCssClass(status) {
    if (status === "Saved / To Apply") return "status-saved";
    if (status === "Submitted - Pending Response") return "status-submitted";
    if (status === "Shortlisted") return "status-shortlisted";
    if (status === "Interview Scheduled") return "status-interview";
    if (status === "Offer Received") return "status-offer";
    if (status === "Rejected" || status === "Withdrawn") return "status-rejected";
    if (status === "Skipped") return "status-skipped";
    return "";
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    showToast(successMsg);
  }

  function getAllTrackerItems() {
    return [...data.jobs, ...customJobs];
  }

  function buildExportRows(activeOnly) {
    return getAllTrackerItems()
      .map((job) => ({ job, rec: getTrackRecord(job) }))
      .filter(({ rec }) => (!activeOnly ? true : rec.status !== "Not Applied" && rec.status !== "Skipped"));
  }

  function copyForGoogleSheets() {
    const rows = buildExportRows(true);
    if (!rows.length) {
      showToast("No active tracked rows yet—mark a job Saved or Submitted first.");
      return;
    }
    const tsv = rows
      .map(({ job, rec }) =>
        [
          job.company,
          rec.status,
          job.role,
          job.salaryDisplay,
          rec.dateSubmitted || "",
          job.applyUrl || job.searchUrl || "",
          rec.rejectionReason || "N/A",
          rec.notes || job.source || ""
        ]
          .map((v) => String(v).replace(/\t|\r|\n/g, " "))
          .join("\t")
      )
      .join("\n");
    copyText(tsv, `Copied ${rows.length} rows! Paste (Ctrl+V) into your Google Sheet.`);
  }

  function exportCsv() {
    const rows = buildExportRows(true);
    if (!rows.length) {
      showToast("No active tracked rows yet to export.");
      return;
    }
    const header = [
      "Company Name",
      "Application Status",
      "Role",
      "Salary",
      "Date Submitted",
      "Link to Job Req",
      "Rejection Reason",
      "Notes"
    ];
    const esc = (v) => `"${String(v || "").replace(/"/g, '""')}"`;
    const lines = [
      header.map(esc).join(","),
      ...rows.map(({ job, rec }) =>
        [
          job.company,
          rec.status,
          job.role,
          job.salaryDisplay,
          rec.dateSubmitted || "",
          job.applyUrl || job.searchUrl || "",
          rec.rejectionReason || "N/A",
          rec.notes || job.source || ""
        ]
          .map(esc)
          .join(",")
      )
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `job-tracker-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} rows to CSV.`);
  }

  document.getElementById("trackerCopyTsvBtn").addEventListener("click", copyForGoogleSheets);
  document.getElementById("trackerExportCsvBtn").addEventListener("click", exportCsv);

  // View Switcher
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-tab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.tab = btn.dataset.tab;
      discoveryView.classList.toggle("hidden", state.tab !== "discovery");
      trackerView.classList.toggle("hidden", state.tab !== "tracker");
      renderAll();
    });
  });

  // More Filters Drawer
  moreFiltersBtn.addEventListener("click", () => {
    const isHidden = moreFiltersPanel.classList.toggle("hidden");
    moreFiltersBtn.textContent = isHidden ? "Filters ▾" : "Filters ▴";
  });

  resetFiltersBtn.addEventListener("click", () => {
    state.search = "";
    state.website = "All";
    state.tier = "All";
    state.track = "All";
    state.status = "All";
    state.date = "All";
    state.sort = "match";
    state.groupBy = "flat";

    searchInput.value = "";
    tierSelect.value = "All";
    trackSelect.value = "All";
    statusSelect.value = "All";
    dateSelect.value = "All";
    sortSelect.value = "match";
    groupSelect.value = "flat";
    renderDiscovery();
  });

  // Add Custom Job
  toggleAddFormBtn.addEventListener("click", () => {
    addCustomForm.classList.toggle("hidden");
  });

  addCustomForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const company = document.getElementById("newCompany").value.trim();
    const role = document.getElementById("newRole").value.trim();
    const salaryDisplay = document.getElementById("newSalary").value.trim() || "Undisclosed";
    const applyUrl = document.getElementById("newLink").value.trim();
    const source = document.getElementById("newSource").value.trim() || "Manual";
    if (!company || !role) return;

    const id = `custom-${Date.now()}`;
    customJobs.unshift({
      id,
      dateFound: new Date().toISOString().slice(0, 10),
      role,
      company,
      salaryDisplay,
      source,
      applyUrl,
      searchUrl: applyUrl,
      requirementTier: "match",
      track: "IT / Dev"
    });
    trackerMap[id] = {
      status: "Submitted - Pending Response",
      dateSubmitted: todayStr(),
      rejectionReason: "N/A",
      notes: source
    };
    saveState();
    addCustomForm.reset();
    addCustomForm.classList.add("hidden");
    showToast(`Added "${role}" at ${company}.`);
    renderAll();
  });

  // Control Listeners
  searchInput.addEventListener("input", (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderDiscovery();
  });
  tierSelect.addEventListener("change", (e) => {
    state.tier = e.target.value;
    renderDiscovery();
  });
  trackSelect.addEventListener("change", (e) => {
    state.track = e.target.value;
    renderDiscovery();
  });
  statusSelect.addEventListener("change", (e) => {
    state.status = e.target.value;
    renderDiscovery();
  });
  dateSelect.addEventListener("change", (e) => {
    state.date = e.target.value;
    renderDiscovery();
  });
  sortSelect.addEventListener("change", (e) => {
    state.sort = e.target.value;
    renderDiscovery();
  });
  groupSelect.addEventListener("change", (e) => {
    state.groupBy = e.target.value;
    renderDiscovery();
  });
  trackerStatusFilter.addEventListener("change", (e) => {
    state.trackerFilter = e.target.value;
    renderTracker();
  });

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function updateStats() {
    let matchCount = 0;
    let aboveCount = 0;
    let saved = 0;
    let submitted = 0;
    let shortlisted = 0;

    data.jobs.forEach((j) => {
      if (j.requirementTier === "above") aboveCount++;
      else matchCount++;
    });

    getAllTrackerItems().forEach((j) => {
      const s = getTrackRecord(j).status;
      if (s === "Saved / To Apply") saved++;
      else if (s === "Submitted - Pending Response") submitted++;
      else if (s === "Shortlisted" || s === "Interview Scheduled" || s === "Offer Received") shortlisted++;
    });

    statTotal.textContent = data.jobs.length;
    statMatch.textContent = matchCount;
    statAbove.textContent = aboveCount;
    statSaved.textContent = saved;
    statSubmitted.textContent = submitted;
    statShortlisted.textContent = shortlisted;
  }

  function filterWithoutWebsite(job) {
    const rec = getTrackRecord(job);
    if (state.tier !== "All" && job.requirementTier !== state.tier) return false;
    if (state.date !== "All" && job.dateFound !== state.date) return false;
    if (state.status !== "All" && rec.status !== state.status) return false;
    if (state.track !== "All") {
      if (state.track === "IT / Dev" && job.track !== "IT / Dev" && job.track !== "Hybrid Track") return false;
      if (state.track === "STEM Educator" && job.track !== "STEM Educator" && job.track !== "Hybrid Track") return false;
      if (state.track === "Hybrid Track" && job.track !== "Hybrid Track") return false;
    }
    if (state.search) {
      const hay = `${job.role} ${job.company} ${job.location} ${job.source} ${job.subtrack} ${job.requirementNote} ${(job.whyFits || []).join(" ")} ${job.gaps}`.toLowerCase();
      if (!hay.includes(state.search)) return false;
    }
    return true;
  }

  function renderWebsiteTabs(baseList) {
    const counts = new Map();
    uniqueWebsites.forEach((w) => counts.set(w, 0));
    baseList.forEach((j) => counts.set(j.source, (counts.get(j.source) || 0) + 1));

    const tabs = [
      { key: "All", label: "All Websites", count: baseList.length },
      ...[...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([w, c]) => ({ key: w, label: w, count: c }))
    ];

    websiteTabsBar.innerHTML = "";
    tabs.forEach((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "tab";
      btn.className = `website-tab ${state.website === t.key ? "active" : ""}`;
      btn.innerHTML = `<span>${escapeHtml(t.label)}</span><span class="website-tab-count">${t.count}</span>`;
      btn.addEventListener("click", () => {
        state.website = t.key;
        renderDiscovery();
      });
      websiteTabsBar.appendChild(btn);
    });
  }

  function buildJobCard(job) {
    const rec = getTrackRecord(job);
    const isAbove = job.requirementTier === "above";

    const card = document.createElement("article");
    card.className = `job-card ${isAbove ? "tier-above" : ""} ${statusCssClass(rec.status)}`;

    const statusOptionsHtml = STATUS_OPTIONS.map(
      (opt) => `<option value="${escapeHtml(opt)}" ${rec.status === opt ? "selected" : ""}>${escapeHtml(opt)}</option>`
    ).join("");

    const firstFit = (job.whyFits && job.whyFits[0]) || "";

    card.innerHTML = `
      <div class="card-top">
        <div class="card-tags">
          <span class="tag">${escapeHtml(job.source)}</span>
          <span class="tag">${escapeHtml(job.subtrack || job.track)}</span>
          ${isAbove ? `<span class="tag tag-stretch">Above Req</span>` : ""}
        </div>
        <span class="match-score">${job.matchScore}%</span>
      </div>

      <div class="card-heading">
        <h2 class="job-title">${escapeHtml(job.role)}</h2>
        <div class="company-name">${escapeHtml(job.company)} · #${job.id}</div>
      </div>

      <div class="card-meta">
        <div class="meta-salary ${job.salaryUndisclosed ? "undisclosed" : ""}">${escapeHtml(job.salaryDisplay)}</div>
        <div class="meta-loc">${escapeHtml(job.location)} · ${escapeHtml(job.workMode)}</div>
      </div>

      <p class="card-summary">${escapeHtml(firstFit)}</p>

      <button type="button" class="details-toggle">Show fit &amp; watch-outs ▾</button>

      <div class="card-details hidden">
        ${
          job.whyFits && job.whyFits.length > 1
            ? `<ul class="fit-list">${job.whyFits.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>`
            : ""
        }
        <div class="gaps-note ${isAbove ? "stretch-note" : ""}">
          <strong>${isAbove ? "Above Requirement:" : "Watch-outs:"}</strong> ${escapeHtml(job.gaps)}
        </div>
        <div style="color: var(--text-muted); font-size: 0.78rem;">
          Notice: ${escapeHtml(job.noticeFit)} · Found: ${escapeHtml(job.dateFound)}
        </div>
      </div>

      <div class="card-footer">
        <div class="footer-row">
          <a class="btn btn-primary" href="${escapeHtml(job.applyUrl)}" target="_blank" rel="noopener noreferrer">Open Posting ↗</a>
          <a class="btn btn-icon" href="${escapeHtml(job.searchUrl)}" target="_blank" rel="noopener noreferrer" title="Search on ${escapeHtml(job.source)}">🔎</a>
          <button class="btn btn-icon" data-copy-prompt type="button" title="Copy cover letter prompt">✉️</button>
        </div>
        <div class="footer-row">
          <select class="status-select" aria-label="Application Status">${statusOptionsHtml}</select>
          <button class="btn btn-soft-positive" data-quick-submit type="button" title="Mark Submitted today">✓ Applied</button>
        </div>
      </div>
    `;

    const detailsToggle = card.querySelector(".details-toggle");
    const detailsBox = card.querySelector(".card-details");
    detailsToggle.addEventListener("click", () => {
      const hidden = detailsBox.classList.toggle("hidden");
      detailsToggle.textContent = hidden ? "Show fit & watch-outs ▾" : "Hide details ▴";
    });

    card.querySelector(".status-select").addEventListener("change", (e) => {
      updateTrackRecord(job, { status: e.target.value });
      showToast(`#${job.id} → ${e.target.value}`);
    });

    card.querySelector("[data-quick-submit]").addEventListener("click", () => {
      updateTrackRecord(job, { status: "Submitted - Pending Response", dateSubmitted: todayStr() });
      showToast(`Marked #${job.id} Submitted (${todayStr()})`);
    });

    card.querySelector("[data-copy-prompt]").addEventListener("click", () => {
      const prompt = `Draft cover letter for #${job.id} (${job.role} at ${job.company})`;
      copyText(prompt, `Copied: "${prompt}"`);
    });

    return card;
  }

  function renderDiscovery() {
    const baseList = data.jobs.filter(filterWithoutWebsite);
    renderWebsiteTabs(baseList);

    let list = baseList.filter((job) => state.website === "All" || job.source === state.website);

    list.sort((a, b) => {
      if (state.sort === "match") return b.matchScore - a.matchScore;
      if (state.sort === "salary") return (b.salaryMax || 0) - (a.salaryMax || 0);
      if (state.sort === "newest") return b.dateFound.localeCompare(a.dateFound) || b.id - a.id;
      return 0;
    });

    jobsContainer.innerHTML = "";

    if (!list.length) {
      jobsContainer.innerHTML = `<div class="empty-state">No jobs match your current filters. Try clicking <strong>All Websites</strong> or resetting Filters.</div>`;
      return;
    }

    if (state.groupBy === "flat") {
      const grid = document.createElement("div");
      grid.className = "jobs-grid";
      list.forEach((j) => grid.appendChild(buildJobCard(j)));
      jobsContainer.appendChild(grid);
      return;
    }

    const groups = new Map();
    list.forEach((job) => {
      const key =
        state.groupBy === "website"
          ? job.source || "Other"
          : job.requirementTier === "above"
            ? "Above Requirements / Stretch Roles"
            : "Fits Fresh Grad / Junior (0–2 yrs)";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(job);
    });

    [...groups.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .forEach(([groupName, items]) => {
        const section = document.createElement("section");
        section.className = "group-section";

        const header = document.createElement("div");
        header.className = "group-header";
        header.innerHTML = `
          <div class="group-title">▾ ${escapeHtml(groupName)}</div>
          <span class="group-count">${items.length}</span>
        `;
        header.addEventListener("click", () => {
          section.classList.toggle("collapsed");
          header.querySelector(".group-title").textContent = `${section.classList.contains("collapsed") ? "▸" : "▾"} ${groupName}`;
        });

        const grid = document.createElement("div");
        grid.className = "jobs-grid";
        items.forEach((j) => grid.appendChild(buildJobCard(j)));

        section.appendChild(header);
        section.appendChild(grid);
        jobsContainer.appendChild(section);
      });
  }

  function renderTracker() {
    const items = getAllTrackerItems().filter((job) => {
      const rec = getTrackRecord(job);
      if (state.trackerFilter === "All") return true;
      if (state.trackerFilter === "ActiveOnly") return rec.status !== "Not Applied" && rec.status !== "Skipped";
      return rec.status === state.trackerFilter;
    });

    trackerTableBody.innerHTML = "";

    if (!items.length) {
      trackerTableBody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align:center; padding: 32px; color: var(--text-muted);">
            No active applications yet. Mark any role <strong>Saved</strong> or <strong>✓ Applied</strong> on the Job Board, or click <strong>+ Add Job</strong>.
          </td>
        </tr>
      `;
      return;
    }

    items.forEach((job) => {
      const rec = getTrackRecord(job);
      const tr = document.createElement("tr");

      const statusOpts = STATUS_OPTIONS.map(
        (opt) => `<option value="${escapeHtml(opt)}" ${rec.status === opt ? "selected" : ""}>${escapeHtml(opt)}</option>`
      ).join("");

      const rejOpts = REJECTION_OPTIONS.map(
        (opt) => `<option value="${escapeHtml(opt)}" ${(rec.rejectionReason || "N/A") === opt ? "selected" : ""}>${escapeHtml(opt)}</option>`
      ).join("");

      const linkHtml = job.applyUrl
        ? `<a href="${escapeHtml(job.applyUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--accent); font-weight: 600;">${escapeHtml(job.source || "Open")} ↗</a>`
        : "—";

      tr.innerHTML = `
        <td><strong>${escapeHtml(job.company)}</strong></td>
        <td><select class="cell-select" data-field="status">${statusOpts}</select></td>
        <td>${escapeHtml(job.role)}${job.requirementTier === "above" ? ' <span class="tag tag-stretch">Above Req</span>' : ""}</td>
        <td>${escapeHtml(job.salaryDisplay)}</td>
        <td><input type="text" class="cell-input" data-field="dateSubmitted" value="${escapeHtml(rec.dateSubmitted)}" placeholder="MM/DD/YYYY" /></td>
        <td>${linkHtml}</td>
        <td><select class="cell-select" data-field="rejectionReason">${rejOpts}</select></td>
        <td><input type="text" class="cell-input" data-field="notes" value="${escapeHtml(rec.notes)}" placeholder="Website / notes..." /></td>
      `;

      tr.querySelector('[data-field="status"]').addEventListener("change", (e) => {
        updateTrackRecord(job, { status: e.target.value });
      });
      tr.querySelector('[data-field="dateSubmitted"]').addEventListener("change", (e) => {
        updateTrackRecord(job, { dateSubmitted: e.target.value.trim() });
      });
      tr.querySelector('[data-field="rejectionReason"]').addEventListener("change", (e) => {
        updateTrackRecord(job, { rejectionReason: e.target.value });
      });
      tr.querySelector('[data-field="notes"]').addEventListener("change", (e) => {
        updateTrackRecord(job, { notes: e.target.value });
      });

      trackerTableBody.appendChild(tr);
    });
  }

  function renderAll() {
    updateStats();
    if (state.tab === "discovery") renderDiscovery();
    else renderTracker();
  }

  renderAll();
})();
