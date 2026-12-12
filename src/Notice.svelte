<script>
  import { app, reload } from './pages.svelte.js';
</script>

<!-- What is wrong, the reason, and one Try Again (decision 006). The last known sites stay in view (decision 012). -->
{#if app.problem && (app.section !== 'sites' || app.sites.length)}
  <div class="ui-callout" data-tone="orange" role="status" data-testid="notice">
    <strong class="ui-callout-title">
      <ui-image-view image="exclamationmark.triangle.fill" point-size="15" tint-color="currentColor" aria-hidden="true"></ui-image-view>
      <span>{app.loadFailure ? 'Pages Didn’t Load' : 'Hosting unavailable'}</span>
    </strong>
    <span>{app.problem}</span>
    <span><button class="ui-toolbar-back" type="button" disabled={app.busy} data-testid="retry-load" onclick={() => reload()}>Try Again</button></span>
  </div>
{/if}
