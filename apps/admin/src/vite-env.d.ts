/// <reference types="vite/client" />
declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

interface TurnstileRenderOptions {
  sitekey: string
  callback: (token: string) => void
  'error-callback'?: (errorCode: string) => boolean | void
  'expired-callback'?: () => void
  'timeout-callback'?: () => void
  language?: string
}

interface Window {
  turnstile?: {
    render: (container: string | HTMLElement, options: TurnstileRenderOptions) => string | number
    remove: (widgetId: string | number) => void
    reset: (widgetId: string | number) => void
  }
}
