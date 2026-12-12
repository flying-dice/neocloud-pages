<script>
  import { answer, sheet } from './pages.svelte.js';
</script>

<dialog class="ui-sheet" id="confirmation" aria-labelledby="confirm-title" aria-describedby="confirm-copy" data-testid="confirmation"
  oncancel={event => { event.preventDefault(); void answer(false); }}>
  <form method="dialog" onsubmit={event => { event.preventDefault(); void answer(event.submitter?.value === 'confirm'); }}>
    <h2 id="confirm-title">{sheet.confirmation?.title}</h2>
    <p id="confirm-copy">{sheet.confirmation?.message}</p>
    <footer class="ui-sheet-actions">
      <!-- svelte-ignore a11y_autofocus (the safe choice takes focus when the question opens) -->
      <button class="ui-action-button" type="submit" value="cancel" data-testid="cancel-confirmation" autofocus>{sheet.confirmation?.cancel}</button>
      <button class="ui-action-button ui-action-button--danger" type="submit" value="confirm" data-testid="confirm-action">{sheet.confirmation?.proceed}</button>
    </footer>
  </form>
</dialog>
