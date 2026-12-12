<script>
  import { dockerLabel, status } from './pages.svelte.js';

  let current = $derived(status());
</script>

<!-- The server's status (story 001): a callout in its tone with the Docker in use. -->
<p class="ui-callout status" data-tone={current.tone} role="status" data-testid="server-status">
  <strong class="ui-callout-title">
    <ui-image-view image={current.tone === 'green' ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill'} point-size="15"
      tint-color="currentColor" aria-hidden="true"></ui-image-view>
    <span>{current.label}</span>
  </strong>
  <span>{dockerLabel()}</span>
</p>
