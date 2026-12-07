import type { CapacitorConfig } from '@capacitor/cli';

// Configuración de la app Android (Capacitor). Empaqueta el panel web (dist) dentro de una
// WebView nativa. Ver doc/ANDROID.md para compilar el APK y apuntarlo al backend.
const config: CapacitorConfig = {
  appId: 'com.bulkphish.panel',
  appName: 'BulkPhish',
  webDir: 'dist',
  server: {
    // La WebView sirve los archivos locales desde https://localhost (origen de la app).
    // Ese es el origen que Keycloak debe permitir como redirect URI y Web Origin.
    androidScheme: 'https',
  },
};

export default config;
