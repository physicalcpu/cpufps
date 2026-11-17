(() => {
  const state = {
    data: null,
    cpuBrand: "all",
    gpuBrand: "all",
  };

  const $ = (id) => document.getElementById(id);

  const els = {
    sourceNote: $("sourceNote"),
    priceNote: $("priceNote"),
    disclaimer: $("disclaimer"),
    cpuSelect: $("cpuSelect"),
    gpuSelect: $("gpuSelect"),
    cpuPrice: $("cpuPrice"),
    gpuPrice: $("gpuPrice"),
    resSelect: $("resSelect"),
    qualitySelect: $("qualitySelect"),
    cpuBrandChips: $("cpuBrandChips"),
    gpuBrandChips: $("gpuBrandChips"),
    comboTitle: $("comboTitle"),
    comboMeta: $("comboMeta"),
    gamePick: $("gamePick"),
    gameSelect: $("gameSelect"),
    metrics: $("metrics"),
    mAvg: $("mAvg"),
    mAvgUnit: $("mAvgUnit"),
    mLow: $("mLow"),
    mFeed: $("mFeed"),
    mFeedFormula: $("mFeedFormula"),
    mFeedHint: $("mFeedHint"),
    mBottle: $("mBottle"),
    mBottleHint: $("mBottleHint"),
    balance: $("balance"),
    balCpu: $("balCpu"),
    balGpu: $("balGpu"),
    balCpuLabel: $("balCpuLabel"),
    balGpuLabel: $("balGpuLabel"),
    gamesSection: $("gamesSection"),
    gameRows: $("gameRows"),
    upgradeSection: $("upgradeSection"),
    upgradeLead: $("upgradeLead"),
    upgradeGrid: $("upgradeGrid"),
  };

  function money(n) {
    if (n == null || Number.isNaN(n)) return "—";
    return `¥${Math.round(n).toLocaleString("zh-CN")}`;
  }

  function fps(n) {
    if (n == null || Number.isNaN(n)) return "—";
    return Math.round(n).toLocaleString("zh-CN");
  }

  function selectedCpu() {
    const id = els.cpuSelect.value;
    return state.data.cpus.find((c) => c.id === id) || null;
  }

  function selectedGpu() {
    const id = els.gpuSelect.value;
    return state.data.gpus.find((g) => g.id === id) || null;
  }

  function selectedPreset(list, id) {
    return list.find((x) => x.id === id) || list[0];
  }

  function currentScales() {
    const presets = state.data.presets;
    const res = selectedPreset(presets.resolutions, els.resSelect.value);
    const quality = selectedPreset(presets.qualities, els.qualitySelect.value);
    return {
      res,
      quality,
      cpuMult: res.cpuMult * quality.cpuMult,
      gpuMult: res.gpuMult * quality.gpuMult,
      label: `${res.label} · ${quality.label}`,
    };
  }

  // 同性能档次聚在一起，档内按名称排序（中文/字母 locale）
  function byTierThenName(getTier) {
    return (a, b) => {
      const td = getTier(b) - getTier(a);
      if (td !== 0) return td;
      return String(a.display).localeCompare(String(b.display), "zh");
    };
  }

  function parsePriceInput(el) {
    const raw = String(el.value || "").trim();
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function setPriceInput(el, price) {
    el.value = price != null ? String(Math.round(price)) : "";
  }

  function syncPricesFromModels() {
    const cpu = selectedCpu();
    const gpu = selectedGpu();
    setPriceInput(els.cpuPrice, cpu?.price ?? null);
    setPriceInput(els.gpuPrice, gpu?.price ?? null);
  }

  function currentPrices() {
    return {
      cpu: parsePriceInput(els.cpuPrice),
      gpu: parsePriceInput(els.gpuPrice),
    };
  }

  function fillSelects() {
    const cpuPrev = els.cpuSelect.value;
    const gpuPrev = els.gpuSelect.value;

    const cpus = state.data.cpus
      .filter((c) => state.cpuBrand === "all" || c.brand === state.cpuBrand)
      .slice()
      .sort(byTierThenName((c) => c.avgFps));

    const gpus = state.data.gpus
      .filter((g) => state.gpuBrand === "all" || g.brand === state.gpuBrand)
      .slice()
      .sort(byTierThenName((g) => g.capacityFps));

    els.cpuSelect.innerHTML = cpus
      .map((c) => `<option value="${c.id}">${c.display}</option>`)
      .join("");

    els.gpuSelect.innerHTML = gpus
      .map((g) => `<option value="${g.id}">${g.display}</option>`)
      .join("");

    if (cpus.some((c) => c.id === cpuPrev)) els.cpuSelect.value = cpuPrev;
    if (gpus.some((g) => g.id === gpuPrev)) els.gpuSelect.value = gpuPrev;
  }

  function fillPresets() {
    const { resolutions, qualities, defaults } = state.data.presets;
    els.resSelect.innerHTML = resolutions
      .map((r) => `<option value="${r.id}">${r.label}</option>`)
      .join("");
    els.qualitySelect.innerHTML = qualities
      .map((q) => `<option value="${q.id}">${q.label}</option>`)
      .join("");
    els.resSelect.value = defaults.resolution;
    els.qualitySelect.value = defaults.quality;
  }

  function fillGames() {
    const prev = els.gameSelect.value;
    els.gameSelect.innerHTML = state.data.games
      .map((g) => `<option value="${g.id}">${g.name}</option>`)
      .join("");
    const hasPrev = state.data.games.some((g) => g.id === prev);
    const cs2 = state.data.games.find((g) => g.id === "CS2") || state.data.games[0];
    els.gameSelect.value = hasPrev ? prev : cs2.id;
  }

  function selectedGame() {
    const id = els.gameSelect.value;
    return state.data.games.find((g) => g.id === id) || state.data.games[0];
  }

  function analyze(cpu, gpu) {
    const scales = currentScales();
    const game = selectedGame();
    const coef = game.coef || 1;

    // Base (CS2) capacity, then scale by selected game coefficient.
    const cpuLimitBase = cpu.avgFps * scales.cpuMult;
    const gpuCapBase = gpu.capacityFps * scales.gpuMult;
    const cpuLimit = cpuLimitBase * coef;
    const gpuCap = gpuCapBase * coef;
    const actualAvg = Math.min(cpuLimit, gpuCap);
    const actualLow = actualAvg * (cpu.stability || 0.5);
    const delta = cpuLimit - gpuCap;

    let bottleneck = "balanced";
    let bottleLabel = "搭配均衡";
    let bottleHint = `${game.name} 下 CPU 极限与 GPU 档位接近`;
    let bottleClass = "state-ok";

    if (delta > cpuLimit * 0.06) {
      bottleneck = "gpu";
      bottleLabel = "GPU 瓶颈";
      bottleHint = `${game.name} 下 CPU 还能再喂约 ${Math.round(delta)} 帧，显卡拖后腿`;
      bottleClass = "state-gpu";
    } else if (delta < -cpuLimit * 0.06) {
      bottleneck = "cpu";
      bottleLabel = "CPU 瓶颈";
      bottleHint = `${game.name} 下 GPU 档位高出约 ${Math.round(-delta)} 帧，处理器喂不满`;
      bottleClass = "state-cpu";
    }

    const prices = currentPrices();
    const feed = prices.cpu && prices.gpu ? prices.gpu / prices.cpu : null;
    // 高U低显游戏可接受更低喂卡比
    let ideal = cpu.feedRatioIdeal;
    if (ideal != null && game.strategy === "高U低显") {
      ideal = ideal * 0.7;
    }

    let feedHint = `${game.name} · 显卡价 / CPU 价`;
    if (feed != null && ideal != null) {
      if (feed > ideal * 1.25) feedHint = `${game.name} 偏高（参考约 ${ideal.toFixed(1)}）`;
      else if (feed < ideal * 0.7) feedHint = `${game.name} 偏低（参考约 ${ideal.toFixed(1)}）`;
      else feedHint = `${game.name} 接近参考 ${ideal.toFixed(1)}`;
    } else if (feed == null) {
      feedHint = "请填写 CPU / GPU 价格";
    }

    const games = state.data.games.map((g) => {
      const avg = Math.min(cpuLimitBase, gpuCapBase) * g.coef;
      const low = avg * (cpu.stability || 0.5);
      return { ...g, avg, low };
    });

    let feedFormula = "= 显卡价 ÷ CPU价";
    if (prices.cpu && prices.gpu) {
      feedFormula = `= ${Math.round(prices.gpu).toLocaleString("zh-CN")} ÷ ${Math.round(prices.cpu).toLocaleString("zh-CN")}`;
    }

    return {
      scales,
      game,
      coef,
      cpuLimit,
      gpuCap,
      actualAvg,
      actualLow,
      bottleneck,
      bottleLabel,
      bottleHint,
      bottleClass,
      feed,
      feedFormula,
      feedHint,
      games,
      baseAvg: Math.min(cpuLimitBase, gpuCapBase),
    };
  }

  function scaledFps(cpuAvg, gpuCap, scales, coef = 1) {
    return Math.min(cpuAvg * scales.cpuMult, gpuCap * scales.gpuMult) * coef;
  }

  function suggestUpgrades(cpu, gpu, analysis) {
    const cpus = state.data.cpus;
    const gpus = state.data.gpus;
    const scales = analysis.scales;
    const cards = [];

    const coef = analysis.coef || 1;
    const gameName = analysis.game?.name || "CS2";

    if (analysis.bottleneck === "cpu" || analysis.bottleneck === "balanced") {
      const candidates = cpus
        .filter((c) => c.avgFps > cpu.avgFps + 15)
        .map((c) => ({
          c,
          gain: scaledFps(c.avgFps, gpu.capacityFps, scales, coef) - analysis.actualAvg,
          fit: Math.abs(c.avgFps * scales.cpuMult - gpu.capacityFps * scales.gpuMult),
        }))
        .filter((x) => x.gain >= 10)
        .sort((a, b) => a.fit - b.fit || b.gain - a.gain);

      const betterCpu = candidates[0];
      if (betterCpu) {
        cards.push({
          kind: "cpu",
          title: "建议升级 CPU",
          name: betterCpu.c.display,
          why: `更好喂满 ${gpu.display}，${gameName} 约 +${Math.round(betterCpu.gain)} FPS（${scales.label}）`,
          meta: betterCpu.c.price != null ? money(betterCpu.c.price) : "价格待查",
        });
      }
    }

    if (analysis.bottleneck === "gpu" || analysis.bottleneck === "balanced") {
      const candidates = gpus
        .filter((g) => g.capacityFps > gpu.capacityFps + 15)
        .map((g) => ({
          g,
          gain: scaledFps(cpu.avgFps, g.capacityFps, scales, coef) - analysis.actualAvg,
          fit: Math.abs(g.capacityFps * scales.gpuMult - cpu.avgFps * scales.cpuMult),
        }))
        .filter((x) => x.gain >= 10)
        .sort((a, b) => a.fit - b.fit || b.gain - a.gain);

      const betterGpu = candidates[0];
      if (betterGpu) {
        cards.push({
          kind: "gpu",
          title: "建议升级 GPU",
          name: betterGpu.g.display,
          why: `更接近 ${cpu.display} 在 ${gameName} / ${scales.label} 的喂卡上限，约 +${Math.round(betterGpu.gain)} FPS`,
          meta: betterGpu.g.price != null ? money(betterGpu.g.price) : "价格待查",
        });
      }
    }

    if (cpu.tierGpus && cpu.tierGpus.length) {
      const tier = cpu.tierGpus
        .map((name) => gpus.find((g) => g.name === name || g.id === name))
        .filter(Boolean)
        .sort((a, b) => (a.price || 0) - (b.price || 0))[0];
      if (tier && tier.id !== gpu.id) {
        const cpuP = currentPrices().cpu ?? cpu.price;
        cards.push({
          kind: "pair",
          title: "天梯均衡搭配",
          name: tier.display,
          why: `表格中与 ${cpu.display} 同档的推荐显卡之一（1080p 低画质基准）`,
          meta:
            tier.price != null && cpuP
              ? `喂卡比约 ${(tier.price / cpuP).toFixed(2)} · ${money(tier.price)}`
              : "参考搭配",
        });
      }
    }

    if (!cards.length) {
      cards.push({
        kind: "pair",
        title: "当前组合",
        name: "暂无明显升级点",
        why: "在现有天梯数据里，这套 CPU/GPU 已经相当接近上限或缺少更高档位。",
        meta: "可尝试提高分辨率/画质再评估瓶颈方向",
      });
    }

    return cards.slice(0, 3);
  }

  function render() {
    const cpu = selectedCpu();
    const gpu = selectedGpu();

    if (!cpu || !gpu) {
      els.comboTitle.textContent = "选择 CPU 与 GPU";
      els.comboMeta.textContent = "选定后显示各游戏帧数、喂卡比与升级建议";
      els.gamePick.hidden = true;
      els.metrics.hidden = true;
      els.balance.hidden = true;
      els.gamesSection.hidden = true;
      els.upgradeSection.hidden = true;
      return;
    }

    const a = analyze(cpu, gpu);
    els.comboTitle.textContent = `${cpu.display} + ${gpu.display}`;
    els.comboMeta.textContent = `${a.game.name} · ${a.scales.label} · CPU 极限 ${fps(a.cpuLimit)} / GPU 档位 ${fps(a.gpuCap)}`;

    els.gamePick.hidden = false;
    els.metrics.hidden = false;
    els.mAvg.textContent = fps(a.actualAvg);
    els.mAvgUnit.textContent = `FPS · ${a.game.name} · ${a.scales.label}`;
    els.mLow.textContent = fps(a.actualLow);
    els.mFeed.textContent = a.feed != null ? a.feed.toFixed(2) : "—";
    els.mFeedFormula.textContent = a.feedFormula;
    els.mFeedHint.textContent = a.feedHint;
    els.mBottle.textContent = a.bottleLabel;
    els.mBottle.className = `metric-value metric-text ${a.bottleClass}`;
    els.mBottleHint.textContent = a.bottleHint;

    els.balance.hidden = false;
    const cpuShare = (a.cpuLimit / (a.cpuLimit + a.gpuCap)) * 100;
    const gpuShare = 100 - cpuShare;
    els.balCpu.style.width = `${cpuShare}%`;
    els.balGpu.style.width = `${gpuShare}%`;
    els.balCpuLabel.textContent = `CPU 极限 ${fps(a.cpuLimit)}`;
    els.balGpuLabel.textContent = `GPU 档位 ${fps(a.gpuCap)}`;

    const maxGame = Math.max(...a.games.map((g) => g.avg), 1);
    els.gamesSection.hidden = false;
    els.gameRows.innerHTML = a.games
      .map((g) => {
        const pct = Math.max(8, Math.round((g.avg / maxGame) * 100));
        const tagClass = g.strategy === "高U低显" ? "tag warn" : "tag";
        const active = g.id === a.game.id ? " is-active" : "";
        return `<tr class="${active.trim()}">
          <td>${g.name}</td>
          <td><span class="${tagClass}">${g.strategy}</span></td>
          <td>${fps(g.avg)}</td>
          <td>${fps(g.low)}</td>
          <td><div class="bar" title="系数 ${g.coef}"><span style="width:${pct}%"></span></div></td>
        </tr>`;
      })
      .join("");

    requestAnimationFrame(() => {
      els.gameRows.querySelectorAll(".bar > span").forEach((el) => {
        const w = el.style.width;
        el.style.width = "0";
        requestAnimationFrame(() => {
          el.style.width = w;
        });
      });
    });

    const cards = suggestUpgrades(cpu, gpu, a);
    els.upgradeSection.hidden = false;
    els.upgradeLead.textContent =
      a.bottleneck === "cpu"
        ? `在 ${a.game.name} / ${a.scales.label} 下更像 CPU 喂不满显卡，优先换处理器收益更大。`
        : a.bottleneck === "gpu"
          ? `在 ${a.game.name} / ${a.scales.label} 下更像显卡拖后腿，优先换 GPU 更能吃满 CPU。`
          : `在 ${a.game.name} / ${a.scales.label} 下组合较均衡；若仍不够帧，可再抬一档 CPU 或 GPU。`;

    els.upgradeGrid.innerHTML = cards
      .map((c) => {
        const badge =
          c.kind === "cpu" ? "badge cpu" : c.kind === "gpu" ? "badge gpu" : "badge";
        return `<article class="upgrade-card">
          <span class="${badge}">${c.title}</span>
          <div class="name">${c.name}</div>
          <p class="why">${c.why}</p>
          <p class="why">${c.meta}</p>
        </article>`;
      })
      .join("");
  }

  function bindChips(container, key) {
    container.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-brand]");
      if (!btn) return;
      state[key] = btn.dataset.brand;
      container.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      fillSelects();
      syncPricesFromModels();
      render();
    });
  }

  async function init() {
    const res = await fetch("data.json");
    state.data = await res.json();
    els.sourceNote.textContent = `${state.data.meta.source} · ${state.data.meta.note}`;
    els.priceNote.textContent = state.data.meta.priceNote || "";
    els.disclaimer.textContent = state.data.meta.disclaimer;

    fillPresets();
    fillGames();
    fillSelects();

    const defCpu =
      state.data.cpus.find((c) => /7800X3D|9700X|14600KF/.test(c.display)) ||
      state.data.cpus[8];
    const defGpu =
      state.data.gpus.find((g) => /RTX 5070(?! Ti)|RTX 4070(?! Ti)|RX 7800 XT/.test(g.display)) ||
      state.data.gpus[12];
    if (defCpu) els.cpuSelect.value = defCpu.id;
    if (defGpu) els.gpuSelect.value = defGpu.id;
    syncPricesFromModels();

    els.cpuSelect.addEventListener("change", () => {
      setPriceInput(els.cpuPrice, selectedCpu()?.price ?? null);
      render();
    });
    els.gpuSelect.addEventListener("change", () => {
      setPriceInput(els.gpuPrice, selectedGpu()?.price ?? null);
      render();
    });
    els.cpuPrice.addEventListener("input", render);
    els.gpuPrice.addEventListener("input", render);
    els.resSelect.addEventListener("change", render);
    els.qualitySelect.addEventListener("change", render);
    els.gameSelect.addEventListener("change", render);
    bindChips(els.cpuBrandChips, "cpuBrand");
    bindChips(els.gpuBrandChips, "gpuBrand");

    render();
  }

  init().catch((err) => {
    els.comboTitle.textContent = "数据加载失败";
    els.comboMeta.textContent = String(err);
  });
})();
