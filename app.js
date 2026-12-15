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

  const data = window.JOB_DIGEST_DATA || { lastUpdated: "—", filtersSummary: "", googleSheetUrl: "", jobs: [] };

  let trackerMap = {};
  let customJobs = [];
  try {
    trackerMap = JSON.parse(localStorage.getItem(TRACKER_KEY) || "{}");
    customJobs = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]");
  } catch (e) {
    trackerMap = {};
    customJobs = [];
  }

  // Seed default statuses from jobs-data.js (e.g. Motorola already submitted in Sheet) if not yet overridden
  data.jobs.forEach((j) => {
    const key = String(j.id);
    if (!trackerMap[key] && j.defaultStatus) {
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
  const filtersSummaryEl = document.getElementById("filtersSummary");
  const openSheetBtn = document.getElementById("openSheetBtn");
  const searchInput = document.getElementById("searchInput");
  const websiteSelect = document.getElementById("websiteSelect");
  const dateSelect = document.getElementById("dateSelect");
  const sortSelect = document.getElementById("sortSelect");
  const groupSelect = document.getElementById("groupSelect");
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
  const statRejected = document.getElementById("statRejected");

  // Init Header
  lastUpdatedEl.textContent = `Updated: ${data.lastUpdated}`;
  filtersSummaryEl.textContent = data.filtersSummary;
  if (data.googleSheetUrl) {
    openSheetBtn.href = data.googleSheetUrl;
  } else {
    openSheetBtn.classList.add("hidden");
  }

  // Init Theme
  const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);
  themeToggle.textContent = savedTheme === "dark" ? "☀️ Light" : "🌙 Dark";
  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
    themeToggle.textContent = next === "dark" ? "☀️ Light" : "🌙 Dark";
  });

  // Populate Website & Date Dropdowns
  const uniqueWebsites = [...new Set(data.jobs.map((j) => j.source))].sort();
  uniqueWebsites.forEach((w) => {
    const opt = document.createElement("option");
    opt.value = w;
    opt.textContent = w;
    websiteSelect.appendChild(opt);
  });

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
    const m = d.getMonth() + 1;
    const day = d.getDate();
    return `${m}/${day}/${d.getFullYear()}`;
  }

  function saveState() {
    localStorage.setItem(TRACKER_KEY, JSON.stringify(trackerMap));
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(customJobs));
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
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
    const items = getAllTrackerItems();
    return items
      .map((job) => {
        const rec = getTrackRecord(job);
        return { job, rec };
      })
      .filter(({ rec }) => {
        if (!activeOnly) return true;
        return rec.status !== "Not Applied" && rec.status !== "Skipped";
      });
  }

  function copyForGoogleSheets() {
    const rows = buildExportRows(true);
    if (!rows.length) {
      showToast("No active tracked applications yet (mark a job Saved or Submitted first).");
      return;
    }
    // Exact 8 columns matching 'Tracking Template' in JOB APPLICATION SYAFIQ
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
      showToast("No active tracked applications yet to export.");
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
    const csvEscape = (v) => `"${String(v || "").replace(/"/g, '""')}"`;
    const lines = [
      header.map(csvEscape).join(","),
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
          .map(csvEscape)
          .join(",")
      )
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `syafiq-job-tracker-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} rows to CSV.`);
  }

  document.getElementById("copyTsvBtn").addEventListener("click", copyForGoogleSheets);
  document.getElementById("trackerCopyTsvBtn").addEventListener("click", copyForGoogleSheets);
  document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
  document.getElementById("trackerExportCsvBtn").addEventListener("click", exportCsv);

  // Tabs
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

  // Add Custom Job Form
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
    const newJob = {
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
    };
    customJobs.unshift(newJob);
    trackerMap[id] = {
      status: "Submitted - Pending Response",
      dateSubmitted: todayStr(),
      rejectionReason: "N/A",
      notes: source
    };
    saveState();
    addCustomForm.reset();
    addCustomForm.classList.add("hidden");
    showToast(`Added "${role}" at ${company} to Progress Tracker.`);
    renderAll();
  });

  // Filter Listeners
  document.querySelectorAll("[data-filter-tier]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-filter-tier]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.tier = btn.dataset.filterTier;
      renderDiscovery();
    });
  });

  document.querySelectorAll("[data-filter-track]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-filter-track]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.track = btn.dataset.filterTrack;
      renderDiscovery();
    });
  });

  document.querySelectorAll("[data-filter-status]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-filter-status]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.status = btn.dataset.filterStatus;
      renderDiscovery();
    });
  });

  searchInput.addEventListener("input", (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderDiscovery();
  });
  websiteSelect.addEventListener("change", (e) => {
    state.website = e.target.value;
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
    const all = getAllTrackerItems();
    let matchCount = 0;
    let aboveCount = 0;
    let saved = 0;
    let submitted = 0;
    let shortlisted = 0;
    let rejected = 0;

    data.jobs.forEach((j) => {
      if (j.requirementTier === "above") aboveCount++;
      else matchCount++;
    });

    all.forEach((j) => {
      const s = getTrackRecord(j).status;
      if (s === "Saved / To Apply") saved++;
      else if (s === "Submitted - Pending Response") submitted++;
      else if (s === "Shortlisted" || s === "Interview Scheduled" || s === "Offer Received") shortlisted++;
      else if (s === "Rejected") rejected++;
    });

    statTotal.textContent = data.jobs.length;
    statMatch.textContent = matchCount;
    statAbove.textContent = aboveCount;
    statSaved.textContent = saved;
    statSubmitted.textContent = submitted;
    statShortlisted.textContent = shortlisted;
    statRejected.textContent = rejected;
  }

  function buildJobCard(job) {
    const rec = getTrackRecord(job);
    const trackClass =
      job.track === "IT / Dev" ? "badge-it" : job.track === "STEM Educator" ? "badge-edu" : "badge-hybrid";
    const isAbove = job.requirementTier === "above";

    const card = document.createElement("article");
    card.className = `job-card ${isAbove ? "tier-above" : ""} ${statusCssClass(rec.status)}`;

    const statusOptionsHtml = STATUS_OPTIONS.map(
      (opt) => `<option value="${escapeHtml(opt)}" ${rec.status === opt ? "selected" : ""}>${escapeHtml(opt)}</option>`
    ).join("");

    card.innerHTML = `
      <div class="card-header">
        <div class="badges">
          <span class="badge badge-id">#${job.id} · ${escapeHtml(job.dateFound)}</span>
          <span class="badge badge-source">🌐 ${escapeHtml(job.source)}</span>
          <span class="badge ${trackClass}">${escapeHtml(job.subtrack || job.track)}</span>
          ${isAbove ? `<span class="badge badge-above">⚡ Above Req</span>` : ""}
        </div>
        <span class="match-badge">${job.matchScore}%</span>
      </div>

      <div>
        <h2 class="job-title">${escapeHtml(job.role)}</h2>
        <div class="company-name">${escapeHtml(job.company)}</div>
      </div>

      <div class="meta-list">
        <div class="meta-item">📍 <strong>${escapeHtml(job.location)}</strong> (${escapeHtml(job.workMode)})</div>
        <div class="meta-item">💰 <span class="${job.salaryUndisclosed ? "salary-undisclosed" : "salary-highlight"}">${escapeHtml(job.salaryDisplay)}</span></div>
        <div class="meta-item">🎯 ${escapeHtml(job.requirementNote || job.noticeFit)}</div>
      </div>

      <div class="section-block">
        <div class="section-label">Why It Fits</div>
        <ul class="fit-list">
          ${(job.whyFits || []).map((f) => `<li>${escapeHtml(f)}</li>`).join("")}
        </ul>
      </div>

      <div class="gaps-box ${isAbove ? "above-box" : ""}">
        <strong>${isAbove ? "Why Above Requirement:" : "Watch-outs / Gaps:"}</strong> ${escapeHtml(job.gaps)}
      </div>

      <div class="card-actions">
        <div class="primary-actions">
          <a class="btn btn-primary" href="${escapeHtml(job.applyUrl)}" target="_blank" rel="noopener noreferrer">Open Posting ↗</a>
          <a class="btn" href="${escapeHtml(job.searchUrl)}" target="_blank" rel="noopener noreferrer">Board Search</a>
          <button class="btn" data-copy-prompt title="Copy cover letter prompt">✉️</button>
        </div>
        <div class="tracker-inline">
          <select class="status-select" aria-label="Application Status">${statusOptionsHtml}</select>
          <button class="btn btn-green" data-quick-submit title="Mark Submitted today">✓ Applied</button>
        </div>
      </div>
    `;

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
      btn.innerHTML = `<span>${t.key === "All" ? "🌐 " : ""}${escapeHtml(t.label)}</span><span class="website-tab-count">${t.count}</span>`;
      btn.addEventListener("click", () => {
        state.website = t.key;
        websiteSelect.value = t.key;
        renderDiscovery();
      });
      websiteTabsBar.appendChild(btn);
    });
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
      jobsContainer.innerHTML = `<div class="empty-state">No jobs match your filters. Try resetting Search or Progress to <strong>All</strong>.</div>`;
      return;
    }

    if (state.groupBy === "flat") {
      const grid = document.createElement("div");
      grid.className = "jobs-grid";
      list.forEach((j) => grid.appendChild(buildJobCard(j)));
      jobsContainer.appendChild(grid);
      return;
    }

    // Group by Website or Requirement Tier
    const groups = new Map();
    list.forEach((job) => {
      const key =
        state.groupBy === "website"
          ? job.source || "Other"
          : job.requirementTier === "above"
            ? "⚡ Above Requirements / Stretch Roles"
            : "✅ Fits Fresh Grad / Junior (0–2 yrs)";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(job);
    });

    const sortedGroupEntries = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);

    sortedGroupEntries.forEach(([groupName, items]) => {
      const section = document.createElement("section");
      section.className = "website-group";

      const header = document.createElement("div");
      header.className = "website-group-header";
      header.innerHTML = `
        <div class="website-group-title">▾ ${state.groupBy === "website" ? "🌐 " : ""}${escapeHtml(groupName)}</div>
        <span class="group-count">${items.length} role${items.length === 1 ? "" : "s"}</span>
      `;
      header.addEventListener("click", () => {
        section.classList.toggle("collapsed");
        const titleEl = header.querySelector(".website-group-title");
        titleEl.textContent = `${section.classList.contains("collapsed") ? "▸" : "▾"} ${state.groupBy === "website" ? "🌐 " : ""}${groupName}`;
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
            No applications in this filter yet. Mark any role as <strong>Saved</strong> or <strong>Submitted</strong> in Job Discovery, or click <strong>➕ Add Custom Job</strong>.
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
        ? `<a href="${escapeHtml(job.applyUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--primary); font-weight: 600;">${escapeHtml(job.source || "Open Link")} ↗</a>`
        : "—";

      tr.innerHTML = `
        <td><strong>${escapeHtml(job.company)}</strong></td>
        <td><select class="cell-select" data-field="status">${statusOpts}</select></td>
        <td>${escapeHtml(job.role)}${job.requirementTier === "above" ? ' <span class="badge badge-above">Above Req</span>' : ""}</td>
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
