<script>
  import { UIMenu, UIMenuAction } from '../node_modules/uikit-lit/dist/foundation/menu.js';
  import Notice from './Notice.svelte';
  import StatusCard from './StatusCard.svelte';
  import { app, askToRemove, offered, onLoopbackOnly, openSheet, selectedSite, setOn, showList, siteAddresses, statusPlace } from './pages.svelte.js';
  import { green, isOn, look } from './site.js';

  let site = $derived(selectedSite());
  let caps = $derived(offered());
  let locked = $derived(Boolean(app.problem) || app.busy);
  const actions = () => new UIMenu({
    children: [new UIMenuAction({ title: 'Remove Site', image: 'trash', attributes: ['destructive'], handler: askToRemove })],
  });
</script>

{#if app.section === 'sites'}
  <section id="detail" class="ui-workspace-detail ui-workspace-pane" class:ui-workspace-detail--plain={!app.compact}
    aria-labelledby="detail-heading" data-testid="site-detail" inert={app.primaryOpen}>
    <button class="ui-toolbar-back ui-workspace-detail-back" type="button" aria-label="Back to Sites" data-testid="back-to-sites"
      onclick={() => showList()}>
      <ui-image-view image="chevron.backward" point-size="17" symbol-weight="semibold" aria-hidden="true"></ui-image-view>
      <span>Sites</span>
    </button>
    <header class="ui-title-bar ui-workspace-pane-header">
      <h2 id="detail-heading" class="ui-title-bar-title ui-title-bar-title--inline">Site</h2>
      {#if site}
        <ui-button class="ui-toolbar-icon" class:ui-toolbar-icon--glass={app.compact} configuration="plain"
          image={app.compact ? 'ellipsis' : 'ellipsis.circle'} aria-label="Site actions" shows-menu-as-primary-action menu={actions()}
          disabled={locked} data-testid="site-actions"></ui-button>
      {/if}
    </header>
    <div class="ui-workspace-scroll ui-detail-stack">
      {#if statusPlace() === 'detail'}<StatusCard /><Notice />{/if}
      {#if !site}
        <ui-content-unavailable-view layout="compact" heading-level="3" image="globe" text="No Site Selected"
          secondary-text="Choose a site to see its details." data-testid="detail-empty"></ui-content-unavailable-view>
      {:else}
        {@const state = look(site, app.problem)}
        {@const options = siteAddresses(site)}
        <header class="ui-inspector-header hero">
          <ui-icon-tile image="globe" point-size="22" data-tone={isOn(site) ? undefined : 'gray'}></ui-icon-tile>
          <div class="ui-list-content hero-text">
            <h3 id="detail-title" class="ui-inspector-header-title" tabindex="-1">{site.name}</h3>
            <span class="ui-pill" data-tone={state.tone}>
              <ui-image-view image={state.symbol} point-size="12" tint-color="currentColor" aria-hidden="true"></ui-image-view>{state.label}
            </span>
          </div>
        </header>

        <section class="ui-section" aria-labelledby="addresses-heading">
          <h4 id="addresses-heading" class="ui-section-header">Addresses</h4>
          <ul class="ui-list ui-list--inset-grouped">
            {#each options as address (address.text)}
              <li>
                {#if address.link}
                  <a class="ui-list-row ui-list-secondary address" href={'http://' + address.text + '/'} target="_blank" rel="noopener noreferrer" data-testid="site-address">
                    <span class="ui-list-content">{address.text}</span>
                    <ui-image-view image="arrow.up.right" point-size="13" tint-color="currentColor" aria-hidden="true"></ui-image-view>
                  </a>
                {:else}
                  <span class="ui-list-row" data-testid="site-address">{address.text}</span>
                {/if}
              </li>
            {/each}
          </ul>
          {#if onLoopbackOnly() && options.some(address => !address.link)}
            <p class="ui-section-footer">Loopback addresses open on the NeoCloud node.</p>
          {/if}
          {#if !isOn(site)}<p class="ui-section-footer">Addresses work once the site is on.</p>{/if}
        </section>

        <section class="ui-section" aria-labelledby="folder-heading">
          <h4 id="folder-heading" class="ui-section-header">Folder</h4>
          <ul class="ui-list ui-list--inset-grouped">
            <li class="ui-list-row">
              <span class="ui-list-media"><ui-image-view image="folder" point-size="15" tint-color="currentColor" aria-hidden="true"></ui-image-view></span>
              <span class="ui-list-content ui-mono-value">{site.folder}</span>
            </li>
          </ul>
        </section>

        <ul class="ui-list ui-list--inset-grouped site-state" aria-label="Site state">
          <li class="ui-list-row">
            {#if caps.has('switch')}
              <span class="ui-list-content">Site is on</span>
              <ui-switch isOn={isOn(site)} {@attach green} aria-label={'Serve ' + site.name}
                  disabled={locked || app.switching !== null} data-testid="detail-switch"
                  onvalueChanged={event => setOn(site, event.detail.isOn, event.currentTarget)}></ui-switch>
            {:else}
              <span class="ui-list-content">Site state</span>
              <span class="ui-list-secondary" data-testid="detail-site-state">{isOn(site) ? 'On' : 'Off'}</span>
            {/if}
          </li>
        </ul>
        {#if app.actionError}<p class="ui-section-footer ui-section-footer--error" role="alert" data-testid="action-error">{app.actionError}</p>{/if}

        <div class="ui-action-bar site-actions">
          <button class="ui-action-button" type="button" disabled={!caps.has('edit') || locked} data-testid="edit-site"
            onclick={event => openSheet(event.currentTarget, site)}>
            <ui-image-view image="pencil" point-size="15" tint-color="currentColor" aria-hidden="true"></ui-image-view>
            Edit Site
          </button>
        </div>
        {#if !caps.has('edit') || !caps.has('switch')}
          <p class="ui-section-footer" data-testid="detail-state-limits">
            This provider can add or remove sites. Editing and switching sites on or off are unavailable.</p>
        {/if}
      {/if}
    </div>
  </section>
{/if}
