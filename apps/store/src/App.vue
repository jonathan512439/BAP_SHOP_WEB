<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import CartDrawer from './components/CartDrawer.vue'
import PromotionSpotlight from './components/PromotionSpotlight.vue'
import { useCartStore } from './stores/cart'
import { useBrandingStore } from './stores/branding'
import { absoluteUrl, setFavicon, setStructuredData } from './lib/seo'
import { useConnectivity } from './composables/useConnectivity'
const cartStore = useCartStore()
const brandingStore = useBrandingStore()
const isCartOpen = ref(false)
const isMenuOpen = ref(false)
const route = useRoute()
const { isOnline } = useConnectivity()

const isCartBouncing = ref(false)

watch(
  () => cartStore.count,
  (newVal, oldVal) => {
    if (newVal > oldVal) {
      isCartBouncing.value = true
      setTimeout(() => {
        isCartBouncing.value = false
      }, 300)
    }
  }
)

onMounted(() => {
  brandingStore.loadBranding()
})

// Menu de navegacion: se cierra al cambiar de pagina (enlaces, "atras", productos),
// al hacer clic fuera y con Esc desde cualquier parte de la pagina.
const navRef = ref<HTMLElement | null>(null)
const menuToggleRef = ref<HTMLButtonElement | null>(null)

const closeMenu = (restoreFocus = false) => {
  if (!isMenuOpen.value) return
  isMenuOpen.value = false
  if (restoreFocus) menuToggleRef.value?.focus()
}

const handleDocumentPointerDown = (event: PointerEvent) => {
  if (navRef.value && !navRef.value.contains(event.target as Node)) closeMenu()
}

const handleDocumentKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeMenu(true)
}

const removeMenuListeners = () => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleDocumentKeydown)
}

watch(isMenuOpen, (open) => {
  if (open) {
    document.addEventListener('pointerdown', handleDocumentPointerDown)
    document.addEventListener('keydown', handleDocumentKeydown)
  } else {
    removeMenuListeners()
  }
})

watch(
  () => route.fullPath,
  () => closeMenu()
)

onBeforeUnmount(removeMenuListeners)

const brandLogoSrc = computed(() => brandingStore.branding.brand_logo_url || '')
const storeName = computed(() => brandingStore.branding.store_name || 'BAP Shop')
const bannerImageUrl = computed(() =>
  brandingStore.branding.store_banner_media_type === 'image'
    ? brandingStore.branding.store_banner_image_url || ''
    : ''
)
const bannerVideoUrl = computed(() =>
  brandingStore.branding.store_banner_media_type === 'video'
    ? brandingStore.branding.store_banner_video_url || ''
    : ''
)
const socialLinks = computed(() =>
  [
    { label: 'Facebook', url: brandingStore.branding.social_facebook_url },
    { label: 'TikTok', url: brandingStore.branding.social_tiktok_url },
    { label: 'Instagram', url: brandingStore.branding.social_instagram_url },
  ].filter((item) => item.url)
)
const devMessage = encodeURIComponent(
  'Hola, estoy interesad@ en un catalogo para mi negocio, deseo mas informacion.'
)
const fixedFooterContactUrl = `https://wa.me/59167156258?text=${devMessage}`
const fixedFooterPhone = '+591 67156258'
const storePhoneUrl = computed(() => {
  const phone = brandingStore.branding.whatsapp_number.replace(/\D/g, '')
  return phone ? `https://wa.me/${phone}` : ''
})

