// Configuración de Webpack 5: compila TypeScript/React y empaqueta el panel en /dist.
const path = require('path');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const CssMinimizerPlugin = require('css-minimizer-webpack-plugin');

module.exports = (env, argv) => {
  const produccion = argv.mode === 'production';
  // URL base del backend (ver src/config.ts). Vacía en web (mismo origen); absoluta en el APK.
  // Se activa con "--env android" (npm run build:android).
  //
  // Es https://localhost:8443 A PROPÓSITO: Keycloak tiene el hostname fijo en esa URL y
  // "autenticacion" valida ese issuer exacto, así que el dispositivo DEBE alcanzar el backend
  // como localhost:8443. En el emulador se consigue con:  adb reverse tcp:8443 tcp:8443
  // (ver doc/ANDROID.md). Una variable BULKPHISH_API_BASE la sobreescribe si hace falta.
  const baseApi = process.env.BULKPHISH_API_BASE || (env && env.android ? 'https://localhost:8443' : '');
  return {
    entry: './src/index.tsx',
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: produccion ? 'js/[name].[contenthash:8].js' : 'js/[name].js',
      publicPath: '/',
      clean: true,
    },
    resolve: { extensions: ['.tsx', '.ts', '.js'] },
    module: {
      rules: [
        { test: /\.tsx?$/, loader: 'ts-loader', exclude: /node_modules/ },
        { test: /\.css$/, use: [MiniCssExtractPlugin.loader, 'css-loader'] },
        { test: /\.(woff2?|svg)$/, type: 'asset/resource', generator: { filename: 'recursos/[name].[contenthash:8][ext]' } },
      ],
    },
    plugins: [
      new webpack.DefinePlugin({ BULKPHISH_API_BASE: JSON.stringify(baseApi) }),
      new HtmlWebpackPlugin({ template: './src/index.html' }),
      new MiniCssExtractPlugin({ filename: 'css/[name].[contenthash:8].css' }),
    ],
    optimization: {
      minimizer: ['...', new CssMinimizerPlugin()],
      splitChunks: { cacheGroups: { vendor: { test: /[\\/]node_modules[\\/]/, name: 'vendor', chunks: 'all' } } },
    },
    performance: { hints: false },
    devtool: produccion ? false : 'eval-source-map',
    devServer: {
      port: 3000,
      historyApiFallback: true, // las rutas de React (/campanas/...) siempre sirven index.html
      // En desarrollo, las llamadas /api, /t y /r van al gateway (docker compose up).
      proxy: [{ context: ['/api', '/t', '/r'], target: 'http://localhost:8080' }],
    },
  };
};
