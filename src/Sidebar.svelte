<script>
  import StatusCard from './StatusCard.svelte';
  import { app, chooseSection, setPrimaryOpen, statusPlace } from './pages.svelte.js';

  const sections = [
    { key: 'sites', label: 'Sites', symbol: 'globe' },
    { key: 'settings', label: 'Settings', symbol: 'gearshape' },
    { key: 'log', label: 'Server Log', symbol: 'doc.text' },
  ];
</script>

<aside class="ui-workspace-primary ui-workspace-pane" id="sidebar" aria-label="Pages" data-testid="pages-sidebar">
  <header class="ui-title-bar">
    <button class="ui-toolbar-icon ui-toolbar-icon--glass ui-workspace-primary-back" type="button" aria-label="Close sidebar"
      data-testid="sidebar-close" onclick={() => setPrimaryOpen(false, true)}>
      <ui-image-view image="chevron.backward" point-size="17" symbol-weight="semibold" aria-hidden="true"></ui-image-view>
    </button>
    <h2 id="sidebar-title" class="ui-title-bar-title ui-title-bar-title--inline" tabindex="-1" data-testid="pages-sidebar-title">Pages</h2>
  </header>
  <nav class="ui-workspace-scroll ui-sidebar-content sections" aria-label="Sections">
    <ul class="ui-list ui-list--spaced">
      {#each sections as section (section.key)}
        <li>
          <button class="ui-list-row ui-list-row--sidebar" type="button" aria-current={section.key === app.section}
            data-testid={'nav-' + section.key} onclick={() => chooseSection(section.key)}>
            <span class="ui-list-media"><ui-image-view image={section.symbol} point-size="17" tint-color="currentColor" aria-hidden="true"></ui-image-view></span>
            <span class="ui-list-title">{section.label}</span>
            {#if section.key === 'sites' && app.loaded}<span class="ui-list-secondary">{app.sites.length}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  </nav>
  {#if statusPlace() === 'sidebar'}<footer class="foot"><StatusCard /></footer>{/if}
</aside>
