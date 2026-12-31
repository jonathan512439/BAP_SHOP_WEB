<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { PRODUCT_STATUS, PRODUCT_TYPE, type ProductType } from '@bap-shop/shared'
import BaseEmptyState from '../components/BaseEmptyState.vue'
import BasePagination from '../components/BasePagination.vue'
import ProductCard from '../components/ProductCard.vue'
import FilterPanel from '../components/FilterPanel.vue'
import { useCatalogStore } from '../stores/catalog'
import { useBrandingStore } from '../stores/branding'
import { useFilters } from '../composables/useFilters'

const route = useRoute()
const catalogStore = useCatalogStore()
const brandingStore = useBrandingStore()
const ITEMS_PER_PAGE = 10

const categoryType = computed<ProductType>(() => {
  return route.name === 'others' ? PRODUCT_TYPE.OTHER : PRODUCT_TYPE.SNEAKER
})

const categoryTitle = computed(() => {
  return categoryType.value === PRODUCT_TYPE.SNEAKER ? 'Zapatillas disponibles' : 'Accesorios y complementos'
})

const categoryDescription = computed(() => {
  return categoryType.value === PRODUCT_TYPE.SNEAKER
    ? 'Descubre pares disponibles en nuestra tienda BAP Shop.'
    : 'Encuentra articulos complementarios seleccionados para tu estilo.'
})

const showBrandFilters = computed(() => categoryType.value === PRODUCT_TYPE.SNEAKER)

const { currentPage, visibleProducts, totalPages, paginatedProducts, applyRouteFilters, clearFilters, goToPage } =
  useFilters(categoryType, ITEMS_PER_PAGE)

const availableCount = computed(
  () => catalogStore.products.filter(
    (product) => product.type === categoryType.value && product.status === PRODUCT_STATUS.ACTIVE
  ).length
)

onMounted(() => {
  brandingStore.loadBranding()
  applyRouteFilters()
  catalogStore.fetchCatalog()
})
</script>

<template>
  <section class="catalog-view" :aria-busy="catalogStore.isLoading">
    <div class="hero">
      <div>
        <p class="eyebrow">BAP Shop | Oruro - Bolivia</p>
        <div class="title-row">
          <h1 class="title">{{ categoryTitle }}</h1>
          <span class="available-count" :aria-label="`${availableCount} articulos disponibles`">
            <span class="available-count-value">{{ availableCount }}</span>
            <span class="available-count-label">disponibles</span>
          </span>
        </div>
        <p class="subtitle">{{ categoryDescription }}</p>
      </div>
    </div>

    <div class="search-container">
      <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.9-3.9" />
      </svg>
      <input
        v-model="catalogStore.searchQuery"
        type="search"
        class="search-input"
        placeholder="Buscar por nombre, modelo o palabra clave..."
        aria-label="Buscar productos"
      />
    </div>

    <FilterPanel :show-brand-filters="showBrandFilters" @clear="clearFilters" />

    <div v-if="catalogStore.isLoading" class="product-grid" role="list" aria-label="Cargando productos">
      <div v-for="n in 8" :key="n" class="skeleton-card glass-card">
        <div class="skeleton-img"></div>
        <div class="skeleton-text short"></div>
        <div class="skeleton-text"></div>
        <div class="skeleton-text shorter"></div>
      </div>
    </div>

    <BaseEmptyState
      v-else-if="catalogStore.error"
      title="No se pudo cargar el catalogo"
      :description="catalogStore.error"
      action-label="Reintentar"
      @action="catalogStore.fetchCatalog()"
    />

    <BaseEmptyState
      v-else-if="visibleProducts.length === 0"
      title="No hay resultados para estos filtros"
      description="Prueba limpiando marca, modelo, talla o condicion para ver mas productos."
    />

    <div v-else class="product-grid" role="list" aria-label="Productos del catalogo">
      <ProductCard v-for="product in paginatedProducts" :key="product.id" :product="product" />
    </div>

    <BasePagination
      v-if="visibleProducts.length > ITEMS_PER_PAGE"
      :current-page="currentPage"
      :total-pages="totalPages"
      @previous="goToPage(currentPage - 1)"
      @next="goToPage(currentPage + 1)"
      @go-to-page="goToPage"
    />
  </section>
