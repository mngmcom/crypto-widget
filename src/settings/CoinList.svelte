<script lang="ts">
  import { COLOR_SLOTS, colorOf, type ColorSlot } from "../lib/colors";
  import type { CatalogCoin } from "../lib/catalog";
  import { formatPercent, formatPrice } from "../lib/format";
  import { t } from "../lib/i18n.svelte";
  import Icon from "../lib/Icon.svelte";
  import type { Fiat } from "../lib/types";

  let {
    coins,
    selected,
    favorites,
    colors,
    available,
    currency,
    dark,
    sourceName,
    onToggleSelected,
    onToggleFavorite,
    onColor,
  }: {
    coins: CatalogCoin[];
    selected: string[];
    favorites: string[];
    colors: Record<string, ColorSlot>;
    /** Coin id -> can the chosen source show it? Missing = not known yet. */
    available: Map<string, boolean> | undefined;
    currency: Fiat;
    dark: boolean;
    sourceName: string;
    onToggleSelected: (coin: CatalogCoin) => void;
    onToggleFavorite: (coin: CatalogCoin) => void;
    onColor: (coin: CatalogCoin, slot: ColorSlot) => void;
  } = $props();

  let colorPickerFor = $state<string | null>(null);
  const slots = Object.keys(COLOR_SLOTS) as ColorSlot[];
</script>

<ul class="coins">
  {#each coins as coin (coin.id)}
    {@const isSelected = selected.includes(coin.id)}
    {@const isFavorite = favorites.includes(coin.id)}
    {@const isAvailable = available?.get(coin.id) ?? true}
    <li class:unavailable={!isAvailable} class:selected={isSelected}>
      <button
        type="button"
        class="star"
        class:on={isFavorite}
        title={isFavorite ? t("coin.favoriteRemove") : t("coin.favoriteAdd")}
        aria-label={isFavorite ? t("coin.favoriteRemoveFor", { name: coin.name }) : t("coin.favoriteAddFor", { name: coin.name })}
        aria-pressed={isFavorite}
        onclick={() => onToggleFavorite(coin)}
      >
        <Icon name={isFavorite ? "star-filled" : "star"} />
      </button>

      <label class="main">
        <input type="checkbox" checked={isSelected} onchange={() => onToggleSelected(coin)} />
        <span class="rank">{coin.rank || ""}</span>
        {#if coin.image}
          <img src={coin.image} alt="" width="24" height="24" loading="lazy" />
        {:else}
          <span class="img-placeholder"></span>
        {/if}
        <span class="names">
          <span class="name">{coin.name}</span>
          <span class="symbol">
            {coin.symbol}
            {#if !isAvailable}<span class="badge">{t("coin.notAt", { source: sourceName })}</span>{/if}
          </span>
        </span>
      </label>

      <span class="price">{coin.price !== null ? formatPrice(coin.price, currency) : ""}</span>
      <span class="change" class:up={(coin.change24h ?? 0) >= 0} class:down={(coin.change24h ?? 0) < 0}>
        {#if coin.change24h !== null}
          <Icon name={coin.change24h >= 0 ? "arrow-up" : "arrow-down"} />{formatPercent(coin.change24h)}
        {/if}
      </span>

      <span class="color-cell">
        {#if isSelected}
          <button
            type="button"
            class="swatch"
            style:background={colorOf(colors[coin.id], dark)}
            title={t("coin.changeColor")}
            aria-label={t("coin.changeColorFor", { name: coin.name })}
            onclick={() => (colorPickerFor = colorPickerFor === coin.id ? null : coin.id)}
          ></button>
          {#if colorPickerFor === coin.id}
            <div class="picker" role="listbox" aria-label={t("coin.color")}>
              {#each slots as slot (slot)}
                <button
                  type="button"
                  role="option"
                  aria-selected={colors[coin.id] === slot}
                  class="swatch"
                  class:current={colors[coin.id] === slot}
                  style:background={colorOf(slot, dark)}
                  title={t(`color.${slot}`)}
                  aria-label={t(`color.${slot}`)}
                  onclick={() => {
                    onColor(coin, slot);
                    colorPickerFor = null;
                  }}
                ></button>
              {/each}
            </div>
          {/if}
        {/if}
      </span>
    </li>
  {/each}
</ul>

<style>
  .coins {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 32px 1fr auto 76px 28px;
    align-items: center;
    gap: 6px;
    padding: 6px 4px;
    border-radius: 10px;
  }

  li:hover {
    background: var(--hover);
  }

  li.unavailable .main,
  li.unavailable .price,
  li.unavailable .change {
    opacity: 0.5;
  }

  .star {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--ink-secondary);
    cursor: pointer;
  }

  .star.on {
    color: var(--accent);
  }

  .star :global(svg) {
    width: 16px;
    height: 16px;
  }

  .main {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    cursor: pointer;
  }

  .main input {
    width: 16px;
    height: 16px;
    margin: 0;
    accent-color: var(--accent);
  }

  .rank {
    width: 26px;
    text-align: right;
    font-size: 11px;
    color: var(--ink-secondary);
    font-variant-numeric: tabular-nums;
  }

  .main img,
  .img-placeholder {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    flex: none;
    background: var(--pill);
  }

  .names {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .symbol {
    font-size: 11px;
    color: var(--ink-secondary);
  }

  .badge {
    margin-left: 4px;
    padding: 0 5px;
    border-radius: 6px;
    background: var(--pill);
  }

  .price {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .change {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 1px;
    font-size: 12px;
    white-space: nowrap;
  }

  .change :global(svg) {
    width: 12px;
    height: 12px;
  }

  .color-cell {
    position: relative;
    display: grid;
    place-items: center;
  }

  .swatch {
    width: 18px;
    height: 18px;
    padding: 0;
    border: 2px solid var(--surface);
    border-radius: 50%;
    box-shadow: 0 0 0 1px var(--border);
    cursor: pointer;
  }

  .swatch.current {
    box-shadow: 0 0 0 2px var(--ink);
  }

  .picker {
    position: absolute;
    top: 26px;
    right: 0;
    z-index: 10;
    display: grid;
    grid-template-columns: repeat(4, 22px);
    gap: 6px;
    padding: 8px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    box-shadow: var(--shadow);
  }
</style>