watch(
  () => brandingStore.branding,
  (branding) => {
    const storeNameValue = branding.store_name || 'BAP Shop'
    const sameAs = [
      branding.social_facebook_url,
      branding.social_tiktok_url,
      branding.social_instagram_url,
    ].filter(Boolean)
    const logoUrl = branding.brand_logo_url || null

    setFavicon(logoUrl)

    setStructuredData('website', {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: storeNameValue,
      url: absoluteUrl('/'),
      description:
        'Tienda online de Oruro - Bolivia para explorar zapatillas y otros articulos con compra coordinada por WhatsApp.',
      inLanguage: 'es',
      areaServed: ['Oruro, Bolivia', 'Bolivia'],
    })

    setStructuredData('organization', {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: storeNameValue,
      url: absoluteUrl('/'),
      description:
        'BAP Shop es una tienda online de Oruro - Bolivia con catalogo de zapatillas y articulos disponibles.',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Oruro',
        addressCountry: 'BO',
      },
      areaServed: {
        '@type': 'Country',
        name: 'Bolivia',
      },
      sameAs,
      ...(logoUrl ? { logo: logoUrl, image: logoUrl } : {}),
    })
  },
  { immediate: true, deep: true }
)
</script>

<template>
  <div class="app-layout" :class="{ offline: !isOnline }">
    <a href="#main-content" class="skip-link">Ir al contenido principal</a>
    <div v-if="!isOnline" class="connection-banner" role="alert">
      Sin conexion a internet. Puedes revisar la pagina cargada, pero no podras enviar pedidos hasta
      reconectar.
    </div>

    <header class="glass-header" :class="{ 'with-banner': !!bannerImageUrl || !!bannerVideoUrl }">
      <div
        v-if="bannerImageUrl"
        class="header-banner"
        :style="{ backgroundImage: `url(${bannerImageUrl})` }"
        aria-hidden="true"
      />
      <video
        v-if="bannerVideoUrl"
        class="header-banner-video"
        :poster="bannerImageUrl || undefined"
        autoplay
        muted
        loop
        playsinline
        preload="metadata"
        aria-hidden="true"
      >
        <source :src="bannerVideoUrl" type="video/mp4" />
      </video>
      <div v-if="bannerVideoUrl" class="header-banner-video-overlay" aria-hidden="true" />

      <nav ref="navRef" class="nav-container" aria-label="Navegacion principal">
        <RouterLink class="logo" to="/zapatillas" @click="isMenuOpen = false">
          <img v-if="brandLogoSrc" :src="brandLogoSrc" :alt="storeName" class="logo-image" />
          <div class="logo-copy">
            <strong>{{ storeName }}</strong>
            <span>Sneakers Originales | Oruro - Bolivia</span>
          </div>
        </RouterLink>

        <div class="nav-actions">
          <button
            ref="menuToggleRef"
            type="button"
            class="menu-toggle"
            :aria-expanded="isMenuOpen"
            aria-controls="store-navigation"
            :aria-label="isMenuOpen ? 'Cerrar menu de navegacion' : 'Abrir menu de navegacion'"
            @click="isMenuOpen = !isMenuOpen"
          >
            <span class="menu-toggle-line" />
            <span class="menu-toggle-line" />
            <span class="menu-toggle-line" />
          </button>

          <button
            type="button"
            class="cart-btn"
            :class="{ 'animate-bounce': isCartBouncing }"
            :aria-label="
              cartStore.count > 0
                ? `Abrir carrito con ${cartStore.count} productos`
                : 'Abrir carrito'
            "
            @click="isCartOpen = true"
          >
            <span>Carrito</span>
            <span v-if="cartStore.count > 0" class="cart-badge">{{ cartStore.count }}</span>
          </button>
        </div>

        <div
          v-if="isMenuOpen"
          id="store-navigation"
          class="nav-menu"
          aria-label="Opciones de navegacion"
        >
          <span class="nav-menu-label">Explora BAP Shop</span>
          <RouterLink
            to="/zapatillas"
            :class="{ active: route.name === 'sneakers' }"
            @click="isMenuOpen = false"
          >
            Zapatillas
          </RouterLink>
          <RouterLink to="/otros" :class="{ active: route.name === 'others' }" @click="isMenuOpen = false">
            Otros
          </RouterLink>
          <RouterLink
            to="/como-comprar"
            :class="{ active: route.name === 'how-to-buy' }"
            @click="isMenuOpen = false"
          >
            Como comprar
          </RouterLink>
          <RouterLink
            to="/preguntas-frecuentes"
            :class="{ active: route.name === 'faq' }"
            @click="isMenuOpen = false"
          >
            FAQ
          </RouterLink>
        </div>
      </nav>
    </header>

    <main id="main-content" class="main-content">
      <RouterView />
    </main>

    <footer id="como-comprar" class="footer" aria-label="Informacion institucional y contacto">
      <div class="footer-brand">
        <img v-if="brandLogoSrc" :src="brandLogoSrc" :alt="storeName" class="footer-logo" />
        <div>
          <strong>{{ storeName }}</strong>
          <p>Oruro - Bolivia</p>
          <p>Deuteronomio 15:10</p>
        </div>
      </div>

      <div class="footer-grid">
        <section class="footer-section">
          <span class="footer-label">Catalogo y compras</span>
          <p>
            Explora articulos por categoria, agrega al carrito y envia tu solicitud para confirmar
            disponibilidad con la tienda.
          </p>
          <RouterLink to="/zapatillas" class="footer-inline-link">Ir al catalogo</RouterLink>
        </section>

        <section class="footer-section">
          <span class="footer-label">Como comprar</span>
          <p>
            Revisa el flujo completo de reserva, confirmacion y coordinacion final del pedido por
            WhatsApp.
          </p>
          <RouterLink to="/como-comprar" class="footer-inline-link">Ver guia completa</RouterLink>
        </section>

        <section class="footer-section">
          <span class="footer-label">Entregas y contacto</span>
          <p>
            En Oruro, Bolivia, trabajamos con previa coordinacion. Tambien atendemos envios
            nacionales y consultas por redes.
          </p>
          <p v-if="socialLinks.length" class="footer-socials">
            <template v-for="(social, index) in socialLinks" :key="social.label">
              <a
                :href="social.url"
                target="_blank"
                rel="noreferrer"
                :aria-label="`Abrir ${social.label} de ${storeName}`"
              >
                {{ social.label }}
              </a>
              <span v-if="index < socialLinks.length - 1"> | </span>
            </template>
          </p>
        </section>

        <section class="footer-section">
          <span class="footer-label">Institucional</span>
          <p>
            Conoce mejor la propuesta comercial, nuestras politicas y respuestas a preguntas
            frecuentes.
          </p>
          <div class="footer-link-list">
            <RouterLink to="/nosotros" class="footer-inline-link">Nosotros</RouterLink>
            <RouterLink to="/preguntas-frecuentes" class="footer-inline-link"
              >Preguntas frecuentes</RouterLink
            >
            <RouterLink to="/politicas" class="footer-inline-link">Politicas</RouterLink>
          </div>
        </section>
      </div>

      <div class="footer-dev-card">
        <span class="footer-label-dev">Desarrollo web: JC-Dev</span>
        <p>
          Si deseas una pagina similar para tu negocio, puedes contactarme directamente por WhatsApp
          al
          <a
            :href="fixedFooterContactUrl"
            target="_blank"
            rel="noreferrer"
            aria-label="Contactar por WhatsApp a JC-Dev"
          >
            {{ fixedFooterPhone }} (Haz click aqui) </a
          >.
        </p>
      </div>

      <p class="footer-note">
        &copy; 2026 {{ storeName }}. Tienda online con atencion y coordinacion directa por WhatsApp.
      </p>
    </footer>

    <CartDrawer :isOpen="isCartOpen" @click:close="isCartOpen = false" />
    <PromotionSpotlight />
    <div v-if="isCartOpen" class="drawer-overlay" @click="isCartOpen = false"></div>

    <a
      v-if="storePhoneUrl"
      :href="storePhoneUrl"
      target="_blank"
      rel="noreferrer"
      class="floating-whatsapp"
      aria-label="Contactar tienda por WhatsApp"
    >
      <span class="floating-whatsapp__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path
            d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"
          />
        </svg>
      </span>
      <span class="floating-whatsapp__label">WhatsApp</span>
    </a>
  </div>
