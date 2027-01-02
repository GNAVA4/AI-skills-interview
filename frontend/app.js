(function () {
  const DATA = window.__PROTO_DATA__;
  if (!DATA) return;

  const SVG_NS = "http://www.w3.org/2000/svg";

  const viewport = document.getElementById("viewport");
  const stageWrap = document.getElementById("stage-wrap");
  const stage = document.getElementById("stage");
  const screenLayer = document.getElementById("screen-layer");
  const overlayLayer = document.getElementById("overlay-layer");
  const overlaySlot = document.getElementById("overlay-slot");

  const protoBar = document.getElementById("proto-bar");
  const btnBack = document.getElementById("btn-back");
  const btnForward = document.getElementById("btn-forward");
  const btnRestart = document.getElementById("btn-restart");
  const btnScreens = document.getElementById("btn-screens");
  const labelScreen = document.getElementById("label-screen");
  const btnHideBar = document.getElementById("btn-hide-bar");

  const navDrawer = document.getElementById("nav-drawer");
  const navBackdrop = document.getElementById("nav-drawer-backdrop");
  const navClose = document.getElementById("nav-close");
  const navSearch = document.getElementById("nav-search");
  const navBody = document.getElementById("nav-body");

  let currentScreenId = null;
  let currentOverlayId = null;
  let historyStack = [];
  let historyIdx = -1;
  let suppressHashChange = false;

  const AUTH_SCREEN_IDS = new Set(["1:1424", "1:1480", "1:1534", "1:1581"]);
  const ROOT_RESET_AFTER_AUTH = new Set(["1:1671", "65:10256"]);

  // --- Native 100vw x 100vh Responsive Shell Adapter (zero transform:scale!) ---
  function applyResponsiveShell(rootEl, scr) {
    if (!rootEl || scr.modal) return;
    const kids = Array.from(rootEl.children);
    if (kids.length < 2) return;

    const k0w = parseFloat(kids[0].style.width) || 0;
    const k0h = parseFloat(kids[0].style.height) || 0;
    const k1w = parseFloat(kids[1].style.width) || 0;
    const k1h = parseFloat(kids[1].style.height) || 0;

    // Archetype A: DASHBOARD (240px Sidebar + Flex Main Area)
    if (k0w === 240 && k1w === 1200) {
      rootEl.classList.add("shell-dashboard");
      rootEl.style.cssText += ";position:relative;left:0;top:0;width:100%;height:100%;display:flex;flex-direction:row;overflow:hidden;";
      const sidebar = kids[0];
      const mainArea = kids[1];
      sidebar.classList.add("app-sidebar");
      mainArea.classList.add("app-main");

      const backdrop = document.createElement("div");
      backdrop.className = "mobile-sidebar-backdrop";
      backdrop.addEventListener("click", () => rootEl.classList.remove("mobile-nav-open"));
      rootEl.appendChild(backdrop);

      sidebar.addEventListener("click", (e) => {
        if (window.innerWidth <= 900 && e.target.closest(".is-clickable")) {
          rootEl.classList.remove("mobile-nav-open");
        }
      });

      sidebar.style.position = "relative";
      sidebar.style.left = "0";
      sidebar.style.top = "0";
      sidebar.style.width = "240px";
      sidebar.style.height = "100%";
      sidebar.style.flexShrink = "0";

      // Pin bottom sidebar items (Тема, Как считается оценка, Аккаунт) to bottom of 100vh!
      Array.from(sidebar.children).forEach((ch) => {
        const t = parseFloat(ch.style.top) || 0;
        const h = parseFloat(ch.style.height) || 0;
        if (t >= 680) {
          ch.style.top = "auto";
          ch.style.bottom = Math.max(8, Math.round(900 - (t + h))) + "px";
        }
      });

      mainArea.style.position = "relative";
      mainArea.style.left = "0";
      mainArea.style.top = "0";
      mainArea.style.flex = "1";
      mainArea.style.minWidth = "0";
      mainArea.style.width = "auto";
      mainArea.style.height = "100%";
      mainArea.style.display = "flex";
      mainArea.style.flexDirection = "column";

      const topBar = mainArea.children[0];
      const sheet = mainArea.children[1];
      if (topBar) {
        topBar.classList.add("app-topbar");
        topBar.style.position = "relative";
        topBar.style.left = "0";
        topBar.style.top = "0";
        topBar.style.width = "100%";
        topBar.style.height = "48px";
        topBar.style.flexShrink = "0";

        const menuBtn = document.createElement("button");
        menuBtn.type = "button";
        menuBtn.className = "mobile-menu-btn";
        menuBtn.setAttribute("aria-label", "Открыть меню");
        menuBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M2.5 4.5H15.5M2.5 9H15.5M2.5 13.5H15.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
        menuBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          rootEl.classList.toggle("mobile-nav-open");
        });
        topBar.appendChild(menuBtn);
      }
      if (sheet) {
        sheet.classList.add("app-sheet");
        sheet.style.position = "relative";
        sheet.style.left = "0";
        sheet.style.top = "0";
        sheet.style.flex = "1";
        sheet.style.width = "calc(100% - 8px)";
        sheet.style.height = "auto";
        sheet.style.margin = "0 8px 8px 0";
        sheet.style.overflowY = "auto";
        sheet.style.overflowX = "auto";

        const content = sheet.firstElementChild;
        if (content) {
          content.style.position = "relative";
          content.style.left = "auto";
          content.style.top = "0";
          content.style.margin = "0 auto";
          // Re-anchor floating difficulty dropdown (e.g. 99:12347) inside centered content!
          if (kids[2]) {
            const fl = kids[2];
            const flX = (parseFloat(fl.style.left) || 0) - 240;
            const flY = (parseFloat(fl.style.top) || 0) - 48;
            fl.style.left = flX + "px";
            fl.style.top = flY + "px";
            fl.style.zIndex = "30";
            content.appendChild(fl);
          }
        }
      }
      return;
    }

    // Archetype B: FULL-SCREEN IDE / WORKSPACE (48px Header + 3-Pane Flex IDE)
    if (k0h === 48 && k1h === 852) {
      rootEl.classList.add("shell-workspace");
      rootEl.style.cssText += ";position:relative;left:0;top:0;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;";
      const topBar = kids[0];
      const fieldsWrap = kids[1];
      topBar.classList.add("ws-topbar");
      fieldsWrap.classList.add("ws-fields-wrap");

      topBar.style.position = "relative";
      topBar.style.left = "0";
      topBar.style.top = "0";
      topBar.style.width = "100%";
      topBar.style.height = "48px";
      topBar.style.flexShrink = "0";

      // Pin right-side header controls (Таймер, Тема, Завершить / Сдать решение) to right edge!
      Array.from(topBar.children).forEach((ch) => {
        const l = parseFloat(ch.style.left) || 0;
        const w = parseFloat(ch.style.width) || 0;
        if (l > 950) {
          ch.classList.add("ws-topbar-right");
          ch.style.left = "auto";
          ch.style.right = Math.max(8, Math.round(1440 - (l + w))) + "px";
        } else if (l < 60 && w <= 60) {
          ch.classList.add("ws-topbar-back");
        } else {
          ch.classList.add("ws-topbar-title");
        }
      });

      fieldsWrap.style.position = "relative";
      fieldsWrap.style.left = "0";
      fieldsWrap.style.top = "0";
      fieldsWrap.style.flex = "1";
      fieldsWrap.style.minHeight = "0";
      fieldsWrap.style.width = "100%";
      fieldsWrap.style.height = "auto";
      fieldsWrap.style.padding = "0 8px 8px 8px";
      fieldsWrap.style.display = "flex";

      const sheet = fieldsWrap.firstElementChild;
      if (sheet) {
        sheet.classList.add("ws-sheet");
        sheet.dataset.mobilePane = "dialog";
        sheet.style.position = "relative";
        sheet.style.left = "0";
        sheet.style.top = "0";
        sheet.style.flex = "1";
        sheet.style.width = "100%";
        sheet.style.height = "100%";
        sheet.style.display = "flex";
        sheet.style.flexDirection = "row";
        sheet.style.overflow = "hidden";

        const panes = Array.from(sheet.children);
        if (panes.length >= 3) {
          const cond = panes[0];
          const dialog = panes[1];
          const right = panes[2];
          cond.classList.add("ws-pane-cond");
          dialog.classList.add("ws-pane-dialog");
          right.classList.add("ws-pane-right");

          const mobileTabs = document.createElement("div");
          mobileTabs.className = "ws-mobile-tabs";
          mobileTabs.innerHTML = `
            <button type="button" class="ws-mobile-tab" data-pane="cond">Условие</button>
            <button type="button" class="ws-mobile-tab active" data-pane="dialog">Диалог</button>
            <button type="button" class="ws-mobile-tab" data-pane="right">Файлы и тесты <span class="ws-mobile-tab-badge"></span></button>
          `;
          mobileTabs.querySelectorAll(".ws-mobile-tab").forEach((btn) => {
            btn.addEventListener("click", (e) => {
              e.stopPropagation();
              const pane = btn.dataset.pane;
              sheet.dataset.mobilePane = pane;
              mobileTabs.querySelectorAll(".ws-mobile-tab").forEach((b) => b.classList.toggle("active", b === btn));
            });
          });
          fieldsWrap.insertBefore(mobileTabs, sheet);

          cond.style.position = "relative";
          cond.style.left = "0";
          cond.style.top = "0";
          cond.style.width = "300px";
          cond.style.height = "100%";
          cond.style.flexShrink = "0";
          cond.style.overflowY = "auto";
          cond.style.overflowX = "hidden";

          dialog.style.position = "relative";
          dialog.style.left = "0";
          dialog.style.top = "0";
          dialog.style.flex = "1";
          dialog.style.minWidth = "380px";
          dialog.style.width = "auto";
          dialog.style.height = "100%";
          dialog.style.display = "flex";
          dialog.style.flexDirection = "column";

          const dKids = Array.from(dialog.children);
          if (dKids[0]) {
            dKids[0].style.position = "relative";
            dKids[0].style.left = "0"; dKids[0].style.top = "0";
            dKids[0].style.width = "100%"; dKids[0].style.height = "48px";
            dKids[0].style.flexShrink = "0";
          }
          if (dKids[1]) {
            dKids[1].style.position = "relative";
            dKids[1].style.left = "0"; dKids[1].style.top = "0";
            dKids[1].style.width = "100%"; dKids[1].style.height = "auto";
            dKids[1].style.flex = "1"; dKids[1].style.minHeight = "0";
          }
          if (dKids[2]) {
            dKids[2].style.position = "relative";
            dKids[2].style.left = "0"; dKids[2].style.top = "0";
            dKids[2].style.width = "100%"; dKids[2].style.height = "104px";
            dKids[2].style.flexShrink = "0";
          }

          right.style.position = "relative";
          right.style.left = "0";
          right.style.top = "0";
          right.style.width = "clamp(340px, 28vw, 480px)";
          right.style.height = "100%";
          right.style.flexShrink = "0";
          right.style.display = "flex";
          right.style.flexDirection = "column";

          const rKids = Array.from(right.children);
          if (rKids[0]) {
            rKids[0].style.position = "relative";
            rKids[0].style.left = "0"; rKids[0].style.top = "0";
            rKids[0].style.width = "100%"; rKids[0].style.height = "45px";
            rKids[0].style.flexShrink = "0";
          }
          if (rKids[1]) {
            rKids[1].style.position = "relative";
            rKids[1].style.left = "0"; rKids[1].style.top = "0";
            rKids[1].style.width = "100%"; rKids[1].style.height = "auto";
            rKids[1].style.flex = "1"; rKids[1].style.minHeight = "0";
          }
          if (rKids[2]) {
            rKids[2].style.position = "relative";
            rKids[2].style.left = "0"; rKids[2].style.top = "0";
            rKids[2].style.width = "100%"; rKids[2].style.height = "69px";
            rKids[2].style.flexShrink = "0";
            Array.from(rKids[2].children).forEach((ch) => {
              const l = parseFloat(ch.style.left) || 0;
              if (l > 140) {
                ch.style.left = "auto";
                ch.style.right = "20px";
              }
            });
          }
        }
      }
      return;
    }

    // Archetype C: GUEST / AUTH / CENTERED FLOW (56px Topbar + Scrollable Centered Body)
    if (k0h === 56) {
      rootEl.classList.add("shell-centered");
      if (AUTH_SCREEN_IDS.has(scr.id)) {
        rootEl.classList.add("is-auth-screen");
      }
      rootEl.style.cssText += ";position:relative;left:0;top:0;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;";
      const topBar = kids[0];
      const body = kids[1];
      topBar.classList.add("centered-topbar");
      body.classList.add("centered-body");

      topBar.style.position = "relative";
      topBar.style.left = "0";
      topBar.style.top = "0";
      topBar.style.width = "100%";
      topBar.style.height = "56px";
      topBar.style.flexShrink = "0";

      // Center topbar inner container up to 1440px, with right actions pinned inside it
      const innerNav = document.createElement("div");
      innerNav.className = "centered-inner-nav";
      innerNav.style.cssText = "position:relative;width:100%;max-width:1440px;height:100%;margin:0 auto;";
      Array.from(topBar.children).forEach((ch) => {
        const l = parseFloat(ch.style.left) || 0;
        const w = parseFloat(ch.style.width) || 0;
        if (l > 700) {
          ch.style.left = "auto";
          ch.style.right = Math.max(24, Math.round(1440 - (l + w))) + "px";
        } else if (l > 200 && w > 400) {
          // Invisible spacer
          ch.style.display = "none";
        } else {
          ch.style.left = Math.min(l, 144) + "px";
        }
        innerNav.appendChild(ch);
      });
      topBar.appendChild(innerNav);

      const scroller = document.createElement("div");
      scroller.className = "fn-scroll centered-scroller";
      scroller.style.cssText = "position:relative;flex:1;width:100%;overflow-y:auto;overflow-x:auto;";
      body.style.position = "relative";
      body.style.left = "auto";
      body.style.top = "0";
      body.style.margin = "0 auto";
      scroller.appendChild(body);
      rootEl.appendChild(scroller);

      if (kids[2]) {
        const fl = kids[2];
        fl.style.top = ((parseFloat(fl.style.top) || 0) - 56) + "px";
        fl.style.zIndex = "30";
        body.appendChild(fl);
      }
    }
  }

  // --- Node Rendering ---
  function applyBoxStyles(el, node) {
    el.style.left = node.x + "px";
    el.style.top = node.y + "px";
    el.style.width = node.w + "px";
    el.style.height = node.h + "px";

    if (node.m) {
      el.style.transform = node.m;
      el.style.transformOrigin = "0 0";
    }
    if (node.bg) {
      el.style.backgroundColor = node.bg;
    }
    if (node.bc) {
      el.style.borderColor = node.bc;
      if (Array.isArray(node.bw)) {
        el.style.borderTopWidth = node.bw[0] + "px";
        el.style.borderRightWidth = node.bw[1] + "px";
        el.style.borderBottomWidth = node.bw[2] + "px";
        el.style.borderLeftWidth = node.bw[3] + "px";
      } else if (node.bw) {
        el.style.borderWidth = node.bw + "px";
      }
    }
    if (node.r !== undefined) {
      el.style.borderRadius = typeof node.r === "number" ? node.r + "px" : node.r;
    }
    if (node.sh) {
      el.style.boxShadow = node.sh;
    }
    if (node.op !== undefined) {
      el.style.opacity = String(node.op);
    }
    if (node.sc) {
      el.classList.add("fn-scroll");
    } else if (node.cl) {
      el.classList.add("fn-clip");
    }
  }

  function attachHover(el, node) {
    if (!node.hv) return;
    el.classList.add("has-hover");
    const origBg = el.style.backgroundColor;
    const origBc = el.style.borderColor;
    const textChild = node.hv.tc ? el.querySelector(".ft") : null;
    const origTc = textChild ? textChild.style.color : "";

    el.addEventListener("mouseenter", () => {
      if (node.hv.bg) el.style.backgroundColor = node.hv.bg;
      if (node.hv.bc) el.style.borderColor = node.hv.bc;
      if (node.hv.tc && textChild) textChild.style.color = node.hv.tc;
    });
    el.addEventListener("mouseleave", () => {
      el.style.backgroundColor = origBg;
      el.style.borderColor = origBc;
      if (textChild) textChild.style.color = origTc;
    });
  }

  function makeKeyboardActivatable(el, role) {
    if (!el || ["BUTTON", "A", "INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) return;
    if (!el.hasAttribute("tabindex")) el.tabIndex = 0;
    if (role && !el.hasAttribute("role")) el.setAttribute("role", role);
    el.addEventListener("keydown", (e) => {
      if (e.target !== el) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        el.click();
      }
    });
  }

  function attachClick(el, node) {
    if (!node.lk) return;
    el.classList.add("is-clickable");
    const isCheck = node.lk.a === "toggle" && node.tg === "check" && node.alt;
    makeKeyboardActivatable(el, isCheck ? "checkbox" : "button");
    if (isCheck) {
      el.setAttribute("aria-checked", el.dataset.toggled === "1" ? "true" : "false");
    }
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      const act = node.lk;
      if (act.a === "nav") {
        navigateTo(act.to, { transition: act.tr, resetScroll: act.rs });
      } else if (act.a === "overlay") {
        openOverlay(act.to);
      } else if (act.a === "swap") {
        openOverlay(act.to, true);
      } else if (act.a === "close") {
        closeOverlay();
      } else if (act.a === "toggle") {
        if (node.tg === "check" && node.alt) {
          toggleCheckbox(el, node);
        } else if (node.tg === "skill" && node.sk) {
          toggleSkillAccordion(el, node);
        }
      }
    });
  }

  function toggleCheckbox(el, node) {
    const wasFocused = document.activeElement === el;
    const isAlt = el.dataset.toggled === "1";
    const nextNode = isAlt ? node : node.alt;
    const replacement = renderNode(nextNode, true);
    replacement.dataset.toggled = isAlt ? "0" : "1";
    replacement.classList.add("is-clickable");
    makeKeyboardActivatable(replacement, "checkbox");
    replacement.setAttribute("aria-checked", replacement.dataset.toggled === "1" ? "true" : "false");
    replacement.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleCheckbox(replacement, node);
    });
    el.replaceWith(replacement);
    if (wasFocused) replacement.focus();
  }

  function toggleSkillAccordion(el, node) {
    if (el.dataset.flowSkill === "1") {
      const currentlyOpen = el.dataset.skillOpen === "1";
      const nextOpen = !currentlyOpen;
      el.dataset.skillOpen = nextOpen ? "1" : "0";

      const detailsEl = el.querySelector(":scope > .skill-rich-details");
      if (detailsEl) {
        detailsEl.style.display = nextOpen ? "flex" : "none";
      }
      return;
    }

    const parent = el.parentElement;
    if (!parent) return;

    const currentlyOpen = el.dataset.skillOpen !== undefined
      ? el.dataset.skillOpen === "1"
      : Boolean(node.sk.open);

    const nextOpen = !currentlyOpen;
    el.dataset.skillOpen = nextOpen ? "1" : "0";

    const oldH = parseFloat(el.style.height) || node.h;
    const baseRowH = 48;

    // Rotate chevron (last non-injected child of first row, never touch our '?' button!)
    const headerRow = el.firstElementChild;
    const headerKids = headerRow
      ? Array.from(headerRow.children).filter((ch) => !ch.classList.contains("skill-q-injected"))
      : [];
    const chevron = headerKids.length ? headerKids[headerKids.length - 1] : null;

    // Check if Figma already rendered a static Разбор block (2nd direct child)
    let detailsEl = el.querySelector(":scope > .skill-details-box");
    if (!detailsEl && el.children.length >= 2) {
      detailsEl = el.children[1];
      detailsEl.classList.add("skill-details-box");
    }

    let newH = baseRowH;

    if (nextOpen) {
      if (detailsEl) {
        detailsEl.style.display = "";
        const detTop = parseFloat(detailsEl.style.top) || 48;
        const detH = parseFloat(detailsEl.style.height) || detailsEl.scrollHeight || 96;
        newH = detTop + detH;
      } else {
        detailsEl = document.createElement("div");
        detailsEl.className = "skill-extra-body skill-details-box";
        detailsEl.style.color = node.sk.dark ? "#b0b4ba" : "#5d5f60";
        if (node.sk.why) {
          const p1 = document.createElement("div");
          p1.textContent = node.sk.why;
          detailsEl.appendChild(p1);
        }
        if (node.sk.todo) {
          const p2 = document.createElement("div");
          p2.textContent = node.sk.todo;
          detailsEl.appendChild(p2);
        }
        el.appendChild(detailsEl);
        newH = 48 + Math.max(64, detailsEl.scrollHeight);
      }
      if (chevron) {
        chevron.style.transition = "transform 0.15s ease";
        chevron.style.transform = node.sk.open ? (chevron.dataset.origTransform || "") : "rotate(180deg)";
        if (!node.sk.open) chevron.style.transformOrigin = "center center";
      }
    } else {
      if (detailsEl) {
        detailsEl.style.display = "none";
      }
      if (chevron) {
        if (chevron.dataset.origTransform === undefined) {
          chevron.dataset.origTransform = chevron.style.transform || "";
        }
        chevron.style.transition = "transform 0.15s ease";
        chevron.style.transform = node.sk.open ? "none" : "";
        if (node.sk.open) {
          // Original expanded chevron had matrix(-1,0,0,-1,520,32) -> collapsed sits at (504,16)
          chevron.style.left = (node.w - 16) + "px";
          chevron.style.top = "16px";
        }
      }
      newH = baseRowH + (node.bw ? (Array.isArray(node.bw) ? node.bw[0] : node.bw) : 0);
    }

    const deltaY = newH - oldH;
    if (Math.abs(deltaY) < 0.5) return;

    const myTop = parseFloat(el.style.top) || 0;
    const thresholdY = myTop + oldH - 4;
    el.style.height = newH + "px";

    // Shift all siblings below this row (including absolute ? help icons!)
    for (const sib of Array.from(parent.children)) {
      if (sib === el) continue;
      const st = parseFloat(sib.style.top) || 0;
      if (st >= thresholdY) {
        sib.style.top = (st + deltaY) + "px";
      }
    }

    // Grow/shrink Список container
    const pH = parseFloat(parent.style.height);
    if (!isNaN(pH)) parent.style.height = (pH + deltaY) + "px";

    // Shift siblings of Список inside Навыки card (e.g. Действия footer) & resize card
    const card = parent.parentElement;
    if (card) {
      const pTop = parseFloat(parent.style.top) || 0;
      const pBottom = pTop + (isNaN(pH) ? 0 : pH) - 4;
      for (const csib of Array.from(card.children)) {
        if (csib === parent) continue;
        const ct = parseFloat(csib.style.top) || 0;
        if (ct >= pBottom) {
          csib.style.top = (ct + deltaY) + "px";
        }
      }
      const cH = parseFloat(card.style.height);
      if (!isNaN(cH)) card.style.height = (cH + deltaY) + "px";
    }
  }

  function enhanceEditableInput(el, node) {
    if (!node.inp) return;
    // Find the inner text box (placeholder/value) inside this field
    const texts = Array.from(el.querySelectorAll(".ft"));
    // Pick the text inside the input box (usually inside a bordered child frame, or the text in Поиск)
    let targetText = null;
    for (const t of texts) {
      const p = t.parentElement;
      if (node.inp === "search" || (p && p !== el && (p.style.borderWidth || p.style.borderTopWidth))) {
        targetText = t;
        break;
      }
    }
    if (!targetText && texts.length) targetText = texts[texts.length - 1];
    if (!targetText) return;

    const container = targetText.parentElement || el;
    container.classList.add("fn-input-wrap");

    const isTextarea = node.inp === "textarea" || parseFloat(container.style.height) > 64;
    const inp = document.createElement(isTextarea ? "textarea" : "input");
    if (!isTextarea) inp.type = "text";
    inp.className = "fn-live-input";

    const tLeft = parseFloat(targetText.style.left) || 12;
    const tTop = parseFloat(targetText.style.top) || 8;
    const cW = parseFloat(container.style.width) || node.w;
    const cH = parseFloat(container.style.height) || node.h;

    inp.style.left = tLeft + "px";
    inp.style.top = isTextarea ? tTop + "px" : "0px";
    inp.style.width = Math.max(40, cW - tLeft - 12) + "px";
    inp.style.height = isTextarea ? Math.max(40, cH - tTop - 10) + "px" : cH + "px";
    inp.style.fontFamily = targetText.style.fontFamily || "'IBM Plex Sans', sans-serif";
    inp.style.fontSize = targetText.style.fontSize || "14px";
    inp.style.fontWeight = targetText.style.fontWeight || "400";
    inp.style.lineHeight = targetText.style.lineHeight || "20px";

    const placeholderText = targetText.textContent || "";
    const txtColor = targetText.style.color || "";
    const isMuted = txtColor.includes("faint") || txtColor.includes("muted");
    if (isMuted || placeholderText.includes("…") || placeholderText.includes("...") || placeholderText.includes("Название") || placeholderText.includes("Найти") || placeholderText.includes("Поиск")) {
      inp.placeholder = placeholderText;
      inp.style.color = "var(--t-text-primary)";
    } else {
      inp.value = placeholderText;
      inp.style.color = txtColor || "var(--t-text-primary)";
    }

    targetText.style.visibility = "hidden";
    inp.addEventListener("click", (e) => e.stopPropagation());
    container.appendChild(inp);
  }

  function renderNode(node, skipBindClick) {
    if (node.t === "v") {
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("class", "fv");
      svg.setAttribute("viewBox", `0 0 ${node.w || 1} ${node.h || 1}`);
      svg.style.left = node.x + "px";
      svg.style.top = node.y + "px";
      svg.style.width = node.w + "px";
      svg.style.height = node.h + "px";
      if (node.m) {
        svg.style.transform = node.m;
        svg.style.transformOrigin = "0 0";
      }
      for (const [d, col, fr] of node.p) {
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", d);
        path.setAttribute("fill", col);
        if (fr === "e") path.setAttribute("fill-rule", "evenodd");
        svg.appendChild(path);
      }
      return svg;
    }

    if (node.t === "x") {
      const el = document.createElement("div");
      el.className = "ft";
      el.style.left = node.x + "px";
      el.style.top = node.y + "px";
      el.style.width = node.w + "px";
      el.style.height = node.h + "px";
      el.style.color = node.c;
      el.style.fontSize = node.fs + "px";
      el.style.fontWeight = String(node.fw);
      if (node.ff) {
        el.style.fontFamily = node.ff === "IBM Plex Mono"
          ? "'IBM Plex Mono', monospace"
          : `'${node.ff}', 'IBM Plex Sans', sans-serif`;
      }
      if (node.lh) el.style.lineHeight = node.lh + "px";
      if (node.ls) el.style.letterSpacing = node.ls;
      if (node.ah === "r") el.style.textAlign = "right";
      else if (node.ah === "c") el.style.textAlign = "center";
      if (node.av === "c") {
        el.style.display = "flex";
        el.style.alignItems = "center";
        if (node.ah === "r") el.style.justifyContent = "flex-end";
        else if (node.ah === "c") el.style.justifyContent = "center";
      }
      if (node.tr) {
        el.style.overflow = "hidden";
        el.style.textOverflow = "ellipsis";
        el.style.whiteSpace = "nowrap";
      } else if (node.nw) {
        el.style.whiteSpace = "nowrap";
      } else {
        el.style.whiteSpace = "pre-wrap";
        el.style.wordBreak = "break-word";
      }
      if (node.ul) {
        el.style.textDecoration = "underline";
        el.style.textUnderlineOffset = "2px";
      }
      if (node.m) {
        el.style.transform = node.m;
        el.style.transformOrigin = "0 0";
      }
      el.textContent = node.s;
      if (!skipBindClick) attachClick(el, node);
      return el;
    }

    // Box node ('b')
    const el = document.createElement("div");
    el.className = "fn";
    if (node.nm) el.setAttribute("data-nm", node.nm);
    applyBoxStyles(el, node);

    if (node.c) {
      for (const ch of node.c) {
        el.appendChild(renderNode(ch, false));
      }
    }

    if (!skipBindClick) {
      attachHover(el, node);
      attachClick(el, node);
    }
    if (node.inp) {
      enhanceEditableInput(el, node);
    }
    return el;
  }

  // --- Navigation & Overlay Engine ---
  function renderScreen(screenId, opts = {}) {
    const scr = DATA.screens[screenId];
    if (!scr) return;

    // If user picked a modal directly from the Screen Drawer, open it as an overlay!
    if (scr.modal && currentScreenId && !DATA.screens[currentScreenId].modal) {
      openOverlay(screenId);
      return;
    }

    closeOverlay(true);
    currentScreenId = screenId;

    const doSwap = () => {
      screenLayer.innerHTML = "";
      const nativeFn = window.__NATIVE_SCREENS__ && window.__NATIVE_SCREENS__[screenId];
      let rootEl;
      if (nativeFn) {
        rootEl = nativeFn({
          screenId,
          scr,
          navigateTo,
          openOverlay,
          goBack: () => {
            if (historyIdx > 0) btnBack.click();
            else navigateTo("1:1246");
          }
        });
        rootEl.dataset.nativeScreen = screenId;
      } else {
        rootEl = renderNode(scr.root, false);
        if (scr.modal) {
          rootEl.style.left = "50%";
          rootEl.style.top = "50%";
          rootEl.style.transform = "translate(-50%, -50%)";
        } else {
          applyResponsiveShell(rootEl, scr);
        }
      }
      screenLayer.appendChild(rootEl);
      screenLayer.classList.remove("fade-out");
      if (window.__PROTO_ENHANCE__) {
        window.__PROTO_ENHANCE__.onScreenRender(screenId, rootEl, scr);
      }
    };

    if (opts.transition === "dissolve") {
      screenLayer.classList.add("fade-out");
      setTimeout(doSwap, 90);
    } else {
      doSwap();
    }

    labelScreen.textContent = scr.name;
    const cleanTitle = String(scr.name || "").replace(/^\d+(?:\.\d+[a-z]?)\s+/i, "").trim();
    document.title = cleanTitle ? `${cleanTitle} — ${DATA.title}` : DATA.title;
    updateNavButtons();
    highlightActiveDrawerItem();
  }

  function navigateTo(screenId, opts = {}) {
    if (!DATA.screens[screenId]) return;
    if (screenId === currentScreenId && !currentOverlayId && !opts.force) return;

    if (opts.replaceHistory) {
      historyStack = [screenId];
      historyIdx = 0;
      try {
        window.history.replaceState(null, "", "#screen=" + encodeURIComponent(screenId));
      } catch (_) {}
    } else if (!opts.fromHistory) {
      let useReplace = false;
      if (AUTH_SCREEN_IDS.has(currentScreenId) && ROOT_RESET_AFTER_AUTH.has(screenId)) {
        historyStack = [screenId];
        historyIdx = 0;
        useReplace = true;
      } else {
        const activeSlice = historyStack.slice(0, historyIdx + 1);
        const existingIdx = activeSlice.lastIndexOf(screenId);
        if (existingIdx >= 0) {
          historyStack = activeSlice.slice(0, existingIdx + 1);
          historyIdx = existingIdx;
          useReplace = true;
        } else {
          historyStack = activeSlice;
          historyStack.push(screenId);
          historyIdx = historyStack.length - 1;
        }
      }
      try {
        const nextHash = "#screen=" + encodeURIComponent(screenId);
        if (useReplace) window.history.replaceState(null, "", nextHash);
        else window.history.pushState(null, "", nextHash);
      } catch (_) {}
    }
    renderScreen(screenId, opts);
  }

  function openOverlay(modalId, isSwap = false) {
    const modal = DATA.screens[modalId];
    if (!modal) return;
    currentOverlayId = modalId;
    overlaySlot.innerHTML = "";
    overlaySlot.style.width = modal.w + "px";
    overlaySlot.style.height = modal.h + "px";
    const modalEl = renderNode(modal.root, false);
    overlaySlot.appendChild(modalEl);

    if (window.__PROTO_ENHANCE__) {
      window.__PROTO_ENHANCE__.onOverlayRender(modalId, modalEl);
    }

    if (!isSwap) {
      overlayLayer.classList.add("open");
    }
    highlightActiveDrawerItem();
  }

  function closeOverlay(immediate = false) {
    currentOverlayId = null;
    overlayLayer.classList.remove("open");
    if (immediate) {
      overlaySlot.innerHTML = "";
    } else {
      setTimeout(() => {
        if (!currentOverlayId) overlaySlot.innerHTML = "";
      }, 180);
    }
    highlightActiveDrawerItem();
  }

  overlayLayer.addEventListener("click", (e) => {
    if (e.target === overlayLayer) closeOverlay();
  });

  // --- Controls & Drawer ---
  function updateNavButtons() {
    btnBack.disabled = historyIdx <= 0;
    btnForward.disabled = historyIdx >= historyStack.length - 1;
  }

  btnBack.addEventListener("click", () => {
    if (historyIdx > 0) {
      historyIdx--;
      renderScreen(historyStack[historyIdx]);
    }
  });

  btnForward.addEventListener("click", () => {
    if (historyIdx < historyStack.length - 1) {
      historyIdx++;
      renderScreen(historyStack[historyIdx]);
    }
  });

  btnRestart.addEventListener("click", () => {
    navigateTo(DATA.startScreen, { transition: "dissolve" });
  });

  function toggleBar(hide) {
    protoBar.classList.toggle("hidden", hide);
  }

  btnHideBar.addEventListener("click", () => toggleBar(true));

  function openDrawer() {
    navDrawer.classList.add("open");
    navBackdrop.classList.add("open");
    navSearch.focus();
  }

  function closeDrawer() {
    navDrawer.classList.remove("open");
    navBackdrop.classList.remove("open");
  }

  btnScreens.addEventListener("click", openDrawer);
  navClose.addEventListener("click", closeDrawer);
  navBackdrop.addEventListener("click", closeDrawer);

  function buildDrawer(filter = "") {
    const q = filter.trim().toLowerCase();
    navBody.innerHTML = "";

    if (!q && DATA.flows && DATA.flows.length) {
      const ft = document.createElement("div");
      ft.className = "nd-group-title";
      ft.textContent = "Сценарии (Flows)";
      navBody.appendChild(ft);

      const flowWrap = document.createElement("div");
      flowWrap.className = "nd-flows";
      for (const fl of DATA.flows) {
        const chip = document.createElement("button");
        chip.className = "nd-flow-chip";
        chip.textContent = fl.name;
        chip.addEventListener("click", () => {
          navigateTo(fl.id);
          closeDrawer();
        });
        flowWrap.appendChild(chip);
      }
      navBody.appendChild(flowWrap);
    }

    for (const sec of DATA.sections) {
      const matched = sec.screens.filter(
        (s) => !q || s.name.toLowerCase().includes(q) || s.id.includes(q)
      );
      if (!matched.length) continue;

      const gt = document.createElement("div");
      gt.className = "nd-group-title";
      gt.textContent = `${sec.name} (${matched.length})`;
      navBody.appendChild(gt);

      for (const s of matched) {
        const item = document.createElement("button");
        item.className = "nd-item";
        item.dataset.screenId = s.id;
        const span = document.createElement("span");
        span.textContent = s.name;
        item.appendChild(span);
        if (s.modal) {
          const b = document.createElement("span");
          b.className = "nd-badge";
          b.textContent = "Окно";
          item.appendChild(b);
        }
        item.addEventListener("click", () => {
          if (s.modal) {
            openOverlay(s.id);
          } else {
            navigateTo(s.id);
          }
          closeDrawer();
        });
        navBody.appendChild(item);
      }
    }
    highlightActiveDrawerItem();
  }

  function highlightActiveDrawerItem() {
    const activeId = currentOverlayId || currentScreenId;
    for (const el of navBody.querySelectorAll(".nd-item")) {
      el.classList.toggle("active", el.dataset.screenId === activeId);
    }
  }

  navSearch.addEventListener("input", () => buildDrawer(navSearch.value));

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) {
      if (e.key === "Escape") e.target.blur();
      return;
    }
    if (e.key === "Escape") {
      if (navDrawer.classList.contains("open")) closeDrawer();
      else if (currentOverlayId) closeOverlay();
    } else if (e.shiftKey && (e.key === "P" || e.key === "З")) {
      toggleBar(!protoBar.classList.contains("hidden"));
    } else if (e.key === "ArrowLeft" && e.altKey) {
      btnBack.click();
    } else if (e.key === "ArrowRight" && e.altKey) {
      btnForward.click();
    }
  });

  window.addEventListener("hashchange", () => {
    if (suppressHashChange) return;
    const m = window.location.hash.match(/screen=([^&]+)/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      if (DATA.screens[id] && id !== currentScreenId) {
        navigateTo(id, { fromHistory: true });
      }
    }
  });

  const PUBLIC_SCREEN_IDS = new Set([
    "1:1246", "65:10096", "1:1371",
    "1:1424", "1:1480", "1:1534", "1:1581", "1:1612",
    "99:12631", "99:12795", "99:12959", "99:13123", "99:13287",
    "99:13451", "99:13611", "99:13771", "99:13931"
  ]);

  const rawNavigateTo = navigateTo;
  navigateTo = function guardedNavigateTo(screenId, opts = {}) {
    const auth = window.__APP_AUTH__;
    if (auth && auth.isHttp && auth.isChecked() && !auth.isAuthenticated() && !PUBLIC_SCREEN_IDS.has(screenId)) {
      if (window.__PROTO_ENHANCE__ && window.__PROTO_ENHANCE__.showToast) {
        window.__PROTO_ENHANCE__.showToast("Войдите в аккаунт или зарегистрируйтесь по коду приглашения");
      }
      return rawNavigateTo("1:1424", opts);
    }
    return rawNavigateTo(screenId, opts);
  };

  // --- Init ---
  if (window.__PROTO_ENHANCE__) {
    window.__PROTO_ENHANCE__.init({
      navigateTo,
      replaceScreen: (id, opts = {}) => navigateTo(id, { ...opts, replaceHistory: true }),
      openOverlay,
      closeOverlay,
      reloadCurrent: () => { if (currentScreenId) renderScreen(currentScreenId); },
      goBack: () => {
        if (historyIdx > 0) {
          historyIdx--;
          const targetId = historyStack[historyIdx];
          historyStack = historyStack.slice(0, historyIdx + 1);
          try {
            window.history.replaceState(null, "", "#screen=" + encodeURIComponent(targetId));
          } catch (_) {}
          renderScreen(targetId);
          return true;
        }
        return false;
      },
      canGoBack: () => historyIdx > 0,
      getPreviousScreenId: () => (historyIdx > 0 ? historyStack[historyIdx - 1] : null),
      getScreenName: (id) => (DATA.screens[id] && DATA.screens[id].name) || ""
    });
  }
  buildDrawer();

  const hashMatch = window.location.hash.match(/screen=([^&]+)/);
  const requestedId = hashMatch && DATA.screens[decodeURIComponent(hashMatch[1])]
    ? decodeURIComponent(hashMatch[1])
    : DATA.startScreen;

  const auth = window.__APP_AUTH__;
  if (auth && auth.isHttp) {
    auth.bootstrap().then((info) => {
      if (info && info.authenticated) {
        const startId = AUTH_SCREEN_IDS.has(requestedId) || requestedId === "1:1246" || requestedId === "65:10096"
          ? "1:1671"
          : requestedId;
        navigateTo(startId, { replaceHistory: true });
      } else {
        const startId = PUBLIC_SCREEN_IDS.has(requestedId) ? requestedId : "1:1424";
        navigateTo(startId, { replaceHistory: true });
      }
    });
  } else {
    navigateTo(requestedId);
  }
})();
