<script lang="ts">
  import { t } from "../lib/i18n.svelte";
  import { RANGES } from "../lib/ranges";
  import type { RangeId } from "../lib/types";

  let { range, onSelect }: { range: RangeId; onSelect: (range: RangeId) => void } = $props();
</script>

<div class="ranges" role="radiogroup" aria-label={t("widget.range")}>
  {#each RANGES as id (id)}
    <button
      type="button"
      role="radio"
      aria-checked={id === range}
      class:selected={id === range}
      onclick={() => onSelect(id)}
    >
      {t(`range.${id}`)}
    </button>
  {/each}
</div>

<style>
  .ranges {
    display: flex;
    justify-content: space-between;
    gap: 2px;
    flex: 1;
  }

  button {
    flex: 1;
    min-width: 0;
    padding: 5px 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink-secondary);
    cursor: pointer;
  }

  button:hover {
    background: var(--hover);
    color: var(--ink);
  }

  button.selected {
    background: var(--pill);
    color: var(--ink);
  }
</style>
