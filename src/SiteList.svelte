<script>
  import IconTile from './IconTile.svelte';
  import Notice from './Notice.svelte';
  import StatusCard from './StatusCard.svelte';
  import Info from './Info.svelte';
  import {
    app, choose, offered, openSheet, reload, search, setOn, setPrimaryOpen, statusPlace, toggleSearch, visibleSites,
  } from './pages.svelte.js';
  import { green, isOn, isServed, plural, siteLine } from './site.js';

  let rows = $derived(visibleSites());
  let caps = $derived(offered());
  let canAdd = $derived(app.loaded && !app.problem && !app.busy && app.sites.length < 100);
  const titles = { sites: 'Pages', settings: 'Settings', log: 'Server Log' };
</script>

<section id="list" class="ui-workspace-list ui-workspace-pane" class:ui-workspace-list--plain={!app.compact && app.section === 'sites'}
  aria-labelledby={app.section + '-title'} data-testid="list-pane" inert={app.primaryOpen}>
  {#if !app.wide}
    <!-- The phone card's bar: the sidebar and Add Site as round buttons around the window's name -->
    <header class="ui-title-bar">
      <button id="sidebar-toggle" class="ui-toolbar-icon ui-toolbar-icon--glass" type="button" aria-label="Open sidebar"
        aria-controls="sidebar" aria-expanded={app.primaryOpen} data-testid="sidebar-toggle" onclick={() => setPrimaryOpen(true, true)}>
        <ui-image-view image="sidebar.left" point-size="19" aria-hidden="true"></ui-image-view>
      </button>
      {#if app.section === 'sites'}
        <h2 class="ui-title-bar-title ui-title-bar-title--inline bar-title">{titles.sites}</h2>
        <button class="ui-toolbar-icon ui-toolbar-icon--glass" type="button" aria-label="Add Site" data-testid="compact-add-site"
          disabled={!canAdd} onclick={event => openSheet(event.currentTarget)}>
          <ui-image-view image="plus" point-size="19" aria-hidden="true"></ui-image-view>
        </button>
      {:else}
        <h1 id={app.section + '-title'} class="ui-title-bar-title ui-title-bar-title--inline bar-title" tabindex="-1">{titles[app.section]}</h1>
        <span class="ui-toolbar-icon" aria-hidden="true"></span>
      {/if}
    </header>
  {/if}

  {#if app.section === 'sites'}
    <header class="ui-title-bar">
      <h1 id="sites-title" class="ui-title-bar-title" class:ui-title-bar-title--inline={app.wide} tabindex="-1">Sites</h1>
      {#if app.wide}
        <ui-button class="ui-toolbar-icon" configuration="plain" image="plus" aria-label="Add Site" data-testid="add-site"
          disabled={!canAdd} onprimaryActionTriggered={event => openSheet(event.currentTarget)}></ui-button>
      {/if}
    </header>
    <div class="ui-workspace-scroll sites">
      {#if statusPlace() === 'list'}<StatusCard />{/if}
      <div class="count">
        <span id="site-count" class="ui-list-secondary" data-testid="site-count">{plural(rows.length, 'site')}</span>
        {#if app.loaded && !app.problem}
          <ui-button class="ui-toolbar-icon" configuration="plain" image="arrow.clockwise" tint-color="var(--ui-list-secondary)"
            aria-label="Refresh Sites" disabled={app.busy} data-testid="refresh-sites" onprimaryActionTriggered={() => reload()}></ui-button>
        {/if}
        <ui-button class="ui-toolbar-icon" configuration="plain" image="magnifyingglass" tint-color="var(--ui-list-secondary)"
          aria-label="Search sites" aria-expanded={app.searching} disabled={!app.sites.length} data-testid="search-toggle"
          onprimaryActionTriggered={toggleSearch}></ui-button>
      </div>
      {#if rows.length && !caps.has('switch')}
        <p id="list-state-limits" class="ui-section-footer" data-testid="list-state-limits">This provider can’t turn sites on or off.</p>
      {/if}
      {#if app.searching}
        <ui-search-text-field class="search" appearance="grouped" placeholder="Search Sites" accessibility-label="Search Sites"
          clear-button-mode="whileEditing" text={app.query} data-testid="site-search"
          oneditingChanged={event => search(event.detail.text)}></ui-search-text-field>
      {/if}
      {#if statusPlace() !== 'detail'}<Notice />{/if}

      {#if rows.length}
        <!-- On the phone the rows sit on one island; beside the detail they sit straight on the pane -->
        <div class={app.compact ? 'ui-list--inset-grouped' : undefined}>
          <ul id="site-list" class="ui-list ui-list--plain" aria-label="Sites" data-testid="site-list">
            {#each rows as site (site.id)}
              {@const line = siteLine(site, app.server, app.problem)}
              <li class="site" data-testid="site-row">
                <button id={'row-' + site.id} class="ui-list-row ui-list-row--media" type="button"
                  aria-current={!app.compact && site.id === app.selected} aria-describedby={'site-state-' + site.id}
                  data-testid="open-site" onclick={() => choose(site.id)}>
                  <IconTile tone={isOn(site) ? undefined : 'gray'} symbol="globe" />
                  <span class="ui-list-content">
                    <span class="ui-list-title">{site.name}</span>
                    <span class="ui-list-footnote ui-list-secondary ui-list-value--mono"><span>{site.folder}</span></span>
                    <span class="ui-list-footnote" class:ui-list-secondary={!isServed(site, app.problem)}
                      class:address={isServed(site, app.problem)}><span>{line}</span></span>
                  </span>
                </button>
                {#if caps.has('switch')}
                  <span id={'site-state-' + site.id} class="ui-visually-hidden">Site is {isOn(site) ? 'On' : 'Off'}</span>
                  <ui-switch class="trailing" isOn={isOn(site)} {@attach green} aria-label={'Serve ' + site.name}
                      disabled={app.busy || app.switching !== null || Boolean(app.problem)} data-testid={'site-switch-' + site.id}
                      onvalueChanged={event => setOn(site, event.detail.isOn, event.currentTarget)}></ui-switch>
                {:else}
                  <span id={'site-state-' + site.id} class="trailing ui-list-secondary" data-testid={'site-state-' + site.id}>
                    <span class="ui-visually-hidden">{'Site is '}</span>{isOn(site) ? 'On' : 'Off'}</span>
                {/if}
              </li>
            {/each}
          </ul>
        </div>
      {:else if !app.busy || app.loaded}
        {#if app.query.trim()}
          <ui-content-unavailable-view layout="compact" heading-level="2" image="magnifyingglass" text="No Results"
            secondary-text={'No site matches “' + app.query.trim() + '”.'} data-testid="list-empty"></ui-content-unavailable-view>
        {:else if app.problem && !app.sites.length}
          <ui-content-unavailable-view layout="compact" heading-level="2" image="exclamationmark.triangle" role="status"
            text={app.loadFailure ? 'Pages Didn’t Load' : 'Hosting unavailable'} secondary-text={app.problem} data-testid="list-empty">
            <ui-button configuration="filled" title="Try Again" disabled={app.busy} data-testid="retry-load"
              onprimaryActionTriggered={() => reload()}></ui-button>
          </ui-content-unavailable-view>
        {:else if app.loaded}
          <ui-content-unavailable-view layout="compact" heading-level="2" image="globe" text="No Sites"
            secondary-text="No sites yet. An operator-approved folder can be published as a site." data-testid="list-empty">
            <ui-button configuration="filled" title="Add Site" disabled={!canAdd} data-testid="empty-add-site"
              onprimaryActionTriggered={event => openSheet(event.currentTarget)}></ui-button>
          </ui-content-unavailable-view>
        {/if}
      {/if}
    </div>
  {:else}
    {#if app.wide}
      <header class="ui-title-bar">
        <h1 id={app.section + '-title'} class="ui-title-bar-title ui-title-bar-title--inline" tabindex="-1">{titles[app.section]}</h1>
      </header>
    {/if}
    <div class="ui-workspace-scroll info">
      {#if statusPlace() === 'list'}<StatusCard />{/if}
      <Notice />
      <Info />
    </div>
  {/if}
</section>
