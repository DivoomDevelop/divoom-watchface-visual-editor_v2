export function wireDesktopUpdateUi({ t, prepareInstall, editorPanels }) {
  const updates = window.desktopUpdates;
  if (!updates) return () => {};
  const banner = document.getElementById("desktop-update-banner");
  const statusLine = document.getElementById("desktop-update-status");
  const checkButton = document.getElementById("desktop-update-check");
  const applyButton = document.getElementById("desktop-update-apply");
  const dismiss = document.getElementById("desktop-update-dismiss");
  let state;
  let requested = false;
  let manualCheck = false;
  let blocked = false;

  function render() {
    if (!state?.enabled) return;
    const canApply = ["available", "ready", "applyFailed"].includes(state.status);
    const busy = requested || ["downloading", "installing"].includes(state.status);
    const manualResult = manualCheck && ["current", "checkFailed"].includes(state.status);
    const status = blocked ? "saveFirst"
      : state.status === "available" && state.prerelease ? "prerelease" : state.status;
    banner.hidden = !(canApply || busy || manualResult || (manualCheck && state.status === "checking"));
    statusLine.textContent = status === "idle" ? "" : t(`desktopUpdate.${status}`, state);
    checkButton.hidden = false;
    checkButton.disabled = busy || state.status === "checking" || state.status === "ready";
    checkButton.textContent = t("desktopUpdate.check");
    applyButton.hidden = !canApply || busy;
    applyButton.textContent = t(state.status === "ready" ? "desktopUpdate.continue"
      : state.canInstall ? "desktopUpdate.install" : "desktopUpdate.downloadPage");
    dismiss.hidden = !manualResult;
    dismiss.textContent = t("desktopUpdate.dismiss");
  }

  function showState(nextState) {
    state = nextState;
    render();
  }

  updates.onState(showState);
  void updates.getState().then(showState).catch(console.error);

  checkButton.addEventListener("click", async () => {
    manualCheck = true;
    blocked = false;
    try {
      showState(await updates.check());
    } catch {
      showState({ ...state, status: "checkFailed" });
    }
  });

  dismiss.addEventListener("click", () => {
    manualCheck = false;
    render();
  });

  applyButton.addEventListener("click", async () => {
    if (requested) return;
    requested = true;
    blocked = false;
    render();
    try {
      if (state.status !== "ready") showState(await updates.apply());
      if (state.status !== "ready") return;
      const previousInert = editorPanels.map(panel => panel.inert);
      editorPanels.forEach(panel => { panel.inert = true; });
      try {
        blocked = !await prepareInstall();
        if (!blocked) showState(await updates.install());
      } finally {
        if (state.status !== "installing") {
          editorPanels.forEach((panel, index) => { panel.inert = previousInert[index]; });
        }
      }
    } catch {
      blocked = state.status === "ready";
      if (!blocked) showState({ ...state, status: "applyFailed" });
    } finally {
      requested = false;
      render();
    }
  });

  return render;
}
