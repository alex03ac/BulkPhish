import type { CapacitorConfig } from '@capacitor/cli';

// Configuración de la app Android (Capacitor). Empaqueta el panel web (dist) dentro de una
// WebView nativa. Ver doc/ANDROID.md para compilar el APK y apuntarlo al backend.
const config: CapacitorConfig = {
  appId: 'com.bulkphish.panel',
  appName: 'BulkPhish',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // La app usa un hostname PROPIO y distinto del de Keycloak (localhost). Así la WebView sirve
    // la app en https://app.bulkphish.test (local) y, por "allowNavigation", navega a Keycloak
    // (https://localhost:8443) DENTRO de la WebView en vez de abrir Chrome. Al no compartir
    // hostname, el redirect de vuelta a la app aterriza en su origen local (no en la red).
    // ".test" es un TLD reservado (RFC 6761): nunca se resuelve por red.
    hostname: 'app.bulkphish.test',
    allowNavigation: ['localhost'],
  },
};

export default config;
