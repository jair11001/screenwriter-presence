// Canonical mutable UI state shared by the classic-script page runtime.
var ST = window.ScreenwriterState = {
  proj: null,
  docs: [],
  cur: null,
  rev: 0,
  user: null,
  ps: [],
  kind: '',
  pages: 1,
  materialVirtual: false,
  hasPersistedContent: false,
  ap: null,
  pane: null,
}
