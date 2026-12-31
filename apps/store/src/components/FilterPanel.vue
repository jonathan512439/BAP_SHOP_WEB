<script setup lang="ts">
import { computed, ref } from 'vue'
import { PHYSICAL_CONDITION_LABELS } from '@bap-shop/shared'
import { useCatalogStore } from '../stores/catalog'

defineProps<{
  showBrandFilters: boolean
}>()

const emit = defineEmits<{
  (e: 'clear'): void
}>()

const catalogStore = useCatalogStore()
const isExpanded = ref(false)

const activeFilterCount = computed(() => {
  return [
    catalogStore.selectedBrand,
    catalogStore.selectedModel,
    catalogStore.selectedSize,
    catalogStore.selectedCondition,
  ].filter(Boolean).length
})

const filterSummary = computed(() => {
  if (!activeFilterCount.value) return 'Sin filtros aplicados'
  return `${activeFilterCount.value} filtro${activeFilterCount.value === 1 ? '' : 's'} aplicado${activeFilterCount.value === 1 ? '' : 's'}`
})
</script>

<template>
  <div class="filters-panel glass-card">
    <div class="filter-header">
      <div class="filter-heading">
        <span class="filter-kicker">Opciones de búsqueda</span>
        <span class="filter-summary">{{ filterSummary }}</span>
      </div>

      <button
        type="button"
        class="filter-toggle"
        :aria-expanded="isExpanded"
        aria-controls="catalog-filters"
        @click="isExpanded = !isExpanded"
      >
        <span>{{ isExpanded ? 'Ocultar opciones' : 'Mostrar opciones' }}</span>
        <span class="toggle-icon" aria-hidden="true">{{ isExpanded ? '−' : '+' }}</span>
      </button>
    </div>

    <div v-show="isExpanded" id="catalog-filters" class="filter-content">
      <div v-if="showBrandFilters" class="filter-group">
        <label for="brand-filter">Marca</label>
        <select id="brand-filter" v-model="catalogStore.selectedBrand" class="custom-select">
          <option value="">Todas las marcas</option>
          <option v-for="brand in catalogStore.filters?.brands ?? []" :key="brand.id" :value="brand.id">
            {{ brand.name }}
          </option>
        </select>
      </div>

      <div v-if="showBrandFilters && catalogStore.availableModels.length > 0" class="filter-group">
        <label for="model-filter">Modelo</label>
        <select id="model-filter" v-model="catalogStore.selectedModel" class="custom-select">
          <option value="">Todos los modelos</option>
          <option v-for="model in catalogStore.availableModels" :key="model.id" :value="model.id">
            {{ model.name }}
          </option>
        </select>
      </div>

      <div v-if="showBrandFilters" class="filter-group">
        <label for="size-filter">Talla</label>
        <select id="size-filter" v-model="catalogStore.selectedSize" class="custom-select">
          <option value="">Todas las tallas</option>
          <option v-for="size in catalogStore.filters?.sizes ?? []" :key="size" :value="size">
            {{ size }}
          </option>
        </select>
      </div>

      <div class="filter-group">
        <label for="condition-filter">Condicion</label>
        <select id="condition-filter" v-model="catalogStore.selectedCondition" class="custom-select">
          <option value="">Todas</option>
          <option
            v-for="condition in catalogStore.filters?.conditions ?? []"
            :key="condition"
            :value="condition"
          >
            {{ PHYSICAL_CONDITION_LABELS[condition] }}
          </option>
        </select>
      </div>

      <button type="button" class="clear-btn" @click="emit('clear')">
        Limpiar filtros
      </button>
    </div>
  </div>
</template>

<style scoped>
.filters-panel {
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 1rem 1.15rem;
}

.filter-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.filter-heading {
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  min-width: 0;
}

.filter-kicker {
  color: var(--accent-primary);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.filter-summary {
  color: var(--text-tertiary);
  font-size: 0.78rem;
}

.filter-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  flex-shrink: 0;
  min-height: 42px;
  padding: 0.55rem 0.9rem;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  font-weight: 700;
  cursor: pointer;
  transition: border-color var(--transition-fast), background var(--transition-fast), transform var(--transition-fast);
}

.filter-toggle:hover,
.filter-toggle:focus-visible {
  border-color: var(--accent-primary);
  background: rgba(34, 211, 238, 0.08);
}

.filter-toggle:active {
  transform: scale(0.98);
}

.toggle-icon {
  display: grid;
  width: 1.35rem;
  height: 1.35rem;
  place-items: center;
  border-radius: 50%;
  background: var(--accent-primary);
  color: var(--bg-main);
  font-size: 1.1rem;
  line-height: 1;
}

.filter-content {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 1rem;
  align-items: end;
  padding-top: 1rem;
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.filter-group label {
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.custom-select {
  width: 100%;
  appearance: none;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.075), rgba(255, 255, 255, 0.025)),
    var(--bg-tertiary);
  border: 1px solid rgba(148, 163, 184, 0.28);
  color: var(--text-primary);
  padding: 0.8rem 2.6rem 0.8rem 0.95rem;
  border-radius: var(--radius-md);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  cursor: pointer;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast), background var(--transition-fast);
  background-image:
    linear-gradient(45deg, transparent 50%, var(--accent-primary) 50%),
    linear-gradient(135deg, var(--accent-primary) 50%, transparent 50%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.075), rgba(255, 255, 255, 0.025));
  background-position:
    calc(100% - 18px) calc(50% - 2px),
    calc(100% - 12px) calc(50% - 2px),
    0 0;
  background-size:
    6px 6px,
    6px 6px,
    100% 100%;
  background-repeat: no-repeat;
}

.custom-select:hover,
.custom-select:focus {
  border-color: var(--border-focus);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.08),
    0 0 0 4px rgba(34, 211, 238, 0.1);
}

.custom-select option {
  color: #0f172a;
  background: #f8fafc;
}

.clear-btn {
  min-height: 46px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-light);
  color: var(--text-secondary);
  background: transparent;
  transition: var(--transition-fast);
}

.clear-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-focus);
}

@media (max-width: 640px) {
  .filters-panel {
    padding: 0.85rem;
  }

  .filter-header {
    align-items: flex-start;
  }

  .filter-toggle {
    min-height: 38px;
    padding: 0.45rem 0.7rem;
    font-size: 0.78rem;
  }

  .filter-content {
    grid-template-columns: 1fr;
    gap: 0.8rem;
  }
}

</style>