</template>

<style scoped>
.app-layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.skip-link {
  position: absolute;
  left: 1rem;
  top: -3rem;
  z-index: 120;
  background: #ffffff;
  color: #111827;
  padding: 0.7rem 1rem;
  border-radius: 999px;
  font-weight: 700;
  transition: top 0.2s ease;
}

.skip-link:focus {
  top: 1rem;
}

.connection-banner {
  position: sticky;
  top: 0;
  z-index: 80;
  padding: 0.75rem 1rem;
  text-align: center;
  background: #7f1d1d;
  color: #fff;
  font-weight: 700;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.18);
}

.glass-header {
  position: sticky;
  top: 0;
  z-index: 50;
  background: var(--surface-glass);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border-light);
  box-shadow: 0 10px 28px rgba(6, 11, 20, 0.38);
  transition: all 0.3s ease;
}

.app-layout.offline .glass-header {
  top: 2.75rem;
}

.glass-header.with-banner {
  background: linear-gradient(110deg, rgba(9, 14, 25, 0.84), rgba(9, 14, 25, 0.68));
}

.header-banner {
  position: absolute;
  inset: 0;
  background-position: center;
  background-size: cover;
  filter: blur(3px) saturate(0.9);
  transform: scale(1.04);
  opacity: 0.48;
}

