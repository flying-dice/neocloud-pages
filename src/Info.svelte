<script>
  import { app, dockerLabel, offered } from './pages.svelte.js';

  let caps = $derived(offered());
</script>

<!-- Settings and Server Log say what this provider offers (decision 013). -->
{#if app.section === 'settings'}
  <section class="ui-section" aria-labelledby="docker-title" data-testid="settings">
    <h2 id="docker-title" class="ui-section-header">Docker</h2>
    <ul class="ui-list ui-list--inset-grouped">
      <li class="ui-list-row ui-list-row--value"><span class="ui-list-key">Connected to</span>
        <span class="ui-list-value">{dockerLabel().replace('Docker · ', '')}</span></li>
    </ul>
    <p class="ui-section-footer">The node operator configures the Pages provider, its Docker daemon, approved folders, and available ports.</p>
  </section>
  <section class="ui-section" aria-labelledby="addresses-title">
    <h2 id="addresses-title" class="ui-section-header">Addresses</h2>
    <ul class="ui-list ui-list--inset-grouped">
      <li class="ui-list-row ui-list-row--value"><span class="ui-list-key">Port for hostnames</span>
        <span class="ui-list-value">{caps.has('hostnames') && app.server?.sharedPort ? app.server.sharedPort : 'None'}</span></li>
    </ul>
    <p class="ui-section-footer">
      {#if caps.has('hostnames')}
        Sites with a hostname are served on this port. Port 80 is left out of their addresses.
      {:else}
        Each site uses a port on the node's loopback interface. Hostnames and a shared port are unavailable with this provider.
      {/if}
    </p>
  </section>
{:else}
  <ui-content-unavailable-view layout="compact" heading-level="2" image="text.alignleft" text="No Log" data-testid="server-log"
    secondary-text="Server logs are unavailable in Pages. The node operator can read the log for each site on the server."></ui-content-unavailable-view>
{/if}
