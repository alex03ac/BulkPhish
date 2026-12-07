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
    // Permite que la WebView navegue a Keycloak DENTRO de la app (en vez de abrir Chrome).
    // Sin esto, el login OIDC sale al navegador del sistema y el redirect de vuelta a la app
    // falla ("localhost refused to connect"). Al compartir hostname (localhost), todo el flujo
    // de login ocurre dentro de la WebView y la vuelta aterriza en el origen de la app.
    allowNavigation: ['localhost'],
  },
};

export default config;