.header-banner::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(5, 8, 15, 0.76), rgba(5, 8, 15, 0.52)),
    linear-gradient(90deg, rgba(7, 10, 18, 0.56), rgba(7, 10, 18, 0.2));
}

.header-banner-video,
.header-banner-video-overlay {
  position: absolute;
  inset: 0;
}

.header-banner-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: saturate(0.9) brightness(0.56);
  transform: scale(1.03);
}

.header-banner-video-overlay {
  background:
    linear-gradient(180deg, rgba(5, 8, 15, 0.62), rgba(5, 8, 15, 0.48)),
    linear-gradient(90deg, rgba(7, 10, 18, 0.45), rgba(7, 10, 18, 0.12));
}

.nav-container {
  max-width: var(--max-width);
  margin: 0 auto;
  padding: 0.9rem 1.5rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  position: relative;
  z-index: 1;
}

.logo {
  display: inline-flex;
  align-items: center;
  gap: 0.85rem;
  font-family: var(--font-heading);
  color: var(--text-primary);
}

.logo-image {
  width: 56px;
  height: 56px;
  object-fit: contain;
  border-radius: 16px;
  box-shadow: 0 12px 24px rgba(15, 23, 42, 0.14);
}

.logo-copy {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.logo-copy strong {
  font-size: 1.2rem;
  line-height: 1;
  letter-spacing: -0.02em;
}

.logo-copy span {
  font-size: 0.78rem;
  color: rgba(226, 232, 240, 0.92);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
}

.nav-actions {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.menu-toggle {
  display: inline-flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  width: 42px;
  height: 42px;
  padding: 0.65rem;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  cursor: pointer;
  transition: border-color var(--transition-fast), background var(--transition-fast), transform var(--transition-fast);
}

.menu-toggle:hover,
.menu-toggle:focus-visible {
  border-color: var(--accent-primary);
  background: rgba(34, 211, 238, 0.12);
}

.menu-toggle:active {
  transform: scale(0.96);
}

.menu-toggle-line {
  display: block;
  width: 100%;
  height: 2px;
  border-radius: 999px;
  background: currentColor;
}

.nav-menu {
  position: absolute;
  top: calc(100% + 0.7rem);
  right: 1.5rem;
  z-index: 4;
  display: grid;
  min-width: 220px;
  gap: 0.35rem;
  padding: 0.75rem;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  background: rgba(9, 14, 25, 0.96);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

.nav-menu-label {
  padding: 0.35rem 0.75rem 0.55rem;
  color: var(--text-tertiary);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.nav-menu a {
  font-weight: 600;
  color: rgba(226, 232, 240, 0.92);
  transition: color var(--transition-fast), background var(--transition-fast), border-color var(--transition-fast);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
  border: 1px solid transparent;
  padding: 0.65rem 0.75rem;
  border-radius: var(--radius-sm);
}

.nav-menu a.active,
.nav-menu a:hover {
  color: #fff;
  background: rgba(34, 211, 238, 0.14);
  border-color: rgba(125, 211, 252, 0.42);
}

.cart-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background: rgba(34, 211, 238, 0.14);
  color: #fff;
  border: 1px solid rgba(125, 211, 252, 0.45);
  padding: 0.5rem 1rem;
  border-radius: var(--radius-full);
  font-weight: 600;
  font-size: 0.875rem;
  transition: all var(--transition-fast);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
}

.cart-btn:hover {
  background: rgba(34, 211, 238, 0.25);
  color: #fff;
}

.cart-badge {
  position: absolute;
  top: -8px;
  right: -8px;
  background: var(--accent-primary);
  color: var(--bg-main);
  font-size: 0.75rem;
  font-weight: 700;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-full);
}

.main-content {
  flex: 1;
  width: 100%;
  max-width: 1320px;
  margin: 0 auto;
  padding: 2rem 1.5rem;
}

.footer {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding: 2rem;
  color: var(--text-tertiary);
  font-size: 0.875rem;
  border-top: 1px solid var(--border-light);
  margin-top: 4rem;
  scroll-margin-top: 6rem;
  background: linear-gradient(180deg, rgba(15, 23, 42, 0.55), rgba(15, 23, 42, 0.2));
  border-radius: 1.25rem 1.25rem 0 0;
}

.footer-brand {
  display: inline-flex;
  margin: 0 auto 0.5rem;
  align-items: center;
  gap: 0.85rem;
  text-align: left;
}

.footer-brand p {
  margin: 0.2rem 0 0;
  color: var(--text-tertiary);
}

.footer-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 280px));
  justify-content: center;
  gap: 1rem;
  text-align: center;
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
}

