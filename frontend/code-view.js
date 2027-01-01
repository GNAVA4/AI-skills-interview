(function () {
  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const PY_KEYWORDS = new Set([
    "and", "as", "assert", "async", "await", "break", "class", "continue",
    "def", "del", "elif", "else", "except", "finally", "for", "from",
    "global", "if", "import", "in", "is", "lambda", "nonlocal", "not",
    "or", "pass", "raise", "return", "try", "while", "with", "yield",
    "match", "case"
  ]);

  const PY_BOOLS = new Set(["True", "False", "None"]);

  const PY_BUILTINS = new Set([
    "abs", "all", "any", "bool", "dict", "enumerate", "filter", "float",
    "int", "isinstance", "len", "list", "map", "max", "min", "print",
    "range", "round", "set", "sorted", "str", "sum", "tuple", "type",
    "zip", "Exception", "ValueError", "TypeError", "KeyError", "RuntimeError"
  ]);

  // Single-pass Python tokenizer (safe against HTML injection and nested spans)
  const PY_TOKEN_RE = /((?:[fFrRbBuU]{0,2})(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'))|(#[^\n]*)|(@[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)|\b(def|class)(\s+)([A-Za-z_]\w*)|\b(\d+(?:_\d+)*(?:\.\d+(?:_\d+)*)?(?:[eE][+-]?\d+)?)\b|\b([A-Za-z_]\w*)\b/g;

  function highlightPython(code) {
    const src = String(code || "");
    if (!src) return "";
    let out = "";
    let lastIdx = 0;
    PY_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = PY_TOKEN_RE.exec(src)) !== null) {
      if (m.index > lastIdx) {
        out += escapeHtml(src.slice(lastIdx, m.index));
      }
      if (m[1]) {
        // String literal (may span multiple lines for triple quotes)
        out += `<span class="tok-str">${escapeHtml(m[1])}</span>`;
      } else if (m[2]) {
        out += `<span class="tok-cm">${escapeHtml(m[2])}</span>`;
      } else if (m[3]) {
        out += `<span class="tok-dec">${escapeHtml(m[3])}</span>`;
      } else if (m[4]) {
        out += `<span class="tok-kw">${escapeHtml(m[4])}</span>${escapeHtml(m[5])}<span class="tok-fn">${escapeHtml(m[6])}</span>`;
      } else if (m[7]) {
        out += `<span class="tok-num">${escapeHtml(m[7])}</span>`;
      } else if (m[8]) {
        const w = m[8];
        if (PY_KEYWORDS.has(w)) out += `<span class="tok-kw">${escapeHtml(w)}</span>`;
        else if (PY_BOOLS.has(w)) out += `<span class="tok-bool">${escapeHtml(w)}</span>`;
        else if (PY_BUILTINS.has(w)) out += `<span class="tok-bi">${escapeHtml(w)}</span>`;
        else out += escapeHtml(w);
      }
      lastIdx = PY_TOKEN_RE.lastIndex;
    }
    if (lastIdx < src.length) {
      out += escapeHtml(src.slice(lastIdx));
    }
    return out;
  }

  function highlightPythonLines(code) {
    // Highlight per-line for clean gutter & diff rendering; preserve triple-quote state cleanly
    const lines = String(code || "").split("\n");
    return lines.map((line) => highlightPython(line));
  }

  function computeLineDiff(oldCode, newCode) {
    const a = String(oldCode || "").split("\n");
    const b = String(newCode || "").split("\n");
    const n = a.length;
    const m = b.length;

    const rawOps = [];
    // Guard against O(N*M) memory blowup on huge files (> 800 lines)
    if (n * m > 400000) {
      let i = 0;
      let j = 0;
      while (i < n && j < m && a[i] === b[j]) {
        rawOps.push({ type: "ctx", oldNo: i + 1, newNo: j + 1, text: a[i] });
        i++;
        j++;
      }
      let endA = n - 1;
      let endB = m - 1;
      const tail = [];
      while (endA >= i && endB >= j && a[endA] === b[endB]) {
        tail.push({ type: "ctx", oldNo: endA + 1, newNo: endB + 1, text: a[endA] });
        endA--;
        endB--;
      }
      for (let k = i; k <= endA; k++) rawOps.push({ type: "del", oldNo: k + 1, newNo: null, text: a[k] });
      for (let k = j; k <= endB; k++) rawOps.push({ type: "add", oldNo: null, newNo: k + 1, text: b[k] });
      tail.reverse().forEach((op) => rawOps.push(op));
    } else {
      const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
          else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (a[i] === b[j]) {
          rawOps.push({ type: "ctx", oldNo: i + 1, newNo: j + 1, text: a[i] });
          i++;
          j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          rawOps.push({ type: "del", oldNo: i + 1, newNo: null, text: a[i] });
          i++;
        } else {
          rawOps.push({ type: "add", oldNo: null, newNo: j + 1, text: b[j] });
          j++;
        }
      }
      while (i < n) {
        rawOps.push({ type: "del", oldNo: i + 1, newNo: null, text: a[i] });
        i++;
      }
      while (j < m) {
        rawOps.push({ type: "add", oldNo: null, newNo: j + 1, text: b[j] });
        j++;
      }
    }

    let added = 0;
    let removed = 0;
    rawOps.forEach((op) => {
      if (op.type === "add") added++;
      else if (op.type === "del") removed++;
    });

    // Collapse long unchanged context blocks (> 7 lines) keeping 3 lines around changes
    const CONTEXT = 3;
    const keep = new Uint8Array(rawOps.length);
    for (let idx = 0; idx < rawOps.length; idx++) {
      if (rawOps[idx].type !== "ctx") {
        const lo = Math.max(0, idx - CONTEXT);
        const hi = Math.min(rawOps.length - 1, idx + CONTEXT);
        for (let k = lo; k <= hi; k++) keep[k] = 1;
      }
    }

    const lines = [];
    let skipped = 0;
    for (let idx = 0; idx < rawOps.length; idx++) {
      if (keep[idx] || added + removed === 0) {
        if (skipped > 0) {
          lines.push({ type: "sep", count: skipped });
          skipped = 0;
        }
        lines.push(rawOps[idx]);
      } else {
        skipped++;
      }
    }
    if (skipped > 0) lines.push({ type: "sep", count: skipped });

    return { lines, added, removed };
  }

  function highlightLogLine(line) {
    const escaped = escapeHtml(line);
    if (/\b(ERROR|CRITICAL|FATAL|Traceback|ProgrammingError|ZeroDivisionError|TypeError|500)\b/.test(line)) {
      return `<span class="tok-kw">${escaped}</span>`;
    }
    if (/\b(WARNING|HINT)\b/.test(line)) {
      return `<span class="tok-num">${escaped}</span>`;
    }
    return escaped.replace(/^(\[?\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}[^\]]*\]?)/, '<span class="tok-cm">$1</span>');
  }

  function renderHighlightedCodeHtml(code, fileName) {
    const isLog = /\.log$/i.test(String(fileName || ""));
    const hlLines = isLog
      ? String(code || "").split("\n").map(highlightLogLine)
      : highlightPythonLines(code);
    const rows = hlLines
      .map(
        (hl, idx) =>
          `<div class="cv-code-line"><span class="cv-ln">${idx + 1}</span><span class="cv-code">${hl || " "}</span></div>`
      )
      .join("");
    return `<div class="cv-code-view">${rows}</div>`;
  }

  function renderDiffHtml(oldCode, newCode, opts) {
    const options = opts || {};
    const title = options.title || "";
    const hasOld = oldCode !== null && oldCode !== undefined && String(oldCode).length > 0;
    const diff = hasOld ? computeLineDiff(oldCode, newCode) : { lines: [], added: 0, removed: 0 };
    const hasChanges = hasOld && (diff.added > 0 || diff.removed > 0);
    const defaultMode = options.defaultMode || (hasChanges ? "diff" : "code");

    const diffRows = hasChanges
      ? diff.lines
          .map((op) => {
            if (op.type === "sep") {
              return `<div class="cv-diff-sep">··· скрыто ${op.count} неизменённых строк ···</div>`;
            }
            const sign = op.type === "add" ? "+" : op.type === "del" ? "−" : " ";
            const oldStr = op.oldNo != null ? String(op.oldNo) : "";
            const newStr = op.newNo != null ? String(op.newNo) : "";
            const hl = highlightPython(op.text);
            return `<div class="cv-diff-line ${op.type}"><span class="cv-ln">${oldStr}</span><span class="cv-ln">${newStr}</span><span class="cv-sign">${sign}</span><span class="cv-code">${hl || " "}</span></div>`;
          })
          .join("")
      : `<div class="cv-diff-sep">Изменений относительно предыдущей версии нет</div>`;

    const fullHtml = renderHighlightedCodeHtml(newCode);
    const hideHeader = Boolean(options.hideHeader);

    const headerHtml = hideHeader
      ? ""
      : `<div class="cv-diff-head">
          <div class="cv-diff-meta">
            ${title ? `<span class="cv-diff-file">${escapeHtml(title)}</span>` : ""}
            ${hasChanges
              ? `<span class="cv-diff-stat-add">+${diff.added}</span><span class="cv-diff-stat-del">−${diff.removed}</span>`
              : `<span class="cv-diff-stat-neutral">Python</span>`}
          </div>
          ${options.hideToggle
            ? ""
            : `<div class="cv-diff-tabs">
                ${hasChanges ? `<button type="button" class="cv-diff-tab ${defaultMode === "diff" ? "active" : ""}" data-cv-mode="diff">Diff</button>` : ""}
                <button type="button" class="cv-diff-tab ${defaultMode === "code" ? "active" : ""}" data-cv-mode="code">Весь код</button>
              </div>`}
        </div>`;

    return `<div class="cv-diff-wrap" data-cv-active="${defaultMode}">
      ${headerHtml}
      <div class="cv-diff-body" style="${defaultMode === "diff" && hasChanges ? "" : "display:none;"}">${diffRows}</div>
      <div class="cv-full-body" style="${defaultMode === "code" || !hasChanges ? "" : "display:none;"}">${fullHtml}</div>
    </div>`;
  }

  function bindCodeViewToggles(container) {
    if (!container) return;
    container.querySelectorAll(".cv-diff-wrap").forEach((wrap) => {
      if (wrap.dataset.cvBound) return;
      wrap.dataset.cvBound = "1";
      const diffBody = wrap.querySelector(".cv-diff-body");
      const fullBody = wrap.querySelector(".cv-full-body");
      const tabs = wrap.querySelectorAll("[data-cv-mode]");
      tabs.forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const mode = btn.dataset.cvMode;
          wrap.dataset.cvActive = mode;
          tabs.forEach((t) => t.classList.toggle("active", t === btn));
          if (diffBody) diffBody.style.display = mode === "diff" ? "" : "none";
          if (fullBody) fullBody.style.display = mode === "code" ? "" : "none";
        });
      });
    });
  }

  function mountHighlightedEditor(wrapEl, opts) {
    const { code, starterCode, fileName, readOnly, onChange, onSave, onReset, onCopy } = opts || {};
    let currentCode = String(code || "").replace(/\r\n?/g, "\n");
    let savedCode = currentCode;
    let saveState = "saved"; // 'saved' | 'dirty' | 'saving'
    let mode = "code"; // 'code' | 'diff'

    const hasStarter = starterCode !== undefined && starterCode !== null;

    function updateSaveIndicators() {
      const stEl = wrapEl.querySelector("#ws-save-state");
      const saveBtn = wrapEl.querySelector("#ws-save-code");
      if (stEl) {
        if (saveState === "saving") {
          stEl.textContent = "Сохраняем…";
          stEl.className = "cv-save-state is-saving";
        } else if (saveState === "dirty") {
          stEl.textContent = "Не сохранено";
          stEl.className = "cv-save-state is-dirty";
        } else {
          stEl.textContent = "Сохранено";
          stEl.className = "cv-save-state is-saved";
        }
      }
      if (saveBtn) {
        saveBtn.classList.toggle("is-dirty", saveState === "dirty");
        saveBtn.disabled = saveState === "saving";
      }
    }

    async function triggerSave(silent = false) {
      if (readOnly) return;
      saveState = "saving";
      updateSaveIndicators();
      const snapshot = currentCode;
      try {
        if (onSave) {
          await onSave(snapshot, { silent });
        } else if (onChange) {
          onChange(snapshot);
        }
        savedCode = snapshot;
        saveState = currentCode === savedCode ? "saved" : "dirty";
      } catch (_) {
        saveState = "dirty";
      }
      updateSaveIndicators();
    }

    function render() {
      const showDiffToggle = !readOnly && hasStarter;
      wrapEl.innerHTML = `
        <div class="ws-editor-bar">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap;">
            <span>${escapeHtml(fileName || "")} ${readOnly ? "· только чтение" : "· редактируемый"}</span>
            ${!readOnly ? `<span class="cv-save-state is-saved" id="ws-save-state">Сохранено</span>` : ""}
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            ${showDiffToggle
              ? `<div class="cv-diff-tabs">
                  <button type="button" class="cv-diff-tab ${mode === "code" ? "active" : ""}" data-ed-mode="code">Код</button>
                  <button type="button" class="cv-diff-tab ${mode === "diff" ? "active" : ""}" data-ed-mode="diff">Diff</button>
                </div>`
              : ""}
            ${!readOnly ? `<button type="button" class="ws-btn-sm-ghost ws-save-btn" id="ws-save-code" title="Сохранить изменения (Ctrl+S)" style="padding:2px 8px;font-size:11px;">Сохранить</button>` : ""}
            ${!readOnly && onReset ? `<button type="button" class="ws-btn-sm-ghost" id="ws-reset-code" style="padding:2px 7px;font-size:11px;">Сбросить</button>` : ""}
            <button type="button" class="ws-btn-sm-ghost" id="ws-copy-code" style="padding:2px 7px;font-size:11px;">Копировать</button>
          </div>
        </div>
        <div class="cv-ed-body"></div>
      `;

      updateSaveIndicators();
      const body = wrapEl.querySelector(".cv-ed-body");

      wrapEl.querySelectorAll("[data-ed-mode]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          mode = btn.dataset.edMode;
          render();
        });
      });

      const saveBtn = wrapEl.querySelector("#ws-save-code");
      if (saveBtn) {
        saveBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          triggerSave(false);
        });
      }

      const resetBtn = wrapEl.querySelector("#ws-reset-code");
      if (resetBtn && onReset) {
        resetBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          onReset();
        });
      }

      const copyBtn = wrapEl.querySelector("#ws-copy-code");
      if (copyBtn) {
        copyBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (onCopy) onCopy(currentCode);
        });
      }

      if (mode === "diff" && showDiffToggle) {
        body.innerHTML = `<div style="padding:10px;overflow:auto;height:100%;box-sizing:border-box;">${renderDiffHtml(starterCode, currentCode, { hideHeader: true, defaultMode: "diff" })}</div>`;
        return;
      }

      if (readOnly) {
        body.innerHTML = `<div class="cv-ro-scroll">${renderHighlightedCodeHtml(currentCode, fileName)}</div>`;
        return;
      }

      // Single-scroll-container synchronized transparent-textarea + highlighted <pre> IDE stage.
      // Because both <pre> and <textarea> expand to full content dimensions inside one .cv-editor-scroll
      // container (with zero internal scrollbars on <textarea>), scrollTop/scrollLeft desync and bottom
      // horizontal-scrollbar clamping (the 17px offset after line ~130) cannot occur.
      const stage = document.createElement("div");
      stage.className = "cv-editor-stage";
      stage.innerHTML = `
        <div class="cv-editor-scroll">
          <div class="cv-ed-gutter" aria-hidden="true"></div>
          <div class="cv-ed-stack">
            <pre class="cv-ed-pre" aria-hidden="true"><code class="cv-ed-code"></code></pre>
            <textarea class="cv-ed-ta" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" wrap="off" aria-label="Редактор кода ${escapeHtml(fileName || "")}"></textarea>
          </div>
        </div>
      `;
      body.appendChild(stage);

      const scrollEl = stage.querySelector(".cv-editor-scroll");
      const gutter = stage.querySelector(".cv-ed-gutter");
      const stack = stage.querySelector(".cv-ed-stack");
      const pre = stage.querySelector(".cv-ed-pre");
      const codeEl = stage.querySelector(".cv-ed-code");
      const ta = stage.querySelector(".cv-ed-ta");

      function syncHighlight() {
        const lineCount = Math.max(1, currentCode.split("\n").length);
        let gHtml = "";
        for (let i = 1; i <= lineCount; i++) gHtml += `<div>${i}</div>`;
        gutter.innerHTML = gHtml;
        // Exact trailing space only when text ends with '\n' so <pre> and <textarea> have identical line counts
        codeEl.innerHTML = highlightPython(currentCode) + (currentCode.endsWith("\n") ? " " : "");
        const exactHeight = lineCount * 20 + 42; // 10px top + 32px bottom padding
        const hPx = `${exactHeight}px`;
        stack.style.minHeight = hPx;
        gutter.style.minHeight = hPx;
        pre.style.minHeight = hPx;
        ta.style.height = hPx;
      }

      function keepCaretVisible() {
        if (ta.scrollTop || ta.scrollLeft) {
          scrollEl.scrollTop += ta.scrollTop;
          scrollEl.scrollLeft += ta.scrollLeft;
          ta.scrollTop = 0;
          ta.scrollLeft = 0;
        }
      }

      function markEdited(nextVal) {
        currentCode = String(nextVal || "").replace(/\r\n?/g, "\n");
        saveState = currentCode === savedCode ? "saved" : "dirty";
        syncHighlight();
        keepCaretVisible();
        updateSaveIndicators();
        if (onChange) onChange(currentCode);
      }

      ta.value = currentCode;
      syncHighlight();

      ta.addEventListener("input", () => {
        markEdited(ta.value);
      });
      ta.addEventListener("scroll", keepCaretVisible);
      ta.addEventListener("blur", () => {
        if (currentCode !== savedCode) {
          triggerSave(true);
        }
      });
      ta.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          e.stopPropagation();
          triggerSave(false);
          return;
        }
        if (e.key === "Tab") {
          e.preventDefault();
          const start = ta.selectionStart;
          const end = ta.selectionEnd;
          if (e.shiftKey) {
            const lineStart = ta.value.lastIndexOf("\n", start - 1) + 1;
            const prefix = ta.value.slice(lineStart, start);
            const removeCount = Math.min(4, (prefix.match(/^ +/) || [""])[0].length);
            if (removeCount > 0) {
              ta.value = ta.value.slice(0, lineStart) + ta.value.slice(lineStart + removeCount);
              ta.selectionStart = Math.max(lineStart, start - removeCount);
              ta.selectionEnd = Math.max(lineStart, end - removeCount);
              markEdited(ta.value);
            }
          } else {
            ta.value = ta.value.slice(0, start) + "    " + ta.value.slice(end);
            ta.selectionStart = ta.selectionEnd = start + 4;
            markEdited(ta.value);
          }
          return;
        }
        if (e.key === "Enter") {
          e.preventDefault();
          const start = ta.selectionStart;
          const end = ta.selectionEnd;
          const lineStart = ta.value.lastIndexOf("\n", start - 1) + 1;
          const curLine = ta.value.slice(lineStart, start);
          const baseIndent = (curLine.match(/^[ \t]*/) || [""])[0];
          const extraIndent = curLine.trimEnd().endsWith(":") ? "    " : "";
          const insert = "\n" + baseIndent + extraIndent;
          ta.value = ta.value.slice(0, start) + insert + ta.value.slice(end);
          ta.selectionStart = ta.selectionEnd = start + insert.length;
          markEdited(ta.value);
        }
      });
    }

    render();
    return {
      markSaved() {
        savedCode = currentCode;
        saveState = "saved";
        updateSaveIndicators();
      }
    };
  }

  window.__CODE_VIEW__ = {
    highlightPython,
    computeLineDiff,
    renderHighlightedCodeHtml,
    renderDiffHtml,
    bindCodeViewToggles,
    mountHighlightedEditor
  };
})();