</template>

<style scoped>
.catalog-view {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  align-items: end;
}

.title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.9rem 1rem;
}

.eyebrow {
  text-transform: uppercase;
  letter-spacing: 0.14em;
  font-size: 0.75rem;
  color: var(--accent-primary);
  margin-bottom: 0.75rem;
}

.title {
  font-size: clamp(2.5rem, 4vw, 4rem);
  letter-spacing: -0.04em;
  margin-bottom: 0.75rem;
}

.available-count {
  display: inline-flex;
  align-items: baseline;
  gap: 0.35rem;
  margin-bottom: 0.75rem;
  padding: 0.35rem 0.7rem 0.4rem;
  border: 1px solid rgba(34, 211, 238, 0.24);
  border-radius: var(--radius-full);
  background: rgba(34, 211, 238, 0.07);
  color: var(--text-secondary);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
  white-space: nowrap;
}

.available-count-value {
  color: var(--accent-primary);
  font-family: var(--font-heading);
  font-size: 1.2rem;
  font-weight: 800;
  line-height: 1;
}

.available-count-label {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.subtitle {
  color: var(--text-secondary);
  max-width: 60ch;
  font-size: 1rem;
}

.product-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 1.5rem;
}

@media (max-width: 640px) {
  .catalog-view {
    gap: 1.25rem;
  }

  .product-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
  }

  .title-row {
    align-items: flex-start;
    gap: 0.55rem 0.75rem;
  }

  .title {
    margin-bottom: 0.35rem;
  }

  .available-count {
    margin-bottom: 0.35rem;
    padding: 0.3rem 0.55rem 0.35rem;
  }

  .available-count-value {
    font-size: 1rem;
  }

  .available-count-label {
    font-size: 0.62rem;
  }
}

.search-container {
  position: relative;
  width: 100%;
}

.search-icon {
  position: absolute;
  z-index: 1;
  top: 50%;
  left: 1.25rem;
  width: 1.35rem;
  height: 1.35rem;
  color: var(--accent-primary);
  transform: translateY(-50%);
  pointer-events: none;
}

.search-input {
  width: 100%;
  padding: 1rem 1.5rem 1rem 3.4rem;
  border-radius: var(--radius-full);
  background: linear-gradient(90deg, rgba(34, 211, 238, 0.16), rgba(34, 211, 238, 0.06)), var(--bg-tertiary);
  border: 2px solid var(--accent-primary);
  box-shadow: 0 0 22px var(--accent-glow);
  color: var(--text-primary);
  font-size: 1rem;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.search-input::placeholder {
  color: var(--text-secondary);
  opacity: 1;
}

.search-input:focus {
  outline: none;
  border-color: var(--text-primary);
  box-shadow: 0 0 0 4px rgba(34, 211, 238, 0.4), 0 0 28px var(--accent-glow);
}

/* Skeletons */
.skeleton-card {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 0;
  overflow: hidden;
}

.skeleton-img {
  width: 100%;
  aspect-ratio: 1;
  background: rgba(255, 255, 255, 0.05);
  animation: pulse 1.5s infinite ease-in-out;
}

.skeleton-text {
  height: 1.2rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: var(--radius-sm);
  margin: 0 1rem;
  animation: pulse 1.5s infinite ease-in-out;
}

.skeleton-text.short {
  width: 40%;
  height: 0.8rem;
  margin-top: 1rem;
}

.skeleton-text.shorter {
  width: 30%;
  margin-bottom: 1rem;
}

@keyframes pulse {
  0% { opacity: 0.6; }
  50% { opacity: 0.2; }
  100% { opacity: 0.6; }
}
</style>