.footer-section {
  padding: 1rem;
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-light);
  min-height: 152px;
}

.footer-inline-link {
  display: inline-flex;
  margin-top: 0.75rem;
  color: #67e8f9;
  font-weight: 600;
}

.footer-link-list {
  display: grid;
  gap: 0.4rem;
  margin-top: 0.75rem;
  justify-items: center;
}

.footer-socials {
  margin-top: 0.75rem !important;
}

.footer-dev-card {
  display: inline-flex;
  flex-direction: column;
  gap: 0.35rem;
  margin: 0 auto;
  padding: 1rem 1.1rem;
  text-align: center;
  border-radius: var(--radius-md);
  background: rgba(34, 211, 238, 0.1);
  border: 1px solid rgba(125, 211, 252, 0.24);
  align-items: center;
}

.footer-label {
  display: inline-flex;
  margin-bottom: 0.55rem;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-tertiary);
}
.footer-label-dev {
  display: inline-flex;
  margin-bottom: 0.55rem;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #a5f3fc;
}

.footer-section p,
.footer-dev-card p {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.6;
}

.footer-logo {
  width: 52px;
  height: 52px;
  object-fit: contain;
  border-radius: 14px;
}

.footer a {
  color: #67e8f9;
  font-weight: 600;
}

.footer a:hover {
  color: #cffafe;
}

.footer-note {
  margin: 0;
  text-align: center;
}

.drawer-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  z-index: 90;
}

@media (max-width: 720px) {
  .nav-container {
    padding: 0.75rem 1rem;
  }

  .logo-copy span {
    display: none;
  }

  .nav-menu {
    right: 1rem;
    left: 1rem;
  }

  .header-banner {
    opacity: 0.4;
  }

  .logo-image {
    width: 48px;
    height: 48px;
  }

  .logo-copy strong {
    font-size: 1.05rem;
  }

  .footer-brand {
    flex-direction: column;
    text-align: center;
  }

  .footer-grid {
    text-align: center;
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
