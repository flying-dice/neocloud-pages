<script>
  import { onMount } from 'svelte';
  import { app, setPrimaryOpen, start } from './pages.svelte.js';
  import Sidebar from './Sidebar.svelte';
  import SiteList from './SiteList.svelte';
  import SiteDetail from './SiteDetail.svelte';
  import SiteSheet from './SiteSheet.svelte';
  import Confirmation from './Confirmation.svelte';

  onMount(start);
</script>

<ui-window draws-system-chrome="false" tint-color="light-dark(#145ba8, #82baff)">
  <main id="pages" class="ui-workspace ui-workspace--compact-drawer" class:ui-workspace--no-detail={app.section !== 'sites'}
    class:show-primary={app.primaryOpen} class:show-detail={app.showDetail} data-section={app.section} data-testid="workspace">
    <Sidebar />
    <SiteList />
    <SiteDetail />
    <div class="ui-workspace-scrim" aria-hidden="true" data-testid="sidebar-scrim" onclick={() => setPrimaryOpen(false, true)}></div>
  </main>
  <SiteSheet />
  <Confirmation />
</ui-window>
