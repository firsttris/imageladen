/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set in the demo build (`.env.demo`): the interface runs on the demo's API in the page */
  readonly VITE_DEMO?: string;
  /** Where the demo reads the catalog; by default `catalog/` next to it */
  readonly VITE_DEMO_CATALOG?: string;
}
