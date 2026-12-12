<script>
  import { app, cancelSheet, offered, saveSheet, sheet, sheetCheck, sheetClosed, sheetReady } from './pages.svelte.js';

  let caps = $derived(offered());
  /** A refusal from the provider until the values change, else the sheet's own check. */
  let issue = $derived(sheet.issue ?? sheetCheck());
  let fields = $derived([
    ['name', 'Name', 'Site name', {}],
    ['folder', 'Folder', '/srv/sites/example', { 'autocapitalization-type': 'none' }],
    ['port', 'Port', caps.has('hostnames') ? 'None' : '8081', { 'keyboard-type': 'numberPad' }],
    ...(caps.has('hostnames') ? [['hostnames', 'Hostnames', 'blog.home', { 'autocapitalization-type': 'none' }]] : []),
  ]);
  const controls = {};
  const red = 'var(--fleet-red)';

  // The field's own input carries its validity and the reason, as the old sheet did (story 004 acceptance).
  $effect(() => {
    const current = issue;
    for (const [key, label] of fields) {
      const control = controls[key];
      if (!control) continue;
      void control.updateComplete?.then(() => {
        const input = control.inputElement;
        if (!input) return;
        input.setAttribute('aria-label', label);
        input.setAttribute('aria-invalid', String(current?.[0] === key));
        if (current?.[0] === key) input.setAttribute('aria-description', current[1]);
        else input.removeAttribute('aria-description');
      });
    }
  });

  function edit(key, text) {
    sheet.values[key] = text;
    sheet.issue = null;
  }
</script>

<dialog class="ui-sheet ui-sheet--form grouped-sheet" id="editor" aria-labelledby="editor-title" data-testid="site-editor"
  oncancel={event => { event.preventDefault(); cancelSheet(); }} onclose={sheetClosed}>
  <form class="ui-sheet-form sheet-form" novalidate onsubmit={event => { event.preventDefault(); void saveSheet(); }}>
    <header class="ui-title-bar ui-title-bar--centered ui-sheet-header">
      <button class="ui-toolbar-back" type="button" disabled={app.busy} data-testid="cancel-site" onclick={cancelSheet}>Cancel</button>
      <h2 id="editor-title" class="ui-title-bar-title">{sheet.editing === null ? 'Add Site' : 'Edit Site'}</h2>
      <div class="ui-title-bar-actions">
        <button class="ui-toolbar-back" type="submit" disabled={!sheetReady()} data-testid="save-site">
          <strong>{sheet.editing === null ? 'Add' : 'Save'}</strong></button>
      </div>
    </header>
    <section class="ui-section">
      <ul class="ui-list ui-list--inset-grouped">
        {#each fields as [key, label, placeholder, extra] (key)}
          <li class="ui-list-row ui-list-row--value">
            <span class="ui-list-key" id={key + '-label'}>{label}</span>
            <ui-text-field bind:this={controls[key]} class="field" text={sheet.values[key]} {placeholder} accessibility-label={label}
              textColor={issue?.[0] === key ? red : null} autocorrection-type="no" spell-checking-type="no" {...extra}
              disabled={app.busy} data-testid={'field-' + key} oneditingChanged={event => edit(key, event.detail.text)}></ui-text-field>
          </li>
        {/each}
      </ul>
      {#if issue}
        <p class="ui-section-footer ui-section-footer--error" role="alert" data-testid="form-error">{issue[1]}</p>
      {:else if caps.has('hostnames')}
        <p class="ui-section-footer">The folder holds the site’s index.html. A site needs a port, a hostname, or both. Separate hostnames with commas or spaces.</p>
      {:else}
        <p class="ui-section-footer">Choose a folder and port approved by the node operator. The site is served read-only on that port.</p>
      {/if}
    </section>
  </form>
</dialog>
