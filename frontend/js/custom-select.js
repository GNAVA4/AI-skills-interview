/* Custom Accessible Dropdown Component — replaces native <select class="ns-select">
   Eliminates Chromium double-arrow rendering glitches while keeping the underlying
   <select> as the authoritative source of truth for .value, forms, and change events. */
(function () {
  "use strict";

  const CHEV_SVG =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6.25L8 10.25L12 6.25"/></svg>';
  const CHECK_SVG =
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5L6.5 11.5L12.5 4.75"/></svg>';

  const instances = new WeakMap();
  let openInstance = null;

  function isDarkActive() {
    const st = document.getElementById("stage");
    return Boolean((st && st.classList.contains("theme-dark")) || document.body.classList.contains("page-dark"));
  }

  function closeOpenMenu(returnFocus) {
    if (!openInstance) return;
    const inst = openInstance;
    openInstance = null;
    inst.isOpen = false;
    inst.trigger.setAttribute("aria-expanded", "false");
    inst.wrap.classList.remove("is-open");
    if (inst.menu && inst.menu.parentNode) {
      inst.menu.parentNode.removeChild(inst.menu);
    }
    inst.menu = null;
    if (returnFocus && document.contains(inst.trigger)) {
      inst.trigger.focus();
    }
  }

  function getSelectedLabel(selectEl) {
    const idx = selectEl.selectedIndex;
    const opt = (idx >= 0 && selectEl.options[idx]) || selectEl.options[0];
    return opt ? (opt.textContent || "").trim() : "";
  }

  function syncInstance(selectEl) {
    const inst = instances.get(selectEl);
    if (!inst) return;
    inst.labelEl.textContent = getSelectedLabel(selectEl);
    inst.trigger.disabled = Boolean(selectEl.disabled);
    inst.wrap.classList.toggle("is-disabled", Boolean(selectEl.disabled));
    const ariaLbl = selectEl.getAttribute("aria-label");
    if (ariaLbl) inst.trigger.setAttribute("aria-label", ariaLbl);
    if (inst.isOpen) {
      renderMenuItems(inst);
    }
  }

  function positionMenu(inst) {
    if (!inst.menu || !document.contains(inst.trigger)) return;
    const rect = inst.trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const minW = Math.max(rect.width, 160);
    const maxW = Math.min(vw - margin * 2, Math.max(rect.width, 360));
    inst.menu.style.minWidth = `${Math.round(minW)}px`;
    inst.menu.style.maxWidth = `${Math.round(maxW)}px`;

    const menuH = Math.min(inst.menu.scrollHeight || 220, 280);
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUp = spaceBelow < Math.min(menuH + 6, 180) && spaceAbove > spaceBelow;

    let left = rect.left;
    const actualW = Math.min(Math.max(minW, inst.menu.offsetWidth || minW), maxW);
    if (left + actualW > vw - margin) {
      left = Math.max(margin, vw - margin - actualW);
    }
    inst.menu.style.left = `${Math.round(left)}px`;
    if (openUp) {
      inst.menu.style.top = "auto";
      inst.menu.style.bottom = `${Math.round(vh - rect.top + 4)}px`;
      inst.menu.style.maxHeight = `${Math.max(120, Math.min(280, Math.round(spaceAbove - 6)))}px`;
    } else {
      inst.menu.style.bottom = "auto";
      inst.menu.style.top = `${Math.round(rect.bottom + 4)}px`;
      inst.menu.style.maxHeight = `${Math.max(120, Math.min(280, Math.round(spaceBelow - 6)))}px`;
    }
  }

  function renderMenuItems(inst) {
    if (!inst.menu) return;
    const selectEl = inst.select;
    const curVal = selectEl.value;
    inst.menu.innerHTML = "";
    inst.optionButtons = [];

    const appendOption = (opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ns-csel-opt" + (opt.value === curVal ? " is-selected" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", opt.value === curVal ? "true" : "false");
      btn.disabled = Boolean(opt.disabled);
      btn.dataset.val = opt.value;
      const txt = document.createElement("span");
      txt.className = "ns-csel-opt-txt";
      txt.textContent = (opt.textContent || "").trim();
      btn.appendChild(txt);
      if (opt.value === curVal) {
        const chk = document.createElement("span");
        chk.className = "ns-csel-opt-chk";
        chk.innerHTML = CHECK_SVG;
        btn.appendChild(chk);
      }
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (opt.disabled) return;
        const changed = selectEl.value !== opt.value;
        selectEl.value = opt.value;
        syncInstance(selectEl);
        closeOpenMenu(true);
        if (changed) {
          selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
      inst.menu.appendChild(btn);
      if (!opt.disabled) inst.optionButtons.push(btn);
    };

    Array.from(selectEl.children).forEach((child) => {
      if (child.tagName === "OPTGROUP") {
        const grp = document.createElement("div");
        grp.className = "ns-csel-group";
        grp.textContent = child.label || "";
        inst.menu.appendChild(grp);
        Array.from(child.children).forEach((opt) => {
          if (opt.tagName === "OPTION") appendOption(opt);
        });
      } else if (child.tagName === "OPTION") {
        appendOption(child);
      }
    });

    positionMenu(inst);
    const selBtn = inst.optionButtons.find((b) => b.classList.contains("is-selected"));
    if (selBtn && selBtn.scrollIntoView) {
      try { selBtn.scrollIntoView({ block: "nearest" }); } catch (_) {}
    }
  }

  function openMenu(inst) {
    if (inst.select.disabled) return;
    if (openInstance && openInstance !== inst) closeOpenMenu(false);
    if (inst.isOpen) {
      closeOpenMenu(true);
      return;
    }
    const menu = document.createElement("div");
    menu.className = "ns-csel-menu" + (isDarkActive() ? " theme-dark" : "");
    menu.setAttribute("role", "listbox");
    document.body.appendChild(menu);

    inst.menu = menu;
    inst.isOpen = true;
    openInstance = inst;
    inst.trigger.setAttribute("aria-expanded", "true");
    inst.wrap.classList.add("is-open");
    renderMenuItems(inst);
    // Re-position after layout paint so measured offsetWidth is exact
    requestAnimationFrame(() => positionMenu(inst));
  }

  function upgradeSelect(selectEl) {
    if (!selectEl || selectEl.tagName !== "SELECT") return;
    if (instances.has(selectEl)) {
      syncInstance(selectEl);
      return;
    }
    if (!selectEl.parentNode) return;

    const wrap = document.createElement("div");
    wrap.className = "ns-csel-wrap";

    // Preserve layout sizing classes/inline dimensions from the original select
    if (selectEl.classList.contains("tr-preset-sel")) wrap.classList.add("tr-preset-sel");
    if (selectEl.style.width) wrap.style.width = selectEl.style.width;
    if (selectEl.style.flex) wrap.style.flex = selectEl.style.flex;
    if (selectEl.style.minWidth) wrap.style.minWidth = selectEl.style.minWidth;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "ns-csel-trigger";
    trigger.setAttribute("role", "combobox");
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    if (selectEl.style.height) trigger.style.height = selectEl.style.height;
    if (selectEl.style.fontSize) trigger.style.fontSize = selectEl.style.fontSize;

    const labelEl = document.createElement("span");
    labelEl.className = "ns-csel-label";
    const chevEl = document.createElement("span");
    chevEl.className = "ns-csel-chev";
    chevEl.innerHTML = CHEV_SVG;
    trigger.appendChild(labelEl);
    trigger.appendChild(chevEl);

    selectEl.parentNode.insertBefore(wrap, selectEl);
    wrap.appendChild(selectEl);
    wrap.appendChild(trigger);

    selectEl.classList.add("ns-csel-native");
    selectEl.setAttribute("tabindex", "-1");
    selectEl.setAttribute("aria-hidden", "true");

    const inst = {
      select: selectEl,
      wrap,
      trigger,
      labelEl,
      menu: null,
      isOpen: false,
      optionButtons: []
    };
    instances.set(selectEl, inst);
    syncInstance(selectEl);

    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenu(inst);
    });

    trigger.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!inst.isOpen) {
          openMenu(inst);
        } else if (inst.optionButtons.length) {
          const curIdx = inst.optionButtons.findIndex((b) => b === document.activeElement || b.classList.contains("is-selected"));
          const nextIdx = e.key === "ArrowDown"
            ? (curIdx + 1) % inst.optionButtons.length
            : (curIdx - 1 + inst.optionButtons.length) % inst.optionButtons.length;
          inst.optionButtons[nextIdx].focus();
        }
      } else if (e.key === "Escape" && inst.isOpen) {
        e.preventDefault();
        closeOpenMenu(true);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openMenu(inst);
      }
    });

    selectEl.addEventListener("change", () => syncInstance(selectEl));

    // Sync whenever options or disabled attribute mutate dynamically
    const mo = new MutationObserver(() => syncInstance(selectEl));
    mo.observe(selectEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "aria-label"] });
  }

  function upgradeAll(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll("select.ns-select").forEach(upgradeSelect);
  }

  // Global dismiss handlers
  document.addEventListener("click", (e) => {
    if (!openInstance) return;
    if (openInstance.wrap.contains(e.target)) return;
    if (openInstance.menu && openInstance.menu.contains(e.target)) return;
    closeOpenMenu(false);
  });

  document.addEventListener("keydown", (e) => {
    if (!openInstance) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeOpenMenu(true);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && openInstance.menu && openInstance.menu.contains(document.activeElement)) {
      e.preventDefault();
      const btns = openInstance.optionButtons;
      if (!btns.length) return;
      const idx = btns.indexOf(document.activeElement);
      const next = e.key === "ArrowDown"
        ? (idx + 1) % btns.length
        : (idx - 1 + btns.length) % btns.length;
      btns[next].focus();
    }
  });

  window.addEventListener("resize", () => {
    if (openInstance) positionMenu(openInstance);
  });
  window.addEventListener("scroll", (e) => {
    if (!openInstance) return;
    if (openInstance.menu && openInstance.menu.contains(e.target)) return;
    closeOpenMenu(false);
  }, true);

  window.addEventListener("hashchange", () => closeOpenMenu(false));

  // Auto-upgrade any dynamically rendered select.ns-select across the SPA
  let pendingScan = false;
  function scheduleScan() {
    if (pendingScan) return;
    pendingScan = true;
    requestAnimationFrame(() => {
      pendingScan = false;
      if (openInstance && !document.contains(openInstance.trigger)) {
        closeOpenMenu(false);
      }
      upgradeAll(document);
    });
  }

  function boot() {
    upgradeAll(document);
    const target = document.getElementById("stage") || document.body;
    if (target) {
      const obs = new MutationObserver((muts) => {
        for (const m of muts) {
          if (m.addedNodes && m.addedNodes.length) {
            scheduleScan();
            break;
          }
        }
      });
      obs.observe(target, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.__CUSTOM_SELECT__ = {
    upgradeAll,
    sync: syncInstance,
    closeAll: () => closeOpenMenu(false)
  };
})();
